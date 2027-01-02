import * as THREE from 'three';
import { CANYON, WIPE, type Shot } from '../intro';
import { rng } from './pix';
import type { Roofs } from './roofs';
import { Batch, quad, type World } from './world';

/** Häuserschlucht der Anfangsszene. Ein Abschnitt von 96 m läuft endlos durch. */
export class Canyon {
  private roll = new THREE.Group(); private still = new THREE.Group(); private wipe: THREE.Mesh;
  private cars: { o: THREE.Object3D; v: number }[] = [];
  private opp = new THREE.Group(); private hauler = new THREE.Group(); private streaks: THREE.InstancedMesh; private sp: number[][] = []; private o = new THREE.Object3D();
  private dist = 0;
  private lamps: { x: number; y: number; z: number; color: number }[] = [];

  private sky!: THREE.Mesh; private show = { value: 0 }; private lane: THREE.Object3D[] = [];

  constructor(private w: World, roofs: Roofs) {
    const m = w.mats, P = CANYON.period, skins = [m.brick, m.corrCold, m.panel, m.corr, m.panelWarm], seg = new THREE.Group(), b = new Batch(), r = rng(71);
    const row = (z: number, lo: number, hi: number, wMin: number, wMax: number, gap: number, seed: number, lit: number) => {
      for (let x = 0, i = 0; x < P - wMin * 0.6; i++) {
        const wd = Math.min(P - x - 0.5, wMin + r() * (wMax - wMin)), top = lo + r() * (hi - lo), q = z - r() * 2.5;
        roofs.tower(b, x, x + wd, -22, top, q, skins[(i * 2 + seed) % 5], seed * 50 + i, lit);
        b.box(x - 0.15, top, q - 5, x + wd + 0.15, top + 0.3, q + 0.15, m.beam); w.snowCap(b, x, x + wd, top + 0.3, q - 1.5, q + 0.1);
        if (r() < 0.6) b.tube([[x + wd * 0.3, top, q - 2], [x + wd * 0.3, top + 2 + r() * 4, q - 2]], 0.07, m.pipe, 5);
        if (r() < 0.6) b.box(x + wd * 0.55, top, q - 3, x + wd * 0.55 + 2, top + 1.3, q - 1, m.ac);
        x += wd + 0.6 + r() * gap;
      }
    };
    row(-24, 13, 27, 7, 13, 3, 1, 0.5); row(-12, 6, 17, 6, 11, 9, 2, 0.42); row(1.6, 4.4, 7.2, 8, 13, 7, 3, 0.3);
    // Leuchtreklamen, teils hochkant an Auslegern
    for (const [x, y, z, q, k] of [[6, 11, -11.6, m.neonFood, 2.6], [27, 14, -11.4, m.neonHotel, 2.6], [45, 9.6, -11.4, m.neonCorp, 3], [63, 13, -11.4, m.neonAd, 3], [82, 10.4, -11.4, m.neonC, 2.6]] as const) {
      const [sw, sh] = (q.userData.size as number[]).map(s => s * k); b.box(x, y, z, x + sw, y + sh, z + 0.2, q, undefined, true);
      for (const h of [0.2, 0.8]) b.box(x + sw * h, y - 0.5, z - 1.5, x + sw * h + 0.12, y + sh + 0.2, z, m.beam);
    }
    // Hochstraße unter dem Flugweg und Brücken zwischen den Häusern
    b.box(0, 3.4, -9.4, P, 3.9, -7, m.beam, m.floorTop); for (let x = 0; x < P; x += 2) b.add(quad(x, 3.9, 2, 1.1, -7), m.rail);
    for (let x = 4; x < P; x += 12) b.box(x, -22, -8.8, x + 0.8, 3.4, -7.8, m.post);
    for (const [x, y] of [[20, 16], [72, 15]]) { b.box(x, y, -24, x + 3.2, y + 2.6, -10, m.panel); b.box(x + 0.2, y + 0.8, -10, x + 3, y + 1.7, -9.95, m.window); }
    for (const [x, y] of [[14, 12.5], [39, 15], [66, 13.5], [88, 15.5]]) b.cable([x, y, -11], [x + 9, y + 1, 2], 1.4, m.dark, 0.05);
    b.build(seg);
    for (const k of [-1, 0, 1, 2]) { const q = k ? seg.clone() : seg; q.position.x = P * k; q.userData.far = k < 0 || k > 1; this.roll.add(q); }
    // Gegenseite der Schlucht: nur zu sehen, wenn die Kamera selbst in der Schlucht fliegt
    const c0 = b0(); function b0() { return new Batch(); }
    const row2 = (z: number, lo: number, hi: number, gap: number, seed: number, lit: number) => { for (let x = 0, i = 0; x < P - 5; i++) { const wd = Math.min(P - x - 0.5, 7 + r() * 6), top = lo + r() * (hi - lo), q = z - r() * 2; roofs.tower(c0, x, x + wd, -22, top, q, skins[(i * 2 + seed) % 5], seed * 50 + i, lit); c0.box(x - 0.15, top, q - 5, x + wd + 0.15, top + 0.3, q + 0.15, m.beam); x += wd + 0.6 + r() * gap; } };
    row2(-13, 9, 19, 6, 5, 0.42); row2(-25, 16, 29, 3, 6, 0.5);
    for (const [x, y, q, k] of [[14, 10, m.neonHotel, 3], [38, 12, m.neonC, 3.4], [60, 9, m.neonFood, 3], [80, 13, m.neonCorp, 3]] as const) { const [sw, sh] = (q.userData.size as number[]).map(s => s * k); c0.box(x, y, -12.6, x + sw, y + sh, -12.4, q, undefined, true); }
    for (const k of [-1, 0, 1, 2]) { const q = new THREE.Group(); if (k === -1) c0.build(q); else q.add(...this.opp.children[0].children.map(o => o.clone())); q.rotation.y = Math.PI; q.position.x = P * (k + 1); this.opp.add(q); }
    this.roll.add(this.opp);
    // Horizont rundum: Abendglut in Flugrichtung, kaltes Blau im Rücken
    const sky = new THREE.Mesh(new THREE.CylinderGeometry(88, 88, 190, 48, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { a0: this.show },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: /* glsl */`varying vec3 d;uniform float a0;void main(){vec2 n=normalize(d.xz);float h=clamp((d.y+20.)/95.,0.,1.),a=-n.x;
        vec3 warm=mix(vec3(1.3,.5,.2),vec3(.3,.08,.07),pow(h,.7)),cold=mix(vec3(.2,.17,.2),vec3(.02,.03,.05),pow(h,.6));
        vec3 c=mix(cold,warm,smoothstep(-.7,.5,a));float s=length(vec2(n.y*1.5,(d.y-14.)*.016));c+=step(0.,a)*vec3(2.6,1.15,.42)*exp(-s*3.4);
        // Silhouetten ferner Türme
        float q=floor(atan(n.y,a)*24.),t=fract(sin(q*12.99)*43758.5),e=step(d.y,3.+t*t*19.);c=mix(c,c*vec3(.42,.34,.36),e);gl_FragColor=vec4(c,a0);}` }));
    sky.renderOrder = -9.8; sky.position.y = 20; this.sky = sky; this.still.add(sky);
    for (const [x, y, z, c, s] of [[9, 12, -10.6, 0xffa040, 7], [30, 14.8, -10.6, 0xff5a9a, 6], [48, 10.4, -10.6, 0x49c8ff, 7], [67, 13.8, -10.6, 0xff4a7a, 8], [85, 11, -10.6, 0x49ffb4, 5]]) {
      this.lamps.push({ x, y, z: z + 2, color: c });
      for (const k of [-P, 0, P, 2 * P]) { const h = w.fx.halo(x + k, y, z, s, c, 0.45); this.roll.add(h); }
    }
    for (const l of this.lamps) w.pool.defs.push({ x: 0, y: l.y, z: l.z, color: l.color, k: 60, dist: 15, at: v => v.set(this.wrap(l.x), l.y, l.z), on: () => this.still.visible ? 1 : 0 });
    // Verkehr: eigene Spur langsam, Gegenspur schnell
    for (const [x, y, z, v, left] of [[-26, 13.4, -7.5, 2.5, 1], [6, 14.2, -9, 3.4, 1], [24, 12.9, -8, 1.9, 1], [-8, 8.6, -5.6, 33, 0], [18, 8.3, -6, 31, 0], [34, 9, -5.8, 36, 0]]) {
      const o = w.car(left ? -1 : 1, left ? 0xffe0b0 : 0xffc080, 1.15); o.position.set(x, y, z); this.still.add(o); this.cars.push({ o, v }); this.lane.push(o);
    }
    this.still.position.x = CANYON.x; this.roll.position.x = CANYON.x;
    const haze = w.fx.mist(CANYON.x, 2.5, -10, 110, 15, 0xe07038, 0xe07038, 0.6, 0.05, 0.1), low = w.fx.mist(CANYON.x, 3.4, -3, 110, 8, 0xc8643a, 0xc8643a, 0.42, 0.09); this.still.attach(haze); this.still.attach(low);
    this.haze = haze; this.low = low;
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.018, 0.018), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.75), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), 90);
    this.streaks.frustumCulled = false; for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = 3 + r() * 8; this.sp.push([r() * 90 - 60, 10 + Math.sin(a) * d * 0.8, -2 + Math.cos(a) * d, 0.8 + r() * 0.7]); }
    this.still.add(this.streaks); this.makeHauler(m); this.still.add(this.hauler);
    // Haus dicht vor der Kamera, hinter dem der Schnitt in den Hof liegt
    const c = new Batch(); roofs.tower(c, -WIPE.w / 2, WIPE.w / 2, -20, 40, 0, m.corrCold, 900, 0.06); const g = new THREE.Group(); c.build(g); this.wipe = g as never;
    g.traverse(o => { o.castShadow = false; }); w.scene.add(this.roll, this.still, g);
  }
  private haze: THREE.Object3D; private low: THREE.Object3D;
  /** Frachter: 60 m lang, kommt entgegen und füllt die Schlucht. Nase zeigt nach +x */
  private makeHauler(m: World['mats']) {
    const b = new Batch(), L = 30, glow = (r: number, g: number, c: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, c) }), white = glow(5, 4.4, 3.4), red = glow(5, 0.5, 0.25), amber = glow(4, 1.7, 0.4);
    b.box(-L, 11.6, -9.4, L - 4, 17, 2, m.panel); b.box(-L + 2, 10.9, -7.6, L - 6, 11.6, 0.2, m.dark); b.box(L - 4, 12.2, -8.6, L, 16, 1.2, m.beam); b.box(-L + 4, 17, -7, L - 14, 18.6, -0.4, m.panelWarm);
    // Rippen, Rohre und Lichtbänder am Bauch: daran liest man das Tempo ab
    for (let x = -L + 2; x < L - 6; x += 3) { b.box(x, 10.6, -9.5, x + 0.5, 11.6, 2.1, m.beam); b.box(x + 1.5, 10.84, -4.4, x + 2.5, 10.9, -3, (x / 3 | 0) % 2 ? amber : white); }
    for (const z of [-8.6, 1.1]) { b.box(-L + 1, 11.5, z, L - 5, 11.6, z + 0.2, red); b.tube([[-L, 11.2, z + 0.1], [L - 5, 11.2, z + 0.1]], 0.2, m.pipe, 6); }
    for (let x = -L + 3; x < L - 8; x += 7) for (const z of [-7, -2.6]) b.box(x, 10.5, z, x + 3.4, 11, z + 2.2, m.hazard);
    for (const z of [-7.8, -5.4, -2.8, -0.4]) b.box(L - 0.05, 12.9, z, L + 0.1, 13.6, z + 0.9, white);
    for (let z = -6; z < -1.5; z += 1.3) b.box(L - 0.05, 15, z, L + 0.06, 15.6, z + 0.9, m.window);
    for (const z of [-8, -4.6, -1.2]) b.box(-L - 0.2, 12.4, z, -L, 14.8, z + 2.2, glow(0.6, 2.6, 4));
    b.build(this.hauler); this.hauler.traverse(o => { o.castShadow = false; });
    for (const z of [-7.3, -0.1]) { const h = this.w.fx.halo(L + 0.6, 13.2, z, 15, 0xffe2b8, 1); this.hauler.add(h); } this.hauler.add(this.w.fx.halo(-L - 1, 13.5, -3.5, 16, 0x60c8ff, 0.9));
  }
  /** Lage im Durchlauf, so dass immer 48 m links und rechts der Bildmitte gefüllt sind */
  private wrap(x: number) { const P = CANYON.period; return CANYON.x + (x + this.dist) % P - P / 2; }

  /** `speed` in m/s; `wipe`: Lage des nahen Hauses zur Kamera */
  update(s: Shot, camX: number, camY: number, dt: number) {
    const { canyon: on, speed, wipe } = s, free = on && s.free > 0 && s.eye.z < 9;
    this.roll.visible = this.still.visible = on; this.wipe.visible = wipe !== null;
    if (wipe !== null) this.wipe.position.set(camX + wipe, camY - 8, 8.5);
    if (!on) return;
    this.show.value = Math.min(1, s.free * 12); this.w.fx.flow.value += speed * s.free * 0.6 * dt;
    this.opp.visible = this.sky.visible = free; this.haze.visible = this.low.visible = s.free < 0.5; for (const q of this.roll.children) if (q.userData.far) q.visible = free;
    this.hauler.visible = s.hauler !== null; if (s.hauler !== null) this.hauler.position.x = s.hauler; for (const o of this.lane) o.visible = s.hauler === null;
    // Lichtstreifen im Fahrtwind
    (this.streaks.material as THREE.MeshBasicMaterial).opacity = s.rush * 0.55; this.streaks.visible = s.rush > 0.02;
    if (this.streaks.visible) { this.sp.forEach((q, i) => { q[0] += speed * 1.5 * q[3] * dt; if (q[0] > 30) q[0] -= 90; this.o.position.set(q[0], q[1], q[2]); this.o.scale.set(1 + speed * 0.07 * q[3], 1, 1); this.o.updateMatrix(); this.streaks.setMatrixAt(i, this.o.matrix); }); this.streaks.instanceMatrix.needsUpdate = true; }
    const P = CANYON.period; this.dist += speed * dt; this.roll.position.x = CANYON.x + this.dist % P - P * 1.5;
    for (const c of this.cars) { c.o.position.x += c.v * dt; if (c.o.position.x > 42) c.o.position.x -= 84; }
  }
}
