/** Kollisionswelt in Metern. x nach rechts, y nach oben, Spielebene bei z = 0. */
export interface Solid {
  id: string;
  x0: number; y0: number; x1: number; y1: number;
  /** false: Kante kann nicht gegriffen werden. */
  grab?: boolean;
  off?: boolean;
}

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
  exit: 33.8,
  left: -20, right: 37,
};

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
    { id: 'catwalk', x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y },
  ];
}
