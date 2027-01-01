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
  /** Haus verdeckt das Bild: Schnitt in den Hof */ cut: 12.8,
  touch: 18.4, out: 19, down: 19.55,
  /** ab hier spielt man */ play: 20.2,
  /** Gleiter wird gesperrt */ lock: 22.4,
  end: 31.5,
};
export type Cue = 'touch' | 'out' | 'down' | 'play' | 'lock' | 'end';
const CUES: Cue[] = ['touch', 'out', 'down', 'play', 'lock', 'end'];

export interface Radio { at: number; len: number; who: string; text: string }
export const RADIO: Radio[] = [
  { at: 0.9, len: 3.8, who: 'Juno', text: 'Null-vier-siebzehn, hier Juno. Letzte Fuhre für heute, dann hast du Feierabend.' },
  { at: 5, len: 3.3, who: 'Du', text: 'Wartungshof, Sektor 7? Da liefert doch sonst niemand hin.' },
  { at: 8.6, len: 4, who: 'Juno', text: 'Doppelter Tarif, keine Fragen. Und schüttel das Paket nicht. Es hat vorhin geblinkt.' },
  { at: 15.6, len: 2.6, who: 'Du', text: 'Bin gleich unten. Sieht verlassen aus.' },
  { at: 20.8, len: 4.4, who: 'Juno', text: 'Warte mal. Deine Kennung ist gerade gesperrt worden. Dein Gleiter auch.' },
  { at: 25.5, len: 5.6, who: 'Juno', text: 'Die suchen dich, im ganzen Sektor. Auf dem Paket steht der Kontrollturm. Bring es hin, bevor sie…' },
];

export interface Shot {
  canyon: boolean;
  /** Mitte des Gleiters und Neigung; positiv = Nase runter */ x: number; y: number; z: number; tilt: number;
  /** Ziel der Kamera und Abstand */ camX: number; camY: number; zoom: number;
  /** Fluggeschwindigkeit, mit der die Schlucht vorbeizieht */ speed: number;
  /** ausgefahrene Stützen 0..1 */ legs: number;
  /** Haus, das nah an der Kamera vorbeizieht: Lage relativ zur Bildmitte, sonst null */ wipe: number | null;
  /** Triebwerk 0..1 */ thrust: number;
  /** Figur im Bild, sonst sitzt sie noch in der Kanzel */ body: { x: number; y: number; z: number; vy: number; air: boolean } | null;
}

/** Breite des Hauses, hinter dem der Schnitt liegt, und sein Tempo */
export const WIPE = { w: 30, v: 34 };

export function shot(t: number): Shot {
  const d = t - CUE.cut, wipe = Math.abs(d) < 1.3 ? d * WIPE.v : null;
  if (t < CUE.cut) {
    const go = ease(t / 2.2), dive = ease((t - 6) / 1.6) - ease((t - 9) / 1.6), rush = ease((t - 10.6) / 2);
    const bob = Math.sin(t * 1.3) * 0.16 + Math.sin(t * 2.9) * 0.05;
    return {
      canyon: true, x: CANYON.x - go * 0.6 - rush * 2.5, y: CANYON.y + bob - dive * 1.7, z: -1.6,
      tilt: 0.05 + Math.sin(t * 0.9) * 0.025 + (ease((t - 5.8) / 0.8) - ease((t - 7.2) / 0.8)) * 0.2 - (ease((t - 8.6) / 0.8) - ease((t - 10.2) / 0.8)) * 0.14 + rush * 0.05,
      // Auf dem Titelbild steht links der Text, deshalb fliegt der Gleiter dort rechts
      camX: CANYON.x + mix(-3.2, -1.2, go) + rush * 0.4, camY: CANYON.y + mix(-0.2, 0.4, go) - dive * 0.8, zoom: mix(1, 1.32, ease(t / 5)) - 0.3 * ease((t - 8.4) / 3.5),
      speed: mix(11, 17, go) + rush * 10, legs: 0, wipe, thrust: 0.65 + rush * 0.35, body: null,
    };
  }
  // Anflug: von rechts oben herein, abbremsen, senkrecht absinken
  const glideAt = (q: number) => 1 - (1 - c01(q / 4.2)) ** 3, glide = glideAt(d), sink = ease((t - CUE.cut - 1.1) / (CUE.touch - CUE.cut - 1.1));
  const x = mix(15, PARK.x, glide), y = mix(11, PARK.hover, sink), cam = ease(d / 5.4);
  let body: Shot['body'] = null;
  if (t >= CUE.out) {
    const k = c01((t - CUE.out) / (CUE.down - CUE.out)), from = { x: -11.2, y: 2.15, z: -2.1 };
    body = { x: mix(from.x, STAND.x, k), y: mix(from.y, STAND.y, k) + 0.5 * 4 * k * (1 - k), z: mix(from.z, 0, k), vy: k < 0.4 ? 2 : -4, air: k < 1 };
  }
  return {
    canyon: false, x, y: t < CUE.lock ? y : mix(PARK.hover, PARK.rest, ease((t - CUE.lock - 0.25) / 0.5)), z: mix(-1.2, PARK.z, ease((d - 1.5) / 3)),
    tilt: -0.17 * ease(d / 0.9) * (1 - ease((d - 2.6) / 1.8)), camX: mix(15, PARK.x, glideAt(d - 0.18)) - 2.2, camY: mix(10.2, STAND.y + 2.95, sink), zoom: mix(1.12, 1, cam), speed: 0,
    legs: ease((t - 15.8) / 1.6), wipe, thrust: t < CUE.lock ? mix(0.9, 0.45, sink) : 0, body,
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
