import { Cyberware, IMPLANTS, type ImplantId } from './cyberware';
import { Guard, type GuardWorld } from './guard';
import { GUARDS, L, makeSolids } from './level';
import { MOVES, Player, T, type GameEvent, type Intent } from './player';

export type Find = 'shard' | 'chip' | 'core';
export interface Prompt { text: string; ok: boolean; x: number; y: number; btn?: 'use' | 'melee' | 'up' }
export interface Bullet { x: number; y: number; vx: number; vy: number; mine: boolean; life: number }
/** Einmalige Effekte mit Ort, die die Darstellung abholt */
export interface Spark { k: 'muzzle' | 'wall' | 'flesh' | 'clank' | 'break'; x: number; y: number; dir: number }

export const DT = 1 / 120;

/** Komplette Spiellogik ohne Grafik, damit sie sich in Node testen lässt. */
export class Game implements GuardWorld {
  guards = GUARDS.map(s => new Guard(s));
  bullets: Bullet[] = [];
  sparks: Spark[] = [];
  checkpoint: { x: number; y: number } = { ...L.start };
  kills = 0;
  spotted = 0;
  /** Wie oft schon in Deckung: danach ist der Hinweis überflüssig */
  covers = 0;
  deaths = 0;
  private calm = 0;
  solids = makeSolids();
  cyber = new Cyberware();
  player = new Player(L.start.x, L.start.y, this.solids, this.cyber);
  finds = new Set<Find>();
  doorOpen = 0;
  lockerOpen = 0;
  /** 1 = schwarzes Bild nach Sturz */
  fade = 0;
  docked = false;
  done = false;
  time = 0;
  prompt: Prompt | null = null;
  message = '';
  messageT = 0;

  say(text: string, t = 4) { this.message = text; this.messageT = t; }

  step(i: Intent): GameEvent[] {
    const p = this.player;
    p.events = [];
    if (this.done) return p.events;
    if (!this.docked) this.time += DT;
    this.messageT = Math.max(0, this.messageT - DT);

    if (p.state === 'gone') {
      this.fade = Math.min(1, this.fade + DT * 3.2);
      if (this.fade >= 1) { p.respawn(); p.events.push('respawn'); }
      return p.events;
    }
    this.fade = Math.max(0, this.fade - DT * 2.2);

    p.taken = this.guards.filter(g => g.alive && g.state === 'cover' && g.spot).map(g => g.spot!.x);
    if (p.state === 'cover' && i.shootPressed && p.outT <= 0) {
      // Von der Wand weg zur nächsten erreichbaren Wache drehen
      const near = this.guards.filter(g => g.alive && Math.abs(g.x - p.x) < 13 && this.clear(p.x, p.y + 1.4, g.x, g.y + 1.15)).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (near) p.face = near.x > p.x ? 1 : -1;
    }
    const ambush = i.meleePressed ? this.ambush() : null;
    if (ambush) { i.meleePressed = false; p.startTakedown(ambush.x > p.x ? 1 : -1); ambush.die(p.face); this.kills++; p.events.push('takedown'); }
    p.step(DT, i);
    if (p.events.includes('cover')) this.covers++;
    if (p.y < -7) p.set('gone');
    this.combat();
    if (p.state === 'dead') {
      if (p.t > 1.5) { this.fade = Math.min(1, this.fade + DT * 5); if (this.fade >= 1) this.revive(); }
      this.prompt = null;
      return p.events;
    }
    if (p.x > L.zone && this.checkpoint.x < L.zone) { this.checkpoint = { x: L.zone + 0.2, y: 0 }; p.events.push('checkpoint'); this.say('WACHZONE. Geduckt bemerken sie dich viel später. Drück dich an eine Wand und sie übersehen dich.', 7); }

    if (p.state === 'force') {
      const k = Math.min(1, p.t / p.forceTime);
      if (p.forceKind === 'door') this.doorOpen = k; else this.lockerOpen = k;
    }
    if (p.events.includes('forced')) {
      if (p.forceKind === 'door') { this.doorOpen = 1; this.solids.find(s => s.id === 'shutter')!.off = true; }
      else { this.lockerOpen = 1; this.take('core'); }
    }
    this.pickups();
    this.interact(i.usePressed);
    return p.events;
  }

  // --- Kampf ---
  emit(e: GameEvent) { this.player.events.push(e); if (e === 'alert') this.spotted++; }
  clear(x0: number, y0: number, x1: number, y1: number) {
    for (const s of this.solids) {
      if (s.off) continue;
      let a = 0, b = 1, hit = true;
      for (const [p, d, lo, hi] of [[x0, x1 - x0, s.x0, s.x1], [y0, y1 - y0, s.y0, s.y1]]) {
        if (Math.abs(d) < 1e-6) { if (p <= lo || p >= hi) { hit = false; break; } continue; }
        const q = (lo - p) / d, r = (hi - p) / d;
        a = Math.max(a, Math.min(q, r)); b = Math.min(b, Math.max(q, r));
      }
      if (hit && a < b) return false;
    }
    return true;
  }
  shoot(g: Guard, angle: number) {
    const v = 21, x = g.x + g.face * 0.6, y = g.y + 1.38 + Math.sin(angle) * 0.4;
    this.bullets.push({ x, y, vx: Math.cos(angle) * v * g.face, vy: Math.sin(angle) * v, mine: false, life: 1.2 });
    this.sparks.push({ k: 'muzzle', x, y, dir: g.face }); this.player.events.push('gshoot');
  }
  strike(g: Guard, reach: number) {
    const p = this.player, d = (p.x - g.x) * g.face;
    if (d > -0.3 && d < reach && Math.abs(p.y - g.y) < 1 && p.hurt(1, g.face)) this.sparks.push({ k: 'flesh', x: p.x, y: p.y + 1.2, dir: g.face });
  }
  shout(g: Guard) { for (const o of this.guards) if (o !== g && Math.abs(o.x - g.x) < 9) o.hear(this.player.x); }
  private noise(x: number, r: number) { for (const g of this.guards) if (Math.abs(g.x - x) < r) g.hear(x); }

  /** Ahnungslose Wache direkt vor dem Spieler, die ihm den Rücken zukehrt. Von der Wand aus geht es von jeder Seite. */
  ambush(): Guard | null {
    const p = this.player;
    if (p.state !== 'ground' && !p.hidden) return null;
    return this.guards.find(g => g.alive && g.mode !== 'fight' && g.state === 'ground' && Math.abs(g.y - p.y) < 0.3
      && Math.abs(g.x - p.x) < 1.35 && (p.hidden || g.face === (g.x > p.x ? 1 : -1))) ?? null;
  }

  private combat() {
    const p = this.player;
    if (p.events.includes('step') && p.state === 'ground' && !p.low && Math.abs(p.vx) > 4) for (const g of this.guards) if (Math.abs(g.x - p.x) < 4.2 && Math.abs(g.y - p.y) < 1.5) g.hear(p.x);
    if (p.fired) {
      const y = p.y + (p.low ? 0.98 : 1.4), x = p.x + p.face * 0.62;
      // Zielhilfe: nächste sichtbare Wache in Blickrichtung
      let best: Guard | null = null;
      for (const g of this.guards) {
        const dx = (g.x - p.x) * p.face, dy = Math.abs(g.y + 1.15 - y);
        if (g.alive && dx > 0.3 && dx < 13 && dy < dx * 0.75 && (!best || dx < Math.abs(best.x - p.x)) && this.clear(p.x, y, g.x, g.y + 1.15)) best = g;
      }
      const a = p.low && best && best.y === p.y ? 0 : best ? Math.atan2(best.y + 1.15 - y, Math.abs(best.x - p.x)) : 0, v = 27;
      p.aimA = a;
      // Lauf steckt in der Wand: Kugel schlägt sofort ein
      if (this.clear(p.x, y, x, y)) this.bullets.push({ x, y, vx: Math.cos(a) * v * p.face, vy: Math.sin(a) * v, mine: true, life: 0.8 });
      this.sparks.push({ k: 'muzzle', x, y: y + Math.sin(a) * 0.5, dir: p.face });
      p.events.push('shoot'); this.noise(p.x, 15);
    }
    if (p.strike) {
      const m = MOVES[p.strike];
      let hit = false;
      for (const g of this.guards) {
        const d = (g.x - p.x) * p.face;
        if (!g.alive || d < -0.2 || d > m.reach || Math.abs(g.y - p.y) > 0.9) continue;
        hit = true;
        this.resolve(g, g.hit(m.dmg, p.face, p.strike === 'heavy' ? 'heavy' : p.strike === 'kick' ? 'kick' : 'light', this), g.x - p.face * 0.3, g.y + 1.25, p.face);
      }
      if (hit) this.noise(p.x, 3.5);
    }
    for (const g of this.guards) g.step(DT, this);
    this.bullets = this.bullets.filter(b => {
      const ox = b.x, oy = b.y;
      b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT;
      const dir = b.vx > 0 ? 1 : -1;
      if (!this.clear(ox, oy, b.x, b.y)) { this.sparks.push({ k: 'wall', x: ox, y: oy, dir }); return false; }
      if (b.mine) {
        const g = this.guards.find(g => g.alive && !g.hidden && Math.abs(g.x - b.x) < 0.36 && b.y > g.y && b.y < g.y + 1.85);
        if (g) { this.resolve(g, g.hit(1, dir, 'bullet', this), b.x, b.y, dir); return false; }
      } else if (p.alive && !p.evading && !p.hidden && Math.abs(p.x - b.x) < 0.32 && b.y > p.y && b.y < p.y + p.h) {
        p.hurt(1, dir); this.sparks.push({ k: 'flesh', x: b.x, y: b.y, dir }); return false;
      }
      return b.life > 0;
    });
    // Außerhalb des Kampfs erholt man sich langsam
    const danger = this.guards.some(g => g.alive && g.mode === 'fight');
    this.calm = danger || p.hitT < 4 ? 0 : this.calm + DT;
    if (this.calm > 3 && p.alive && p.hp < T.hp) { p.hp++; this.calm = 0; }
  }
  private resolve(g: Guard, r: 'block' | 'break' | 'hurt' | 'dead', x: number, y: number, dir: 1 | -1) {
    this.sparks.push({ k: r === 'block' ? 'clank' : r === 'break' ? 'break' : 'flesh', x, y, dir });
    this.player.events.push(r === 'block' ? 'clank' : r === 'break' ? 'break' : r === 'dead' ? 'kill' : 'hit');
    if (r === 'dead') this.kills++;
    if (r === 'block' && g.mode !== 'fight') g.hear(this.player.x);
  }
  /** Nach dem Tod: zurück zum Kontrollpunkt, alle Wachen wieder auf Posten */
  private revive() {
    const p = this.player;
    this.deaths++; this.kills = 0;
    p.safe = { ...this.checkpoint }; p.respawn(); p.hp = T.hp; p.mag = T.mag; p.reloadT = 0;
    this.cyber.energy = this.cyber.energyMax; this.bullets = [];
    for (const g of this.guards) g.reset();
    p.events.push('respawn');
  }

  private near(x: number, y: number, r: number) {
    return Math.abs(this.player.x - x) < r && Math.abs(this.player.y - y) < 0.6;
  }

  private take(f: Find) {
    if (this.finds.has(f)) return;
    this.finds.add(f);
    this.player.events.push('pickup');
    if (f === 'chip') {
      this.cyber.capacity += 1;
      this.say('NEURALCHIP gefunden: Belastbarkeit +1. An der Station passen jetzt beide Implantate.', 7);
    } else if (f === 'shard') {
      this.say('DATENSPLITTER: »Wartung Sektor 7: Der Spind auf dem Steg bleibt verschweißt. Befehl von oben.«', 7);
    } else this.say('PROTOTYP-KERN geborgen. Niemand sollte wissen, dass es den noch gibt.', 7);
  }

  private pickups() {
    if (this.near(L.shard.x, L.shard.y, 0.6)) this.take('shard');
    if (this.near(L.chip.x, L.chip.y, 0.6)) this.take('chip');
  }

  private force(kind: 'door' | 'locker', time: number, face: 1 | -1) {
    if (!this.cyber.spend('arm')) {
      this.player.events.push('denied');
      this.say(this.cyber.has('arm') ? 'Zu wenig Energie. Warte, bis sie sich auflädt.' : 'Zu schwer. Dafür brauchst du einen Kraftarm.', 3);
      return;
    }
    this.player.startForce(kind, time, face);
  }

  private interact(use: boolean) {
    const p = this.player, arm = this.cyber.has('arm');
    this.prompt = null;
    const prey = this.ambush();
    if (prey) { this.prompt = { text: 'Lautlos ausschalten', ok: true, x: prey.x, y: prey.y + 2.3, btn: 'melee' }; return; }
    if (p.state !== 'ground') return;
    const doorX = (L.wall.x0 + L.wall.x1) / 2;
    if (this.near(L.dock, 0, 1)) {
      this.prompt = { text: 'Implantate wechseln', ok: true, x: L.dock, y: 2.75 };
      if (use) { this.docked = true; p.low = p.sneak = false; p.set('use'); p.events.push('dock'); this.cyber.energy = this.cyber.energyMax; }
    } else if (this.doorOpen < 1 && this.near(doorX, 0, 1.2)) {
      this.prompt = { text: arm ? 'Tor aufstemmen' : 'Tor klemmt: Kraftarm nötig', ok: arm, x: p.x, y: 2.25 };
      if (use) this.force('door', 1.9, p.x < doorX ? 1 : -1);
    } else if (this.lockerOpen < 1 && this.near(L.locker.x, L.locker.y, 0.9)) {
      this.prompt = { text: arm ? 'Spind aufreißen' : 'Verschweißt: Kraftarm nötig', ok: arm, x: L.locker.x, y: L.locker.y + 2.45 };
      if (use) this.force('locker', 1.2, p.x <= L.locker.x ? 1 : -1);
    } else if (this.near(L.exit, 0, 0.9)) {
      this.prompt = { text: 'Aufzug nehmen', ok: true, x: L.exit, y: 2.9 };
      if (use) { this.done = true; p.events.push('exit'); }
    } else if (this.covers < 2 && p.wall) this.prompt = { text: 'An die Wand drücken', ok: true, x: p.x, y: p.y + 2.3, btn: 'up' };
  }

  toggle(id: ImplantId) {
    const r = this.cyber.toggle(id);
    return { r, name: IMPLANTS[id].name };
  }
  undock() { this.docked = false; this.player.set('ground'); }
}
