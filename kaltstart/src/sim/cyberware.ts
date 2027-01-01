export type ImplantId = 'legs' | 'arm' | 'skin';
export type SlotId = 'kopf' | 'arme' | 'torso' | 'beine';

export interface Implant {
  id: ImplantId;
  name: string;
  slot: SlotId;
  /** Dauerhafte Belastung des Nervensystems, solange das Modul eingesetzt ist. */
  load: number;
  /** Energie pro Einsatz. */
  cost: number;
  text: string;
  use: string;
}

export const IMPLANTS: Record<ImplantId, Implant> = {
  legs: {
    id: 'legs', name: 'Beinservos', slot: 'beine', load: 2, cost: 1,
    text: 'Hydraulische Sprungverstärker. Erreicht hohe Stege und macht Rollen zum Hechtsprung.',
    use: 'Sprung oder Rolle gedrückt halten (1 Energie)',
  },
  arm: {
    id: 'arm', name: 'Kraftarm', slot: 'arme', load: 2, cost: 2,
    text: 'Industrieller Lastarm. Stemmt Rolltore auf und zertrümmert Schilde.',
    use: 'Tore aufstemmen (2 Energie), Schlag gedrückt halten (1 Energie)',
  },
  skin: {
    id: 'skin', name: 'Tarnhaut', slot: 'torso', load: 2, cost: 1,
    text: 'Lichtbrechende Hautschicht. Wachen und Lichtschranken sehen hindurch, solange die Energie reicht.',
    use: 'Ein- und ausschalten, zieht laufend Energie. Schüsse, Schläge und Treffer beenden sie',
  },
};

export const SLOTS: { id: SlotId; name: string }[] = [
  { id: 'kopf', name: 'Kopf' },
  { id: 'arme', name: 'Arme' },
  { id: 'torso', name: 'Torso' },
  { id: 'beine', name: 'Beine' },
];

/** Zwei Grenzen: `capacity` (was gleichzeitig eingebaut sein darf) und `energy` (wie oft man es nutzt). */
export class Cyberware {
  capacity = 3;
  energyMax = 3;
  energy = 3;
  /** Gefundene Module; nur die lassen sich einbauen */
  owned = new Set<ImplantId>(['arm']);
  installed = new Set<ImplantId>();

  get load() {
    let sum = 0;
    for (const id of this.installed) sum += IMPLANTS[id].load;
    return sum;
  }

  has(id: ImplantId) { return this.installed.has(id); }

  /** Baut ein Modul ein oder aus. Gibt bei Ablehnung den Grund zurück. */
  toggle(id: ImplantId): 'in' | 'out' | 'slot' | 'load' {
    if (this.installed.delete(id)) return 'out';
    const imp = IMPLANTS[id];
    for (const other of this.installed) if (IMPLANTS[other].slot === imp.slot) return 'slot';
    if (this.load + imp.load > this.capacity) return 'load';
    this.installed.add(id);
    return 'in';
  }

  /** Dauerverbrauch. Gibt false zurück, wenn nichts mehr da ist */
  drain(amount: number) { this.energy = Math.max(0, this.energy - amount); return this.energy > 0; }

  canUse(id: ImplantId) { return this.has(id) && this.energy >= IMPLANTS[id].cost; }

  /** `cost` überschreibt den Standardpreis, etwa für den schweren Schlag */
  spend(id: ImplantId, cost = IMPLANTS[id].cost) {
    if (!this.has(id) || this.energy < cost) return false;
    this.energy -= cost;
    return true;
  }

  recharge(dt: number) { this.energy = Math.min(this.energyMax, this.energy + dt * 0.55); }
}
