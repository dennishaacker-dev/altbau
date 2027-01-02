import { describe, expect, it } from 'vitest';
import { Game, type Save } from '../src/sim/game';
import { C, D, GATES, H, K, L, STEAM, steamAt, windAt } from '../src/sim/level';
import type { ImplantId } from '../src/sim/cyberware';
import { idle, type Intent } from '../src/sim/player';

type Ctl = (g: Game, i: Intent, n: number) => void;
function play(g: Game, sec: number, ctl: Ctl, until: (g: Game) => boolean = () => false) {
  let was = false;
  for (let n = 0; n < sec * 120; n++) {
    const i = idle(); ctl(g, i, n); i.jumpPressed = i.jump && !was; was = i.jump; g.step(i);
    if (until(g)) return true;
  }
  return false;
}
const at = (g: Game, x: number, y = 0) => { const p = g.player; p.x = p.prevX = x; p.y = p.prevY = y; p.vx = p.vy = 0; p.set('ground'); };
const make = (x: number, y = 0, mods: ImplantId[] = [], guards = false) => {
  const g = new Game(); at(g, x, y); g.cyber.capacity = 4; g.cyber.owned.add('legs'); if (mods.includes('skin')) g.cyber.owned.add('skin'); for (const m of mods) g.cyber.toggle(m);
  if (!guards) for (const w of g.guards) w.die(1);
  return g;
};
const on = (g: Game, y: number) => g.player.state === 'ground' && Math.abs(g.player.y - y) < 0.05;
/** Springt von `x` in Richtung `dir` und versucht verschiedene Absprungstellen und Haltezeiten */
const climb = (mods: ('arm' | 'legs')[], x0: number, y0: number, x1: number, dir: 1 | -1, top: number) => {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 0.15) for (const run of [0, 1]) for (const delay of [0, 18]) {
    const g = make(x, y0, mods);
    if (play(g, 2.6, (g, i, n) => { i.x = run || n > delay || g.player.state === 'hang' ? dir : 0; i.jump = n < 70 || n > 130 && g.player.state === 'hang'; }, g => on(g, top))) return true;
  }
  return false;
};
const use: Ctl = (_g, i, n) => { i.usePressed = n % 60 === 5; };

describe('Umschlaghalle', () => {
  it('Aufzug verbindet Wachzone und Halle in beide Richtungen', () => {
    const g = make(L.exit);
    expect(play(g, 8, use, g => g.room === 'halle' && !g.ride)).toBe(true);
    expect(g.player.x).toBeCloseTo(H.lift); expect(g.visited.has('halle')).toBe(true);
    expect(play(g, 8, use, g => g.room === 'hof' && !g.ride)).toBe(true);
    expect(g.checkpoint.x).toBeCloseTo(L.exit);
  });
  it('bis zum Steg geht es ohne Implantat', () => {
    expect(climb([], 138, 0, 139.6, 1, H.box.h)).toBe(true);
    expect(climb([], 141, H.box.h, 144.9, 1, H.hang.y)).toBe(true);
    expect(climb([], 147.1, H.hang.y, 150, -1, H.walk.y)).toBe(true);
  });
  it('der Sims braucht die Beinservos', () => {
    expect(climb([], 136.1, H.walk.y, 139, -1, H.ledge.y)).toBe(false);
    expect(climb(['legs'], 136.1, H.walk.y, 139, -1, H.ledge.y)).toBe(true);
  });
  it('Lastentor: nur mit Kraftarm, danach fällt man in den Tunnel und überlebt', () => {
    const a = make(H.hatch.x0 - 1); expect(play(a, 5, use, g => g.room === 'tunnel')).toBe(false);
    const b = make(H.hatch.x0 - 1, 0, ['arm']);
    expect(play(b, 5, use, g => g.hatchOpen === 1)).toBe(true);
    expect(play(b, 5, (_g, i) => { i.x = 1; }, g => g.room === 'tunnel')).toBe(true);
    expect(play(b, 4, () => {}, g => g.player.grounded)).toBe(true);
    expect(b.player.hp).toBe(3); expect(b.open.has('hatch')).toBe(true);
  });
  it('der Turm bleibt ohne Tarnhaut zu', () => {
    const g = make(H.gate - 1.5, 0, ['arm', 'legs']); play(g, 3, (_g, i, n) => { i.x = 1; i.usePressed = n % 30 === 0; });
    expect(g.player.x).toBeLessThan(H.gate); expect(g.done).toBe(false); expect(g.shut[0]).toBeGreaterThan(0);
  });
});

describe('Kühltunnel', () => {
  it('rechter Schacht: zurück in die Halle ohne Implantat', () => {
    expect(climb([], 249, 0, 250.4, 1, K.down.a.y)).toBe(true);
    expect(climb([], 251.1, K.down.a.y, 251.6, -1, K.down.b.y)).toBe(true);
    expect(climb([], 248.4, K.down.b.y, 249.1, 1, K.down.c.y)).toBe(true);
    const g = make(K.right - 0.7, K.down.c.y); g.open.add('hatch'); g.solids.find(s => s.id === 'hatch')!.off = true;
    expect(play(g, 4, use, g => g.room === 'halle' && on(g, 0))).toBe(true);
    expect(g.player.x).toBeGreaterThan(H.hatch.x1);
  });
  it('linker Schacht: nur mit Beinservos', () => {
    expect(climb([], 203.4, 0, 206, -1, K.up.a.y)).toBe(false);
    expect(climb(['legs'], 203.4, 0, 206, -1, K.up.a.y)).toBe(true);
    expect(climb([], 202.4, K.up.a.y, 203.2, 1, K.up.b.y)).toBe(false);
    expect(climb(['legs'], 202.4, K.up.a.y, 203.2, 1, K.up.b.y)).toBe(true);
  });
  it('Gitter geht von unten auf; danach führt der Schacht in beide Richtungen', () => {
    const g = make(K.up.x1 - 0.5, K.up.b.y);
    expect(play(g, 4, use, g => g.room === 'hof' && on(g, 0))).toBe(true);
    expect(g.player.x).toBeGreaterThan(L.pit.x1);
    expect(play(g, 5, (g, i) => { i.x = g.player.x > 10.5 ? -1 : 0; }, g => g.room === 'tunnel')).toBe(true);
    expect(play(g, 4, () => {}, g => g.player.grounded)).toBe(true); expect(g.player.hp).toBe(3);
  });
  it('Kriechstelle: nur geduckt', () => {
    const a = make(233.4); expect(play(a, 5, (_g, i) => { i.x = -1; }, g => g.player.x < 231)).toBe(false);
    const b = make(232.4); b.player.sneak = true; b.time = 1.2;
    expect(play(b, 9, (g, i) => { const s = STEAM[3], x = g.player.x; i.x = x > s.x + 0.6 && x < s.x + 1 && (steamAt(s, g.time) > 0 || (g.time % (s.on + s.off)) > 3) ? 0 : -1; }, g => g.player.x < 226.5)).toBe(true);
    expect(b.player.hp).toBe(3);
  });
  it('Dampf verletzt, kündigt sich an, und eine Rolle kommt hindurch', () => {
    const s = STEAM[0], g = make(s.x); g.time = s.on + 0.2;
    play(g, s.off - 0.3, () => {}); expect(g.player.hp).toBe(3); expect(steamAt(s, g.time)).toBeGreaterThan(0);
    play(g, 0.6, () => {}); expect(g.player.hp).toBe(2);
    const r = make(s.x + 1); r.time = 0.1;
    play(r, 0.7, (_g, i, n) => { i.x = -1; i.rollPressed = n === 1; });
    expect(r.player.x).toBeLessThan(s.x - 0.5); expect(r.player.hp).toBe(3);
  });
  it('Beinservos lassen sich erst nach dem Fund einbauen', () => {
    const g = new Game(); g.toggle('legs'); expect(g.cyber.has('legs')).toBe(false);
    at(g, K.servos.x); play(g, 0.1, () => {}); g.toggle('legs'); expect(g.cyber.has('legs')).toBe(true);
  });
});

/** Sprung über eine Lücke nach rechts, Start zur Zeit `t0` */
const over = (mods: ImplantId[], edge: number, y0: number, land: number, top: number, t0: number, rolls = [0, 1]) => {
  for (const back of [0.05, 0.2, 0.4]) for (const dash of rolls) {
    const g = make(edge - 2.25, y0, mods); g.time = t0;
    if (play(g, 2.6, (g, i) => {
      const p = g.player; i.x = 1; i.rollPressed = !!dash && p.x > edge - 2.1 && p.x < edge - 2; i.roll = !!dash;
      i.jump = p.state === 'hang' ? (p.t * 10 | 0) % 2 === 1 : p.x > edge - back && p.vy >= 0;
    }, g => g.player.x > land && on(g, top))) return true;
  }
  return false;
};
const CALM = 2.4, GUST = 6.4;

describe('Dächer', () => {
  const [a, b, c, d, e] = D.blocks;
  it('Dachtür verbindet Halle und Dächer', () => {
    const g = make(H.roof, H.ledge.y); expect(play(g, 8, use, g => g.room === 'dach' && !g.ride)).toBe(true);
    expect(play(g, 8, use, g => g.room === 'halle' && !g.ride)).toBe(true); expect(on(g, H.ledge.y)).toBe(true);
  });
  it('erste Lücke geht ohne Servos, die großen nur mit', () => {
    expect(over([], a[1], a[2], b[0], b[2], CALM)).toBe(true);
    expect(over([], b[1], b[2], c[0], c[2], CALM)).toBe(false); expect(over(['legs'], b[1], b[2], c[0], c[2], CALM)).toBe(true);
    expect(over(['legs'], d[1], d[2], e[0], e[2], CALM)).toBe(true);
  });
  it('gegen die Böe reicht der Sprung nicht, und sie kündigt sich an', () => {
    expect(over(['legs'], b[1], b[2], c[0], c[2], GUST, [0])).toBe(false);
    expect(windAt(6.5)).toBeGreaterThan(0); expect(windAt(6.5)).toBeLessThan(0.3); expect(windAt(1)).toBe(1); expect(windAt(4)).toBe(0);
  });
  it('die Hauswand zum hohen Dach braucht die Servos, der Ausguck nicht', () => {
    expect(climb([], 334, c[2], 336.6, 1, d[2])).toBe(false); expect(climb(['legs'], 334, c[2], 336.6, 1, d[2])).toBe(true);
    expect(climb([], 342, d[2], 343.4, 1, D.perch.y)).toBe(true);
    expect(climb(['legs'], 328.95, c[2], 329.5, 1, D.sign.y)).toBe(true);
  });
  it('Absturz setzt zurück, ohne Leben zu kosten', () => {
    const g = make(312.5, 2); g.player.safe = { x: 309, y: 0 }; g.player.set('air');
    expect(play(g, 5, () => {}, g => on(g, 0))).toBe(true); expect(g.room).toBe('dach'); expect(g.player.hp).toBe(3);
  });
});

describe('Tarnhaut', () => {
  const on1: Ctl = (_g, i, n) => { i.cloakPressed = n === 1; };
  it('zieht Energie, geht von selbst aus und lädt dann wieder', () => {
    const g = make(304, 0, ['skin']); play(g, 1, on1); expect(g.player.cloaked).toBe(true); expect(g.cyber.energy).toBeLessThan(2.5);
    expect(play(g, 5, () => {}, g => !g.player.cloaked)).toBe(true); play(g, 1, () => {}); expect(g.cyber.energy).toBeGreaterThan(0.4);
  });
  it('Wachen übersehen einen getarnt; ein Schuss enttarnt', () => {
    const see = (cloak: boolean) => { const g = make(41, 0, ['skin'], true); g.checkpoint = { x: 38.7, y: 0 }; const w = g.guards[0]; w.x = w.prevX = 46; w.face = -1; (w as unknown as { wait: number }).wait = 99; play(g, 3, cloak ? on1 : () => {}); return g; };
    expect(see(false).spotted).toBeGreaterThan(0); const g = see(true); expect(g.spotted).toBe(0);
    play(g, 0.3, (_g, i, n) => { i.shootPressed = n === 1; }); expect(g.player.cloaked).toBe(false);
  });
  for (const [n, q] of GATES.entries()) it(`Lichtschranke ${q.id}: getarnt hindurch, sichtbar knallt das Schott zu`, () => {
    const a = make(q.x - 3.5, q.y, ['legs']); play(a, 3, (_g, i) => { i.x = 1; }); expect(a.player.x).toBeLessThan(q.x); expect(a.shut[n]).toBeGreaterThan(0);
    const r = make(q.x - 4.6, q.y, ['legs']); play(r, 2, (_g, i, n) => { i.x = 1; i.rollPressed = n === 30; i.roll = true; }); expect(r.player.x).toBeLessThan(q.x);
    const b = make(q.x - 3.5, q.y, ['skin']); expect(play(b, 3, (g, i, n) => { on1(g, i, n); i.x = 1; }, g => g.player.x > q.x + 1.5)).toBe(true); expect(b.shut[n]).toBe(0);
  });
  it('an der Station im Hochhaus wird man auch nach einem Fehlalarm nicht beschossen', () => {
    const g = make(D.gate - 2.5, 4.4, [], true); play(g, 0.3, (_g, i) => { i.x = 1; }); expect(g.shut[1]).toBeGreaterThan(0);
    play(g, 1.2, (g, i) => { i.x = g.player.x > D.dock ? -1 : 0; }); const hp = g.player.hp; play(g, 10, () => {}); expect(g.player.hp).toBeGreaterThanOrEqual(hp);
  });
  it('getarnt kommt man in den Turm und auch wieder heraus', () => {
    const g = make(H.gate - 3.5, 0, ['skin']); expect(play(g, 12, (g, i, n) => { on1(g, i, n); i.x = 1; }, g => g.room === 'turm' && !g.ride)).toBe(true); expect(g.done).toBe(false);
    expect(play(g, 8, use, g => g.room === 'halle' && !g.ride)).toBe(true); expect(g.player.x).toBeLessThan(H.gate - 2);
  });
  it('Materialschacht führt vom Hochhaus zurück in die Halle', () => {
    const g = make(D.chute, 4.4); expect(play(g, 8, use, g => g.room === 'halle' && !g.ride)).toBe(true);
    expect(play(g, 3, () => {}, g => on(g, H.hang.y))).toBe(true); expect(g.checkpoint.y).toBe(H.hang.y);
  });
  it('mit Kraftarm und Beinservos ist kein Platz mehr', () => {
    const g = make(304, 0, ['arm', 'legs', 'skin']); expect(g.cyber.has('skin')).toBe(false); g.toggle('arm'); g.toggle('skin'); expect(g.cyber.has('skin')).toBe(true);
  });
});

describe('Kontrollturm', () => {
  const V = (C.vault.x0 + C.vault.x1) / 2, [d0, d1] = [C.duct.a, C.duct.b];
  it('Panzertür: außen nur mit Kraftarm, von innen immer', () => {
    const a = make(V - 1, 0, ['legs', 'skin']); play(a, 4, (_g, i, n) => { i.x = n % 120 < 20 ? 1 : 0; i.usePressed = n % 60 === 30; }); expect(a.vaultOpen).toBe(0);
    const b = make(V - 1, 0, ['arm']); expect(play(b, 5, use, g => g.open.has('vault'))).toBe(true); expect(play(b, 3, (_g, i) => { i.x = 1; }, g => g.player.x > V + 1)).toBe(true);
    const c = make(V + 1, 0, ['legs']); expect(play(c, 5, use, g => g.open.has('vault'))).toBe(true);
    expect(Game.load(b.save()).solids.find(s => s.id === 'vault')!.off).toBe(true);
  });
  it('Absatz und Wartungsgang brauchen die Servos', () => {
    expect(climb([], 401, 0, 404.5, 1, C.step.y)).toBe(false); expect(climb([], 408.8, 0, 412, -1, C.step.y)).toBe(false); expect(climb(['arm'], 401, 0, 404.5, 1, C.step.y)).toBe(false);
    expect(climb(['legs'], 401, 0, 404.5, 1, C.step.y)).toBe(true);
    expect(climb([], 405.2, C.step.y, 408.2, 1, C.duct.y)).toBe(false); expect(climb(['legs'], 405.2, C.step.y, 408.2, 1, C.duct.y)).toBe(true);
  });
  it('die Lücke im Gang geht nur mit Servos; ein Sturz kostet kein Leben und führt zum Duo', () => {
    expect(over([], d0[1], C.duct.y, d1[0], C.duct.y, 0)).toBe(false); expect(over(['legs'], d0[1], C.duct.y, d1[0], C.duct.y, 0)).toBe(true);
    const g = make(d0[1] - 0.5, C.duct.y); expect(play(g, 4, (g, i) => { i.x = g.player.y > 9 ? 1 : 0; }, g => on(g, 0))).toBe(true); expect(g.player.hp).toBe(3);
  });
  it('vom Saal geht es ohne Implantat bis in die Leitstelle', () => {
    expect(climb([], 436.8, 0, 438.1, 1, C.s1.y)).toBe(true); expect(climb([], 438.8, C.s1.y, 440.6, -1, C.s2.y)).toBe(true);
    expect(climb([], 434.3, C.s2.y, 436.8, 1, C.s3.y)).toBe(true); expect(climb([], 438.8, C.s3.y, 440.6, 1, C.top.y)).toBe(true);
    expect(climb([], 435.5, C.duct.y, 436.9, 1, C.top.y) || climb([], 435.5, C.duct.y, 436.9, 1, C.s3.y)).toBe(true);
    expect(climb([], C.deck.x0 - 1.5, 0, C.deck.x0 - 0.4, 1, C.deck.y)).toBe(true);
  });
  it('oben endet die Fassung, danach spielt man an Ort und Stelle weiter', () => {
    const g = make(439.5, C.s3.y); play(g, 0.2, () => {}); expect(g.checkpoint).toEqual(C.half);
    at(g, C.goal.x, C.goal.y); expect(play(g, 2, use, g => g.done)).toBe(true); g.resume(); play(g, 0.5, () => {}); expect(g.done).toBe(false); expect(g.room).toBe('turm');
  });
});

describe('Duo', () => {
  /** Kampf im Saal: Spieler steht links, beide sind alarmiert */
  const fight = (x = 420, mods: ImplantId[] = []) => {
    const g = make(x, 0, mods, true); g.checkpoint = { x: C.door, y: 0 }; const [s, w] = [g.guards[11], g.guards[12]];
    s.x = s.prevX = 428; w.x = w.prevX = 426; for (const q of [s, w]) { q.face = -1; q.mode = 'fight'; q.see = 1; q.lastX = x; }
    return { g, s, w };
  };
  it('laufen gemeinsam Streife, ohne sich zu überholen', () => {
    const g = make(C.door, 0, [], true), [s, w] = [g.guards[11], g.guards[12]];
    for (let n = 0; n < 40 * 120; n++) { g.step(idle()); expect(Math.abs(s.x - w.x - 1.8)).toBeLessThan(0.3); }
  });
  it('der Schütze stellt sich hinter den Schild und bleibt dort', () => {
    const { g, s, w } = fight(); g.player.hp = 99; play(g, 2.2, () => {}); expect(w.x).toBeGreaterThan(s.x + 0.8);
    let behind = 0, all = 0; play(g, 6, () => {}, g => { if (!g.player.alive) return true; all++; if (w.x > s.x + 0.5) behind++; return false; }); expect(behind / all).toBeGreaterThan(0.9);
  });
  it('wissen beide Bescheid, sobald einer etwas sieht', () => {
    const { g, s, w } = fight(); w.mode = 'patrol'; w.see = 0; play(g, 0.2, () => {}); expect(s.mode).toBe('fight'); expect(w.mode).toBe('fight');
  });
  it('der Schild geht nur auf, während der Schütze feuert', () => {
    const { g, s, w } = fight(); g.player.hp = 99; let open = 0, shut = 0;
    play(g, 8, (_g, i) => { i.rollPressed = false; }, () => { if (!s.duo || s.state !== 'ground') return false; const fire = w.hot || w.shotT < 0.3; expect(s.shieldUp).toBe(!fire); fire ? open++ : shut++; return false; });
    expect(open).toBeGreaterThan(30); expect(shut).toBeGreaterThan(open);
  });
  it('auf dem Podest ist man nicht unsichtbar', () => {
    const { g, s, w } = fight(); at(g, 424.3, C.deck.y); for (const q of [s, w]) { q.x = q.prevX = 431; q.mode = 'patrol'; q.face = -1; q.see = 0; } play(g, 4, () => {}, g => g.spotted > 0); expect(g.spotted).toBeGreaterThan(0);
  });
  it('fällt der Schütze, kämpft der Schildträger wieder allein', () => {
    const { g, s, w } = fight(422); g.player.hp = 99; w.die(1); let rush = false; play(g, 6, () => {}, () => (rush ||= s.move === 'rush' && s.state === 'melee')); expect(s.duo).toBe(false); expect(rush).toBe(true);
  });
});

describe('Spielstand', () => {
  it('Speichern und Laden erhält Funde, offene Wege und den Ort', () => {
    const g = make(K.up.x1 - 0.5, K.up.b.y, ['legs']); g.finds.add('servos'); g.cyber.energyMax = 4;
    play(g, 4, use, g => g.room === 'hof' && on(g, 0));
    const h = Game.load(JSON.parse(JSON.stringify(g.save())) as Save);
    expect(h.room).toBe('hof'); expect(h.player.x).toBeCloseTo(L.pit.x1 + 0.6); expect(h.cyber.has('legs')).toBe(true);
    expect(h.cyber.energy).toBe(4); expect(h.finds.has('servos')).toBe(true); expect(h.solids.find(s => s.id === 'grate')!.off).toBe(true);
    expect(h.save()).toEqual(g.save());
  });
  it('nach dem Tod im Tunnel geht es am Kontrollpunkt im Tunnel weiter', () => {
    const g = make(H.hatch.x0 + 1, 0, [], true); g.solids.find(s => s.id === 'hatch')!.off = true;
    play(g, 5, () => {}, g => g.room === 'tunnel' && g.player.grounded); play(g, 1, () => {});
    at(g, 240); g.player.hurt(9, 1); play(g, 4, () => {}, g => g.player.alive);
    expect(g.room).toBe('tunnel'); expect(g.player.x).toBeCloseTo(249.9); expect(g.deaths).toBe(1);
  });
});
