import { describe, expect, it } from 'vitest';
import { rng } from '../src/render/pix';
import { Drift, type Foot } from '../src/render/drift';

const make = () => new Drift([[0, 20, 0]], 30, 1, rng(3));
const foot = (x: number, o: Partial<Foot> = {}): Foot => ({ x, y: 0, z: 0, vx: 5.6, state: 'ground', ...o });
const inPath = (d: Drift, a: number, b: number) => Array.from(d.x).filter((x, i) => x > a && x < b && Math.abs(d.z[i]) < 0.3).length;
const run = (d: Drift, o: Partial<Foot> = {}, dt = 1 / 60) => { for (let x = 3; x < 17; x += 5.6 * dt) d.step(dt, [foot(x, o)], x); for (let i = 0; i < 3 / dt; i++) d.step(dt, [], 10); };

describe('Loser Schnee', () => {
  it('liegt still, bis jemand hindurchläuft', () => { const d = make(), x = d.x.slice(); for (let i = 0; i < 60; i++) expect(d.step(1 / 60, [foot(10, { vx: 0 })], 10)).toBe(false); expect(d.x).toEqual(x); });
  it('Rennen räumt eine Spur frei, bei 30 und 144 Bildern pro Sekunde', () => {
    for (const fps of [30, 144]) { const d = make(), before = inPath(d, 4, 16); expect(before).toBeGreaterThan(40); run(d, {}, 1 / fps); expect(inPath(d, 4, 16)).toBeLessThan(before * 0.75); expect(d.moving).toBe(0); }
  });
  it('im Sprung oder auf anderer Höhe bleibt er liegen', () => { for (const o of [{ state: 'air' as const }, { y: 2 }]) { const d = make(), x = d.x.slice(); run(d, o); expect(d.x).toEqual(x); } });
  it('Landen stößt ihn nach allen Seiten', () => { let n = 0; for (const x of [4, 8, 12, 16]) { const d = make(); d.step(1 / 60, [foot(x, { vx: 0, slam: true })], x); n += d.moving; } expect(n).toBeGreaterThan(25); });
  it('außer Sicht kehrt er zurück', () => { const d = make(), x = d.x.slice(); run(d); d.step(1 / 60, [], 90); expect(d.x).toEqual(x); });
});
