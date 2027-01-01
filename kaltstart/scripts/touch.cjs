// Prüft die Handy-Steuerung (TOUCH) quer und hochkant: node scripts/touch.cjs [ordner]
const { chromium } = require('playwright'), path = require('path');
const out = process.argv[2] || 'shots';
const check = async (b, name, w, h) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), p = await c.newPage(), cdp = await c.newCDPSession(p);
  let bad = 0; const ok = (v, s) => { if (!v) bad++; console.log(name, v ? 'OK    ' : 'FEHLER', s); };
  p.on('pageerror', e => ok(false, e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html')); await p.evaluate(() => { __ks.manual(true); __ks.frame(0.03); });
  const f = n => p.evaluate(n => { for (let i = 0; i < n; i++) __ks.frame(1 / 30); }, n), st = e => p.evaluate(e);
  const fit = async s => ok(await st(`[...document.querySelectorAll('${s}')].every(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})`), `passt ins Bild: ${s}`);
  const mid = s => p.$eval(s, e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await fit('#panel h1, #panel .go'); await p.screenshot({ path: `${out}/touch-${name}-title.png` });
  await p.tap('.go'); await f(45); ok(await st('__ks.ui.screen==="intro"'), 'Anfangsszene läuft'); await fit('.skip, #msg'); await p.screenshot({ path: `${out}/touch-${name}-intro.png` });
  await p.tap('.skip'); await f(2); ok(await st('__ks.ui.screen===null'), 'Übersprungen'); await fit('#touch button');
  await st('(()=>{const q=__ks.game.player;q.x=q.prevX=-17.5;q.y=q.prevY=0})()');
  const a = { ...await mid('#ring'), id: 1 }, j = { ...await mid('[data-b=jump]'), id: 2 }, x0 = await st('__ks.game.player.x');
  await send('touchStart', [a]); const a2 = { ...a, x: a.x + 50 }; await send('touchMove', [a2]); await f(10);
  ok(await st('__ks.game.player.x') > x0 + 0.8, 'Stick läuft');
  await send('touchStart', [a2, j]); await f(5); ok(await st('__ks.game.player.state==="air"&&__ks.game.player.vx>3'), 'gleichzeitig laufen und springen');
  await p.screenshot({ path: `${out}/touch-${name}-play.png` });
  await send('touchEnd', []); await f(30); ok(await st('Math.abs(__ks.game.player.vx)<.01'), 'Loslassen hält an');
  await st('(()=>{const q=__ks.game.player;q.x=q.prevX=14.6;q.y=q.prevY=0;q.set("ground")})()'); await f(2);
  await p.tap('[data-b=use]'); await f(2); ok(await st('__ks.ui.screen==="dock"'), 'X öffnet Station'); await fit('#panel .slot[data-id], #panel .go');
  await p.tap('.slot[data-id=arm]'); await f(2); ok(await st('__ks.game.cyber.has("arm")'), 'Implantat angetippt');
  await p.screenshot({ path: `${out}/touch-${name}-dock.png` });
  await p.tap('.go'); await f(2); ok(await st('__ks.ui.screen===null'), 'Fertig schließt Station');
  await p.tap('[data-b=menu]'); await f(2); ok(await st('__ks.ui.screen==="pause"'), 'Pause');
  await c.close(); return bad;
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const r = await Promise.all([check(b, 'quer', 780, 360), check(b, 'hoch', 390, 760)]);
  await b.close(); process.exit(r.some(Boolean) ? 1 : 0);
})();
