/**
 * Ablauf der Anfangsszene: Flug durch die Schlucht, Landung im Wartungshof, Ausstieg.
 * Nur Zeitpunkte und Kurven, keine Grafik. Alles hängt allein von `t` (Sekunden seit dem Start) ab.
 */
const c01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const k = c01(v); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Die Schlucht liegt weit links vom Hof. Der Gleiter steht dort still, die Häuser ziehen vorbei. */
export const CANYON = { x: -300, y: 11, period: 96 };
/** Parkplatz, gemessen an der Mitte des Gleiters */
export const PARK = { x: -9, hover: 3.6, rest: 3.42, z: -4.1 };
/** Wo die Figur am Ende steht: auf der Kiste vor der Kanzel */
export const STAND = { x: -11.55, y: 1.05 };

export const CUE = {
  /** Vorbeiflug dicht über der Kamera */ fly: 11.55,
  /** Frachter hupt, ist über dem Gleiter */ horn: 12.75, under: 13.75,
  /** Haus verdeckt das Bild: Schnitt in den Hof */ cut: 17.2,
  /** bremst hart ab */ brake: 18.6,
  touch: 22.8, out: 23.4, down: 23.95,
  /** ab hier spielt man */ play: 24.6,
  /** Gleiter wird gesperrt */ lock: 26.8,
  end: 35.9,
};
export type Cue = Exclude<keyof typeof CUE, 'cut'>;
export const CUES: Cue[] = ['fly', 'horn', 'under', 'brake', 'touch', 'out', 'down', 'play', 'lock', 'end'];
/** Harte Schnitte innerhalb der Schlucht */
export const CUTS = [7.9, 10.4, 12.5];

export interface Radio { at: number; len: number; who: string; text: string }
export const RADIO: Radio[] = [
  { at: 0.9, len: 3.8, who: 'Juno', text: 'Null-vier-siebzehn, hier Juno. Letzte Fuhre für heute, dann hast du Feierabend.' },
  { at: 5, len: 3.3, who: 'Du', text: 'Wartungshof, Sektor 7? Da liefert doch sonst niemand hin.' },
  { at: 8.6, len: 4, who: 'Juno', text: 'Doppelter Tarif, keine Fragen. Und schüttel das Paket nicht. Es hat vorhin geblinkt.' },
  { at: 20, len: 2.6, who: 'Du', text: 'Bin gleich unten. Sieht verlassen aus.' },
  { at: 25.2, len: 4.4, who: 'Juno', text: 'Warte mal. Deine Kennung ist gerade gesperrt worden. Dein Gleiter auch.' },
  { at: 29.9, len: 5.6, who: 'Juno', text: 'Die suchen dich, im ganzen Sektor. Auf dem Paket steht der Kontrollturm. Bring es hin, bevor sie…' },
];

export interface V3 { x: number; y: number; z: number }
export interface Shot {
  canyon: boolean;
  /** Mitte des Gleiters und Neigung; positiv = Nase runter. `roll`: Schräglage in der Kurve */ x: number; y: number; z: number; tilt: number; roll: number;
  /** Ziel der Kamera und Abstand in der Seitenansicht */ camX: number; camY: number; zoom: number;
  /** Wo die Kamera wirklich steht und wohin sie schaut */ eye: V3; aim: V3; fov: number;
  /** 0 = Seitenansicht, 1 = frei im Raum: dann gibt es auch eine Gegenseite der Schlucht */ free: number;
  /** Geschwindigkeitsrausch: Unschärfe zum Bildrand und Lichtstreifen */ rush: number;
  /** Wackeln der Kamera */ shake: number;
  /** Fluggeschwindigkeit, mit der die Schlucht vorbeizieht */ speed: number;
  /** ausgefahrene Stützen 0..1 */ legs: number;
  /** Haus, das nah an der Kamera vorbeizieht: Lage relativ zur Bildmitte, sonst null */ wipe: number | null;
  /** Entgegenkommender Frachter: seine Mitte, sonst null */ hauler: number | null;
  /** Triebwerk 0..1 */ thrust: number;
  /** Figur im Bild, sonst sitzt sie noch in der Kanzel */ body: { x: number; y: number; z: number; vy: number; air: boolean } | null;
}

/** Breite des Hauses, hinter dem der Schnitt liegt, und sein Tempo */
export const WIPE = { w: 30, v: 34 };
/** Kamera der Seitenansicht, dieselbe wie im Spiel */
export const SIDE = { fov: 28, dist: 18.6, up: 0.95 };
const X = CANYON.x, add = (a: V3, x: number, y: number, z: number): V3 => ({ x: a.x + x, y: a.y + y, z: a.z + z });
const mix3 = (a: V3, b: V3, k: number): V3 => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) });
/** Auf und wieder ab: 0 → 1 zwischen a und b, zurück zwischen c und d */
const hill = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) - ease((t - c) / (d - c));

/** Flugbahn in der Schlucht */
function path(t: number): V3 {
  const bob = Math.sin(t * 1.3) * 0.16 + Math.sin(t * 2.9) * 0.05, weave = hill(t, 3.6, 5.2, 7, 7.9);
  // Ausweichen: steil hinunter neben die Dächer, unter dem Frachter durch, wieder hoch
  const dive = hill(t, 12.9, 13.65, 14.5, 15.6), side = hill(t, 12.75, 13.5, 14.9, 16.1);
  return { x: X - ease(t / 2.2) * 0.6 - ease((t - 15.4) / 1.8) * 2.5, y: CANYON.y + bob * (1 - dive * 0.7) - dive * 3.7 + weave * Math.sin((t - 3.6) * 1.6) * 0.7, z: -1.6 + weave * Math.sin((t - 3.6) * 2.1) * 2.6 - side * 7 };
}
const wing = (t: number) => { const a = path(t - 0.06), b = path(t + 0.06); return { roll: Math.max(-0.75, Math.min(0.75, (b.z - a.z) / 0.12 * 0.095)), tilt: Math.max(-0.5, Math.min(0.5, (a.y - b.y) / 0.12 * 0.075)) }; };

/** Kamera zwischen Seitenansicht (k = 0) und Verfolgung von hinten (k = 1), im Bogen um den Gleiter herum */
function orbit(side: { x: number; y: number; z: number }, t: number, k: number): { eye: V3; aim: V3; fov: number } {
  // Die Kamera folgt mit leichter Verzögerung, dadurch wandert der Gleiter im Bild
  const late = path(t - 0.22), arc = Math.sin(Math.PI * k), aim = add(mix3({ x: side.x, y: side.y, z: 0 }, add(late, -7.5, -0.5, 0.8), k), arc * 2.2, 0, 0);
  const a = mix(Math.PI / 2, 0.07, k), r = mix(side.z, 17.5, k) - 2 * arc, up = mix(SIDE.up, 2.9, k);
  return { eye: { x: aim.x + Math.cos(a) * r, y: aim.y + up, z: aim.z + Math.sin(a) * r }, aim, fov: mix(SIDE.fov, 50, k) };
}

function flight(t: number, wipe: number | null): Shot {
  const g = path(t), w = wing(t), go = ease(t / 2.2), end = ease((t - 15.2) / 1.6);
  const camX = X + mix(-3.2, -1.2, go) + end * 0.4, camY = CANYON.y + mix(-0.2, 0.4, go), zoom = mix(1, 1.05, end);
  const side = { x: camX, y: camY, z: SIDE.dist * zoom };
  let v: { eye: V3; aim: V3; fov: number }, free = 1, rush = 0, shake = 0.012;
  if (t < CUTS[0]) { const k = ease((t - 0.5) / 3.6); v = orbit(side, t, k); free = k; rush = ease((t - 3) / 2) * 0.55; shake = 0.03 * k; v.fov += 6 * ease((t - 4.5) / 2); }
  else if (t < CUTS[1]) { const k = (t - CUTS[0]) / (CUTS[1] - CUTS[0]); v = { eye: add(g, mix(-10.5, -7.6, k), mix(0.1, 0.9, k), mix(4.6, 7, k)), aim: add(g, mix(-1.4, -1, k), 0.1, 0.6), fov: 34 }; }
  else if (t < CUTS[2]) { const d = t - CUE.fly; v = { eye: { x: X + d * 40, y: 8.9, z: 3.6 }, aim: add(path(t - 0.03), 0, 0, 0.8), fov: 42 }; shake = 0.16 * Math.exp(-Math.abs(d) * 5); }
  else {
    const k = 1 - ease((t - 14.75) / 1.6); v = orbit(side, t, k); free = k; rush = 0.8 * k; v.fov += 10 * k;
    shake = 0.035 * k + 0.13 * hill(t, 13.5, 13.75, 14.4, 15);
  }
  return {
    canyon: true, ...g, tilt: 0.05 + Math.sin(t * 0.9) * 0.025 + w.tilt + end * 0.05, roll: w.roll, camX, camY, zoom, ...v, free, rush, shake,
    // Im Vorbeiflug gleichmäßig, weil die Kamera dort fest in der Stadt steht
    speed: t > CUTS[1] && t < CUTS[2] ? 40 : mix(11, 17, go) + 21 * ease((t - 3.2) / 2.4) + 6 * hill(t, 12.5, 13.2, 14.6, 16) - 8 * end,
    legs: 0, wipe, hauler: t >= CUTS[2] ? (t - 14.15) * 56 : null, thrust: Math.min(1, 0.65 + rush * 0.5 + end * 0.3), body: null,
  };
}

export function shot(t: number): Shot {
  const d = t - CUE.cut, wipe = Math.abs(d) < 1.3 ? d * WIPE.v : null;
  if (t < CUE.cut) return flight(t, wipe);
  // Anflug: von rechts oben herein, hart abbremsen, senkrecht absinken, beim Aufsetzen einmal nachfedern
  const glideAt = (q: number) => 1 - (1 - c01(q / 4.2)) ** 3, glide = glideAt(d), sink = ease((d - 1.1) / (CUE.touch - CUE.cut - 1.1)), q = Math.max(0, t - CUE.touch);
  const x = mix(15, PARK.x, glide), y = mix(11, PARK.hover, sink) - (q > 0 ? Math.sin(q * 11) * 0.16 * Math.exp(-q * 4.5) : 0), cam = ease(d / 5.4);
  let body: Shot['body'] = null;
  if (t >= CUE.out) {
    const k = c01((t - CUE.out) / (CUE.down - CUE.out)), from = { x: -11.2, y: 2.15, z: -2.1 };
    body = { x: mix(from.x, STAND.x, k), y: mix(from.y, STAND.y, k) + 0.5 * 4 * k * (1 - k), z: mix(from.z, 0, k), vy: k < 0.4 ? 2 : -4, air: k < 1 };
  }
  const camX = mix(15, PARK.x, glideAt(d - 0.18)) - 2.2, camY = mix(10.2, STAND.y + 2.95, sink), flare = ease(d / 0.9) * (1 - ease((d - 3) / 1.9));
  // Erst von unten hinaufschauen, zum Ausstieg nah heran, dann genau in die Spielkamera
  const near = hill(t, CUE.touch - 0.6, CUE.out + 0.1, CUE.down + 0.05, CUE.play), low = hill(d, 1.2, 2.9, 3.9, 5.5), zoom = mix(1.12, 1, cam) - 0.2 * near;
  return {
    canyon: false, x, y: t < CUE.lock ? y : mix(PARK.hover, PARK.rest, ease((t - CUE.lock - 0.25) / 0.5)), z: mix(-1.2, PARK.z, ease((d - 1.5) / 3)),
    tilt: -0.3 * flare, roll: 0.1 * flare * Math.sin(d * 2.2), camX, camY, zoom,
    eye: { x: camX - low * 5.5, y: camY + SIDE.up - low * (camY - 0.6) - near * 1.5, z: SIDE.dist * zoom - low * 6 }, aim: { x: camX + low * 0.8, y: camY + low * 0.5 - near * 0.8, z: -low * 2 }, fov: SIDE.fov + low * 12,
    free: 0, rush: 0, shake: 0.05 * flare + (q > 0 ? 0.14 * Math.exp(-q * 6) : 0), speed: 0,
    legs: ease((d - 3) / 1.6), wipe, hauler: null, thrust: t < CUE.lock ? mix(0.9, 0.45, sink) + 0.35 * flare : 0, body,
  };
}

/** Laufende Szene: zählt die Zeit und meldet, was neu passiert ist */
export class Intro {
  /** Vor dem Start steht `t` auf 0, das Titelbild fliegt in Schleife */
  t = 0;
  state: 'title' | 'run' | 'off' = 'title';
  get locked() { return this.state === 'off' || this.t >= CUE.lock + 0.25; }
  /** Steuert die Szene noch Kamera und Figur? */
  get directing() { return this.state === 'title' || (this.state === 'run' && this.t < CUE.play); }
  get shot() { return shot(this.state === 'off' ? CUE.end : this.t); }
  get radio(): Radio | null { return this.state === 'run' ? RADIO.find(r => this.t >= r.at && this.t < r.at + r.len) ?? null : null; }
  /** Der Spruch, der mittendrin abreißt */
  last = RADIO[RADIO.length - 1];
  start() { this.state = 'run'; this.t = 0; }
  stop() { this.state = 'off'; this.t = CUE.end; }
  /** Direkt zum Spiel springen. Die letzten Funksprüche laufen trotzdem, sie nennen das Ziel. */
  skip(): Cue[] { if (this.state !== 'run' || this.t >= CUE.play) return []; this.t = CUE.play; return ['play']; }
  step(dt: number): (Cue | Radio)[] {
    if (this.state !== 'run') return [];
    const a = this.t, b = this.t = a + dt, out: (Cue | Radio)[] = [];
    for (const r of RADIO) if (r.at > a && r.at <= b) out.push(r);
    for (const c of CUES) if (CUE[c] > a && CUE[c] <= b) out.push(c);
    if (b >= CUE.end) this.state = 'off';
    return out;
  }
}
