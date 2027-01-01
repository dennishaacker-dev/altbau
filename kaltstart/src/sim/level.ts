import type { GuardSpec } from './guard';

/** Kollisionswelt in Metern. x nach rechts, y nach oben, Spielebene bei z = 0. */
export interface Solid {
  id: string;
  x0: number; y0: number; x1: number; y1: number;
  /** false: Kante kann nicht gegriffen werden. */
  grab?: boolean;
  off?: boolean;
}

/** Wand direkt am Weg: überall davor kann man in Deckung gehen. `doors`: Türen zur Zierde */
export interface Wall { x0: number; x1: number; y: number; h: number; look: 'brick' | 'panel' | 'warm' | 'corr' | 'cold' | 'machine' | 'cargo'; doors?: number[] }

export const L = {
  start: { x: -17.5, y: 0 },
  pit: { x0: 8.8, x1: 12.2 },
  crate: { x0: -12.2, x1: -10.9, h: 1.05 },
  duct: { x0: -7, x1: -3.6, y0: 1.1, y1: 2.35 },
  container: { x0: 0, x1: 4.8, h: 2.6 },
  dock: 14.6,
  wall: { x0: 19, x1: 20, door: 2.8 },
  catwalk: { x0: 18.1, x1: 28, y0: 4.9, y: 5.2 },
  shard: { x: 21.6, y: 5.2 },
  locker: { x: 25, y: 5.2 },
  chip: { x: 25.4, y: 0 },
  // Wachzone
  zone: 38.5,
  cover: { x0: 41, x1: 42.3, h: 1.05 },
  ramp: { x0: 50.5, x1: 57, y0: 1.1, h: 2.6 },
  gantry: { x0: 42.7, x1: 58.2, y0: 6.1, y: 6.4 },
  cover2: { x0: 62.4, x1: 63.7, h: 1.05 },
  /** Die Lücken dazwischen sind Absicht: dort sieht man die Stadt und ist ungeschützt */
  walls: [
    { x0: -19.9, x1: -14.9, y: 0, h: 3, look: 'brick', doors: [-17.9] },
    { x0: -10.7, x1: -7.2, y: 0, h: 2.3, look: 'corr' },
    { x0: -3.4, x1: -0.2, y: 0, h: 2.8, look: 'warm' },
    { x0: 5, x1: 8.6, y: 0, h: 3, look: 'corr', doors: [6.4] },
    { x0: 16.3, x1: 18.9, y: 0, h: 2.9, look: 'panel' },
    { x0: 20.1, x1: 24.8, y: 0, h: 2.8, look: 'machine' },
    { x0: 26.1, x1: 27.9, y: 0, h: 2.8, look: 'cold' },
    { x0: 20.3, x1: 23.4, y: 5.2, h: 2.9, look: 'cold' },
    { x0: 28.8, x1: 37.2, y: 0, h: 3, look: 'panel', doors: [33] },
    { x0: 38.8, x1: 42.9, y: 0, h: 2.9, look: 'brick', doors: [39.9] },
    { x0: 45.2, x1: 50.2, y: 0, h: 2.7, look: 'cargo' },
    { x0: 51, x1: 56.6, y: 2.6, h: 2.9, look: 'cold', doors: [52.4] },
    { x0: 57.5, x1: 63.9, y: 0, h: 3, look: 'cold', doors: [60] },
    { x0: 64.5, x1: 70, y: 0, h: 3, look: 'warm', doors: [68.4] },
  ] as Wall[],
  exit: 71.5,
  left: -20, right: 75,
};

export const GUARDS: GuardSpec[] = [
  { kind: 'gun', a: 43.9, b: 49.2, lo: 42.7, hi: 50.1, y: 0 },
  { kind: 'gun', a: 51.6, b: 56, lo: 50.9, hi: 56.6, y: L.ramp.h },
  { kind: 'shield', a: 64.8, b: 69.5, lo: 64.05, hi: 70, y: 0 },
];

/** Wand hinter dieser Stelle, an die man sich drücken kann */
export const wallAt = (x: number, y: number) => L.walls.find(w => x > w.x0 + 0.25 && x < w.x1 - 0.25 && Math.abs(w.y - y) < 0.1);

export function makeSolids(): Solid[] {
  const c = L.crate, d = L.duct, k = L.container, w = L.wall, s = L.catwalk;
  return [
    { id: 'floorA', x0: L.left - 4, y0: -12, x1: L.pit.x0, y1: 0 },
    { id: 'floorB', x0: L.pit.x1, y0: -12, x1: L.right + 4, y1: 0 },
    { id: 'boundL', x0: L.left - 2, y0: 0, x1: L.left, y1: 30, grab: false },
    { id: 'boundR', x0: L.right, y0: 0, x1: L.right + 2, y1: 30, grab: false },
    { id: 'crate', x0: c.x0, y0: 0, x1: c.x1, y1: c.h },
    { id: 'duct', x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1 },
    { id: 'container', x0: k.x0, y0: 0, x1: k.x1, y1: k.h },
    { id: 'shutter', x0: w.x0 + 0.25, y0: 0, x1: w.x1 - 0.25, y1: w.door, grab: false },
    { id: 'lintel', x0: w.x0, y0: w.door, x1: w.x1, y1: s.y0, grab: false },
    { id: 'cover', x0: L.cover.x0, y0: 0, x1: L.cover.x1, y1: L.cover.h },
    { id: 'ramp', x0: L.ramp.x0, y0: L.ramp.y0, x1: L.ramp.x1, y1: L.ramp.h },
    { id: 'gantry', x0: L.gantry.x0, y0: L.gantry.y0, x1: L.gantry.x1, y1: L.gantry.y },
    { id: 'cover2', x0: L.cover2.x0, y0: 0, x1: L.cover2.x1, y1: L.cover2.h },
    { id: 'catwalk', x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y },
  ];
}
