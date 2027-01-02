import { STEAM, steamAge, steamAt } from './sim/level';
import type { GameEvent } from './sim/player';

/** Alle Klänge entstehen live per WebAudio, es gibt keine Sounddateien. */
export class Sound {
  private c?: AudioContext; private out!: GainNode; private noise!: AudioBuffer;
  muted = false;
  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = this.c = new AudioContext();
    this.out = c.createGain(); this.out.gain.value = 0.55;
    const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Wind
    const w = c.createBufferSource(); w.buffer = this.noise; w.loop = true; w.playbackRate.value = 0.6;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.9;
    const g = c.createGain(); g.gain.value = 0.1; w.connect(f).connect(g).connect(this.out); w.start();
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 240; lfo.connect(lg).connect(f.frequency); lfo.start();
    // Dunkler Synth-Teppich: zwei Akkorde im langsamen Wechsel
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 4;
    const pg = c.createGain(); pg.gain.value = 0.05; lp.connect(pg).connect(this.out);
    const pl = c.createOscillator(), plg = c.createGain(); pl.frequency.value = 0.05; plg.gain.value = 220; pl.connect(plg).connect(lp.frequency); pl.start();
    const a = [55, 82.4, 110, 130.8, 164.8], b = [43.65, 87.3, 103.8, 130.8, 155.6];
    a.forEach((hz, i) => { for (const det of [-6, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.frequency.value = hz; o.connect(lp); o.start();
      for (let t = 0; t < 400; t++) o.frequency.setTargetAtTime(t % 2 ? a[i] : b[i], c.currentTime + 9 * (t + 1), 0.5);
    } });
  }
  toggle() { this.muted = !this.muted; if (this.c) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.c.currentTime, 0.05); }
  private burst(hz: number, q: number, vol: number, len: number, type: BiquadFilterType = 'bandpass', to = hz) {
    const c = this.c; if (!c) return; const t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, len + 0.05);
  }
  private tone(a: number, b: number, vol: number, len: number, type: OscillatorType = 'sine', delay = 0) {
    const c = this.c; if (!c) return; const t = c.currentTime + delay, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.05);
  }
  /** Anschwellen und Abklingen: Spitze nach `up` Sekunden, danach fällt die Tonhöhe wie bei etwas, das vorbeirast */
  private swell(up: number, down: number, vol: number, a: number, peak: number, b: number, type?: OscillatorType) {
    const c = this.c; if (!c) return; const t = c.currentTime, g = c.createGain(), end = t + up + down;
    g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(vol, t + up); g.gain.exponentialRampToValueAtTime(0.0008, end);
    const bend = (q: AudioParam) => { q.setValueAtTime(a, t); q.exponentialRampToValueAtTime(peak, t + up); q.exponentialRampToValueAtTime(b, t + up + down * 0.6); };
    if (type) { const o = c.createOscillator(), f = c.createBiquadFilter(); o.type = type; f.type = 'lowpass'; f.frequency.value = 700; bend(o.frequency); o.connect(f).connect(g); o.start(t); o.stop(end); }
    else { const s = c.createBufferSource(), f = c.createBiquadFilter(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.6; bend(f.frequency); s.connect(f).connect(g); s.start(t, Math.random()); s.stop(end); }
    g.connect(this.out);
  }
  private hum?: { g: GainNode; o: OscillatorNode[]; f: BiquadFilterNode };
  /** Triebwerk des Gleiters, 0 = aus */
  engine(k: number) {
    const c = this.c; if (!c) return;
    if (!this.hum) {
      if (k <= 0) return;
      const g = c.createGain(), f = c.createBiquadFilter(), n = c.createBufferSource(), ng = c.createGain(), o = [46, 69.5].map(hz => { const q = c.createOscillator(); q.type = 'sawtooth'; q.frequency.value = hz; q.connect(f); q.start(); return q; });
      g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 200; n.buffer = this.noise; n.loop = true; ng.gain.value = 0.8; n.connect(ng).connect(f); n.start(); f.connect(g).connect(this.out); this.hum = { g, o, f };
    }
    const h = this.hum, t = c.currentTime; h.g.gain.setTargetAtTime(k * 0.16, t, 0.25); h.f.frequency.setTargetAtTime(120 + k * 420, t, 0.3); h.o.forEach((q, i) => q.frequency.setTargetAtTime([46, 69.5][i] * (0.6 + k * 0.6), t, 0.4));
  }
  private vents?: { out: GainNode; air: GainNode; body: GainNode; hz: BiquadFilterNode; pan: StereoPannerNode; on: boolean }[];
  /** Dampfdüsen: zischen kurz vor, schlagen dumpf los, fauchen, laufen aus. Je näher an `x`, desto lauter */
  jets(time: number, x: number) {
    const c = this.c; if (!c) return; const t = c.currentTime;
    this.vents ??= STEAM.map((_, i) => {
      const out = c.createGain(), air = c.createGain(), body = c.createGain(), hz = c.createBiquadFilter(), low = c.createBiquadFilter(), ring = c.createBiquadFilter(), rg = c.createGain(), pan = c.createStereoPanner(), n = c.createBufferSource();
      n.buffer = this.noise; n.loop = true; n.playbackRate.value = 0.94 + i * 0.05; n.start(0, i * 0.6);
      hz.type = 'bandpass'; hz.Q.value = 0.5; low.type = 'lowpass'; low.frequency.value = 520; low.Q.value = 1.5;
      ring.type = 'bandpass'; ring.frequency.value = 1050 + i * 90; ring.Q.value = 7; rg.gain.value = 0.9; // die Düse selbst klingt mit
      out.gain.value = air.gain.value = body.gain.value = 0;
      n.connect(hz).connect(air).connect(out); n.connect(low).connect(body); n.connect(ring).connect(rg).connect(body); body.connect(out); out.connect(pan).connect(this.out);
      return { out, air, body, hz, pan, on: false };
    });
    STEAM.forEach((s, i) => {
      const v = this.vents![i], near = Math.max(0, 1 - Math.abs(s.x - x) / 12) ** 2, [on, off] = steamAge(s, time), hot = on >= 0;
      const kick = hot && !v.on && on < 0.1; v.on = hot; if (!near && v.out.gain.value < 1e-4) return;
      const soft = hot ? 0.01 : 0.05, flutter = 0.85 + Math.random() * 0.3;
      // Ohne neues Bild (Pause, anderer Tab) verstummt die Düse von selbst
      v.out.gain.cancelScheduledValues(t); v.out.gain.setTargetAtTime(near, t, 0.04); v.out.gain.setTargetAtTime(0, t + 0.25, 0.08);
      v.air.gain.setTargetAtTime(hot ? (0.75 + 0.5 * Math.exp(-on * 7)) * flutter : Math.max(0.26 * Math.exp(-off * 3.2), steamAt(s, time) * 0.4), t, soft);
      v.body.gain.setTargetAtTime(hot ? (1.5 + 0.9 * Math.exp(-on * 5)) * flutter : 0, t, soft);
      v.hz.frequency.setTargetAtTime(hot ? 2300 + 2600 * Math.exp(-on * 5) : 4600 - 2200 * Math.exp(-off * 1.5), t, 0.03);
      v.pan.pan.setTargetAtTime(Math.max(-0.7, Math.min(0.7, (s.x - x) / 10)), t, 0.05);
      if (kick && near > 0.02) { this.tone(105, 34, 0.75 * near, 0.3); this.burst(900, 0.7, 0.55 * near, 0.16, 'lowpass', 160); }
    });
  }
  private winch?: GainNode;
  /** Aufzugmotor: läuft hoch, brummt die Fahrt durch und läuft beim Halt aus. Zur Sicherheit endet er nach 8 s von selbst */
  private motor(on: boolean) {
    const c = this.c; if (!c) return; const t = c.currentTime;
    if (this.winch) { this.winch.gain.cancelScheduledValues(t); this.winch.gain.setTargetAtTime(0, t, 0.12); this.winch = undefined; }
    if (!on) return;
    const g = this.winch = c.createGain(), f = c.createBiquadFilter(), n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(), end = t + 8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 0.8); g.gain.setValueAtTime(0.8, end - 0.5); g.gain.linearRampToValueAtTime(0, end);
    f.type = 'lowpass'; f.frequency.value = 420; f.connect(g);
    for (const [hz, v] of [[52, 0.22], [78.6, 0.14], [157, 0.05]]) { const o = c.createOscillator(), q = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 0.55, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.9); q.gain.value = v; o.connect(q).connect(f); o.start(t); o.stop(end); }
    n.buffer = this.noise; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 520; nf.Q.value = 0.8; ng.gain.value = 0.5; n.connect(nf).connect(ng).connect(g); n.start(t); n.stop(end);
    g.connect(this.out);
  }
  private voice?: GainNode;
  hush() { const c = this.c; if (c && this.voice) this.voice.gain.setTargetAtTime(0, c.currentTime, 0.02); this.voice = undefined; }
  /** Funkspruch: Knacken, dann Silben ohne Worte durch einen engen Lautsprecher. `cut`: reißt im Rauschen ab */
  radio(far: boolean, len: number, cut: boolean) {
    const c = this.c; if (!c) return; this.hush();
    const t0 = c.currentTime, v = this.voice = c.createGain(), band = c.createBiquadFilter(), say = Math.min(len - 0.7, len * 0.85);
    v.gain.value = far ? 0.3 : 0.2; band.type = 'bandpass'; band.frequency.value = far ? 1500 : 700; band.Q.value = far ? 1.4 : 0.5; band.connect(v).connect(this.out);
    const hiss = (at: number, d: number, k: number) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.noise; g.gain.value = k; s.connect(g).connect(band); s.start(at, Math.random(), d); };
    if (far) { hiss(t0, 0.12, 0.9); hiss(t0, say, 0.06); hiss(t0 + say, cut ? 0.7 : 0.1, cut ? 1.4 : 0.8); }
    for (let t = t0 + 0.18; t < t0 + say; ) {
      const d = 0.07 + Math.random() * 0.09, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), hz = (far ? 205 : 135) * (0.88 + Math.random() * 0.26);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, t); o.frequency.linearRampToValueAtTime(hz * (0.9 + Math.random() * 0.15), t + d);
      f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(450 + Math.random() * 900, t); f.frequency.linearRampToValueAtTime(450 + Math.random() * 1300, t + d);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.6, t + 0.015); g.gain.linearRampToValueAtTime(0, t + d); o.connect(f).connect(g).connect(band); o.start(t); o.stop(t + d + 0.02);
      t += d + (Math.random() < 0.16 ? 0.16 : 0.025);
    }
  }
  play(e: GameEvent | 'ui' | 'in' | 'out' | 'flyby' | 'horn' | 'hauler' | 'brake' | 'slam') {
    const r = 0.9 + Math.random() * 0.2;
    switch (e) {
      case 'step': this.burst(900 * r, 1.5, 0.16, 0.07); this.tone(95 * r, 55, 0.18, 0.07); this.tone(1700 * r, 1500, 0.012, 0.12, 'triangle'); break;
      case 'jump': this.burst(700, 0.7, 0.14, 0.14, 'bandpass', 1300); break;
      case 'servo': this.tone(140, 900, 0.16, 0.38, 'sawtooth'); this.tone(70, 40, 0.5, 0.3); this.burst(1200, 0.6, 0.4, 0.45, 'bandpass', 4200); break;
      case 'land': this.tone(110, 45, 0.4, 0.13); this.burst(600, 0.8, 0.22, 0.1); break;
      case 'hardland': this.tone(90, 32, 0.75, 0.28); this.burst(380, 0.7, 0.5, 0.25); this.tone(620, 590, 0.03, 0.5, 'triangle'); break;
      case 'roll': this.burst(500, 0.6, 0.22, 0.35, 'bandpass', 260); break;
      case 'cover': this.burst(620, 0.7, 0.2, 0.2, 'bandpass', 300); this.tone(95, 60, 0.16, 0.1); break;
      case 'grab': this.burst(1300, 2, 0.24, 0.07); this.tone(210, 170, 0.14, 0.1, 'triangle'); break;
      case 'climb': this.burst(460, 0.8, 0.13, 0.42); break;
      case 'force': this.tone(60, 130, 0.3, 1.1, 'sawtooth'); this.burst(2400, 5, 0.16, 1.2, 'bandpass', 900); break;
      case 'forced': this.tone(80, 30, 0.8, 0.4); this.burst(900, 0.6, 0.6, 0.4, 'bandpass', 200); this.tone(430, 410, 0.07, 0.9, 'triangle'); break;
      case 'pickup': [660, 880, 1320].forEach((h, i) => this.tone(h, h, 0.1, 0.35, 'triangle', i * 0.08)); break;
      case 'denied': case 'empty': this.tone(170, 120, 0.13, 0.16, 'square'); this.tone(150, 100, 0.13, 0.18, 'square', 0.14); break;
      case 'dock': this.tone(220, 440, 0.1, 0.3, 'triangle'); this.burst(3000, 3, 0.07, 0.4); break;
      case 'exit': [220, 277, 330, 440].forEach((h, i) => this.tone(h, h, 0.1, 1.4, 'triangle', i * 0.15)); break;
      case 'shoot': this.burst(1500 * r, 0.5, 0.8, 0.16, 'lowpass', 240); this.tone(190, 48, 0.5, 0.13, 'square'); this.burst(3200, 1, 0.1, 0.5, 'bandpass', 700); break;
      case 'gshoot': this.burst(2200 * r, 0.6, 0.55, 0.14, 'lowpass', 300); this.tone(260, 70, 0.3, 0.1, 'square'); break;
      case 'gaim': this.tone(700, 1500, 0.05, 0.6, 'sine'); break;
      case 'lock': for (const d of [0, 0.1, 0.2]) this.tone(2300, 2300, 0.06, 0.05, 'square', d); break;
      case 'reload': this.burst(2600, 4, 0.16, 0.05); setTimeout(() => this.burst(1700, 5, 0.22, 0.06), 620); setTimeout(() => this.burst(2900, 5, 0.25, 0.05), 1100); break;
      case 'dry': this.burst(3400, 6, 0.14, 0.03); break;
      case 'rush': this.tone(70, 190, 0.3, 0.6, 'sawtooth'); this.burst(300, 1, 0.3, 0.6, 'bandpass', 1400); for (const d of [0.35, 0.45]) this.tone(1150, 1150, 0.07, 0.06, 'square', d); break;
      case 'slam': this.tone(85, 30, 0.9, 0.35); this.burst(900, 0.6, 0.7, 0.3, 'bandpass', 200); break;
      case 'swing': this.burst(700, 1.1, 0.16, 0.15, 'bandpass', 1700); break;
      case 'heavy': this.tone(90, 420, 0.2, 0.3, 'sawtooth'); break;
      case 'dash': this.tone(200, 760, 0.13, 0.3, 'sawtooth'); this.burst(1500, 0.7, 0.34, 0.35, 'bandpass', 3800); break;
      case 'hit': this.tone(150 * r, 55, 0.5, 0.11); this.burst(850, 0.9, 0.4, 0.08); break;
      case 'kill': case 'takedown': this.tone(120, 38, 0.6, 0.26); this.burst(500, 0.8, 0.4, 0.2); break;
      case 'clank': this.tone(1250 * r, 1180, 0.13, 0.3, 'triangle'); this.burst(3600, 3, 0.3, 0.08); break;
      case 'break': this.tone(95, 32, 0.8, 0.4); this.burst(2600, 0.6, 0.7, 0.45, 'bandpass', 500); this.tone(760, 690, 0.1, 0.7, 'triangle'); break;
      case 'huh': this.tone(520, 620, 0.09, 0.16, 'square'); break;
      case 'alert': [740, 1110].forEach((h, i) => this.tone(h, h, 0.11, 0.18, 'square', i * 0.1)); break;
      case 'hurt': this.tone(210, 75, 0.45, 0.2, 'sawtooth'); this.burst(700, 0.8, 0.4, 0.12); break;
      case 'die': this.tone(160, 32, 0.6, 0.9, 'sawtooth'); this.burst(400, 0.6, 0.4, 0.5); break;
      case 'cloak': this.tone(320, 1250, 0.1, 0.35, 'sine'); this.burst(5200, 2, 0.12, 0.4, 'bandpass', 1500); break;
      case 'uncloak': this.tone(1100, 280, 0.08, 0.28, 'sine'); this.burst(1500, 2, 0.1, 0.25, 'bandpass', 4200); break;
      case 'alarm': for (const d of [0, 0.3, 0.6]) { this.tone(880, 880, 0.12, 0.14, 'square', d); this.tone(660, 660, 0.12, 0.14, 'square', d + 0.15); } this.tone(90, 34, 0.8, 0.3); break;
      case 'gust': this.burst(260, 0.8, 0.5, 3.4, 'bandpass', 900); break;
      case 'enter': break;
      case 'liftdoor': this.burst(700, 0.8, 0.2, 0.36, 'bandpass', 1900); this.tone(210, 150, 0.07, 0.3, 'sawtooth'); this.tone(140, 60, 0.3, 0.12, 'sine', 0.32); break;
      case 'liftgo': this.tone(92, 40, 0.6, 0.35); this.motor(true); break;
      case 'storey': this.burst(420, 1, 0.34, 0.16, 'bandpass', 160); this.tone(78, 46, 0.3, 0.14); break;
      case 'liftstop': this.motor(false); this.tone(74, 34, 0.7, 0.4); this.burst(900, 0.7, 0.24, 0.3, 'bandpass', 240); [880, 1175].forEach((h, i) => this.tone(h, h, 0.07, 0.5, 'triangle', 0.12 + i * 0.16)); break;
      case 'plunge': this.swell(0.7, 0.5, 1.1, 260, 1500, 420); break;
      case 'rung': this.tone(430 * r, 400, 0.13, 0.14, 'triangle'); this.burst(1900, 2, 0.3, 0.06); break;
      case 'checkpoint': this.tone(440, 660, 0.07, 0.4, 'triangle'); break;
      case 'flyby': this.swell(0.42, 0.9, 2.6, 900, 2600, 260); this.swell(0.42, 0.9, 1.1, 190, 210, 90, 'sawtooth'); break;
      case 'horn': for (const d of [0, 0.5]) for (const h of [98, 123.5, 147]) this.tone(h, h * 0.99, 0.55, d ? 0.9 : 0.32, 'sawtooth', d); break;
      case 'hauler': this.swell(0.35, 1.5, 3.2, 130, 520, 90); this.swell(0.3, 1.6, 1.8, 42, 46, 30, 'sawtooth'); break;
      case 'slam': this.tone(95, 34, 1.1, 0.55, 'sine'); this.swell(0.03, 0.9, 1.6, 300, 1100, 240); break;
      case 'brake': this.swell(0.9, 1.6, 1.1, 500, 1700, 420); this.tone(150, 330, 0.12, 1.1, 'sawtooth'); break;
      case 'ui': this.tone(900, 860, 0.05, 0.05, 'square'); break;
      case 'in': this.tone(130, 520, 0.16, 0.35, 'sawtooth'); this.burst(2600, 4, 0.2, 0.2); this.tone(880, 880, 0.08, 0.3, 'triangle', 0.25); break;
      case 'out': this.tone(480, 130, 0.13, 0.3, 'sawtooth'); break;
    }
  }
}
