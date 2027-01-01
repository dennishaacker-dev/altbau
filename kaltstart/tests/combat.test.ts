import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { GUARDS, L, makeSolids, wallAt } from '../src/sim/level';
import { idle, type Intent } from '../src/sim/player';

const at = (g: Game, x: number, y = 0) => { const p = g.player; p.x = p.prevX = x; p.y = p.prevY = y; p.vx = p.vy = 0; p.set('ground'); g.checkpoint = { x: L.zone + 0.2, y: 0 }; };
function run(g: Game, sec: number, ctl: (i: Intent, n: number) => void, until: () => boolean = () => false) {
  for (let n = 0; n < sec * 120; n++) { const i = idle(); ctl(i, n); g.step(i); if (until()) return true; }
  return false;
}
/** Wache einfrieren, Blickrichtung festlegen */
const post = (g: Game, k: number, x: number, face: 1 | -1) => { const w = g.guards[k]; w.x = w.prevX = x; w.face = face; (w as unknown as { wait: number }).wait = 99; return w; };
const fists = (i: Intent, n: number) => { i.meleePressed = n % 20 === 0; };

describe('Kampf', () => {
  it('Wache entdeckt den Spieler und tötet ihn, wenn er stehen bleibt; danach Kontrollpunkt', () => {
    const g = new Game(); at(g, 44.5); post(g, 0, 49, -1);
    expect(run(g, 12, () => {}, () => g.player.state === 'dead')).toBe(true);
    expect(g.spotted).toBeGreaterThan(0);
    expect(run(g, 4, () => {}, () => g.player.alive)).toBe(true);
    expect(g.player.x).toBeCloseTo(L.zone + 0.2); expect(g.player.hp).toBe(3); expect(g.guards[0].mode).toBe('patrol');
  });
  it('geduckt hinter der Deckung bleibt man unentdeckt', () => {
    const g = new Game(); at(g, L.cover.x0 - 0.4);
    run(g, 20, i => { i.y = -1; });
    expect(g.spotted).toBe(0); expect(g.player.hp).toBe(3);
  });
  it('von hinten lautlos ausschalten', () => {
    const g = new Game(); at(g, 45); const w = post(g, 0, 46, 1);
    run(g, 0.5, (i, n) => { i.meleePressed = n === 3; });
    expect(w.alive).toBe(false); expect(g.spotted).toBe(0); expect(g.kills).toBe(1);
  });
  it('Pistole erledigt eine Wache', () => {
    const g = new Game(); at(g, 44.5); const w = post(g, 0, 48, 1);
    expect(run(g, 3, (i, n) => { i.shootPressed = n % 32 === 0; }, () => !w.alive)).toBe(true);
  });
  it('Magazin leert sich und lädt nach', () => {
    const g = new Game(); at(g, 30);
    run(g, 2, (i, n) => { i.shootPressed = n % 32 === 0; }, () => g.player.reloadT > 0);
    expect(g.player.mag).toBe(0); run(g, 1.4, () => {}); expect(g.player.mag).toBe(6);
  });
  it('Schild blockt Kugeln und Fäuste von vorn, nicht den Kraftarm', () => {
    const g = new Game(); at(g, 65.2); const w = post(g, 2, 66.1, -1), hp = w.hp;
    g.step({ ...idle(), shootPressed: true }); run(g, 0.1, () => {});
    expect(w.hp).toBe(hp);
    const h = new Game(); at(h, 65.2); const v = post(h, 2, 66.1, -1); h.cyber.toggle('arm');
    run(h, 0.5, (i, n) => { i.meleePressed = n === 1; i.melee = true; });
    expect(v.shield).toBe(false); expect(h.cyber.energy).toBeLessThan(3);
  });
  it('Nahkampfserie besiegt eine Wache', () => {
    const g = new Game(); at(g, 46); const w = post(g, 0, 46.9, -1);
    expect(run(g, 6, (i, n) => { fists(i, n); i.x = w.x > g.player.x + 1 ? 1 : 0; }, () => !w.alive)).toBe(true);
  });
  it('Rolle weicht Kugeln aus', () => {
    const g = new Game(); at(g, 46); g.step({ ...idle(), rollPressed: true, x: 1 }); run(g, 0.1, () => {});
    g.bullets.push({ x: g.player.x + 0.5, y: 0.5, vx: -21, vy: 0, mine: false, life: 1 });
    run(g, 0.15, () => {}); expect(g.player.hp).toBe(3);
  });
  it('Steg über der Wachzone: nur mit Beinservos von der Kiste aus', () => {
    const go = (legs: boolean) => { const g = new Game(); at(g, 41.9, L.cover.h); if (legs) g.cyber.toggle('legs'); g.guards.forEach(w => w.die(1));
      return run(g, 8, (i, n) => { const k = n % 150; i.x = k > 30 ? 1 : 0; i.jump = k < 100; i.jumpPressed = k === 0; }, () => g.player.y > 6.3 && g.player.state === 'ground'); };
    expect(go(false)).toBe(false); expect(go(true)).toBe(true);
  });
  it('Schleichweg unter der Rampe führt unentdeckt am zweiten Posten vorbei', () => {
    const g = new Game(); at(g, 49.6); g.guards[0].die(1);
    expect(run(g, 15, i => { i.x = 1; i.y = -1; }, () => g.player.x > 58.5)).toBe(true);
    expect(g.spotted).toBe(0);
  });
});

describe('Deckung an der Wand', () => {
  const N = { x: 47 };
  const hide = (g: Game) => { at(g, N.x); run(g, 0.5, i => { i.y = 1; }); expect(g.player.state).toBe('cover'); };
  it('geht nur vor einer Wand, Laufen verlässt sie', () => {
    const g = new Game(); at(g, 44); run(g, 0.5, i => { i.y = 1; }); expect(g.player.state).toBe('ground');
    hide(g); expect(g.player.hidden).toBe(true); expect(g.player.x).toBeCloseTo(N.x);
    run(g, 0.1, i => { i.x = 1; }); expect(g.player.state).toBe('ground');
  });
  it('Streife läuft vorbei, ohne etwas zu merken', () => {
    const g = new Game(); g.guards[0].x = 43.9; g.guards[0].face = -1; (g.guards[0] as unknown as { wait: number }).wait = 1; hide(g);
    let passed = false; run(g, 25, () => {}, () => { passed ||= Math.abs(g.guards[0].x - N.x) < 0.2; return false; });
    expect(passed).toBe(true); expect(g.spotted).toBe(0); expect(g.guards[0].mode).toBe('patrol');
  });
  it('Kugeln gehen vorbei, beim Herauslehnen treffen sie', () => {
    const g = new Game(); g.guards.forEach(w => w.die(1)); hide(g);
    const shot = () => g.bullets.push({ x: N.x + 1, y: 1.2, vx: -21, vy: 0, mine: false, life: 1 });
    shot(); run(g, 0.2, () => {}); expect(g.player.hp).toBe(3);
    g.step({ ...idle(), shootPressed: true }); run(g, 0.2, () => {}); expect(g.player.mag).toBe(5); expect(g.player.hidden).toBe(false);
    shot(); run(g, 0.1, () => {}); expect(g.player.hp).toBe(2);
  });
  it('nach dem Schuss verschwindet man wieder', () => {
    const g = new Game(); g.guards.forEach(w => w.die(1)); hide(g);
    g.step({ ...idle(), shootPressed: true }); run(g, 1, () => {}); expect(g.player.hidden).toBe(true); expect(g.player.mag).toBe(5);
  });
  it('vorbeilaufende Wache lässt sich auch von vorn ausschalten', () => {
    const g = new Game(); post(g, 0, 49.8, 1); hide(g); const w = post(g, 0, N.x + 0.9, -1);
    run(g, 0.3, (i, n) => { i.meleePressed = n === 1; }); expect(w.alive).toBe(false); expect(g.spotted).toBe(0);
  });
  it('wer einen verschwinden sah, kommt nachsehen und findet einen', () => {
    const g = new Game(); hide(g); const w = post(g, 0, 44, 1); w.hear(N.x);
    expect(run(g, 10, () => {}, () => g.spotted > 0)).toBe(true);
  });
});

describe('Wachen in Deckung', () => {
  const duel = () => { const g = new Game(); at(g, 43); g.player.hurt = () => false; const w = post(g, 0, 48.5, -1); return { g, w }; };
  it('Schütze drückt sich nach dem Feuerstoß an die Wand, lehnt sich heraus und schießt', () => {
    const { g, w } = duel();
    expect(run(g, 12, () => {}, () => w.hidden)).toBe(true); expect(wallAt(w.x, w.y)).toBeTruthy();
    expect(run(g, 4, () => {}, () => w.aiming && w.state === 'cover')).toBe(true);
    expect(run(g, 2, () => {}, () => w.hidden)).toBe(true);
    expect(run(g, 10, () => {}, () => w.state === 'ground')).toBe(true); // wechselt irgendwann die Stellung
  });
  it('Kugeln treffen nur, wenn er sich herauslehnt', () => {
    const { g, w } = duel(); run(g, 12, () => {}, () => w.hidden);
    const hp = w.hp, shot = () => g.bullets.push({ x: w.x - 1, y: 1.2, vx: 27, vy: 0, mine: true, life: 1 });
    shot(); run(g, 0.1, () => {}); expect(w.hp).toBe(hp);
    run(g, 4, () => {}, () => w.aiming); shot(); run(g, 0.1, () => {}); expect(w.hp).toBe(hp - 1);
  });
  it('aus der Nähe kommt er heraus, und an derselben Stelle ist kein Platz', () => {
    const { g, w } = duel(); run(g, 12, () => {}, () => w.hidden); g.step(idle());
    at(g, w.x); g.step({ ...idle(), y: 1 }); expect(g.player.wall).toBe(false);
    at(g, w.x - 1.2); run(g, 0.2, () => {}); expect(w.state).not.toBe('cover');
  });
  it('versteckt sich der Spieler lange genug, geht der Schütze suchen', () => {
    const { g, w } = duel(); run(g, 12, () => {}, () => w.hidden);
    at(g, 39.9); run(g, 0.3, i => { i.y = 1; }); expect(g.player.state).toBe('cover');
    expect(run(g, 6, () => {}, () => w.mode === 'suspect' && w.state === 'ground')).toBe(true);
  });
});

describe('Wände im Level', () => {
  it('man kann sich an fast der ganzen Strecke andrücken, aber nicht überall', () => {
    // nur Bodenstellen, an denen man aufrecht stehen kann
    const solids = makeSolids().filter(q => !q.id.startsWith('floor') && q.y0 < 1.8), stand = (x: number) => !(x > L.pit.x0 && x < L.pit.x1) && !solids.some(q => x > q.x0 - 0.3 && x < q.x1 + 0.3);
    let n = 0, all = 0;
    for (let x = L.start.x; x < L.exit; x += 0.1) if (stand(x)) { all++; if (wallAt(x, 0)) n++; }
    expect(n / all).toBeGreaterThan(0.6); expect(n / all).toBeLessThan(0.9);
  });
  it('jeder Schütze hat in seinem Revier eine Wand', () => {
    for (const s of GUARDS.filter(s => s.kind === 'gun')) expect(L.walls.some(w => w.y === s.y && w.x1 > s.lo && w.x0 < s.hi)).toBe(true);
  });
  it('der Hinweis verschwindet, sobald man es ein paar Mal gemacht hat', () => {
    const g = new Game(); g.step(idle()); expect(g.prompt?.btn).toBe('up');
    for (let k = 0; k < 2; k++) { run(g, 0.4, i => { i.y = 1; }); run(g, 0.5, i => { i.y = -1; }); run(g, 0.3, i => { i.y = 1; }); run(g, 0.5, () => {}); }
    at(g, 31); g.step(idle()); expect(g.prompt).toBeNull();
  });
});

describe('Ziellaser', () => {
  // 0,15 bis 0,3 s: von flinker bis gemütlicher Reaktion auf das Aufglühen
  for (const react of [0.15, 0.22, 0.3]) for (const gap of [3.5, 5.5]) it(`kündigt beide Schüsse an: Rollen nach ${react} s aus ${gap} m rettet`, () => {
    const g = new Game(); at(g, 43); g.guards[1].die(1); const w = post(g, 0, 43 + gap, -1); w.mode = 'fight';
    let hot = 0, last = false, due = -1; const shots: number[] = [];
    run(g, 4, (i, n) => {
      if (w.hot && !last) { hot++; due = n + Math.round(react * 120); }
      last = w.hot; if (n === due) { i.rollPressed = true; i.x = hot === 1 ? -1 : 1; }
    }, () => { if (g.player.events.includes('gshoot')) shots.push(g.time); return shots.length === 2 && g.time - shots[1] > 0.6; });
    expect(hot).toBe(2); expect(shots.length).toBe(2); expect(g.player.hp).toBe(3);
  });
  it('wird vor dem Schuss stetig stärker und legt die Richtung rechtzeitig fest', () => {
    const g = new Game(); at(g, 43); const w = post(g, 0, 48.5, -1); w.mode = 'fight';
    run(g, 3, () => {}, () => w.aiming); let prev = -1, t0 = 0;
    run(g, 2, () => {}, () => { if (!w.aiming || w.shotT < 0.1) return true; expect(w.charge).toBeGreaterThan(prev); prev = w.charge; if (w.locked && !t0) t0 = g.time; return false; });
    expect(prev).toBeGreaterThan(0.95); expect(g.time - t0).toBeGreaterThan(0.25);
  });
});

describe('Schildträger auf Abstand', () => {
  const duel = (x: number, tx: number) => { const g = new Game(); at(g, x); g.guards[0].die(1); g.guards[1].die(1); const w = post(g, 2, tx, x < tx ? -1 : 1); w.mode = 'fight'; return { g, w }; };
  const rushing = (w: Game['guards'][0]) => w.state === 'melee' && w.move === 'rush';
  it('stürmt los und rammt, wer stehen bleibt', () => {
    const { g, w } = duel(65, 69);
    expect(run(g, 2, () => {}, () => rushing(w))).toBe(true); expect(run(g, 1.3, () => {}, () => g.player.hp < 3)).toBe(true);
    expect(w.t).toBeGreaterThan(0.6);
  });
  for (const react of [0.15, 0.3]) it(`Rollen ${react} s nach dem Losrennen rettet und macht ihn von vorn verwundbar`, () => {
    const { g, w } = duel(65, 69.6); run(g, 2, () => {}, () => rushing(w)); let done = false;
    run(g, 2, (i) => { if (w.t > 0.6 + react - 0.15 && !done) { done = true; i.rollPressed = true; i.x = 1; } }, () => w.t > 1.45);
    expect(g.player.hp).toBe(3); expect(w.shieldUp).toBe(false);
    const hp = w.hp; g.bullets.push({ x: w.x + w.face * 1, y: 1.2, vx: -w.face * 27, vy: 0, mine: true, life: 1 }); run(g, 0.1, () => {}); expect(w.hp).toBeLessThan(hp);
  });
  it('an der Wand läuft der Sturmangriff vorbei', () => {
    const { g, w } = duel(65.5, 69.6); run(g, 2, () => {}, () => rushing(w));
    run(g, 1.3, i => { i.y = 1; }); expect(g.player.state).toBe('cover'); expect(g.player.hp).toBe(3);
  });
  it('wer außerhalb seines Reviers bleibt, wird beschossen; beim Schuss ist der Schild unten', () => {
    const { g, w } = duel(59, 65);
    expect(run(g, 3, () => {}, () => w.aiming)).toBe(true); expect(w.shieldUp).toBe(true);
    expect(run(g, 2, () => {}, () => w.hot)).toBe(true); expect(w.shieldUp).toBe(false);
    expect(run(g, 2, () => {}, () => g.player.hp < 3)).toBe(true);
    expect(run(g, 1, () => {}, () => w.shieldUp)).toBe(true);
  });
});
