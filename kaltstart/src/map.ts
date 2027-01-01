import type { Game } from './sim/game';
import { roomAt } from './sim/level';

/** Felder der Karte: Lage im Bild und der Ausschnitt der Spielwelt, den sie zeigen */
const FIELDS = [
  { id: 'hof', name: 'Wartungshof', x: 10, y: 95, w: 110, h: 65, wx: [-20, 37.5], wy: [0, 9] },
  { id: 'zone', name: 'Wachzone', x: 120, y: 95, w: 110, h: 65, wx: [37.5, 75], wy: [0, 9] },
  { id: 'halle', name: 'Halle', x: 230, y: 45, w: 110, h: 115, wx: [120, 160], wy: [0, 18] },
  { id: 'tunnel', name: 'Kühltunnel', x: 45, y: 205, w: 245, h: 48, wx: [202, 252], wy: [0, 12] },
  { id: 'dach', name: 'Dächer', x: 200, y: 2, w: 190, h: 34, wx: [300, 383], wy: [0, 12] },
  { id: 'turm', name: 'Turm', x: 354, y: 60, w: 80, h: 100, wx: [400, 462], wy: [0, 17] },
];
/** Noch nicht gebaut, aber in der Halle schon zu erahnen */
const AHEAD = [{ id: 'dach', x: 200, y: 2, w: 190, h: 34 }, { id: 'turm', x: 354, y: 60, w: 80, h: 100 }];

export function drawMap(g: Game) {
  const p = g.player, seen = (id: string) => g.visited.has(id);
  const here = roomAt(p.x) === 'hof' ? (p.x > 37.5 ? 'zone' : 'hof') : roomAt(p.x);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const line = (d: string, c: string) => `<path d="${d}" class="${c}"/>`;
  let o = '';
  if (seen('halle')) for (const a of AHEAD) if (!seen(a.id)) o += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" class="far"/><text x="${a.x + a.w / 2}" y="${a.y + a.h / 2 + 6}" text-anchor="middle" class="far">?</text>`;
  if (seen('dach')) o += line('M240 36V45M250 36V45', 'way');
  if (seen('turm')) o += line('M340 148H354M340 156H354', 'way');
  // Schächte zwischen Halle, Tunnel und Hof
  if (seen('halle')) o += line('M270 160V205M280 160V205', g.open.has('hatch') ? 'way' : 'shut');
  if (seen('tunnel')) o += line('M62 160V205M72 160V205', g.open.has('grate') ? 'way' : 'shut');
  for (const f of FIELDS) if (seen(f.id)) o += `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" class="room${f.id === here ? ' now' : ''}"/><text x="${f.x + 7}" y="${f.y + 19}">${f.name}</text>`;
  const f = FIELDS.find(f => f.id === here)!;
  const x = f.x + clamp((p.x - f.wx[0]) / (f.wx[1] - f.wx[0])) * f.w, y = f.y + f.h - 4 - clamp((p.y - f.wy[0]) / (f.wy[1] - f.wy[0])) * (f.h - 14);
  o += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}m-5 0v-13h10v13z" class="me"/>`;
  return `<svg class="map" viewBox="0 0 444 262" role="img" aria-label="Karte, aktueller Raum: ${f.name}">${o}</svg>`;
}
