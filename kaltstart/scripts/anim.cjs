// Kontaktbogen aller Bewegungen der Figur: node scripts/anim.cjs <datei.png>
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1300, height: 1250 } });
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.evaluate(async () => {
    const k = __ks; k.manual(true); k.frame(0.03); k.ui.screen = null;
    const g = k.game, pl = g.player, h = k.hero, S = 128, CW = 62, CH = 78, Z = 2;
    const c = document.createElement('canvas'); c.width = CW * 10 * Z; c.height = CH * 8 * Z; c.style.cssText = 'position:fixed;inset:0;z-index:99;background:#39424a';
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
  });
  await p.screenshot({ path: process.argv[2] || 'anim.png' }); await b.close();
})();
