import { IMPLANTS, SLOTS, type ImplantId } from './sim/cyberware';
import type { Find, Game } from './sim/game';
import { T } from './sim/player';
import type { Input } from './input';
import { ROOMS } from './sim/level';
import { drawMap } from './map';

const $ = (id: string) => document.getElementById(id)!;
const FINDS: [Find, string][] = [['shard', 'Datensplitter'], ['chip', 'Neuralchip'], ['cell', 'Energiezelle'], ['servos', 'Beinservos'], ['shard2', 'Fahndungsbefehl'], ['shard3', 'Lieferschein'], ['skin', 'Tarnhaut'], ['shard4', 'Signalprotokoll']];
export type Screen = 'title' | 'pause' | 'dock' | 'end' | 'intro' | null;

export class Ui {
  screen: Screen = null;
  sel: ImplantId = 'arm';
  note = '';
  /** Gibt es einen Spielstand? */
  saved = false;
  /** Laufender Funkspruch, geht vor Meldungen */
  radio: { who: string; text: string } | null = null;
  onNew = () => {}; onSkip = () => {}; onLook = () => {};
  /** Schöne Grafik an? */
  rich = true;
  onGo = () => {}; onPick = (_id: ImplantId) => {}; onLeave = () => {};
  private cache = new Map<string, string>();
  private denyT = 0;

  /** DOM nur anfassen, wenn sich etwas geändert hat */
  private set(id: string, html: string) { if (this.cache.get(id) !== html) { this.cache.set(id, html); $(id).innerHTML = html; return true; } return false; }

  deny() { this.denyT = 0.4; }

  show(s: Screen, g: Game, input: Input) { this.screen = s; this.render(g, input); }

  render(g: Game, input: Input) {
    const p = $('panel'), s = this.screen;
    p.className = s ? `on ${s === 'pause' ? 'title' : s}` : '';
    $('hud').style.opacity = s === 'title' || s === 'end' || s === 'intro' ? '0' : '1';
    if (!s) { this.set('panel', ''); return; }
    const k = (b: Parameters<Input['label']>[0]) => `<kbd>${input.label(b)}</kbd>`, pad = input.device === 'pad', touch = input.device === 'touch'; // TOUCH: nur `touch`
    if (s === 'intro') {
      if (this.set('panel', `<button class="skip">${touch ? '' : k('jump')}Überspringen</button>`)) this.bind('.skip', () => this.onSkip());
    } else if (s === 'title' || s === 'pause') {
      const html = `<div><h1>${s === 'title' ? 'KALTSTART' : 'PAUSE'}</h1><p class="sub">${s === 'title' ? 'Du lieferst Pakete aus. Für dieses hier jagt dich der ganze Sektor.' : `${ROOMS[g.room].name}. Gespeichert wird an Stationen und beim Raumwechsel.`}</p>${s === 'pause' ? drawMap(g) : ''}
        ${touch ? '<p class="sub hint">Links laufen, nach unten: ducken, nach oben: in Deckung. A springen, B rollen, X benutzen, Y schlagen, R schießen.</p>' : `<div class="keys"><kbd>${pad ? 'Stick' : 'A / D'}</kbd><span>Laufen</span><kbd>${input.label('jump')}</kbd><span>Springen, hochziehen</span>
        <kbd>${input.label('roll')}</kbd><span>Rollen</span><kbd>${pad ? 'Stick ↓' : 'S'}</kbd><span>Ducken an/aus, Kante loslassen</span><kbd>${pad ? 'Stick ↑' : 'W'}</kbd><span>An Wänden in Deckung</span><kbd>${input.label('use')}</kbd><span>Benutzen</span><kbd>${input.label('melee')}</kbd><span>Schlagen, von hinten ausschalten</span><kbd>${input.label('shoot')}</kbd><span>Schießen</span>${g.cyber.owned.has('skin') ? `<kbd>${input.label('cloak')}</kbd><span>Tarnhaut</span>` : ''}</div>`}
        <button class="go">${s === 'title' && !this.saved ? 'Starten' : 'Weiter'}${touch ? '' : `: ${input.label('jump')}`}</button>${s === 'title' && this.saved ? `<button class="go new">Neues Spiel${touch ? '' : `: ${input.label('use')}`}</button>` : ''}<button class="go look">Grafik: ${this.rich ? 'schön' : 'schnell'}${touch ? '' : ` (${input.label('melee')})`}</button></div>`;
      if (this.set('panel', html)) { this.bind('.look', () => this.onLook()); this.bind('.go', () => this.onGo()); if (s === 'title' && this.saved) this.bind('.new', () => this.onNew()); }
    } else if (s === 'dock') {
      const c = g.cyber;
      const html = `<div class="box"><h2>Kalibrierung</h2>
        <div class="load"><span>Belastung ${c.load} von ${c.capacity}</span><div>${Array.from({ length: c.capacity }, (_, i) => `<i class="${i < c.load ? 'f' : ''}"></i>`).join('')}</div></div>
        ${SLOTS.map(sl => {
          const im = Object.values(IMPLANTS).find(i => i.slot === sl.id && c.owned.has(i.id));
          return im ? `<button class="slot ${im.id === this.sel ? 'sel' : ''}" data-id="${im.id}"><span class="s">${sl.name}</span><span>${im.name}</span><span class="${c.has(im.id) ? 'on' : 's'}">${c.has(im.id) ? 'aktiv' : `Last ${im.load}`}</span><p>${im.text}<br>${im.use}</p></button>`
            : `<div class="slot empty"><span>${sl.name}</span><span>kein Modul</span></div>`;
        }).join('')}
        <p class="note">${this.note}</p>${touch ? '<button class="go">Fertig</button>' : `<p class="foot">${k('jump')}ein- oder ausbauen &nbsp; ${k('roll')}fertig</p>`}</div>`;
      if (!this.set('panel', html)) return;
      if (touch) this.bind('.go', () => this.onLeave());
      document.querySelectorAll<HTMLElement>('.slot[data-id]').forEach(e => e.onclick = () => { this.sel = e.dataset.id as ImplantId; this.onPick(this.sel); });
    } else {
      const m = Math.floor(g.time / 60), sec = Math.floor(g.time % 60).toString().padStart(2, '0');
      const html = `<div class="box"><h2>Ende dieser Fassung</h2><p class="sub">Du bist mit dem Paket in der Leitstelle. Was hier passiert, kommt später. Der Spielstand bleibt erhalten.</p><ul class="finds">${FINDS.map(([id, n]) => `<li class="${g.finds.has(id) ? '' : 'no'}"><span>${g.finds.has(id) ? n : 'Nicht entdeckt'}</span><span>${g.finds.has(id) ? 'gefunden' : ''}</span></li>`).join('')}<li><span>Wachen ausgeschaltet</span><span>${g.kills} von ${g.guards.length}</span></li><li><span>Entdeckt worden</span><span>${g.spotted ? `${g.spotted}-mal` : 'nie'}</span></li><li><span>Zeit</span><span>${m}:${sec}</span></li></ul>
        <button class="go">Weiter erkunden${touch ? '' : `: ${input.label('jump')}`}</button><button class="go new">Neues Spiel${touch ? '' : `: ${input.label('use')}`}</button></div>`;
      if (this.set('panel', html)) { this.bind('.go', () => this.onGo()); this.bind('.new', () => this.onNew()); }
    }
  }
  private bind(q: string, f: () => void) { document.querySelector<HTMLElement>(q)!.onclick = f; }

  hud(g: Game, input: Input, dt: number, place: (x: number, y: number) => [number, number]) {
    const c = g.cyber;
    $('hud').classList.toggle('cloak', g.player.cloaked); this.denyT -= dt; $('hud').classList.toggle('deny', this.denyT > 0);
    this.set('cells', c.installed.size ? Array.from({ length: c.energyMax }, (_, i) => { const v = Math.min(1, Math.max(0, c.energy - i)); return `<div class="cell ${v < 1 ? 'part' : ''}"><i style="width:${Math.round(v * 15) / 15 * 100}%"></i></div>`; }).join('') : '');
    this.set('mods', [...c.installed].map(id => `<span class="${id}">${IMPLANTS[id].name}</span>`).join(' + '));
    const p = this.screen ? null : g.prompt, el = $('prompt');
    el.style.display = p ? 'block' : 'none';
    if (p) { this.set('prompt', (p.ok ? `<kbd>${input.label(p.btn ?? 'use')}</kbd>` : '') + p.text); el.className = p.ok ? '' : 'no'; const [x, y] = place(p.x, p.y); el.style.left = `${x}px`; el.style.top = `${y}px`; }
    const pl = g.player;
    this.set('vit', Array.from({ length: T.hp }, (_, i) => `<i class="${i < pl.hp ? 'f' : ''}"></i>`).join(''));
    $('vit').classList.toggle('low', pl.hp === 1);
    this.set('ammo', pl.reloadT > 0 ? '<span>lädt nach</span>' : Array.from({ length: T.mag }, (_, i) => `<i class="${i < pl.mag ? 'f' : ''}"></i>`).join(''));
    // Fragezeichen und Ausrufezeichen über den Wachen
    const near = this.screen ? [] : g.guards.filter(w => w.alive && Math.abs(w.x - pl.x) < 16);
    this.set('marks', near.map(() => '<b></b>').join(''));
    near.forEach((w, n) => {
      const b = $('marks').children[n] as HTMLElement, [mx, my] = place(w.x, w.y + 2.25), s = w.mode === 'fight' ? '!' : w.mode === 'suspect' ? '?' : w.see > 0.03 ? '·' : '';
      if (b.textContent !== s) b.textContent = s;
      b.className = w.mode === 'fight' ? 'red' : ''; b.style.transform = `translate(${mx}px, ${my}px) translate(-50%, -50%)`; b.style.opacity = `${w.mode === 'patrol' ? 0.3 + w.see * 2 : 1}`;
    });
    const r = this.screen && this.screen !== 'intro' ? null : this.radio, on = !!r || (g.messageT > 0 && !this.screen); $('msg').style.opacity = on ? '1' : '0';
    if (on) this.set('msg', r ? `<b class="${r.who === 'Du' ? 'me' : ''}">${r.who}</b>${r.text}` : g.message);
  }
}
