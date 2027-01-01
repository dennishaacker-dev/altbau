/**
 * VORLÄUFIG: Steuerung fürs Handy.
 * Entfernen: diese Datei und touch.css löschen, dann alle mit `TOUCH` markierten Stellen (grep -rn TOUCH src).
 */
import './touch.css';
import type { Btn, Input } from './input';

const html = document.documentElement;
/** Hochkant liegt das Bild oben und die Tasten darunter. */
export const portrait = () => html.classList.contains('touch') && innerHeight > innerWidth;
export const viewHeight = () => (portrait() ? Math.round(innerWidth * 0.8) : innerHeight);
export const isTouch = () => html.classList.contains('touch');

export function initTouch(input: Input, onLayout: () => void, unlockAudio: () => void) {
  const el = document.createElement('div');
  el.id = 'touch';
  el.innerHTML = `<div id="zone"><div id="ring"><i></i></div></div>
    <button data-b="use" aria-label="Benutzen">X</button><button data-b="roll" aria-label="Rollen">B</button>
    <button data-b="jump" aria-label="Springen">A</button><button data-b="melee" aria-label="Schlagen">Y</button>
    <button data-b="shoot" aria-label="Schießen">R</button><button data-b="cloak" aria-label="Tarnhaut">T</button><button data-b="menu" aria-label="Pause">II</button>`;
  document.body.append(el);
  const zone = el.querySelector<HTMLElement>('#zone')!, ring = el.querySelector<HTMLElement>('#ring')!, knob = ring.querySelector<HTMLElement>('i')!;
  const v = input.virtual, R = 46;

  const enable = () => {
    input.device = 'touch';
    if (!isTouch()) { html.classList.add('touch'); onLayout(); }
  };
  if (matchMedia('(pointer: coarse)').matches) enable();
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enable(); }, true);
  // Browser geben Ton nur direkt in einer Berührung frei
  addEventListener('pointerup', e => { if (e.pointerType === 'touch') unlockAudio(); }, true);
  addEventListener('contextmenu', e => { if (isTouch()) e.preventDefault(); });

  // Stick entsteht dort, wo der Daumen aufsetzt
  let id = -1, ox = 0, oy = 0;
  const release = () => { id = -1; v.x = v.y = 0; ring.removeAttribute('style'); knob.style.transform = ''; };
  zone.addEventListener('pointerdown', e => {
    if (id !== -1) return;
    id = e.pointerId; zone.setPointerCapture(id); ox = e.clientX; oy = e.clientY;
    const r = zone.getBoundingClientRect();
    ring.style.left = `${ox - r.left}px`; ring.style.top = `${oy - r.top}px`; ring.style.bottom = 'auto';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - ox, dy = oy - e.clientY, d = Math.hypot(dx, dy) || 1, k = Math.min(1, R / d);
    knob.style.transform = `translate(${dx * k}px, ${-dy * k}px)`;
    const x = dx * k / R, y = dy * k / R;
    v.x = Math.abs(x) < 0.25 ? 0 : Math.sign(x) * Math.min(1, Math.abs(x) * 1.25);
    // Hoch/Runter nur bei deutlicher Bewegung, sonst duckt man sich beim Laufen aus Versehen
    v.y = Math.abs(y) > 0.72 ? Math.sign(y) : 0;
  });
  for (const t of ['pointerup', 'pointercancel'] as const) zone.addEventListener(t, e => { if (e.pointerId === id) release(); });

  const buttons = el.querySelectorAll<HTMLElement>('[data-b]');
  buttons.forEach(b => {
    const n = b.dataset.b as Btn, off = () => { v.held.delete(n); b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); v.held.add(n); v.tapped.add(n); b.classList.add('on'); });
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  });

  let shown = true;
  const skin = el.querySelector<HTMLElement>('[data-b=cloak]')!;
  return (playing: boolean, canUse: boolean, hasSkin: boolean) => {
    skin.style.visibility = hasSkin ? '' : 'hidden';
    const show = playing && input.device === 'touch';
    if (show !== shown) {
      shown = show; el.style.display = show ? '' : 'none';
      if (!show) { release(); v.held.clear(); buttons.forEach(b => b.classList.remove('on')); }
    }
    buttons[0].classList.toggle('hint', canUse);
  };
}
