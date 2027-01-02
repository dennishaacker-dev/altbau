import { RUSH } from './sim/actor';
import './styles.css';
import * as THREE from 'three';
import { Sound } from './audio';
import { Input } from './input';
import { CUT, RIDE_LAYER } from './render/shaft';
import { LOOK } from './sim/ride';
import { CHAR_LAYER, Character } from './render/character';
import { Fx } from './render/fx';
import { FogField } from './render/fog';
import { FootShade } from './render/shade';
import { makePost } from './render/post';
import { World } from './render/world';
import { IMPLANTS } from './sim/cyberware';
import { DT, Game, type Save } from './sim/game';
import { GUARDS, ROOMS, roomAt } from './sim/level';
import { idle, type GameEvent } from './sim/player';
import { Intro, PARK, STAND, type Cue, type Radio } from './intro';
import { Ui } from './ui';
import { initTouch, isTouch, viewHeight } from './touch'; // TOUCH

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setClearColor(0x000000, 1);

const FOV = 28, DIST = 18.6;
const cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 200);
const fx = new Fx(), world = new World(fx), hero = new Character(world.scene);
const squad = GUARDS.map(g => new Character(world.scene, g.kind));
const shade = new FootShade(world.scene, [hero, ...squad]);
// Figuren liegen auf einer eigenen Ebene: Alle Lampen der Welt müssen dort mitleuchten
world.scene.traverse(o => { if (o instanceof THREE.Light) { o.layers.enable(CHAR_LAYER); o.layers.enable(RIDE_LAYER); } });
const fog = new FogField(world.pool, fx.trail.value), post = makePost(renderer, world.scene, cam, fog);
const input = new Input(), ui = new Ui(), sound = new Sound();
let game = new Game();
const intro = new Intro();
/** Spielstand liegt im Browser; ohne Speicherrecht läuft das Spiel trotzdem */
const SLOT = 'kaltstart-1';
const readSave = (): Save | null => { try { const s = JSON.parse(localStorage.getItem(SLOT) ?? 'null') as Save | null; return s?.v === 1 ? s : null; } catch { return null; } };
const writeSave = (s: Save | null) => { try { if (s) localStorage.setItem(SLOT, JSON.stringify(s)); else localStorage.removeItem(SLOT); } catch { /* kein Speicher */ } };
ui.saved = !!readSave();

/** Himmel, der sich in Metall spiegelt: drinnen kaum */
const SKY = { hof: 0.55, halle: 0.3, tunnel: 0.22, dach: 0.4, turm: 0.3 };
let W = 1, H = 1, quality = 1;
/** Schöne Grafik (nasser Boden, Verdeckung, Tiefenschärfe). Fürs Handy erst einmal aus */
const CHOICE = 'kaltstart-grafik', readLook = () => { try { return localStorage.getItem(CHOICE); } catch { return null; } };
let chosen = readLook(), rich = chosen ? chosen === 'an' : true;
ui.onLook = () => { rich = !rich; chosen = rich ? 'an' : 'aus'; try { localStorage.setItem(CHOICE, chosen); } catch { /* kein Speicher */ } sound.play('ui'); };
function resize() {
  W = innerWidth; H = viewHeight(); // TOUCH: sonst innerHeight
  // Auflösung auf etwa 1440p begrenzen, darüber sieht man bei Pixel-Art keinen Unterschied
  const pr = Math.min(devicePixelRatio, 2, 1440 / H) * quality * (isTouch() ? 0.7 : 1); // TOUCH: Faktor für Handys
  renderer.setPixelRatio(pr); renderer.setSize(W, H);
  post.composer.setPixelRatio(pr); post.composer.setSize(W, H);
  post.u.res.value.set(W * pr, H * pr);
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
}
addEventListener('resize', resize);
const touch = initTouch(input, resize, () => sound.start()); // TOUCH
if (!chosen && isTouch()) rich = false; // TOUCH
resize();

const look = new THREE.Vector3(intro.shot.camX, intro.shot.camY, 0);
let hold = 0, shake = 0, hit = 0, zoom = 1, time = 0, dark = 0, bars = 0, blast = 0, slam = 0;
const WHITE = new THREE.Color(0.8, 0.9, 1), DUST = new THREE.Color(0.5, 0.36, 0.28), BLOOD = new THREE.Color(0.55, 0.05, 0.04), CYAN = new THREE.Color(0.6, 4, 4.4), SPARK = new THREE.Color(6, 2.6, 0.6), PINK = new THREE.Color(4, 0.9, 2.4);

function onEvent(e: GameEvent) {
  const p = game.player;
  sound.play(e);
  switch (e) {
    case 'step': { const s = world.snowy(p.x, p.y); fx.emit(s ? 7 : 2, p.x, p.y, s ? 0.35 : 0.2, s ? p.vx * 0.12 : -p.vx * 0.1, s ? 0.7 : 0.4, s ? 1.5 : 0.8, WHITE, s ? 0.5 : 0.35, s ? 5 : 9); break; }
    case 'jump': case 'roll': { const s = world.snowy(p.x, p.y); fx.emit(s ? 16 : 7, p.x, p.y, 0.5, -p.vx * 0.15, s ? 0.8 : 0.4, s ? 2.4 : 1.6, s ? WHITE : DUST, 0.5, s ? 6 : 9); break; }
    case 'servo': fx.emit(46, p.x, p.y + 0.1, 0.45, 0, -2.5, 3.4, CYAN, 0.5, 4); shake = 0.09; input.rumble(0.3, 0.7, 160); break;
    case 'land': fx.emit(world.snowy(p.x, p.y) ? 22 : 9, p.x, p.y, 0.6, 0, 0.5, 2.8, WHITE, 0.5, 7); input.rumble(0.1, 0.25, 70); break;
    case 'slam': shake = 0.28; input.rumble(1, 0.6, 260); break;
    case 'hardland': fx.emit(26, p.x, p.y, 0.8, 0, 0.6, 4, WHITE, 0.6); shake = 0.2; input.rumble(0.8, 0.4, 180); break;
    case 'force': input.rumble(0.35, 0.8, 900); break;
    case 'forced': fx.emit(40, p.x + p.face * 0.6, p.y + 1, 0.8, -p.face, 1.5, 5, SPARK, 0.7); shake = 0.25; input.rumble(1, 0.6, 260); break;
    case 'pickup': fx.emit(24, p.x, p.y + 1, 0.4, 0, 1, 3, CYAN, 0.6, 2); input.rumble(0.1, 0.5, 120); break;
    case 'denied': case 'empty': ui.deny(); input.rumble(0.2, 0, 90); break;
    case 'shoot': shake = 0.05; input.rumble(0.25, 0.5, 70); break;
    case 'dash': fx.emit(30, p.x, p.y + 0.3, 0.5, -p.face * 3, 0.5, 2, CYAN, 0.4, 3); input.rumble(0.3, 0.6, 130); break;
    case 'hit': case 'clank': shake = Math.max(shake, 0.07); hold = 0.045; input.rumble(0.35, 0.3, 80); break;
    case 'kill': case 'takedown': case 'break': shake = 0.16; hold = 0.09; input.rumble(0.7, 0.5, 160); break;
    case 'hurt': shake = 0.2; hit = 1; input.rumble(0.9, 0.6, 220); break;
    case 'die': shake = 0.3; hit = 1.5; input.rumble(1, 1, 450); break;
    case 'dock': input.clear(); ui.note = ''; ui.sel = [...game.cyber.owned].reverse().find(id => !game.cyber.has(id)) ?? 'arm'; ui.show('dock', game, input); break;
    case 'save': writeSave(game.save()); break;
    case 'liftgo': case 'liftstop': shake = 0.06; input.rumble(0.5, 0.3, 200); break;
    case 'storey': input.rumble(0.12, 0, 50); break;
    case 'rung': input.rumble(0.05, 0.12, 30); break;
    case 'exit': writeSave(game.save()); input.clear(); ui.show('end', game, input); break;
    case 'respawn': hit = 1; break;
    case 'cloak': case 'uncloak': fx.emit(26, p.x, p.y + 0.9, 1.1, 0, 0.3, 1.6, PINK, 0.4, 1); input.rumble(0.1, 0.5, 120); break;
    case 'alarm': shake = 0.15; input.rumble(0.8, 0.4, 260); break;
  }
}

/** Tiefster Punkt, dem die Kamera folgt: das Gitter im Schacht */
const FLOOR = -2.6;
function begin(g: Game) { game = g; const p = g.player; look.set(p.x + 3, Math.max(FLOOR, p.y) + 2.4, 0); }
ui.onNew = () => {
  sound.start(); input.clear(); begin(new Game()); writeSave(null); ui.saved = false;
  // Vom Titelbild geht es ohne Schnitt weiter, sonst kurz aus dem Schwarz
  if (intro.state !== 'title') dark = 1;
  intro.start(); ui.show('intro', game, input);
};
ui.onSkip = () => { if (ui.screen === 'intro' && intro.t > 0.6) { sound.hush(); for (const c of intro.skip()) onCue(c); look.set(intro.shot.camX, intro.shot.camY, 0); zoom = 1; dark = 1; } };

/** Ereignisse der Anfangsszene */
function onCue(c: Cue | Radio) {
  const p = game.player;
  if (typeof c === 'object') { sound.radio(c.who === 'Juno', c.len, c === intro.last); return; }
  switch (c) {
    case 'fly': sound.play('flyby'); break;
    case 'horn': sound.play('horn'); break;
    case 'under': sound.play('hauler'); input.rumble(0.7, 0.4, 900); break;
    case 'brake': sound.play('brake'); break;
    case 'touch': sound.play('servo'); sound.play('slam'); shake = 0.1; slam = 46; fx.emit(60, PARK.x, 0.05, 7, 0, 0.5, 9, WHITE, 0.9, 2); input.rumble(0.5, 0.3, 200); break;
    case 'out': sound.play('climb'); break;
    case 'down': sound.play('land'); fx.emit(12, STAND.x, STAND.y, 0.7, 0, 0.4, 2.2, WHITE, 0.45); input.rumble(0.1, 0.25, 70); break;
    case 'play': // Übergabe: ab hier läuft die normale Spiellogik
      p.x = p.prevX = STAND.x; p.y = p.prevY = STAND.y; p.z = 0; p.vx = p.vy = 0; p.face = 1; p.set('ground'); p.safe = { ...STAND };
      input.clear(); ui.show(null, game, input); break;
    case 'lock': sound.play('alarm'); shake = 0.08; break;
    case 'end': break;
  }
}
/** Figur nach dem Drehbuch stellen, solange die Szene läuft */
function act(dt: number) {
  const s = intro.shot, p = game.player, b = s.body;
  if (!b) return;
  p.prevX = p.x = b.x; p.prevY = p.y = b.y; p.z = b.z; p.vy = b.air ? b.vy : 0; p.vx = 0; p.face = 1;
  const want = b.air ? 'air' : p.state === 'air' ? 'land' : p.state === 'land' && p.t > 0.3 ? 'ground' : p.state;
  if (p.state !== want) p.set(want); p.t += dt;
}
ui.onGo = () => {
  sound.start(); input.clear();
  if (ui.screen === 'end') game.resume();
  if ((ui.screen === 'title' && !ui.saved)) { ui.onNew(); return; }
  if (ui.screen === 'title') { const s = readSave(); if (s) { intro.stop(); dark = 1; begin(Game.load(s)); } }
  ui.show(null, game, input);
};
ui.onPick = id => {
  const { r, name } = game.toggle(id);
  sound.play(r === 'in' ? 'in' : r === 'out' ? 'out' : 'denied');
  ui.note = r === 'load' ? `${name}: Belastung zu hoch. Bau erst ein anderes Modul aus.` : '';
  if (r === 'in') { hit = 0.6; input.rumble(0.5, 0.5, 200); }
};
ui.onLeave = () => { game.undock(); writeSave(game.save()); ui.show(null, game, input); input.clear(); for (const id of game.cyber.installed) game.say(`${IMPLANTS[id].name}: ${IMPLANTS[id].use}.`, 6); };

function menus() {
  if (ui.screen === 'intro') {
    if (input.hit('jump') || input.hit('use') || input.hit('menu')) ui.onSkip();
  } else if (ui.screen === 'dock') {
    if (input.peek('up') || input.hit('down')) { const own = [...game.cyber.owned], n = own.length; ui.sel = own[(own.indexOf(ui.sel) + (input.hit('up') ? n - 1 : 1)) % n]; ui.note = ''; sound.play('ui'); }
    if (input.hit('jump') || input.hit('use')) ui.onPick(ui.sel);
    if (input.hit('roll') || input.hit('menu')) ui.onLeave();
  } else if (ui.screen) {
    const back = ui.screen === 'pause' && input.hit('menu');
    if (input.hit('melee')) ui.onLook();
    if (input.hit('jump') || back) ui.onGo();
    else if ((ui.screen === 'end' || (ui.screen === 'title' && ui.saved)) && input.hit('use')) ui.onNew();
  } else if (input.hit('menu')) { input.clear(); ui.show('pause', game, input); }
  ui.rich = rich; ui.render(game, input);
}

let acc = 0;
function simulate(dt: number) {
  if (ui.screen) { input.clear(); acc = 0; if (ui.screen === 'dock') { game.player.prevX = game.player.x; } return; }
  // kurzer Stillstand bei Treffern gibt Schlägen Gewicht
  if (hold > 0) { hold -= dt; return; }
  acc += dt;
  let first = true;
  while (acc >= DT) {
    acc -= DT;
    const i = input.intent();
    if (!first) i.jumpPressed = i.rollPressed = i.usePressed = i.meleePressed = i.shootPressed = i.cloakPressed = false;
    first = false;
    for (const e of [...game.step(i)]) onEvent(e);
    if (ui.screen) { acc = 0; break; }
  }
  // Wechselt unterwegs der Raum, rückt alles Sichtbare im selben Bild mit
  const j = game.jump; if (j) { look.x += j.x; look.y += j.y; hero.shift(j.x, j.y); fx.shift(j.x, j.y); game.jump = null; if (!world.shaft.full && !world.shaft.cover) dark = Math.max(dark, 0.8); }
}
/** Kamera einer Fahrt: Abstand zur Figur am Anfang, in der Mitte und am Ende gehen weich ineinander über */
let off: { x: number; y: number } | null = null;
const soft = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

const v = new THREE.Vector3();
function draw(dt: number) {
  const p = game.player, k = ui.screen === null ? acc / DT : 1;
  const rx = p.prevX + (p.x - p.prevX) * k, ry = p.prevY + (p.y - p.prevY) * k;
  // Kamera: schaut in Laufrichtung voraus, folgt senkrecht träge
  const narrow = Math.max(1, 1.45 / cam.aspect);
  const scene = intro.directing ? intro.shot : null;
  zoom += ((scene ? scene.zoom : ui.screen === 'dock' ? 0.68 : game.ride && game.ride.part < 0.8 && game.ride.kind !== 'drop' ? 0.84 : 1) - zoom) * (1 - Math.exp(-3 * dt));
  const half = Math.tan(FOV * Math.PI / 360) * DIST * narrow * cam.aspect;
  let tx = rx + p.face * 1.3 + p.vx * 0.22, ty = Math.max(FLOOR, ry) + 2.95;
  if (ui.screen === 'dock') { tx = rx + half * 0.25; ty = ry + 1.25; }
  else {
    // In den engen Schächten des Tunnels darf die Kamera bis an die Wand
    const r = ROOMS[game.room], pad = game.room === 'hof' ? 1.5 : 3; tx = Math.min(r.right - half + pad, Math.max(r.left + half - pad, tx));
  }
  const ride = game.ride;
  if (ride && !scene) {
    off ??= { x: look.x - rx, y: look.y - ry };
    const a = soft(ride.t / (ride.kind === 'drop' ? 0.5 : 1.3)), b = ride.swapped ? soft((ride.part - 0.55) / 0.45) : 0, c = ride.swapped ? ride.def.to.x : ride.def.from.x, mid = (o: number, m: number, e: number) => { const q = o + (m - o) * a; return q + (e - q) * b; };
    look.set(rx + mid(off.x, c - rx, tx - rx), ry + mid(off.y, LOOK[ride.kind], ty - ry), 0); tx = look.x; ty = look.y;
  } else off = null;
  // Die Szene führt die Kamera genau, nach dem Schnitt springt sie mit
  if (scene) look.set(scene.camX, scene.camY, 0);
  look.x += ((scene ? look.x : tx) - look.x) * (1 - Math.exp(-2.8 * dt)); look.y += ((scene ? look.y : ty) - look.y) * (1 - Math.exp(-(p.vy < -8 ? 7 : 3.2) * dt));
  shake *= Math.exp(-7 * dt); hit *= Math.exp(-4 * dt);
  const sx = Math.sin(time * 71) * shake, sy = Math.cos(time * 83) * shake;
  cam.position.set(look.x + sx, look.y + 0.95 + sy, DIST * zoom * narrow); cam.lookAt(look.x + sx, look.y + sy, 0);
  let wide = FOV;
  if (scene) {
    // Die Anfangsszene stellt die Kamera frei in den Raum
    const { eye: e, aim: a } = scene, j = scene.shake + shake, n = (q: number) => Math.sin(time * 31 * q) * 0.5 + Math.sin(time * 57 * q + q) * 0.5;
    cam.position.set(a.x + (e.x - a.x) * narrow + n(1) * j, a.y + (e.y - a.y) * narrow + n(1.13) * j, a.z + (e.z - a.z) * narrow + n(0.91) * j); cam.lookAt(a.x + n(1.3) * j, a.y + n(0.83) * j, a.z); wide = scene.fov;
  }
  if (cam.fov !== wide) { cam.fov = wide; cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
  bars += ((intro.state === 'run' && scene ? 1 : 0) - bars) * (1 - Math.exp(-(scene ? 2.2 : 3.5) * dt)); post.u.bars.value = bars < 0.004 ? 0 : bars;
  post.u.rush.value = scene?.rush ?? 0; if (scene?.rush) { v.set(cam.position.x - 90, cam.position.y - 6, cam.position.z).project(cam); post.u.hub.value.set(v.x / 2 + 0.5, v.y / 2 + 0.5); }
  post.focus.value = scene?.canyon && scene.free > 0.5 ? cam.position.distanceTo(v.set(scene.x, scene.y, scene.z)) : 0;

  for (const s of game.sparks.splice(0)) {
    if (s.k === 'muzzle') fx.emit(6, s.x, s.y, 0.05, s.dir * 5, 0, 2.5, SPARK, 0.12, 0);
    else if (s.k === 'wall') fx.emit(8, s.x, s.y, 0.05, -s.dir * 2, 0.8, 3, SPARK, 0.3);
    else if (s.k === 'clank') fx.emit(14, s.x, s.y, 0.1, -s.dir * 2.5, 1, 4, SPARK, 0.35);
    else if (s.k === 'break') { fx.emit(50, s.x, s.y, 0.6, s.dir * 3, 1, 6, SPARK, 0.6); fx.emit(30, s.x, s.y, 0.6, s.dir * 2, 1, 5, WHITE, 0.7); }
    else fx.emit(12, s.x, s.y, 0.12, s.dir * 2.2, 0.5, 2.4, BLOOD, 0.5);
  }
  const lines = game.bullets.map(b => { const a = Math.atan2(b.vy, b.vx); return b.mine ? [b.x, b.y, a, 0.7, 0.045, 7, 4.2, 1.6] : [b.x, b.y, a, 0.6, 0.06, 9, 1.6, 0.8]; });
  for (const g of game.guards) if (g.state === 'melee' && g.move === 'rush' && g.t < RUSH.stop) {
    // Sturmangriff: Schildkante lädt sich auf, beim Rennen zieht sie Streifen und Funken
    const k2 = Math.min(1, g.t / RUSH.wind), go = g.t >= RUSH.wind, b = go || k2 > 0.58 ? 0.75 + 0.25 * Math.sin(time * 75) : 1, e = k2 * k2, ex = g.x + g.face * (go ? 0.6 : 0.56);
    lines.push([ex, g.y + 1.05, Math.PI / 2, 0.5 + 0.8 * k2, 0.03 + e * 0.05, (0.8 + e * 5) * b, (0.3 + e * 1.9) * b, 0.1 * b]);
    if (go) { for (const h of [0.55, 1.05, 1.5]) lines.push([g.x - g.face * (0.7 + h * 0.25), g.y + h, 0, 0.8, 0.02, 0.4, 0.17, 0.05]); fx.emit(1, g.x + g.face * 0.4, g.y + 0.05, 0.1, -g.face * 3, 1, 3, SPARK, 0.3); fx.emit(1, g.x, g.y, 0.3, -g.face, 0.5, 2, DUST, 0.5); }
  }
  for (const g of game.guards) if (g.aiming && g.alive) {
    // Linie endet an der ersten Wand oder beim Spieler
    const sx = g.x + g.face * 0.6, sy = g.y + 1.38, ca = Math.cos(g.aimA) * g.face, sa = Math.sin(g.aimA);
    let len = 0.5;
    while (len < 13 && game.clear(sx, sy, sx + ca * (len + 0.25), sy + sa * (len + 0.25)) && (sx + ca * len - p.x) * g.face < 0) len += 0.25;
    const k = g.charge, a = g.face > 0 ? g.aimA : Math.PI - g.aimA;
    // Erst ein dünner, flackernder Strich, dann immer kräftiger; kurz vor dem Schuss weißglühend und pulsierend
    const mx = sx + ca * len / 2, my = sy + sa * len / 2, tx = sx + ca * len, ty = sy + sa * len, q = k * k;
    if (g.hot) {
      const b = 0.75 + 0.25 * Math.sin(time * 75);
      lines.push([mx, my, a, len, 0.1, 0.7 * b, 0.04 * b, 0.02 * b], [mx, my, a, len, 0.036, 4.5 * b, 1.5 * b, 0.9 * b]);
      lines.push([sx, sy, 0, 0.17, 0.17, 4.5 * b, 1.2 * b, 0.7 * b], [tx, ty, 0, 0.13, 0.13, 4.5 * b, 1.2 * b, 0.7 * b]);
    } else {
      const b = k < 0.3 ? 0.7 + 0.3 * Math.sin(time * 40) : 1;
      lines.push([mx, my, a, len, 0.012 + q * 0.03, (0.35 + q * 4) * b, 0.03 + q * 0.16, 0.02 + q * 0.08]);
      lines.push([sx, sy, 0, 0.05 + k * 0.1, 0.05 + k * 0.1, 1 + k * 4, 0.1, 0.06], [tx, ty, 0, 0.05 + k * 0.05, 0.05 + k * 0.05, 1 + k * 4, 0.1, 0.06]);
    }
  }
  fx.lines(lines);
  fog.shots(game, dt); world.pool.shadows = rich; world.pool.flash = fog.flash(look.x);
  const reach = Math.tan(FOV * Math.PI / 360) * (DIST * zoom * narrow - CUT) + 0.35; world.shaft.update(game, look.x, look.y + 0.16, reach, reach * cam.aspect); cam.layers.set(world.shaft.full ? RIDE_LAYER : 0); fx.calm.value = 1 - Math.min(1, world.shaft.cover * 1.15);
  world.update(game, intro, dt, time, look.x, look.y);
  world.pool.forFigures = true;
  hero.update(p, game.cyber, dt, time, renderer, rx, ry, false, scene && !scene.body ? 1e9 : rx);
  if (scene && !scene.canyon && scene.y < 8.5 && scene.thrust > 0.4) {
    // Abwind der Rotoren: je tiefer, desto mehr Schnee fliegt zur Seite
    const low = Math.min(1, (8.5 - scene.y) / 4); blast += low * dt * 110;
    for (; blast >= 1; blast--) { const d = Math.random() < 0.5 ? -1 : 1; fx.emit(1, scene.x + d * 3.8, 0.05, 2, d * (3 + Math.random() * 9), 0.6, 3.2, WHITE, 0.8, 1.5); }
  }
  squad.forEach((c, n) => { const g = game.guards[n]; c.update(g, null, dt, time, renderer, g.prevX + (g.x - g.prevX) * k, g.y, g.shield, look.x, g.shield && !g.shieldUp && g.state !== 'hurt'); });
  world.pool.forFigures = false;
  shade.update(game.solids, (x, y) => world.snowy(x, y));
  fx.update(dt, cam, renderer.domElement.height / 2 / Math.tan(cam.fov * Math.PI / 360));
  post.u.t.value = time % 100; dark = Math.max(0, dark - dt * 1.6); post.u.fade.value = Math.max(game.fade, dark);
  if (ui.screen === null && intro.state !== 'run') sound.jets(game.time, p.x);
  world.blow(PARK.x, scene && !scene.canyon ? Math.max(0, Math.min(1, (8.5 - scene.y) / 4)) * scene.thrust : 0, dt, slam); slam = 0;
  sound.engine(intro.state === 'run' || intro.state === 'title' ? (intro.locked ? 0 : scene?.thrust ?? 0.3) : 0); post.u.hit.value = hit;
  fog.update(game, time, look.x, world.shaft.solid); for (const m of world.flatMist) m.visible = !rich;
  post.draw(dt, rich, ride ? SKY[roomAt(ride.def.from.x)] + (SKY[roomAt(ride.def.to.x)] - SKY[roomAt(ride.def.from.x)]) * ride.blend : SKY[game.room], fog.on(look.x));
  ui.hud(game, input, dt, (x, y) => { v.set(x, y, 0).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; });
}

/** `render: false` rechnet nur die Spiellogik, für schnelle Testdurchläufe */
function frame(dt: number, render = true) {
  time += dt; input.poll(); menus();
  if (ui.screen === 'intro' || (ui.screen === null && intro.state === 'run')) {
    for (const c of intro.step(dt)) onCue(c);
    if (intro.directing) act(dt);
    // Hinweise des Spiels warten, bis der Funkspruch vorbei ist
    if (intro.radio && game.messageT > 0) game.messageT += dt;
  }
  ui.radio = intro.radio;
  simulate(dt); if (render) draw(dt);
  touch(ui.screen === null, !!game.prompt?.ok, game.cyber.has('skin')); // TOUCH
}

ui.show('title', game, input);
let last = performance.now(), manual = false, slow = 16, tuned = performance.now() + 2000;
function loop(now: number) {
  const raw = now - last, dt = Math.min(0.05, raw / 1000); last = now;
  // Schafft die Grafikkarte keine 50 Bilder pro Sekunde, sinkt die Auflösung schrittweise
  if (!manual && raw < 250) { slow = slow * 0.97 + raw * 0.03; if (slow > 20 && now - tuned > 2500 && (quality > 0.5 || (rich && !chosen))) {
    // Reicht das nicht, gehen die teuren Effekte aus, außer man hat sie selbst eingeschaltet
    if (rich && !chosen && quality < 0.75) rich = false; else if (quality > 0.5) quality *= 0.85;
    tuned = now; slow = 16; resize(); } }
  if (!manual) frame(Math.max(dt, 0.001));
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Haken für automatische Tests und Bildschirmfotos (scripts/shoot.cjs)
Object.assign(window, { __r: renderer, __ks: { sound, get game() { return game; }, ui, input, idle, hero, squad, world, cam, look, intro, manual(b: boolean) { manual = b; }, frame, onEvent } });
