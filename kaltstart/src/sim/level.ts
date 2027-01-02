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
  /** Gitter im Schacht: lässt sich nur vom Kühltunnel aus öffnen */
  grate: -2.6,
};

/** Umschlaghalle: liegt in derselben Welt weit rechts, damit alle Systeme ohne Sonderfälle laufen */
export const H = {
  left: 120, right: 160, lift: 123, dock: 128.6,
  hatch: { x0: 134, x1: 137 },
  box: { x0: 140, x1: 145, h: 2.6 },
  hang: { x0: 147, x1: 152, y0: 3.2, y: 5.8 },
  walk: { x0: 136, x1: 145, y0: 8.7, y: 9 },
  ledge: { x0: 120, x1: 133.4, y0: 13.5, y: 13.9 },
  roof: 122.6, shard: { x: 136.9, y: 9 },
  gate: 155.6, /** Aufzug im Gang dahinter */ cage: 158.3,
};
/** Kühltunnel: man kommt rechts herunter und steigt links wieder auf */
export const K = {
  left: 202, right: 252, top: 3.4,
  /** Rechter Schacht: Stufen, die ohne Implantat gehen */
  down: { x0: 248, a: { x0: 250.8, y: 3 }, b: { x1: 249.2, y: 6.1 }, c: { x0: 250.6, y: 9.2 } },
  /** Linker Schacht: Abstände von 4,9 m schaffen nur die Beinservos */
  up: { x1: 205.6, a: { x1: 203.2, y: 4.9 }, b: { x0: 204.6, y: 9.8 } },
  crawl: { x0: 227, x1: 231.5, y: 1.1 },
  crate: { x0: 245, x1: 246.2, h: 1.05 },
  servos: { x: 213.4, y: 0 }, dock: 209.4, shard: { x: 232.6, y: 0 },
};
L.walls.push(
  { x0: 124.9, x1: 127, y: 0, h: 3, look: 'panel' },
  { x0: 137.3, x1: 139.9, y: 0, h: 2.9, look: 'cold' },
  { x0: 145.4, x1: 153.4, y: 0, h: 2.9, look: 'cargo' },
  { x0: 137.9, x1: 143.2, y: 9, h: 2.8, look: 'warm', doors: [140.5] },
  { x0: 123.8, x1: 132.6, y: 13.9, h: 2.8, look: 'cold' },
  { x0: 238, x1: 242.4, y: 0, h: 2.9, look: 'machine' },
  { x0: 217.2, x1: 219.8, y: 0, h: 2.8, look: 'cold' },
  { x0: 222.2, x1: 226.4, y: 0, h: 2.8, look: 'corr', doors: [224.2] },
);

/** Dächer: Häuser mit Lücken. `blocks`: von, bis, Dachhöhe */
export const D = {
  left: 300, right: 383,
  blocks: [[300, 311, 0], [314.2, 323, 1.2], [328.6, 337, 0.6], [337, 350, 5.4], [355.4, 383, 4.4]] as [number, number, number][],
  door: 302.2,
  vent: { x0: 316.6, x1: 317.8, y: 1.2, h: 1.05 }, vent2: { x0: 339.3, x1: 340.5, y: 5.4, h: 1.05 },
  sign: { x0: 329.9, x1: 332.3, y0: 4.9, y: 5.2 }, perch: { x0: 343.8, x1: 347.4, y: 8 },
  /** Ab hier steht man im Hochhaus: Decke, kein Wind */
  house: 363, ceil: 7.6,
  skin: { x: 364.8, y: 4.4 }, dock: 368, gate: 374, chute: 381.6, shard: { x: 331, y: 5.2 },
  /** Kontrollpunkt auf halbem Weg */
  half: { x: 337.9, y: 5.4 },
};
L.walls.push(
  { x0: 304.4, x1: 308.8, y: 0, h: 2.8, look: 'brick', doors: [306.6] },
  { x0: 318.4, x1: 322.6, y: 1.2, h: 2.7, look: 'cold' },
  { x0: 333, x1: 336.6, y: 0.6, h: 2.8, look: 'panel' },
  { x0: 340.7, x1: 343.6, y: 5.4, h: 2.6, look: 'warm' },
  { x0: 344.1, x1: 347.1, y: 8, h: 2.7, look: 'corr' },
  { x0: 356.2, x1: 361.8, y: 4.4, h: 2.9, look: 'panel', doors: [359] },
  { x0: 375.6, x1: 379.9, y: 4.4, h: 2.7, look: 'machine' },
);
/** Kontrollturm: unten die Panzertür (Kraftarm) und das Duo, oben der Wartungsgang (Beinservos). Am Schacht rechts treffen sich beide Wege */
export const C = {
  left: 400, right: 462, door: 402.2,
  vault: { x0: 413.6, x1: 414.4, h: 2.8 },
  /** Absatz im Foyer: zu hoch ohne Servos */
  step: { x0: 405, x1: 408.3, y: 5.2 },
  /** Wartungsgang mit Lücke; wer hineinfällt, landet beim Duo */
  duct: { y: 10.2, a: [410, 417], b: [422.6, 437] },
  cover: { x0: 416, x1: 417.3, h: 1.05 }, deck: { x0: 424, x1: 427.6, y: 2.9 },
  /** Schacht: Stufen, die ohne Implantat gehen */
  s1: { x0: 438.5, y: 3 }, s2: { x0: 434, x1: 436.9, y: 6.1 }, s3: { x0: 438.5, y: 9.2 },
  top: { x0: 441, y: 12.4 }, ceil: 17.6, goal: { x: 455, y: 12.4 },
  half: { x: 439.8, y: 9.2 },
};
L.walls.push(
  { x0: 404.6, x1: 411.8, y: 0, h: 3, look: 'panel', doors: [408.2] },
  { x0: 418.4, x1: 423.4, y: 0, h: 2.8, look: 'machine' },
  { x0: 428.4, x1: 433.6, y: 0, h: 2.9, look: 'cold', doors: [431] },
  { x0: 411, x1: 416.4, y: 10.2, h: 2.8, look: 'cold' },
  { x0: 424, x1: 430.6, y: 10.2, h: 2.8, look: 'warm', doors: [427.4] },
);
/** Böen von rechts: 1 = volle Kraft. Davor kündigen sie sich 0,9 s lang an */
export function windAt(t: number) {
  const c = t % 7;
  return c < 2.3 ? Math.min(1, c / 0.25, (2.3 - c) / 0.25) : c > 6.1 ? 0.25 * (c - 6.1) / 0.9 : 0;
}
/** Lichtschranken: Strahlen auf den 2 m vor `x`. Wer sichtbar hineinläuft, löst das Schott aus */
export const GATES = [{ id: 'hGate', x: H.gate, y: 0 }, { id: 'dGate', x: D.gate, y: 4.4 }];

export type RoomId = 'hof' | 'halle' | 'tunnel' | 'dach' | 'turm';
export const ROOMS: Record<RoomId, { name: string; left: number; right: number; hint: string }> = {
  hof: { name: 'Wartungshof', left: L.left, right: L.right, hint: '' },
  halle: { name: 'Umschlaghalle', left: H.left, right: H.right, hint: 'UMSCHLAGHALLE. Drei Ausgänge: das Lastentor im Boden, der Sims hoch oben und der Gang mit den Lichtschranken.' },
  tunnel: { name: 'Kühltunnel', left: K.left, right: K.right, hint: 'KÜHLTUNNEL. Der Dampf kommt im Takt. Warte ihn ab oder rolle hindurch.' },
  dach: { name: 'Dächer', left: D.left, right: D.right, hint: 'DÄCHER. Böen drücken dich im Sprung zurück. Der Schnee verrät sie: Warte, bis er wieder ruhig fällt.' },
  turm: { name: 'Kontrollturm', left: C.left, right: C.right, hint: 'KONTROLLTURM. Zwei Wege nach oben: durch die Panzertür oder über den Wartungsgang unter der Decke.' },
};
export const roomAt = (x: number): RoomId => (x < 100 ? 'hof' : x < 180 ? 'halle' : x < 280 ? 'tunnel' : x < 391 ? 'dach' : 'turm');
export const DOCKS = [{ x: L.dock, y: 0 }, { x: H.dock, y: 0 }, { x: K.dock, y: 0 }, { x: D.dock, y: 4.4 }];

/** Ankunft: gehend, aus einem Schacht kletternd (x = Kante) oder fallend */
export interface Arrival { x: number; y: number; how: 'walk' | 'climb' | 'fall'; face: 1 | -1; /** Boden unter einem Fall */ land?: number }
export const WAYS = {
  toHalle: { x: H.lift, y: 0, how: 'walk', face: 1 },
  toZone: { x: L.exit, y: 0, how: 'walk', face: -1 },
  hatchDown: { x: 249.9, y: 10.6, how: 'fall', face: -1 },
  hatchUp: { x: H.hatch.x1, y: 0, how: 'climb', face: 1 },
  shaftUp: { x: L.pit.x1, y: 0, how: 'climb', face: 1 },
  shaftDown: { x: 203.9, y: 11, how: 'fall', face: 1 },
  toRoof: { x: D.door, y: 0, how: 'walk', face: 1 },
  offRoof: { x: H.roof, y: H.ledge.y, how: 'walk', face: 1 },
  chute: { x: 149.5, y: 12, how: 'fall', face: 1, land: H.hang.y },
  toTower: { x: C.door + 0.8, y: 0, how: 'walk', face: 1 },
  offTower: { x: H.gate - 3.2, y: 0, how: 'walk', face: -1 },
} satisfies Record<string, Arrival>;
export type WayId = keyof typeof WAYS;

/** Dampfdüsen: `on` Sekunden Dampf, `off` Sekunden Pause */
export interface Steam { x: number; on: number; off: number; phase: number }
export const STEAM: Steam[] = [
  { x: 243.6, on: 1.3, off: 2, phase: 0 },
  { x: 236.6, on: 1.3, off: 1.8, phase: 0 }, { x: 234.4, on: 1.3, off: 1.8, phase: 1.55 },
  { x: 229.2, on: 1.1, off: 3.2, phase: 0 },
];
/** 0 = aus, 0 bis 0,3 = kündigt sich an, 1 = heiß */
export function steamAt(s: Steam, t: number) {
  const c = (t + s.phase) % (s.on + s.off);
  return c < s.on ? 1 : Math.max(0, 0.3 * (1 - (s.on + s.off - c) / 0.6));
}

/** Für die Darstellung: Sekunden seit dem Ausstoß (-1 = gerade keiner) und seit seinem Ende */
export function steamAge(s: Steam, t: number): [on: number, off: number] { const c = (t + s.phase) % (s.on + s.off); return c < s.on ? [c, 0] : [-1, c - s.on]; }

export const GUARDS: GuardSpec[] = [
  { kind: 'gun', a: 43.9, b: 49.2, lo: 42.7, hi: 50.1, y: 0 },
  { kind: 'gun', a: 51.6, b: 56, lo: 50.9, hi: 56.6, y: L.ramp.h },
  { kind: 'shield', a: 64.8, b: 69.5, lo: 64.05, hi: 70, y: 0 },
  { kind: 'gun', a: 146.6, b: 152.4, lo: 145.4, hi: 153.2, y: 0 },
  { kind: 'gun', a: 138, b: 142.6, lo: 136.5, hi: 144.5, y: H.walk.y },
  { kind: 'shield', a: 217.6, b: 224.6, lo: 216.4, hi: 226.4, y: 0 },
  { kind: 'gun', a: 319, b: 322.2, lo: 318.3, hi: 322.6, y: 1.2 },
  { kind: 'gun', a: 341.3, b: 343.2, lo: 340.9, hi: 343.4, y: 5.4 },
  { kind: 'gun', a: 344.4, b: 346.8, lo: 344.1, hi: 347.1, y: D.perch.y },
  { kind: 'shield', a: 357, b: 361.4, lo: 356.2, hi: 362, y: 4.4 },
  { kind: 'gun', a: 377.2, b: 380.2, lo: 376.6, hi: 380.6, y: 4.4, sight: 4.5 },
  // Duo: gehen gemeinsam Streife, der Schütze hält sich im Kampf hinter dem Schild
  { kind: 'shield', a: 421.8, b: 431.6, lo: 417.9, hi: 433.6, y: 0, mate: 12 },
  { kind: 'gun', a: 420, b: 429.8, lo: 417.9, hi: 433.6, y: 0, mate: 11 },
  { kind: 'gun', a: 425, b: 430, lo: 423.2, hi: 433, y: C.duct.y },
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
    { id: 'grate', x0: L.pit.x0, y0: L.grate - 0.3, x1: L.pit.x1, y1: L.grate },
    // Umschlaghalle
    { id: 'hFloorA', x0: H.left - 4, y0: -12, x1: H.hatch.x0, y1: 0 },
    { id: 'hFloorB', x0: H.hatch.x1, y0: -12, x1: H.right + 4, y1: 0 },
    { id: 'hatch', x0: H.hatch.x0, y0: -0.3, x1: H.hatch.x1, y1: 0 },
    { id: 'hBoundL', x0: H.left - 2, y0: 0, x1: H.left, y1: 30, grab: false },
    { id: 'hGate', x0: H.gate, y0: 0, x1: H.gate + 0.4, y1: 3, grab: false, off: true },
    { id: 'hLintel', x0: H.gate, y0: 3, x1: H.right, y1: 30, grab: false },
    { id: 'hBoundR', x0: H.right, y0: 0, x1: H.right + 2, y1: 30, grab: false },
    { id: 'hBox', x0: H.box.x0, y0: 0, x1: H.box.x1, y1: H.box.h },
    { id: 'hHang', x0: H.hang.x0, y0: H.hang.y0, x1: H.hang.x1, y1: H.hang.y },
    { id: 'hWalk', x0: H.walk.x0, y0: H.walk.y0, x1: H.walk.x1, y1: H.walk.y },
    { id: 'hLedge', x0: H.ledge.x0, y0: H.ledge.y0, x1: H.ledge.x1, y1: H.ledge.y },
    // Dächer
    ...D.blocks.map(([x0, x1, y], i): Solid => ({ id: `roof${i}`, x0, y0: -20, x1, y1: y })),
    { id: 'dBoundL', x0: D.left - 2, y0: -20, x1: D.left, y1: 30, grab: false },
    { id: 'dBoundR', x0: D.right, y0: -20, x1: D.right + 2, y1: 30, grab: false },
    { id: 'dHouse', x0: D.house, y0: D.ceil, x1: D.right, y1: 40, grab: false },
    { id: 'dGate', x0: D.gate, y0: 4.4, x1: D.gate + 0.4, y1: D.ceil, grab: false, off: true },
    ...[D.vent, D.vent2].map((v, i): Solid => ({ id: `dVent${i}`, x0: v.x0, y0: v.y, x1: v.x1, y1: v.y + v.h })),
    { id: 'dSign', x0: D.sign.x0, y0: D.sign.y0, x1: D.sign.x1, y1: D.sign.y },
    { id: 'dPerch', x0: D.perch.x0, y0: 5.4, x1: D.perch.x1, y1: D.perch.y },
    // Kontrollturm
    { id: 'cFloor', x0: C.left - 2, y0: -12, x1: C.top.x0, y1: 0 },
    { id: 'cBoundL', x0: C.left - 2, y0: 0, x1: C.left, y1: 20, grab: false },
    { id: 'cBoundR', x0: C.right, y0: 0, x1: C.right + 2, y1: 20, grab: false },
    { id: 'cCeil', x0: C.left, y0: C.ceil, x1: C.right, y1: 22, grab: false },
    { id: 'vault', x0: C.vault.x0 + 0.15, y0: 0, x1: C.vault.x1 - 0.15, y1: C.vault.h, grab: false },
    { id: 'cLintel', x0: C.vault.x0, y0: C.vault.h, x1: C.vault.x1, y1: C.duct.y - 0.4, grab: false },
    { id: 'cStep', x0: C.step.x0, y0: C.step.y - 0.4, x1: C.step.x1, y1: C.step.y },
    ...[C.duct.a, C.duct.b].map(([x0, x1], i): Solid => ({ id: `cDuct${i}`, x0, y0: C.duct.y - 0.4, x1, y1: C.duct.y })),
    { id: 'cCover', x0: C.cover.x0, y0: 0, x1: C.cover.x1, y1: C.cover.h },
    { id: 'cDeck', x0: C.deck.x0, y0: C.deck.y - 0.3, x1: C.deck.x1, y1: C.deck.y },
    { id: 'cS1', x0: C.s1.x0, y0: 0, x1: C.top.x0, y1: C.s1.y },
    { id: 'cS2', x0: C.s2.x0, y0: C.s2.y - 0.4, x1: C.s2.x1, y1: C.s2.y },
    { id: 'cS3', x0: C.s3.x0, y0: C.s3.y - 0.4, x1: C.top.x0, y1: C.s3.y },
    { id: 'cTop', x0: C.top.x0, y0: -12, x1: C.right, y1: C.top.y },
    // Kühltunnel
    { id: 'kFloor', x0: K.left - 2, y0: -12, x1: K.right + 2, y1: 0 },
    { id: 'kBoundL', x0: K.left - 2, y0: 0, x1: K.left, y1: 20, grab: false },
    { id: 'kBoundR', x0: K.right, y0: 0, x1: K.right + 2, y1: 20, grab: false },
    { id: 'kRock', x0: K.up.x1, y0: K.top, x1: K.down.x0, y1: 20, grab: false },
    { id: 'kRoof', x0: K.left, y0: 14, x1: K.right, y1: 20, grab: false },
    { id: 'kCrawl', x0: K.crawl.x0, y0: K.crawl.y, x1: K.crawl.x1, y1: K.top, grab: false },
    { id: 'kCrate', x0: K.crate.x0, y0: 0, x1: K.crate.x1, y1: K.crate.h },
    { id: 'kDa', x0: K.down.a.x0, y0: 0, x1: K.right, y1: K.down.a.y },
    { id: 'kDb', x0: K.down.x0, y0: K.down.b.y - 0.4, x1: K.down.b.x1, y1: K.down.b.y },
    { id: 'kDc', x0: K.down.c.x0, y0: K.down.c.y - 0.4, x1: K.right, y1: K.down.c.y },
    { id: 'kUa', x0: K.left, y0: K.up.a.y - 0.4, x1: K.up.a.x1, y1: K.up.a.y },
    { id: 'kUb', x0: K.up.b.x0, y0: K.up.b.y - 0.4, x1: K.up.x1, y1: K.up.b.y },
  ];
}
