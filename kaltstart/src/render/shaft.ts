import * as THREE from 'three';
import { C, D, H, L } from '../sim/level';
import { MASS, PITS, SHAFT, type Ride } from '../sim/ride';
import type { Game } from '../sim/game';
import { PPM } from './pix';
import { Batch, type World } from './world';

/** Ebene, auf der bei vollem Bild nur noch das Gebäudestück gezeichnet wird */
export const RIDE_LAYER = 2;
/** Vorderkante des Gebäudestücks */
export const CUT = 3.15;
const STOPS: [number, number][] = [[L.exit, 0], [H.lift, 0], [H.roof, H.ledge.y], [H.cage, 0], [D.door, 0], [C.door, 0]];
const WIDE = 15, LIT = [1.2, 1, 0.9, 1.1];

/** Halt eines Aufzugs: Rahmen und Führungsschienen. Die Kabine selbst fährt zum nächsten Halt mit */
export function liftStop(w: World, b: Batch, x: number, y: number, rails = 0, sign = true) {
  const m = w.mats;
  for (const s of [-1, 1]) {
    b.box(Math.min(x + s * 1.2, x + s * 1.5), y, -4.85, Math.max(x + s * 1.2, x + s * 1.5), y + 3, -2.25, m.post);
    b.box(Math.min(x + s * 1.2, x + s * 1.3), y, -2.25, Math.max(x + s * 1.2, x + s * 1.3), y + 3, -2.2, m.hazard);
    if (rails) b.tube([[x + s * 1.32, y + 3, -3.6], [x + s * 1.32, y + 3 + rails, -3.6]], 0.07, m.pipe);
  }
  b.box(x - 1.5, y + 2.75, -2.45, x + 1.5, y + 3, -2.2, m.beam); b.box(x - 0.3, y + 2.82, -2.2, x + 0.3, y + 2.92, -2.12, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 4.4, 2.8) }));
  if (sign) b.box(x - 0.5, y + 3.08, -2.35, x - 0.5 + 32 / PPM * 1.05, y + 3.08 + 18 / PPM, -2.2, m.neonC, undefined, true);
  w.pool.defs.push({ x, y: y + 2.5, z: -1.5, color: 0x49ffb4, k: 3, dist: 5 });
}
/** Leiter an einer rechten Schachtwand */
export function ladder(w: World, b: Batch, x: number, y0: number, y1: number) {
  for (const z of [-0.32, 0.32]) b.tube([[x, y0, z], [x, y1, z]], 0.035, w.mats.yellow, 5);
  for (let y = Math.ceil(y0 / 0.35) * 0.35; y < y1; y += 0.35) b.tube([[x, y, -0.32], [x, y, 0.32]], 0.022, w.mats.pipe, 4);
  for (let y = y0 + 0.5; y < y1; y += 2) b.box(x, y, -0.34, x + 0.24, y + 0.08, 0.34, w.mats.dark);
}

/** Das Gebäudestück zwischen zwei Räumen im Querschnitt, samt Fahrkorb */
export class ShaftView {
  private rig = new THREE.Group(); private rails = new THREE.Group(); private rungs = new THREE.Group(); private stub = new THREE.Group();
  private cabin = new THREE.Group(); private leaves: THREE.Object3D[] = []; private hatch: THREE.Mesh;
  private at = { x: 0, y: -999 }; private keep = false; private last: Ride | null = null;
  /** Füllt das ganze Bild: die übrige Welt braucht nicht gezeichnet zu werden */
  full = false; /** 0..1, wie viel vom Bild das Gebäudestück einnimmt */ cover = 0;
  private cage = { x: 0, y: -999 };

  constructor(private w: World) {
    const m = w.mats, s = w.scene, r = this.rig, h = SHAFT.half;
    // Alles hinter der Schnittfläche auf „ganz fern“ setzen: dahinter liegt der Boden des Raums, der sonst im Weg wäre
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 2, MASS), new THREE.ShaderMaterial({
      depthFunc: THREE.AlwaysDepth,
      vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.004,.006,.008,1.);gl_FragDepth=.9999;}',
    }));
    hole.position.set(0, MASS / 2, CUT - 0.02); hole.renderOrder = 4; r.add(hole);
    const b = new Batch();
    for (let n = 0; n <= 3; n++) {
      const y = n * 4, y0 = Math.max(0, y - 0.3), y1 = Math.min(MASS, y + 0.3);
      for (const [x0, x1] of [[-WIDE, -h], [h, WIDE]]) {
        b.box(x0, y0, -5, x1, y1, CUT, m.floorSide, m.beam); b.box(x0, y1 - 0.1, CUT, x1, y1, CUT + 0.03, n === 3 ? m.beam : m.hazard);
      }
      if (n) for (const q of [-1, 1]) b.box(q < 0 ? -h : h - 0.28, y - 0.12, -4.9, q < 0 ? -h + 0.28 : h, y + 0.12, CUT - 0.1, m.beam);
    }
    // Schacht: Rückwand mit Rippen, Kabeln und Lampen, Seitenwände
    b.box(-h, 0, -5.3, h, MASS, -5, m.panel);
    for (const q of [-1, 1]) b.box(q < 0 ? -h - 0.35 : h, 0, -5, q < 0 ? -h : h + 0.35, MASS, CUT, m.panel);
    for (let y = 1; y < MASS; y += 2) b.box(-h, y, -5, h, y + 0.14, -4.88, m.post);
    for (const [x, q, c] of [[-1.58, 0.05, m.pipeRust], [-1.46, 0.035, m.pipe], [1.55, 0.06, m.pipe]] as const) b.tube([[x, 0, -4.9], [x, MASS, -4.9]], q, c);
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.3, 0.9) }), cold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.6, 2.9) });
    for (let n = 0; n < 3; n++) { b.box(-h, n * 4 + 2.2, -1.2, -h + 0.08, n * 4 + 2.34, 0.6, lamp); b.box(h - 0.08, n * 4 + 2.2, -4.2, h, n * 4 + 2.34, -2.4, lamp); }
    this.storeys(b, cold, lamp);
    b.build(r);
    const g = new Batch(); for (const q of [-1, 1]) { g.box(q * 1.42 - 0.08, 0, -3.75, q * 1.42 + 0.08, MASS, -3.45, m.beam); } g.build(this.rails); r.add(this.rails);
    const l = new Batch(); ladder(w, l, SHAFT.ladder, 0, MASS); l.build(this.rungs); r.add(this.rungs);
    // Ansatz unter dem Stück, damit man von oben nicht ins Leere sieht
    const t = new Batch(); t.box(-h, -4, -5.3, h, 0, -5, m.panel); for (const q of [-1, 1]) t.box(q < 0 ? -h - 0.35 : h, -4, -5, q < 0 ? -h : h + 0.35, 0, 2, m.panel); t.build(this.stub); r.add(this.stub);
    this.build(cold);
    this.hatch = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.9, 0.06), m.shutter); this.hatch.position.set(D.chute, 0, -1.98); this.hatch.castShadow = true; s.add(this.hatch);
    for (const o of [r, this.cabin]) { s.add(o); o.traverse(q => { q.layers.enable(RIDE_LAYER); if (q instanceof THREE.Mesh && q.renderOrder === 0) q.renderOrder = 5; }); }
    // Lampen in den Stockwerken wandern mit
    const lit = (x: number, y: number, z: number, color: number, k: number, dist: number) => w.pool.defs.push({ x: 0, y: -999, z, color, k, dist, ride: true, at: v => v.set(this.at.x + x, this.at.y + y, z), on: () => (r.visible ? 1 : 0) });
    for (let n = 0; n < 3; n++) { lit(-0.9, n * 4 + 2.2, 0.2, 0xff9a4a, 13 * LIT[n], 7); lit(-5.2, n * 4 + 2.9, 0.6, [0x7fd8f0, 0xff8a40, 0x6fe0c0][n], 26, 9); lit(5.4, n * 4 + 2.9, 0.6, [0xff8a40, 0x8fdcf2, 0xff5a30][n], 26, 9); }
    w.pool.defs.push({ x: 0, y: -999, z: -3, color: 0xd8f4ff, k: 7, dist: 5, ride: true, at: v => v.set(this.cage.x, this.cage.y + 2.3, -2.9), on: () => (this.cabin.visible && this.riding ? 1 : 0) });
  }
  private riding = false;

  /** Was man auf den drei Stockwerken links und rechts vom Schacht sieht */
  private storeys(b: Batch, cold: THREE.Material, lamp: THREE.Material) {
    const m = this.w.mats, f = (n: number) => n * 4 + 0.3, h = 3.4;
    const back = [[m.corrCold, m.panelWarm], [m.brick, m.corrCold], [m.corrCold, m.corr]];
    for (let n = 0; n < 3; n++) {
      const y = f(n);
      b.box(-WIDE, y, -3.4, -2.1, y + h, -3, back[n][0]); b.box(2.1, y, -3.4, WIDE, y + h, -3, back[n][1]);
      for (const x of [-9.2, 8.8]) b.box(x, y, -3, x + 0.3, y + h, CUT - 0.05, m.panel);
      for (const x of [-5.9, 4.7]) { b.box(x, y + h - 0.16, -0.3, x + 1.4, y + h - 0.04, 0.1, n === 1 ? lamp : cold); }
      // Rohre unter der Decke
      for (const [dy, z, r, q] of [[0.35, -2.6, 0.16, m.pipeRust], [0.7, -2.7, 0.09, m.pipe]] as const) { b.tube([[-WIDE, y + h - dy, z], [-2.1, y + h - dy, z]], r, q, 7); b.tube([[2.1, y + h - dy, z], [WIDE, y + h - dy, z]], r, q, 7); }
    }
    // Unten: Pumpen links, Lager rechts
    for (const x of [-4.2, -7.2]) { b.tube([[x, f(0), -1.6], [x, f(0) + 2, -1.6]], 0.62, m.pipe, 12); b.tube([[x, f(0) + 2, -1.6], [x, f(0) + h, -1.6]], 0.14, m.pipeRust, 7); b.box(x - 0.7, f(0), -2.2, x + 0.7, f(0) + 0.2, -0.9, m.hazard); }
    b.box(-5.9, f(0), -2.9, -5.1, f(0) + 1.5, -2.2, m.machine, m.dark, true);
    for (const [x, y] of [[2.9, 0], [4.3, 0], [3.5, 1], [6.6, 0]]) b.box(x, f(0) + y, -2.5, x + 1.3, f(0) + y + 1, -1.3, m.crate, m.crate, true);
    // Mitte: Wohnflur links, Büro mit Fenstern rechts
    for (const x of [-3.9, -7.4]) { b.box(x - 0.56, f(1), -3, x + 0.56, f(1) + 2.25, -2.94, m.door, undefined, true); b.box(x - 0.2, f(1) + 2.4, -3, x + 0.2, f(1) + 2.5, -2.9, m.lampO); }
    b.box(-6.3, f(1) + 1.1, -3, -5, f(1) + 2.1, -2.95, m.window, undefined, true);
    for (const x of [2.7, 4.8, 6.9]) b.box(x, f(1) + 0.9, -3, x + 1.69, f(1) + 2.2, -2.95, m.window, undefined, true);
    b.box(3.2, f(1), -1.7, 5.6, f(1) + 0.8, -0.9, m.machine, m.dark);
    // Oben: Lüftung links, Schaltschränke rechts
    for (const x of [-3.6, -5.2, -7.6]) b.box(x, f(2) + 0.1, -3, x + 1.25, f(2) + 1.1, -2.2, m.ac, undefined, true);
    b.box(-8.9, f(2) + 1.7, -2.8, -2.1, f(2) + 2.4, -1.9, m.duct);
    for (const x of [2.8, 4, 6.4, 7.5]) b.box(x, f(2), -3, x + 0.95, f(2) + 2, -2.3, m.locker, m.dark, true);
  }

  private build(cold: THREE.Material) {
    const m = this.w.mats, b = new Batch(), c = this.cabin;
    b.box(-1.18, 0, -4.8, 1.18, 0.06, -2.5, m.beam, m.floorTop); b.box(-1.18, 2.6, -4.8, 1.18, 2.72, -2.5, m.beam); b.box(-1.18, 0, -4.8, 1.18, 2.6, -4.74, m.corrCold);
    for (const q of [-1, 1]) { b.box(q < 0 ? -1.18 : 1.1, 0, -4.8, q < 0 ? -1.1 : 1.18, 2.6, -2.5, m.post); b.tube([[q * 1, 1, -4.6], [q * 1, 1, -2.7]], 0.03, m.pipe); }
    b.tube([[-1, 1, -4.6], [1, 1, -4.6]], 0.03, m.pipe); b.box(-0.6, 2.54, -4.2, 0.6, 2.6, -3.2, cold);
    b.box(-0.9, 2.72, -4.2, 0.9, 2.95, -3, m.dark); b.tube([[0, 2.9, -3.6], [0, 24, -3.6]], 0.035, m.dark, 4);
    b.build(c);
    const glass = new THREE.MeshBasicMaterial({ color: 0x9fe0e8, transparent: true, opacity: 0.08, depthWrite: false });
    for (const q of [-1, 1]) {
      const d = new Batch(), x0 = q < 0 ? -1.1 : 0, x1 = x0 + 1.1;
      d.box(x0, 0.02, -2.5, x1, 0.16, -2.44, m.hazard); d.box(x0, 2.42, -2.5, x1, 2.6, -2.44, m.post);
      for (const x of [x0, x1 - 0.045]) d.box(x, 0.16, -2.5, x + 0.045, 2.42, -2.44, m.post);
      const g = new THREE.Group(); d.build(g); const p = new THREE.Mesh(new THREE.PlaneGeometry(1.01, 2.26), glass); p.position.set((x0 + x1) / 2, 1.29, -2.45); p.renderOrder = 3; g.add(p); c.add(g); this.leaves.push(g);
    }
  }

  update(g: Game, x: number, y: number, half: number, wide: number) {
    const r = g.ride, p = g.player, d2 = (q: { x: number; y: number }) => Math.hypot(q.x - x, q.y - y);
    this.riding = !!r;
    if (r) { Object.assign(this.at, r.mass); this.keep = true; this.last = r; this.rails.visible = r.kind === 'lift'; this.rungs.visible = r.kind !== 'lift' && !r.def.door; } else {
      // Nach der Ankunft bleibt das Stück stehen, bis es aus dem Bild ist
      if (this.keep && (Math.abs(p.x - this.at.x) > 13 || this.at.y > y + half + 1 || this.at.y + MASS < y - half - 1)) this.keep = false;
      if (!this.keep) {
        const q = PITS.find(q => Math.abs(q.x - x) < 24 && d2(q) < 30);
        if (q) { Object.assign(this.at, { x: q.x, y: q.y < 0 ? q.y - MASS : q.y }); this.rails.visible = false; this.rungs.visible = true; } else this.at.y = -999;
      }
    }
    this.stub.visible = this.at.y === 14;
    this.rig.visible = this.at.y > -900 && this.at.y < y + half + 2 && this.at.y + MASS > y - half - 2; this.rig.position.set(this.at.x, this.at.y, 0);
    const lo = y - half, hi = y + half, seen = Math.min(hi, this.at.y + MASS) - Math.max(lo, this.at.y);
    this.cover = this.riding && r!.part > 0 ? Math.min(1, Math.max(0, seen / (half * 2))) : 0;
    this.full = this.cover > 0.999 && Math.abs(x - this.at.x) + wide < WIDE;
    // Fahrkorb: fährt mit, sonst wartet er am nächsten Halt
    if (r?.kind === 'lift') { const q = r.cabin; this.cage.x = q.x; this.cage.y = q.y + Math.sin(g.time * 61) * Math.min(1, Math.abs(r.speed) / 7) * 0.008; }
    else { const s = STOPS.reduce((a, q) => (Math.hypot(q[0] - x, q[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? q : a)); [this.cage.x, this.cage.y] = s; }
    this.cabin.visible = Math.abs(this.cage.x - x) < wide + 4 && Math.abs(this.cage.y - y) < half + 5; this.cabin.position.set(this.cage.x, this.cage.y, 0);
    const open = r?.kind === 'lift' ? r.door : 0; this.leaves[0].position.x = -open * 0.98; this.leaves[1].position.x = open * 0.98; for (const l of this.leaves) l.position.z = open > 0 ? 0.02 : 0;
    const lift = r?.def.door && !r.swapped ? r.door : 0; this.hatch.position.y = 4.4 + 1.2 + lift * 1.75; this.hatch.scale.y = 1 - lift * 0.8;
  }
  /** Ausdehnung des Gebäudestücks */
  get solid() { return this.rig.visible ? { x: this.at.x, y: this.at.y, wide: WIDE, high: MASS } : null; }
  /** Laufende Fahrt */
  get ride() { return this.riding ? this.last : null; }
}
