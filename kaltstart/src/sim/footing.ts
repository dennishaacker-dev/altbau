import type { Solid } from './level';

export interface Footing { y: number; x0: number; x1: number }

/** Boden unter einem Punkt: Höhe und wie weit er nach beiden Seiten eben weitergeht */
export function footing(solids: Solid[], x: number, y: number, reach = 4): Footing | null {
  let top: Solid | null = null;
  for (const s of solids) if (!s.off && x > s.x0 && x < s.x1 && s.y1 <= y + 0.12 && s.y1 > y - reach && (!top || s.y1 > top.y1)) top = s;
  if (!top) return null;
  let { x0, x1 } = top; const h = top.y1;
  for (let more = true; more;) {
    more = false;
    for (const s of solids) if (!s.off && Math.abs(s.y1 - h) < 0.01 && s.x0 < x1 + 0.01 && s.x1 > x0 - 0.01 && (s.x0 < x0 || s.x1 > x1)) { x0 = Math.min(x0, s.x0); x1 = Math.max(x1, s.x1); more = true; }
  }
  return { y: h, x0, x1 };
}
