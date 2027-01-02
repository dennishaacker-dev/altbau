import * as THREE from 'three';
import { Pix, rng } from './pix';
import type { Mats } from './textures';
import { Batch, quad } from './world';

/** Höhe der Straße in der Schlucht und Tiefe der Häuser */
export const STREET = -21.5; const DEEP = 5, FLOOR = 2.6;

/** Licht der Straße: unten sind die Fassaden warm angeleuchtet, nach oben verliert es sich */
export function streetLit<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float hY;').replace('#include <project_vertex>', '#include <project_vertex>\nhY=(modelMatrix*vec4(transformed,1.)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float hY;').replace('#include <opaque_fragment>', `outgoingLight+=diffuseColor.rgb*vec3(3.4,1.5,.62)*exp(-max(hY+${(-STREET).toFixed(1)},0.)*.17);\n#include <opaque_fragment>`);
  };
  return m;
}

const CW = 40, CH = 48, COLS = 8, ROWS = 5;
/** Fensterbogen: 40 verschiedene Fenster, Lüfter und Läden. Jede Fläche am Haus greift sich eine Zelle. */
function windowSheet() {
  const p = new Pix(CW * COLS, CH * ROWS, 0x1a2124, 41), r = p.r;
  const at = (n: number, row: number) => [n * CW, row * CH] as const;
  // Wohnungen, Reihe 0 hell, Reihe 1 dunkel
  for (let row = 0; row < 2; row++) for (let n = 0; n < 8; n++) {
    const [x, y] = at(n, row), lit = row === 0;
    p.rect(x, y, CW, CH, 0x3b4446, 1).mul(x, y, CW, 1, 1.5).mul(x, y + CH - 1, CW, 1, 0.5).rect(x, y + 43, CW, 5, 0x6b716c, 3).mul(x, y + 43, CW, 1, 1.5).mul(x, y + 47, CW, 1, 0.5);
    const g = (a: number, b: number, w: number, h: number, c: number, k: number) => lit ? p.glow(x + a, y + b, w, h, c, k) : p.rect(x + a, y + b, w, h, c, 0);
    if (lit) {
      const c = [0xe09a48, 0xd98a3a, 0xf0b060, 0xe8a850, 0x4a78d8, 0xe0508a, 0xbfe0d8, 0x9a4a26][n], k = [0.6, 0.55, 0.7, 0.6, 0.5, 0.6, 0.6, 0.45][n];
      g(4, 4, 32, 37, c, k); g(4, 28, 32, 13, c, k * 0.72);
      if (n === 0) { g(4, 4, 7, 37, 0x9a4a30, 0.45); g(29, 4, 7, 37, 0x9a4a30, 0.45); for (const a of [6, 9, 31, 34]) g(a, 4, 1, 37, 0x6a3020, 0.35); }
      if (n === 1) for (let b = 4; b < 27; b += 3) p.rect(x + 4, y + b, 32, 1, 0x2a1a10);
      if (n === 2) { p.rect(x + 17, y + 16, 7, 8, 0x140e0c).rect(x + 13, y + 24, 15, 17, 0x140e0c); g(8, 4, 2, 8, 0x5a3a1a, 0.3); g(6, 11, 6, 4, 0xfff0c0, 1); }
      if (n === 3) { p.rect(x + 23, y + 33, 8, 8, 0x4a2418); for (const [a, b] of [[20, 24], [25, 19], [29, 25], [24, 27], [31, 21]]) p.rect(x + a, y + b, 4, 8, 0x1a3020); g(7, 30, 7, 5, 0xfff0c0, 1); }
      if (n === 4) { g(9, 20, 15, 10, 0xa8d0ff, 1.1); p.rect(x + 7, y + 31, 19, 10, 0x0c1018).rect(x + 27, y + 27, 7, 14, 0x0c1018); }
      if (n === 5) { g(8, 8, 24, 2, 0xff90c0, 1.1); p.rect(x + 6, y + 30, 28, 11, 0x200c18); }
      if (n === 6) { p.rect(x + 6, y + 14, 12, 2, 0x3a4a48).rect(x + 7, y + 9, 3, 5, 0x6a3a2a).rect(x + 12, y + 10, 4, 4, 0x2a4a5a).rect(x + 4, y + 33, 32, 8, 0x3a4644); g(19, 5, 8, 2, 0xffffff, 1.2); }
      if (n === 7) for (let a = 5; a < 36; a += 4) g(a, 4, 1, 37, 0x5a2814, 0.35);
      if (n !== 7) p.rect(x + 19, y + 4, 2, 37, 0x3b4446, 1); if (n % 2) p.rect(x + 4, y + 17, 32, 1, 0x3b4446, 1);
    } else {
      g(4, 4, 32, 37, 0x0c1317, 1);
      for (let b = 0; b < 37; b++) for (let a = 0; a < 32; a++) if ((a + b * 0.7 + n * 9) % 30 < 7) p.rect(x + 4 + a, y + 4 + b, 1, 1, 0x1f3038);
      if (n === 1) for (let b = 4; b < 30; b += 3) p.rect(x + 4, y + b, 32, 2, 0x4a4c46, 1);
      if (n === 2) for (const b of [6, 16, 27]) p.rect(x + 2, y + b, 36, 7, 0x5a4630, 2).mul(x + 2, y + b, 36, 1, 1.4);
      if (n === 3) { p.plate(x + 5, y + 22, 30, 20, 0x8b9088, 2); for (let b = 26; b < 39; b += 2) p.rect(x + 8, y + b, 17, 1, 0x2a3032); }
      if (n === 4) { p.rect(x + 4, y + 4, 11, 37, 0x4a3a34, 0).rect(x + 25, y + 4, 11, 37, 0x4a3a34, 0); }
      if (n === 5) { p.rect(x + 11, y + 8, 12, 15, 0x030506).rect(x + 16, y + 18, 11, 12, 0x030506); }
      if (n === 6) p.glow(x + 6, y + 28, 12, 9, 0x8a4a20, 0.35);
      if (n === 7) for (let b = 4; b < 41; b += 4) p.rect(x + 4, y + b, 32, 3, 0x59605c, 2).mul(x + 4, y + b, 32, 1, 1.3);
      if (n !== 2 && n !== 7 && n !== 3) p.rect(x + 19, y + 4, 2, 37, 0x3b4446, 1);
    }
  }
  // Büros: Glas von Pfosten zu Pfosten
  for (let n = 0; n < 8; n++) {
    const [x, y] = at(n, 2), c = [0xcfe8e4, 0xbfe0e0, 0xe8dcb8, 0x6ad0e0, 0, 0, 0x9ab8b8, 0][n];
    p.rect(x, y, CW, CH, 0x151d21, 1).rect(x + 1, y + 2, 38, 38, 0x0d171c, 0);
    if (c) { p.glow(x + 1, y + 2, 38, 38, c, 0.42).glow(x + 1, y + 24, 38, 16, c, 0.3); for (const a of [5, 24]) p.glow(x + a, y + 5, 10, 2, 0xffffff, 1); }
    else for (let b = 0; b < 38; b++) for (let a = 0; a < 38; a++) if ((a * 0.6 + b + n * 11) % 38 < 12) p.rect(x + 1 + a, y + 2 + b, 1, 1, 0x1d323a);
    if (c && n < 4) { p.rect(x + 3, y + 30, 15, 10, 0x10181a).rect(x + 23, y + 29, 13, 11, 0x10181a); p.glow(x + 6, y + 25, 6, 4, 0x80e0ff, 0.9); }
    if (n === 2) p.rect(x + 25, y + 17, 5, 6, 0x0c1012).rect(x + 23, y + 23, 9, 17, 0x0c1012);
    if (n === 6) for (let b = 3; b < 26; b += 3) p.rect(x + 1, y + b, 38, 2, 0x26302f);
    if (n === 7) p.glow(x + 28, y + 6, 6, 3, 0x40ff90, 1);
    p.rect(x, y, 1, CH, 0x4a575a, 2).rect(x, y + 41, CW, 7, 0x1c262a, 1).mul(x, y + 41, CW, 1, 1.6);
  }
  // Bullaugen der Kapseln, dazu Technik
  for (let n = 0; n < 8; n++) {
    const [x, y] = at(n, 3); p.rect(x, y, CW, CH, 0x4b5352, 1);
    if (n < 4) {
      const c = [0xf0a850, 0x60d8e0, 0, 0xf06aa0][n];
      for (let b = 0; b < CH; b++) for (let a = 0; a < CW; a++) { const d = Math.hypot(a - 19.5, b - 23.5); if (d < 15) c ? p.glow(x + a, y + b, 1, 1, c, b > 28 ? 0.35 : 0.6) : p.rect(x + a, y + b, 1, 1, (a + b) % 24 < 6 ? 0x1f3038 : 0x0c1317, 0); else if (d < 18) p.rect(x + a, y + b, 1, 1, a + b < 42 ? 0x8a938f : 0x2a3130, 3); }
      if (c) p.rect(x + 12, y + 30, 16, 5, 0x1a1412);
    } else if (n === 4) for (let b = 4; b < 44; b += 5) p.rect(x + 3, y + b, 34, 2, 0x0c1012, 0).mul(x + 3, y + b + 2, 34, 1, 1.5);
    else if (n === 5) { p.plate(x + 5, y + 6, 30, 36, 0x55605c, 2).hazard(x + 8, y + 34, 24, 5); p.glow(x + 10, y + 11, 3, 3, 0xff4020, 1.5).glow(x + 16, y + 11, 3, 3, 0x40ff90, 1.5); }
    else if (n === 6) { for (let b = 0; b < CH; b++) for (let a = 0; a < CW; a++) { const d = Math.hypot(a - 19.5, b - 23.5), t = Math.atan2(b - 23.5, a - 19.5); if (d < 18) p.rect(x + a, y + b, 1, 1, d > 16 ? 0x7a827e : d < 4 ? 0x5a625e : Math.sin(t * 5 + d * 0.16) > 0 ? 0x2c3436 : 0x080b0d, d > 16 ? 2 : 0); } }
    else { p.rect(x + 9, y + 4, 22, 44, 0x2a3336, 0).plate(x + 11, y + 6, 18, 42, 0x5a3a2a, 1).glow(x + 12, y + 1, 16, 2, 0xffa040, 1.2); }
  }
  // Läden an der Straße
  for (let n = 0; n < 8; n++) {
    const [x, y] = at(n, 4), c = [0xffa040, 0xff4a7a, 0x49e0ff, 0xffe0a0, 0x49ffb4, 0xff6030, 0xb080ff, 0xffc870][n];
    p.rect(x, y, CW, CH, 0x1c2224, 1).glow(x + 2, y + 3, 36, 8, c, 1.1).glow(x + 2, y + 17, 36, 27, c, 0.5);
    for (let a = 4; a < 34; a += 5) p.rect(x + a, y + 5, 3, 4, 0x1a1210); for (let a = 0; a < CW; a += 8) p.rect(x + a, y + 12, 4, 5, 0x7a2a20, 2).rect(x + a + 4, y + 12, 4, 5, 0xa09a88, 2);
    for (let q = 0; q < 4; q++) { const a = 3 + (r() * 30 | 0), h = 8 + (r() * 8 | 0); p.rect(x + a, y + 44 - h, 4, h, 0x120d0c); }
  }
  return p.noise(0.08).mat({ glow: 1.7, rough: 0.5 });
}

/** Zusätzliche Oberflächen nur für die Schlucht */
export function makeHouseMats(m: Mats) {
  const tint = (q: THREE.MeshStandardMaterial, c: number) => { const o = q.clone(); o.color.setHex(c).multiplyScalar(1.5); o.userData = q.userData; return streetLit(o); };
  const own = (q: THREE.MeshStandardMaterial) => { const o = q.clone(); o.userData = q.userData; return streetLit(o); };
  const con = new Pix(128, 166, 0x5e605b, 42);
  for (let y = 0; y < 166; y += 83) for (let x = 0; x < 128; x += 64) { con.plate(x, y, 64, 83, 0x6a6c66, 1, false); for (const [a, b] of [[8, 10], [54, 10], [8, 70], [54, 70]]) con.rect(x + a, y + b, 2, 2, 0x2a2c2a, 0); }
  con.noise(0.12).noise(0.14, 6).streaks(46, 0x1c1d1a, 60, 0.45).streaks(8, 0x5a2c16, 30, 0.5);
  const tile = new Pix(96, 96, 0x1c2624, 43);
  for (let y = 0; y < 96; y += 8) for (let x = 0; x < 96; x += 8) tile.rect(x, y, 7, 7, [0x4a6a62, 0x527269, 0x456259, 0x5a7a70][tile.r() * 4 | 0], 1).mul(x, y, 7, 1, 1.25);
  for (let n = 0; n < 9; n++) tile.rect((tile.r() * 12 | 0) * 8, (tile.r() * 12 | 0) * 8, 7, 7, 0x2a2622, 0);
  tile.noise(0.14).streaks(26, 0x14130f, 40, 0.5);
  const plaster = new Pix(128, 128, 0x8a7a62, 44);
  for (let n = 0; n < 12; n++) { const x = plaster.r() * 128 | 0, y = plaster.r() * 128 | 0, w = 6 + plaster.r() * 20 | 0, h = 4 + plaster.r() * 12 | 0; for (let b = 0; b < h; b += 6) plaster.rect(x + (b / 6 % 2) * 3, y + b, w, 5, 0x5a3a2c, 0); }
  plaster.noise(0.1).noise(0.16, 5).streaks(60, 0x2a241c, 70, 0.45);
  const steel = new Pix(84, 83, 0x1c272c, 45); for (let x = 0; x < 84; x += 42) steel.plate(x, 0, 42, 83, 0x2c3b42, 1); steel.noise(0.1).streaks(14, 0x0c1012, 50, 0.4);
  const vneon = (t: string, c: number, s = 3) => {
    const p = new Pix(3 * s + 8, t.length * 6 * s + 6, 0x0b0e10, 46); p.frame(0, 0, p.w, p.h, 0x2a3336, 2).glow(1, 1, p.w - 2, 1, c, 0.8).glow(1, p.h - 2, p.w - 2, 1, c, 0.8);
    [...t].forEach((q, i) => p.text(q, 4, 5 + i * 6 * s, c, s, 1)); return p.mat({ glow: 3 });
  };
  const board = (n: number) => {
    const p = new Pix(144, 80, 0x101416, 47 + n);
    if (n === 0) { // Strandurlaub
      for (let y = 4; y < 76; y++) p.glow(4, y, 136, 1, y < 26 ? 0x7a2a6a : y < 40 ? 0xe0506a : y < 52 ? 0xff9a50 : 0x1a6a8a, 0.55);
      for (let y = -15; y < 16; y++) { const w = Math.sqrt(256 - y * y) | 0; if (y + 38 < 52) p.glow(102 - w, y + 38, w * 2, 1, 0xffe090, 0.9); } for (let y = 54; y < 76; y += 4) p.glow(88 + (y % 3) * 3, y, 26, 1, 0xffd080, 0.8);
      for (let y = 30; y < 76; y++) p.rect(24 + ((y - 30) * (y - 30) / 300 | 0), y, 3, 1, 0x0c1012); for (const [a, b] of [[-14, 4], [-10, -4], [0, -7], [10, -4], [14, 4]]) for (let q = 0; q < 10; q++) p.rect(25 + a * q / 10, 30 + b * Math.sin(q / 6), 4, 2, 0x0c1012);
      p.text('SONNE AB 99', 46, 62, 0xffffff, 2, 1);
    } else if (n === 1) { // Nudelschale
      p.glow(4, 4, 136, 72, 0x8a1e1a, 0.5); for (let y = 0; y < 26; y++) { const w = 34 - y * y / 24 | 0; p.glow(44 - w, 38 + y, w * 2, 1, y < 3 ? 0xffffff : y % 9 < 2 ? 0x3a78d0 : 0xe8e0d0, 0.75); }
      for (let a = 0; a < 9; a++) p.glow(18 + a * 6, 30 + (a % 3) * 2, 5, 8 - (a % 3) * 2, 0xffd070, 0.8); for (let q = 0; q < 34; q++) { p.glow(40 + q, 34 - q * 0.8, 2, 2, 0xffb050, 0.8); p.glow(46 + q, 35 - q * 0.75, 2, 2, 0xffb050, 0.8); }
      p.text('HEISS', 88, 24, 0xffe8b0, 2, 1).text('IMMER', 88, 42, 0xffe8b0, 2, 1).text('OFFEN', 88, 60, 0xffe8b0, 2, 1);
    } else { // Gesicht in Streifen
      p.glow(4, 4, 136, 72, 0x0c3a4a, 0.6); for (let y = 6; y < 76; y += 2) { const d = (y - 36) / 30, w = Math.sqrt(Math.max(0, 1 - d * d)) * 26 | 0; p.glow(44 - w, y, w * 2, 1, 0x50e0e8, 0.75); }
      p.rect(27, 30, 12, 5, 0x082028).rect(49, 30, 12, 5, 0x082028).rect(36, 53, 17, 2, 0x082028); p.glow(53, 31, 4, 3, 0xff3a5a, 1.4); for (let a = 0; a < 5; a++) p.glow(57 + a * 3, 20 - a, 2, 30 - a * 3, 0xff3a5a, 0.5);
      p.text('NEUES', 84, 20, 0xffffff, 3, 0.9).text('AUGE', 84, 44, 0xffffff, 3, 0.9);
    }
    return p.frame(0, 0, 144, 80, 0x39464a, 3).frame(1, 1, 142, 78, 0x1a2022, 2).mat({ glow: 1.5 });
  };
  const conM = con.mat({ rough: 0.9, metal: 0 }), plM = plaster.mat({ rough: 0.9, metal: 0 }), tileM = tile.mat({ rough: 0.35, metal: 0 }), steelM = steel.mat({ rough: 0.35, metal: 0.5 });
  return {
    win: streetLit(windowSheet()), brickRed: tint(m.brick, 0xd88a78), brickGrey: tint(m.brick, 0x9aa4a8), brickOld: tint(m.brick, 0xc8b080),
    con: streetLit(conM), conDark: tint(conM, 0x6c7880), conWarm: tint(conM, 0xb09880), plaster: streetLit(plM), plasterGreen: tint(plM, 0x7aa090), tile: streetLit(tileM), tileBlue: tint(tileM, 0x8098d0), steel: streetLit(steelM),
    corr: own(m.corr), corrCold: own(m.corrCold), panel: own(m.panel), panelWarm: own(m.panelWarm), beam: own(m.beam), post: own(m.post), cont: own(m.cont), contCold: own(m.contCold),
    vHotel: vneon('HOTEL', 0xff5a9a), vBar: vneon('BAR', 0x49e0ff, 4), vPfand: vneon('PFAND', 0xffc040), vKino: vneon('KINO', 0xff4030, 4), vArzt: vneon('ZAHNARZT', 0x60ffb0),
    boards: [board(0), board(1), board(2)],
    strip: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.4, 4) }), stripWarm: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2, 0.7) }),
  };
}
export type HouseMats = ReturnType<typeof makeHouseMats>;
export type HouseKind = 'mietshaus' | 'platte' | 'büro' | 'werk' | 'stufen' | 'kapseln';
type Face = 'front' | 'back' | 'left' | 'right';

/** Schnee auf fernen Dächern: flache Schollen ohne Seiten, das spart gegenüber dem Schnee im Spiel fünf von sechs Flächen */
export function flatSnow(b: Batch, m: THREE.Material, x0: number, x1: number, y: number, z0: number, z1: number, fill = 0.85) {
  const r = rng(Math.abs(x0 * 131 + y * 977) | 0), pos: number[] = [], uv: number[] = [], n = (x1 - x0) * (z1 - z0) * 17 * fill | 0;
  for (let i = 0; i < n; i++) {
    const w = (4 + (r() * 12 | 0)) / 32, d = (3 + (r() * 7 | 0)) / 32, x = x0 + r() * (x1 - x0 - w), k = r() ** 1.5, z = z0 + k * (z1 - z0 - d), h = y + 0.02 + (r() * 3 | 0) / 32;
    if (Math.sin(x * 1.9 + y) + Math.sin(x * 4.3) * 0.6 + 1.1 < k * 2.4) continue;
    for (const [p, q] of [[x, z + d], [x + w, z + d], [x + w, z], [x, z + d], [x + w, z], [x, z]]) { pos.push(p, h, q); uv.push(p / 2, q / 2); }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); b.add(g, m);
}

/** Baukasten für die Häuser der Schlucht. Alle Fensterflächen landen in einem einzigen Netz. */
export class Houses {
  private pos: number[] = []; private nor: number[] = []; private uvs: number[] = [];
  constructor(private b: Batch, private m: Mats, private h: HouseMats, private snow: (b: Batch, x0: number, x1: number, y: number, z0: number, z1: number, fill?: number) => void) {}

  /** Fensterfläche auf einer Hausseite; `u` läuft auf der Seite entlang der Welt-Achse, `at` ist die Lage der Wand */
  win(f: Face, at: number, u: number, y: number, w: number, h: number, n: number, row: number) {
    const e = 0.04, u0 = (n + 0.01) / COLS, u1 = (n + 0.99) / COLS, v0 = 1 - (row + 0.99) / ROWS, v1 = 1 - (row + 0.01) / ROWS, side = f === 'left' || f === 'right', s = f === 'front' || f === 'left' ? 1 : -1, d = f === 'front' || f === 'right' ? 1 : -1;
    const a = s > 0 ? u : u + w, c = s > 0 ? u + w : u, P = (q: number, r: number) => side ? [at + d * e, r, q] : [q, r, at + d * e], N = side ? [d, 0, 0] : [0, 0, d];
    for (const [q, r, k, v] of [[a, y, u0, v0], [c, y, u1, v0], [c, y + h, u1, v1], [a, y, u0, v0], [c, y + h, u1, v1], [a, y + h, u0, v1]]) { this.pos.push(...P(q, r)); this.nor.push(...N); this.uvs.push(k, v); }
  }
  /** Senkrechtes Neonschild an einem Ausleger, von beiden Seiten lesbar. `face`: zur Kamera gedreht statt quer zur Fassade */
  vsign(to: Batch, q: THREE.Material, x: number, y: number, z: number, k: number, face = false) {
    const [sw, sh] = (q.userData.size as number[]).map(s => s * k), B = this.h.beam;
    if (face) { to.box(x, y, z - 0.2, x + sw, y + sh, z, q, undefined, true); for (const h of [0.15, 0.85]) to.box(x + sw / 2 - 0.05, y + sh * h, z - 1.6, x + sw / 2 + 0.05, y + sh * h + 0.1, z - 0.2, B); return; }
    to.box(x, y, z, x + 0.16, y + sh, z + sw, B); const f = quad(0, 0, sw, sh, 0);
    for (const d of [1, -1]) { const g = f.clone(); g.rotateY(d * Math.PI / 2); g.translate(x + 0.08 + d * 0.1, y, d > 0 ? z + sw : z); to.add(g, q); }
    for (const h of [0.15, 0.85]) to.box(x + 0.04, y + sh * h, z - 1.6, x + 0.12, y + sh * h + 0.1, z, B);
  }
  /** Werbetafel auf Stützen */
  bill(to: Batch, n: number, x: number, y: number, z: number, k: number) {
    const [sw, sh] = (this.h.boards[n].userData.size as number[]).map(s => s * k); to.box(x, y, z, x + sw, y + sh, z + 0.25, this.h.boards[n], undefined, true);
    for (const h of [0.15, 0.5, 0.85]) to.box(x + sw * h, y - 0.4, z - 2.4, x + sw * h + 0.14, y + sh, z, this.h.beam);
  }
  flush() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    this.b.add(g, this.h.win); this.pos = []; this.nor = []; this.uvs = [];
  }

  /** `base`: nur die Fassade ab dieser Höhe, ohne Läden und Dachaufbauten.
   *  `near`: niedrige Reihe unter dem Flugweg, Dach bleibt flach genug, Rückseite ist zu sehen */
  house(kind: HouseKind, x0: number, x1: number, top: number, z: number, seed: number, lit: number, near = false, base?: number) {
    const { b, m, h } = this, bare = base !== undefined, r = rng(seed * 131 + 7), w = x1 - x0, zb = z - DEEP, pick = <T>(a: readonly T[]) => a[r() * a.length | 0], Y0 = base ?? STREET - 0.5;
    const home = () => r() < lit ? [r() < 0.04 ? 5 : pick([0, 0, 1, 1, 2, 3, 3, 4, 6, 7, 7]), 0] : [r() * 8 | 0, 1];
    const sides = (near ? ['front', 'right', 'left', 'back'] : ['front', 'right', 'left']) as Face[];
    const rows = (gap: number, ww: number, wh: number, up: number, cell: () => number[], y1 = top, lo = bare ? Y0 - 0.1 : STREET + 4.4) => {
      for (const f of sides) {
        const side = f === 'left' || f === 'right', a0 = side ? zb : x0, a1 = side ? z : x1, n = Math.max(1, Math.floor((a1 - a0 - 0.5) / gap)), m0 = a0 + (a1 - a0 - n * gap) / 2 + (gap - ww) / 2, at = f === 'front' ? z : f === 'back' ? zb : f === 'left' ? x0 : x1;
        for (let y = y1 - FLOOR; y > lo; y -= FLOOR) for (let i = 0; i < n; i++) { const [c, q] = cell(); this.win(f, at, m0 + i * gap, y + up, ww, wh, c, q); }
      }
    };
    const body = (s: THREE.Material, y1 = top) => b.box(x0, Y0, zb, x1, y1, z, s);
    const ledge = (y: number, out: number, t: number, s: THREE.Material = h.beam) => b.box(x0 - out, y, zb - out, x1 + out, y + t, z + out, s);

    if (kind === 'mietshaus') {
      body(pick([h.brickRed, h.brickGrey, h.brickOld, h.plaster, h.plasterGreen])); rows(1.75, 1.05, 1.35, 0.7, home);
      for (let y = top - FLOOR * 3; y > Y0 + 5; y -= FLOOR * 3) ledge(y - 0.1, 0.08, 0.16, h.con);
      ledge(top - 0.35, 0.28, 0.5, h.con); ledge(top - 0.7, 0.12, 0.2, h.con);
      // Feuertreppe im Zickzack
      const fx = x0 + w * (0.2 + r() * 0.35), fw = 2.9;
      for (let y = top - FLOOR, i = 0; y > Y0 + 6; y -= FLOOR, i++) {
        b.box(fx, y + 0.45, z, fx + fw, y + 0.52, z + 0.95, m.dark); b.add(quad(fx, y + 0.52, fw, 0.85, z + 0.93), m.rail);
        b.tube([[fx + (i % 2 ? 0.3 : fw - 0.3), y + 0.5, z + 0.5], [fx + (i % 2 ? fw - 0.3 : 0.3), y + 0.5 - FLOOR, z + 0.5]], 0.05, m.pipe, 4);
      }
      // Regenrohr, Klimageräte
      b.tube([[x1 - 0.35, Y0, z + 0.12], [x1 - 0.35, top, z + 0.12]], 0.09, m.pipeRust, 5);
      for (let y = top - FLOOR; y > Y0 + 5; y -= FLOOR) if (r() < 0.35) { const a = x0 + 0.6 + r() * (w - 2); b.box(a, y + 0.05, z, a + 0.95, y + 0.68, z + 0.5, m.ac, undefined, true); }
    } else if (kind === 'platte') {
      const s = pick([h.con, h.conWarm, h.conDark]), par = pick([h.tile, h.tileBlue, h.corr, h.panelWarm]); body(s); rows(2, 1.3, 1.4, 0.7, home);
      // Loggien: je Stockwerk in denselben Achsen, mit Kram darauf
      const n = Math.floor((w - 0.5) / 2), m0 = x0 + (w - n * 2) / 2;
      for (let i = 0; i < n; i++) if ((i + seed) % 3 !== 2) for (let y = top - FLOOR; y > Y0 + 4.4; y -= FLOOR) {
        const a = m0 + i * 2 + 0.05; b.box(a, y + 0.1, z, a + 1.9, y + 0.2, z + 0.9, h.con); b.box(a, y + 0.2, z + 0.82, a + 1.9, y + 0.95, z + 0.9, r() < 0.14 ? h.cont : par);
        for (const q of [a, a + 1.83]) b.box(q, y + 0.2, z, q + 0.07, y + FLOOR, z + 0.82, h.con);
        if (r() < 0.25) { const g = new THREE.SphereGeometry(0.34, 8, 4, 0, 6.3, 0, 1.1); g.rotateX(1.1); g.translate(a + 0.5 + r(), y + 1.25, z + 0.95); b.add(g, m.ac); }
        else if (r() < 0.3) for (let q = 0; q < 4; q++) b.box(a + 0.25 + q * 0.38, y + 1.15 + r() * 0.3, z + 0.7, a + 0.52 + q * 0.38, y + 1.95, z + 0.73, pick([h.cont, h.tileBlue, h.plaster, h.con]));
      }
      ledge(top, 0.06, 0.45, h.conDark);
    } else if (kind === 'büro') {
      body(h.steel); const c = r() < 0.5, on = new Map<number, boolean>(); let k = 0;
      // Ganze Stockwerke brennen oder sind dunkel
      rows(1.26, 1.25, 2.3, 0.15, () => { const fl = k++ / Math.max(1, Math.floor((w - 0.5) / 1.26)) | 0; if (!on.has(fl)) on.set(fl, r() < lit); return on.get(fl) ? [r() < 0.12 ? 7 : pick(c ? [0, 1, 1, 6, 3] : [0, 2, 2, 6]), 2] : [r() < 0.06 ? 1 : pick([4, 5, 4, 5, 7]), 2]; });
      for (let x = x0; x <= x1 + 0.01; x += w / Math.round(w / 2.5)) b.box(x - 0.09, Y0, z, x + 0.09, top + 0.9, z + 0.38, h.beam);
      for (const q of [x0, x1]) for (const s of [zb + 0.1, z - 2.5]) b.box(q - 0.2, Y0, s, q + 0.2, top, s + 0.16, h.beam);
      ledge(top, 0.1, 0.9, h.steel); const st = c ? h.strip : h.stripWarm; b.box(x0 - 0.14, top + 0.42, z + 0.1, x1 + 0.14, top + 0.56, z + 0.16, st); b.box(x1 + 0.1, top + 0.42, zb, x1 + 0.16, top + 0.56, z, st); b.box(x0 - 0.16, top + 0.42, zb, x0 - 0.1, top + 0.56, z, st);
    } else if (kind === 'werk') {
      body(pick([h.corr, h.corrCold, h.panelWarm])); rows(2.6, 1.2, 1.25, 0.8, () => r() < 0.4 ? [pick([4, 4, 5]), 3] : home());
      for (let i = 0, a = x0 + 0.5 + r() * 2; i < 4; i++, a += 0.45) b.tube([[a, Y0, z + 0.25], [a, top - 1 - i * 0.7, z + 0.25], [a, top - 1 - i * 0.7, z - 0.4]], 0.11 + (i % 2) * 0.06, i % 2 ? m.pipe : m.pipeRust, 6);
      for (let y = top - 3.6; y > Y0 + 6; y -= 7.8) this.win('front', z + 0.06, x1 - 3.3, y, 2.5, 3, 6, 3);
      for (let y = top - 5.2; y > Y0 + 4; y -= 7.8) { b.box(x0 - 0.1, y, z, x1 + 0.1, y + 0.1, z + 0.9, m.dark); for (let x = x0; x + 2 <= x1 + 0.3; x += 2) b.add(quad(x, y + 0.1, 2, 1.1, z + 0.88), m.rail); }
      b.box(x0 - 0.05, top - 0.5, z, x1 + 0.05, top - 0.15, z + 0.06, m.hazard); ledge(top, 0.1, 0.25);
      if (!near) for (const q of [0.25, 0.45]) { const g = new THREE.CylinderGeometry(0.42, 0.55, 5, 10), a = x0 + w * q; g.translate(a, top + 2.5, zb + 2); b.add(g, m.pipeRust); b.box(a - 0.5, top + 4.4, zb + 1.5, a + 0.5, top + 4.6, zb + 2.5, m.lampR); }
    } else if (kind === 'stufen') {
      const s = pick([h.conDark, h.tileBlue, h.plasterGreen]), cut = near ? top : top - 5.2 - r() * 4, in_ = w * 0.16;
      body(s, cut); ledge(cut, 0.16, 0.35, h.con); rows(1.45, 0.8, 1.7, 0.45, () => r() < lit ? [pick([0, 1, 6, 7, 2]), 0] : [pick([0, 1, 4, 6]), 1], cut);
      for (let x = x0 + 0.3; x <= x1; x += (w - 0.6) / 3) b.box(x - 0.14, Y0, z, x + 0.14, cut + 0.8, z + 0.3, h.con);
      if (!near) {
        b.box(x0 + in_, cut, zb + 0.5, x1 - in_, top, z - 1, s); b.box(x0 + in_ - 0.12, top, zb + 0.4, x1 - in_ + 0.12, top + 0.4, z - 0.88, h.con);
        for (let y = top - FLOOR; y > cut; y -= FLOOR) for (let x = x0 + in_ + 0.35; x + 1 < x1 - in_; x += 1.45) { const [c, q] = home(); this.win('front', z - 1, x, y + 0.45, 0.8, 1.7, c, q); }
        for (const x of [x0 + in_ + 0.05, x1 - in_ - 0.13]) b.box(x, cut + 0.4, z - 1, x + 0.08, top, z - 0.94, r() < 0.5 ? h.strip : h.stripWarm);
        this.snow(b, x0, x1, cut + 0.35, z - 1, z + 0.1);
      }
    } else {
      // Kapselhaus: dunkler Kern, davor versetzt eingehängte Zellen
      body(h.panel); const n = Math.floor(w / 2.5), g = (w - n * 2.5) / 2, sk = pick([h.con, h.conWarm, h.plaster]);
      for (let y = top - FLOOR, k = 0; y > Y0 + 4; y -= FLOOR, k++) {
        for (let i = 0; i < n; i++) { if (r() < 0.1) continue; const a = x0 + g + i * 2.5 + 0.12, o = z + [0.95, 0.35, 0.65][(i + k * 2) % 3]; b.box(a, y + 0.15, z, a + 2.26, y + 2.35, o, r() < 0.08 ? h.cont : sk); this.win('front', o, a + 0.38, y + 0.35, 1.5, 1.8, r() < lit ? pick([0, 0, 0, 1, 1, 0, 3]) : 2, 3); }
        for (const f of near ? ['right', 'left', 'back'] as Face[] : ['right', 'left'] as Face[]) for (let u = f === 'back' ? x0 + g + 0.5 : zb + 0.4; u + 1.5 < (f === 'back' ? x1 : z); u += 2.3) this.win(f, f === 'right' ? x1 : f === 'left' ? x0 : zb, u, y + 0.35, 1.5, 1.8, r() < lit ? pick([0, 1, 3]) : 2, 3);
      }
      b.tube([[x0 + 0.1, Y0, z + 0.3], [x0 + 0.1, top + 0.6, z + 0.3]], 0.16, m.pipe, 6); ledge(top, 0.08, 0.3);
    }
    if (bare) return;
    // Läden im Erdgeschoss
    for (const f of sides) { const side = f === 'left' || f === 'right', a0 = side ? zb : x0, a1 = side ? z : x1; for (let u = a0 + 0.2; u + 2.6 < a1; u += 2.8) this.win(f, f === 'front' ? z : f === 'back' ? zb : f === 'left' ? x0 : x1, u, STREET + 0.1, 2.6, 3.4, r() * 8 | 0, 4); }
    this.roof(x0, x1, kind === 'stufen' && !near ? top + 0.4 : top + (kind === 'büro' ? 0.9 : 0.3), kind === 'stufen' && !near ? z - 1.2 : z, r, near);
  }

  private roof(x0: number, x1: number, y: number, z: number, r: () => number, near: boolean) {
    const { b, m, h } = this, w = x1 - x0, zb = z - (DEEP - 0.3);
    this.snow(b, x0, x1, y, z - 1.5, z + 0.1); if (near) this.snow(b, x0, x1, y, zb, z - 1.5, 0.5);
    // Brüstung
    for (const q of [zb, z - 0.12]) b.box(x0, y, q, x1, y + 0.35, q + 0.14, h.con);
    const slots = [0, 1, 2, 3].map(i => x0 + 0.5 + i * (w - 1) / 4), wide = (w - 1) / 4;
    for (const a of slots) {
      const k = r(), zz = zb + 0.5 + r() * 1.6;
      if (k < 0.2) b.box(a, y, zz, a + 1.3, y + 1, zz + 1, m.ac, m.dark, true);
      else if (k < 0.4) { // Oberlicht, von innen hell
        b.box(a, y, zz, a + wide * 0.8, y + 0.45, zz + 1.7, h.beam); const g = quad(a + 0.1, 0, wide * 0.8 - 0.2, 1.5, 0), u = g.attributes.uv; g.rotateX(-Math.PI / 2); g.translate(0, y + 0.47, zz + 1.6);
        for (let i = 0; i < u.count; i++) u.setXY(i, 0.01 + u.getX(i) % 1 * 0.11, 0.42 + u.getY(i) % 1 * 0.15); b.add(g, h.win);
      } else if (k < 0.58) { b.box(a, y, zz, a + wide * 0.75, y + 1.5, zz + 1.7, h.con); b.box(a + 0.15, y, zz + 1.7, a + 0.95, y + 1.25, zz + 1.74, m.door, undefined, true); b.box(a + 0.3, y + 1.32, zz + 1.7, a + 0.8, y + 1.4, zz + 1.85, m.lampO); }
      else if (k < 0.75 && !near) { // Wassertank auf Stelzen
        const g = new THREE.CylinderGeometry(0.95, 0.95, 1.9, 12), c = new THREE.ConeGeometry(1.1, 0.7, 12); g.translate(a + 1, y + 2.5, zz + 1); c.translate(a + 1, y + 3.8, zz + 1); b.add(g, m.pipeRust); b.add(c, m.dark);
        for (const [p, q] of [[0.4, 0.4], [1.6, 0.4], [0.4, 1.6], [1.6, 1.6]]) b.tube([[a + p, y, zz + q], [a + p, y + 1.6, zz + q]], 0.06, m.pipe, 4);
      } else if (k < 0.88) { b.tube([[a, y + 0.3, zz], [a + wide * 0.9, y + 0.3, zz], [a + wide * 0.9, y + 0.3, zz + 1.4]], 0.24, m.pipe, 7); b.box(a + wide * 0.3, y, zz + 0.5, a + wide * 0.3 + 0.5, y + 0.9, zz + 1, h.brickRed); }
      else if (!near) { const t = 2.5 + r() * 4; b.tube([[a, y, zz], [a, y + t, zz]], 0.05, m.pipe, 4); for (const q of [0.55, 0.75, 0.92]) b.tube([[a - 0.9 * (1.2 - q), y + t * q, zz], [a + 0.9 * (1.2 - q), y + t * q, zz]], 0.03, m.pipe, 4); b.box(a - 0.08, y + t, zz - 0.08, a + 0.08, y + t + 0.16, zz + 0.08, m.lampR); }
    }
  }
}

/** Straße tief unten: Fahrbahn mit Gehwegen, Laternen und ihren Lichtkreisen auf nassem Asphalt */
export function makeStreet(b: Batch, P: number, m: Mats, lanes: readonly { z0: number; z1: number }[]) {
  const W = 256, H = 176, p = new Pix(W, H, 0x191c1f, 61), r = p.r;
  p.noise(0.3).noise(0.25, 5);
  for (let n = 0; n < 26; n++) p.mul(r() * W | 0, 26 + r() * 124 | 0, 10 + r() * 30 | 0, 4 + r() * 10 | 0, 0.7);
  for (const y of [0, H - 24]) { for (let x = 0; x < W; x += 12) p.plate(x, y, 12, 24, 0x3c4040, 2, false); } p.rect(0, 24, W, 2, 0x6a6c66, 2).rect(0, H - 26, W, 2, 0x6a6c66, 2);
  for (const y of [56, 118]) for (let x = 0; x < W; x += 32) p.rect(x, y, 18, 2, 0x9a9c94, 1); p.rect(0, 86, W, 2, 0xa88430, 1).rect(0, 90, W, 2, 0xa88430, 1);
  for (let y = 30; y < H - 30; y += 9) p.rect(206, y, 26, 5, 0x9a9c94, 1);
  // Licht: Laternenkreise, Schein der Läden, Spiegelungen der Reklamen
  const add = (x: number, y: number, c: number[], k: number) => { const i = ((y + H) % H * W + (x + W) % W) * 3; for (let q = 0; q < 3; q++) p.emi[i + q] = Math.min(255, p.emi[i + q] + c[q] * k * (0.75 + r() * 0.5)); };
  for (const [cx, cy] of [[32, 20], [160, 20], [96, H - 20], [224, H - 20]]) for (let y = -46; y <= 46; y++) for (let x = -58; x <= 58; x++) { const d = Math.hypot(x / 58, y / 46); if (d < 1) add(cx + x, Math.max(0, Math.min(H - 1, cy + y)), [255, 132, 52], (1 - d) ** 2 * 0.95); }
  for (const [cx, w, c] of [[10, 16, [255, 70, 130]], [70, 22, [60, 190, 230]], [118, 14, [255, 170, 60]], [190, 20, [70, 255, 170]], [236, 14, [255, 60, 40]]] as [number, number, number[]][]) for (const top of [1, 0]) for (let y = 0; y < 62; y++) for (let x = 0; x < w; x++) if (r() < 0.75 - y / 110) add(cx + x + (top ? 0 : 40), top ? 24 + y : H - 25 - y, c, 0.5 * (1 - y / 62));
  const road = p.mat({ glow: 3.2, rough: 0.4 }), lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.4, 1.4), fog: false }), flat = (x0: number, x1: number, z0: number, z1: number, y: number, mt: THREE.Material, rep: number) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * rep); b.add(g, mt);
  };
  flat(0, P, -60, 60, STREET - 0.05, m.dark, 1);
  for (const { z0, z1 } of lanes) {
    flat(0, P, z0, z1, STREET, road, P / 16);
    for (let x = 2; x < P; x += 16) for (const [o, z, d] of [[0, z0 + 0.9, 1], [8, z0 + 0.9, 1], [4, z1 - 0.9, -1], [12, z1 - 0.9, -1]]) { b.tube([[x + o, STREET, z], [x + o, STREET + 4.6, z], [x + o, STREET + 4.8, z + d * 1.1]], 0.07, m.pipe, 5); b.box(x + o - 0.24, STREET + 4.66, z + d * 0.8, x + o + 0.24, STREET + 4.8, z + d * 1.5, lamp); }
    // Parkende Wagen
    for (let x = 1; x < P - 4; x += 4.5 + r() * 6) for (const z of [z0 + 1.9, z1 - 2.9]) if (r() < 0.6) { const q = [m.cont, m.pipe, m.dark, m.corrCold][r() * 4 | 0]; b.box(x, STREET + 0.25, z, x + 3.6, STREET + 0.95, z + 1.3, q); b.box(x + 0.8, STREET + 0.95, z + 0.1, x + 2.7, STREET + 1.45, z + 1.2, m.dark); }
  }
}

/** Fahrende Wagen einer Richtung, fest in einer Gruppe, die als Ganzes rollt */
export function makeTraffic(P: number, m: Mats, z: number, dir: 1 | -1, seed: number, glowMap: THREE.Texture) {
  const b = new Batch(), r = rng(seed), g = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7, 5), fog: false }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.6, 0.25), fog: false });
  const pool = new THREE.MeshBasicMaterial({ map: glowMap, color: new THREE.Color(3.4, 2.8, 1.9), transparent: true, fog: false, blending: THREE.AdditiveBlending, depthWrite: false }), tail = pool.clone(); tail.color.setRGB(3, 0.3, 0.14);
  for (let x = 2; x < P - 6; x += 6 + r() * 9) {
    const L = r() < 0.18 ? 7 : 3.7, H = L > 5 ? 2.4 : 0.75, nose = dir > 0 ? x + L : x, back = dir > 0 ? x : x + L, y = STREET + 0.25;
    b.box(x, y, z, x + L, y + H, z + 1.4, L > 5 ? m.contCold : m.dark); if (L < 5) b.box(x + 0.9, y + 0.75, z + 0.1, x + 2.8, y + 1.25, z + 1.3, m.dark);
    for (const q of [z + 0.08, z + 1.02]) { b.box(nose - 0.06, y + 0.3, q, nose + 0.06, y + 0.58, q + 0.3, white); b.box(back - 0.06, y + 0.35, q, back + 0.06, y + 0.58, q + 0.3, red); }
    for (const [c, w, mt] of [[nose + dir * 3.2, 7, pool], [back - dir * 1.2, 3.4, tail]] as const) { const q = new THREE.PlaneGeometry(w, 3.4); q.rotateX(-Math.PI / 2); q.translate(c, STREET + 0.04, z + 0.7); b.add(q, mt); }
  }
  b.build(g); g.traverse(o => { o.castShadow = o.receiveShadow = false; }); return g;
}
