/** Ein Rechenschritt */
export const DT = 1 / 120;
export type State =
  | 'ground' | 'air' | 'roll' | 'hang' | 'climb' | 'land' | 'force' | 'use' | 'ride' | 'gone'
  | 'cover' | 'melee' | 'hurt' | 'dead';
export type Move = 'jab' | 'cross' | 'kick' | 'heavy' | 'takedown' | 'baton' | 'bash' | 'rush';
/** Sturmangriff mit Schild: bis `wind` ausholen, bis `stop` rennen, bis `end` taumeln */
export const RUSH = { wind: 0.6, stop: 1.4, end: 2.3, v: 8.5 };

/** Alles, was die Darstellung von einer Figur wissen muss. Gilt für Spieler und Wachen. */
export interface Actor {
  x: number; y: number; prevX: number; prevY: number;
  vx: number; vy: number;
  /** Tiefe im Bild: 0 = Spielebene, negativ = an der Rückwand */ z: number;
  face: 1 | -1;
  state: State; t: number;
  low: boolean; /** geduckt unter niedriger Decke */ tight: boolean; travel: number; servoT: number;
  ledge: { x: number; y: number };
  forceTime: number; forceKind: string;
  grounded: boolean;
  /** Haltung während einer Fahrt zwischen den Räumen */ ride?: 'walk' | 'stand' | 'ladder' | 'fall'; /** geht nach hinten (1) oder nach vorn (-1) */ deep?: number;
  aiming: boolean; aimA: number; shotT: number;
  move: Move; moveTime: number; hitT: number;
}
