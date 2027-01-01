// Bildschirmfotos ohne Spielen: node scripts/shoot.cjs <ordner>   (vorher: npm run build)
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const out = process.argv[2] || 'shots'; const only = process.argv[3];
const at = (x, y = 0, o = {}) => ({ x, y, ...o });
const SCENES = {
  title: null, i1: { intro: 1.5 }, i2: { intro: 4.5 }, i3: { intro: 7.5 }, i4: { intro: 10.8 }, i5: { intro: 12.55 }, i6: { intro: 13.3 }, i7: { intro: 15 }, i8: { intro: 17.4 }, i9: { intro: 19.25 }, i10: { intro: 20.1 }, i11: { intro: 23.5 }, i12: { intro: 26 }, start: at(-16), duct: at(-8.2), mid: at(-1.2), cont: at(3, 2.6), pit: at(8), dock: at(14.6, 0, { dock: 1 }),
  wall: at(17.2, 0, { arm: 1 }), cat: at(23.5, 5.2, { legs: 1 }), chamber: at(23.5, 0, { arm: 1 }), gate: at(36.5), guard: at(41.0, 0, { low: 1 }), ramp: at(49, 0, { fight: 1 }), cover: at(47, 0, { cover: 1 }), peek: at(47, 0, { cover: 1, fight: 1 }), gcover: at(43.2, 0, { gcover: 1 }), tunnel: at(53, 0, { low: 1 }), shield: at(64.3, 0, { arm: 1, fight: 1 }), gantry: at(50, 6.4, { legs: 1 }), exit: at(70.3),
  hlift: at(124), hdock: at(129.5), hatch: at(133, 0, { arm: 1 }), hmid: at(142, 2.6), hgate: at(153), hwalk: at(139, 9), hledge: at(125, 13.9, { legs: 1 }),
  kdrop: at(249.8), kjet: at(244.6, 0, { time: 0.6 }), kwall: at(240.5), kjets: at(235.5, 0, { time: 0.5 }), kcrawl: at(230, 0, { low: 1, time: 0.6 }), kguard: at(221), kservo: at(212.3), kshaft: at(203.9), kup: at(202.6, 4.9, { legs: 1 }), map: at(224, 0, { map: 1 }),
  cfoy: at(404.5), cvault: at(412.2, 0, { arm: 1 }), cstep: at(406.5, 5.2, { legs: 1 }), cduct: at(415.5, 10.2, { legs: 1 }), cduct2: at(426.5, 10.2), cduo: at(420.5, 0, { arm: 1, fight: 1 }), chall: at(425.8, 3.2), cshaft: at(439.5, 3), cs3: at(439.6, 9.2), ctop: at(444, 12.4), cgoal: at(454.6, 12.4),
  dstart: at(303.5), dgap: at(313.6 - 3, 0, { time: 1 }), dgun: at(317.5, 2.25), dsign: at(329.5, 0.6), dhigh: at(338.5, 5.4), dperch: at(348.6, 5.4), dshield: at(356, 4.4), dskin: at(364, 4.4), dgate: at(371, 4.4, { skin: 1 }), dcloak: at(375.5, 4.4, { skin: 1, cloak: 1 }), dalarm: at(372.6, 4.4, { skin: 1 }), dockall: at(368, 4.4, { arm: 1, legs: 1, dock: 1, all: 1 }), hgate2: at(152.5, 0, { skin: 1 }),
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
      if (s.intro) { if (k.intro.state !== 'run') k.ui.onNew(); while (k.intro.t < s.intro) k.frame(0.05, k.intro.t > s.intro - 0.4); return; }
      k.intro.stop();
      if (k.ui.screen === 'dock') k.ui.onLeave(); k.ui.screen = null; const q = k.game.player;
      q.x = q.prevX = s.x; q.y = q.prevY = s.y; q.vx = q.vy = 0; q.set('ground'); q.low = q.sneak = !!s.low;
      if (s.cover) { q.set('cover'); q.outT = s.fight ? 9 : 0; q.t = 1; q.z = s.fight ? -0.7 : -1.5; }
      if (s.gcover) { const g = k.game.guards[0]; Object.assign(g, { mode: 'fight', see: 1, x: 47, z: -1.5, lastX: 43, spot: { x: 47, y: 0 }, face: -1, rest: 9, rounds: 2, state: 'cover', t: 1 }); }
      if (s.fight) { q.drawnT = 9; q.shotT = 0.05; for (const g of k.game.guards) { g.mode = 'fight'; g.see = 1; g.lastX = s.x; } }
      k.game.cyber.installed = new Set([s.arm && 'arm', s.legs && 'legs', s.skin && 'skin'].filter(Boolean));
      if (s.all) { k.game.cyber.owned = new Set(['arm', 'legs', 'skin']); k.game.cyber.capacity = 4; }
      q.cloaked = !!s.cloak; if (s.skin) k.game.cyber.owned.add('skin');
      k.game.time = s.time ?? k.game.time;
      if (s.map) { for (const r of ['zone', 'halle', 'tunnel', 'dach', 'turm']) k.game.visited.add(r); k.game.open.add('hatch'); k.ui.show('pause', k.game, k.input); }
      if (s.dock) { k.game.docked = true; q.set('use'); k.onEvent('dock'); }
      k.look.set(s.x + 1.3, s.y + 2.95, 0);
      for (let i = 0; i < 24; i++) k.hero.update(q, k.game.cyber, 0.03, i * 0.03, { getRenderTarget() {}, setRenderTarget() {}, setClearAlpha() {}, getClearAlpha() {}, clear() {}, render() {}, shadowMap: {} }, q.x, q.y);
      for (let i = 0; i < (s.dock ? 12 : 3); i++) k.frame(0.05);
    }, s);
    await p.screenshot({ path: `${out}/${n}.png` }); console.log(n);
  }
  await b.close();
})();
