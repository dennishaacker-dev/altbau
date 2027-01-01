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
  play(e: GameEvent | 'ui' | 'in' | 'out') {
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
      case 'steam': this.burst(3400 * r, 0.5, 0.16, 1.1, 'bandpass', 2200); break;
      case 'enter': this.tone(70, 48, 0.25, 0.5); this.burst(300, 0.7, 0.15, 0.5); break;
      case 'checkpoint': this.tone(440, 660, 0.07, 0.4, 'triangle'); break;
      case 'ui': this.tone(900, 860, 0.05, 0.05, 'square'); break;
      case 'in': this.tone(130, 520, 0.16, 0.35, 'sawtooth'); this.burst(2600, 4, 0.2, 0.2); this.tone(880, 880, 0.08, 0.3, 'triangle', 0.25); break;
      case 'out': this.tone(480, 130, 0.13, 0.3, 'sawtooth'); break;
    }
  }
}
