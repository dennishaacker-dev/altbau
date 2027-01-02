import * as THREE from 'three';
import { RIDES, SHAFT } from '../sim/ride';
import { ladder, liftStop } from './shaft';
import { H, K, STEAM, steamAge, steamAt } from '../sim/level';
import type { Game } from '../sim/game';
import { PPM } from './pix';
import { Batch, quad, type World } from './world';

/** Umschlaghalle und Kühltunnel. Noch Rohbau: feste Formen und Licht, wenig Verzierung. */
const HOT = new THREE.Color(2.2, 1.25, 0.65);

const HATCH_LADDER = RIDES.hatchDown.from.x + SHAFT.ladder, LADDERS = [RIDES.shaftUp.from.x + SHAFT.ladder, RIDES.hatchUp.from.x + SHAFT.ladder];

export class Rooms {
  private hatch: THREE.Mesh; private grate: THREE.Mesh;
  private jets: { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; i: number }[] = [];

  constructor(private w: World) {
    const m = w.mats, s = w.scene;
    const hall = new Batch(), tunnel = new Batch();
    this.hall(hall); this.tunnel(tunnel);
    hall.build(s); tunnel.build(s);
    const lid = (x0: number, x1: number, y: number, mat: THREE.Material) => {
      const b = new Batch(), g = new THREE.Group(); b.box(x0, y - 0.3, -3.2, x1, y, 2, mat, m.hazard); b.build(g); s.add(g);
      return g.children as THREE.Mesh[];
    };
    const [a, a2] = lid(H.hatch.x0, H.hatch.x1, 0.02, m.shutter); this.hatch = a; a.add(a2);
    const gb = new Batch(), gg = new THREE.Group();
    for (let x = 8.9; x < 12.2; x += 0.4) gb.box(x, -2.85, -4, x + 0.1, -2.6, 2, m.post);
    for (const z of [-3, -1, 1]) gb.box(8.8, -2.8, z, 12.2, -2.68, z + 0.12, m.post);
    gb.build(gg); this.grate = gg.children[0] as THREE.Mesh; s.add(gg);
    // Farbe der nächsten Lampen auf einer Seite der Düse
    const glow = (x: number, side: number) => { const c = new THREE.Color(0, 0, 0); for (const d of w.pool.defs) { const a = (d.x - x) * side; if (a > 0 && a < 8 && d.y < 4) c.add(new THREE.Color(d.color).multiplyScalar(d.k / (30 + a * a * 9))); } return c.multiplyScalar(0.42); };
    STEAM.forEach((q, i) => {
      const top = q.x > K.crawl.x0 && q.x < K.crawl.x1 ? K.crawl.y : K.top;
      const jet = w.fx.steam(q.x, top, glow(q.x, -1), glow(q.x, 1));
      this.jets.push({ m: jet, i });
      w.pool.defs.push({ x: q.x, y: 0.5, z: 0.7, color: 0xff8a40, k: 4.5, dist: 2.8, on: () => this.heat[i] });
    });
  }
  private heat = STEAM.map(() => 0); private lastT = 0; private spray = 0;

  private hall(b: Batch) {
    const { w } = this, m = w.mats, { left: l, right: r, hatch: h } = H;
    // Hülle: Boden mit Luke, Seiten, Rückwand mit zwei Fensterbändern
    b.box(l - 4, -5, -9, h.x0, 0, 2.1, m.floorSide, m.floorTop); b.box(h.x1, -5, -9, r + 8, 0, 2.1, m.floorSide, m.floorTop);
    b.box(h.x0, -9, -4, h.x1, 0, -3.2, m.panel); b.box(h.x0, -0.2, -9, h.x1, 0, -3.2, m.floorTop);
    for (const x of [h.x0, h.x1]) { const d = x === h.x0 ? -0.5 : 0.5; b.box(Math.min(x, x + d), 0, -3.2, Math.max(x, x + d), 0.02, 2.11, m.hazard); }
    b.box(l - 8, 0, -9, l, 26, 2.1, m.panel); b.box(r, 0, -9, r + 8, 26, 2.1, m.panel);
    for (const [y0, y1, q] of [[0, 4.2, m.corrCold], [8.2, 11.4, m.corrCold], [15.8, 26, m.corr]] as const) b.box(l, y0, -9, r, y1, -8.6, q);
    for (let x = l; x <= r; x += 5) { b.box(x - 0.35, 0, -8.7, x + 0.35, 20, -7.9, m.post); b.box(x - 0.2, 19, -8, x + 0.2, 20, 2, m.beam); }
    for (const y of [4.2, 8.2, 11.4, 15.8]) { b.box(l, y - 0.15, -8.8, r, y + 0.15, -8.2, m.beam); }
    for (let x = l + 1.6; x < r; x += 1.67) for (const y of [4.2, 11.4]) b.box(x, y, -8.55, x + 0.07, y + 4.2, -8.48, m.dark);
    b.box(l, 20, -9, r, 20.6, 2, m.beam);
    // Kranbahn: trägt Container und Steg
    for (const z of [-3, 0.4]) b.box(l, 17.6, z, r, 18, z + 0.3, m.yellow);
    b.box(148.2, 17, -3.2, 150.8, 17.6, 1, m.yellow); b.box(139, 17, -3.2, 141, 17.6, 1, m.yellow);
    const g = H.hang, c = H.walk, d = H.ledge, k = H.box;
    for (const x of [g.x0 + 0.3, g.x1 - 0.3]) for (const z of [-1.3, 0.5]) b.tube([[x, g.y, z], [149.5 + (x < 149.5 ? -0.5 : 0.5), 17, z]], 0.035, m.dark, 4);
    b.box(k.x0, 0, -1.7, k.x1, k.h, 0.85, m.contCold, m.corrCold, true); b.box(g.x0, g.y0, -1.7, g.x1, g.y, 0.85, m.cont, m.corr, true);
    b.box(c.x0, c.y0, -4.2, c.x1, c.y, 0.95, m.beam, m.floorTop);
    for (let x = c.x0 + 0.3; x < c.x1; x += 2.9) for (const z of [-2.1, 0.6]) b.tube([[x, c.y, z], [x, 17.6, z]], 0.03, m.dark, 4);
    b.box(d.x0, d.y0, -4.4, d.x1, d.y, 0.95, m.beam, m.floorTop); for (const x of [122, 126, 130]) w.strut(b, x, d.y0 - 1.6, x + 1.5, d.y0, -2.5, m.beam);
    for (let x = d.x0; x < d.x1 - 1.4; x += 2) b.add(quad(x, d.y, 2, 36 / PPM, -4), m.rail);
    b.box(131.4, 0, -3.4, 132.7, 1.05, -2, m.crate, m.crate, true);
    // gestapelte Fracht im Hintergrund
    for (const [x, y, q] of [[127.5, 0, m.cont], [133, 0, m.contCold], [133.5, 2.6, m.cont], [141.5, 0, m.contCold], [147, 0, m.cont], [147.6, 2.6, m.contCold]] as const) b.box(x, y, -7.6, x + 4.9, y + 2.55, -5.2, q, m.corrCold, true);
    // Aufzug, Dachtür, Schleuse zum Kontrollturm
    liftStop(w, b, H.lift, 0); liftStop(w, b, H.roof, d.y, 8); liftStop(w, b, H.cage, 0, 14, false); ladder(w, b, HATCH_LADDER, -0.95, 0.35);
    for (const [x0, x1] of [[H.gate, H.cage - 1.5], [H.cage + 1.5, r]]) { b.box(x0, 3, -4.9, x1, 5, 2, m.panel); b.box(x0, 0, -4.9, x1, 3, -3.2, m.panelWarm); } b.box(H.cage - 1.5, 0, -5.2, H.cage + 1.5, 5, -4.9, m.panel);
    w.station(b, H.dock);
    b.box(H.dock - 2.6, 0, -5, H.dock + 2.6, 4, -4.5, m.panel);
    for (const [x, t] of [[121.5, 0.4], [134.6, 0.25], [146, 0.3], [161.6, 0.4]]) b.box(x, -4, 5, x + t, 26, 5.3, m.dark);
    b.box(l - 6, -4, 2.1, h.x0, -1.5, 3.1, m.dark); b.box(h.x1, -4, 2.1, r + 8, -1.5, 3.1, m.dark);

    const P = (x: number, y: number, z: number, color: number, k2: number, dist: number, seed = 0) => w.pool.defs.push({ x, y, z, color, k: k2, dist, seed });
    for (const [x, y, k2, sd] of [[126, 4.2, 60, 0], [139, 4.3, 60, 0], [150, 2.95, 40, 4], [140.5, 12.6, 60, 0], [127.5, 17, 60, 6]]) w.lamp(x, y, -1.4, 0xa6ecff, k2, sd);
    P(H.gate + 2.5, 2.6, -1, 0x49ffb4, 16, 7); P(H.lift, 2.6, -0.8, 0x49ffb4, 14, 7); P(H.roof, d.y + 2.3, -1.4, 0x49ffb4, 14, 7); P(149.5, 7.4, 0, 0xff8a40, 26, 10); P(135.5, 1.2, -1.8, 0xff3a20, 12, 6); P(155, 9, -4, 0xff7a3a, 30, 14); P(130, 8, -4, 0x6fd0e8, 26, 14);
    for (const x of [123, 133, 143, 153]) { w.fx.beam([x, 15.6], [x + 3.4, 15.6], [x + 4, 0], [x + 9.5, 0], -5, 0x86c8dc, 0.3); w.fx.beam([x + 2, 8], [x + 4.4, 8], [x + 3.6, 0], [x + 8, 0], -4.9, 0x86c8dc, 0.2); }
    w.flatMist.push(w.fx.mist(140, 1.2, -4.9, 42, 5, 0x3c6a72, 0x3c6a72, 0.45, 0.06)); w.flatMist.push(w.fx.mist(140, 0.5, 1.4, 42, 3, 0x35626a, 0x35626a, 0.22, 0.1, 0.3)); w.fx.mist(140, 11, -7.9, 42, 12, 0x3c6a72, 0x4a7a82, 0.3, 0.04, 0.12);
  }

  private tunnel(b: Batch) {
    const { w } = this, m = w.mats, { left: l, right: r, top: t, down: d, up: u, crawl: c } = K;
    b.box(l - 10, -5, -5, r + 10, 0, 2.1, m.floorSide, m.floorTop);
    b.box(l - 10, 0, -5.4, r + 10, 22, -4.6, m.corrCold);
    b.box(l - 10, 0, -4.6, l, 22, 2.1, m.panel); b.box(r, 0, -4.6, r + 10, 22, 2.1, m.panel); b.box(l, 14, -4.6, r, 22, 2.1, m.panel);
    b.box(u.x1, t, -4.6, d.x0, 14, 2.1, m.panel); b.box(u.x1, t - 0.14, -4.6, d.x0, t, 2.12, m.beam);
    // Rohre und Rippen entlang der Decke
    for (const [y, z, q, p] of [[2.9, -4.1, 0.24, m.pipeRust], [2.35, -4.3, 0.14, m.pipe], [3.12, -3.2, 0.1, m.pipe], [0.35, -4.2, 0.16, m.pipeRust]] as const) b.tube([[u.x1, y, z], [d.x0, y, z]], q, p, 8);
    for (let x = u.x1 + 2; x < d.x0; x += 4.2) { b.box(x, 0, -4.7, x + 0.4, t, -3.9, m.post); b.box(x, t - 0.35, -4, x + 0.4, t, 1.9, m.beam); }
    // Kriechstelle
    b.box(c.x0, c.y, -4.6, c.x1, t, 0.95, m.machine, undefined, false); b.box(c.x0 - 0.05, c.y - 0.06, 0.6, c.x1 + 0.05, c.y + 0.16, 1, m.hazard); b.box(c.x0, 0, -4.6, c.x1, c.y, -2.4, m.dark);
    b.box(K.crate.x0, 0, -1, K.crate.x1, K.crate.h, 0.75, m.crate, m.crate, true);
    // Schächte
    b.box(d.a.x0, 0, -2, r, d.a.y, 0.9, m.contCold, m.corrCold, true);
    for (const [x0, x1, y] of [[d.x0, d.b.x1, d.b.y], [d.c.x0, r, d.c.y], [l, u.a.x1, u.a.y], [u.b.x0, u.x1, u.b.y]]) { b.box(x0, y - 0.4, -3, x1, y, 0.95, m.beam, m.floorTop); b.box(x0, y - 0.1, 0.94, x1, y, 1, m.hazard); }
    for (const x of [l + 0.3, d.x0 + 0.35, r - 0.35]) b.tube([[x, 0, -4.2], [x, 14, -4.2]], 0.13, m.pipeRust, 8);
    // Düsen
    for (const s of STEAM) { b.box(s.x - 0.45, 0, -0.7, s.x + 0.45, 0.05, 0.9, m.hazard); b.box(s.x - 0.2, 0.05, -0.3, s.x + 0.2, 0.09, 0.5, m.dark); b.tube([[s.x, 0.05, -4.2], [s.x, 0.05, -0.3]], 0.07, m.pipeRust, 6); }
    // Sockel mit den Beinservos, Station
    b.box(K.servos.x - 0.6, 0, -1.9, K.servos.x + 0.6, 0.8, -0.9, m.machine, m.dark, true);
    w.station(b, K.dock); ladder(w, b, LADDERS[0], u.b.y, 14); ladder(w, b, LADDERS[1], d.c.y, 14);
    b.box(l - 10, -4, 2.1, r + 10, -1.5, 3.1, m.dark);
    for (const [x, q] of [[215.3, 0.3], [233.2, 0.25], [247.2, 0.3]]) b.box(x, -4, 5, x + q, 16, 5.3, m.dark);

    const P = (x: number, y: number, z: number, color: number, k: number, dist: number, seed = 0) => { if (y > 2.6) w.overhead(x, y, z, color, k, dist, seed); else w.pool.defs.push({ x, y, z, color, k, dist, seed }); w.fx.halo(x, y, z - 0.2, 2.4, color, 0.4); };
    P(246.8, 2.7, -1.2, 0xff8a40, 22, 9); P(240.2, 2.95, -1, 0x7fd8f0, 24, 9, 5); P(233, 2.7, -1.5, 0xff3a20, 20, 9); P(229.2, 0.8, -1.8, 0xff3a20, 9, 5); P(224.2, 2.9, -1, 0xff9a40, 16, 8); P(218.4, 2.95, -1, 0x7fd8f0, 26, 10); P(206.8, 2.8, -1.2, 0xff8a40, 14, 7);
    P(250, 11.5, -1.5, 0x7fd8f0, 30, 12); P(203.8, 11.8, -1.5, 0xff8a40, 34, 13); P(203.8, 3.2, -2, 0x30f0dc, 8, 7);
    w.fx.beam([202.4, 13.8], [205.2, 13.8], [202.2, 0], [205.4, 0], -2.9, 0xff8a4a, 0.5); w.fx.beam([248.6, 13.8], [251.5, 13.8], [248.2, 0], [251.8, 0], -2.9, 0x86c8dc, 0.4);
    // gemalter Nebel nur für die schnelle Grafik, sonst übernimmt `fog.ts`
    w.flatMist.push(w.fx.mist(227, 1.1, -3, 52, 3.4, 0x3c6a72, 0x3c6a72, 0.5, 0.08), w.fx.mist(227, 0.4, 1.4, 52, 2, 0x35626a, 0x35626a, 0.35, 0.12, 0.3));
  }

  update(g: Game, t: number) {
    const k = g.hatchOpen;
    this.hatch.visible = k < 1; this.hatch.position.y = k * k * -0.5 + (k > 0 && k < 1 ? Math.sin(t * 90) * 0.01 : 0);
    this.grate.visible = !g.open.has('grate');
    // heiße Tropfen, die der Druck mitreißt, unabhängig von der Bildrate
    this.spray += Math.min(0.1, Math.max(0, t - this.lastT)) * 55; this.lastT = t; const drops = Math.floor(this.spray); this.spray -= drops;
    for (const { m, i } of this.jets) {
      const v = steamAt(STEAM[i], g.time); this.heat[i] += (v - this.heat[i]) * 0.3;
      const [on, off] = steamAge(STEAM[i], g.time), u = m.material.uniforms; u.on.value = on; u.off.value = off; u.pre.value = v < 1 ? v * 3.3 : 0;
      if (on >= 0 && drops && Math.abs(STEAM[i].x - g.player.x) < 13) this.w.fx.emit(drops, STEAM[i].x, 0.15, 0.12, 0, STEAM[i].x < K.crawl.x1 ? 4 : 10, 2.6, HOT, 0.3, 14);
      m.visible = on >= 0 || off < 3 || v > 0;
    }
  }
}
