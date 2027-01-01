export type ImplantId = 'legs' | 'arm';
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
    text: 'Hydraulische Sprungverstärker. Erreicht Stege und Schächte, die sonst zu hoch liegen.',
    use: 'Sprung gedrückt halten',
  },
  arm: {
    id: 'arm', name: 'Kraftarm', slot: 'arme', load: 2, cost: 2,
    text: 'Industrieller Lastarm. Stemmt Rolltore auf und reißt verschweißte Türen heraus.',
    use: 'An Toren und Spinden einsetzen',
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

  canUse(id: ImplantId) { return this.has(id) && this.energy >= IMPLANTS[id].cost; }

  spend(id: ImplantId) {
    if (!this.canUse(id)) return false;
    this.energy -= IMPLANTS[id].cost;
    return true;
  }

  recharge(dt: number) { this.energy = Math.min(this.energyMax, this.energy + dt * 0.55); }
}
