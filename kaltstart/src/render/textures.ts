import * as THREE from 'three';
import { Pix, rng } from './pix';

const RUST = 0x5a2c16, DIRT = 0x14130f;

export function makeMaterials() {
  const panel = (c: number, seed: number) => {
    const p = new Pix(128, 128, 0x15191b, seed);
    for (const [x, y, w, h] of [[1, 1, 62, 46], [65, 1, 62, 30], [65, 33, 30, 30], [97, 33, 30, 30], [1, 49, 40, 78], [43, 65, 84, 62], [43, 49, 20, 14]]) p.plate(x, y, w, h, c);
    for (let y = 72; y < 90; y += 3) { p.rect(52, y, 30, 1, 0x0b0d0e, 0); p.mul(52, y + 1, 30, 1, 1.3); }
    p.rect(70, 38, 20, 2, 0x0d0f10, 0); p.rect(102, 38, 20, 20, 0x1c2224, 0.3); p.frame(102, 38, 20, 20, 0x0d0f10, 0);
    return p.noise(0.16).noise(0.12, 4).streaks(34, DIRT, 26, 0.5).streaks(12, RUST, 16, 0.55).scratches(26);
  };
  const corr = (c: number, seed: number) => {
    const p = new Pix(128, 96, c, seed);
    for (let x = 0; x < 128; x += 8) for (let a = 0; a < 8; a++) {
      const k = [0.55, 0.85, 1.2, 1.3, 1.2, 1, 0.8, 0.5][a];
      p.mul(x + a, 0, 1, 96, k);
      for (let y = 0; y < 96; y++) p.hgt[y * 128 + x + a] = [0, 0.8, 1.6, 2, 2, 1.6, 0.8, 0][a];
    }
    p.mul(0, 0, 128, 1, 0.4); p.mul(0, 1, 128, 1, 1.4);
    return p.noise(0.14).streaks(40, RUST, 40, 0.5).streaks(20, DIRT, 40, 0.5);
  };
  const brick = new Pix(96, 96, 0x1d1513, 3);
  for (let y = 0, row = 0; y < 96; y += 6, row++) for (let x = 0; x < 96; x += 12) {
    const k = brick.r();
    brick.rect(x + (row % 2 ? 6 : 0), y, 11, 5, [0x4f3a33, 0x5b4038, 0x473530, 0x53413c][k * 4 | 0], 1 + k * 0.5);
    brick.mul(x + (row % 2 ? 6 : 0), y, 11, 1, 1.25);
  }
  brick.noise(0.18).streaks(24, DIRT, 30, 0.5);

  const beam = new Pix(64, 32, 0x2f3a3c, 4);
  beam.rect(0, 0, 64, 5, 0x3d4a4c, 2).mul(0, 0, 64, 1, 1.5).mul(0, 5, 64, 1, 0.4);
  beam.rect(0, 27, 64, 5, 0x36423f, 2).mul(0, 27, 64, 1, 1.4).mul(0, 31, 64, 1, 0.5);
  for (let x = 6; x < 64; x += 16) { beam.rect(x, 2, 2, 2, 0x5a6a6a, 3); beam.rect(x, 29, 2, 2, 0x546363, 3); }
  beam.rect(0, 6, 1, 21, 0x171d1e, 0); beam.noise(0.18).streaks(16, RUST, 14, 0.6).scratches(8);

  const post = new Pix(32, 64, 0x2f3a3c, 5);
  post.rect(0, 0, 5, 64, 0x3d4a4c, 2).mul(5, 0, 1, 64, 0.4).rect(27, 0, 5, 64, 0x354143, 2).mul(26, 0, 1, 64, 0.5).mul(0, 0, 1, 64, 1.4);
  for (let y = 5; y < 64; y += 16) { post.rect(1, y, 2, 2, 0x5a6a6a, 3); post.rect(29, y, 2, 2, 0x5a6a6a, 3); }
  post.noise(0.18).streaks(18, RUST, 24, 0.55);

  const floorTop = new Pix(64, 64, 0x1a1f21, 6);
  for (let x = 0; x < 64; x += 32) for (let y = 0; y < 64; y += 32) {
    floorTop.plate(x, y, 32, 32, 0x394345, 1.5, false);
    for (let a = 4; a < 28; a += 4) { floorTop.rect(x + a, y + 4, 2, 24, 0x06080a, 0); floorTop.mul(x + a + 2, y + 4, 1, 24, 1.4); }
  }
  floorTop.noise(0.2).streaks(14, RUST, 14, 0.5);

  const floorSide = new Pix(128, 64, 0x1a1e20, 7);
  floorSide.rect(0, 0, 128, 6, 0x465154, 2).mul(0, 0, 128, 1, 1.6).mul(0, 6, 128, 2, 0.4);
  for (let x = 0; x < 128; x += 32) { floorSide.plate(x + 1, 9, 30, 52, 0x20282a, 1); floorSide.hazard(x + 6, 1, 8, 4); }
  for (let x = 2; x < 128; x += 64) floorSide.rect(x, 24, 60, 4, 0x2e3a3c, 3).mul(x, 24, 60, 1, 1.5);
  floorSide.noise(0.18).streaks(30, RUST, 24, 0.5);

  const cont = new Pix(154, 84, 0x7a3a22, 8);
  for (let x = 0; x < 154; x += 7) { cont.rect(x, 0, 3, 84, 0x8a4428, 2); cont.mul(x + 3, 0, 1, 84, 0.55); cont.mul(x, 0, 1, 84, 1.25); }
  for (const [x, y, w, h] of [[0, 0, 154, 6], [0, 78, 154, 6], [0, 0, 6, 84], [148, 0, 6, 84]]) cont.plate(x, y, w, h, 0x6b3320, 3, false);
  cont.text('NORDFRACHT', 20, 18, 0xc9b79a, 2).text('KX-4471', 104, 64, 0xb5a488).rect(14, 60, 20, 12, 0xb98a1d).text('GAS', 18, 63, 0x1b1a18);
  cont.noise(0.16).streaks(50, 0x2b140c, 40, 0.6).scratches(40, 1.6);

  const crate = new Pix(42, 34, 0x3c4a44, 9);
  crate.plate(0, 0, 42, 34, 0x46564d, 2, true).rect(4, 5, 34, 24, 0x33403a, 0.5).rect(4, 15, 34, 4, 0x46564d, 2).hazard(6, 24, 30, 3).text('M7', 8, 7, 0xa9b39c);
  crate.noise(0.18).streaks(8, RUST, 12).scratches(10);

  const duct = new Pix(110, 40, 0x59615f, 10);
  for (let x = 0; x < 110; x += 22) duct.plate(x, 0, 22, 40, 0x59635f, 1.5).rect(x + 20, 0, 3, 40, 0x717c76, 3);
  duct.noise(0.14).streaks(26, RUST, 22, 0.6).hazard(0, 36, 110, 3);

  const shutter = new Pix(48, 90, 0x6b6250, 11);
  for (let y = 0; y < 90; y += 8) shutter.rect(0, y, 48, 6, 0x6b6552, 2).mul(0, y, 48, 1, 1.4).rect(0, y + 6, 48, 2, 0x1b1a16, 0);
  shutter.hazard(0, 78, 48, 10).noise(0.16).streaks(24, RUST, 30, 0.6);

  const snow = new Pix(64, 64, 0xb9c6cf, 12);
  snow.noise(0.16).noise(0.14, 3);

  const ac = new Pix(40, 32, 0x8b9088, 13);
  ac.plate(0, 0, 40, 32, 0x8b9088, 1);
  for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) {
    const d = Math.hypot(x - 12.5, y - 12.5);
    if (d < 12.5) ac.px(x + 3, y + 3, d > 11 ? 0x3a3f3e : (Math.atan2(y - 12.5, x - 12.5) * 5 + d * 0.35 | 0) % 2 ? 0x22282a : 0x0f1315, d > 11 ? 2 : 0);
  }
  for (let y = 5; y < 27; y += 3) ac.rect(32, y, 5, 1, 0x40463f, 0);
  ac.noise(0.12).streaks(10, RUST, 12);

  const machine = new Pix(96, 88, 0x1d2629, 14);
  machine.plate(1, 1, 94, 86, 0x27363a, 1).rect(6, 6, 50, 34, 0x0a1012, 0).rect(62, 6, 28, 50, 0x1a2528, 0.5);
  for (let y = 9; y < 36; y += 3) machine.glow(9, y, 6 + (machine.r() * 36 | 0), 1, 0x2fd6c0, 0.9);
  for (let y = 10; y < 54; y += 5) for (let x = 65; x < 88; x += 4) if (machine.r() < 0.55) machine.glow(x, y, 2, 1, [0x36e0c8, 0xff6a2a, 0xffc04a][machine.r() * 3 | 0], 1);
  for (let y = 60; y < 82; y += 4) machine.rect(8, y, 80, 2, 0x0c1214, 0);
  machine.noise(0.14).streaks(12, RUST, 20);

  const locker = new Pix(40, 64, 0x3b4b52, 15);
  locker.plate(0, 0, 40, 64, 0x43555c, 1.5).frame(4, 4, 32, 56, 0x18201f, 0);
  for (let y = 9; y < 18; y += 3) locker.rect(10, y, 20, 1, 0x12181a, 0);
  locker.rect(29, 32, 3, 9, 0x9aa39c, 3).hazard(6, 50, 28, 6).glow(8, 32, 3, 3, 0xff3020, 2).text('07', 10, 22, 0xa9b39c).noise(0.15).streaks(14, RUST, 24);

  const sign = (t: string, c: number, bg: number) => {
    const p = new Pix(t.length * 8 + 10, 20, bg, 16);
    p.frame(0, 0, p.w, 20, 0x0c0d0d, 2); return p.text(t, 6, 5, c, 2).noise(0.1).streaks(8, DIRT, 10);
  };
  const neon = (t: string, c: number, s = 2) => {
    const p = new Pix(t.length * 4 * s + 8, 5 * s + 8, 0x0b0e10, 17);
    p.frame(0, 0, p.w, p.h, 0x1c2225, 2); return p.text(t, 4 + (s >> 1), 4, c, s, 1);
  };
  const lift = new Pix(80, 92, 0x222b2e, 18);
  lift.plate(0, 0, 80, 92, 0x33454a, 2).rect(6, 10, 68, 82, 0x0c1012, 0).plate(8, 12, 31, 80, 0x46555a, 1).plate(41, 12, 31, 80, 0x46555a, 1);
  for (const x of [13, 46]) lift.rect(x, 20, 21, 26, 0x10181a, 0).glow(x + 1, 21, 19, 24, 0x5a3c18, 0.5);
  lift.hazard(8, 84, 64, 5).glow(36, 3, 8, 4, 0x40ffb0, 2).noise(0.14).streaks(16, RUST, 24);

  const contCold = new Pix(208, 48, 0x2c4248, 22);
  for (let x = 0; x < 208; x += 26) contCold.plate(x, 0, 26, 48, 0x324a50, 1.5);
  contCold.hazard(0, 42, 208, 4).text('LADERAMPE 3', 62, 16, 0x9db0ae, 2).noise(0.16).streaks(40, RUST, 24, 0.55).scratches(24);
  const windowP = new Pix(54, 42, 0x1a2326, 23);
  windowP.frame(0, 0, 54, 42, 0x4a5b5e, 2);
  for (const x of [3, 28]) { windowP.glow(x, 3, 23, 36, 0xd98a3a, 0.55); for (let y = 5; y < 20; y += 3) windowP.rect(x, y, 23, 1, 0x2a1a10); }
  const door = new Pix(36, 74, 0x2a3336, 24);
  door.plate(1, 1, 34, 72, 0x3a4447, 1.5).rect(7, 10, 22, 14, 0x0c1214, 0).frame(7, 10, 22, 14, 0x556366, 2).rect(28, 38, 3, 8, 0x8a9698, 3).rect(6, 52, 24, 2, 0x1a2022, 0).text('7B', 14, 30, 0x8fa09c).noise(0.16).streaks(14, RUST, 22);
  const rail = new Pix(64, 36, null, 19);
  rail.rect(0, 0, 64, 3, 0x59666a, 2).rect(0, 14, 64, 2, 0x414c4f, 2).rect(0, 25, 64, 2, 0x414c4f, 2).rect(2, 0, 4, 36, 0x4b585c, 2).mul(0, 0, 64, 1, 1.5);
  rail.noise(0.2);
  const mesh = new Pix(32, 32, null, 20);
  for (let a = 0; a < 32; a++) { mesh.px(a, a % 8, 0x59625f); for (let b = 0; b < 4; b++) { mesh.px(a, a + b * 8, 0x59625f); mesh.px(a, 32 - a + b * 8, 0x4b5350); } }

  return {
    panel: panel(0x35474b, 1).mat(), panelWarm: panel(0x4a443a, 2).mat(), corr: corr(0x5d5344, 1).mat(), corrCold: corr(0x34484b, 2).mat(),
    brick: brick.mat({ rough: 0.9, metal: 0 }), beam: beam.mat({ rough: 0.5, metal: 0.4 }), post: post.mat({ rough: 0.5, metal: 0.4 }),
    floorTop: floorTop.mat({ rough: 0.42, metal: 0.45 }), floorSide: floorSide.mat(), cont: cont.mat({ rough: 0.7 }), crate: crate.mat(), duct: duct.mat({ rough: 0.45, metal: 0.45 }),
    shutter: shutter.mat(), snow: snow.mat({ rough: 0.95, metal: 0, bump: 0 }), ac: ac.mat(), machine: machine.mat({ glow: 2.2 }), locker: locker.mat({ glow: 3 }),
    lift: lift.mat({ glow: 3 }), rail: rail.mat({ cut: true, side: THREE.DoubleSide }), mesh: mesh.mat({ cut: true, side: THREE.DoubleSide }),
    hazard: new Pix(30, 30, 0, 21).hazard(0, 0, 30, 30).noise(0.2).mat(),
    warn: sign('HOCHSPANNUNG', 0x1b1a18, 0xb98a1d).mat(), sector: sign('SEKTOR 7', 0xd8d2c0, 0x6d2a1e).mat(),
    neonA: neon('ERSATZTEILE', 0xff4a22).mat({ glow: 3.2 }), neonB: neon('KALIBRIERUNG', 0x2fe6d0, 1).mat({ glow: 3 }), neonC: neon('AUFZUG', 0x49ffb4, 1).mat({ glow: 3 }),
    neonHotel: neon('HOTEL', 0xff5a9a, 1).mat({ glow: 3 }), neonFood: neon('NUDELN 24H', 0xffa040).mat({ glow: 3 }), neonCorp: neon('NORDSTERN', 0x49c8ff, 1).mat({ glow: 3 }), neonAd: neon('NEUE HAUT', 0xff4a7a).mat({ glow: 3 }),
    neonD: neon('WACHZONE', 0xff3a20).mat({ glow: 3 }), contCold: contCold.mat({ rough: 0.55 }), window: windowP.mat({ glow: 1.6 }), door: door.mat(),
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0f11, roughness: 0.8 }),
    pipe: new THREE.MeshStandardMaterial({ color: 0x4c5654, roughness: 0.45, metalness: 0.5, flatShading: true }),
    pipeRust: new THREE.MeshStandardMaterial({ color: 0x6a4028, roughness: 0.6, metalness: 0.3, flatShading: true }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xa87a1c, roughness: 0.6, metalness: 0.2, flatShading: true }),
    lampW: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 3.1, 3.3) }),
    lampR: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 0.8, 0.5) }),
    lampO: new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.6, 0.9) }),
  };
}
export type Mats = ReturnType<typeof makeMaterials>;

/** Häuserzeile als Silhouette mit Fenstern. Gibt eine unbeleuchtete Textur zurück. */
export function cityTexture(w: number, h: number, seed: number, wall: number, haze: number, warm: number, density: number) {
  const p = new Pix(w, h, null, seed), r = rng(seed * 97);
  for (let x = 0; x < w - 30;) {
    const bw = 18 + r() * 44 | 0, bh = h * (0.3 + r() * 0.66) | 0, top = h - bh, style = r() * 3 | 0, lit = r() < density;
    for (let a = 0; a < bw; a++) {
      const X = x + a;
      const step = style === 0 && (a < 5 || a > bw - 6) ? 10 : style === 2 ? Math.abs(a - bw / 2) * 0.5 | 0 : 0;
      for (let y = top + step; y < h; y++) {
        p.px(X, y, wall);
        p.tint(X, y, haze, Math.min(0.92, ((y - top) / h) * 1.1));
        if (a < 2) p.tint(X, y, 0xffb070, 0.12);
      }
    }
    if (lit) {
      const gx = 3 + (r() * 2 | 0), gy = 4 + (r() * 2 | 0), cold = r() < 0.5, on = 0.25 + r() * 0.5;
      for (let y = top + 12; y < h - 4; y += gy) for (let a = 6; a < bw - 6; a += gx) {
        const X = x + a; if (r() > on) continue;
        const k = Math.max(0.1, 1 - (y - top) / h * 1.15);
        p.glow(X, y, gx - 1, gy - 2, cold ? 0xa9d8e4 : warm, k * (0.5 + r() * 0.6));
      }
    }
    if (r() < 0.5) { const m = x + bw / 2 | 0; for (let y = top - 14; y < top; y++) if (y > 0) p.px(m, y, wall); if (top > 16) p.glow(m, top - 15, 2, 2, 0xff3a20, 1.5); }
    x += bw + (r() * 14 | 0) - 4;
  }
  return p;
}

/** Seitenansicht des eigenen Lastengleiters */
export function gliderTexture() {
  const p = new Pix(192, 80, 0x8f9488, 31);
  p.noise(0.1, 2);
  p.rect(0, 50, 192, 30, 0x2c3638, 0).rect(0, 49, 192, 1, 0xc9ccbc, 2);
  p.rect(74, 12, 74, 36, 0x9da292, 1).frame(74, 12, 74, 36, 0x3a4244, 0).rect(110, 12, 1, 36, 0x3a4244, 0);
  p.rect(0, 30, 192, 5, 0xb0481f, 1).text('BERGUNG', 80, 17, 0x23292a, 2).text('0417', 156, 20, 0x23292a, 2);
  p.rect(18, 10, 50, 26, 0x131b1e, 0).frame(18, 10, 50, 26, 0x23292a, 2).rect(42, 10, 3, 26, 0x23292a, 2);
  for (let a = 0; a < 16; a++) p.rect(22 + a, 30 - a, 3, 1, 0x3d5a60);
  p.glow(50, 26, 9, 6, 0xff8a30, 0.5).glow(52, 20, 5, 3, 0x40d8c8, 0.6);
  for (let x = 60; x < 190; x += 24) p.plate(x, 54, 22, 16, 0x364346, 1);
  p.hazard(4, 54, 50, 4);
  return p.noise(0.1).streaks(40, 0x2a2118, 24, 0.5).scratches(40);
}
