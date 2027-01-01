import type { Cyberware } from './cyberware';
import type { Solid } from './level';

export interface Intent {
  x: number;
  y: number;
  jump: boolean;
  jumpPressed: boolean;
  rollPressed: boolean;
  usePressed: boolean;
}
export const idle = (): Intent => ({ x: 0, y: 0, jump: false, jumpPressed: false, rollPressed: false, usePressed: false });

export type State = 'ground' | 'air' | 'roll' | 'hang' | 'climb' | 'land' | 'force' | 'use' | 'gone';
export type GameEvent =
  | 'jump' | 'servo' | 'land' | 'hardland' | 'step' | 'roll' | 'grab' | 'climb'
  | 'force' | 'forced' | 'pickup' | 'denied' | 'respawn' | 'dock' | 'exit' | 'empty';

export const T = {
  hw: 0.3, h: 1.75, hLow: 0.92,
  run: 5.6, crawl: 1.9,
  acc: 30, dec: 36, turn: 52, airAcc: 17,
  gUp: 24, gDown: 31, vMax: 19,
  jump: 8.76, servo: 12.1, servoDelay: 0.11,
  coyote: 0.09, buffer: 0.13,
  hand: 1.9,
  roll: 0.52, rollV: 7.1,
  climb: 0.72, land: 0.34,
};

const approach = (a: number, b: number, d: number) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export class Player {
  x: number; y: number;
  prevX: number; prevY: number;
  vx = 0; vy = 0;
  face: 1 | -1 = 1;
  state: State = 'ground';
  t = 0;            // Zeit im aktuellen Zustand
  low = false;      // geduckt
  travel = 0;       // zurückgelegte Strecke, treibt den Laufzyklus
  servoT = 99;      // Zeit seit letztem Servosprung
  ledge = { x: 0, y: 0 };
  forceTime = 1;
  forceKind = '';
  events: GameEvent[] = [];
  safe: { x: number; y: number };

  private sinceGround = 0;
  private sinceJump = 9;
  private buffered = 9;
  private airT = 0;
  private servoTried = false;
  private peak = 0;
  private from = { x: 0, y: 0 };
  private noGrab = 0;
  private push = 0;

  constructor(x: number, y: number, private solids: Solid[], private cyber: Cyberware) {
    this.x = this.prevX = x; this.y = this.prevY = y;
    this.safe = { x, y };
  }

  get grounded() { return this.state !== 'air' && this.state !== 'hang' && this.state !== 'climb' && this.state !== 'gone'; }
  get h() { return this.low || this.state === 'roll' ? T.hLow : T.h; }

  set(s: State) { this.state = s; this.t = 0; }

  private hits(x: number, y: number, h: number): Solid | undefined {
    const e = 1e-4;
    return this.solids.find(s => !s.off && x + T.hw > s.x0 + e && x - T.hw < s.x1 - e && y + h > s.y0 + e && y < s.y1 - e);
  }
  private canStand() { return !this.hits(this.x, this.y, T.h); }

  private moveX(dx: number) {
    this.x += dx;
    const s = this.hits(this.x, this.y, this.h);
    if (!s) return false;
    this.x = dx > 0 ? s.x0 - T.hw : s.x1 + T.hw;
    this.vx = 0;
    return true;
  }
  /** -1: auf Boden gelandet, 1: Kopf gestoßen, 0: frei */
  private moveY(dy: number) {
    this.y += dy;
    const s = this.hits(this.x, this.y, this.h);
    if (!s) return 0;
    if (dy <= 0) { this.y = s.y1; this.vy = 0; return -1; }
    this.y = s.y0 - this.h; this.vy = 0;
    return 1;
  }
  private onFloor() { return !!this.hits(this.x, this.y - 0.03, this.h); }

  private jump() {
    this.vy = T.jump;
    this.low = false;
    this.airT = 0; this.sinceJump = 0; this.buffered = 9; this.sinceGround = 9;
    this.servoTried = false;
    this.peak = this.y;
    this.set('air');
    this.events.push('jump');
  }

  private tryGrab(dir: number) {
    if (this.noGrab > 0 || this.vy > 3.5) return false;
    for (const s of this.solids) {
      if (s.off || s.grab === false) continue;
      const edge = dir > 0 ? s.x0 : s.x1;
      const gap = dir > 0 ? edge - (this.x + T.hw) : this.x - T.hw - edge;
      if (gap < -0.02 || gap > 0.16) continue;
      const d = s.y1 - (this.y + T.hand);
      if (d > 0.12 || d < -0.3) continue;
      const hx = edge - dir * (T.hw + 0.01), hy = s.y1 - T.hand;
      if (this.hits(edge + dir * (T.hw + 0.05), s.y1 + 0.01, T.h) || this.hits(hx, hy, T.h)) continue;
      this.x = hx; this.y = hy;
      this.vx = this.vy = 0;
      this.face = dir as 1 | -1;
      this.ledge = { x: edge, y: s.y1 };
      this.push = 0;
      this.set('hang');
      this.events.push('grab');
      return true;
    }
    return false;
  }

  startForce(kind: string, time: number, face: 1 | -1) {
    this.forceKind = kind; this.forceTime = time; this.face = face;
    this.vx = 0; this.low = false;
    this.set('force');
    this.events.push('force');
  }

  step(dt: number, i: Intent) {
    this.prevX = this.x; this.prevY = this.y;
    this.t += dt;
    this.servoT += dt; this.sinceJump += dt; this.buffered += dt; this.noGrab -= dt;
    if (i.jumpPressed) this.buffered = 0;
    if (this.grounded) { this.cyber.recharge(dt); this.sinceGround = 0; } else this.sinceGround += dt;
    const ax = Math.abs(i.x) < 0.2 ? 0 : i.x;

    switch (this.state) {
      case 'ground': {
        const wantLow = i.y < -0.5;
        if (wantLow) this.low = true;
        else if (this.low && this.canStand()) this.low = false;
        const target = ax * (this.low ? T.crawl : T.run);
        const rate = ax === 0 ? T.dec : Math.sign(target) !== Math.sign(this.vx) && this.vx !== 0 ? T.turn : T.acc;
        this.vx = approach(this.vx, target, rate * dt);
        if (ax !== 0) this.face = ax > 0 ? 1 : -1;
        const before = this.travel;
        const ox = this.x;
        this.moveX(this.vx * dt);
        this.travel += Math.abs(this.x - ox);
        if (Math.floor(before / 1.5) !== Math.floor(this.travel / 1.5)) this.events.push('step');
        if (i.rollPressed) { this.beginRoll(ax); break; }
        if (this.buffered < T.buffer && (!this.low || this.canStand())) { this.jump(); break; }
        if (!this.onFloor()) { this.peak = this.y; this.airT = 0; this.servoTried = true; this.vy = 0; this.set('air'); break; }
        if (this.t > 0.2 && Math.abs(this.vx) < 7) this.markSafe();
        break;
      }
      case 'roll': {
        const k = clamp01(this.t / T.roll);
        this.vx = this.face * (T.rollV - 2.2 * k);
        this.moveX(this.vx * dt);
        if (!this.onFloor()) { this.low = false; this.peak = this.y; this.vy = 0; this.airT = 0; this.servoTried = true; this.set('air'); break; }
        if (this.buffered < T.buffer && this.t > 0.2 && this.canStand()) { this.jump(); break; }
        if (k >= 1) { this.low = !this.canStand(); this.set('ground'); }
        break;
      }
      case 'land': {
        this.vx = approach(this.vx, 0, T.dec * dt);
        this.moveX(this.vx * dt);
        if (this.buffered < T.buffer && this.t > 0.16) this.jump();
        else if (this.t > T.land) this.set('ground');
        break;
      }
      case 'air': {
        this.airT += dt;
        if (this.sinceGround < T.coyote && this.sinceJump > 0.3 && this.buffered < T.buffer) { this.jump(); break; }
        this.vx = approach(this.vx, ax * T.run, (ax === 0 ? 5 : T.airAcc) * dt);
        if (ax !== 0) this.face = ax > 0 ? 1 : -1;
        // Beinservos: wer die Sprungtaste hält, zündet den zweiten Schub.
        if (!this.servoTried && this.airT > T.servoDelay && i.jump && this.cyber.has('legs')) {
          this.servoTried = true;
          if (this.cyber.spend('legs')) { this.vy = T.servo; this.servoT = 0; this.events.push('servo'); }
          else this.events.push('empty');
        }
        const cut = this.vy > 0 && !i.jump && this.airT > 0.07;
        this.vy = Math.max(-T.vMax, this.vy - (this.vy > 0 ? (cut ? T.gUp * 2.1 : T.gUp) : T.gDown) * dt);
        this.moveX(this.vx * dt);
        const hit = this.moveY(this.vy * dt);
        this.peak = Math.max(this.peak, this.y);
        if (hit === -1) {
          const drop = this.peak - this.y;
          if (drop > 4) {
            this.events.push('hardland');
            if (ax !== 0) this.beginRoll(ax, true); else this.set('land');
          } else {
            if (drop > 0.35) this.events.push('land');
            if (drop > 1.2 && ax === 0) { this.set('land'); this.t = T.land * 0.45; } else this.set('ground');
          }
          break;
        }
        const dir = ax !== 0 ? Math.sign(ax) : this.face;
        if (i.y > -0.5) this.tryGrab(dir);
        break;
      }
      case 'hang': {
        if (i.y < -0.5 || i.rollPressed) { this.noGrab = 0.35; this.peak = this.y; this.servoTried = true; this.airT = 1; this.set('air'); break; }
        this.push = ax * this.face > 0.4 ? this.push + dt : 0;
        if (this.t > 0.14 && (this.buffered < T.buffer || i.y > 0.5 || this.push > 0.22)) {
          this.buffered = 9;
          this.from = { x: this.x, y: this.y };
          this.set('climb');
          this.events.push('climb');
        }
        break;
      }
      case 'climb': {
        const k = clamp01(this.t / T.climb);
        this.y = this.from.y + (this.ledge.y - this.from.y) * ease(clamp01(k / 0.72));
        this.x = this.from.x + (this.ledge.x + this.face * (T.hw + 0.05) - this.from.x) * ease(clamp01((k - 0.5) / 0.5));
        if (k >= 1) { this.y = this.ledge.y; this.set('ground'); }
        break;
      }
      case 'force':
        if (this.t >= this.forceTime) { this.set('ground'); this.events.push('forced'); }
        break;
      case 'use':
      case 'gone':
        this.vx = 0;
        break;
    }
  }

  private beginRoll(ax: number, free = false) {
    if (ax !== 0) this.face = ax > 0 ? 1 : -1;
    this.low = false;
    this.set('roll');
    if (!free) this.events.push('roll');
  }

  private markSafe() {
    // Nur merken, wenn unter beiden Füßen mit Abstand fester Boden ist.
    const below = (x: number) => this.solids.some(s => !s.off && x > s.x0 && x < s.x1 && Math.abs(s.y1 - this.y) < 0.05);
    if (below(this.x - 0.8) && below(this.x + 0.8)) this.safe = { x: this.x, y: this.y };
  }

  respawn() {
    this.x = this.prevX = this.safe.x; this.y = this.prevY = this.safe.y;
    this.vx = this.vy = 0; this.low = false;
    this.set('ground');
  }
}
