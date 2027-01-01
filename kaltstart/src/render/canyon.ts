import * as THREE from 'three';
import { CANYON, WIPE } from '../intro';
import { rng } from './pix';
import type { Roofs } from './roofs';
import { Batch, quad, type World } from './world';

/** Häuserschlucht der Anfangsszene. Ein Abschnitt von 96 m läuft endlos durch. */
export class Canyon {
  private roll = new THREE.Group(); private still = new THREE.Group(); private wipe: THREE.Mesh;
  private cars: { o: THREE.Object3D; v: number }[] = [];
  private dist = 0;
  private lamps: { x: number; y: number; z: number; color: number }[] = [];

  constructor(w: World, roofs: Roofs) {
    const m = w.mats, P = CANYON.period, skins = [m.brick, m.corrCold, m.panel, m.corr, m.panelWarm], seg = new THREE.Group(), b = new Batch(), r = rng(71);
    const row = (z: number, lo: number, hi: number, wMin: number, wMax: number, gap: number, seed: number, lit: number) => {
      for (let x = 0, i = 0; x < P - wMin * 0.6; i++) {
        const wd = Math.min(P - x - 0.5, wMin + r() * (wMax - wMin)), top = lo + r() * (hi - lo), q = z - r() * 2.5;
        roofs.tower(b, x, x + wd, -22, top, q, skins[(i * 2 + seed) % 5], seed * 50 + i, lit);
        b.box(x - 0.15, top, q - 5, x + wd + 0.15, top + 0.3, q + 0.15, m.beam); w.snowCap(b, x, x + wd, top + 0.3, q - 1.5, q + 0.1);
        if (r() < 0.6) b.tube([[x + wd * 0.3, top, q - 2], [x + wd * 0.3, top + 2 + r() * 4, q - 2]], 0.07, m.pipe, 5);
        if (r() < 0.6) b.box(x + wd * 0.55, top, q - 3, x + wd * 0.55 + 2, top + 1.3, q - 1, m.ac);
        x += wd + 0.6 + r() * gap;
      }
    };
    row(-24, 13, 27, 7, 13, 3, 1, 0.5); row(-12, 6, 17, 6, 11, 9, 2, 0.42); row(1.6, 4.4, 7.2, 8, 13, 7, 3, 0.3);
    // Leuchtreklamen, teils hochkant an Auslegern
    for (const [x, y, z, q, k] of [[6, 11, -11.6, m.neonFood, 2.6], [27, 14, -11.4, m.neonHotel, 2.6], [45, 9.6, -11.4, m.neonCorp, 3], [63, 13, -11.4, m.neonAd, 3], [82, 10.4, -11.4, m.neonC, 2.6]] as const) {
      const [sw, sh] = (q.userData.size as number[]).map(s => s * k); b.box(x, y, z, x + sw, y + sh, z + 0.2, q, undefined, true);
      for (const h of [0.2, 0.8]) b.box(x + sw * h, y - 0.5, z - 1.5, x + sw * h + 0.12, y + sh + 0.2, z, m.beam);
    }
    // Hochstraße unter dem Flugweg und Brücken zwischen den Häusern
    b.box(0, 3.4, -9.4, P, 3.9, -7, m.beam, m.floorTop); for (let x = 0; x < P; x += 2) b.add(quad(x, 3.9, 2, 1.1, -7), m.rail);
    for (let x = 4; x < P; x += 12) b.box(x, -22, -8.8, x + 0.8, 3.4, -7.8, m.post);
    for (const [x, y] of [[20, 16], [72, 15]]) { b.box(x, y, -24, x + 3.2, y + 2.6, -10, m.panel); b.box(x + 0.2, y + 0.8, -10, x + 3, y + 1.7, -9.95, m.window); }
    for (const [x, y] of [[14, 12.5], [39, 15], [66, 13.5], [88, 15.5]]) b.cable([x, y, -11], [x + 9, y + 1, 2], 1.4, m.dark, 0.05);
    b.build(seg);
    const two = seg.clone(); two.position.x = P; this.roll.add(seg, two);
    for (const [x, y, z, c, s] of [[9, 12, -10.6, 0xffa040, 7], [30, 14.8, -10.6, 0xff5a9a, 6], [48, 10.4, -10.6, 0x49c8ff, 7], [67, 13.8, -10.6, 0xff4a7a, 8], [85, 11, -10.6, 0x49ffb4, 5]]) {
      this.lamps.push({ x, y, z: z + 2, color: c });
      for (const k of [0, P]) { const h = w.fx.halo(x + k, y, z, s, c, 0.45); this.roll.add(h); }
    }
    for (const l of this.lamps) w.pool.defs.push({ x: 0, y: l.y, z: l.z, color: l.color, k: 60, dist: 15, at: v => v.set(this.wrap(l.x), l.y, l.z), on: () => this.still.visible ? 1 : 0 });
    // Verkehr: eigene Spur langsam, Gegenspur schnell
    for (const [x, y, z, v, left] of [[-26, 13.4, -7.5, 2.5, 1], [6, 14.2, -9, 3.4, 1], [24, 12.9, -8, 1.9, 1], [-8, 8.6, -5.6, 33, 0], [18, 8.3, -6, 31, 0], [34, 9, -5.8, 36, 0]]) {
      const o = w.car(left ? -1 : 1, left ? 0xffe0b0 : 0xffc080, 1.15); o.position.set(x, y, z); this.still.add(o); this.cars.push({ o, v });
    }
    this.still.position.x = CANYON.x; this.roll.position.x = CANYON.x;
    const haze = w.fx.mist(CANYON.x, 2.5, -10, 110, 15, 0xe07038, 0xe07038, 0.6, 0.05, 0.1), low = w.fx.mist(CANYON.x, 3.4, -3, 110, 8, 0xc8643a, 0xc8643a, 0.42, 0.09); this.still.attach(haze); this.still.attach(low);
    // Haus dicht vor der Kamera, hinter dem der Schnitt in den Hof liegt
    const c = new Batch(); roofs.tower(c, -WIPE.w / 2, WIPE.w / 2, -20, 40, 0, m.corrCold, 900, 0.06); const g = new THREE.Group(); c.build(g); this.wipe = g as never;
    g.traverse(o => { o.castShadow = false; }); w.scene.add(this.roll, this.still, g);
  }
  /** Lage im Durchlauf, so dass immer 48 m links und rechts der Bildmitte gefüllt sind */
  private wrap(x: number) { const P = CANYON.period; return CANYON.x + (x + this.dist) % P - P / 2; }

  /** `speed` in m/s; `wipe`: Lage des nahen Hauses zur Kamera */
  update(on: boolean, speed: number, wipe: number | null, camX: number, camY: number, dt: number) {
    this.roll.visible = this.still.visible = on; this.wipe.visible = wipe !== null;
    if (wipe !== null) this.wipe.position.set(camX + wipe, camY - 8, 8.5);
    if (!on) return;
    const P = CANYON.period; this.dist += speed * dt; this.roll.position.x = CANYON.x + this.dist % P - P * 1.5;
    for (const c of this.cars) { c.o.position.x += c.v * dt; if (c.o.position.x > 42) c.o.position.x -= 84; }
  }
}
