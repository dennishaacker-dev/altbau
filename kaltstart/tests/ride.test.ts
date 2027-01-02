import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { roomAt, WAYS, type WayId } from '../src/sim/level';
import { MASS, RIDES, Ride } from '../src/sim/ride';
import { idle } from '../src/sim/player';

const ids = Object.keys(RIDES) as WayId[];
const ride = (id: WayId, press = false) => {
  const d = RIDES[id], g = new Game(), p = g.player, x = id === 'shaftUp' ? 205 : id === 'hatchUp' ? 251.3 : d.from.x;
  p.x = p.prevX = x; p.y = p.prevY = d.kind === 'drop' && !d.door ? -2.6 : d.y0; if (d.kind === 'drop' && !d.door) { p.vy = -12; p.set('air'); }
  (g as unknown as { go(w: WayId): void }).go(id);
  const log: { x: number; y: number; z: number; dx: number; dy: number; swap: boolean; r: Ride }[] = []; let jump = 0;
  for (let n = 0; g.ride && n < 2000; n++) {
    const i = idle(); i.usePressed = press && n === 100; const r = g.ride; g.step(i);
    const j = g.jump; if (j) jump++; g.jump = null;
    log.push({ x: p.x, y: p.y, z: p.z, dx: p.x - p.prevX, dy: p.y - p.prevY, swap: !!j, r });
  }
  return { g, log, jump, sec: log.length / 120 };
};

describe('Fahrten zwischen den Räumen', () => {
  it.each(ids)('%s: ohne Schwarzblende und ohne Ruck ans Ziel', id => {
    const { g, log, jump, sec } = ride(id);
    expect(jump).toBe(1); expect(g.fade).toBe(0); expect(g.ride).toBe(null);
    expect(g.room).toBe(roomAt(WAYS[id].x)); expect(g.player.riding).toBe(false); expect(g.player.z).toBe(0);
    // Höchstens 20 m/s, auch im Schritt des Wechsels und beim Übergang in die freie Bewegung
    for (const q of log) { expect(Math.abs(q.dy)).toBeLessThan(0.17); expect(Math.abs(q.dx)).toBeLessThan(0.07); }
    expect(Math.abs(g.player.x - log[log.length - 2].x)).toBeLessThan(0.05); expect(Math.abs(g.player.y - log[log.length - 2].y)).toBeLessThan(0.2);
    expect(sec).toBeLessThan(RIDES[id].kind === 'lift' ? 8 : 3.5);
  });
  it.each(ids)('%s: beim Wechsel füllt das Gebäudestück das Bild', id => {
    const d = RIDES[id], { log } = ride(id), q = log.find(q => q.swap)!, top = d.up ? d.to.y : d.to.y + MASS;
    expect(q.y).toBeLessThan(top - 4); expect(q.y).toBeGreaterThan(top - MASS + 2);
  });
  it('ein Tastendruck beschleunigt den Aufzug', () => { expect(ride('toHalle', true).sec).toBeLessThan(ride('toHalle').sec * 0.65); });
  it('unterwegs kann einem niemand etwas tun', () => {
    const g = new Game(), p = g.player; p.x = 71.5; p.y = 0; (g as unknown as { go(w: WayId): void }).go('toHalle'); g.step(idle());
    expect(p.hurt(1, 1)).toBe(false); expect(p.hidden).toBe(true);
  });
});
