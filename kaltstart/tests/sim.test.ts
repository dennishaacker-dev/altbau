import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { L } from '../src/sim/level';
import { idle, type Intent } from '../src/sim/player';

type Ctl = (g: Game, i: Intent, n: number) => void;
/** Spielt bis `until` erfüllt ist. Gibt zurück, ob das innerhalb von `sec` gelang. */
function play(g: Game, sec: number, ctl: Ctl, until: (g: Game) => boolean) {
  let was = false;
  for (let n = 0; n < sec * 120; n++) {
    const i = idle();
    ctl(g, i, n);
    i.jumpPressed = i.jump && !was; was = i.jump;
    g.step(i);
    if (until(g)) return true;
  }
  return false;
}
const at = (g: Game, x: number, y = 0) => {
  const p = g.player; p.x = p.prevX = x; p.y = p.prevY = y; p.vx = p.vy = 0; p.set('ground');
};
const upstairs = (g: Game) => g.player.state === 'ground' && g.player.y > 5.1;
/** Läuft nach rechts und hält periodisch die Sprungtaste. */
const hop: Ctl = (_g, i, n) => { i.x = 1; i.jump = n % 130 < 90; };

describe('Raum 1', () => {
  it('ist vom Start bis zur Station ohne Implantate schaffbar', () => {
    const g = new Game();
    const ok = play(g, 40, (g, i, n) => {
      const p = g.player;
      i.x = 1;
      const nearPit = p.x > L.pit.x0 - 0.5 && p.x < L.pit.x0;
      const blocked = Math.abs(p.vx) < 0.1 && n % 60 < 30;
      i.jump = nearPit || blocked || (p.state === 'air' && p.vy > 0);
    }, g => g.player.x > L.dock);
    expect(ok).toBe(true);
  });

  it('lässt sich unter dem Lüftungskanal durchrollen', () => {
    const g = new Game(); at(g, L.duct.x0 - 1);
    expect(play(g, 5, (_g, i, n) => { i.x = 1; i.rollPressed = n === 20; }, g => g.player.x > L.duct.x1 + 0.5)).toBe(true);
    expect(g.player.y).toBe(0);
  });

  it('Steg: ohne Beinservos unerreichbar, mit Beinservos erreichbar', () => {
    for (const start of [13.2, 14, 15.5, 16.5, 17.3]) {
      const a = new Game(); at(a, start);
      expect(play(a, 15, hop, upstairs)).toBe(false);
    }
    const b = new Game(); at(b, 15.5); b.cyber.toggle('legs');
    expect(play(b, 15, hop, upstairs)).toBe(true);
  });

  it('Tor: nur mit Kraftarm', () => {
    const go: Ctl = (_g, i, n) => { i.x = 1; i.usePressed = n % 60 === 0; };
    const a = new Game(); at(a, 17);
    expect(play(a, 10, go, g => g.player.x > 21)).toBe(false);
    const b = new Game(); at(b, 17); b.cyber.toggle('arm');
    expect(play(b, 10, go, g => g.finds.has('chip'))).toBe(true);
    expect(b.cyber.capacity).toBe(4);
  });

  it('beide Implantate passen erst mit dem Neuralchip', () => {
    const g = new Game();
    expect(g.cyber.toggle('legs')).toBe('in');
    expect(g.cyber.toggle('arm')).toBe('load');
    g.cyber.capacity = 4;
    expect(g.cyber.toggle('arm')).toBe('in');
  });

  it('ohne Energie zünden die Servos nicht', () => {
    const g = new Game(); at(g, 15); g.cyber.toggle('legs'); g.cyber.energy = 0;
    expect(play(g, 0.9, (_g, i) => { i.jump = true; }, g => g.player.y > 2)).toBe(false);
  });

  it('Sturz in den Schacht landet auf dem Gitter, und man kommt ohne Implantat wieder hinaus', () => {
    const g = new Game(); at(g, 10);
    expect(play(g, 3, () => {}, g => g.player.state === 'ground' && g.player.y < -2)).toBe(true);
    expect(play(g, 8, (_g, i, n) => { i.x = 1; i.jump = n % 90 < 60; }, g => g.player.y === 0 && g.player.x > L.pit.x1)).toBe(true);
    expect(g.room).toBe('hof'); expect(g.player.hp).toBe(3);
  });
});

describe('Ducken als Umschalter', () => {
  const press = (g: Game, o: Partial<Intent>, n = 10) => { for (let k = 0; k < n; k++) g.step({ ...idle(), ...o }); for (let k = 0; k < 10; k++) g.step(idle()); };
  it('bleibt nach dem Loslassen an und geht mit dem nächsten Druck aus', () => {
    const g = new Game();
    press(g, { y: -1 }); expect(g.player.low).toBe(true);
    press(g, { x: 1 }, 60); expect(g.player.low).toBe(true);
    press(g, { y: -1 }); expect(g.player.low).toBe(false);
  });
  it('Hoch oder Springen richtet auf', () => {
    const g = new Game();
    press(g, { y: -1 }); press(g, { y: 1 }); expect(g.player.low).toBe(false);
    press(g, { y: -1 }); press(g, { jump: true, jumpPressed: true }, 1); expect(g.player.sneak).toBe(false);
  });
  it('unter dem Kanal kann man nicht aufstehen, danach richtet man sich selbst auf', () => {
    const g = new Game(); at(g, L.duct.x0 + 1); g.player.low = g.player.sneak = true;
    press(g, { y: -1 }); expect(g.player.low).toBe(true); expect(g.player.sneak).toBe(false);
    expect(play(g, 5, (_g, i) => { i.x = 1; }, g => !g.player.low)).toBe(true);
    expect(g.player.x).toBeGreaterThan(L.duct.x1);
  });
});
