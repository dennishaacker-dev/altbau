import { describe, expect, it } from 'vitest';
import { CUE, CUES, CUTS, Intro, SIDE, RADIO, STAND, shot } from '../src/intro';
import { Game } from '../src/sim/game';
import { idle } from '../src/sim/player';

describe('Anfangsszene', () => {
  it('Funksprüche überschneiden sich nicht und sind lang genug zum Lesen', () => {
    RADIO.forEach((r, i) => { expect(r.text.length / r.len).toBeLessThan(23); expect(r.at + r.len).toBeLessThanOrEqual(RADIO[i + 1]?.at ?? CUE.end); });
  });
  it('meldet jedes Ereignis genau einmal, egal wie grob die Schritte sind', () => {
    for (const dt of [1 / 120, 0.05]) { const n = new Intro(), seen: unknown[] = []; n.start(); while (n.state === 'run') seen.push(...n.step(dt)); expect(seen.length).toBe(RADIO.length + CUES.length); expect(new Set(seen).size).toBe(seen.length); expect(n.locked).toBe(true); }
  });
  it('der Gleiter fliegt ohne Sprünge, die Kamera springt nur an den Schnitten', () => {
    for (let t = 0.01; t < CUE.end; t += 0.01) {
      const a = shot(t - 0.01), b = shot(t);
      if (a.canyon !== b.canyon) { expect(Math.abs(b.wipe!)).toBeLessThan(2); continue; }
      for (const k of ['x', 'y', 'z', 'camX', 'camY', 'zoom', 'tilt', 'roll'] as const) expect(Math.abs(b[k] - a[k]), `${k} ${t}`).toBeLessThan(0.25);
      if (CUTS.some(c => c > t - 0.011 && c <= t + 0.001)) continue;
      // Die feste Kamera am Haus zieht mit 40 m/s vorbei
      for (const q of ['eye', 'aim'] as const) for (const k of ['x', 'y', 'z'] as const) expect(Math.abs(b[q][k] - a[q][k]), `${q}.${k} ${t}`).toBeLessThan(0.45);
      expect(Math.abs(b.fov - a.fov)).toBeLessThan(0.5);
    }
  });
  it('der Gleiter bleibt bis zur Landung im Bild', () => {
    for (let t = 0; t < CUE.play; t += 0.05) {
      if (Math.abs(t - CUE.fly) < 0.3) continue; // dort rast er über die Kamera hinweg
      const s = shot(t), d = { x: s.aim.x - s.eye.x, y: s.aim.y - s.eye.y, z: s.aim.z - s.eye.z }, g = { x: s.x - s.eye.x, y: s.y - s.eye.y, z: s.z + 0.8 - s.eye.z };
      const n = Math.hypot(d.x, d.y, d.z), h = Math.hypot(d.x, d.z), deep = (g.x * d.x + g.y * d.y + g.z * d.z) / n, right = (-g.x * d.z + g.z * d.x) / h, tan = Math.tan(s.fov * Math.PI / 360);
      const up = (g.y - deep * d.y / n) / (h / n);
      expect(deep, `${t}`).toBeGreaterThan(2); expect(Math.abs(right / deep / tan), `quer ${t}`).toBeLessThan(1.35); expect(Math.abs(up / deep / tan), `hoch ${t}`).toBeLessThan(0.75);
    }
  });
  it('übergibt genau mit der Kamera, mit der das Spiel weitergeht', () => {
    const s = shot(CUE.play); expect(s.eye.x).toBeCloseTo(s.camX); expect(s.eye.y).toBeCloseTo(s.camY + SIDE.up); expect(s.eye.z).toBeCloseTo(SIDE.dist); expect(s.fov).toBe(SIDE.fov); expect(s.zoom).toBe(1); expect(s.free).toBe(0);
  });
  it('der Frachter rauscht über den Gleiter hinweg, ohne ihn zu berühren', () => {
    for (let t = CUTS[2]; t < CUE.cut; t += 0.02) { const s = shot(t); if (Math.abs(s.hauler!) < 30 + 4) expect(s.y + 1.6, `${t}`).toBeLessThan(10.5); }
  });
  it('endet genau dort, wo das Spiel die Figur übernimmt', () => {
    const b = shot(CUE.play).body!; expect(b).toMatchObject({ x: STAND.x, y: STAND.y, z: 0, air: false });
    const g = new Game(), p = g.player; p.x = p.prevX = STAND.x; p.y = p.prevY = STAND.y; p.set('ground');
    for (let i = 0; i < 240; i++) g.step(idle()); expect(p.grounded).toBe(true); expect(p.y).toBe(STAND.y); expect(p.x).toBeCloseTo(STAND.x);
  });
  it('Überspringen führt direkt zum Spiel, das Ziel wird trotzdem genannt', () => {
    const n = new Intro(); n.start(); n.step(3); expect(n.skip()).toEqual(['play']); expect(n.directing).toBe(false); expect(n.skip()).toEqual([]);
    const said: unknown[] = []; while (n.state === 'run') said.push(...n.step(0.05)); expect(said).toContain(RADIO[5]); expect(said).not.toContain(RADIO[0]);
  });
});
