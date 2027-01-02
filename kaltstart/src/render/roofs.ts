import * as THREE from 'three';
import { liftStop } from './shaft';
import { D, GATES } from '../sim/level';
import type { Game } from '../sim/game';
import { PPM, rng } from './pix';
import { Houses, flatSnow, type HouseKind } from './houses';
import { Batch, quad, type World } from './world';

/** Dächer und Eingang des Hochhauses, dazu die Lichtschranken beider Räume */
export class Roofs {
  private beams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private doors: THREE.Mesh[] = [];
  private alarm = GATES.map(() => 0);
  private flags: THREE.Object3D[] = [];

  constructor(private w: World) {
    const b = new Batch(), far = new Batch(), kit = (to: Batch) => new Houses(to, w.mats, w.houseMats, (t, x0, x1, y, z0, z1, f) => flatSnow(t, w.mats.snow, x0, x1, y, z0, z1, f)), near = kit(b), back = kit(far);
    this.roofs(b, near); this.house(b, near); this.canyon(far, back); near.flush(); back.flush();
    b.build(w.scene); far.build(w.scene);
    GATES.forEach((g, n) => this.gate(g.x, g.y, n));
  }

  private roofs(b: Batch, near: Houses) {
    const { w } = this, m = w.mats, H = w.houseMats, kinds: HouseKind[] = ['mietshaus', 'werk', 'platte', 'kapseln', 'mietshaus'], skins = [H.brickRed, H.corrCold, H.con, H.conDark, H.plaster];
    D.blocks.forEach(([x0, x1, y], i) => {
      // Das Haus unter dem Dach; die Fassade endet unter der Dachkante, damit nichts vor den Füßen steht
      near.house(kinds[i], x0, x1, y - 1.1, 1.95, 40 + i, 0.45, true, -22); b.box(x0, -22, -6, x1, y - 0.5, -3, skins[i]); b.box(x0, y - 1.1, -3.1, x1, y - 0.5, 2.05, H.con);
      b.box(x0, y - 0.5, -6, x1, y, 2.1, m.floorSide, m.floorTop); w.snowCap(b, x0, x1, y, -5.8, 1.8, 0.35);
      // Brüstung hinten, Lücke zeigt die Stadt
      b.box(x0, y, -6, x1, y + 0.55, -5.7, skins[i]); w.snowCap(b, x0, x1, y + 0.55, -6, -5.7);
      for (const x of [x0 + 0.08, x1 - 0.2]) b.box(x, y, 1.75, x + 0.12, y + 0.02, 2.05, m.hazard);
      for (let x = x0 + 0.3; x + 2 < Math.min(x1, D.house); x += 2) b.add(quad(x, y + 0.5, 2, 36 / PPM, -5.8), m.rail);
    });
    // Treppenhaus
    b.box(D.left - 8, -20, -6, D.left - 0.05, 26, -2.8, H.brickRed); near.house('mietshaus', D.left - 8, D.left, 26, 2.1, 77, 0.45, false, -20);
    near.vsign(b, H.vHotel, D.left + 0.3, 5.4, -3.4, 1.15, true);
    b.box(D.door - 1.6, 0, -6, D.door + 1.6, 3.2, -4.9, m.panelWarm); for (const q of [-1.6, 1.5]) b.box(D.door + q, 0, -4.9, D.door + q + 0.1, 3.2, -2.3, m.panelWarm); b.box(D.door - 1.6, 3, -4.9, D.door + 1.6, 3.2, -2.3, m.panelWarm); liftStop(w, b, D.door, 0, 0, false); w.snowCap(b, D.door - 1.6, D.door + 1.6, 3.2, -5.5, -2.3);
    // Lüfter als Deckung
    for (const v of [D.vent, D.vent2]) { b.box(v.x0, v.y, -1, v.x1, v.y + v.h, 0.75, m.ac, m.dark, true); w.snowCap(b, v.x0, v.x1, v.y + v.h, -1, 0.2); }
    // Werbetafel mit Laufsteg
    const s = D.sign; b.box(s.x0, s.y0, -2, s.x1, s.y, 0.9, m.beam, m.floorTop);
    for (const x of [s.x0 + 0.2, s.x1 - 0.4]) { b.box(x, 0.6, -2.4, x + 0.25, 9.6, -2.1, m.post); this.w.strut(b, x + 0.1, 3.9, x + 0.1 + (x < 331 ? 0.8 : -0.8), 4.9, -1.9, m.beam); }
    b.box(328.9, 6.9, -2.6, 333.4, 9.3, -2.35, m.dark); b.box(329.3, 7.4, -2.35, 333, 8.7, -2.3, m.neonAd, undefined, true);
    // Ausguck
    const p = D.perch; b.box(p.x0, 5.4, -4.4, p.x1, p.y, 0.9, m.cont, m.floorTop, true); w.snowCap(b, p.x0, p.x1, p.y, -4.2, 0.4, 0.5);
    // Wassertank, Antennen, Schornsteine
    const tank = new THREE.CylinderGeometry(1.5, 1.5, 2.6, 14); tank.translate(321, 5.9, -4.4); b.add(tank, m.pipeRust);
    for (const x of [320, 322]) for (const z of [-5.2, -3.6]) b.tube([[x, 1.2, z], [x, 4.6, z]], 0.08, m.pipe);
    for (const [x, y, h] of [[310, 0, 7], [335.5, 0.6, 9], [348.9, 5.4, 6], [356, 4.4, 8]]) {
      b.tube([[x, y, -5], [x, y + h, -5]], 0.06, m.pipe); for (const q of [0.5, 0.7, 0.85]) b.tube([[x - 0.7 * (1.2 - q), y + h * q, -5], [x + 0.7 * (1.2 - q), y + h * q, -5]], 0.03, m.pipe, 4);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), m.lampR); l.position.set(x, y + h, -5); w.scene.add(l, ); w.fx.halo(x, y + h, -4.8, 1.8, 0xff3a20, 0.6);
    }
    for (const [x, y] of [[309.3, 0], [315.2, 1.2], [349, 5.4], [355.9, 4.4]]) b.box(x, y, -5.2, x + 1.1, y + 1.5, -4.2, m.brick);
    for (const [a, c] of [[[310, 5.6, -5], [320, 7.1, -4.4]], [[322, 7, -4.4], [335.5, 8, -5]], [[348.9, 10.4, -5], [356, 11, -5]], [[303, 8, 5], [317, 7.4, 5]], [[338, 13, 5], [357, 12, 5]]]) b.cable(a, c, 1, m.dark, 0.04);
    // Wetterfahnen: zeigen Böen an
    for (const [x, y] of [[310.4, 0], [327.9 + 0.9, 0.6], [349.6, 5.4]]) {
      b.tube([[x, y, -1.2], [x, y + 2.6, -1.2]], 0.04, m.pipe, 5);
      const f = new THREE.Group(), c = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 0.02), m.yellow); c.position.x = -0.5; f.add(c); f.position.set(x, y + 2.45, -1.2); w.scene.add(f); this.flags.push(f);
    }

    const P = (x: number, y: number, z: number, color: number, k: number, dist: number, seed = 0) => { w.pool.defs.push({ x, y, z, color, k, dist, seed }); w.fx.halo(x, y, z - 0.2, 2.6, color, 0.4); };
    P(D.door, 2.4, -1.2, 0x49ffb4, 14, 8); P(331, 7.9, -1.6, 0xff3a20, 46, 12); P(317.2, 3.4, -2.5, 0xffb060, 16, 8); P(348.4, 7, -3, 0xff8a40, 18, 9);
    for (const [x, y, sd] of [[320.5, 4.2, 0], [342.2, 8.15, 5], [359, 7.55, 0]]) w.lamp(x, y, -1.4, 0xa6ecff, 46, sd);
    w.fx.mist(341, -3.5, -4, 90, 7, 0xd06a34, 0xc8602e, 0.5, 0.07); w.fx.mist(341, 1, -7, 90, 8, 0x8a4a34, 0x7a4636, 0.35, 0.1, 0.16); w.flatMist.push(w.fx.mist(332, 0.6, 1.4, 62, 3, 0x35626a, 0x4a6a72, 0.18, 0.25, 0.3));
  }

  private house(b: Batch, near: Houses) {
    const { w } = this, m = w.mats, x0 = D.house, x1 = D.right, y = 4.4, c = D.ceil;
    // Hochhaus: unten offen wie ein Puppenhaus, darüber Fassade
    near.house('büro', x0, x1 + 8, 34, 2, 91, 0.5, false, c + 0.25); b.box(x0, c, -6, x1 + 8, 34, -2.9, w.houseMats.steel); b.box(x0 - 0.15, c - 0.15, -5, x1, c + 0.25, 2.2, m.beam);
    b.box(x0, y, -5.4, x1, c, -4.8, m.panel); b.box(x1, -20, -6, x1 + 8, c, 2.1, m.panel);
    b.box(x0, y, -4.8, x0 + 0.5, c, -2, m.post); b.box(x0 + 1.2, 9.6, 2, x0 + 1.2 + 74 / PPM * 1.6, 9.6 + 20 / PPM * 1.6, 2.5, m.sector, undefined, true);
    for (let x = x0 + 3; x < x1; x += 4) b.box(x, y, -4.9, x + 0.4, c, -4.2, m.post);
    for (const [q, r] of [[7.1, 0.18], [6.7, 0.1]]) b.tube([[x0, q, -4.3], [x1, q, -4.3]], r, m.pipe, 8);
    // Kapsel mit der Tarnhaut
    const s = D.skin.x; b.box(s - 0.7, y, -2.4, s + 0.7, y + 0.5, -0.9, m.machine, m.dark, true); b.box(s - 0.8, y + 2.5, -2.5, s + 0.8, y + 2.7, -0.9, m.beam);
    for (const q of [-0.75, 0.68]) b.box(s + q, y + 0.5, -1.1, s + q + 0.07, y + 2.5, -1, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.8, 2) }));
    w.station(b, D.dock, y);
    for (const q of [-0.9, 0.6]) b.box(D.chute + q, y, -3.4, D.chute + q + 0.3, y + 2.6, -2, m.panelWarm); b.box(D.chute - 0.6, y + 2.1, -3.4, D.chute + 0.6, y + 2.6, -2, m.panelWarm); b.box(D.chute - 0.9, y, -3.5, D.chute + 0.9, y + 2.6, -3.4, m.dark); b.box(D.chute - 0.9, y + 2.2, -2, D.chute + 0.9, y + 2.4, -1.9, m.hazard);
    const P = (x: number, color: number, k: number) => w.pool.defs.push({ x, y: y + 2.5, z: -0.8, color, k, dist: 8 });
    P(s, 0xff70c0, 16); P(371, 0xa6ecff, 18); P(377.5, 0xff9a40, 18); P(D.chute, 0x49ffb4, 12);
    w.fx.halo(s, y + 1.5, -1.2, 3.4, 0xff70c0, 0.5);
    for (const [x, t] of [[313, 0.2], [340, 0.25], [372, 0.3]]) b.box(x, -24, 5, x + t, 30, 5.3, m.dark);
  }

  /** Nahe Hochhäuser hinter und unter den Dächern; später auch Kulisse für den Anflug */
  private canyon(b: Batch, back: Houses) {
    const { w } = this, m = w.mats, H = w.houseMats, r = rng(17), kinds: HouseKind[] = ['mietshaus', 'platte', 'büro', 'kapseln', 'werk', 'stufen', 'platte'];
    for (let x = 280, i = 0; x < 400; i++) { const k = kinds[i % 7], wd = 6.5 + r() * 6, top = (i % 3 === 1 ? 1.5 : 5) + r() * 7 + (k === 'büro' || k === 'stufen' ? 4 : 0); back.house(k, x, x + wd, top, -15 - r() * 6, 200 + i, 0.34); x += wd + 1 + r() * 3.5; }
    back.vsign(b, H.vPfand, 313.2, 1.8, -13.4, 1.5, true); back.vsign(b, H.vBar, 336.2, 6.2, -13.4, 1.5, true); back.vsign(b, H.vKino, 351.6, 5.6, -13.4, 1.4, true); back.vsign(b, H.vArzt, 325, 3.2, -13.4, 1.1, true);
    back.bill(b, 0, 340.6, 10.4, -14, 1.15); back.bill(b, 1, 315.5, 8.2, -14, 1.1); back.bill(b, 2, 356.6, 9.6, -14, 1.1);
    // Verkehr in der Schlucht hinter den Dächern
    for (const [x, y, z, v] of [[300, 8.6, -11.5, 4.2], [352, 11.4, -12.5, -5], [330, 14.2, -12, 6.5], [372, 9.8, -11, -7]]) w.flyer(x, y, z, v, 284, 398);
    // Leuchtschriften in der Schlucht
    for (const [x, y, q, k] of [[307, 5, m.neonFood, 2.4], [327, 2, m.neonHotel, 2], [352, 4.2, m.neonCorp, 2.6]] as const) b.box(x, y, -13.4, x + 2 * k, y + 0.56 * k, -13.2, q, undefined, true);
  }

  private gate(x: number, y: number, n: number) {
    const { w } = this, m = w.mats, b = new Batch(), top = n ? D.ceil - y : 3;
    b.box(x - 2.1, y + top - 0.25, -3, x + 0.4, y + top, 1.1, m.hazard); b.box(x - 2.1, y, -3.2, x + 0.4, y + top, -2.9, m.machine);
    for (const q of [x - 2.1, x + 0.05]) b.box(q, y, -2.9, q + 0.3, y + top, -2, m.post);
    b.build(w.scene);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff }), g = new Batch();
    for (let h = 0.3; h < top - 0.3; h += 0.5) g.box(x - 1.8, y + h, -0.4, x + 0.05, y + h + 0.025, -0.37, mat);
    for (const q of [1.75, 1.2, 0.65, 0.1]) g.box(x - q, y + 0.02, -2.6, x - q + 0.03, y + 0.05, 1.4, mat), g.box(x - q, y, -1.9, x - q + 0.03, y + top, -1.87, mat);
    const grp = new THREE.Group(); g.build(grp); this.beams.push(grp.children[0] as never); w.scene.add(grp);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.4, top, 3.4), m.shutter); d.castShadow = d.receiveShadow = true; d.position.set(x + 0.2, y + top / 2, -0.6); w.scene.add(d); this.doors.push(d);
    w.pool.defs.push({ x: x - 1, y: y + 1.5, z: 0.3, color: 0xff4aa0, k: 18, dist: 8 });
    w.fx.halo(x - 1, y + 1.5, 0.4, 4.6, 0xff4aa0, 0.3);
  }

  update(g: Game, dt: number, t: number) {
    GATES.forEach((_, n) => {
      const shut = !g.solids.find(s => s.id === GATES[n].id)!.off, top = n ? D.ceil - 4.4 : 3, a = this.alarm[n] += ((shut ? 1 : 0) - this.alarm[n]) * Math.min(1, dt * 26);
      this.doors[n].position.y = GATES[n].y + top / 2 + (1 - a) * (top - 0.15); this.doors[n].visible = a > 0.02;
      const c = this.beams[n].material.color, pulse = 0.75 + 0.25 * Math.sin(t * (shut ? 24 : 2.4));
      if (shut) c.setRGB(6 * pulse, 0.3, 0.2); else if (g.player.cloaked) c.setRGB(0.9, 0.25, 0.6); else c.setRGB(3.6 * pulse, 0.5, 1.7);
    });
    const k = g.wind;
    for (const [i, f] of this.flags.entries()) f.rotation.z = (1 - Math.min(1, k * 1.15)) * 1.25 + Math.sin(t * (5 + k * 16) + i) * (0.05 + k * 0.08);
  }
}
