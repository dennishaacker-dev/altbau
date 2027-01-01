import * as THREE from 'three';

/** Pixel pro Meter. Gilt für alle Texturen in der Spielebene, damit das Raster einheitlich wirkt. */
export const PPM = 32;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 3x5-Pixelschrift, je Zeichen fünf Zeilen mit drei Bits
const FONT: Record<string, number[]> = {
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4],
  G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5],
  S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7], '0': [7, 5, 5, 5, 7], '1': [2, 6, 2, 2, 7], '2': [6, 1, 2, 4, 7], '3': [6, 1, 2, 1, 6],
  '4': [5, 5, 7, 1, 1], '5': [7, 4, 6, 1, 6], '6': [3, 4, 7, 5, 7], '7': [7, 1, 2, 2, 2], '8': [7, 5, 7, 5, 7], '9': [7, 5, 7, 1, 6],
  '-': [0, 0, 7, 0, 0], '!': [2, 2, 2, 0, 2], '.': [0, 0, 0, 0, 2], '/': [1, 1, 2, 4, 4], ':': [0, 2, 0, 2, 0],
};

type RGB = [number, number, number];
export const hex = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** Kleine Leinwand mit Farbe, Höhe (wird zur Normal-Map) und Leuchten. y = 0 ist oben. */
export class Pix {
  col: Float32Array; hgt: Float32Array; emi: Float32Array; alp: Uint8Array;
  r: () => number;
  constructor(public w: number, public h: number, base: number | null, seed = 1) {
    this.col = new Float32Array(w * h * 3); this.hgt = new Float32Array(w * h);
    this.emi = new Float32Array(w * h * 3); this.alp = new Uint8Array(w * h);
    this.r = rng(seed * 7919 + w * 31 + h);
    if (base !== null) this.rect(0, 0, w, h, base);
  }
  private i(x: number, y: number) {
    x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h;
    return y * this.w + x;
  }
  px(x: number, y: number, c: number, height?: number) {
    const k = this.i(x | 0, y | 0), v = hex(c);
    this.col.set(v, k * 3); this.alp[k] = 255;
    if (height !== undefined) this.hgt[k] = height;
  }
  rect(x: number, y: number, w: number, h: number, c: number, height?: number) {
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) this.px(x + a, y + b, c, height);
    return this;
  }
  frame(x: number, y: number, w: number, h: number, c: number, height?: number) {
    this.rect(x, y, w, 1, c, height); this.rect(x, y + h - 1, w, 1, c, height);
    this.rect(x, y, 1, h, c, height); this.rect(x + w - 1, y, 1, h, c, height);
    return this;
  }
  glow(x: number, y: number, w: number, h: number, c: number, k = 1) {
    const v = hex(c);
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const n = this.i(x + a, y + b);
      this.alp[n] = 255;
      for (let q = 0; q < 3; q++) { this.emi[n * 3 + q] = v[q] * k; this.col[n * 3 + q] = v[q] * 0.5; }
    }
    return this;
  }
  /** Helligkeit multiplizieren */
  mul(x: number, y: number, w: number, h: number, f: number) {
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const n = this.i(x + a, y + b) * 3;
      for (let q = 0; q < 3; q++) this.col[n + q] *= f;
    }
    return this;
  }
  tint(x: number, y: number, c: number, k: number) {
    const n = this.i(x | 0, y | 0) * 3, v = hex(c);
    for (let q = 0; q < 3; q++) this.col[n + q] += (v[q] - this.col[n + q]) * k;
  }
  /** Platte mit heller Ober- und dunkler Unterkante plus Nieten */
  plate(x: number, y: number, w: number, h: number, c: number, lift = 1, rivets = true) {
    this.rect(x, y, w, h, c, lift);
    this.mul(x, y, w, 1, 1.45); this.mul(x, y, 1, h, 1.18);
    this.mul(x, y + h - 1, w, 1, 0.5); this.mul(x + w - 1, y, 1, h, 0.62);
    if (rivets && w > 8 && h > 8) for (const [a, b] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) {
      this.hgt[this.i(x + a, y + b)] = lift + 0.7; this.mul(x + a, y + b, 1, 1, 1.5); this.mul(x + a, y + b + 1, 1, 1, 0.6);
    }
    return this;
  }
  noise(k: number, block = 1) {
    for (let y = 0; y < this.h; y += block) for (let x = 0; x < this.w; x += block) this.mul(x, y, block, block, 1 + (this.r() - 0.5) * k);
    return this;
  }
  /** Schmutz- und Rostläufer nach unten */
  streaks(n: number, c: number, len: number, k = 0.5) {
    for (let a = 0; a < n; a++) {
      const x = this.r() * this.w, y = this.r() * this.h, l = 3 + this.r() * len, ww = this.r() < 0.3 ? 2 : 1;
      for (let b = 0; b < l; b++) for (let q = 0; q < ww; q++) if (this.r() < 0.86) this.tint(x + q, y + b, c, k * (1 - b / l));
    }
    return this;
  }
  scratches(n: number, f = 1.5) {
    for (let a = 0; a < n; a++) {
      let x = this.r() * this.w, y = this.r() * this.h;
      const dx = this.r() < 0.5 ? 1 : -1;
      for (let b = 0; b < 2 + this.r() * 5; b++) { this.mul(x | 0, y | 0, 1, 1, f); x += dx; if (this.r() < 0.4) y++; }
    }
    return this;
  }
  text(s: string, x: number, y: number, c: number, scale = 1, glow = 0) {
    for (const ch of s) {
      const g = FONT[ch];
      if (g) for (let b = 0; b < 5; b++) for (let a = 0; a < 3; a++) if (g[b] & (4 >> a)) {
        if (glow) this.glow(x + a * scale, y + b * scale, scale, scale, c, glow);
        else this.rect(x + a * scale, y + b * scale, scale, scale, c);
      }
      x += 4 * scale;
    }
    return this;
  }
  hazard(x: number, y: number, w: number, h: number, a = 0xc27c1a, b = 0x1b1a18, step = 5) {
    for (let q = 0; q < h; q++) for (let p = 0; p < w; p++) this.px(x + p, y + q, ((p + q) / step | 0) % 2 ? a : b);
    return this;
  }

  private tex(fill: (d: Uint8ClampedArray<ArrayBuffer>) => void, srgb: boolean) {
    const d = new Uint8ClampedArray(this.w * this.h * 4);
    fill(d);
    // Zeilen spiegeln: y = 0 ist hier oben, in WebGL unten
    const f = new Uint8Array(d.length);
    for (let y = 0; y < this.h; y++) f.set(d.subarray(y * this.w * 4, (y + 1) * this.w * 4), (this.h - 1 - y) * this.w * 4);
    const t = new THREE.DataTexture(f, this.w, this.h);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  map() {
    return this.tex(d => { for (let n = 0; n < this.w * this.h; n++) { for (let q = 0; q < 3; q++) d[n * 4 + q] = this.col[n * 3 + q]; d[n * 4 + 3] = this.alp[n]; } }, true);
  }
  emissive() {
    return this.tex(d => { for (let n = 0; n < this.w * this.h; n++) { for (let q = 0; q < 3; q++) d[n * 4 + q] = this.emi[n * 3 + q]; d[n * 4 + 3] = 255; } }, true);
  }
  normal(k = 0.8) {
    return this.tex(d => {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const dx = (this.hgt[this.i(x - 1, y)] - this.hgt[this.i(x + 1, y)]) * k;
        const dy = (this.hgt[this.i(x, y + 1)] - this.hgt[this.i(x, y - 1)]) * k;
        const l = Math.hypot(dx, dy, 1), n = (y * this.w + x) * 4;
        d[n] = (dx / l * 0.5 + 0.5) * 255; d[n + 1] = (dy / l * 0.5 + 0.5) * 255; d[n + 2] = (1 / l * 0.5 + 0.5) * 255; d[n + 3] = 255;
      }
    }, false);
  }
  /** Rauheit (grün) und Metall (blau) je Pixel: Rost ist stumpf, blanke Kanten und abgewetzte Flecken glänzen */
  private surface() {
    const r = rng(this.w * 131 + this.h), gw = (this.w >> 3) + 2, blot = Array.from({ length: gw * ((this.h >> 3) + 2) }, () => r());
    return this.tex(d => {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x, [a, , b] = [this.col[i * 3], 0, this.col[i * 3 + 2]], l = (a + this.col[i * 3 + 1] + b) / 765, rust = a > b * 1.4 && a - b > 16 ? 1 : 0;
        const q = blot[(y >> 3) * gw + (x >> 3)] * 0.6 + blot[((y + 4) >> 3) * gw + ((x + 4) >> 3)] * 0.4;
        d[i * 4 + 1] = 255 * (rust ? 1 : Math.min(1, Math.max(0.42, 0.62 + q * 0.36 - l * 0.35))); d[i * 4 + 2] = rust ? 70 : 255; d[i * 4 + 3] = 255;
      }
    }, false);
  }
  /** Fertiges Material. `glow` schaltet die Leuchtpixel zu. */
  mat(o: { rough?: number; metal?: number; glow?: number; cut?: boolean; bump?: number; side?: THREE.Side } = {}) {
    const m = new THREE.MeshStandardMaterial({
      map: this.map(), normalMap: this.normal(o.bump ?? 0.8),
      roughness: Math.min(1, (o.rough ?? 0.62) * 1.3), metalness: o.metal ?? 0.25, side: o.side ?? THREE.FrontSide,
    });
    m.roughnessMap = m.metalnessMap = this.surface();
    if (o.glow) { m.emissiveMap = this.emissive(); m.emissive.set(0xffffff); m.emissiveIntensity = o.glow; }
    if (o.cut) { m.alphaTest = 0.5; m.map!.minFilter = THREE.NearestFilter; m.map!.generateMipmaps = false; }
    m.userData.size = [this.w / PPM, this.h / PPM];
    return m;
  }
}
