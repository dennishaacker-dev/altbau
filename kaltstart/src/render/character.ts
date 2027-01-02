import * as THREE from 'three';
import type { Actor } from '../sim/actor';
import type { Cyberware } from '../sim/cyberware';
import { mix, poseFor, type Pose } from './poses';

/**
 * Die Figur ist ein 3D-Skelett, das 24-mal pro Sekunde in ein winziges Bild gerendert wird.
 * Dadurch sieht sie aus wie ein Pixel-Sprite, bekommt aber das echte Licht der Szene ab,
 * und eingebaute Implantate sind in jeder Animation sichtbar.
 */
export const CHAR_PPM = 36;
const RT = 128, FPS = 24, SIZE = RT / CHAR_PPM, MID = 1.15;
export const CHAR_LAYER = 1;
const D = Math.PI / 180;
const THIGH = 0.45, SHIN = 0.44, FOOT = 0.08, UARM = 0.29, FARM = 0.27;
const COLS = 15, ROWS = 7;

const std = (color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
const glow = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

export type Look = 'hero' | 'gun' | 'shield';
/** Alle Figuren, damit beim Rendern der einen die anderen ausgeblendet werden können */
const ALL: Character[] = [];

export class Character {
  private gunMesh = new THREE.Group(); private batonMesh = new THREE.Group(); private shieldMesh = new THREE.Group();
  private visor = glow(6, 0.7, 0.3);
  quad: THREE.Mesh;
  private root = new THREE.Group();
  private hips = new THREE.Group(); private chest = new THREE.Group(); private head = new THREE.Group();
  private j: Record<'lt' | 'lk' | 'lf' | 'rt' | 'rk' | 'rf' | 'la' | 'le' | 'ra' | 're', THREE.Group>;
  private legParts: THREE.Object3D[] = []; private armParts: THREE.Object3D[] = []; private skinArm: THREE.Object3D[] = []; private tarnParts: THREE.Object3D[] = [];
  private servoGlow = glow(0.3, 3.4, 3.6); private armGlow = glow(4.5, 1.7, 0.3);
  private meshes: { m: THREE.Mesh; mat: THREE.Material }[] = [];
  private hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private cam = new THREE.OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, 0.1, 20);
  private rt = new THREE.WebGLRenderTarget(RT, RT, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  private cur: Pose | null = null;
  private yaw = -0.5; private acc = 1;
  private servoLight = new THREE.PointLight(0x40e8ff, 0, 4);
  // Mantelstoff: Gitter aus Punkten, oben an der Taille befestigt
  private cp = new Float32Array(COLS * ROWS * 3); private cq = new Float32Array(COLS * ROWS * 3);
  private cloth: THREE.Mesh; private anchors: THREE.Object3D[] = []; private clothReady = false;

  constructor(private scene: THREE.Scene, private look: Look = 'hero') {
    ALL.push(this);
    const G = () => new THREE.Group();
    this.j = { lt: G(), lk: G(), lf: G(), rt: G(), rk: G(), rf: G(), la: G(), le: G(), ra: G(), re: G() };
    this.build();
    this.cloth = this.buildCloth();
    scene.add(this.root, this.cloth);
    if (look === 'hero') scene.add(this.servoLight);
    this.cloth.visible = look === 'hero'; this.acc = ALL.length * 0.011;
    const reg = (o: THREE.Object3D) => o.traverse(q => {
      if (q instanceof THREE.Mesh) { q.layers.enable(CHAR_LAYER); q.castShadow = true; q.receiveShadow = true; q.frustumCulled = false; this.meshes.push({ m: q, mat: q.material }); }
    });
    reg(this.root); reg(this.cloth);

    // Nur für Figuren: Kantenlicht, damit sie sich immer vom Hintergrund lösen
    if (look === 'hero') {
    const rim = new THREE.DirectionalLight(0xffa880, 1.1); rim.position.set(-4, 5, -5);
    const rim2 = new THREE.DirectionalLight(0x8fe0ff, 2.2); rim2.position.set(5, 6, -3.5);
    const fill = new THREE.DirectionalLight(0xdcd8d0, 1.25); fill.position.set(2, 5, 7);
    for (const l of [rim, rim2, fill]) { l.layers.set(CHAR_LAYER); scene.add(l, l.target); }
    }
    this.cam.layers.set(CHAR_LAYER);

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.ShaderMaterial({
      uniforms: { m: { value: this.rt.texture }, px: { value: 1 / RT }, hit: { value: 0 }, shade: { value: 1 }, cloak: { value: 0 }, t: { value: 0 } },
      vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      // Helligkeit in Stufen mit leichtem Dithering: gemalte Farbflächen statt glattem 3D-Licht
      fragmentShader: /* glsl */`uniform sampler2D m;uniform float px,hit,shade,cloak,t;varying vec2 u;
        void main(){
          // Tarnhaut: Umriss flimmert, Inneres löst sich pixelweise auf
          vec2 g=floor(u/px);float wob=cloak*step(.55,sin(g.y*.55+t*9.)*sin(g.y*.13-t*4.))*px*2.;
          vec4 c=texture2D(m,u+vec2(wob,0.));
          if(cloak>.01){
            float n=fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5);
            if(n<cloak){
              float e=c.a<.5?max(max(texture2D(m,u+vec2(px,0.)).a,texture2D(m,u-vec2(px,0.)).a),max(texture2D(m,u+vec2(0.,px)).a,texture2D(m,u-vec2(0.,px)).a)):0.;
              if(e>.5){gl_FragColor=vec4(vec3(1.5,.55,1.05)*(.7+.45*sin(g.y*.3-t*7.)),.9);return;}
              if(c.a<.5)discard;
              gl_FragColor=vec4(c.rgb*.5+vec3(.1,.16,.2),.22+.25*step(.97,fract(g.y*.06-t*.9)));return;}
          }
          if(c.a<.5){
            float n=max(max(texture2D(m,u+vec2(px,0.)).a,texture2D(m,u-vec2(px,0.)).a),max(texture2D(m,u+vec2(0.,px)).a,texture2D(m,u-vec2(0.,px)).a));
            if(n<.5)discard;gl_FragColor=vec4(.006,.007,.01,.62);return;}
          float l=max(c.r,max(c.g,c.b))+1e-4,s=pow(l,.45);
          vec2 q=floor(u/px);float d=mod(q.x+q.y,2.)*.5-.25;
          float b=l>1.3?s:max(.5,floor(s*11.+d*.7+.5))/11.;
          gl_FragColor=vec4(mix(c.rgb/l*pow(b,1./.45),vec3(1.5,.5,.35),hit)*shade,1.);}`,
      transparent: true,
    }));
    this.quad.renderOrder = 1; this.quad.layers.enable(2); // auch während der Fahrt zwischen den Räumen
    scene.add(this.quad);
  }

  private build() {
    const coat = std(0x56664c), coatD = std(0x3c4a3a), skin = std(0xd09c7e, 0.8), hair = std(0x2e2a33, 1), pants = std(0x2c323c), boot = std(0x211f24, 0.5), fur = std(0xcdb995, 1), shirt = std(0x8c2f20), metal = std(0x8a9698, 0.35, 0.6), dark = std(0x15191c, 0.5, 0.4), leather = std(0x52331f, 0.6), patch = std(0xb9782a);
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rz = 0, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); p.add(o); return o; };
    const box = (a: number, b: number, c: number) => new THREE.BoxGeometry(a, b, c);
    const cyl = (a: number, b: number, h: number, sx = 1, sz = 1) => { const g = new THREE.CylinderGeometry(a, b, h, 9); g.scale(sx, 1, sz); return g; };
    const { j, hips, chest, head, root } = this, hero = this.look === 'hero';
    if (!hero) { coat.color.set(this.look === 'shield' ? 0x5a5148 : 0x3f4c5c); coatD.color.set(0x23292f); pants.color.set(0x262b33); fur.color.set(0x2b3238); shirt.color.set(0x2b3238); patch.color.set(0xb02a1c); }
    root.add(hips);
    add(hips, cyl(0.135, 0.15, 0.2, 0.92, 1.12), pants, 0, 0.02);
    for (const s of ['l', 'r'] as const) {
      const z = s === 'r' ? 0.095 : -0.095, t = j[`${s}t`], k = j[`${s}k`], f = j[`${s}f`];
      t.position.set(0, 0, z); hips.add(t);
      add(t, cyl(0.1, 0.073, THIGH + 0.05), pants, 0, -THIGH / 2);
      k.position.y = -THIGH; t.add(k);
      add(k, cyl(0.073, 0.058, SHIN * 0.5), pants, -0.005, -SHIN * 0.2);
      add(k, cyl(0.078, 0.066, SHIN * 0.62), boot, -0.005, -SHIN * 0.68); add(k, cyl(0.086, 0.084, 0.05), leather, -0.005, -SHIN * 0.4);
      f.position.y = -SHIN; k.add(f);
      add(f, box(0.26, 0.085, 0.11), boot, 0.055, -0.035); add(f, box(0.27, 0.03, 0.12), dark, 0.055, -FOOT + 0.01);
      // Beinservos
      const o = z > 0 ? 1 : -1;
      this.legParts.push(
        add(t, box(0.055, 0.33, 0.045), metal, 0.03, -0.24, o * 0.09), add(t, box(0.035, 0.2, 0.02), this.servoGlow, 0.035, -0.24, o * 0.12),
        add(k, new THREE.CylinderGeometry(0.075, 0.075, 0.05, 8), dark, 0, 0, o * 0.095, 0, Math.PI / 2),
        add(k, box(0.06, 0.36, 0.045), metal, -0.015, -0.2, o * 0.085), add(k, box(0.035, 0.24, 0.02), this.servoGlow, -0.01, -0.2, o * 0.115), add(k, box(0.07, 0.24, 0.07), metal, -0.1, -0.2, 0, 0.12));
    }
    chest.position.y = 0.1; hips.add(chest);
    add(chest, cyl(0.165, 0.14, 0.24, 0.86, 1.1), coat, 0, 0.1); add(chest, cyl(0.155, 0.175, 0.26, 0.84, 1.22), coat, 0, 0.33);
    add(chest, box(0.05, 0.42, 0.13), shirt, 0.135, 0.22); // offener Mantel vorn
    for (const z of [-0.085, 0.085]) add(chest, box(0.05, 0.3, 0.06), fur, 0.145, 0.34, z, -0.06);
    add(chest, cyl(0.152, 0.152, 0.055, 0.92, 1.12), leather, 0, 0.0); add(chest, box(0.03, 0.06, 0.07), metal, 0.145, 0, 0);
    add(chest, cyl(0.135, 0.165, 0.13, 1, 1.15), fur, -0.02, 0.48, 0, 0.12); add(chest, box(0.11, 0.1, 0.3), fur, -0.1, 0.5, 0, 0.25);
    for (const z of [-0.2, 0.2]) add(chest, new THREE.IcosahedronGeometry(0.088, 1), coat, 0, 0.4, z);
    add(chest, box(0.05, 0.3, 0.2), coatD, -0.14, 0.24, 0);
    if (hero) for (const z of [-0.12, 0, 0.12]) this.tarnParts.push(add(chest, box(0.03, 0.3, 0.02), glow(2.6, 0.7, 1.7), 0.172, 0.22, z));
    if (hero) { // Kuriertasche mit dem Paket
      add(chest, box(0.15, 0.27, 0.25), leather, -0.23, 0.2, 0, 0.1); add(chest, box(0.16, 0.05, 0.27), metal, -0.235, 0.27, 0, 0.1); add(chest, box(0.155, 0.03, 0.1), glow(2.4, 1.1, 0.25), -0.235, 0.16, 0, 0.1);
      add(chest, box(0.03, 0.44, 0.05), leather, 0.155, 0.24, 0.02, 0, );
    }
    // Kopf
    head.position.set(0.015, 0.53, 0); chest.add(head);
    add(head, cyl(0.055, 0.065, 0.12), skin, 0, 0.0);
    add(head, new THREE.SphereGeometry(0.105, 9, 7).scale(1, 1.12, 0.84) as THREE.BufferGeometry, skin, 0.01, 0.14);
    add(head, box(0.12, 0.085, 0.115), skin, 0.045, 0.075); add(head, box(0.045, 0.045, 0.035), skin, 0.122, 0.125);
    for (const z of [-0.045, 0.045]) { add(head, box(0.03, 0.028, 0.028), dark, 0.1, 0.15, z); }
    add(head, box(0.13, 0.05, 0.12), std(0x6e4a3a), 0.045, 0.045); // Bartschatten
    if (!hero) {
      // Helm mit glühendem Visier, Brustplatte, Schulterpanzer
      add(head, new THREE.SphereGeometry(0.142, 9, 7).scale(1.08, 1.02, 0.95) as THREE.BufferGeometry, coatD, -0.005, 0.18);
      add(head, box(0.05, 0.045, 0.17), this.visor, 0.122, 0.165); add(head, box(0.14, 0.09, 0.16), dark, 0.05, 0.065); add(head, box(0.2, 0.03, 0.06), metal, -0.02, 0.325);
      add(chest, box(0.1, 0.3, 0.3), metal, 0.11, 0.3); add(chest, box(0.1, 0.34, 0.26), dark, -0.17, 0.28); add(hips, box(0.12, 0.16, 0.34), coatD, 0.06, -0.06); add(hips, box(0.12, 0.16, 0.34), coatD, -0.07, -0.06);
      for (const z of [-0.25, 0.25]) add(chest, box(0.18, 0.1, 0.13), metal, 0, 0.45, z);
      for (const q of [j.lk, j.rk]) add(q, box(0.07, 0.13, 0.11), metal, 0.055, 0);
    }
    if (hero) add(head, new THREE.SphereGeometry(0.118, 8, 6).scale(1, 0.72, 0.9) as THREE.BufferGeometry, hair, -0.03, 0.235);
    if (hero) add(head, box(0.1, 0.16, 0.17), hair, -0.075, 0.16); if (hero) add(head, box(0.13, 0.06, 0.15), hair, 0.045, 0.272, 0.01, 0.35); if (hero) add(head, box(0.1, 0.05, 0.1), hair, -0.05, 0.305, 0.02, -0.3); if (hero) add(head, box(0.07, 0.05, 0.09), hair, -0.13, 0.235, 0, 0.5);
    for (const z of [-0.093, 0.093]) add(head, box(0.045, 0.02, 0.016), this.servoGlowDim(), -0.01, 0.16, z);
    // Arme
    for (const s of ['l', 'r'] as const) {
      const z = s === 'r' ? 0.215 : -0.215, a = j[`${s}a`], e = j[`${s}e`], o = z > 0 ? 1 : -1;
      a.position.set(0, 0.4, z); chest.add(a);
      add(a, cyl(0.078, 0.064, UARM + 0.05), coat, 0, -UARM / 2); add(a, box(0.08, 0.07, 0.02), patch, 0, -0.1, o * 0.07);
      e.position.y = -UARM; a.add(e);
      const sl = add(e, cyl(0.068, 0.06, FARM * 0.82), coat, 0, -FARM * 0.38), cu = add(e, cyl(0.07, 0.07, 0.045), fur, 0, -FARM * 0.8), ha = add(e, box(0.075, 0.11, 0.06), skin, 0.005, -FARM - 0.035);
      if (s === 'r') {
        this.skinArm.push(sl, cu, ha);
        this.armParts.push(
          add(e, cyl(0.1, 0.085, FARM * 0.95), metal, 0, -FARM * 0.42), add(e, cyl(0.106, 0.106, 0.05), dark, 0, -FARM * 0.2), add(e, cyl(0.1, 0.1, 0.04), dark, 0, -FARM * 0.8),
          add(e, box(0.06, 0.16, 0.03), this.armGlow, 0.02, -FARM * 0.48, 0.09), add(e, box(0.03, 0.16, 0.06), this.armGlow, 0.092, -FARM * 0.48, 0),
          add(e, box(0.12, 0.14, 0.1), dark, 0.01, -FARM - 0.05), add(e, box(0.06, 0.08, 0.11), metal, 0.05, -FARM - 0.09), add(a, new THREE.IcosahedronGeometry(0.11, 1), metal, 0, 0, 0.02), add(a, cyl(0.085, 0.085, 0.07), metal, 0, -UARM * 0.85));
      }
    }
    // Waffen: Lauf zeigt entlang des Unterarms
    const gy = -FARM - 0.06; j.re.add(this.gunMesh, this.batonMesh); chest.add(this.shieldMesh);
    const long = hero ? 0.24 : 0.42;
    add(this.gunMesh, box(0.065, long, 0.05), dark, 0.045, gy - long / 2 + 0.04); add(this.gunMesh, box(0.03, long * 0.7, 0.055), metal, 0.075, gy - long / 2 + 0.05); add(this.gunMesh, box(0.1, 0.05, 0.045), dark, 0, gy);
    if (!hero) add(this.gunMesh, box(0.05, 0.05, 0.06), this.visor, 0.085, gy - 0.12);
    add(this.batonMesh, cyl(0.022, 0.022, 0.55), dark, 0.02, gy - 0.2); add(this.batonMesh, cyl(0.032, 0.032, 0.2), glow(0.6, 2.6, 5), 0.02, gy - 0.4);
    this.shieldMesh.position.set(0.44, 0.06, -0.02);
    add(this.shieldMesh, box(0.05, 1.22, 0.66), coatD); add(this.shieldMesh, box(0.03, 0.2, 0.42), glow(0.3, 1.2, 1.6), 0.03, 0.38); add(this.shieldMesh, box(0.06, 0.05, 0.68), metal, 0.005, 0.6); add(this.shieldMesh, box(0.06, 0.05, 0.68), metal, 0.005, -0.6); add(this.shieldMesh, box(0.035, 0.1, 0.5), patch, 0.03, -0.1);
    // Ansatz des Mantelstoffs rund um die Taille, vorn offen
    for (let c = 0; c < COLS; c++) {
      const a = (28 + (304 * c) / (COLS - 1)) * D, o = new THREE.Object3D();
      o.position.set(Math.cos(a) * 0.145, 0.0, Math.sin(a) * 0.178); chest.add(o); this.anchors.push(o);
    }
  }
  private servoGlowDim() { return glow(0.2, 1.6, 1.8); }

  private buildCloth() {
    const g = new THREE.BufferGeometry(), ix: number[] = [], col: number[] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const edge = c < 1 || c > COLS - 2, hem = r === ROWS - 1, k = edge ? 0.42 : hem ? 0.5 : c % 4 === 2 ? 0.74 : 1;
      const q = new THREE.Color(0x56664c).multiplyScalar(k); col.push(q.r, q.g, q.b);
      if (r < ROWS - 1 && c < COLS - 1) { const i = r * COLS + c; ix.push(i, i + 1, i + COLS, i + 1, i + COLS + 1, i + COLS); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.cp, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix);
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, flatShading: true }));
  }

  private apply(p: Pose, player: Actor) {
    const { j, hips, chest, head } = this;
    const leg = (t: THREE.Group, k: THREE.Group, f: THREE.Group, a: number, b: number, c: number) => { t.rotation.z = a * D; k.rotation.z = -b * D; f.rotation.z = c * D + Math.max(-0.4, Math.min(0.4, -(a - b + p.lean * 0) * D)) * 0.9; };
    leg(j.lt, j.lk, j.lf, p.lt, p.lk, p.lf); leg(j.rt, j.rk, j.rf, p.rt, p.rk, p.rf);
    const arm = (a: THREE.Group, e: THREE.Group, x: number, o: number, b: number, s: number) => { a.rotation.set(-s * o * D, 0, x * D); e.rotation.z = b * D; };
    arm(j.la, j.le, p.la, p.lo, p.le, -1); arm(j.ra, j.re, p.ra, p.ro, p.re, 1);
    chest.rotation.set(0, p.twist * D, -(p.lean + p.curl) * D);
    hips.rotation.set(0, -p.twist * 0.5 * D, 0);
    head.rotation.set(0, -p.twist * 0.8 * D, -(p.head - p.lean * 0.35) * D);
    // Becken so setzen, dass der tiefere Fuß den Boden berührt
    const low = (a: number, b: number, f: number) => {
      const s = (a - b) * D, kx = Math.cos(a * D) * THIGH + Math.cos(s) * SHIN;
      const fa = s + f; return kx + Math.max(0.075 * Math.cos(fa) - 0.19 * Math.sin(fa), 0.075 * Math.cos(fa) + 0.075 * Math.sin(fa));
    };
    const ground = Math.max(low(p.lt, p.lk, j.lf.rotation.z), low(p.rt, p.rk, j.rf.rotation.z), 0.3) + p.lift;
    const y = ground + (p.hipY - ground) * p.free;
    hips.position.set(0, y, 0);
    this.root.rotation.set(0, this.yaw, 0);
    this.root.position.set(player.x, player.y, player.z);
    if (p.roll) {
      // Rolle: ganzen Körper drehen, dann so verschieben, dass der tiefste Punkt den Boden berührt
      hips.rotation.z = -p.roll * D; hips.position.y = 0;
      this.root.updateMatrixWorld(true);
      const pts: [THREE.Object3D, number, number][] = [[hips, 0, 0.14], [chest, 0.36, 0.17], [head, 0.15, 0.13], [j.lk, 0, 0.07], [j.rk, 0, 0.07], [j.lf, 0, 0.08], [j.rf, 0, 0.08]];
      let low = 9, mx = 0; const v = new THREE.Vector3();
      for (const [o, h, rad] of pts) { o.localToWorld(v.set(0, h, 0)); low = Math.min(low, v.y - player.y - rad); mx += (v.x - player.x) / pts.length; }
      hips.position.y = -low;
      this.root.position.x -= mx;
    }
  }

  /** Hände an die Kante legen */
  private reach(player: Actor, k: number) {
    this.root.updateMatrixWorld(true);
    for (const s of ['l', 'r'] as const) {
      const a = this.j[`${s}a`], e = this.j[`${s}e`], o = s === 'r' ? 1 : -1;
      const v = this.chest.worldToLocal(new THREE.Vector3(player.ledge.x + player.face * 0.05, player.ledge.y + 0.03, o * 0.17)).sub(a.position);
      const A = UARM, B = FARM + 0.05, d = Math.min(A + B - 0.005, Math.max(0.16, v.length()));
      const el = Math.PI - Math.acos((A * A + B * B - d * d) / (2 * A * B)), off = Math.acos((A * A + d * d - B * B) / (2 * A * d));
      const th = Math.atan2(v.x, -v.y), tx = Math.asin(Math.max(-1, Math.min(1, -v.z / (v.length() + 1e-5))));
      const lerp = (x: number, y: number) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * k;
      a.rotation.z = lerp(a.rotation.z, th - off); a.rotation.x = lerp(a.rotation.x, tx * (Math.cos(th) > 0 ? 1 : 1)); e.rotation.z = lerp(e.rotation.z, el);
    }
  }

  /** Der Raum hat unterwegs gewechselt: Mantelstoff mitnehmen, damit er nicht neu fällt */
  shift(dx: number, dy: number) { for (const a of [this.cp, this.cq]) for (let i = 0; i < a.length; i += 3) { a[i] += dx; a[i + 1] += dy; } }

  private simCloth(dt: number, time: number, player: Actor) {
    this.root.updateMatrixWorld(true);
    const P = this.cp, Q = this.cq, v = new THREE.Vector3(), seg = 0.1;
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    const caps: [THREE.Vector3, THREE.Vector3, number][] = [];
    for (const s of ['l', 'r'] as const) {
      const a = this.j[`${s}t`].getWorldPosition(new THREE.Vector3()), b = this.j[`${s}k`].getWorldPosition(new THREE.Vector3()), c = this.j[`${s}f`].getWorldPosition(new THREE.Vector3());
      caps.push([a, b, 0.118], [b, c, 0.1]);
    }
    const hip = this.hips.getWorldPosition(new THREE.Vector3());
    for (let c = 0; c < COLS; c++) { this.anchors[c].getWorldPosition(v); v.toArray(P, c * 3); }
    if (!this.clothReady || Math.abs(P[0] - Q[0]) > 1.5) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = (r * COLS + c) * 3; const s = 1 + r * 0.14; P[i] = hip.x + (P[c * 3] - hip.x) * s; P[i + 1] = P[c * 3 + 1] - r * seg; P[i + 2] = hip.z + (P[c * 3 + 2] - hip.z) * s; }
      Q.set(P); this.clothReady = true;
    }
    const wind = -0.7 + Math.sin(time * 1.3) * 0.6 + Math.sin(time * 3.1) * 0.4;
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = (r * COLS + c) * 3, a = ((28 + (304 * c) / (COLS - 1)) * D);
      const ox = Math.cos(a) * cos + Math.sin(a) * sin, oz = -Math.cos(a) * sin + Math.sin(a) * cos;
      const flare = 1.5, f = [wind + ox * flare + Math.sin(time * 7 + r * 0.8 + c) * 0.25, -14, oz * flare];
      for (let q = 0; q < 3; q++) { const x = P[i + q], vel = Math.max(-0.14, Math.min(0.14, (x - Q[i + q]) * 0.986)); Q[i + q] = x; P[i + q] = x + vel + f[q] * dt * dt; }
    }
    for (let c = 0; c < COLS; c++) Q.set(P.subarray(c * 3, c * 3 + 3), c * 3);
    const link = (a: number, b: number, len: number, wa: number, wb: number, only = 0) => {
      const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.hypot(dx, dy, dz) + 1e-6;
      if (only && d > len) return;
      const k = (d - len) / d / (wa + wb);
      P[a] += dx * k * wa; P[a + 1] += dy * k * wa; P[a + 2] += dz * k * wa; P[b] -= dx * k * wb; P[b + 1] -= dy * k * wb; P[b + 2] -= dz * k * wb;
    };
    const ab = new THREE.Vector3(), ap = new THREE.Vector3();
    for (let it = 0; it < 5; it++) {
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const i = (r * COLS + c) * 3;
        link(i - COLS * 3, i, seg, r === 1 ? 0 : 1, 1);
        if (c) link(i - 3, i, 0.062 + r * 0.006, 1, 1);
        if (r > 1) link(i - COLS * 6, i, seg * 1.75, r === 2 ? 0 : 1, 1, 1); // Biegesteifigkeit
      }
      for (let n = COLS; n < COLS * ROWS; n++) {
        const i = n * 3;
        for (const [a, b, rad] of caps) {
          ab.subVectors(b, a); ap.set(P[i] - a.x, P[i + 1] - a.y, P[i + 2] - a.z);
          const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq())); ap.addScaledVector(ab, -t);
          const d = ap.length(); if (d < rad && d > 1e-5) { const k = (rad - d) / d; P[i] += ap.x * k; P[i + 1] += ap.y * k; P[i + 2] += ap.z * k; }
        }
        if (player.grounded && P[i + 1] < player.y + 0.05) P[i + 1] = player.y + 0.05;
        // nicht über die Hüfte hochschlagen
        if (player.state !== 'roll' && P[i + 1] > hip.y + 0.22) P[i + 1] = hip.y + 0.22;
      }
    }
  }

  private st = { x: 0, y: 0, z: 0, mid: 0, wide: 0, cloak: 0, l: new THREE.Vector3(), r: new THREE.Vector3() }; private sv = new THREE.Vector3();
  /** Wo die Figur den Boden verdeckt, für den Schatten unter ihr. null: nicht im Bild */
  stance() {
    if (!this.quad.visible) return null;
    const s = this.st, q = this.quad.position, dx = q.x - this.root.position.x, dy = q.y - MID - this.root.position.y;
    s.x = q.x; s.y = q.y - MID; s.z = q.z - 0.06; s.cloak = (this.quad.material as THREE.ShaderMaterial).uniforms.cloak.value;
    this.j.lf.getWorldPosition(s.l); this.j.rf.getWorldPosition(s.r); let a = Math.min(s.l.x, s.r.x), b = Math.max(s.l.x, s.r.x);
    for (const o of [this.hips, this.head]) { const x = o.getWorldPosition(this.sv).x; a = Math.min(a, x); b = Math.max(b, x); }
    for (const f of [s.l, s.r]) { f.x += dx; f.y += dy; }
    s.mid = (a + b) / 2 + dx; s.wide = (b - a) / 2; return s;
  }

  /** `shield`: trägt noch seinen Schild. `cyber` ist bei Wachen null. */
  update(player: Actor, cyber: Cyberware | null, dt: number, time: number, renderer: THREE.WebGLRenderer, rx: number, ry: number, shield = false, camX = rx, open = false) {
    const near = Math.abs(rx - camX) < 17;
    this.quad.visible = this.root.visible = near;
    if (!near) { this.cur = null; return; }
    const hero = this.look === 'hero';
    const { pose, blend, ik } = poseFor(player, time);
    if (!this.cur) this.cur = pose;
    const k = 1 - Math.exp(-blend * dt), roll = pose.roll;
    this.cur = mix(this.cur, pose, k); this.cur.roll = roll;
    // Drehung läuft über die Kamera: man sieht beim Wenden kurz das Gesicht
    const back = this.cur.yaw * D, want = player.face > 0 ? -0.5 + back : -(Math.PI - 0.5) - back;
    this.yaw += (want - this.yaw) * (1 - Math.exp(-15 * dt));
    this.apply(this.cur, player);
    if (ik > 0.01) this.reach(player, ik);
    const n = hero ? Math.max(1, Math.round(dt * 90)) : 0; for (let i = 0; i < n; i++) this.simCloth(dt / n, time, player);

    this.quad.position.set(rx, ry + MID, 0.06 + player.z);
    // im Schatten unter dem Vordach
    const uni = (this.quad.material as THREE.ShaderMaterial).uniforms; uni.cloak.value += ((hero && (player as { cloaked?: boolean }).cloaked ? 1 : 0) - uni.cloak.value) * (1 - Math.exp(-9 * dt)); if (uni.cloak.value < 0.01) uni.cloak.value = 0; uni.t.value = time % 100; uni.shade.value = 1 - 0.5 * Math.min(1, Math.max(0, (-player.z - 0.7) / 0.8));
    (this.quad.material as THREE.ShaderMaterial).uniforms.hit.value = Math.max(0, 1 - player.hitT / 0.14) * 0.85;
    this.visor.color.setRGB(6, 0.7, 0.3).multiplyScalar(player.state === 'dead' ? Math.max(0.03, 1 - player.t) : 1);
    const boost = Math.max(0, 1 - player.servoT / 0.5), energy = cyber?.energy ?? 0, legs = !!cyber?.has('legs'), arm = !!cyber?.has('arm'), ready = energy >= 1 ? 1 : 0.15;
    this.servoLight.position.set(rx, ry + 0.4, 0.6); this.servoLight.intensity = legs ? 0.7 * ready + boost * 30 : 0;
    const flash = Math.max(0, 1 - player.shotT / 0.07);
    if (flash > 0) { this.servoLight.color.setHex(0xffb060); this.servoLight.position.set(rx + player.face * 0.9, ry + 1.4, 0.7); this.servoLight.intensity = flash * 26; } else this.servoLight.color.setHex(player.move === 'heavy' && player.state === 'melee' ? 0xffa040 : 0x40e8ff);
    this.servoGlow.color.setRGB(0.3, 3.4, 3.6).multiplyScalar(0.5 * ready + 0.4 + boost * 3);
    this.armGlow.color.setRGB(2.6, 0.85, 0.12).multiplyScalar(player.state === 'force' || (player.state === 'melee' && player.move === 'heavy') ? 2.6 : energy >= 1 ? 0.8 : 0.15);

    this.acc += dt;
    if (this.acc < 1 / FPS) return;
    this.acc %= 1 / FPS;
    for (const o of this.legParts) o.visible = legs;
    for (const o of this.armParts) o.visible = arm;
    for (const o of this.tarnParts) o.visible = !!cyber?.has('skin');
    for (const o of this.skinArm) o.visible = !arm;
    const baton = (this.look === 'shield' && !player.aiming) || (player.state === 'melee' && player.move === 'baton');
    this.gunMesh.visible = hero ? player.aiming || player.state === 'cover' : !baton; this.batonMesh.visible = !hero && baton;
    if (player.state === 'dead') this.gunMesh.visible = this.batonMesh.visible = false; this.shieldMesh.visible = shield;
    // gesenkter Schild zeigt: jetzt ist er offen
    const s = this.shieldMesh, f = 1 - Math.exp(-16 * dt); s.position.y += ((open ? -0.42 : 0.06) - s.position.y) * f; s.rotation.z += ((open ? -0.5 : 0) - s.rotation.z) * f;
    this.cloth.geometry.attributes.position.needsUpdate = true;
    for (const { m, mat } of this.meshes) m.material = mat;
    this.cam.position.set(player.x, player.y + MID, 10);
    const old = { rt: renderer.getRenderTarget(), auto: renderer.shadowMap.autoUpdate, a: renderer.getClearAlpha(), fog: this.scene.fog };
    renderer.shadowMap.autoUpdate = false; this.scene.fog = null;
    const shown = ALL.map(c => c.root.visible);
    for (const c of ALL) if (c !== this) c.root.visible = c.cloth.visible = false;
    renderer.setRenderTarget(this.rt); renderer.setClearAlpha(0); renderer.clear();
    renderer.render(this.scene, this.cam);
    ALL.forEach((c, i) => { c.root.visible = shown[i]; c.cloth.visible = c.look === 'hero'; });
    renderer.setRenderTarget(old.rt); renderer.setClearAlpha(old.a); renderer.shadowMap.autoUpdate = old.auto; this.scene.fog = old.fog;
    // Im Hauptbild unsichtbar, aber weiterhin Schattenwerfer
    for (const { m } of this.meshes) m.material = this.hidden;
  }
}
