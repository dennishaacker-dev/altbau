import { Cyberware, IMPLANTS, type ImplantId } from './cyberware';
import { L, makeSolids } from './level';
import { Player, type GameEvent, type Intent } from './player';

export type Find = 'shard' | 'chip' | 'core';
export interface Prompt { text: string; ok: boolean; x: number; y: number }

export const DT = 1 / 120;

/** Komplette Spiellogik ohne Grafik, damit sie sich in Node testen lässt. */
export class Game {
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

    p.step(DT, i);
    if (p.y < -7) p.set('gone');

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
    if (p.state !== 'ground' || p.low) return;
    const doorX = (L.wall.x0 + L.wall.x1) / 2;
    if (this.near(L.dock, 0, 1)) {
      this.prompt = { text: 'Implantate wechseln', ok: true, x: L.dock, y: 2.75 };
      if (use) { this.docked = true; p.set('use'); p.events.push('dock'); this.cyber.energy = this.cyber.energyMax; }
    } else if (this.doorOpen < 1 && this.near(doorX, 0, 1.2)) {
      this.prompt = { text: arm ? 'Tor aufstemmen' : 'Tor klemmt: Kraftarm nötig', ok: arm, x: p.x, y: 2.25 };
      if (use) this.force('door', 1.9, p.x < doorX ? 1 : -1);
    } else if (this.lockerOpen < 1 && this.near(L.locker.x, L.locker.y, 0.9)) {
      this.prompt = { text: arm ? 'Spind aufreißen' : 'Verschweißt: Kraftarm nötig', ok: arm, x: L.locker.x, y: L.locker.y + 2.45 };
      if (use) this.force('locker', 1.2, p.x <= L.locker.x ? 1 : -1);
    } else if (this.near(L.exit, 0, 0.9)) {
      this.prompt = { text: 'Aufzug nehmen', ok: true, x: L.exit, y: 2.9 };
      if (use) { this.done = true; p.events.push('exit'); }
    }
  }

  toggle(id: ImplantId) {
    const r = this.cyber.toggle(id);
    return { r, name: IMPLANTS[id].name };
  }
  undock() { this.docked = false; this.player.set('ground'); }
}
