// Bildschirmfotos ohne Spielen: node scripts/shoot.cjs <ordner>   (vorher: npm run build)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.argv[2] || 'shots'; const only = process.argv[3];
const at = (x, y = 0, o = {}) => ({ x, y, ...o });
const SCENES = {
  title: null, start: at(-16), duct: at(-8.2), mid: at(-1.2), cont: at(3, 2.6), pit: at(8), dock: at(14.6, 0, { dock: 1 }),
  wall: at(17.2, 0, { arm: 1 }), cat: at(23.5, 5.2, { legs: 1 }), chamber: at(23.5, 0, { arm: 1 }), gate: at(36.5), guard: at(41.0, 0, { low: 1 }), ramp: at(49, 0, { fight: 1 }), cover: at(47, 0, { cover: 1 }), peek: at(47, 0, { cover: 1, fight: 1 }), gcover: at(43.2, 0, { gcover: 1 }), tunnel: at(53, 0, { low: 1 }), shield: at(64.3, 0, { arm: 1, fight: 1 }), gantry: at(50, 6.4, { legs: 1 }), exit: at(70.3),
  hlift: at(124), hdock: at(129.5), hatch: at(133, 0, { arm: 1 }), hmid: at(142, 2.6), hgate: at(153), hwalk: at(139, 9), hledge: at(125, 13.9, { legs: 1 }),
  kdrop: at(249.8), kjet: at(244.6, 0, { time: 0.6 }), kwall: at(240.5), kjets: at(235.5, 0, { time: 0.5 }), kcrawl: at(230, 0, { low: 1, time: 0.6 }), kguard: at(221), kservo: at(212.3), kshaft: at(203.9), kup: at(202.6, 4.9, { legs: 1 }), map: at(224, 0, { map: 1 }),
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('console', m => m.type() === 'error' && console.log(m.type(), m.text().slice(0, 600)));
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('file://' + path.resolve(__dirname, '../dist/index.html'));
  await p.evaluate(() => __ks.manual(true));
  for (const [n, s] of Object.entries(SCENES)) {
    if (only && !only.split(',').includes(n)) continue;
    await p.evaluate(s => {
      const k = __ks; if (!s) { k.frame(0.03); return; }
      if (k.ui.screen === 'dock') k.ui.onLeave(); k.ui.screen = null; const q = k.game.player;
      q.x = q.prevX = s.x; q.y = q.prevY = s.y; q.vx = q.vy = 0; q.set('ground'); q.low = q.sneak = !!s.low;
      if (s.cover) { q.set('cover'); q.outT = s.fight ? 9 : 0; q.t = 1; q.z = s.fight ? -0.7 : -1.5; }
      if (s.gcover) { const g = k.game.guards[0]; Object.assign(g, { mode: 'fight', see: 1, x: 47, z: -1.5, lastX: 43, spot: { x: 47, y: 0 }, face: -1, rest: 9, rounds: 2, state: 'cover', t: 1 }); }
      if (s.fight) { q.drawnT = 9; q.shotT = 0.05; for (const g of k.game.guards) { g.mode = 'fight'; g.see = 1; g.lastX = s.x; } }
      k.game.cyber.installed = new Set([s.arm && 'arm', s.legs && 'legs'].filter(Boolean));
      k.game.time = s.time ?? k.game.time;
      if (s.map) { for (const r of ['zone', 'halle', 'tunnel']) k.game.visited.add(r); k.game.open.add('hatch'); k.ui.show('pause', k.game, k.input); }
      if (s.dock) { k.game.docked = true; q.set('use'); k.onEvent('dock'); }
      k.look.set(s.x + 1.3, s.y + 2.95, 0);
      for (let i = 0; i < 24; i++) k.hero.update(q, k.game.cyber, 0.03, i * 0.03, { getRenderTarget() {}, setRenderTarget() {}, setClearAlpha() {}, getClearAlpha() {}, clear() {}, render() {}, shadowMap: {} }, q.x, q.y);
      for (let i = 0; i < (s.dock ? 12 : 3); i++) k.frame(0.05);
    }, s);
    await p.screenshot({ path: `${out}/${n}.png` }); console.log(n);
  }
  await b.close();
})();
