import type { Actor, Move, State } from './actor';
import type { Cyberware } from './cyberware';
import { wallAt, type Solid } from './level';

export interface Intent {
  x: number;
  y: number;
  jump: boolean;
  jumpPressed: boolean;
  rollPressed: boolean;
  usePressed: boolean;
  roll: boolean;
  melee: boolean;
  meleePressed: boolean;
  shootPressed: boolean;
  cloakPressed: boolean;
}
export const idle = (): Intent => ({ x: 0, y: 0, jump: false, jumpPressed: false, rollPressed: false, usePressed: false, roll: false, melee: false, meleePressed: false, shootPressed: false, cloakPressed: false });

export type GameEvent =
  | 'jump' | 'servo' | 'land' | 'hardland' | 'step' | 'roll' | 'grab' | 'climb'
  | 'force' | 'forced' | 'pickup' | 'denied' | 'respawn' | 'dock' | 'exit' | 'empty'
  | 'cover' | 'shoot' | 'reload' | 'dry' | 'swing' | 'heavy' | 'dash' | 'hit' | 'clank' | 'break' | 'kill' | 'takedown'
  | 'liftdoor' | 'liftgo' | 'liftstop' | 'storey' | 'plunge' | 'rung'
  | 'gshoot' | 'gaim' | 'lock' | 'rush' | 'slam' | 'alert' | 'huh' | 'hurt' | 'die' | 'checkpoint' | 'enter' | 'save' | 'cloak' | 'uncloak' | 'alarm' | 'gust';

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
  /** Energie je Sekunde */ cloak: 0.7,
  hp: 3, mag: 6, reload: 1.25, shotGap: 0.24, drawn: 1.1, aimWalk: 2.7,
};

const approach = (a: number, b: number, d: number) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Dauer, Trefferzeitpunkt, Reichweite, Schaden, Vorwärtsschub */
export const MOVES: Record<'jab' | 'cross' | 'kick' | 'heavy', { time: number; at: number; reach: number; dmg: number; lunge: number }> = {
  jab: { time: 0.3, at: 0.1, reach: 1.15, dmg: 1, lunge: 3 },
  cross: { time: 0.32, at: 0.11, reach: 1.15, dmg: 1, lunge: 3 },
  kick: { time: 0.46, at: 0.17, reach: 1.4, dmg: 1, lunge: 3.6 },
  heavy: { time: 0.66, at: 0.3, reach: 1.55, dmg: 4, lunge: 6 },
};

export class Player implements Actor {
  x: number; y: number; z = 0;
  prevX: number; prevY: number;
  vx = 0; vy = 0;
  face: 1 | -1 = 1;
  state: State = 'ground';
  t = 0;            // Zeit im aktuellen Zustand
  low = false;      // geduckt
  sneak = false;    // Ducken ist eingeschaltet (Umschalter)
  tight = false;
  private downHeld = false;
  /** Restzeit, in der man sich von der Wand löst */
  outT = 0;
  private peek = 0;
  /** Unterwegs zwischen zwei Räumen: niemand kann ihm etwas tun */
  riding = false; ride: 'walk' | 'stand' | 'ladder' | 'fall' = 'stand'; deep = 0;
  travel = 0;       // zurückgelegte Strecke, treibt den Laufzyklus
  servoT = 99;      // Zeit seit letztem Servosprung
  ledge = { x: 0, y: 0 };
  // Kampf
  hp = T.hp;
  mag = T.mag;
  reloadT = 0;
  drawnT = 0;
  aimA = 0;
  shotT = 99;
  hitT = 99;
  move: Move = 'jab';
  moveTime = 0.3;
  /** Für genau einen Schritt gesetzt, wenn ein Schlag trifft bzw. ein Schuss fällt */
  strike: keyof typeof MOVES | null = null;
  fired = false;
  dashT = 99;
  private struck = false;
  private combo = 0;
  private comboT = 9;
  private wantMelee = 9;
  private rollTried = false;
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
  get alive() { return this.state !== 'dead'; }
  get aiming() { return this.drawnT > 0 && (this.state === 'ground' || this.state === 'air' || this.state === 'land' || (this.state === 'cover' && this.outT > 0)); }
  /** Tarnhaut an: Wachen und Lichtschranken sehen einen nicht, Kugeln treffen trotzdem */
  cloaked = false;
  /** Seitenwind in m/s, wirkt vor allem im Sprung */
  wind = 0;
  private cloak(dt: number, i: Intent) {
    const c = this.cyber, was = this.cloaked;
    if (i.cloakPressed && c.has('skin')) {
      if (was) this.cloaked = false; else if (c.energy >= 1) this.cloaked = true; else this.events.push('empty');
    }
    if (this.cloaked && (!c.drain(T.cloak * dt) || this.fired || this.hitT < 0.1 || this.state === 'melee' || this.state === 'dead' || !c.has('skin'))) this.cloaked = false;
    if (was !== this.cloaked) this.events.push(this.cloaked ? 'cloak' : 'uncloak');
  }

  /** An der Wand: unsichtbar für Streifen und für Kugeln nicht zu treffen */
  get hidden() { return this.riding || this.state === 'cover' && this.outT <= 0 && this.t > 0.12; }
  /** Stellen, an denen schon eine Wache an der Wand steht */
  taken: number[] = [];
  /** Wand im Rücken und Platz daran */
  get wall() { return !!wallAt(this.x, this.y) && !this.taken.some(x => Math.abs(x - this.x) < 0.8); }
  /** Unverwundbar in der Mitte der Rolle */
  get evading() { return this.state === 'ride' || this.riding || (this.state === 'roll' && this.t > 0.03 && this.t < 0.44) || this.state === 'gone'; }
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
    this.low = this.sneak = false;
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

  /** Kommt aus einem Schacht: hängt an der Kante und zieht sich gleich hoch */
  climbOut(x: number, y: number, face: 1 | -1) {
    this.x = this.prevX = x - face * (T.hw + 0.01); this.y = this.prevY = y - T.hand; this.vx = this.vy = 0;
    this.face = face; this.ledge = { x, y }; this.from = { x: this.x, y: this.y }; this.low = this.sneak = false;
    this.set('climb'); this.events.push('climb');
  }
  fallIn(x: number, y: number, face: 1 | -1) {
    this.x = this.prevX = x; this.y = this.prevY = this.peak = y; this.vx = 0; this.vy = -17; this.face = face;
    this.z = 0; this.airT = 1; this.servoTried = true; this.noGrab = 0.5; this.low = this.sneak = false; this.set('air');
  }

  startForce(kind: string, time: number, face: 1 | -1) {
    this.forceKind = kind; this.forceTime = time; this.face = face;
    this.vx = 0; this.low = this.sneak = false;
    this.set('force');
    this.events.push('force');
  }

  private startMelee(m: 'jab' | 'cross' | 'kick') {
    this.move = m; this.moveTime = MOVES[m].time; this.struck = false; this.wantMelee = 9;
    this.drawnT = 0; this.low = false;
    this.vx = this.face * Math.max(MOVES[m].lunge, Math.min(4.5, Math.abs(this.vx)));
    this.set('melee'); this.events.push('swing');
  }
  startTakedown(face: 1 | -1) {
    this.move = 'takedown'; this.moveTime = 0.8; this.struck = true; this.wantMelee = 9; this.face = face;
    this.vx = 0; this.drawnT = 0; this.low = false; this.set('melee');
  }
  hurt(dmg: number, dir: number) {
    if (!this.alive || this.evading) return false;
    this.hp -= dmg; this.hitT = 0; this.outT = this.peek = 0;
    const midair = !this.grounded;
    this.vx = dir * 3.4;
    if (this.hp <= 0) { this.low = false; this.vx = dir * 2.6; this.vy = 0; this.set('dead'); this.events.push('die'); return true; }
    this.events.push('hurt');
    if (midair) { this.noGrab = 0.3; this.peak = this.y; if (this.state !== 'air') { this.vy = 0; this.servoTried = true; this.airT = 1; this.set('air'); } }
    else if (!this.low) this.set('hurt');
    return true;
  }
  private gun(dt: number, i: Intent) {
    this.fired = false;
    this.shotT += dt; this.drawnT -= dt;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.mag = T.mag; }
    if (this.state === 'cover') {
      this.outT -= dt;
      if (i.shootPressed && this.outT <= 0) {
        // Erst herauslehnen, dann fällt der Schuss
        if (this.reloadT > 0) { this.events.push('dry'); return; }
        this.outT = 0.62; this.peek = 0.13; this.drawnT = 0.62; return;
      }
      if (this.peek > 0) { this.peek -= dt; if (this.peek > 0) return; i = { ...i, shootPressed: true }; this.shotT = 99; }
      if (i.shootPressed) this.outT = 0.5;
    }
    const ok = this.state === 'cover' || this.state === 'ground' || this.state === 'air' || this.state === 'land';
    if (!i.shootPressed || !ok || this.shotT < T.shotGap) return;
    if (this.reloadT > 0) { this.events.push('dry'); return; }
    this.fired = true; this.shotT = 0; this.drawnT = T.drawn;
    if (--this.mag <= 0) { this.reloadT = T.reload; this.events.push('reload'); }
  }

  step(dt: number, i: Intent) {
    this.prevX = this.x; this.prevY = this.y;
    this.t += dt;
    this.servoT += dt; this.sinceJump += dt; this.buffered += dt; this.noGrab -= dt;
    this.hitT += dt; this.dashT += dt; this.comboT += dt; this.wantMelee += dt; this.strike = null;
    if (i.meleePressed) this.wantMelee = 0;
    this.gun(dt, i);
    this.cloak(dt, i);
    // Einmal nach unten schaltet das Ducken um; Abstand der Schwellen verhindert Flattern am Stick
    const down = !this.downHeld && i.y < -0.7;
    this.downHeld = this.downHeld ? i.y < -0.35 : i.y < -0.7;
    if (down && (this.state === 'ground' || this.state === 'roll' || this.state === 'land' || this.state === 'melee')) this.sneak = !this.sneak;
    if (i.y > 0.7 && this.state === 'ground') {
      if (this.wall && Math.abs(i.x) < 0.5 && this.t > 0.15 && this.canStand()) {
        this.vx = 0; this.low = this.sneak = false; this.drawnT = 0; this.outT = this.peek = 0;
        this.set('cover'); this.events.push('cover');
      }
      this.sneak = false;
    }
    const back = this.state !== 'cover' ? 0 : this.outT > 0 ? -0.7 : -1.5;
    this.z = approach(this.z, back, 7 * dt);
    this.tight = this.low && !this.canStand();
    if (i.jumpPressed) this.buffered = 0;
    if (this.grounded) { if (!this.cloaked) this.cyber.recharge(dt); this.sinceGround = 0; } else this.sinceGround += dt;
    const ax = Math.abs(i.x) < 0.2 ? 0 : i.x;

    switch (this.state) {
      case 'ground': {
        if (this.sneak) this.low = true;
        else if (this.low && this.canStand()) this.low = false;
        const target = ax * (this.low ? T.crawl : this.aiming ? T.aimWalk : T.run) + (ax && !this.low ? this.wind * 0.35 : 0);
        const rate = ax === 0 ? T.dec : Math.sign(target) !== Math.sign(this.vx) && this.vx !== 0 ? T.turn : T.acc;
        this.vx = approach(this.vx, target, rate * dt);
        if (ax !== 0) this.face = ax > 0 ? 1 : -1;
        const before = this.travel;
        const ox = this.x;
        this.moveX(this.vx * dt);
        this.travel += Math.abs(this.x - ox);
        if (Math.floor(before / 1.5) !== Math.floor(this.travel / 1.5)) this.events.push('step');
        if (i.rollPressed) { this.beginRoll(ax); break; }
        if (this.wantMelee < 0.12 && this.canStand()) { this.startMelee(this.comboT < 0.4 ? (['jab', 'cross', 'kick'] as const)[this.combo % 3] : ((this.combo = 0), 'jab')); break; }
        if (this.buffered < T.buffer && (!this.low || this.canStand())) { this.jump(); break; }
        if (!this.onFloor()) { this.peak = this.y; this.airT = 0; this.servoTried = true; this.vy = 0; this.set('air'); break; }
        if (this.t > 0.2 && Math.abs(this.vx) < 7) this.markSafe();
        break;
      }
      case 'roll': {
        const k = clamp01(this.t / T.roll);
        // Beinservos: Taste halten macht aus der Rolle einen Hechtsprung
        if (!this.rollTried && this.t > 0.1 && i.roll && this.cyber.has('legs')) {
          this.rollTried = true;
          if (this.cyber.spend('legs')) { this.dashT = 0; this.servoT = 0; this.events.push('dash'); } else this.events.push('empty');
        }
        this.vx = this.face * (T.rollV - 2.2 * k + (this.dashT < 0.5 ? 5 : 0));
        this.moveX(this.vx * dt);
        if (!this.onFloor()) { this.low = false; this.peak = this.y; this.vy = 0; this.airT = 0; this.servoTried = true; this.set('air'); break; }
        if (this.buffered < T.buffer && this.t > 0.2 && this.canStand()) { this.jump(); break; }
        if (k >= 1) { this.low = this.sneak || !this.canStand(); this.set('ground'); }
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
        this.vx = approach(this.vx, ax * T.run + this.wind, (ax === 0 ? 5 : T.airAcc) * dt);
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
      case 'melee': {
        if (this.move !== 'takedown') {
          // Kraftarm: Taste halten macht aus dem Schlag einen schweren Hieb
          if (this.move !== 'heavy' && !this.struck && this.t > 0.08 && i.melee && this.combo % 3 === 0 && this.cyber.has('arm')) {
            if (this.cyber.spend('arm', 1)) { this.move = 'heavy'; this.moveTime = MOVES.heavy.time; this.events.push('heavy'); }
            else { this.events.push('empty'); this.combo = 3; }
          }
          const m = MOVES[this.move as keyof typeof MOVES];
          if (this.move === 'heavy' && this.t > 0.2 && this.t < m.at) this.vx = this.face * m.lunge;
          if (!this.struck && this.t >= m.at) { this.struck = true; this.strike = this.move as keyof typeof MOVES; }
        }
        this.vx = approach(this.vx, 0, 13 * dt);
        this.moveX(this.vx * dt);
        if (!this.onFloor()) { this.peak = this.y; this.vy = 0; this.airT = 1; this.servoTried = true; this.set('air'); break; }
        if (i.rollPressed && this.struck && this.move !== 'takedown') { this.beginRoll(ax); break; }
        if (this.t >= this.moveTime) { this.combo = this.move === 'heavy' ? 0 : this.combo + 1; this.comboT = 0; this.set('ground'); }
        break;
      }
      case 'hurt':
      case 'dead': {
        this.vx = approach(this.vx, 0, 11 * dt);
        this.moveX(this.vx * dt);
        if (!this.onFloor()) { this.vy = Math.max(-T.vMax, this.vy - T.gDown * dt); this.moveY(this.vy * dt); }
        if (this.state === 'hurt' && this.t > 0.3) this.set('ground');
        break;
      }
      case 'cover': {
        this.vx = 0;
        if (i.rollPressed) this.beginRoll(ax);
        else if (this.buffered < T.buffer) this.jump();
        else if (this.t > 0.2 && this.peek <= 0 && (Math.abs(ax) > 0.5 || i.y < -0.7 || i.meleePressed)) { if (ax) this.face = ax > 0 ? 1 : -1; this.drawnT = 0; this.set('ground'); }
        break;
      }
      case 'use':
      case 'ride':
      case 'gone':
        this.vx = 0;
        break;
    }
  }

  private beginRoll(ax: number, free = false) {
    if (ax !== 0) this.face = ax > 0 ? 1 : -1;
    this.low = false;
    this.drawnT = 0; this.rollTried = free;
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
    this.vx = this.vy = this.z = 0; this.riding = false; this.low = this.sneak = this.cloaked = false; this.drawnT = 0;
    this.set('ground');
  }
}
