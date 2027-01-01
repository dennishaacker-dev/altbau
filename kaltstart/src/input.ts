import type { Intent } from './sim/player';

export type Btn = 'jump' | 'roll' | 'use' | 'melee' | 'shoot' | 'cloak' | 'menu' | 'up' | 'down' | 'left' | 'right';
const KEYS: Record<string, Btn> = {
  Space: 'jump', KeyK: 'roll', ShiftLeft: 'roll', ShiftRight: 'roll', KeyE: 'use', KeyX: 'use', KeyJ: 'melee', KeyL: 'shoot', KeyF: 'shoot', KeyQ: 'cloak', KeyC: 'cloak', Enter: 'jump', Escape: 'menu', KeyM: 'menu', Tab: 'menu',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
// Standard-Belegung: 0 = A/Kreuz, 1 = B/Kreis, 2 = X/Quadrat, 3 = Y/Dreieck, 7 = RT, 9 = Menü, 12–15 = Steuerkreuz
const PAD: [number, Btn][] = [[0, 'jump'], [1, 'roll'], [5, 'roll'], [2, 'use'], [3, 'melee'], [7, 'shoot'], [4, 'cloak'], [6, 'cloak'], [9, 'menu'], [8, 'menu'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
const LABEL: Record<'pad' | 'key' | 'touch', Partial<Record<Btn, string>>> = {
  pad: { jump: 'A', roll: 'B', use: 'X', melee: 'Y', shoot: 'RT', cloak: 'LB', menu: '☰', up: '↑' }, key: { jump: 'Leertaste', roll: 'Umschalt', use: 'E', melee: 'J', shoot: 'L', cloak: 'Q', menu: 'Esc', up: 'W' },
  touch: { jump: 'A', roll: 'B', use: 'X', melee: 'Y', shoot: 'R', cloak: 'T', menu: 'II', up: '↑' }, // TOUCH
};

export class Input {
  device: 'pad' | 'key' | 'touch' = 'key';
  /** TOUCH: wird von touch.ts gefüllt */
  virtual = { x: 0, y: 0, held: new Set<Btn>(), tapped: new Set<Btn>() };
  private keys = new Set<Btn>(); private tapped = new Set<Btn>();
  private was = new Set<Btn>(); private now = new Set<Btn>(); private fresh = new Set<Btn>();
  private ax = 0; private ay = 0;
  constructor() {
    addEventListener('keydown', e => { const b = KEYS[e.code]; if (!b) return; e.preventDefault(); this.device = 'key'; if (!e.repeat) { this.keys.add(b); this.tapped.add(b); } });
    addEventListener('keyup', e => { const b = KEYS[e.code]; if (b) this.keys.delete(b); });
    addEventListener('blur', () => this.keys.clear());
  }
  private pad() {
    // Auf manchen Einbettungen ist die Gamepad-Schnittstelle gesperrt und wirft einen Fehler
    try { return [...navigator.getGamepads()].find(p => p && p.connected && p.mapping === 'standard') ?? [...navigator.getGamepads()].find(p => p?.connected) ?? null; } catch { return null; }
  }
  poll() {
    this.was = this.now; this.now = new Set([...this.keys, ...this.tapped]); this.tapped.clear();
    this.ax = (this.now.has('right') ? 1 : 0) - (this.now.has('left') ? 1 : 0);
    this.ay = (this.now.has('up') ? 1 : 0) - (this.now.has('down') ? 1 : 0);
    const v = this.virtual; // TOUCH (bis v.tapped.clear)
    for (const b of [...v.held, ...v.tapped]) this.now.add(b);
    if (v.x) this.ax = v.x;
    if (v.y) this.ay = v.y;
    v.tapped.clear();
    const p = this.pad();
    if (p) {
      for (const [n, b] of PAD) if (p.buttons[n]?.pressed) { this.now.add(b); this.device = 'pad'; }
      const x = p.axes[0] ?? 0, y = -(p.axes[1] ?? 0), m = Math.hypot(x, y);
      if (m > 0.25) {
        this.device = 'pad'; if (Math.abs(x) > 0.22) this.ax = Math.sign(x) * Math.min(1, (Math.abs(x) - 0.15) / 0.75);
        this.ay = y;
        if (y > 0.6) this.now.add('up'); if (y < -0.6) this.now.add('down');
      }
      if (p.buttons[14]?.pressed) this.ax = -1; if (p.buttons[15]?.pressed) this.ax = 1;
      if (p.buttons[12]?.pressed) this.ay = 1; if (p.buttons[13]?.pressed) this.ay = -1;
    }
    for (const b of this.now) if (!this.was.has(b)) this.fresh.add(b);
  }
  /** Einmaliges Drücken abholen */
  hit(b: Btn) { return this.fresh.delete(b); }
  peek(b: Btn) { return this.fresh.has(b); }
  clear() { this.fresh.clear(); }
  label(b: Btn) { return LABEL[this.device][b] ?? ''; }
  intent(): Intent {
    return { x: this.ax, y: this.ay, jump: this.now.has('jump'), jumpPressed: this.hit('jump'), rollPressed: this.hit('roll'), usePressed: this.hit('use'),
      roll: this.now.has('roll'), melee: this.now.has('melee'), meleePressed: this.hit('melee'), shootPressed: this.hit('shoot'), cloakPressed: this.hit('cloak') };
  }
  rumble(strong: number, weak: number, ms: number) {
    const a = this.pad()?.vibrationActuator;
    a?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }
}
