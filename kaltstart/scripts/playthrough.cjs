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
      let hold = 0, punch = 0;
      for (let i = 0; i < 2600; i++) {
        const q = P(), foe = k.game.guards.find(g => g.alive && g.spec.kind === 'gun' && Math.abs(g.x - q.x) < 9 && Math.abs(g.y - q.y) < 1);
        for (const n of [1, 3, 7]) B(n, false);
        pad.axes[0] = 1;
        const tank = k.game.guards[2], td = tank.x - q.x;
        if (tank.alive && q.x > 63.5 && Math.abs(td) < 8) {
          // Schildträger stellen, egal auf welcher Seite, und mit dem schweren Hieb bearbeiten
          const side = Math.sign(td) || 1;
          pad.axes[0] = Math.abs(td) > 1.2 || q.face !== side ? side : 0;
          // holt er aus: durchrollen. Sonst Taste lang genug halten, damit der schwere Hieb kommt
          if (punch > 0) { punch--; B(3, punch > 3); }
          else if (tank.state === 'melee' && Math.abs(td) < 2 && q.state === 'ground') { pad.axes[0] = side; B(1, i % 2 === 0); }
          else if (Math.abs(td) < 1.5 && q.face === side && q.state === 'ground' && tank.state !== 'melee') { punch = 14; B(3, true); }
          f(); continue;
        }
        // Schützen erst erledigen, auch hinter einem: sonst schießen sie einem beim Schildträger in den Rücken
        const dir = foe ? Math.sign(foe.x - q.x) || 1 : 1, gap = foe ? Math.abs(foe.x - q.x) : 99;
        if (foe) {
          if (gap > 1.2 && (foe.hidden || q.face !== dir)) pad.axes[0] = dir;
          else if (gap < 1.4) { pad.axes[0] = q.face !== dir ? dir : 0; B(3, i % 10 < 3); }
          else if (foe.hot && q.state === 'ground') { pad.axes[0] = dir; B(1, true); }
          else { pad.axes[0] = 0; B(7, i % 9 < 2); }
        }
        if (hold > 0) { if (--hold === 0) B(0, false); } else if (gap > 1.5 && pad.axes[0] && q.state !== 'air' && Math.abs(q.vx) < 0.1 && i % 12 === 0) { B(0, true); hold = 9; }
        f();
        if (q.x > 71 && q.y === 0) { for (const n of [0, 1, 3, 7]) B(n, false); pad.axes[0] = 0; f(10); if (Math.abs(P().x - 71.5) > 0.8) go(-1, q => q.x < 72, 60); return true; }
      }
      return false;
    };
    f(3); tap(0); must(k.ui.screen === null, 'Start mit A');
    must(go(1, q => q.x > 14.1 && q.y === 0), 'Station erreicht');
    tap(2); must(k.ui.screen === 'dock', 'Station geöffnet');
    tap(0); must(k.game.cyber.has('arm'), 'Kraftarm eingebaut');
    tap(13); must(k.ui.sel === 'arm', 'Beinservos noch nicht wählbar');
    tap(1); must(k.ui.screen === null, 'Station verlassen');
    go(1, q => q.x > 18.3, 200); tap(2); f(75); must(k.game.doorOpen === 1, 'Tor aufgestemmt');
    must(go(1, q => k.game.finds.has('chip'), 400), 'Neuralchip');
    must(go(1, q => q.x > 38.6 && q.y === 0, 500), 'Wachzone');
    must(brawl(), 'Wachzone durchquert');
    const lift = room => { for (let n = 0; n < 40 && k.game.room !== room; n++) { const d = 71.5 - P().x; pad.axes[0] = Math.abs(d) > 0.6 ? Math.sign(d) : 0; f(4); tap(2); } pad.axes[0] = 0; f(20); };
    lift('halle'); must(k.game.room === 'halle', 'Aufzug in die Halle');

    // Ab hier: Regel je Bild, bis das Ziel erreicht ist. Gibt [Richtung, gedrückte Knöpfe] zurück
    const drive = (rule, until, max = 1500) => {
      for (let i = 0; i < max; i++) {
        for (const n of [0, 1, 2, 3, 7, 13]) B(n, false);
        const [x, btn = []] = rule(P(), i); pad.axes[0] = x; for (const n of btn) B(n, true);
        f(); if (until(P())) { pad.axes[0] = 0; for (const n of [0, 1, 2, 3, 7, 13]) B(n, false); f(3); return true; }
      }
      pad.axes[0] = 0; return false;
    };
    // Springt von einer Stelle in eine Richtung und zieht sich hoch
    const leap = (from, dir, top, what) => must(drive((q, i) => {
      if (q.state === 'hang') return [dir, i % 8 < 4 ? [0] : []];
      if (q.state === 'air' || q.state === 'climb') return [q.y > top - 2.6 ? dir : 0, q.vy > 0 ? [0] : []];
      const d = from - q.x; if (Math.abs(d) > (q.face === dir ? 0.35 : 0.12)) return [Math.sign(d) * Math.min(1, Math.abs(d) + 0.3)];
      return [q.face === dir ? 0 : dir * 0.5, q.face === dir && k.game.cyber.energy >= 1 && i % 6 < 3 ? [0] : []];
    }, q => q.state === 'ground' && Math.abs(q.y - top) < 0.05), what);

    must(drive((q, i) => [q.x < 132.9 ? 1 : 0, q.x > 132.9 && q.state === 'ground' && i % 20 < 2 ? [2] : []], () => k.game.hatchOpen === 1), 'Lastentor aufgestemmt');
    must(drive(() => [1], () => k.game.room === 'tunnel'), 'in den Tunnel gefallen');
    f(40); must(P().grounded && P().hp === 3, 'heil gelandet');
    const jets = [[243.6, 1.3, 2, 0], [236.6, 1.3, 1.8, 0], [234.4, 1.3, 1.8, 1.55], [229.2, 1.1, 3.2, 0]];
    must(drive((q, i) => {
      const g = k.game.guards[5], gd = q.x - g.x;
      if (g.alive && q.x < 228 && gd < 9 && gd > -1.5) {
        // Schildträger: hinter ihm lautlos, sonst warten bis er offen ist und mit dem schweren Hieb
        if (k.game.ambush()) return [0, i % 4 < 2 ? [3] : []];
        if (g.state === 'melee' && g.t < 1.4 && Math.abs(gd) < 2.5) return [-1, i % 4 < 2 ? [1] : []];
        if (Math.abs(gd) > 1.3) return [-Math.sign(gd)];
        return [q.face === -Math.sign(gd) ? 0 : -Math.sign(gd), i % 24 < 14 ? [3] : []];
      }
      const low = q.x < 232.3 && q.x > 226.8;
      if (low && !q.sneak) return [0, i % 4 < 2 ? [13] : []];
      if (!low && q.sneak && q.x < 226.8) return [-1, i % 6 < 2 ? [13] : []];
      for (const [x, on, off, ph] of jets) {
        const c = (k.game.time + ph) % (on + off), need = low ? 1.1 : 0.5;
        if (q.x > x + 0.55 && q.x < x + 1.1 && (c < on || on + off - c < need)) return [0];
      }
      return [-1, q.x > 246.2 && q.x < 247 ? [0] : []];
    }, () => k.game.finds.has('servos'), 2400), 'durch Dampf und Kriechgang zu den Beinservos'); k.game.guards[5].alive || note('     Schildträger besiegt');
    must(drive(q => [q.x > 209.6 ? -1 : 0], q => q.x < 209.7), 'Station im Tunnel'); tap(2); must(k.ui.screen === 'dock' && k.ui.sel === 'legs', 'Station geöffnet'); tap(0); tap(1);
    must(k.game.cyber.installed.size === 2, 'beide Implantate aktiv');
    leap(204.6, -1, 4.9, 'Schacht, erste Stufe'); f(90); leap(202.8, 1, 9.8, 'Schacht, zweite Stufe');
    drive((q, i) => [0, i % 10 < 3 ? [2] : []], () => k.game.room === 'hof', 100); f(50); must(k.game.room === 'hof' && P().y === 0, 'durchs Gitter in den Hof');
    must(go(1, q => q.y > 5.1 && q.state === 'ground', 400, q => q.state === 'ground' && q.x > 15.3 && q.x < 16), 'Steg per Servosprung');
    must(go(1, q => q.x > 24.2, 400), 'am Spind'); f(150); tap(2); f(60); must(k.game.cyber.energyMax === 4, 'Energiezelle');
    must(go(1, q => q.x > 38.6 && q.y === 0, 500), 'wieder in der Wachzone');
    must(brawl(), 'Wachzone ein zweites Mal'); lift('halle'); must(k.game.room === 'halle', 'zurück in der Halle');
    // Laden mitten im Spiel: gleicher Stand wie vorher
    const stored = JSON.parse(localStorage.getItem('kaltstart-1')); must(stored.finds.length >= 3 && stored.x === 123, 'Spielstand gespeichert');
    // Schützen in der Halle beim Aufstieg erledigen
    const shoot = id => drive((q, i) => {
      const g = k.game.guards[id], d = g.x - q.x, s = Math.sign(d) || 1;
      if (k.game.ambush()) return [0, i % 4 < 2 ? [3] : []];
      return Math.abs(d) > 1.1 ? [s, i % 9 < 2 ? [7] : []] : [q.face === s ? 0 : s, i % 8 < 3 ? [3] : []];
    }, q => !k.game.guards[id].alive || q.y < 8, 500);
    // Rollt der Bot beim Kampf vom Steg, klettert er noch einmal
    for (let n = 0; n < 4 && !(P().y === 9 && !k.game.guards[4].alive); n++) {
      if (P().x < 138) must(drive((q, i) => [1, q.state === 'air' ? (q.vy > 0 ? [0] : []) : q.x > 133 && q.x < 133.9 && i % 4 < 2 ? [0] : []], q => q.x > 138 && q.y === 0), 'über die offene Luke');
      leap(139.3, 1, 2.6, 'auf den Container'); f(60); leap(144.5, 1, 5.8, 'hängender Container'); f(60);
      leap(147.5, -1, 9, 'Steg in der Halle'); shoot(4); f(60);
    }
    must(drive(q => [q.x > 137.6 ? -1 : 0], () => k.game.finds.has('shard2')), 'Fahndungsbefehl gefunden');
    leap(136.5, -1, 13.9, 'Sims per Servosprung');
    must(drive(q => [q.x > 122.8 ? -1 : 0], q => q.x < 122.9), 'an der Dachtür'); tap(2); must(k.ui.screen === 'end', 'Ende der Fassung');
    tap(0); must(k.ui.screen === null && k.game.finds.size === 0 && !localStorage.getItem('kaltstart-1'), 'Neustart');
    return out;
  }).catch(e => { bad++; return [e.message]; });
  console.log(log.join('\n')); await b.close(); process.exit(bad ? 1 : 0);
})();
