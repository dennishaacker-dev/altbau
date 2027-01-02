import { Cyberware, IMPLANTS, type ImplantId } from './cyberware';
import { Guard, type GuardWorld } from './guard';
import { C, D, DOCKS, GATES, GUARDS, H, K, L, ROOMS, STEAM, WAYS, makeSolids, roomAt, steamAt, windAt, type Arrival, type RoomId, type WayId } from './level';
import { Ride } from './ride';
import { MOVES, Player, T, type GameEvent, type Intent } from './player';

export type Find = 'shard' | 'chip' | 'cell' | 'servos' | 'shard2' | 'shard3' | 'shard4' | 'skin';
/** Dauerhaft geöffnete Wege */
export type Opened = 'door' | 'locker' | 'hatch' | 'grate' | 'vault';
export interface Save {
  v: 1; x: number; y: number; finds: Find[]; open: Opened[]; owned: ImplantId[]; installed: ImplantId[];
  capacity: number; energyMax: number; visited: string[]; time: number; deaths: number; spotted: number;
}
export interface Prompt { text: string; ok: boolean; x: number; y: number; btn?: 'use' | 'melee' | 'cloak' }
export interface Bullet { x: number; y: number; vx: number; vy: number; mine: boolean; life: number }
/** Einmalige Effekte mit Ort, die die Darstellung abholt */
export interface Spark { k: 'muzzle' | 'wall' | 'flesh' | 'clank' | 'break'; x: number; y: number; dir: number }

import { DT } from './actor';
export { DT };

/** Komplette Spiellogik ohne Grafik, damit sie sich in Node testen lässt. */
export class Game implements GuardWorld {
  guards = GUARDS.map(s => new Guard(s));
  bullets: Bullet[] = [];
  sparks: Spark[] = [];
  checkpoint: { x: number; y: number } = { ...L.start };
  get kills() { return this.guards.filter(g => !g.alive).length; }
  spotted = 0;
  deaths = 0;
  private calm = 0;
  constructor() { for (const g of this.guards) if (g.spec.mate !== undefined) g.mate = this.guards[g.spec.mate]; }
  solids = makeSolids();
  cyber = new Cyberware();
  player = new Player(L.start.x, L.start.y, this.solids, this.cyber);
  finds = new Set<Find>();
  doorOpen = 0;
  lockerOpen = 0;
  hatchOpen = 0;
  vaultOpen = 0;
  open = new Set<Opened>();
  /** Besuchte Felder der Karte; die Wachzone zählt extra */
  visited = new Set<string>(['hof']);
  /** Restzeit, die das Schott jeder Lichtschranke geschlossen bleibt */
  shut = GATES.map(() => 0);
  /** Windstärke 0 bis 1 */
  wind = 0;
  /** Laufende Fahrt in einen anderen Raum */
  ride: Ride | null = null;
  /** Sprung der Umgebung mitten in der Fahrt, für Kamera und Bild */
  jump: { x: number; y: number } | null = null;
  /** 1 = schwarzes Bild nach Sturz */
  fade = 0;
  docked = false;
  done = false;
  time = 0;
  prompt: Prompt | null = null;
  message = '';
  messageT = 0;

  get room(): RoomId { return roomAt(this.player.x); }
  get here() { const r = this.room; return this.guards.filter(g => roomAt(g.x) === r); }

  save(): Save {
    const c = this.cyber;
    return { v: 1, ...this.checkpoint, finds: [...this.finds], open: [...this.open], owned: [...c.owned], installed: [...c.installed], capacity: c.capacity, energyMax: c.energyMax,
      visited: [...this.visited], time: this.time, deaths: this.deaths, spotted: this.spotted };
  }
  static load(s: Save) {
    const g = new Game(), c = g.cyber, p = g.player;
    g.finds = new Set(s.finds); g.visited = new Set(s.visited); g.time = s.time; g.deaths = s.deaths; g.spotted = s.spotted;
    c.owned = new Set(s.owned); c.installed = new Set(s.installed); c.capacity = s.capacity; c.energy = c.energyMax = s.energyMax;
    for (const o of s.open) g.unlock(o);
    g.checkpoint = { x: s.x, y: s.y }; p.safe = { ...g.checkpoint }; p.respawn();
    return g;
  }
  private unlock(o: Opened) {
    this.open.add(o);
    if (o === 'door') this.doorOpen = 1; else if (o === 'locker') this.lockerOpen = 1; else if (o === 'hatch') this.hatchOpen = 1; else if (o === 'vault') this.vaultOpen = 1;
    const id = { door: 'shutter', hatch: 'hatch', grate: 'grate', vault: 'vault', locker: '' }[o], s = this.solids.find(s => s.id === id);
    if (s) s.off = true;
  }
  private go(id: WayId) {
    if (this.ride) return;
    const p = this.player, r = this.ride = new Ride(id, p.x, p.y, p.z, p.vy);
    p.riding = true; p.cloaked = false; p.drawnT = 0; p.low = p.sneak = false;
    if (r.kind !== 'drop' || r.def.door) { p.vx = p.vy = 0; p.set('ride'); p.events.push(r.kind === 'climb' ? 'climb' : 'liftdoor'); } else p.events.push('plunge');
  }
  /** Ein Schritt der Fahrt. Solange der alte Raum zu sehen ist, läuft dort alles weiter */
  private travel(i: Intent) {
    const p = this.player, r = this.ride!, x = p.x, y = p.y, z = p.z, d = r.door, k = r.part;
    if (r.t > 0.5 && (i.jumpPressed || i.usePressed)) r.fast = true;
    r.step();
    const ex = r.jumped ? r.dx : 0, ey = r.jumped ? r.dy : 0;
    if (r.jumped) { this.leave(WAYS[r.id]); this.jump = { x: r.dx, y: r.dy }; }
    p.prevX = x + ex; p.prevY = y + ey; p.x = r.x; p.y = r.y; p.z = r.z; p.t += DT;
    const vx = (p.x - p.prevX) / DT, step = Math.hypot(p.x - p.prevX, p.z - z), was = p.travel;
    p.deep = Math.abs(p.z - z) > Math.abs(p.x - p.prevX) * 0.6 ? Math.sign(z - p.z) : 0;
    if (p.ride !== r.pose && r.pose === 'fall') { p.set('air'); p.events.push('plunge'); }
    p.ride = r.pose;
    if (r.pose === 'walk') {
      p.travel += step; p.vx = Math.sign(vx) * step / DT; if (Math.abs(vx) > 0.4) p.face = vx > 0 ? 1 : -1;
      if (Math.floor(was / 1.5) !== Math.floor(p.travel / 1.5)) p.events.push('step');
    } else p.vx = 0;
    if (r.pose === 'ladder') { p.face = 1; p.travel += Math.abs(p.y - p.prevY); if (Math.floor(was / 0.7) !== Math.floor(p.travel / 0.7)) p.events.push('rung'); }
    p.vy = r.pose === 'fall' ? r.speed : 0;
    if (r.kind === 'lift') {
      if (k === 0 && r.part > 0) p.events.push('liftgo'); else if (k < 1 && r.part >= 1) p.events.push('liftstop', 'liftdoor');
      if (d >= 1 && r.door < 1 && r.part === 0) p.events.push('liftdoor');
      if (r.part > 0 && Math.floor((y - r.mass.y) / 4) !== Math.floor((y + p.y - p.prevY - r.mass.y) / 4) && !r.jumped) p.events.push('storey');
    }
    this.prompt = null; this.wind = 0; this.combat();
    if (r.done) { this.ride = null; this.arrive(WAYS[r.id], r.id); }
  }
  /** Der alte Raum ist außer Sicht: dort beruhigt sich alles, und ab jetzt gilt der neue Kontrollpunkt */
  private leave(w: Arrival) {
    const p = this.player;
    for (const g of this.here) if (g.alive) g.reset();
    this.bullets = [];
    // Kontrollpunkt auf festem Boden: bei Schächten neben der Kante bzw. unten am Grund
    this.checkpoint = w.how === 'climb' ? { x: w.x + w.face * 0.6, y: w.y } : w.how === 'fall' ? { x: w.x, y: w.land ?? 0 } : { x: w.x, y: w.y };
    p.safe = { ...this.checkpoint }; p.events.push('save');
  }
  private arrive(w: Arrival, id: WayId) {
    const p = this.player; p.riding = false; p.z = 0; if (id === 'hatchUp') this.unlock('hatch');
    if (w.how === 'climb') p.climbOut(w.x, w.y, w.face); else if (w.how === 'fall') p.fallIn(w.x, w.y, w.face); else { p.respawn(); p.face = w.face; }
    const r = this.room;
    if (!this.visited.has(r)) { this.visited.add(r); if (ROOMS[r].hint) this.say(ROOMS[r].hint, 8); }
    p.events.push('enter', 'save');
  }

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
    if (this.ride) { this.travel(i); return p.events; }
    this.fade = Math.max(0, this.fade - DT * 2.2);

    p.taken = this.guards.filter(g => g.alive && g.state === 'cover' && g.spot).map(g => g.spot!.x);
    if (p.state === 'cover' && i.shootPressed && p.outT <= 0) {
      // Von der Wand weg zur nächsten erreichbaren Wache drehen
      const near = this.guards.filter(g => g.alive && Math.abs(g.x - p.x) < 13 && this.clear(p.x, p.y + 1.4, g.x, g.y + 1.15)).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (near) p.face = near.x > p.x ? 1 : -1;
    }
    const ambush = i.meleePressed ? this.ambush() : null;
    if (ambush) { i.meleePressed = false; p.startTakedown(ambush.x > p.x ? 1 : -1); ambush.die(p.face); p.events.push('takedown'); }
    const gust = this.room === 'dach' && p.x < D.house ? windAt(this.time) : 0;
    if (gust > 0 && this.wind === 0) p.events.push('gust');
    this.wind = gust; p.wind = gust > 0.3 ? -3 * gust : 0;
    p.step(DT, i);
    if (p.state !== 'dead' && p.y < -2.6) { if (p.x < 100) this.go('shaftDown'); else if (p.x < 180) this.go('hatchDown'); else if (p.y < -5.5) p.set('gone'); }
    this.steam(); this.gates();
    this.combat();
    if (p.state === 'dead') {
      if (p.t > 1.5) { this.fade = Math.min(1, this.fade + DT * 5); if (this.fade >= 1) this.revive(); }
      this.prompt = null;
      return p.events;
    }
    if (this.room === 'hof' && p.x > L.zone && this.checkpoint.x < L.zone) {
      this.checkpoint = { x: L.zone + 0.2, y: 0 }; p.events.push('checkpoint', 'save');
      if (!this.visited.has('zone')) this.say('WACHZONE. Geduckt bemerken sie dich viel später. Drück dich an eine Wand und sie übersehen dich.', 7);
      this.visited.add('zone');
    }

    if (p.x > D.half.x && this.checkpoint.x < D.half.x && p.x < D.house && p.y > 5 && p.grounded) { this.checkpoint = { ...D.half }; p.events.push('checkpoint', 'save'); }
    if (p.x > H.gate + 2.2 && this.room === 'halle' && p.grounded) this.go('toTower');
    if (this.room === 'turm' && p.x > C.s3.x0 && p.y > C.s3.y - 0.1 && p.grounded && this.checkpoint.y < C.half.y) { this.checkpoint = { ...C.half }; p.events.push('checkpoint', 'save'); }

    if (p.state === 'force') {
      const k = Math.min(1, p.t / p.forceTime);
      if (p.forceKind === 'door') this.doorOpen = k; else if (p.forceKind === 'hatch') this.hatchOpen = k; else if (p.forceKind === 'vault') this.vaultOpen = k; else this.lockerOpen = k;
    }
    if (p.events.includes('forced')) {
      this.unlock(p.forceKind as Opened); p.events.push('save');
      if (p.forceKind === 'locker') this.take('cell');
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
    const unseen = p.hidden || p.cloaked;
    return this.guards.find(g => g.alive && g.mode !== 'fight' && g.state === 'ground' && Math.abs(g.y - p.y) < 0.3
      && Math.abs(g.x - p.x) < 1.35 && (unseen || g.face === (g.x > p.x ? 1 : -1))) ?? null;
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
    for (const g of this.here) g.step(DT, this);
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
    const danger = this.here.some(g => g.alive && g.mode === 'fight');
    this.calm = danger || p.hitT < 4 ? 0 : this.calm + DT;
    if (this.calm > 3 && p.alive && p.hp < T.hp) { p.hp++; this.calm = 0; }
  }
  private resolve(g: Guard, r: 'block' | 'break' | 'hurt' | 'dead', x: number, y: number, dir: 1 | -1) {
    this.sparks.push({ k: r === 'block' ? 'clank' : r === 'break' ? 'break' : 'flesh', x, y, dir });
    this.player.events.push(r === 'block' ? 'clank' : r === 'break' ? 'break' : r === 'dead' ? 'kill' : 'hit');
    if (r === 'block' && g.mode !== 'fight') g.hear(this.player.x);
  }
  /** Nach dem Tod: zurück zum Kontrollpunkt, alle Wachen wieder auf Posten */
  private revive() {
    const p = this.player;
    this.deaths++;
    p.safe = { ...this.checkpoint }; p.respawn(); p.hp = T.hp; p.mag = T.mag; p.reloadT = 0;
    this.cyber.energy = this.cyber.energyMax; this.bullets = [];
    for (const g of this.here) g.reset();
    p.events.push('respawn');
  }

  private gates() {
    const p = this.player;
    GATES.forEach((g, n) => {
      const s = this.solids.find(s => s.id === g.id)!, was = this.shut[n];
      const inside = p.x > g.x - 2 && p.x < g.x - 0.28 && p.y > g.y - 0.5 && p.y < g.y + 3;
      if (inside && !p.cloaked && p.alive) {
        this.shut[n] = 2.6;
        if (was <= 0) {
          p.events.push('alarm'); this.noise(p.x, 11);
          this.say(this.cyber.has('skin') ? 'ALARM. Erst die Tarnhaut einschalten, dann hindurch.' : 'ALARM. Die Strahlen melden jeden, den sie sehen. Unsichtbar müsste man sein.', 5);
        }
      } else this.shut[n] = Math.max(0, was - DT);
      // Nie auf die Figur schließen
      s.off = this.shut[n] <= 0 || (s.off === true && p.x > s.x0 - 0.29 && p.x < s.x1 + 0.3);
    });
  }
  /** Nach dem Ende dieser Fassung weiter erkunden */
  resume() { this.done = false; }

  private steam() {
    const p = this.player;
    for (const s of STEAM) {
      const d = Math.abs(p.x - s.x);
      if (d > 11) continue;
      const v = steamAt(s, this.time);
      if (v === 1 && d < 0.5 && p.y < 2.6 && p.hitT > 0.9) p.hurt(1, p.x < s.x ? -1 : 1);
    }
  }

  private near(x: number, y: number, r: number) {
    return Math.abs(this.player.x - x) < r && Math.abs(this.player.y - y) < 0.6;
  }

  private take(f: Find) {
    if (this.finds.has(f)) return;
    this.finds.add(f);
    this.player.events.push('pickup', 'save');
    if (f === 'chip') {
      this.cyber.capacity += 1;
      this.say('NEURALCHIP gefunden: Belastbarkeit +1. Damit passen zwei Implantate gleichzeitig.', 7);
    } else if (f === 'shard') {
      this.say('DATENSPLITTER: »Wartung Sektor 7: Der Spind auf dem Steg bleibt verschweißt. Befehl von oben.«', 7);
    } else if (f === 'cell') {
      this.cyber.energyMax += 1; this.cyber.energy = this.cyber.energyMax;
      this.say('ENERGIEZELLE gefunden: eine Ladung mehr für deine Implantate.', 7);
    } else if (f === 'servos') {
      this.cyber.owned.add('legs');
      this.say('BEINSERVOS gefunden. Bau sie gleich nebenan an der Station ein.', 8);
    } else if (f === 'shard2') this.say('DATENSPLITTER: »Fahndung an alle Posten: Kurier, allein. Die Person ist egal. Das Paket muss unbeschädigt bleiben.«', 8);
    else if (f === 'skin') {
      this.cyber.owned.add('skin');
      this.say('TARNHAUT gefunden. Sie belastet mit 2: An der Station musst du etwas anderes ausbauen.', 9);
    } else if (f === 'shard4') this.say('DATENSPLITTER: »Kontrollturm an alle: Das Paket meldet sich selbst. Folgt dem Signal, nicht dem Gesicht.«', 8);
    else this.say('DATENSPLITTER: »Lieferung 7-113. Absender gelöscht. Empfänger: seit elf Jahren tot.«', 8);
  }

  private pickups() {
    if (this.near(L.shard.x, L.shard.y, 0.6)) this.take('shard');
    if (this.near(L.chip.x, L.chip.y, 0.6)) this.take('chip');
    if (this.near(H.shard.x, H.shard.y, 0.6)) this.take('shard2');
    if (this.near(K.shard.x, K.shard.y, 0.6)) this.take('shard3');
    if (this.near(K.servos.x, K.servos.y, 0.7)) this.take('servos');
    if (this.near(D.skin.x, D.skin.y, 0.7)) this.take('skin');
    if (this.near(D.shard.x, D.shard.y, 0.6)) this.take('shard4');
  }

  private force(kind: 'door' | 'locker' | 'hatch' | 'vault', time: number, face: 1 | -1) {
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
    const doorX = (L.wall.x0 + L.wall.x1) / 2, hatchX = (H.hatch.x0 + H.hatch.x1) / 2, vaultX = (C.vault.x0 + C.vault.x1) / 2, dock = DOCKS.find(q => this.near(q.x, q.y, 1)), gate = GATES.find(g => this.near(g.x - 2.8, g.y, 0.9));
    const way = (x: number, y: number, r: number, text: string, top: number, go: () => void) => {
      if (!this.near(x, y, r)) return false;
      this.prompt = { text, ok: true, x, y: y + top };
      if (use) go();
      return true;
    };
    if (dock !== undefined) {
      this.prompt = { text: 'Implantate wechseln', ok: true, x: dock.x, y: dock.y + 2.75 };
      if (use) { this.docked = true; p.low = p.sneak = p.cloaked = false; p.set('use'); p.events.push('dock'); this.cyber.energy = this.cyber.energyMax; this.checkpoint = { ...dock }; }
    } else if (this.doorOpen < 1 && this.near(doorX, 0, 1.2)) {
      this.prompt = { text: arm ? 'Tor aufstemmen' : 'Tor klemmt: Kraftarm nötig', ok: arm, x: p.x, y: 2.25 };
      if (use) this.force('door', 1.9, p.x < doorX ? 1 : -1);
    } else if (this.lockerOpen < 1 && this.near(L.locker.x, L.locker.y, 0.9)) {
      this.prompt = { text: arm ? 'Spind aufreißen' : 'Verschweißt: Kraftarm nötig', ok: arm, x: L.locker.x, y: L.locker.y + 2.45 };
      if (use) this.force('locker', 1.2, p.x <= L.locker.x ? 1 : -1);
    } else if (this.hatchOpen < 1 && this.near(hatchX, 0, 2.7)) {
      this.prompt = { text: arm ? 'Lastentor aufstemmen' : 'Lastentor klemmt: Kraftarm nötig', ok: arm, x: p.x, y: 2.25 };
      if (use) this.force('hatch', 1.9, p.x < hatchX ? 1 : -1);
    } else if (this.vaultOpen < 1 && this.near(vaultX, 0, 1.8)) {
      // Von innen geht sie immer auf, sonst säße man nach einem Sturz aus dem Gang fest
      const inside = p.x > vaultX, ok = arm || inside;
      this.prompt = { text: inside ? 'Panzertür entriegeln' : ok ? 'Panzertür aufstemmen' : 'Panzertür: Kraftarm nötig', ok, x: p.x, y: 2.25 };
      if (use) { if (inside) p.startForce('vault', 0.9, -1); else this.force('vault', 1.9, 1); }
    } else if (gate && !p.cloaked && p.x < gate.x - 2) {
      const ok = this.cyber.has('skin');
      this.prompt = { text: ok ? 'Tarnhaut einschalten' : this.cyber.owned.has('skin') ? 'Lichtschranken: Tarnhaut einbauen' : 'Lichtschranken: Tarnhaut nötig', ok, x: gate.x - 2, y: gate.y + 2.9, btn: 'cloak' };
    } else if (way(L.exit, 0, 0.9, 'Aufzug nach oben', 2.9, () => this.go('toHalle'))
      || way(H.lift, 0, 0.9, 'Aufzug zur Wachzone', 2.9, () => this.go('toZone'))
      || way(K.right - 0.7, K.down.c.y, 0.9, 'In die Halle klettern', 2.3, () => this.go('hatchUp'))
      || way(K.up.x1 - 0.5, K.up.b.y, 0.9, this.open.has('grate') ? 'In den Hof klettern' : 'Gitter aufstoßen', 2.3, () => { this.unlock('grate'); this.go('shaftUp'); })
      || way(H.roof, H.ledge.y, 0.9, 'Auf die Dächer', 2.9, () => this.go('toRoof'))
      || way(D.door, 0, 0.9, 'Zurück in die Halle', 2.9, () => this.go('offRoof'))
      || way(C.door, 0, 0.9, 'Zurück in die Halle', 2.9, () => this.go('offTower'))
      || way(C.goal.x, C.goal.y, 1, 'Mit dem Paket ans Pult', 2.5, () => { this.done = true; p.events.push('exit'); })
      || way(D.chute, 4.4, 0.9, 'Materialschacht hinunter', 2.7, () => this.go('chute'))) {
      // erledigt
    }
  }

  toggle(id: ImplantId) {
    if (!this.cyber.owned.has(id)) return { r: 'load' as const, name: IMPLANTS[id].name };
    const r = this.cyber.toggle(id);
    return { r, name: IMPLANTS[id].name };
  }
  undock() { this.docked = false; this.player.set('ground'); this.player.safe = { ...this.checkpoint }; }
}
