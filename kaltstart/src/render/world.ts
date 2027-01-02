import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { D, H, K, L, roomAt, type Wall } from '../sim/level';
import type { Find, Game } from '../sim/game';
import { PPM, rng } from './pix';
import { cityTexture, gliderTexture, makeMaterials, type Mats } from './textures';
import type { Fx } from './fx';
import { LAMP_SHADE, LightPool } from './lights';
import { Rooms } from './rooms';
import { makeHouseMats, type HouseMats } from './houses';
import { Roofs } from './roofs';
import { makeWet, puddle } from './depth';
import { Drift, DriftMesh, type Foot } from './drift';
import { Tower } from './tower';
import { ShaftView, ladder, liftStop } from './shaft';
import { Canyon } from './canyon';
import type { Intro, Shot } from '../intro';

/** Vorderkante der Wände am Weg */
export const WALL_Z = -1.95;

/** Sammelt Geometrie je Material und verschmilzt sie, damit wenige Draw Calls bleiben. */
export class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(g: THREE.BufferGeometry, m: THREE.Material) {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m)!.push(n);
  }
  /** Quader über Eckpunkte. `fit`: Textur genau auf die Front legen, sonst kacheln. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: THREE.Material, top?: THREE.Material, fit = false) {
    const g = boxGeo(x1 - x0, y1 - y0, z1 - z0, m, fit, x0, y0, z1);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (!top) return this.add(g, m);
    const n = g.toNonIndexed(), all = n.attributes;
    const cut = (from: number, to: number) => {
      const o = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) { const a = all[k]; o.setAttribute(k, new THREE.Float32BufferAttribute((a.array as Float32Array).slice(from * a.itemSize, to * a.itemSize), a.itemSize)); }
      return o;
    };
    this.add(cut(0, 12), m); this.add(cut(18, 36), m);
    const t = cut(12, 18), s = (top.userData.size ?? [1, 1]) as number[], p = t.attributes.position, u = t.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / s[0], p.getZ(i) / s[1]);
    this.add(t, top);
  }
  tube(pts: number[][], r: number, m: THREE.Material, seg = 6) {
    for (let i = 1; i < pts.length; i++) {
      const a = new THREE.Vector3(...pts[i - 1]), b = new THREE.Vector3(...pts[i]), d = b.clone().sub(a);
      const g = new THREE.CylinderGeometry(r, r, d.length(), seg);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      this.add(g, m);
    }
  }
  cable(a: number[], b: number[], sag: number, m: THREE.Material, r = 0.035) {
    const pts: number[][] = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    this.tube(pts, r, m, 4);
  }
  /** Alles um `dy` versetzt in einen anderen Stapel geben */
  moveInto(o: Batch, dy: number) { for (const [m, gs] of this.parts) for (const g of gs) { g.translate(0, dy, 0); o.add(g, m); } }
  build(into: THREE.Object3D) {
    for (const [m, gs] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(gs), m);
      mesh.castShadow = !(m instanceof THREE.MeshBasicMaterial); mesh.receiveShadow = true;
      into.add(mesh);
    }
  }
}

function boxGeo(w: number, h: number, d: number, m: THREE.Material, fit = false, ox = 0, oy = 0, oz = 0) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, s = (m.userData.size ?? [1, 1]) as number[];
  const dim = [[d, h, oz, oy], [d, h, oz, oy], [w, d, ox, oz], [w, d, ox, oz], [w, h, ox, oy], [w, h, ox, oy]];
  for (let i = 0; i < 24; i++) {
    const [a, b, oa, ob] = dim[i >> 2];
    if (fit && i >= 16) continue;
    uv.setXY(i, (uv.getX(i) * a + (fit ? 0 : oa)) / s[0], (uv.getY(i) * b + (fit ? 0 : ob)) / s[1]);
  }
  return g;
}

/** Grundhelligkeit und Dunstfarbe je Raum */
const DIM = { hof: 1, halle: 0.75, tunnel: 0.34, dach: 0.95, turm: 0.62 }, HAZE = { hof: 0x2a1c18, halle: 0x12262b, tunnel: 0x12262b, dach: 0x1d2226, turm: 0x12262b };

export class World {
  scene = new THREE.Scene();
  mats: Mats;
  private shutter: THREE.Mesh;
  private lockerDoor = new THREE.Group();
  private glider = new THREE.Group();
  private fans: THREE.Object3D[] = [];
  private items: { o: THREE.Object3D; id: Find; y: number }[] = [];
  private cars: { o: THREE.Group; v: number; x0: number; x1: number }[] = [];
  pool: LightPool;
  /** Gemalte Nebelschwaden, die der echte Nebel ersetzt */
  flatMist: THREE.Object3D[] = [];
  private rooms: Rooms;
  private roofs: Roofs; houseMats: HouseMats;
  private tower: Tower;
  private drifts: DriftMesh[]; private wasAir = false;
  private canyon: Canyon; readonly shaft: ShaftView;
  /** Verschiebung der fernen Stadt, solange die Schlucht vorbeizieht */
  private drift = { value: 0 };
  private flight = { locked: 1, thrust: 0 };
  private legs: THREE.Object3D[] = []; private pilot = new THREE.Group(); private thrust: THREE.Sprite[] = []; private headlight!: THREE.Mesh;
  private lampHead = new THREE.MeshBasicMaterial(); private lampTop = new THREE.MeshBasicMaterial(); private nose!: THREE.Sprite;
  private front: [THREE.Light, number][] = [];
  private sun!: THREE.DirectionalLight;
  private core = 0; private mid = new THREE.Vector3(); private air: Shot | null = null; private puffs: { o: THREE.Sprite; v: number; life: number }[] = []; private puff = 0;
  private search: THREE.Mesh[] = []; private fogC = new THREE.Color();

  constructor(readonly fx: Fx) {
    const m = this.mats = makeMaterials(); makeWet(m.floorTop); for (const q of [m.snow, m.cont, m.contCold]) q.onBeforeCompile = z => { z.fragmentShader = z.fragmentShader.replace('#include <opaque_fragment>', LAMP_SHADE + '\n#include <opaque_fragment>'); };
    const s = this.scene, b = new Batch();
    s.add(fx.group);
    this.pool = new LightPool(s, 8, 3);
    s.fog = new THREE.FogExp2(0x2a1c18, 0.012);
    this.sky();

    // --- Boden ---
    const Z0 = -5, Z1 = 2.1;
    b.box(L.left - 4, -5, Z0, L.pit.x0, 0, Z1, m.floorSide, m.floorTop);
    b.box(L.pit.x1, -5, Z0, L.right + 6, 0, Z1, m.floorSide, m.floorTop);
    // Schacht
    b.box(L.pit.x0, -9, Z0 - 0.5, L.pit.x1, -0.5, Z0, m.panel);
    for (const y of [-1.2, -2.6]) { b.tube([[L.pit.x0, y, -4.4], [L.pit.x1, y, -4.4]], 0.13, m.pipeRust, 8); b.tube([[L.pit.x0, y - 0.4, -4.1], [L.pit.x1, y - 0.4, -4.1]], 0.07, m.pipe); }
    for (const x of [L.pit.x0, L.pit.x1]) { const d = x === L.pit.x0 ? -1 : 1; b.box(Math.min(x, x + d * 0.5), 0, Z0, Math.max(x, x + d * 0.5), 0.02, Z1 + 0.01, m.hazard); }
    b.box(L.pit.x0 + 0.6, -3.3, -4.9, L.pit.x0 + 0.9, -3.1, -4.7, m.lampR);

    // --- Backsteinhaus links ---
    b.box(-26, 0, -9, -19.9, 14, 2.1, m.brick);
    b.box(-20, 0, -9, -15, 14, -4.5, m.brick);
    for (const [x, y] of [[-19, 4.6], [-17.2, 4.6], [-18.1, 7]]) { b.box(x, y, -4.5, x + 1.25, y + 1, -3.8, m.ac, undefined, true); this.snowCap(b, x, x + 1.25, y + 1, -4.5, -3.8); }
    for (const [x, r] of [[-15.5, 0.11], [-15.9, 0.07]]) b.tube([[x, 0, -4.2], [x, 14, -4.2]], r, m.pipe, 8);
    for (const y of [3.4, 3.8]) b.tube([[-20, y, -4.2], [-15.9, y, -4.2], [-15.9, y + 1, -4.2]], 0.07, m.pipeRust, 8);

    // --- Offene Halle: Pfosten, Träger, Galerie ---
    const posts = [-14.6, -8.6, -2.6, 3.4, 9.4, 15.4];
    for (const x of posts) { b.box(x, 0, -4.6, x + 0.85, 14, -3.9, m.post); for (const d of [-1, 1]) this.strut(b, x + 0.42 + d * 0.4, 3.9, x + 0.42 + d * 1.6, 5.1, -4.2, m.beam); }
    b.box(-15, 5.1, -4.8, 19, 6.1, -3.8, m.beam); this.snowCap(b, -15, 19, 6.1, -4.7, -3.8, 0.5);
    b.box(-15, 9.2, -5, 19, 10.2, -3.9, m.beam);
    b.box(-15, 6.1, -5.6, 19, 6.2, -4.8, m.floorTop);
    for (let x = -15; x < 18; x += 2) b.add(quad(x, 6.1, 2, 36 / PPM, -4.9), m.rail);
    for (let i = 0; i < posts.length - 1; i++) b.cable([posts[i] + 0.6, 9.3, -4], [posts[i + 1], 9.3, -4], 0.5 + (i % 3) * 0.35, m.dark, 0.05);
    b.cable([-15, 8.7, -3.7], [-5, 9.1, -3.7], 1, m.dark, 0.04);
    b.box(5.3, 6.9, -4.9, 5.3 + 96 / PPM, 6.9 + 18 / PPM * 1.05, -4.7, m.neonA, undefined, true);

    // Halbhohe Wand und geschlossene Felder; dazwischen fällt Gegenlicht herein
    b.box(-15, 0, -5.2, 15.4, 0.95, -4.9, m.corr); this.snowCap(b, -14, 15, 0.95, -5.2, -4.9, 0.6);
    b.box(-13.8, 0.95, -5.2, -11.6, 5.1, -5, m.corr);
    b.box(3.9, 0.95, -5.2, 9.4, 5.1, -5, m.corr);
    b.box(-13.4, 2, -5, -13.4 + 106 / PPM, 2 + 20 / PPM, -4.95, m.warn, undefined, true);
    b.box(4.9, 3.6, -5, 4.9 + 74 / PPM, 3.6 + 20 / PPM, -4.9, m.sector, undefined, true);
    for (let x = -11; x < 3; x += 2) b.add(quad(x, 0, 2, 36 / PPM, -3.6), m.rail);
    b.tube([[-14.8, 0.3, -4], [8, 0.3, -4]], 0.11, m.pipeRust, 8);

    // --- Hindernisse ---
    const c = L.crate, d = L.duct, k = L.container;
    b.box(c.x0, 0, -1, c.x1, c.h, 0.75, m.crate, m.crate, true); this.snowCap(b, c.x0, c.x1, c.h, -1, 0.2);
    b.box(c.x0 - 1.1, 0, -2.6, c.x0 + 0.2, 1.05, -1.3, m.crate, undefined, true); b.box(c.x0 - 0.8, 1.05, -2.5, c.x0 + 0.5, 2.1, -1.4, m.crate, undefined, true);
    b.box(d.x0, d.y0, -3.9, d.x1, d.y1, 0.8, m.duct, m.duct, true); this.snowCap(b, d.x0, d.x1, d.y1, -3.6, 0.3);
    for (const x of [d.x0 + 0.5, d.x1 - 0.5]) for (const z of [-3.2, -0.9]) { b.tube([[x, 0, z], [x, d.y0, z]], 0.06, m.pipe); b.tube([[x, d.y1, z], [x, 9.4, z]], 0.02, m.dark, 4); }
    b.box(k.x0, 0, -1.7, k.x1, k.h, 0.85, m.cont, m.corr, true); this.snowCap(b, k.x0, k.x1, k.h, -1.7, 0.1);

    // --- Station ---
    b.box(15.4, 0, -5.2, 19, 5.1, -4.9, m.panel);
    b.box(12.2, 0, -4.9, 15.4, 5.1, -4.5, m.panel);
    this.station(b, L.dock);

    // --- Trennwand, Tor und Steg ---
    const w = L.wall, cw = L.catwalk;
    b.box(w.x0, w.door, -5.2, w.x1, cw.y0, 1, m.panel);
    b.box(w.x0, 0, -5.2, w.x1, w.door, -1.2, m.panel);
    b.box(w.x0 - 0.12, 0, -1.4, w.x1 + 0.12, w.door + 0.2, -1.1, m.hazard);
    b.box(w.x0 - 0.1, w.door - 0.02, 0.6, w.x1 + 0.1, w.door + 0.28, 1.06, m.hazard);
    b.box(w.x0 + 0.3, 3.4, 1, w.x0 + 0.7, 3.55, 1.08, m.lampR);
    b.box(cw.x0, cw.y0, -4.2, cw.x1, cw.y, 1.05, m.beam, m.floorTop); this.snowCap(b, cw.x0, cw.x1, cw.y, -4.1, -1, 0.8);
    for (let x = 20; x < 28; x += 2) b.add(quad(x, cw.y, 2, 36 / PPM, -3.9), m.rail);
    this.strut(b, 19, 3.6, 18.2, 4.9, 0.3, m.beam); this.strut(b, 19, 3.6, 18.2, 4.9, -2.5, m.beam);
    // Hohe Rückwand hinter dem Steg
    b.box(20, 5.2, -5.6, 23, 14, -5.2, m.corrCold); b.box(26.6, 5.2, -5.6, 28.6, 14, -5.2, m.panel);
    for (const x of [20, 23, 26.2]) b.box(x, 5.2, -5.2, x + 0.7, 14, -4.5, m.post);
    b.box(20, 9.6, -5.3, 31, 10.4, -4.4, m.beam); b.cable([20.5, 9.7, -4.3], [26.4, 9.7, -4.3], 1, m.dark, 0.05);

    // Maschinenkammer
    b.box(20, 0, -5.4, 28.6, 4.9, -5, m.corrCold);
    b.box(24.8, 0, -4.4, 26.1, 2.8, -2.05, m.corrCold);
    for (const [y, r] of [[3.3, 0.16], [3.8, 0.1], [4.3, 0.2]]) b.tube([[20, y, -4.4], [28.6, y, -4.4]], r, y > 4 ? m.pipe : m.pipeRust, 8);
    b.tube([[26.6, 0, -4.3], [26.6, 4.9, -4.3]], 0.18, m.pipe, 8); b.tube([[27.1, 0, -4.3], [27.1, 4.9, -4.3]], 0.09, m.pipeRust, 8);
    for (const x of [22, 26]) b.box(x, 4.72, -1.4, x + 0.9, 4.88, -1, x === 22 ? m.lampR : m.lampW);
    b.box(L.chip.x - 0.5, 0, -1.2, L.chip.x + 0.5, 0.75, -0.5, m.crate, undefined, true);
    b.box(28.02, 0, -5.2, 28.66, 14, -1.7, m.post);

    // --- Aufzug ---
    b.box(28.6, 0, -5.6, 39, 14, -4.8, m.panel);
    liftStop(this, b, L.exit, 0, 11); ladder(this, b, 12, -0.95, 0.35);
    b.box(30, 4.6, -4.8, 31.3, 5.6, -4.1, m.ac, undefined, true); 
    this.yard(b);
    for (const q of L.walls) if (q.x0 < 100) this.wall(b, q);

    // --- Vordergrund: dunkle Silhouetten für Tiefe ---
    for (const [x, t] of [[-21.5, 0.5], [-8.9, 0.22], [6.3, 0.3], [20.2, 0.22], [31, 0.4], [43.4, 0.25], [59.4, 0.3], [73, 0.5]]) b.box(x, -4, 5, x + t, 16, 5.3, m.dark);
    b.cable([-21, 7.2, 5], [-8.8, 6.9, 5], 0.9, m.dark, 0.05); b.cable([6.4, 7.1, 5], [20.3, 7, 5], 1.1, m.dark, 0.05); b.cable([-8.8, 6.6, 5], [6.4, 7, 5], 0.6, m.dark, 0.035);
    for (const [x0, x1] of [[-26, L.pit.x0], [L.pit.x1, 82]]) b.box(x0, -4, 2.1, x1, -1.5, 3.1, m.dark);

    b.build(s);
    this.snowClumps();

    // --- Bewegliches ---
    this.shutter = new THREE.Mesh(boxGeo(0.5, w.door, 2.1, m.shutter), m.shutter);
    this.shutter.position.set(w.x0 + 0.5, w.door / 2, -0.1); this.shutter.castShadow = this.shutter.receiveShadow = true; s.add(this.shutter);

    const lb = new THREE.Mesh(boxGeo(1.2, 1.95, 0.9, m.dark), m.dark); lb.position.set(L.locker.x, L.locker.y + 0.98, -1.35);
    const ld = new THREE.Mesh(boxGeo(40 / PPM, 64 / PPM, 0.08, m.locker, true), m.locker);
    ld.position.set(0.62, 1, 0); this.lockerDoor.add(ld); this.lockerDoor.position.set(L.locker.x - 0.62, L.locker.y, -0.86);
    for (const o of [lb, ld]) o.castShadow = o.receiveShadow = true;
    s.add(lb, this.lockerDoor);
    this.pool.defs.push({ x: L.locker.x, y: L.locker.y + 1.1, z: -0.5, color: 0xffa040, k: 12, dist: 5, on: () => this.core });

    const finds: [Find, number, { x: number; y: number }, number, number][] = [['shard', 0x38e8ff, L.shard, 0.9, 0], ['chip', 0xffb040, L.chip, 1.05, -0.7], ['shard2', 0x38e8ff, H.shard, 0.9, 0], ['shard3', 0x38e8ff, K.shard, 0.9, 0], ['servos', 0x40ffe0, K.servos, 1.25, -0.9], ['shard4', 0x38e8ff, D.shard, 0.9, 0], ['skin', 0xff70c0, D.skin, 1.5, -1.2]];
    for (const [id, c2, q, up, z] of finds) {
      const g = new THREE.Group(), col = new THREE.Color(c2).multiplyScalar(4);
      const a = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: col })); a.scale.y = 1.6; g.add(a);
      const y = q.y + up;
      g.position.set(q.x, y, z); s.add(g);
      this.pool.defs.push({ x: q.x, y, z, color: c2, k: 5, dist: 5, on: () => (g.visible ? 1 : 0) });
      const h = fx.halo(0, 0, 0, 1.3, c2, 0.9); g.add(h);
      this.items.push({ o: g, id, y });
    }

    this.makeGlider();
    this.lights();
    const far = new Batch(); for (const q of L.walls) if (q.x0 > 100) this.wall(far, q); far.build(s);
    this.rooms = new Rooms(this);
    this.houseMats = makeHouseMats(m); this.roofs = new Roofs(this);
    // Loser Schnee auf dem Weg: Hof mit Lücken für Schacht und Kammer, Dächer bis zum Hochhaus
    const roof = D.blocks.map(([x0, x1, y]) => [x0, Math.min(x1, D.house), y] as [number, number, number]);
    this.drifts = [new Drift([[L.left, L.pit.x0, 0], [L.pit.x1, 18.8, 0], [28.2, 70, 0]], 24, 501, Math.random, puddle), new Drift(roof, 26, 502, Math.random, puddle)].map(d => new DriftMesh(d, m.snow, s));
    this.tower = new Tower(this);
    this.canyon = new Canyon(this); this.shaft = new ShaftView(this);
  }

  /** Fernes Flugauto, das zwischen `x0` und `x1` hin und her fliegt */
  flyer(x: number, y: number, z: number, v: number, x0: number, x1: number, scale = 1.2) { const g = this.car(v > 0 ? 1 : -1, v > 0 ? 0xffc080 : 0xbfe8ff, scale); g.position.set(x, y, z); this.scene.add(g); this.cars.push({ o: g, v, x0, x1 }); }

  /** Umbaustation: dort wechselt man Implantate und speichert */
  station(b: Batch, x: number, y = 0) {
    const m = this.mats, into = b, up = y; b = new Batch();
    b.box(x - 1.5, 0.15, -4.5, x + 1.5, 2.9, -2.6, m.machine, m.dark, true);
    b.box(x - 1.05, 0, -1.3, x + 1.05, 0.06, 0.95, m.hazard, m.floorTop);
    for (const q of [-1, 1]) { b.box(x + q * 1.3 - 0.13, 0, -2.6, x + q * 1.3 + 0.13, 3, -2.3, m.post); b.box(x + q * 1.3 - 0.05, 0.4, -2.3, x + q * 1.3 + 0.05, 2.7, -2.25, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3.6, 3.2) })); b.cable([x + q * 1.1, 2.9, -2.6], [x + q * 2.2, 5, -4], 0.5, m.dark, 0.05); }
    b.box(x - 1, 3.15, -2.7, x + 1, 3.15 + 18 / PPM, -2.6, m.neonB, undefined, true);
    b.tube([[x + 0.9, 2.8, -2.3], [x + 0.75, 2.2, -1.2], [x + 0.5, 2.35, -0.7]], 0.07, m.yellow, 8);
    b.moveInto(into, up);
    this.pool.defs.push({ x, y: 1.9 + up, z: -1.2, color: 0x30f0dc, k: 18, dist: 7 }); this.fx.halo(x, 1.7 + up, -2.1, 5, 0x30f0dc, 0.28);
  }

  strut(b: Batch, x0: number, y0: number, x1: number, y1: number, z: number, m: THREE.Material) {
    const l = Math.hypot(x1 - x0, y1 - y0), g = boxGeo(l, 0.24, 0.24, m);
    g.rotateZ(Math.atan2(y1 - y0, x1 - x0)); g.translate((x0 + x1) / 2, (y0 + y1) / 2, z); b.add(g, m);
  }

  /** Fassade am Weg: Sockel, Pfeiler, Vordach. Das Vordach ist das Zeichen „hier geht Deckung" */
  private wall(b: Batch, w: Wall) {
    const m = this.mats, F = WALL_Z, top = w.y + w.h, r = rng(Math.abs(w.x0 * 71) | 0), len = w.x1 - w.x0;
    const skin = { brick: m.brick, panel: m.panel, warm: m.panelWarm, corr: m.corr, cold: m.corrCold, machine: m.corrCold, cargo: m.cont }[w.look];
    b.box(w.x0, w.y, -4.4, w.x1, top, F, skin, undefined, w.look === 'cargo');
    if (w.look === 'machine') for (let x = w.x0 + 0.1; x + 2.3 <= w.x1; x += 2.3) b.box(x, w.y, F, x + 2.15, w.y + 2.45, F + 0.06, m.machine, undefined, true);
    b.box(w.x0, w.y, F, w.x1, w.y + 0.14, F + 0.1, m.beam);
    // Vordach
    b.box(w.x0 - 0.1, top, -4.4, w.x1 + 0.1, top + 0.12, F + 0.62, m.beam); this.snowCap(b, w.x0 - 0.1, w.x1 + 0.1, top + 0.12, -3.4, F + 0.6, 0.8);
    const n = Math.max(1, Math.round(len / 2.6)), doors = w.doors ?? [];
    for (let i = 0; i <= n; i++) {
      const x = w.x0 + 0.1 + (len - 0.2) * i / n;
      if (doors.some(d => Math.abs(d - x) < 0.95)) continue;
      b.box(x - 0.1, w.y, F, x + 0.1, top, F + 0.12, m.post);
      // Kleinkram zwischen den Pfeilern
      const q = x + len / n * 0.5;
      if (i === n || w.look === 'machine' || w.look === 'cargo' || doors.some(d => Math.abs(d - q) < 1.3)) continue;
      const k = r() * 3 | 0;
      if (k === 0) b.box(q - 0.45, w.y + 1.9, F, q + 0.35, w.y + 2.5, F + 0.14, m.ac, undefined, true);
      else if (k === 1) { b.box(q - 0.25, w.y + 0.9, F, q + 0.25, w.y + 1.7, F + 0.14, m.yellow); b.tube([[q, w.y + 1.7, F + 0.07], [q, top, F + 0.07]], 0.04, m.dark, 5); }
      else for (const o of [0, 0.2]) b.tube([[q + o, w.y, F + 0.08], [q + o, top, F + 0.08]], 0.06, o ? m.pipeRust : m.pipe, 6);
    }
    if (w.look !== 'machine') b.tube([[w.x0, top - 0.22, F + 0.08], [w.x1, top - 0.22, F + 0.08]], 0.05, m.pipeRust, 6);
    for (const x of doors) {
      b.box(x - 0.56, w.y, F, x + 0.56, w.y + 2.25, F + 0.03, m.door, undefined, true);
      for (const q of [-0.68, 0.56]) b.box(x + q, w.y, F, x + q + 0.12, w.y + 2.37, F + 0.14, m.panelWarm); b.box(x - 0.68, w.y + 2.25, F, x + 0.68, w.y + 2.37, F + 0.14, m.panelWarm);
      b.box(x - 0.56, w.y, F, x + 0.56, w.y + 0.04, F + 0.5, m.hazard); b.box(x - 0.2, w.y + 2.45, F, x + 0.2, w.y + 2.55, F + 0.12, m.lampO);
      this.fx.halo(x, w.y + 2.5, F + 0.3, 1.4, 0xff9a40, 0.5);
      this.pool.defs.push({ x, y: w.y + 2.3, z: F + 0.8, color: 0xff9a40, k: 6, dist: 5 });
    }
  }

  /** Wachzone: Tor, Zaun, Rampe mit Kriechgang, Steg, Kaserne */
  private yard(b: Batch) {
    const m = this.mats, r = L.ramp, g = L.gantry;
    // Grenztor
    b.box(37.4, 3.3, -4.8, 38.6, 6, 0.9, m.panel); b.box(37.4, 0, -4.8, 38.6, 3.3, -1.4, m.panel);
    b.box(37.3, 3.1, -1.5, 38.7, 3.4, 1, m.hazard); b.box(37.3, 0, -1.6, 38.7, 3.1, -1.3, m.hazard);
    b.box(37.7, 4, 0.9, 38.3, 4.25, 1, m.lampR);
    b.box(34.3, 3.5, -4.8, 34.3 + 72 / PPM, 3.5 + 18 / PPM * 1.05, -4.6, m.neonD, undefined, true);
    b.box(39, 0, -5.6, 43, 2.4, -5, m.brick); this.snowCap(b, 39, 43, 2.4, -5.6, -5);
    // Zaun mit Blick auf die Stadt
    for (let x = 43; x < 50; x += 1) for (const y of [0, 1, 2]) b.add(quad(x, y, 1, 1, -4.6), m.mesh);
    for (let x = 43; x <= 50; x += 3.5) b.box(x - 0.1, 0, -4.7, x + 0.1, 3.3, -4.5, m.post);
    b.tube([[43, 3.05, -4.6], [50, 3.05, -4.6]], 0.05, m.pipe); for (const y of [3.3, 3.5]) b.cable([43, y, -4.6], [50, y, -4.6], 0.08, m.dark, 0.02);
    b.box(46.1, 0, -5, 46.9, 7, -4.8, m.post);
    const c = L.cover, d = L.cover2;
    for (const k of [c, d]) { b.box(k.x0, 0, -1, k.x1, k.h, 0.75, m.crate, m.crate, true); this.snowCap(b, k.x0, k.x1, k.h, -1, 0.2); }
    b.box(43.5, 0, -3.8, 44.8, 1.05, -2.6, m.crate, undefined, true);
    for (const [x, z] of [[43.2, -2.3], [44.6, -2.1], [64.2, -2.5]]) { const o = new THREE.CylinderGeometry(0.28, 0.28, 0.85, 9); o.translate(x, 0.43, z); b.add(o, x > 50 ? m.pipeRust : m.yellow); }
    // Laderampe: oben Posten, unten Kriechgang
    b.box(r.x0, r.y0, -4.6, r.x1, r.h, 0.85, m.contCold, m.floorTop, true); this.snowCap(b, r.x0, r.x1, r.h, -4.5, -1.2, 0.8);
    b.box(r.x0, 0, -4.8, r.x1, r.y0, -3, m.panel); for (let x = r.x0 + 0.1; x < r.x1; x += 1.57) b.box(x, 0, -1.3, x + 0.18, r.y0, -1.1, m.post);
    b.box(53.3, 0.85, -3, 54.1, 1, -2.9, m.lampO); b.tube([[r.x0, 0.35, -2.8], [r.x1, 0.35, -2.8]], 0.12, m.pipeRust, 8); b.tube([[r.x0, 0.65, -2.8], [r.x1, 0.65, -2.8]], 0.07, m.pipe, 8);
    b.box(53.5, 4.95, WALL_Z, 54.5, 5.15, WALL_Z + 0.2, m.lampO);
    
    // Hoher Steg, abgehängt
    b.box(g.x0, g.y0, -2.6, g.x1, g.y, 0.95, m.beam, m.floorTop); this.snowCap(b, g.x0, g.x1, g.y, -2.5, -0.6, 0.7);
    for (let x = g.x0 + 0.2; x < g.x1 - 1; x += 2) b.add(quad(x, g.y, 2, 36 / PPM, -2.4), m.rail);
    for (let x = g.x0 + 1; x < g.x1; x += 4.6) for (const z of [-2.3, 0.6]) b.tube([[x, g.y, z], [x, 15, z]], 0.03, m.dark, 4);
    for (const x of [44.5, 50]) this.strut(b, x, 4.4, x + 1.2, g.y0, -2.5, m.beam);
    // Kaserne und Aufzugsturm
    b.box(57, 0, -5.6, 76, 5.6, -5, m.corrCold); b.box(57, 5.6, -5.8, 76, 6, -4.6, m.beam); this.snowCap(b, 57, 76, 6, -5.8, -4.6, 0.8);
    for (const x of [58, 61.4, 65, 68.6]) b.box(x, 0, -5, x + 0.7, 5.6, -4.5, m.post);
    for (const x of [58.8, 62.2, 64, 65.8]) b.box(x, 3.5, -5, x + 1, 4.6, -4.95, m.window, undefined, true);
    b.box(63.2, 3.75, -4.9, 63.8, 3.95, -4.7, m.lampR);
    b.box(75, 0, -5.6, 82, 14, 2.1, m.panel); b.box(69.3, 6, -5.6, 75, 14, -4.6, m.panel);
    b.cable([58.5, 5.4, -4.3], [69.4, 5.3, -4.3], 0.7, m.dark, 0.05); b.cable([43.6, 7, 5], [59.5, 7.2, 5], 1, m.dark, 0.05);
  }

  /** Unregelmäßige Schneekante aus kleinen Blöcken im Pixelraster */
  snowCap(b: Batch, x0: number, x1: number, y: number, z0: number, z1: number, fill = 0.85) {
    if ((x0 > 100 && x0 < 280) || x0 > 391) return; // drinnen liegt kein Schnee
    if (x0 < 363 && x1 > 363.5 && y < 6) x1 = 363;
    const r = rng(Math.abs(x0 * 131 + y * 977) | 0); let h = 1;
    if (z1 - z0 > 0.75) {
      // Tiefe Flächen: einzelne Schollen statt durchgehender Streifen, zur Rückseite hin dichter
      const n = (x1 - x0) * (z1 - z0) * 34 * fill | 0;
      for (let i = 0; i < n; i++) {
        const k = Math.pow(r(), 1.7), w = (2 + (r() * 9 | 0)) / PPM, d = (2 + (r() * 5 | 0)) / PPM;
        const x = Math.round((x0 + r() * (x1 - x0 - w)) * PPM) / PPM, z = z0 + k * (z1 - z0 - d);
        if (Math.sin(x * 1.9 + y) + Math.sin(x * 4.3) * 0.6 + 1.1 < k * 2.4) continue;
        if (x0 > 280 && z1 > 0.3 && puddle(x, z) > 0.4) continue; // in Pfützen geschmolzen
        b.box(x, y, z, Math.min(x1, x + w), y + (1 + (r() * 3 * (1 - k) | 0)) / PPM, z + d, this.mats.snow);
      }
      return;
    }
    for (let x = x0; x < x1 - 0.05;) {
      const w = Math.min(x1 - x, (2 + (r() * 6 | 0)) / PPM);
      h = Math.max(0, Math.min(4, h + (r() * 3 | 0) - 1));
      if (h && r() < fill) b.box(x, y, z0, x + w, y + h / PPM, z1 + (r() * 3 | 0) / PPM, this.mats.snow);
      x += w;
    }
  }

  /** Liegt an dieser Stelle loser Schnee? */
  snowy(x: number, y: number) { return this.drifts.some(q => q.d.on(x, y)); }
  private tread(g: Game, dt: number, camX: number) {
    const p = g.player, air = p.state === 'air', feet: Foot[] = [{ x: p.x, y: p.y, z: p.z, vx: p.vx, state: p.state, slam: this.wasAir && !air && p.grounded }];
    this.wasAir = air;
    for (const q of g.guards) if (q.alive && Math.abs(q.x - camX) < 14) feet.push(q);
    for (const q of this.drifts) q.update(dt, feet, camX);
    this.fx.wake(dt, p.x, p.y + p.h * 0.5, p.vx, p.vy);
  }

  private snowClumps() {
    const r = rng(77), n = 8800, mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mats.snow, n), o = new THREE.Object3D();
    const centers: number[][] = [];
    for (let i = 0; i < 178; i++) centers.push([L.left + r() * (L.right - L.left), r() < 0.68 ? -1.75 + r() * 0.8 : 0.9 + r() * 1.1, 0.25 + r() * 0.8]);
    let k = 0;
    for (let i = 0; i < n * 1.15 && k < n; i++) {
      const c = centers[r() * centers.length | 0], a = r() * 6.28, q = Math.pow(r(), 0.7) * c[2];
      const x = Math.round((c[0] + Math.cos(a) * q * 1.9) * PPM) / PPM, z = Math.min(2.05, c[1] + Math.sin(a) * q * 0.7);
      if ((x > L.pit.x0 - 0.1 && x < L.pit.x1 + 0.1) || (x > 18.8 && x < 28)) { c[0] = L.left + r() * (L.right - L.left); continue; }
      if (puddle(x, z) > 0.4) continue;
      const s = (1 + (r() * 4 | 0)) / PPM;
      o.position.set(x, 0.01, z); o.scale.set(s * 1.5, (0.5 + r() * 1.8 * (1 - q / c[2])) / PPM * 2, s); o.updateMatrix(); mesh.setMatrixAt(k++, o.matrix);
    }
    mesh.count = k; mesh.receiveShadow = true; this.scene.add(mesh);
  }

  private sky() {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1400, 400), new THREE.ShaderMaterial({
      depthWrite: false, fog: false,
      vertexShader: `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: /* glsl */`varying vec3 w;void main(){float h=clamp((w.y+14.)/62.,0.,1.);
        vec3 warm=mix(vec3(1.25,.48,.2),vec3(.3,.08,.07),pow(h,.75)),cold=mix(vec3(.16,.27,.31),vec3(.015,.03,.05),pow(h,.6));
        float s=exp(-length((w.xy-vec2(-14.,10.))*vec2(.03,.045)));
        gl_FragColor=vec4(mix(warm,cold,smoothstep(-6.,70.,w.x))+vec3(1.7,.72,.26)*s*.9,1.);}`,
    }));
    sky.position.set(30, 20, -90); sky.renderOrder = -10; this.scene.add(sky);
    const layers = [[-70, 560, 190, 1, 0x3a1c18, 0xc05a2c, 0.5, 0], [-44, 560, 200, 2, 0x1e1315, 0x8a3c22, 0.8, -4], [-26, 560, 190, 3, 0x100d10, 0x4a2218, 1, -6]];
    for (const [z, w, h, seed, wall, haze, den, y] of layers) {
      const p = cityTexture(w, h, seed, wall, haze, 0xffa858, den);
      const sc = (19 - z) / 19 / PPM * 1.15, map = p.map(), em = p.emissive();
      for (const t of [map, em]) { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapT = THREE.ClampToEdgeWrapping; }
      const mat = new THREE.ShaderMaterial({
        transparent: true, uniforms: { m: { value: map }, e: { value: em }, dr: this.drift },
        vertexShader: `uniform float dr;varying vec2 u;varying float x;void main(){vec4 w=modelMatrix*vec4(position,1.);x=w.x;u=vec2((w.x-8.-dr)/${(w * sc).toFixed(3)}+.5,uv.y);gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: /* glsl */`uniform sampler2D m,e;varying vec2 u;varying float x;void main(){vec4 c=texture2D(m,u);if(c.a<.5)discard;
          float k=smoothstep(4.,${(30 - z * 0.5).toFixed(1)},x);float l=dot(c.rgb,vec3(.4,.4,.2));
          gl_FragColor=vec4(mix(c.rgb,l*vec3(.45,.95,1.1),k)+texture2D(e,u).rgb*1.5,1.);}`,
      });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1000, h * sc), mat);
      q.position.set(30, h * sc / 2 - 9 + y, z); q.renderOrder = -9 + z / -100; this.scene.add(q);
    }
    // Fliegender Verkehr
    for (const [x, y, z, v, c] of [[-20, 11, -34, 5, 0xffc080], [10, 14, -34, 6, 0xffc080], [30, 9, -22, -4, 0xff3020], [-5, 16, -50, -7, 0xff3020], [40, 12.5, -34, 5.5, 0xffc080]]) {
      const g = this.car(v > 0 ? 1 : -1, c, z < -40 ? 1.6 : 1.25); g.position.set(x, y, z); this.scene.add(g);
      this.cars.push({ o: g, v, x0: -50, x1: 115 });
    }
  }

  /** Fremdes Flugauto als Silhouette mit Lichtern; `dir`: wohin die Nase zeigt */
  car(dir: 1 | -1, c: number, scale: number) {
    const g = new THREE.Group(), hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.6), new THREE.MeshBasicMaterial({ color: 0x0a0b0e }));
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 0.5), hull.material); cab.position.y = 0.33;
    const li = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.62), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(5) })); li.position.x = dir * 0.95;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.62), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.2) })); tail.position.x = -li.position.x;
    g.add(hull, cab, li, tail, this.fx.halo(li.position.x, 0, 0.4, 2.2, c, 0.8)); g.scale.setScalar(scale); return g;
  }

  /** Kuriergleiter der Spielfigur. Lage und Lichter kommen aus der Anfangsszene. */
  private makeGlider() {
    const p = gliderTexture(), side = p.mat({ glow: 1.5, rough: 0.5, metal: 0.35 }), W = 192 / PPM, H = 80 / PPM;
    const sh = new THREE.Shape();
    const pt = [[0.1, 0.5], [0, 1.15], [0.55, 1.5], [1.35, 2.2], [1.9, 2.35], [4.9, 2.35], [5.6, 2.0], [6, 1.5], [6, 0.75], [5.3, 0.3], [0.9, 0.3]];
    pt.forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.5, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.16, bevelSegments: 1 });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / W, uv.getY(i) / H);
    const hull = new THREE.Mesh(g, side); hull.castShadow = hull.receiveShadow = true;
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = !(m instanceof THREE.MeshBasicMaterial); o.receiveShadow = true; this.glider.add(o); return o; };
    this.glider.add(hull);
    for (const x of [-0.75, 6.5]) for (const z of [-0.25, 1.75]) {
      add(new THREE.CylinderGeometry(0.62, 0.55, 0.34, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x39464a, side: THREE.DoubleSide, flatShading: true, roughness: 0.5, metalness: 0.4 }), x, 0.85, z);
      add(new THREE.TorusGeometry(0.6, 0.05, 4, 14), this.mats.pipe, x, 1.02, z, Math.PI / 2);
      const fan = new THREE.Group(); fan.position.set(x, 0.9, z);
      for (let a = 0; a < 3; a++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.12), this.mats.dark); bl.rotation.y = a * Math.PI / 3; fan.add(bl); }
      this.glider.add(fan); this.fans.push(fan);
    }
    for (const x of [-0.1, 6]) add(new THREE.BoxGeometry(1, 0.18, 2), this.mats.dark, x, 0.85, 0.75);
    add(new THREE.BoxGeometry(0.1, 0.22, 1.3), this.mats.lampR, 6.13, 1.3, 0.75);
    add(new THREE.BoxGeometry(0.1, 0.16, 1.2), this.lampHead, -0.06, 1.0, 0.75);
    add(new THREE.BoxGeometry(0.9, 0.16, 0.7), this.mats.dark, 2.8, 2.5, 0.75); add(new THREE.BoxGeometry(0.24, 0.16, 0.5), this.lampTop, 2.6, 2.63, 0.75);
    this.glider.add(this.fx.halo(6.3, 1.3, 1.7, 2.6, 0xff3020, 0.75), this.nose = this.fx.halo(-0.3, 1, 1.7, 2.6, 0xa8e8ff, 0.6));
    for (const x of [-0.75, 6.5]) { const h = this.fx.halo(x, 0.35, 1.9, 2.6, 0x60d8ff, 0.7); this.thrust.push(h); this.glider.add(h); }
    this.headlight = this.fx.beam([-0.12, 1.16], [-0.12, 0.86], [-10, 2.6], [-10, -1.4], 1.5, 0xbfe8ff, 0.55); this.glider.add(this.headlight);
    // Figur in der Kanzel
    const skin = new THREE.MeshBasicMaterial({ color: 0x8a6048 }), coat = new THREE.MeshBasicMaterial({ color: 0x2c4238 }), hair = new THREE.MeshBasicMaterial({ color: 0x15100f });
    for (const [x, y, sx, sy, mt] of [[1.72, 1.5, 0.42, 0.28, coat], [1.69, 1.74, 0.2, 0.22, skin], [1.72, 1.86, 0.26, 0.1, hair], [1.79, 1.76, 0.1, 0.18, hair], [1.4, 1.5, 0.3, 0.08, coat]] as const) { const o = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), mt); o.position.set(x, y, 1.68); this.pilot.add(o); }
    this.glider.add(this.pilot);
    for (const x of [1.3, 4.6]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1, 0.12), this.mats.pipe), foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), this.mats.dark); leg.geometry.translate(0, -0.5, 0); leg.position.set(x, 0.3, 0.9); foot.position.set(x, 0, 0.9); leg.castShadow = foot.castShadow = true; this.legs.push(leg, foot); this.glider.add(leg, foot); }

    for (const [x, y, z, color, k, dist] of [[3, 0, 1, 0xff8a40, 16, 9], [6.8, 1.3, 1.2, 0xff2a18, 14, 7]])
      this.pool.defs.push({ x: 0, y: 0, z: 0, color, k, dist, at: v => this.glider.localToWorld(v.set(x, y, z)), on: () => 1 - this.flight.locked * 0.45 });
    this.glider.scale.setScalar(1.12);
    this.scene.add(this.glider);
    const maps = [3, 8, 21].map(seed => {
      const c = document.createElement('canvas'), q = c.getContext('2d')!, r = rng(seed); c.width = c.height = 64;
      for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 15, s = 7 + r() * 9, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, g = q.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, 64, 64); }
      return new THREE.CanvasTexture(c);
    });
    for (let i = 0; i < 72; i++) { const o = this.fx.halo(0, 0, 0, 1, 0xffffff); o.material = new THREE.SpriteMaterial({ map: maps[i % 3], color: i % 2 ? 0xc79a86 : 0x9fa3ac, rotation: i, depthWrite: false, transparent: true }); o.visible = false; this.puffs.push({ o, v: 0, life: 0 }); }
  }
  /** Schneestaub, den die Rotoren am Boden zur Seite drücken; `k`: Stärke, `n`: sofort so viele Wolken */
  blow(x: number, k: number, dt: number, n = 0) {
    this.puff += k * dt * 26 + n;
    for (const p of this.puffs) {
      if (p.life <= 0) {
        if (this.puff < 1) { p.o.visible = false; continue; }
        this.puff--; const d = Math.random() < 0.5 ? -1 : 1; p.life = 1; p.v = d * (4 + Math.random() * 7) * (n ? 1.9 : 1);
        p.o.visible = true; p.o.position.set(x + d * (1 + Math.random() * 3), 0.25, -2.6 + Math.random() * 3.6);
      }
      p.life -= dt / 1.3; p.v *= 1 - 1.9 * dt; p.o.position.x += p.v * dt; p.o.position.y += dt * 0.55;
      p.o.scale.setScalar(1.4 + (1 - p.life) * 4.2); p.o.material.opacity = Math.max(0, Math.min(1, (1 - p.life) * 7) * p.life) * 0.95;
    }
    this.puff = Math.min(this.puff, 3);
  }

  lamp(x: number, y: number, z: number, col: number, k: number, seed = 0) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.36, 0.15), col === 0xff3a20 ? this.mats.lampR : this.mats.lampW); box.position.set(x, y, z); this.scene.add(box);
    this.pool.defs.push({ x, y, z, color: col, k, dist: 13, halo: this.fx.halo(x, y, z + 0.3, 3.4, col, 0.3), seed, spot: true });
  }

  /** Deckenlicht ohne Lampenkasten: rundum schwächer, dafür nach unten ein Kegel, der Schatten werfen kann */
  overhead(x: number, y: number, z: number, color: number, k: number, dist: number, seed = 0) {
    this.pool.defs.push({ x, y, z, color, k: k * 0.7, dist, seed }, { x, y, z, color, k: k * 0.7, dist: dist + 2, seed, spot: true });
  }

  private lights() {
    const s = this.scene, fx = this.fx;
    const hemi = new THREE.HemisphereLight(0x6a7c88, 0x3a261a, 1.1); s.add(hemi);
    // Schwaches Frontlicht, damit Vorderseiten ihre Zeichnung behalten: links warm, rechts kühl
    const warm = new THREE.DirectionalLight(0xffb48a, 1.15); warm.position.set(-14, 7, 15); s.add(warm);
    const cool = new THREE.DirectionalLight(0x86c4d8, 0.8); cool.position.set(16, 9, 14); s.add(cool);
    this.front = [[hemi, 1.1], [warm, 1.15], [cool, 0.8]];
    // Tiefe Abendsonne von hinten: zeichnet Gitter und Pfosten als Schatten auf den Boden
    const sun = new THREE.DirectionalLight(0xff8246, 5.2);
    sun.castShadow = true; this.sun = sun;
    const c = sun.shadow.camera; c.left = -28; c.right = 28; c.top = 16; c.bottom = -14; c.near = 1; c.far = 90;
    sun.shadow.mapSize.set(4096, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    s.add(sun, sun.target);

    const lamp = this.lamp.bind(this);
    lamp(-8.2, 4.7, -3.7, 0xa6ecff, 80); lamp(3.8, 4.7, -3.7, 0xa6ecff, 90); lamp(17.2, 3.4, -1.5, 0xa6ecff, 46, 3); lamp(31, 3.5, -1.5, 0xa6ecff, 50); lamp(47.6, 3.2, -1.5, 0xa6ecff, 46); lamp(60.9, 3.5, -1.5, 0xa6ecff, 46, 5); lamp(67, 3.5, -1.5, 0xa6ecff, 46);
    const pl = (x: number, y: number, z: number, col: number, k: number, d: number, seed = 0) => { this.pool.defs.push({ x, y, z, color: col, k, dist: d, seed }); };
    pl(22.5, 4.3, -0.6, 0xff3a20, 34, 10, 7); pl(26.4, 4.3, -0.6, 0xa6ecff, 22, 8);
    pl(L.exit, 2.6, -0.8, 0x49ffb4, 14, 7);
    pl(10.5, -2.6, -3, 0xff3a20, 12, 7); pl(24, 8.6, -2.5, 0xa6ecff, 40, 12);
    pl(39.2, 3.6, -1.5, 0xff3a20, 30, 10); pl(53.7, 0.75, -2.2, 0xff8a30, 12, 7); pl(54, 4.8, -1, 0xffb060, 16, 9, 9); pl(63.5, 3.4, -3, 0xff3a20, 16, 8); pl(44, 1.8, -3.4, 0xff8a40, 12, 7);
    fx.halo(38, 4.15, -0.2, 3.4, 0xff3a20, 0.5); fx.halo(54, 5.05, -1.4, 2.6, 0xffb060, 0.5); fx.halo(63.5, 3.6, -4.4, 2.4, 0xff3a20, 0.5);
    fx.halo(10, -3, -4.2, 4, 0xff3a20, 0.5); fx.halo(22.5, 4.6, -0.8, 3, 0xff3a20, 0.7); fx.halo(26.5, 4.6, -0.8, 3, 0xa6ecff, 0.6);
    fx.halo(24, 9, -4, 4, 0xa6ecff, 0.5); fx.halo(6.8, 7.2, -4.4, 6, 0xff4a22, 0.28); fx.halo(19.5, 3.5, 1.3, 1.6, 0xff3a20, 0.7);

    // Suchscheinwerfer hinter dem Zaun
    for (const x of [46.5, 56.5, 64]) { const q = fx.beam([-0.15, 0], [0.15, 0], [-2.6, 20], [2.6, 20], 0, 0x9fdcf0, 0.3); q.position.set(x, -2, -16); this.search.push(q); }
    // Lichtschächte und Nebel
    fx.beam([-11.4, 10], [-3, 10], [-7, 0], [4.5, 0], -3.3, 0xff7a3a, 0.5); fx.beam([-2, 10], [3, 10], [3, 0], [10.5, 0], -3.2, 0xff7a3a, 0.42, 0.2, 0.05);
    fx.beam([-9.5, 9], [-7, 9], [-4, 0], [-0.5, 0], 0.9, 0xff8a4a, 0.14); fx.beam([9.5, 10], [12, 10], [13, 0], [17, 0], -3.3, 0xff7a3a, 0.2, 0.3, 0.06);
    for (const x of [-8.2, 3.8]) fx.beam([x - 0.4, 4.6], [x + 0.4, 4.6], [x - 2, 0], [x + 2, 0], -3.1, 0x8ad8f0, 0.28);
    for (const x of [17.2, 31, 47.6, 60.9, 67]) fx.beam([x - 0.4, 3.3], [x + 0.4, 3.3], [x - 1.7, 0], [x + 1.7, 0], -1.25, 0x8ad8f0, 0.2);
    fx.beam([22, 4.8], [23, 4.8], [20.6, 0], [24.6, 0], -1.2, 0xff3018, 0.3); fx.beam([26, 4.8], [26.9, 4.8], [24.6, 0], [28, 0], -1.2, 0x8ad8f0, 0.25);
    fx.mist(28, 3, -12, 130, 16, 0xe07038, 0x2f5660, 0.55, 0.05, 0.12); this.flatMist.push(fx.mist(27, 1.2, -3.4, 108, 5, 0xc86a3c, 0x3c6a72, 0.38, 0.07));
    this.flatMist.push(fx.mist(27, 0.5, 1.4, 108, 3, 0xa85a34, 0x35626a, 0.24, 0.1, 0.3)); fx.mist(10.5, -3, -1, 3.4, 4.5, 0xff5a30, 0xff5a30, 0.5, 0.1, 0.4);
  }

  /** Gleiter und Schlucht nach dem Drehbuch stellen */
  private fly(intro: Intro, dt: number, t: number, camX: number, camY: number) {
    const s = intro.shot, f = this.flight, g = this.glider, S = 1.12, cx = 3 * S, cy = 1.25 * S;
    this.canyon.update(s, camX, camY, dt); this.air = s;
    if (s.canyon) { this.drift.value += s.speed * dt; this.fx.gust.value += s.speed * dt * 0.8; } else this.drift.value = 0;
    const idle = intro.locked ? 0 : 1, a = s.tilt + Math.sin(t * 0.55) * 0.012 * idle;
    // Gedreht wird um die Mitte des Gleiters
    g.rotation.set(s.roll, 0, a, 'XYZ'); this.mid.set(cx, cy, 0.84).applyQuaternion(g.quaternion); g.position.set(s.x - this.mid.x, s.y + Math.sin(t * 0.8) * 0.07 * idle - this.mid.y, s.z + 0.84 - this.mid.z);
    f.locked += ((intro.locked ? 1 : 0) - f.locked) * Math.min(1, dt * 7); f.thrust += (s.thrust * idle - f.thrust) * Math.min(1, dt * 3);
    const on = 1 - f.locked, blink = intro.locked && t % 1.6 < 0.8 ? 1 : 0;
    this.lampHead.color.setRGB(0.15 + 3.2 * on, 0.18 + 3.8 * on, 0.2 + 4.2 * on); this.nose.material.opacity = on; this.headlight.visible = on > 0.3;
    if (intro.locked) this.lampTop.color.setRGB(0.3 + 5 * blink, 0.1 + 0.3 * blink, 0.05); else this.lampTop.color.setRGB(5, 2.2, 0.5);
    for (const h of this.thrust) { h.material.opacity = f.thrust * (0.85 + 0.15 * Math.sin(t * 31)); h.scale.setScalar(1.6 + f.thrust * 1.6); }
    this.pilot.visible = !s.body;
    // Stützen reichen bis zum Boden
    const len = s.legs * Math.max(0.01, (g.position.y - 0.05) / S + 0.3);
    for (let i = 0; i < 4; i += 2) { this.legs[i].visible = this.legs[i + 1].visible = s.legs > 0.02; this.legs[i].scale.y = Math.max(0.01, Math.min(len, s.legs * 2.3)); this.legs[i + 1].position.y = 0.3 - this.legs[i].scale.y; }
    for (const q of this.fans) q.rotation.y += dt * (4 + f.thrust * 50) * (intro.locked ? f.thrust : 1);
  }

  update(g: Game, intro: Intro, dt: number, t: number, camX: number, camY: number) {
    this.fly(intro, dt, t, camX, camY);
    // Grundhelligkeit und Nebel je Raum
    const room = roomAt(camX), ride = this.shaft.ride, a0 = ride ? roomAt(ride.def.from.x) : room, b0 = ride ? roomAt(ride.def.to.x) : room, mix = ride?.blend ?? 0;
    const dim = DIM[a0] + (DIM[b0] - DIM[a0]) * mix, open = 1 - this.shaft.cover; this.pool.only = this.shaft.full;
    for (const [l, k] of this.front) l.intensity = k * dim;
    (this.scene.fog as THREE.FogExp2).color.setHex(HAZE[a0]).lerp(this.fogC.setHex(HAZE[b0]), mix);
    // In der Schlucht verschwindet die Ferne im Abendlicht, nach hinten im kalten Dunst
    const f = this.scene.fog as THREE.FogExp2, a = this.air; f.density = 0.012;
    if (a?.canyon && a.free > 0) { const back = a.aim.x > a.eye.x; f.density = 0.012 + 0.002 * a.free; f.color.lerp(this.fogC.setHex(back ? 0x2c2428 : 0x8a4420), a.free); }
    this.rooms.update(g, t); this.roofs.update(g, dt, t); this.tower.update(g, t); this.tread(g, dt, camX);
    this.fx.gust.value -= dt * g.wind * 13;
    const k = g.doorOpen, lift = g.player.state === 'force' ? Math.max(0, (k - 0.25) / 0.75) : k;
    this.shutter.position.y = L.wall.door / 2 + lift * lift * 1.95 + (k > 0 && k < 1 ? Math.sin(t * 90) * 0.008 : 0);
    this.lockerDoor.rotation.y = -Math.max(0, g.lockerOpen - 0.3) / 0.7 * 2.1;
    this.core = g.lockerOpen;
    // Die Sonne wandert mit der Kamera mit; über der Wachzone ist sie schon untergegangen
    const sx = Math.round(camX / 7) * 7, night = Math.min(1, Math.max(0, (camX - 27) / 13));
    this.sun.target.position.set(sx, 0, 0); this.sun.position.set(sx - 26, 17, -24);
    this.sun.color.setHex(0xff8246).lerp(new THREE.Color(0x7fb8d8), night); this.sun.intensity = room === 'tunnel' ? 0 : (5.2 - night * 2.6) * open;
    this.search.forEach((m, i) => { m.rotation.z = Math.sin(t * 0.35 + i * 2.1) * 0.45; });
    for (const i of this.items) { i.o.visible = !g.finds.has(i.id); i.o.position.y = i.y + Math.sin(t * 2.2) * 0.07; i.o.children[0].rotation.y = t * 1.6; }
    for (const c of this.cars) { c.o.position.x += c.v * dt; if (c.o.position.x > c.x1) c.o.position.x = c.x0; if (c.o.position.x < c.x0) c.o.position.x = c.x1; }
    this.pool.update(camX, camY, t);
  }
}

export function quad(x: number, y: number, w: number, h: number, z: number) {
  const g = new THREE.PlaneGeometry(w, h); g.translate(x + w / 2, y + h / 2, z); return g;
}
