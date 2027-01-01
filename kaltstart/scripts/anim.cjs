// Kontaktbogen aller Bewegungen der Figur: node scripts/anim.cjs <datei.png>
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1300, height: 2190 } });
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.evaluate(async () => {
    const k = __ks; k.manual(true); k.frame(0.03); k.ui.screen = null;
    const g = k.game, pl = g.player, h = k.hero, S = 128, CW = 62, CH = 78, Z = 2;
    const c = document.createElement('canvas'); c.width = CW * 10 * Z; c.height = CH * 14 * Z; c.style.cssText = 'position:fixed;inset:0;z-index:99;background:#39424a';
    document.body.replaceChildren(c); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#39424a'; x.fillRect(0, 0, c.width, c.height);
    const R = h.renderer ?? window.__r; const buf = new Uint16Array(S * S * 4);
    const hf = v => { const e = (v >> 10) & 31, f = v & 1023; return e ? 2 ** (e - 15) * (1 + f / 1024) : f / 1024 * 2 ** -14; };
    let t = 0;
    const tick = () => { t += 1 / 24; h.update(pl, g.cyber, 1 / 24 + 1e-5, t, R, pl.x, pl.y); };
    const shot = (col, row) => {
      R.readRenderTargetPixels(h.rt, 0, 0, S, S, buf);
      const im = new ImageData(S, S);
      for (let i = 0; i < S * S; i++) { const y = S - 1 - (i / S | 0), o = (y * S + i % S) * 4; for (let q = 0; q < 3; q++) im.data[o + q] = Math.min(1, hf(buf[i * 4 + q])) ** (1 / 2.2) * 255; im.data[o + 3] = hf(buf[i * 4 + 3]) > 0.5 ? 255 : 0; }
      const t2 = document.createElement('canvas'); t2.width = t2.height = S; t2.getContext('2d').putImageData(im, 0, 0);
      x.drawImage(t2, (S - CW) / 2, 24, CW, CH, col * CW * Z, row * CH * Z, CW * Z, CH * Z);
    };
    const put = (s, vx = 0) => { pl.x = pl.prevX = -1.6; pl.y = pl.prevY = 0; pl.vx = vx; pl.vy = 0; pl.set(s); pl.low = false; pl.servoT = 99; };
    const run = (row, v, n0) => { put('ground', v); for (let i = 0; i < 20 + n0 + 10; i++) { pl.travel += Math.abs(v) / 24; pl.x += v / 24; tick(); if (i >= 20 + n0) shot(i - 20 - n0, row); } };
    g.cyber.installed = new Set(); put('ground'); for (let i = 0; i < 12; i++) tick(); shot(0, 0);
    pl.face = -1; for (let i = 0; i < 6; i++) { tick(); if (i < 4) shot(1 + i, 0); } pl.face = 1; for (let i = 0; i < 12; i++) tick();
    g.cyber.installed = new Set(['legs', 'arm']); tick(); tick(); shot(5, 0);
    pl.low = true; for (let i = 0; i < 12; i++) tick(); shot(6, 0); pl.low = false;
    pl.set('land'); for (let i = 0; i < 4; i++) { pl.t = i / 24; tick(); } shot(7, 0);
    pl.set('use'); for (let i = 0; i < 20; i++) tick(); shot(8, 0);
    put('ground', -5); for (let i = 0; i < 6; i++) tick(); shot(9, 0);
    g.cyber.installed = new Set(); run(1, 1.8, 0); run(2, 5.6, 0);
    put('air', 3); for (let i = 0; i < 10; i++) { pl.vy = 8 - i * 1.9; tick(); shot(i, 3); }
    put('roll', 5); for (let i = 0; i < 10; i++) { pl.t = i * 0.052; tick(); shot(i, 4); }
    put('hang'); pl.ledge = { x: -1.28, y: 1.9 }; for (let i = 0; i < 14; i++) tick(); shot(0, 5);
    pl.set('climb'); for (let i = 1; i < 10; i++) { pl.t = i * 0.08; tick(); const q = Math.min(1, pl.t / 0.72), e = z => { z = Math.min(1, Math.max(0, z)); return z * z * (3 - 2 * z); }; pl.y = 1.9 * e(q / 0.72); pl.x = -1.6 + 0.67 * e((q - 0.5) / 0.5); shot(i, 5); }
    for (const [row, kind] of [[6, 'door'], [7, 'locker']]) { g.cyber.installed = new Set(['arm']); put('force'); pl.forceKind = kind; pl.forceTime = 1.9; for (let i = 0; i < 46; i++) { pl.t = i / 24; tick(); if (i % 5 === 2) shot(i / 5 | 0, row); } }
    // Kampf: Zielen, Schlagserie, schwerer Hieb, Ausschalten, Treffer, Tod
    const sheet = (row, col, n, set, d = 1 / 24) => { set(0); for (let i = 0; i < n; i++) { set((i + 1) * d); tick(); shot(col + i, row); } };
    g.cyber.installed = new Set(); put('ground'); for (let i = 0; i < 8; i++) tick();
    pl.drawnT = 1; pl.shotT = 9; for (let i = 0; i < 8; i++) tick(); shot(0, 8); pl.shotT = 0; tick(); shot(1, 8); pl.shotT = 9; pl.low = true; for (let i = 0; i < 10; i++) tick(); shot(2, 8); pl.low = false; pl.drawnT = 0;
    const mv = (m, time) => t => { pl.state = 'melee'; pl.move = m; pl.moveTime = time; pl.t = t; };
    sheet(8, 3, 3, mv('jab', 0.3), 0.07); sheet(8, 6, 3, mv('cross', 0.32), 0.07);
    sheet(9, 0, 4, mv('kick', 0.46), 0.1); g.cyber.installed = new Set(['arm']); sheet(9, 4, 6, mv('heavy', 0.66), 0.1);
    g.cyber.installed = new Set(); sheet(10, 0, 4, mv('takedown', 0.8), 0.16); pl.set('hurt'); for (let i = 0; i < 4; i++) tick(); shot(4, 10);
    sheet(10, 5, 5, t => { pl.state = 'dead'; pl.t = t; }, 0.15);
    put('ground', 0); pl.low = true; for (let i = 0; i < 14; i++) tick(); shot(0, 12); pl.tight = true; for (let i = 0; i < 14; i++) tick(); shot(1, 12); pl.tight = false;
    pl.drawnT = 1; for (let i = 0; i < 14; i++) tick(); shot(2, 12); pl.drawnT = 0; pl.low = false; pl.vx = 0; for (let i = 0; i < 20; i++) tick();
    pl.low = true; for (let i = 0; i < 6; i++) { tick(); shot(3 + i, 12); }
    pl.vx = 1.9; for (let i = 0; i < 24; i++) { pl.travel += 1.9 / 24; pl.x += 1.9 / 24; tick(); if (i >= 14) shot(i - 14, 13); } pl.low = false;
    k.squad.forEach((c, n) => { const w = g.guards[n * 2] ?? g.guards[1]; if (n > 1) return; const cc = n ? k.squad[2] : k.squad[0]; Object.assign(w, { x: -1.6, y: 0, vx: 0, face: 1, state: 'ground', aiming: false });
      const gt = m => { for (let i = 0; i < m; i++) { t += 1 / 24; cc.update(w, null, 1 / 24 + 1e-5, t, R, w.x, w.y, w.shield, w.x); } };
      const gs = (col) => { const old = h.rt; h.rt = cc.rt; shot(col, 11); h.rt = old; }; const o = n * 5;
      gt(10); gs(o); w.vx = 2.4; for (let i = 0; i < 8; i++) { w.travel += 0.1; gt(1); } gs(o + 1); w.vx = 0;
      if (!n) { w.aiming = true; gt(8); gs(o + 2); w.aiming = false; }
      w.state = 'melee'; w.move = n ? 'bash' : 'baton'; w.moveTime = n ? 1.1 : 0.78; w.t = 0.2; gt(3); if (n) gs(o + 2); w.t = 0.45; gt(3); gs(o + 3); w.state = 'dead'; w.t = 0.3; gt(3); w.t = 1; gt(4); gs(o + 4); });
  });
  await p.screenshot({ path: process.argv[2] || 'anim.png' }); await b.close();
})();
