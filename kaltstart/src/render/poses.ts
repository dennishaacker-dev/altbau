import { RUSH } from '../sim/actor';
import type { Actor } from '../sim/actor';
import type { Move } from '../sim/actor';
import { T } from '../sim/player';

/** Alle Winkel in Grad. Positiv = nach vorn (Oberschenkel, Arm, Ellbogen, Rumpf) bzw. gebeugt (Knie). */
export interface Pose {
  lean: number; curl: number; head: number; twist: number; yaw: number; roll: number;
  lt: number; lk: number; lf: number; rt: number; rk: number; rf: number;
  la: number; lo: number; le: number; ra: number; ro: number; re: number;
  /** Beckenhöhe über dem tiefsten Fuß; `free` = Absolutwert statt Bodenkontakt */
  lift: number; free: number; hipY: number;
}
const c01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (x: number) => { x = c01(x); return x * x * (3 - 2 * x); };
const Z: Pose = { lean: 2, curl: 3, head: 0, twist: 0, yaw: 0, roll: 0, lt: 0, lk: 0, lf: 0, rt: 0, rk: 0, rf: 0, la: 0, lo: 10, le: 0, ra: 0, ro: 10, re: 0, lift: 0, free: 0, hipY: 0.95 };
const P = (p: Partial<Pose>): Pose => ({ ...Z, ...p });
export const mix = (a: Pose, b: Pose, k: number): Pose => {
  const o = {} as Pose;
  for (const q of Object.keys(Z) as (keyof Pose)[]) o[q] = a[q] + (b[q] - a[q]) * k;
  return o;
};

/** Periodische Catmull-Rom-Kurve durch gleichmäßig verteilte Schlüsselwerte */
function loop(keys: number[], t: number) {
  const n = keys.length, f = (((t % 1) + 1) % 1) * n, i = Math.floor(f), u = f - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map(k => keys[(i + k + n) % n]);
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}
/** Nicht-periodische Abfolge [Zeit, Pose] */
function seq(keys: [number, Pose][], t: number) {
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], sm((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}

// Sprint: Aufsatz, Stütz, Abdruck mit gestrecktem Bein, Ferse zum Gesäß, hoher Kniehub
const RUN = { th: [38, 14, -14, -44, -40, 0, 50, 76], kn: [20, 34, 24, 8, 62, 126, 122, 72], ft: [4, 0, -6, -34, -46, -34, -6, 10] };
const WALK = { th: [26, 17, 3, -13, -22, -8, 17, 30], kn: [4, 15, 7, 7, 30, 58, 48, 18], ft: [10, 0, 0, -6, -26, -14, 0, 8] };
function gait(c: typeof RUN, ph: number, arm: number, el: number, lean: number, hop: number): Pose {
  const s = Math.cos(ph * Math.PI * 2);
  return P({
    rt: loop(c.th, ph), rk: loop(c.kn, ph), rf: loop(c.ft, ph), lt: loop(c.th, ph + 0.5), lk: loop(c.kn, ph + 0.5), lf: loop(c.ft, ph + 0.5),
    la: s * arm + 4, ra: -s * arm + 4, le: el + s * el * 0.28, re: el - s * el * 0.28, lo: 9, ro: 9,
    lean, curl: lean * 0.35, head: -lean * 0.55, twist: s * 11, lift: hop * Math.max(0, Math.sin(ph * Math.PI * 4 - 4.08)),
  });
}

const IDLE = P({ lt: 7, lk: 5, rt: -8, rk: 6, la: -4, le: 16, ra: 3, re: 22, lo: 13, ro: 12, lean: 1, curl: 4, head: 2 });
/** Beinwinkel aus der Fußposition: x vor/hinter der Hüfte, Hub über dem Boden, Neigung des Fußes (negativ = Ferse hoch) */
function legTo(x: number, up: number, pitch: number, hip: number): [number, number, number] {
  const A = 0.45, B = 0.44, r = 180 / Math.PI, q = pitch / r;
  const y = hip - up - 0.075 * Math.cos(q) + 0.19 * Math.min(0, Math.sin(q)), d = Math.min(A + B - 0.01, Math.hypot(x, y));
  const k = 180 - Math.acos((A * A + B * B - d * d) / (2 * A * B)) * r, t = (Math.atan2(x, y) + Math.acos((A * A + d * d - B * B) / (2 * A * d))) * r;
  // die Figur gleicht den Fuß schon teilweise selbst aus, hier kommt nur der Rest dazu
  const own = Math.max(-0.4, Math.min(0.4, -(t - k) / r)) * 0.9 * r;
  return [t, k, pitch - (t - k) - own];
}
/** Geducktes Stehen und Schleichen. `go` 0..1, `tight` = unter niedriger Decke */
function sneak(ph: number, go: number, tight: boolean, time: number): Pose {
  const breath = Math.sin(time * 1.9), hip = (tight ? 0.47 : 0.57) + go * (tight ? 0.02 : 0.08) + Math.cos(ph * Math.PI * 4) * 0.014 * go + breath * 0.004 * (1 - go);
  const foot = (p: number, rest: number, restPitch: number) => {
    p = ((p % 1) + 1) % 1;
    const S = 0.6, R = 0.38;
    let x: number, up = 0, pitch = 0;
    if (p < S) { x = R - (2 * R * p) / S; pitch = -32 * sm((p - 0.4) / 0.2); }
    else { const q = (p - S) / (1 - S); x = -R + 2 * R * sm(q); up = Math.sin(q * Math.PI) * 0.17; pitch = -32 * (1 - sm(q * 1.6)) + 9 * sm((q - 0.5) * 2); }
    return legTo(rest + (x - rest) * go, up * go, restPitch + (pitch - restPitch) * go, hip);
  };
  const [rt, rk, rf] = foot(ph, -0.25, -38), [lt, lk, lf] = foot(ph + 0.5, 0.25, 0), s = Math.cos(ph * Math.PI * 2) * go;
  const lean = (tight ? 60 : 36) + go * 9 + breath * (1 - go), curl = tight ? 18 : 15;
  return P({
    free: 1, hipY: hip, lt, lk, lf, rt, rk, rf, lean, curl, head: -(0.65 * lean + curl) + 4, twist: s * 9,
    la: 44 + s * 20, le: 62 + s * 8, lo: 12, ra: 26 - s * 20, re: 68 - s * 8, ro: 14,
  });
}
const CROUCH = sneak(0, 0, false, 0);
const RISE = P({ lt: 66, lk: 82, lf: -20, rt: -16, rk: 30, rf: -34, lean: 10, curl: 4, head: 6, la: -42, le: 46, ra: 74, re: 52, lo: 22, ro: 18 });
const SERVO = P({ lt: 22, lk: 24, lf: -42, rt: -12, rk: 12, rf: -48, lean: -4, curl: -8, head: 16, la: -32, le: 14, ra: -26, re: 14, lo: 30, ro: 30 });
const FALL = P({ lt: 38, lk: 46, lf: -14, rt: 4, rk: 46, rf: -24, lean: 9, curl: 6, head: -14, la: 46, le: 34, ra: -34, re: 42, lo: 52, ro: 48 });
const LAND = P({ lt: 82, lk: 98, lf: 14, rt: 48, rk: 108, rf: -28, lean: 38, curl: 20, head: -22, la: 20, le: 22, ra: -38, re: 30, lo: 34, ro: 30 });
const BALL = P({ lt: 124, lk: 138, rt: 116, rk: 134, lean: 44, curl: 40, head: 48, la: 62, le: 92, ra: 62, re: 92 });
const HANG = P({ free: 1, hipY: 0.9, lt: 12, lk: 24, lf: -38, rt: -4, rk: 16, rf: -42, lean: -2, curl: -4, head: 14, la: 168, le: 12, ra: 168, re: 12, lo: 6, ro: 6, yaw: 50 });
/** Leiter: Arme und Beine greifen über Kreuz */
function rungs(ph: number): Pose {
  const s = Math.sin(ph * Math.PI * 2), u = (q: number) => 0.5 + 0.5 * q;
  return P({
    free: 1, hipY: 0.93, lean: 7, curl: 3, head: 16, twist: s * 7, yaw: 16,
    la: 104 + 44 * u(s), le: 64 - 46 * u(s), ra: 104 + 44 * u(-s), re: 64 - 46 * u(-s), lo: 5, ro: 5,
    rt: 20 + 48 * u(s), rk: 22 + 62 * u(s), rf: 8, lt: 20 + 48 * u(-s), lk: 22 + 62 * u(-s), lf: 8,
  });
}
const PULL = P({ free: 1, hipY: 0.94, lt: 70, lk: 92, lf: -12, rt: -8, rk: 30, rf: -40, lean: 30, curl: 16, head: -22, la: 68, le: 74, ra: 68, re: 74, lo: 12, ro: 12, yaw: 38 });
const KNEE = P({ lt: 96, lk: 104, lf: 8, rt: 26, rk: 112, rf: -42, lean: 48, curl: 14, head: -32, la: 44, le: 16, ra: 40, re: 22, yaw: 14 });

/** Ermittelt aus dem Spielzustand die Zielpose. `time` in Sekunden. */
export function poseFor(p: Actor, time: number): Posed {
  const r = basePose(p, time);
  if (p.aiming) {
    // Oberkörper übernimmt die Waffe, die Beine laufen weiter
    const q = { ...r.pose }, kick = Math.max(0, 1 - p.shotT / 0.14);
    q.lean = q.lean * 0.35 + (p.low ? 14 : 3) - kick * 7; q.curl *= 0.4; q.twist = 12; q.head = 0;
    const up = p.aimA / D2 + q.lean + q.curl;
    q.ra = 88 + up + kick * 12; q.re = 3 + kick * 16; q.ro = 2; q.la = 70 + up; q.le = 34 + kick * 10; q.lo = -14;
    return { pose: q, blend: 42, ik: 0 };
  }
  // kurzes Zucken bei Treffern
  if (p.hitT < 0.16 && p.state !== 'dead' && p.state !== 'hurt') r.pose = { ...r.pose, lean: r.pose.lean - 16, head: -14 };
  return r;
}
const D2 = Math.PI / 180;
interface Posed { pose: Pose; blend: number; ik: number }

const COVER = P({ yaw: -60, lean: -4, curl: 0, head: 2, lt: 4, lk: 8, rt: -4, rk: 10, la: -12, le: 22, lo: 24, ra: 22, re: 128, ro: 4 });
const GUARD = P({ lt: 22, lk: 24, rt: -20, rk: 22, rf: -4, lean: 9, curl: 6, head: -6, la: 62, le: 82, ra: 24, re: 96, lo: 14, ro: 14 });
/** Ausholen, Treffer, Nachschwingen */
const SWINGS: Record<Move, [Pose, Pose, number]> = {
  jab: [{ ...GUARD, twist: -18, la: 20, le: 110 }, { ...GUARD, twist: -34, lean: 15, la: 104, le: 6, lo: 0, lt: 34, lk: 30 }, 0.33],
  cross: [{ ...GUARD, twist: -10, ra: 0, re: 118 }, { ...GUARD, twist: 36, lean: 20, ra: 110, re: 4, ro: 0, rt: -34, rk: 16, rf: -18 }, 0.34],
  kick: [{ ...GUARD, rt: 64, rk: 96, lt: 2, lk: 10, lean: -6 }, { ...GUARD, rt: 92, rk: 6, rf: 14, lt: -8, lk: 8, lean: -26, head: 16, la: 20, ra: -24, re: 40 }, 0.37],
  heavy: [{ ...GUARD, twist: -32, lean: 2, ra: -74, re: 104, ro: 30, lt: 34, lk: 50, rt: -6, rk: 54 }, { ...GUARD, twist: 46, lean: 34, head: -22, ra: 128, re: 6, ro: -4, la: -40, le: 60, lt: 56, lk: 50, rt: -46, rk: 12, rf: -26 }, 0.47],
  takedown: [{ ...GUARD, lean: 14, la: 96, le: 40, ra: 92, re: 50 }, { ...GUARD, lean: 30, curl: 14, la: 70, le: 96, ra: 66, re: 104, lt: 40, lk: 62, rt: -16, rk: 60 }, 0.35],
  baton: [{ ...GUARD, twist: -24, ra: 166, re: 60, lean: -6 }, { ...GUARD, twist: 30, ra: 70, re: 8, lean: 26, lt: 44, lk: 40, rt: -32 }, 0.46],
  rush: [GUARD, GUARD, 0.5],
  bash: [{ ...GUARD, twist: 10, lean: -2, lt: 30, lk: 44, rt: -10, rk: 50 }, { ...GUARD, twist: -14, lean: 30, lt: 56, lk: 46, rt: -44, rk: 12, rf: -22 }, 0.4],
};

function basePose(p: Actor, time: number): Posed {
  const v = Math.abs(p.vx);
  switch (p.state) {
    case 'ground': {
      if (p.low) {
        // eine volle Schrittfolge je 1,27 m: Füße bleiben beim Auftreten am Boden stehen
        return { pose: sneak(p.travel / 1.27, sm(v / 0.9), p.tight, time), blend: 20, ik: 0 };
      }
      const b = Math.sin(time * 1.7), idle = { ...IDLE, curl: IDLE.curl + b * 1.6, la: IDLE.la + b, ra: IDLE.ra - b, head: IDLE.head + Math.sin(time * 0.6) * 4, twist: Math.sin(time * 0.45) * 3 };
      if (v < 0.25) return { pose: idle, blend: 11, ik: 0 };
      const k = sm((v - 2) / 2.2);
      const ph = p.travel / (1.55 + k * 1.45);
      let pose = mix(gait(WALK, ph, 24, 22, 4, 0), gait(RUN, ph, 70, 92, 25, 0.13), k);
      pose = mix(idle, pose, sm(v / 1.4));
      if (p.vx * p.face < -0.5) pose = P({ lt: 46, lk: 34, lf: 12, rt: -16, rk: 52, rf: -30, lean: -16, head: 10, la: 34, le: 40, ra: -36, re: 50, lo: 26, ro: 22 });
      return { pose, blend: 22 + k * 26, ik: 0 };
    }
    case 'air': {
      if (p.servoT < 0.55 && p.vy > 2) return { pose: SERVO, blend: 20, ik: 0 };
      const w = Math.sin(time * 9) * 5, k = sm((3.5 - p.vy) / 8);
      const f = { ...FALL, la: FALL.la + w, ra: FALL.ra - w };
      return { pose: mix(RISE, f, k), blend: 16, ik: 0 };
    }
    case 'land': return { pose: mix(LAND, IDLE, sm((p.t / T.land - 0.35) / 0.65)), blend: 30, ik: 0 };
    case 'roll': {
      const k = c01(p.t / T.roll);
      const pose = seq([[0, CROUCH], [0.1, BALL], [0.8, BALL], [1, { ...CROUCH, lean: 24 }]], k);
      return { pose: { ...pose, roll: sm((k - 0.06) / 0.82) * 360 }, blend: 60, ik: 0 };
    }
    case 'ride': {
      // Beim Gehen in die Tiefe dreht sich die Figur vom Betrachter weg, beim Herauskommen zu ihm hin
      if (p.ride === 'ladder') return { pose: rungs(p.travel / 1.4), blend: 26, ik: 0 };
      if (p.ride !== 'walk') return { pose: { ...IDLE, curl: IDLE.curl + Math.sin(time * 1.7) * 1.6, yaw: -38 }, blend: 9, ik: 0 };
      return { pose: { ...gait(WALK, p.travel / 1.5, 24, 22, 5, 0.01), yaw: (p.deep ?? 0) * 62 }, blend: 14, ik: 0 };
    }
    case 'hang': { const s = Math.sin(time * 2.1) * 2.5; return { pose: { ...HANG, lt: HANG.lt + s, rt: HANG.rt + s * 0.7, lk: HANG.lk + s }, blend: 18, ik: 1 }; }
    case 'climb': {
      const k = c01(p.t / T.climb);
      return { pose: seq([[0, HANG], [0.42, PULL], [0.72, KNEE], [0.84, CROUCH], [1, IDLE]], k), blend: 40, ik: 1 - sm((k - 0.5) / 0.18) };
    }
    case 'force': {
      const k = c01(p.t / p.forceTime), sh = Math.sin(time * 70) * 1.6;
      const low = P({ lt: 74, lk: 92, lf: 10, rt: 22, rk: 84, rf: -30, lean: 52, curl: 16, head: -36, la: 34, le: 18, ra: 40, re: 12 });
      const up = P({ lt: 24, lk: 14, rt: -18, rk: 10, rf: -8, lean: -4, curl: -6, head: 14, la: 120, le: 40, ra: 158, re: 20 });
      const pull = P({ lt: 30, lk: 40, rt: -24, rk: 20, lean: -22, curl: 4, head: 6, la: 44, le: 70, ra: 66, re: 84, twist: -22 });
      const grip = P({ lt: 24, lk: 26, rt: -14, rk: 18, lean: 12, la: 30, le: 66, ra: 80, re: 12, twist: 14 });
      const pose = p.forceKind === 'door' || p.forceKind === 'vault'
        ? seq([[0, IDLE], [0.16, low], [0.42, { ...low, lean: 44 }], [0.82, up], [0.93, up], [1, IDLE]], k)
        : seq([[0, IDLE], [0.18, grip], [0.36, grip], [0.62, pull], [0.8, pull], [1, IDLE]], k);
      return { pose: { ...pose, curl: pose.curl + (k > 0.15 && k < 0.8 ? sh : 0) }, blend: 26, ik: 0 };
    }
    case 'melee': {
      if (p.move === 'rush') {
        const brace = P({ ...GUARD, lt: 62, lk: 78, rt: -26, rk: 58, rf: -24, lean: 16, curl: 6, head: -10, la: 56, le: 88, ra: -30, re: 70 });
        if (p.t < RUSH.wind) return { pose: { ...brace, lean: brace.lean - 10 * sm(p.t / RUSH.wind), curl: 6 + Math.sin(time * 60) * 1.5 * (p.t / RUSH.wind) }, blend: 18, ik: 0 };
        if (p.t < RUSH.stop) return { pose: { ...gait(RUN, p.travel / 2.9, 74, 96, 14, 0.13), curl: 4, la: 56, le: 88, lo: 14, head: -8, twist: -8 }, blend: 48, ik: 0 };
        const k = c01((p.t - RUSH.stop) / (RUSH.end - RUSH.stop)), w = Math.sin(p.t * 11) * (1 - k);
        return { pose: mix(P({ lt: 50, lk: 54, rt: -34, rk: 40, rf: -20, lean: 40 + w * 10, curl: 16, head: -8, la: 20 + w * 24, le: 40, ra: -44 - w * 20, re: 30, lo: 30, ro: 30 }), GUARD, sm((k - 0.7) / 0.3)), blend: 22, ik: 0 };
      }
      const [wind, hit, at] = SWINGS[p.move], k = c01(p.t / p.moveTime);
      return { pose: seq([[0, GUARD], [at * 0.72, wind], [at, hit], [Math.min(0.9, at + 0.24), hit], [1, GUARD]], k), blend: 60, ik: 0 };
    }
    case 'cover': {
      if (p.aiming) return { pose: P({ ...IDLE, lt: 20, lk: 18, rt: -16, rk: 14 }), blend: 40, ik: 0 };
      const b = Math.sin(time * 1.5);
      return { pose: { ...COVER, curl: b * 1.5, twist: Math.sin(time * 0.9) * 14, ra: COVER.ra + b }, blend: 18, ik: 0 };
    }
    case 'hurt': return { pose: P({ lean: -24, curl: -8, head: 18, twist: 20, lt: 30, lk: 28, rt: -26, rk: 40, la: 54, le: 30, ra: -20, re: 50, lo: 34, ro: 30 }), blend: 34, ik: 0 };
    case 'dead': {
      const k = c01(p.t / 0.62), fall = P({ lean: -10, curl: -6, head: 14, lt: 26, lk: 44, rt: 6, rk: 30, la: 60, le: 30, ra: 40, re: 30, lo: 50, ro: 46 });
      const lie = P({ lean: -2, curl: 0, head: 8, lt: 16, lk: 28, rt: -4, rk: 6, la: -6, le: 8, ra: -10, re: 14, lo: 34, ro: 30 });
      return { pose: { ...mix(fall, lie, sm(k)), roll: -88 * k * k - 0.01 }, blend: 24, ik: 0 };
    }
    case 'use': return { pose: P({ ...IDLE, yaw: 62, head: 10, la: 22, le: 70, ra: 26, re: 76, curl: 8 }), blend: 9, ik: 0 };
    default: return { pose: FALL, blend: 10, ik: 0 };
  }
}
