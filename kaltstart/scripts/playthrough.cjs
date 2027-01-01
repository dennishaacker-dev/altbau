// Spielt den Raum über ein simuliertes Gamepad komplett durch: node scripts/playthrough.cjs
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 240, height: 135 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGEERROR', e.message); }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log(m.text().slice(0, 400)); } });
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  const log = await p.evaluate(async () => {
    let count = 0; const k = __ks, out = []; k.manual(true);
    const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    navigator.getGamepads = () => [pad];
    const B = (n, v) => { pad.buttons[n].pressed = v; }, f = (n = 1) => { for (let i = 0; i < n; i++) k.frame(1 / 30, count++ % 30 === 0); };
    const tap = n => { B(n, true); f(2); B(n, false); f(2); };
    const P = () => k.game.player;
    const note = s => out.push(`${s}: x=${P().x.toFixed(1)} y=${P().y.toFixed(1)} Energie=${k.game.cyber.energy.toFixed(1)} Module=[${[...k.game.cyber.installed]}] Funde=[${[...k.game.finds]}] Wachen=${k.game.kills} Tode=${k.game.deaths}`);
    // läuft Richtung dir, springt an Hindernissen und am Schacht
    const go = (dir, until, max = 900, hop = () => false) => {
      pad.axes[0] = dir; let hold = 0, rest = 0;
      for (let i = 0; i < max; i++) {
        const q = P(), pit = dir > 0 ? q.x > 8.1 && q.x < 8.8 : q.x < 12.9 && q.x > 12.2;
        if (hold > 0) { if (--hold === 0) { B(0, false); rest = 6; } } else if (rest > 0) rest--; else if (pit || hop(q) || (q.state !== 'air' && Math.abs(q.vx) < 0.1 && i > 6)) { B(0, true); hold = 16; }
        f(); if (until(P())) { pad.axes[0] = 0; B(0, false); f(12); return true; }
      }
      pad.axes[0] = 0; B(0, false); return false;
    };
    const must = (ok, s) => { note((ok ? 'OK   ' : 'FEHLER ') + s); if (!ok) throw Error(out.join('\n')); };
    // Wachzone: schießt auf Wachen vor sich, schlägt mit dem Kraftarm zu, rollt vor Schüssen weg
    const brawl = () => {
      let hold = 0;
      for (let i = 0; i < 2600; i++) {
        const q = P(), foe = k.game.guards.find(g => g.alive && g.x > q.x - 1 && g.x - q.x < 9 && Math.abs(g.y - q.y) < 1);
        for (const n of [1, 3, 7]) B(n, false);
        pad.axes[0] = 1;
        if (foe && foe.shield) { const d = foe.x - q.x; pad.axes[0] = d < 1.3 ? 0 : 1; if (d < 1.5 && i % 24 < 12) B(3, true); }
        else if (foe) { pad.axes[0] = 0; if (foe.charge > 0.75 && q.state === 'ground') { pad.axes[0] = 1; B(1, true); } else B(7, i % 9 < 2); }
        if (hold > 0) { if (--hold === 0) B(0, false); } else if ((!foe || foe.x - q.x > 1.5) && pad.axes[0] && q.state !== 'air' && Math.abs(q.vx) < 0.1 && i % 12 === 0) { B(0, true); hold = 9; }
        f();
        if (q.x > 71 && q.y === 0) { for (const n of [0, 1, 3, 7]) B(n, false); pad.axes[0] = 0; f(10); if (Math.abs(P().x - 71.5) > 0.8) go(-1, q => q.x < 72, 60); return true; }
      }
      return false;
    };
    f(3); tap(0); must(k.ui.screen === null, 'Start mit A');
    must(go(1, q => q.x > 14.1 && q.y === 0), 'Station erreicht');
    tap(2); must(k.ui.screen === 'dock', 'Station geöffnet');
    tap(0); must(k.game.cyber.has('arm'), 'Kraftarm eingebaut');
    tap(13); tap(0); must(!k.game.cyber.has('legs'), 'Beinservos abgelehnt, Last zu hoch');
    tap(1); must(k.ui.screen === null, 'Station verlassen');
    go(1, q => q.x > 18.3, 200); tap(2); f(75); must(k.game.doorOpen === 1, 'Tor aufgestemmt');
    must(go(1, q => k.game.finds.has('chip'), 400), 'Neuralchip');
    must(go(-1, q => q.x < 15.2, 400), 'zurück zur Station');
    tap(2); k.ui.sel = 'legs'; tap(0); tap(1); must(k.game.cyber.installed.size === 2, 'beide Implantate aktiv');
    must(go(1, q => q.y > 5.1 && q.state === 'ground', 400, q => q.state === 'ground' && q.x > 15.3 && q.x < 16), 'Steg per Servosprung');
    must(go(1, q => q.x > 24.2, 400), 'am Spind'); f(150); tap(2); f(60);
    must(k.game.finds.size === 3, 'Spind aufgerissen, alles gefunden');
    must(go(1, q => q.x > 38.6 && q.y === 0, 500), 'Wachzone');
    must(brawl(), 'Wachzone durchquert, Aufzug erreicht'); f(20); tap(2); must(k.ui.screen === 'end', 'Raum abgeschlossen');
    tap(0); must(k.ui.screen === null && k.game.finds.size === 0, 'Neustart');
    return out;
  }).catch(e => { bad++; return [e.message]; });
  console.log(log.join('\n')); await b.close(); process.exit(bad ? 1 : 0);
})();
