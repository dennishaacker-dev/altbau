import * as THREE from 'three';
import type { Actor } from '../sim/actor';
import { PPM, rng } from './pix';

/** Was die Figuren mit dem Schnee machen, unabhängig von der Darstellung testbar */
export interface Foot extends Pick<Actor, 'x' | 'y' | 'z' | 'vx' | 'state'> { /** gerade gelandet: Stoß nach allen Seiten */ slam?: boolean }
/** Schneefläche: von, bis, Höhe */
export type Field = [number, number, number];

/**
 * Loser Schnee auf dem Laufweg. Jeder Brocken liegt still, bis ihn jemand mit den Füßen trifft,
 * fliegt dann kurz und bleibt dort liegen, wo er landet. Außer Sicht kehrt er an seinen Platz zurück.
 */
export class Drift {
  readonly n: number; moving = 0;
  readonly x: Float32Array; readonly y: Float32Array; readonly z: Float32Array;
  private home: Float32Array; private v: Float32Array; private state: Uint8Array; private moved: Uint8Array; private ground: Float32Array; private field: Uint8Array;

  constructor(private fields: Field[], perMetre: number, seed: number, private rnd: () => number = Math.random, wet: (x: number, z: number) => number = () => 0) {
    const r = rng(seed), pts: number[][] = [];
    fields.forEach(([x0, x1, y], f) => {
      const len = x1 - x0, heaps = Array.from({ length: Math.ceil(len * 1.1) }, () => [x0 + r() * len, -0.7 + r() * 1.6, 0.35 + r() * 0.75]);
      for (let i = 0; i < len * perMetre; i++) {
        const c = heaps[r() * heaps.length | 0], a = r() * 6.28, q = r() ** 0.7 * c[2], x = Math.round((c[0] + Math.cos(a) * q * 1.9) * PPM) / PPM;
        const z = Math.min(1.6, Math.max(-1, c[1] + Math.sin(a) * q * 0.6));
        if (x > x0 + 0.05 && x < x1 - 0.05 && wet(x, z) < 0.4) pts.push([x, y, z, f]);
      }
    });
    const n = this.n = pts.length, f = () => new Float32Array(n);
    this.x = f(); this.y = f(); this.z = f(); this.ground = f(); this.home = new Float32Array(n * 2); this.v = new Float32Array(n * 3); this.state = new Uint8Array(n); this.moved = new Uint8Array(n); this.field = new Uint8Array(n);
    pts.forEach(([x, y, z, k], i) => { this.x[i] = this.home[i * 2] = x; this.z[i] = this.home[i * 2 + 1] = z; this.y[i] = this.ground[i] = y; this.field[i] = k; });
  }

  /** Liegt hier Schnee, den man aufwirbeln kann? */
  on(x: number, y: number) { return this.fields.some(f => x > f[0] && x < f[1] && Math.abs(f[2] - y) < 0.1); }

  /** Gibt true zurück, wenn sich etwas bewegt hat */
  step(dt: number, feet: Foot[], camX: number) {
    const { x, y, z, v, state } = this, rnd = this.rnd, hit = 1 - Math.exp(-14 * dt); let changed = false; this.moving = 0;
    const act = feet.filter(f => (f.slam || Math.abs(f.vx) > 0.6) && f.state !== 'air' && f.state !== 'hang' && f.state !== 'climb');
    for (let i = 0; i < this.n; i++) {
      if (state[i] === 0) {
        if (this.moved[i] && Math.abs(x[i] - camX) > 16 && Math.abs(this.home[i * 2] - camX) > 16) { x[i] = this.home[i * 2]; z[i] = this.home[i * 2 + 1]; y[i] = this.ground[i]; this.moved[i] = 0; changed = true; continue; }
        for (const f of act) {
          const dx = x[i] - f.x, dz = z[i] - f.z, wide = f.slam ? 0.85 : f.state === 'roll' ? 0.5 : 0.32;
          if (Math.abs(dx) > wide || Math.abs(dz) > wide * 1.3 || Math.abs(f.y - y[i]) > 0.12 || (!f.slam && rnd() > hit)) continue;
          const k = f.slam ? 1 : Math.min(1.25, Math.abs(f.vx) / 5.6), j = i * 3;
          v[j] = f.slam ? Math.sign(dx || 1) * (0.8 + rnd() * 1.8) : f.vx * (0.18 + rnd() * 0.4) + (rnd() - 0.5) * 0.8;
          v[j + 1] = (1 + rnd() * 2.3) * k * (f.slam ? 1.25 : 1); v[j + 2] = (Math.sign(dz || rnd() - 0.5) * (0.3 + rnd() * 0.9)) * k;
          state[i] = this.moved[i] = 1; break;
        }
      }
      if (state[i] === 1) {
        const j = i * 3; this.moving++; changed = true;
        v[j + 1] -= 9 * dt; v[j] *= 1 - 1.6 * dt; x[i] += v[j] * dt; y[i] += v[j + 1] * dt; z[i] = Math.min(1.9, Math.max(-1.7, z[i] + v[j + 2] * dt));
        const f = this.fields[this.field[i]], over = x[i] > f[0] && x[i] < f[1];
        if (over && v[j + 1] < 0 && y[i] <= this.ground[i] && y[i] > this.ground[i] - 0.4) { y[i] = this.ground[i]; state[i] = 0; }
        else if (y[i] < this.ground[i] - 9) state[i] = 0; // über die Kante geweht
      }
    }
    return changed;
  }
}

/** Zeichnet einen `Drift` als viele kleine Quader */
export class DriftMesh {
  private mesh: THREE.InstancedMesh; private size: Float32Array;
  constructor(readonly d: Drift, mat: THREE.Material, scene: THREE.Scene) {
    const r = rng(d.n), m = this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, d.n);
    this.size = Float32Array.from({ length: d.n * 2 }, (_, i) => i % 2 ? (0.6 + r() * 1.7) / PPM * 2 : (1 + (r() * 3.4 | 0)) / PPM);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.receiveShadow = true; this.write(); m.computeBoundingSphere(); scene.add(m);
  }
  private write() {
    const a = this.mesh.instanceMatrix.array, { x, y, z, n } = this.d, s = this.size;
    for (let i = 0; i < n; i++) { const o = i * 16, w = s[i * 2]; a[o] = w * 1.5; a[o + 5] = s[i * 2 + 1]; a[o + 10] = w; a[o + 15] = 1; a[o + 12] = Math.round(x[i] * PPM) / PPM; a[o + 13] = Math.round(y[i] * PPM) / PPM + 0.01; a[o + 14] = z[i]; }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(dt: number, feet: Foot[], camX: number) { if (this.d.step(dt, feet, camX)) this.write(); }
}
