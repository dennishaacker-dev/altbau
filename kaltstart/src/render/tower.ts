import * as THREE from 'three';
import { liftStop } from './shaft';
import { C } from '../sim/level';
import type { Game } from '../sim/game';
import { PPM } from './pix';
import { Batch, quad, type World } from './world';

/** Kontrollturm: Foyer, Saal des Duos, Wartungsgang darüber und die Leitstelle mit Blick über die Stadt */
export class Tower {
  private vault: THREE.Object3D; private bars: THREE.Mesh[] = [];
  private heat = 0;

  constructor(private w: World) {
    const b = new Batch(), { vault: v } = C;
    this.shell(b); this.foyer(b); this.hall(b); this.duct(b); this.control(b);
    b.build(w.scene);
    // Panzertür: schweres Blatt mit Riegeln, fährt beim Aufstemmen nach oben
    const d = new Batch(), g = new THREE.Group(), m = w.mats, x0 = v.x0 + 0.15, x1 = v.x1 - 0.15;
    d.box(x0, 0, -3.2, x1, v.h, 1, m.shutter); for (const y of [0.35, 1.3, 2.25]) d.box(x0 - 0.08, y, -3, x1 + 0.08, y + 0.22, 1.06, m.post);
    d.box(x0 - 0.02, 0, 0.9, x1 + 0.02, 0.3, 1.08, m.hazard);
    d.build(g); w.scene.add(g); this.vault = g;
    w.pool.defs.push({ x: v.x0 - 0.8, y: 2.4, z: 0.4, color: 0xffa040, k: 16, dist: 7, on: () => this.heat });
  }

  private shell(b: Batch) {
    const m = this.w.mats, { left: l, right: r, ceil: c, top } = C;
    b.box(l - 10, -5, -7, top.x0, 0, 2.1, m.floorSide, m.floorTop);
    b.box(l - 10, 0, -7, l, 26, 2.1, m.panel); b.box(r, 0, -7, r + 10, 26, 2.1, m.panel);
    b.box(l - 10, c, -7, r + 10, 27, 2.1, m.panel); b.box(l, c - 0.18, -7, r, c, 2.15, m.beam);
    // Sockel der Leitstelle, vorn aufgeschnitten
    b.box(top.x0, -5, -7, r, top.y, 2.1, m.corrCold); b.box(top.x0, top.y - 0.35, -7, r, top.y, 2.14, m.beam, m.floorTop);
    for (let y = 1.4; y < 11; y += 2.4) for (let x = top.x0 + 2; x < r - 2; x += 3.2) b.box(x, y, 2.1, x + 1.5, y + 0.5, 2.16, m.dark);
    for (const [x, q] of [[406.6, 0.3], [420.4, 0.25], [433.2, 0.3], [447, 0.25]]) b.box(x, -4, 5, x + q, 26, 5.3, m.dark);
    b.box(l - 10, -4, 2.1, r + 10, -1.5, 3.1, m.dark);
  }

  private foyer(b: Batch) {
    const { w } = this, m = w.mats, { left: l, vault: v, step: s, duct: u } = C;
    // Hohe Halle: Betonrippen, schmale Lichtbänder, großes Wappen
    b.box(l, 0, -7, v.x1, C.ceil, -6.4, m.panel);
    const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.66, 0.74) });
    for (let x = l + 1; x < v.x0; x += 3.1) { b.box(x, 0, -6.4, x + 0.5, C.ceil, -5.6, m.post); b.box(x + 0.21, 3.6, -5.6, x + 0.28, 12, -5.55, strip); }
    b.box(C.door - 1.5, 0, -5.6, C.door + 1.5, 3.1, -4.9, m.panel); liftStop(w, b, C.door, 0);
    b.box(s.x0, s.y - 0.4, -4, s.x1, s.y, 0.95, m.beam, m.floorTop); b.box(s.x0, s.y - 0.12, 0.95, s.x1, s.y, 1, m.hazard);
    for (const x of [s.x0 + 0.3, s.x1 - 0.3]) b.tube([[x, s.y, -3], [x, C.ceil, -3]], 0.05, m.dark, 4);
    for (let x = s.x0; x + 1.5 < s.x1; x += 1.6) b.add(quad(x, s.y, 1.6, 36 / PPM, -3.6), m.rail);
    const [sw, sh] = (m.neonCorp.userData.size as number[]).map(q => q * 2.2); b.box(l + 2, 8.6, -5.5, l + 2 + sw, 8.6 + sh, -5.3, m.neonCorp, undefined, true);
    // Empfang, verlassen
    b.box(409, 0, -1.9, 411.4, 1.1, -1.2, m.machine, m.dark); b.box(409.3, 1.1, -1.8, 409.9, 1.5, -1.7, strip);
    // Trennwand mit Rahmen der Panzertür
    b.box(v.x0, v.h, -7, v.x1, u.y - 0.4, 1.9, m.panelWarm);
    b.box(v.x0 - 0.15, v.h, -3.4, v.x1 + 0.15, v.h + 0.35, 1.95, m.hazard); b.box(v.x0 - 0.12, 0, -3.6, v.x1 + 0.12, v.h, -3.2, m.post);
    this.light(407, 3.9, -1.5, 0xa6ecff, 20, 9); this.light(403, 2.6, -0.8, 0x49ffb4, 14, 7); this.light(404.5, 8.8, -3.4, 0x49c8ff, 40, 12); this.light(411.6, 2.6, -0.6, 0xff9a40, 16, 7);
    this.w.lamp(406.6, 4.6, -1.4, 0xa6ecff, 46);
  }

  private hall(b: Batch) {
    const { w } = this, m = w.mats, { vault: v, cover: c, deck: d, s1, s2, s3, top, duct: u } = C, y = u.y - 0.4;
    // Serverreihen hinter Glas
    b.box(v.x1, 0, -7, top.x0, C.ceil, -6.5, m.corrCold);
    for (let x = v.x1 + 0.6, i = 0; x + 2.2 < 434; x += 2.5, i++) for (const q of [3.3, 6.1]) b.box(x, q, -6.5, x + 2.15, q + 2.45, -5.9, (i + q | 0) % 3 ? m.machine : m.dark, undefined, true);
    for (const q of [3.1, 5.95, 8.75]) b.box(v.x1, q, -6.5, 434, q + 0.15, -5.4, m.beam);
    for (const [q, r, p] of [[9.1, 0.22, m.pipeRust], [8.7, 0.12, m.pipe]] as const) b.tube([[v.x1, q, -3.4], [434, q, -3.4]], r, p, 8);
    b.box(c.x0, 0, -1, c.x1, c.h, 0.75, m.crate, m.crate, true);
    b.box(d.x0, d.y - 0.3, -2.6, d.x1, d.y, 0.95, m.beam, m.floorTop); b.box(d.x0, d.y - 0.1, 0.95, d.x1, d.y, 1, m.hazard);
    for (const x of [d.x0 + 0.2, d.x1 - 0.3]) for (const z of [-2.4, 0.7]) b.tube([[x, d.y, z], [x, y, z]], 0.04, m.dark, 4);
    for (const x of [418, 429.4]) { b.box(x, y - 0.35, -2, x + 0.5, y, 1, m.beam); }
    // Schacht
    b.box(s1.x0, 0, -2, top.x0, s1.y, 0.9, m.contCold, m.corrCold, true);
    for (const [x0, x1, q] of [[s2.x0, s2.x1, s2.y], [s3.x0, top.x0, s3.y]]) { b.box(x0, q - 0.4, -3, x1, q, 0.95, m.beam, m.floorTop); b.box(x0, q - 0.1, 0.95, x1, q, 1, m.hazard); }
    for (const x of [434.3, 437.7]) b.tube([[x, 0, -4.4], [x, C.ceil, -4.4]], 0.13, m.pipeRust, 8);
    for (const [x, k] of [[421, 0], [430.6, 4]]) { w.lamp(x, 4.6, -1.4, 0xa6ecff, 56, k); w.fx.beam([x - 0.4, 4.5], [x + 0.4, 4.5], [x - 2, 0], [x + 2, 0], -1.25, 0x8ad8f0, 0.22); }
    this.light(417, 2.8, -1.2, 0xff3a20, 24, 9); this.light(425.8, 2.5, -1.4, 0xff8a40, 16, 8); this.light(436.3, 4.4, -1.6, 0xff8a40, 22, 9, true); this.light(439.7, 7.8, -1.6, 0x7fd8f0, 30, 10); this.light(435.5, 8.2, -1.4, 0xff8a40, 30, 10, true); w.lamp(439.7, 12, -1.4, 0xa6ecff, 46);
    w.flatMist.push(w.fx.mist(425, 1.1, -4.6, 26, 4.5, 0x3c6a72, 0x3c6a72, 0.45, 0.07)); w.flatMist.push(w.fx.mist(420, 0.5, 1.4, 42, 3, 0x35626a, 0x35626a, 0.2, 0.1, 0.3));
  }

  private duct(b: Batch) {
    const { w } = this, m = w.mats, { duct: u, vault: v } = C, y = u.y;
    for (const [x0, x1] of [u.a, u.b]) {
      b.box(x0, y - 0.4, -4.4, x1, y, 0.95, m.beam, m.floorTop); b.box(x0, y - 0.12, 0.95, x1, y, 1, m.hazard);
      for (let x = x0 + 0.4; x < x1; x += 3.2) { b.box(x, y, -4.9, x + 0.35, C.ceil, -4.4, m.post); b.tube([[x, y + 3.9, -4.4], [x, y + 3.9, 0.8]], 0.05, m.pipe, 4); }
    }
    // Abgerissener Steg: hängende Gitter an der Lücke
    w.strut(b, u.a[1], y - 0.2, u.a[1] + 0.7, y - 1.5, 0.3, m.beam); w.strut(b, u.b[0], y - 0.2, u.b[0] - 0.5, y - 1.2, -1.2, m.beam);
    for (const [q, r, p] of [[14.6, 0.3, m.pipe], [14.05, 0.16, m.pipeRust], [15.3, 0.2, m.pipeRust]] as const) b.tube([[v.x1, q, -3.6], [C.top.x0, q, -3.6]], r, p, 8);
    b.cable([413, 14.2, 0.4], [424, 14, 0.4], 1, m.dark, 0.05); b.cable([424, 14, 0.4], [437, 14.4, 0.4], 0.8, m.dark, 0.05);
    w.lamp(413.4, y + 3.2, -1.4, 0xa6ecff, 40, 3); this.light(419.8, y + 1.6, -2.6, 0xff3a20, 26, 9); this.light(427.4, y + 2.6, -1.1, 0xff9a40, 18, 8); w.lamp(433.6, y + 3.2, -1.4, 0xa6ecff, 40);
  }

  private control(b: Batch) {
    const { w } = this, m = w.mats, { top, right: r, ceil: c, goal } = C, y = top.y;
    // Fensterfront: Brüstung, Pfosten und Sturz, dahinter die Stadt
    b.box(top.x0, y, -5.2, r, y + 0.75, -4.8, m.panelWarm); b.box(top.x0, c - 0.9, -5.2, r, c, -4.8, m.panelWarm); b.box(top.x0, y, -7, top.x0 + 0.6, c, -4.8, m.post);
    for (let x = top.x0 + 3; x < r; x += 3.5) b.box(x, y + 0.75, -5.1, x + 0.22, c - 0.9, -4.9, m.dark);
    b.box(top.x0, y + 3.1, -5.06, r, y + 3.2, -4.94, m.dark);
    // Pulte entlang der Front und das Hauptpult
    for (const x of [445, 448.4, 458.2]) { b.box(x, y, -4.4, x + 2.15, y + 1, -3.4, m.dark); b.box(x + 0.1, y + 1, -4.2, x + 2.05, y + 1.9, -4.1, m.machine, undefined, true); }
    const g = goal.x; b.box(g - 1.2, y, -2.6, g + 1.2, y + 0.95, -1.5, m.machine, m.dark, true); b.box(g - 0.45, y + 0.95, -2.3, g + 0.45, y + 1, -1.7, m.lampO);
    for (const q of [-1.7, 1.55]) { b.box(g + q, y, -2.6, g + q + 0.16, y + 3.2, -2.4, m.post); this.bar(g + q + 0.08, y + 1.7); }
    b.box(g - 1.7, y + 3.2, -2.7, g + 1.71, y + 3.45, -2.2, m.beam);
    for (let x = top.x0 + 2; x < r; x += 5) b.box(x, c - 0.3, -1.5, x + 1.6, c - 0.18, -0.9, m.lampW);
    this.light(443.5, y + 3.4, -0.6, 0xa6ecff, 22, 10); this.light(449, y + 2.2, -2.6, 0x49ffb4, 12, 7); this.light(g, y + 2.3, -0.9, 0xffa040, 26, 9); this.light(460, y + 2.6, -1.6, 0x7fd8f0, 16, 8);
    w.flatMist.push(w.fx.mist(451, y + 0.7, -4, 22, 2.4, 0x3c6a72, 0x3c6a72, 0.25, 0.06));
  }

  private bar(x: number, y: number) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.4, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff })); o.position.set(x, y, -2.36); this.w.scene.add(o); this.bars.push(o);
  }
  private light(x: number, y: number, z: number, color: number, k: number, dist: number, top = false) { if (top) this.w.overhead(x, y, z, color, k, dist); else this.w.pool.defs.push({ x, y, z, color, k, dist }); this.w.fx.halo(x, y, z - 0.2, 2.4, color, 0.35); }

  update(g: Game, t: number) {
    const k = g.vaultOpen, e = Math.max(0, (k - 0.2) / 0.8);
    this.vault.position.y = e * e * (C.vault.h - 0.1) + (k > 0 && k < 1 ? Math.sin(t * 90) * 0.01 : 0);
    this.heat = k > 0 && k < 1 ? 1 : 0.5 + 0.1 * Math.sin(t * 2);
    for (const o of this.bars) (o.material as THREE.MeshBasicMaterial).color.setRGB(4, 1.7, 0.4).multiplyScalar(0.65 + 0.35 * Math.sin(t * 1.8));
  }
}
