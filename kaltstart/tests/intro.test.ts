import { describe, expect, it } from 'vitest';
import { CUE, Intro, RADIO, STAND, shot } from '../src/intro';
import { Game } from '../src/sim/game';
import { idle } from '../src/sim/player';

describe('Anfangsszene', () => {
  it('Funksprüche überschneiden sich nicht und sind lang genug zum Lesen', () => {
    RADIO.forEach((r, i) => { expect(r.text.length / r.len).toBeLessThan(23); expect(r.at + r.len).toBeLessThanOrEqual(RADIO[i + 1]?.at ?? CUE.end); });
  });
  it('meldet jedes Ereignis genau einmal, egal wie grob die Schritte sind', () => {
    for (const dt of [1 / 120, 0.05]) { const n = new Intro(), seen: unknown[] = []; n.start(); while (n.state === 'run') seen.push(...n.step(dt)); expect(seen.length).toBe(RADIO.length + 6); expect(new Set(seen).size).toBe(seen.length); expect(n.locked).toBe(true); }
  });
  it('Gleiter und Kamera springen nur beim verdeckten Schnitt', () => {
    for (let t = 0.02; t < CUE.end; t += 0.02) {
      const a = shot(t - 0.02), b = shot(t);
      if (a.canyon !== b.canyon) { expect(Math.abs(b.wipe!)).toBeLessThan(2); continue; }
      for (const k of ['x', 'y', 'z', 'camX', 'camY', 'zoom', 'tilt'] as const) expect(Math.abs(b[k] - a[k])).toBeLessThan(0.5);
    }
  });
  it('der Gleiter bleibt bis zur Landung im Bild', () => {
    for (let t = 0; t < CUE.play; t += 0.05) { const s = shot(t); expect(Math.abs(s.x - s.camX)).toBeLessThan(5); expect(Math.abs(s.y - s.camY)).toBeLessThan(3.2); }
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
