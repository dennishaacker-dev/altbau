import type { Player } from '../sim/player';
import { T } from '../sim/player';

/** Alle Winkel in Grad. Positiv = nach vorn (Oberschenkel, Arm, Ellbogen, Rumpf) bzw. gebeugt (Knie). */
export interface Pose {
  lean: number; curl: number; head: number; twist: number; yaw: number; roll: number;
  lt: number; lk: number; lf: number; rt: number; rk: number; rf: number;
  la: number; lo: number; le: number; ra: number; ro: number; re: number;
  /** Beckenhöhe über dem tiefsten Fuß; `free` = Absolutwert statt Bodenkontakt */
  lift: number; free: number; hipY: number;
}
const Z: Pose = { lean: 2, curl: 3, head: 0, twist: 0, yaw: 0, roll: 0, lt: 0, lk: 0, lf: 0, rt: 0, rk: 0, rf: 0, la: 0, lo: 10, le: 0, ra: 0, ro: 10, re: 0, lift: 0, free: 0, hipY: 0.95 };
const P = (p: Partial<Pose>): Pose => ({ ...Z, ...p });
export const mix = (a: Pose, b: Pose, k: number): Pose => {
  const o = {} as Pose;
  for (const q of Object.keys(Z) as (keyof Pose)[]) o[q] = a[q] + (b[q] - a[q]) * k;
  return o;
};
const c01 = (x: number) => Math.min(1, Math.max(0, x));
const sm = (x: number) => { x = c01(x); return x * x * (3 - 2 * x); };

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
const CROUCH = P({ lt: 92, lk: 112, lf: 20, rt: 38, rk: 118, rf: -50, lean: 32, curl: 20, head: -28, la: 22, le: 58, ra: 8, re: 64 });
const RISE = P({ lt: 66, lk: 82, lf: -20, rt: -16, rk: 30, rf: -34, lean: 10, curl: 4, head: 6, la: -42, le: 46, ra: 74, re: 52, lo: 22, ro: 18 });
const SERVO = P({ lt: 22, lk: 24, lf: -42, rt: -12, rk: 12, rf: -48, lean: -4, curl: -8, head: 16, la: -32, le: 14, ra: -26, re: 14, lo: 30, ro: 30 });
const FALL = P({ lt: 38, lk: 46, lf: -14, rt: 4, rk: 46, rf: -24, lean: 9, curl: 6, head: -14, la: 46, le: 34, ra: -34, re: 42, lo: 52, ro: 48 });
const LAND = P({ lt: 82, lk: 98, lf: 14, rt: 48, rk: 108, rf: -28, lean: 38, curl: 20, head: -22, la: 20, le: 22, ra: -38, re: 30, lo: 34, ro: 30 });
const BALL = P({ lt: 124, lk: 138, rt: 116, rk: 134, lean: 44, curl: 40, head: 48, la: 62, le: 92, ra: 62, re: 92 });
const HANG = P({ free: 1, hipY: 0.9, lt: 12, lk: 24, lf: -38, rt: -4, rk: 16, rf: -42, lean: -2, curl: -4, head: 14, la: 168, le: 12, ra: 168, re: 12, lo: 6, ro: 6, yaw: 50 });
const PULL = P({ free: 1, hipY: 0.94, lt: 70, lk: 92, lf: -12, rt: -8, rk: 30, rf: -40, lean: 30, curl: 16, head: -22, la: 68, le: 74, ra: 68, re: 74, lo: 12, ro: 12, yaw: 38 });
const KNEE = P({ lt: 96, lk: 104, lf: 8, rt: 26, rk: 112, rf: -42, lean: 48, curl: 14, head: -32, la: 44, le: 16, ra: 40, re: 22, yaw: 14 });

/** Ermittelt aus dem Spielzustand die Zielpose. `time` in Sekunden. */
export function poseFor(p: Player, time: number): { pose: Pose; blend: number; ik: number } {
  const v = Math.abs(p.vx);
  switch (p.state) {
    case 'ground': {
      if (p.low) {
        if (v < 0.25) return { pose: CROUCH, blend: 14, ik: 0 };
        const s = Math.sin(p.travel * 5.2);
        return { pose: { ...CROUCH, lt: 62 + s * 30, rt: 62 - s * 30, lk: 104 + s * 8, rk: 104 - s * 8, lf: 0, rf: 0, la: 20 - s * 18, ra: 20 + s * 18 }, blend: 16, ik: 0 };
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
      const pose = p.forceKind === 'door'
        ? seq([[0, IDLE], [0.16, low], [0.42, { ...low, lean: 44 }], [0.82, up], [0.93, up], [1, IDLE]], k)
        : seq([[0, IDLE], [0.18, grip], [0.36, grip], [0.62, pull], [0.8, pull], [1, IDLE]], k);
      return { pose: { ...pose, curl: pose.curl + (k > 0.15 && k < 0.8 ? sh : 0) }, blend: 26, ik: 0 };
    }
    case 'use': return { pose: P({ ...IDLE, yaw: 62, head: 10, la: 22, le: 70, ra: 26, re: 76, curl: 8 }), blend: 9, ik: 0 };
    default: return { pose: FALL, blend: 10, ik: 0 };
  }
}
