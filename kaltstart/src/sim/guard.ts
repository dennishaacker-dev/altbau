import { RUSH, type Actor, type Move, type State } from './actor';
import { wallAt } from './level';
import type { Player } from './player';

export type Mode = 'patrol' | 'suspect' | 'fight';
export interface GuardWorld {
  player: Player;
  /** true, wenn zwischen zwei Punkten nichts im Weg ist */
  clear(x0: number, y0: number, x1: number, y1: number): boolean;
  shoot(g: Guard, angle: number): void;
  strike(g: Guard, reach: number): void;
  shout(g: Guard): void;
  emit(e: 'huh' | 'alert' | 'gaim' | 'swing' | 'cover' | 'lock' | 'rush' | 'slam'): void;
}
export interface GuardSpec { kind: 'gun' | 'shield'; a: number; b: number; lo: number; hi: number; y: number; /** kürzere Sicht, etwa damit niemand bis zur Station schaut */ sight?: number; /** Partner im Duo: Index in GUARDS */ mate?: number }

export const G = {
  sight: 10, sightLow: 5, hp: { gun: 4, shield: 5 },
  walk: 1.25, seek: 1.9, fight: 2.5,
  /** Zielen bis zum ersten Schuss, Abstand zum nächsten, und wie lange vor dem Schuss die Richtung feststeht */
  aim: 0.95, again: 0.75, lock: 0.3, burst: 2, lost: 2.4,
  /** Deckung: Lauftempo, Pause im Versteck, Feuerstöße bis zum Stellungswechsel, Sperrzeit danach */
  dive: 3.6, rest: 1.25, rounds: 2, coverCd: 5,
  /** Schildträger: Abstand für den Sturmangriff und Pause danach */
  rushMin: 2.3, rushMax: 7.5, rushCd: 3.6,
  /** Duo: Vorrücken des Schilds, Abstand des Schützen dahinter */
  advance: 1.35, behind: 1.5,
};
const sign = (v: number): 1 | -1 => (v < 0 ? -1 : 1);

export class Guard implements Actor {
  x = 0; y = 0; z = 0; prevX = 0; prevY = 0; vx = 0; vy = 0;
  face: 1 | -1 = 1; state: State = 'ground'; t = 0; low = false; tight = false; travel = 0; servoT = 99;
  ledge = { x: 0, y: 0 }; forceTime = 1; forceKind = ''; grounded = true;
  aiming = false; aimA = 0; shotT = 99; move: Move = 'baton'; moveTime = 0.7; hitT = 99;
  hp = 0; shield = false; mode: Mode = 'patrol';
  /** 0 = ahnungslos, 1 = entdeckt */
  see = 0;
  lastX = 0;
  /** Stelle an der Wand, die diese Wache ansteuert oder besetzt */
  spot: { x: number } | null = null;
  /** Partner im Duo, von Game verknüpft */
  mate: Guard | null = null;
  private rest = 0; private rounds = 0; private coverCd = 0;
  private rushCd = 0; private rushTo = 0;
  private wait = 0; private cd = 0; private aimT = 0; private shots = 0; private lost = 0; private struck = false; private goal = 0; private lowT = 0;

  constructor(readonly spec: GuardSpec) { this.reset(); }

  reset() {
    const s = this.spec;
    this.x = this.prevX = (s.a + s.b) / 2; this.y = this.prevY = s.y; this.vx = 0;
    this.face = 1; this.goal = s.b; this.state = 'ground'; this.t = 0;
    this.hp = G.hp[s.kind]; this.shield = s.kind === 'shield'; this.mode = 'patrol';
    this.spot = null; this.z = this.rest = this.coverCd = this.rushCd = 0;
    this.see = this.cd = this.aimT = this.lost = this.wait = 0; this.aiming = false; this.hitT = this.shotT = 99;
  }

  get alive() { return this.state !== 'dead'; }
  /** An die Wand gedrückt: Kugeln gehen vorbei */
  get hidden() { return this.state === 'cover' && !this.aiming && this.t > 0.15; }
  /** Offen ist er nach einem Stoß, nach einem Sturmangriff ins Leere und während er schießt */
  get shieldUp() {
    // Damit der Partner schießen kann, senkt er den Schild: das ist die Lücke
    if (this.duo && (this.mate!.hot || this.mate!.shotT < 0.3)) return false;
    if (!this.shield || this.state === 'hurt' || this.hot || this.shotT < 0.3) return false;
    return !(this.state === 'melee' && this.t > (this.move === 'rush' ? RUSH.stop : 0.34));
  }
  /** Kämpfen gerade beide zusammen: Schild vorn, Schütze dahinter */
  get duo() { const m = this.mate; return !!m && m.alive && this.alive && (this.shield || m.shield) && this.mode === 'fight' && m.mode === 'fight' && Math.abs(m.x - this.x) < 9; }
  private set(s: State) { this.state = s; this.t = 0; }

  hear(x: number) {
    if (!this.alive || this.mode === 'fight') return;
    this.lastX = x; this.wait = this.mode === 'patrol' ? 0.45 : 0; this.mode = 'suspect'; this.see = Math.max(this.see, 0.4);
  }

  /** `dir` = Flugrichtung des Treffers */
  hit(dmg: number, dir: 1 | -1, kind: 'bullet' | 'light' | 'kick' | 'heavy', w: GuardWorld): 'block' | 'break' | 'hurt' | 'dead' {
    if (this.shieldUp && dir !== this.face) {
      if (kind !== 'heavy') { this.vx = dir * 1.2; return 'block'; }
      this.shield = false; this.stagger(dir, 4.5); this.rage(w, dir);
      return 'break';
    }
    this.hp -= this.mode === 'fight' ? dmg : dmg * 2;
    this.hitT = 0;
    if (this.hp <= 0) { this.die(dir); return 'dead'; }
    if (kind !== 'bullet') this.stagger(dir, kind === 'light' ? 1.6 : 5);
    this.rage(w, dir);
    return 'hurt';
  }
  die(dir: 1 | -1) { this.vx = dir * 1.5; this.aiming = false; this.spot = null; this.face = dir === 1 ? -1 : 1; this.set('dead'); }
  private stagger(dir: number, v: number) { this.vx = dir * v; this.aiming = false; this.spot = null; this.aimT = 0; this.cd = 0.5; this.set('hurt'); }
  private rage(w: GuardWorld, dir: number) {
    this.lastX = this.x - dir * 3; this.see = 1; this.lost = 0;
    if (this.mode !== 'fight') { this.mode = 'fight'; w.emit('alert'); w.shout(this); }
  }

  private go(target: number, speed: number, dt: number) {
    const want = Math.abs(target) < 0.01 ? 0 : Math.sign(target) * speed;
    this.vx += Math.max(-14 * dt, Math.min(14 * dt, want - this.vx));
  }

  step(dt: number, w: GuardWorld) {
    this.prevX = this.x; this.prevY = this.y;
    this.t += dt; this.hitT += dt; this.shotT += dt; this.cd -= dt; this.coverCd -= dt; this.rushCd -= dt;
    const back = this.state !== 'cover' ? 0 : this.aiming ? -0.7 : -1.5;
    this.z += Math.max(-7 * dt, Math.min(7 * dt, back - this.z));
    const p = w.player, dx = p.x - this.x, dist = Math.abs(dx), dy = p.y - this.y, s = this.spec;

    if (this.state === 'dead' || this.state === 'hurt') {
      this.vx -= this.vx * Math.min(1, 6 * dt);
      if (this.state === 'hurt' && this.t > 0.4) this.set('ground');
    } else {
      // --- Wahrnehmung ---
      const fight = this.mode === 'fight', range = Math.min(p.low && !fight ? G.sightLow : G.sight, this.spec.sight ?? 99) + (fight ? 2 : 0);
      const inView = p.alive && !p.hidden && !p.cloaked && sign(dx) === this.face && dist < range && Math.abs(dy) < 3.2
        && w.clear(this.x, this.y + 1.55, p.x, p.y + p.h * 0.8);
      if (inView) this.see += dt * (p.low ? 0.55 : 1) / (0.22 + 0.085 * dist);
      // Wer sucht, findet einen auch an der Wand. Wer nur Streife läuft, geht vorbei.
      else if (p.hidden && this.mode !== 'patrol' && dist < 1.15 && Math.abs(dy) < 0.5) this.see += dt * 1.5;
      else if (p.alive && !p.hidden && dist < 0.75 && Math.abs(dy) < 0.5 && !p.low) this.see += dt * 2.2;
      else this.see -= dt * 0.35;
      this.see = Math.max(0, Math.min(1, this.see));
      if (this.see >= 1 && !fight) { this.mode = 'fight'; this.lastX = p.x; this.lost = 0; this.cd = 0.35; w.emit('alert'); w.shout(this); }

      // Was der eine sieht, weiß der andere
      const m = this.mate;
      if (m?.alive && m.mode === 'fight' && m.lost < 0.5 && (this.mode !== 'fight' || this.lost > 0.5)) { if (this.mode !== 'fight') { this.mode = 'fight'; this.see = 1; this.cd = 0.6; } this.lastX = m.lastX; this.lost = 0.5; }
      if (this.state === 'cover' && this.mode !== 'fight') { this.spot = null; this.set('ground'); }
      if (this.state === 'melee' && this.move === 'rush') this.rush(dt, w);
      else if (this.state === 'melee') {
        this.go(0, 0, dt);
        const at = this.move === 'bash' ? 0.42 : 0.34;
        if (this.move === 'bash' && this.t > 0.3 && this.t < at) this.vx = this.face * 4;
        if (!this.struck && this.t >= at) { this.struck = true; w.strike(this, this.move === 'bash' ? 1.45 : 1.5); }
        if (this.t >= this.moveTime) { this.set('ground'); this.cd = 0.45; }
      } else if (this.mode === 'patrol') {
        this.aiming = false;
        if (this.wait > 0) { this.wait -= dt; this.go(0, 0, dt); if (this.wait <= 0) { this.goal = this.goal === s.b ? s.a : s.b; this.face = sign(this.goal - this.x); } }
        else { this.face = sign(this.goal - this.x); this.go(this.goal - this.x, G.walk, dt); if (Math.abs(this.goal - this.x) < 0.1) this.wait = 1.7; }
        if (this.see > 0.32) { this.hear(p.x); w.emit('huh'); }
      } else if (this.mode === 'suspect') {
        this.aiming = false;
        if (inView) this.lastX = p.x;
        const to = Math.max(s.lo, Math.min(s.hi, this.lastX)) - this.x;
        if (this.wait > 0) { this.wait -= dt; this.go(0, 0, dt); this.face = sign(this.lastX - this.x); }
        else if (Math.abs(to) > 0.5 && this.lost < 3) { this.face = sign(to); this.go(to, G.seek, dt); this.lost = 0; }
        else {
          // Stelle absuchen: in beide Richtungen schauen
          this.go(0, 0, dt); const was = this.lost; this.lost += dt;
          if (Math.floor(was / 1.1) !== Math.floor(this.lost / 1.1)) this.face = this.face === 1 ? -1 : 1;
          if (this.lost > 3.6) { this.mode = 'patrol'; this.lost = 0; this.see = 0; }
        }
      } else this.fight(dt, w, inView, dist, dy);
    }
    const ox = this.x;
    this.x = Math.max(s.lo, Math.min(s.hi, this.x + this.vx * dt));
    if (this.x === s.lo || this.x === s.hi) this.vx = 0;
    this.travel += Math.abs(this.x - ox);
  }

  private fight(dt: number, w: GuardWorld, inView: boolean, dist: number, dy: number) {
    const p = w.player;
    if (!p.alive) { this.leave(); this.aiming = false; this.go(0, 0, dt); return; }
    if (inView) { this.lastX = p.x; this.lost = 0; } else this.lost += dt;
    if (this.lost > G.lost) { this.mode = 'suspect'; this.lost = 0; this.see = 0.5; this.leave(); this.aiming = false; this.aimT = 0; return; }
    // Kurz nach dem Sichtverlust ahnt die Wache noch, wohin man verschwunden ist
    if (this.lost < 0.5) this.lastX = p.x;
    this.lowT = p.low ? this.lowT + dt : 0;
    if (!this.locked) this.face = sign(this.lastX - this.x);

    if (this.state === 'cover') {
      // Wer zu nahe kommt, treibt die Wache von der Wand
      if (dist < 1.6 && Math.abs(dy) < 0.8) { this.leave(); this.aiming = false; this.aimT = 0; this.cd = 0.3; return; }
      this.go(0, 0, dt);
      if (this.aiming) { this.takeAim(dt, w); if (!this.aiming) { this.rest = G.rest + Math.random() * 0.6; if (--this.rounds <= 0) this.leave(); } return; }
      this.rest -= dt;
      if (this.rest <= 0 && inView) { this.aiming = true; this.aimT = 0; this.shots = 0; w.emit('gaim'); }
      return;
    }
    if (this.cd <= 0 && dist < 1.35 && Math.abs(dy) < 0.8) {
      this.aiming = false; this.aimT = 0; this.struck = false;
      this.move = this.shield ? 'bash' : 'baton'; this.moveTime = this.shield ? 1.1 : 0.78;
      this.set('melee'); w.emit('swing'); return;
    }
    if (this.spec.kind === 'shield') {
      if (this.aiming) { this.go(0, 0, dt); this.takeAim(dt, w); return; }
      if (this.duo) {
        // Rückt langsam vor und wartet, solange der Schütze zielt oder noch nicht hinter ihm ist
        const m = this.mate!, back = (m.x - this.x) * this.face < 0;
        this.go(dist > 1.2 && back && !m.aiming ? this.lastX - this.x : 0, G.advance, dt); return;
      }
      if (inView && this.cd <= 0) {
        if (this.shield && this.rushCd <= 0 && dist > G.rushMin && dist < G.rushMax && Math.abs(dy) < 0.8 && this.reach(p.x)) {
          this.struck = false; this.rushTo = Math.max(this.spec.lo, Math.min(this.spec.hi, p.x + this.face * 1.6));
          this.move = 'rush'; this.moveTime = RUSH.end; this.set('melee'); w.emit('rush'); return;
        }
        if (dist > 2.6) { this.aiming = true; this.aimT = 0; this.shots = 0; w.emit('gaim'); return; }
      }
      this.go(dist > 1.1 ? this.lastX - this.x : 0, this.shield ? 2.1 : 3, dt); return; }

    if (this.aiming) {
      this.go(0, 0, dt);
      this.takeAim(dt, w);
      if (!this.aiming && !this.duo) this.seekCover(p);
      return;
    }
    if (this.duo) {
      // Immer so stehen, dass der Schild zwischen ihm und dem Spieler ist
      const m = this.mate!, to = m.x - sign(this.lastX - m.x) * G.behind - this.x, near = Math.abs(to) < 0.6;
      this.spot = null;
      if (near && this.cd <= 0 && inView) { this.aiming = true; this.aimT = 0; this.shots = 0; this.vx = 0; w.emit('gaim'); return; }
      this.go(Math.abs(to) > 0.15 ? to : 0, near ? G.advance : G.dive, dt); return;
    }
    if (this.spot) {
      const to = this.spot.x - this.x;
      // Weg abgeschnitten oder Platz vom Spieler besetzt: weiterkämpfen
      if (!this.free(this.spot, p)) this.spot = null;
      else if (Math.abs(to) < 0.12) { this.vx = 0; this.rest = 0.7; this.rounds = G.rounds; this.set('cover'); w.emit('cover'); return; }
      else { this.face = sign(to); this.go(to, G.dive, dt); return; }
    }
    if (this.cd <= 0 && inView) { this.aiming = true; this.aimT = 0; this.shots = 0; w.emit('gaim'); return; }
    const d = Math.abs(this.lastX - this.x), dir = d > 6.5 ? 1 : d < 3.2 ? -1 : 0;
    this.go(dir * sign(this.lastX - this.x), dir < 0 ? 1.7 : G.fight, dt);
  }
  /** Steht der Spieler im Revier, kann man ihn umrennen; sonst bleibt nur die Pistole */
  private reach(x: number) { return x > this.spec.lo - 0.6 && x < this.spec.hi + 0.6; }
  private rush(dt: number, w: GuardWorld) {
    const p = w.player;
    if (this.t < RUSH.wind) {
      this.go(0, 0, dt);
      if (this.t < RUSH.wind - 0.25) this.face = sign(p.x - this.x); // dann steht die Richtung fest
    } else if (this.t < RUSH.stop) {
      this.vx = this.face * RUSH.v;
      const d = (p.x - this.x) * this.face;
      if (!this.struck && p.alive && !p.evading && !p.hidden && d > -0.2 && d < 0.85 && Math.abs(p.y - this.y) < 0.8) {
        // Treffer: schleudert den Spieler weg, der Angreifer fängt sich schnell
        this.struck = true; w.strike(this, 1); p.vx = this.face * 7; w.emit('slam'); this.vx *= 0.2; this.t = RUSH.end - 0.45;
      } else if ((this.rushTo - this.x) * this.face < 0.1) this.t = RUSH.stop;
    } else this.vx -= this.vx * Math.min(1, 7 * dt);
    if (this.t >= RUSH.end) { this.set('ground'); this.cd = 0.25; this.rushCd = G.rushCd; }
  }
  private free(n: { x: number }, p: Player) {
    const side = this.x - p.x;
    return !(p.state === 'cover' && Math.abs(p.x - n.x) < 0.9) && (n.x - p.x) * side > 0 && Math.abs(n.x - p.x) > 2;
  }
  /** Nächste Wand, am liebsten gleich hier, sonst eher vom Spieler weg */
  private seekCover(p: Player) {
    if (this.spec.kind !== 'gun' || this.coverCd > 0) return;
    const s = this.spec, away = sign(this.x - p.x);
    for (const d of [0, 1, 2, -1, 3, -2, 4, 5]) {
      const x = this.x + d * away;
      if (x > s.lo && x < s.hi && wallAt(x, s.y) && this.free({ x }, p)) { this.spot = { x }; return; }
    }
  }
  private leave() {
    this.spot = null;
    if (this.state !== 'cover') return;
    this.coverCd = G.coverCd; this.cd = 0.5; this.set('ground');
  }
  private takeAim(dt: number, w: GuardWorld) {
    const p = w.player;
    // Zielt erst mit, legt sich dann fest: das Zeitfenster zum Ausweichen
    if (!this.locked) {
      const aimY = p.low && this.lowT < 1.3 ? 1.3 : p.h * 0.72;
      this.aimA = Math.atan2(p.y + aimY - (this.y + 1.38), Math.max(0.5, Math.abs(this.lastX - this.x)));
    }
    const due = G.aim + this.shots * G.again, before = this.aimT < due - G.lock;
    this.aimT += dt;
    if (before && this.aimT >= due - G.lock) w.emit('lock');
    if (this.aimT >= due) {
      w.shoot(this, this.aimA); this.shotT = 0; this.shots++;
      if (this.shots >= (this.spec.kind === 'shield' ? 1 : G.burst)) { this.aiming = false; this.aimT = 0; this.cd = 1.15; }
    }
  }

  /** Für die Ziellinie: 0 bis 1 kurz vor dem Schuss */
  get charge() {
    if (!this.aiming) return 0;
    return Math.min(1, this.shots ? 0.3 + 0.7 * (this.aimT - G.aim - (this.shots - 1) * G.again) / G.again : this.aimT / G.aim);
  }
  /** Richtung steht fest: ab jetzt lohnt es sich auszuweichen */
  get locked() { return this.aiming && this.aimT >= G.aim - G.lock; }
  /** Letzter Moment vor jedem Schuss */
  get hot() { return this.aiming && this.aimT >= G.aim + this.shots * G.again - G.lock; }
}
