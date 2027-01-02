import { C, D, H, K, L, WAYS, type WayId } from './level';
import { DT } from './actor';

/**
 * Fahrten zwischen den Räumen. Alle Räume stehen weit auseinander in einer Welt. Damit es trotzdem ohne Schnitt geht,
 * liegt zwischen Start und Ziel ein Stück Gebäude im Querschnitt (`MASS` hoch). Füllt es das ganze Bild, wechselt
 * die Fahrt unsichtbar von der einen in die andere Umgebung.
 */
export const MASS = 12;
/** Halbe Breite der Schachtöffnung und Ort der Leiter neben der Schachtmitte */
export const SHAFT = { half: 1.75, ladder: 1.5 };
export type RideKind = 'lift' | 'climb' | 'drop';
export interface Spot { /** Schachtmitte */ x: number; /** Kante, an der das Gebäudestück beginnt */ y: number }
interface RideDef { kind: RideKind; up: boolean; from: Spot; to: Spot; /** Boden am Start und Ziel */ y0: number; y1: number; /** geht erst nach hinten in die Wand */ door?: boolean }

const FLOOR = -0.95, lift = (x0: number, y0: number, x1: number, y1: number, up: boolean): RideDef =>
  up ? { kind: 'lift', up, from: { x: x0, y: y0 + 7.2 }, to: { x: x1, y: y1 + FLOOR }, y0, y1 } : { kind: 'lift', up, from: { x: x0, y: y0 + FLOOR }, to: { x: x1, y: y1 + 7.2 }, y0, y1 };
const PIT: Spot = { x: 10.5, y: FLOOR }, HATCH: Spot = { x: 135.3, y: FLOOR }, LEFT: Spot = { x: 203.8, y: 14 }, RIGHT: Spot = { x: 250.4, y: 14 };
export const RIDES: Record<WayId, RideDef> = {
  toHalle: lift(L.exit, 0, H.lift, 0, true), toZone: lift(H.lift, 0, L.exit, 0, false),
  toRoof: lift(H.roof, H.ledge.y, D.door, 0, true), offRoof: lift(D.door, 0, H.roof, H.ledge.y, false),
  toTower: lift(H.cage, 0, C.door, 0, true), offTower: lift(C.door, 0, H.cage, 0, false),
  shaftDown: { kind: 'drop', up: false, from: PIT, to: LEFT, y0: 0, y1: WAYS.shaftDown.y }, shaftUp: { kind: 'climb', up: true, from: LEFT, to: PIT, y0: K.up.b.y, y1: 0 },
  hatchDown: { kind: 'drop', up: false, from: HATCH, to: RIGHT, y0: 0, y1: WAYS.hatchDown.y }, hatchUp: { kind: 'climb', up: true, from: RIGHT, to: HATCH, y0: K.down.c.y, y1: 0 },
  chute: { kind: 'drop', up: false, from: { x: D.chute, y: 4.4 + FLOOR }, to: { x: WAYS.chute.x, y: 19 }, y0: 4.4, y1: WAYS.chute.y, door: true },
};
/** Schächte, in die man ohne Fahrt hineinsieht */
export const PITS = [PIT, HATCH, LEFT, RIGHT];

const sm = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const c01 = (t: number) => Math.min(1, Math.max(0, t));
/** Anfahren, gleichmäßig fahren, abbremsen. `a`: Anteil für Anfahren und Bremsen */
const run = (u: number, a: number) => { u = c01(u); const v = 1 / (1 - a); return u < a ? v * u * u / (2 * a) : u > 1 - a ? 1 - v * (1 - u) ** 2 / (2 * a) : v * (u - a / 2); };

export type RidePose = 'walk' | 'stand' | 'ladder' | 'fall';
/** Tiefe der Kabine und des Materialschachts */
const IN = { lift: -3.5, drop: -2.75, climb: 0 };
const ENTER = { lift: 1.45, drop: 0.55, climb: 0.35 }, LEAVE = 0.95;

export class Ride {
  readonly def: RideDef; readonly kind: RideKind;
  /** Verschiebung vom Start- in den Zielraum */
  readonly dx: number; readonly dy: number;
  t = 0; fast = false; swapped = false; done = false;
  /** Kabinentür 0..1, zurückgelegter Anteil 0..1, Tempo in m/s */
  door = 0; part = 0; speed = 0;
  x: number; y: number; z: number; pose: RidePose = 'walk';
  /** Dauer der eigentlichen Fahrt */
  readonly len: number;
  private path: number; private x1: number; private v0: number;
  constructor(readonly id: WayId, private x0: number, private y0: number, private z0: number, vy = 0) {
    const d = this.def = RIDES[id], w = WAYS[id], dir = d.up ? 1 : -1; this.kind = d.kind;
    this.dx = d.to.x - d.from.x; this.dy = d.to.y - dir * MASS - d.from.y;
    this.x = x0; this.y = y0; this.z = z0;
    const end = d.kind === 'climb' ? w.y - 1.9 : w.y;
    this.x1 = d.kind === 'climb' ? w.x - w.face * 0.31 : w.x; this.path = end - this.dy - y0;
    this.v0 = d.door ? 0 : Math.max(6, -vy);
    const s = Math.abs(this.path), a = (DROP ** 2 - this.v0 ** 2) / (2 * PULL);
    this.len = d.kind === 'lift' ? s / 5.6 : d.kind === 'climb' ? s / 5.2 : a < s ? (DROP - this.v0) / PULL + (s - a) / DROP : (Math.sqrt(this.v0 ** 2 + 2 * PULL * s) - this.v0) / PULL;
  }
  private get enter() { return this.kind === 'drop' && !this.def.door ? 0 : ENTER[this.kind]; }
  get total() { return this.enter + this.len + (this.kind === 'lift' ? LEAVE + this.walkOut : 0); }
  /** Aus dem Gang hinter den Lichtschranken geht es ein Stück zu Fuß weiter */
  private get walkOut() { return Math.max(0, Math.abs(this.x1 - this.def.to.x) - 0.5) / 5.2; }
  /** Ort der Kabine im Raum, in dem die Fahrt gerade ist */
  get cabin() { const d = this.def; return { x: this.swapped ? d.to.x : d.from.x, y: this.kind === 'lift' ? d.y0 + this.path * this.part + (this.swapped ? this.dy : 0) : -99 }; }
  /** Unterkante des Gebäudestücks */
  get mass() { const d = this.def, e = this.swapped ? d.to : d.from, low = d.up !== this.swapped; return { x: e.x, y: low ? e.y : e.y - MASS }; }
  /** Übergang der Raumstimmung: 0 = Start, 1 = Ziel */
  get blend() { return sm((this.part - 0.3) / 0.4); }

  step() {
    this.t += DT * (this.fast && this.kind !== 'drop' ? 2.2 : 1);
    const { kind: k, def: d, enter: e, t } = this, u = (t - e) / this.len, was = this.part, c = d.from.x;
    if (k === 'drop') { const q = Math.max(0, t - e), a = Math.min(q, (DROP - this.v0) / PULL); this.part = c01((this.v0 * a + PULL * a * a / 2 + DROP * (q - a)) / Math.abs(this.path)); } else this.part = run(u, k === 'lift' ? 0.22 : 0.06);
    this.speed = (this.part - was) * this.path / DT;
    this.y = this.y0 + this.path * this.part;
    const go = k === 'lift' ? sm((t - 0.25) / 0.85) : sm(t / Math.max(0.01, e)), end = this.x1 - this.dx;
    this.pose = k === 'drop' ? (t < e ? 'walk' : 'fall') : k === 'climb' ? (t < e ? 'walk' : 'ladder') : 'stand';
    if (k === 'lift') {
      const o = t - e - this.len, out = c01((o - 0.25) / (LEAVE - 0.25 + this.walkOut));
      this.x = o > 0 ? c + (end - c) * out : this.x0 + (c - this.x0) * go;
      this.z = o > 0 ? IN.lift * (1 - sm((o - 0.2) / (LEAVE - 0.25))) : this.z0 + (IN.lift - this.z0) * go;
      this.door = t < e ? sm(t / 0.35) * (1 - sm((t - 1.05) / 0.35)) : sm(o / 0.35);
      if ((t > 0.25 && t < 1.1) || o > 0.25) this.pose = 'walk';
    } else {
      const wait = k === 'climb' ? c + SHAFT.ladder - 0.33 : d.door ? c : this.x0;
      this.x = this.part > 0 ? wait + (end - wait) * sm(this.part * (k === 'climb' ? 1 : 1.2)) : this.x0 + (wait - this.x0) * go;
      this.z = d.door ? IN.drop * (go - sm((this.part - 0.35) / 0.3)) : this.z0 * (1 - go); this.door = d.door ? sm(t / 0.2) * (1 - sm(this.part * 9)) : 0;
    }
    // Wechsel, wenn die Bildmitte in der Mitte des Gebäudestücks liegt
    if (!this.swapped) { const mid = d.from.y + (d.up ? MASS / 2 : -MASS / 2); this.jumped = (this.y + LOOK[k] - mid) * (d.up ? 1 : -1) >= 0; if (this.jumped) this.swapped = true; } else this.jumped = false;
    if (this.swapped) { this.x += this.dx; this.y += this.dy; }
    this.done = t >= this.total;
  }
  /** In diesem Schritt gewechselt */
  jumped = false;
}
/** Endtempo und Beschleunigung im Fall */
const DROP = 17, PULL = 30;
/** Höhe der Bildmitte über den Füßen während der Fahrt */
export const LOOK = { lift: 1.75, climb: 2, drop: 0.2 };
