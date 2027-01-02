import { expect, test } from 'vitest';
import { footing } from '../src/sim/footing';
import { makeSolids, L } from '../src/sim/level';

const S = [{ id: 'a', x0: 0, y0: -1, x1: 4, y1: 0 }, { id: 'b', x0: 4, y0: -1, x1: 8, y1: 0 }, { id: 'c', x0: 2, y0: 1, x1: 3, y1: 2 }];
test('findet den höchsten Boden unter den Füßen', () => { expect(footing(S, 2.5, 2.5)!.y).toBe(2); expect(footing(S, 2.5, 1.5)!.y).toBe(0); });
test('verbindet ebene Nachbarn und endet an der Kante', () => { expect(footing(S, 1, 0)).toEqual({ y: 0, x0: 0, x1: 8 }); expect(footing(S, 2.5, 2)).toMatchObject({ x0: 2, x1: 3 }); });
test('kein Boden: über dem Abgrund und zu hoch darüber', () => { expect(footing(S, 9, 0)).toBeNull(); expect(footing(S, 1, 9)).toBeNull(); });
test('ausgeschaltete Böden zählen nicht', () => { expect(footing([{ ...S[0], off: true }], 1, 0)).toBeNull(); });
test('am Start steht die Figur auf Boden', () => { expect(footing(makeSolids(), L.start.x, L.start.y)!.y).toBeCloseTo(L.start.y); });
