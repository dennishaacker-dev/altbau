import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { D, K, STEAM, steamAge } from '../sim/level';
import type { Game } from '../sim/game';
import type { LightPool } from './lights';
import { DEPTH, VERT, type ScenePass } from './depth';
import { rng } from './pix';

const LIGHTS = 14, PUFFS = 12;
/** Nebel je Raum: Dichte am Boden, Höhe in Metern, in der er dünn wird, wie weit er nach hinten reicht, Eigenfarbe (`warm`: links im Hof) und Böden [von, bis, Höhe] */
type Ground = [number, number, number];
const FLAT: Ground[] = [[-1e4, 1e4, 0]];
const ROOM: Record<Game['room'], { k: number; h: number; z: number; c: number; warm?: number; g?: Ground[] }> = {
  hof: { k: 0.17, h: 1, z: -5, c: 0x1e3a42, warm: 0x8a4524 },
  halle: { k: 0.17, h: 1.9, z: -7.5, c: 0x1c3a42 },
  tunnel: { k: 0.3, h: 1.15, z: -5, c: 0x1c3a42 },
  dach: { k: 0.22, h: 0.8, z: -6, c: 0x24343c, g: D.blocks },
  turm: { k: 0.08, h: 1.6, z: -6, c: 0x1c3a42 },
};
const GROUNDS = 5;

interface Flash { dir: number; x: number; y: number; c: THREE.Color; age: number }

/** Sammelt, was im Nebel leuchtet und ihn bewegt: Lampen, Schüsse, Zielstrahlen, Dampfdüsen, Figuren */
export class FogField {
  readonly u = {
    t: { value: 0 }, dens: { value: 0 }, /** Gebäudestück einer Fahrt: dort ist es klar */ cut: { value: new THREE.Vector4() }, top: { value: 1 }, own: { value: new THREE.Color() }, warm: { value: new THREE.Color() }, back: { value: -5 }, gr: { value: Array.from({ length: GROUNDS }, () => new THREE.Vector3(1e5, 1e5, 0)) }, tr: { value: [] as THREE.Vector4[] },
    lp: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, lc: { value: Array.from({ length: LIGHTS }, () => new THREE.Color()) }, ln: { value: 0 },
    /** Düsen, über denen die Luft flirrt: x, Höhe, Hitze */
    hz: { value: Array.from({ length: STEAM.length }, () => new THREE.Vector3()) },
    pf: { value: Array.from({ length: PUFFS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
  /** das jüngste Mündungsfeuer im Bild */
  flash(camX: number) { const f = this.flashes.filter(f => Math.abs(f.x - camX) < 12).pop(); return f ? { x: f.x - f.dir * 0.4, y: f.y, c: f.c, k: (1 - f.age / 0.16) ** 2 } : null; }
  private flashes: Flash[] = []; private seen = new WeakSet<object>();
  constructor(private pool: LightPool, trail: THREE.Vector4[]) { this.u.tr.value = trail; }
  /** In der Flugszene über der Schlucht gibt es keinen Bodennebel */
  on(camX: number) { return camX > -100; }
  /** Neue Schüsse merken. Läuft vor der Welt, damit Licht und Schatten im selben Bild wie der Schuss kommen */
  shots(g: Game, dt: number) {
    for (const b of g.bullets) if (!this.seen.has(b)) { this.seen.add(b); this.flashes.push({ dir: Math.sign(b.vx), x: b.x, y: b.y, c: new THREE.Color(b.mine ? 0xffb060 : 0xff6a3a), age: 0 }); }
    this.flashes = this.flashes.filter(f => (f.age += dt) < 0.16);
  }
  update(g: Game, t: number, camX: number, solid: { x: number; y: number; wide: number; high: number } | null = null) {
    const q = solid; if (q) this.u.cut.value.set(q.x - q.wide, q.x + q.wide, q.y, q.y + q.high); else this.u.cut.value.set(0, 0, 0, 0);
    const r = ROOM[g.room], u = this.u; u.t.value = t;
    u.dens.value = r.k; u.top.value = r.h; u.own.value.setHex(r.c); u.warm.value.setHex(r.warm ?? r.c); u.back.value = r.z;
    u.gr.value.forEach((v, i) => { const q = (r.g ?? FLAT)[i]; if (q) v.set(...q); else v.set(1e5, 1e5, 0); });
    let n = 0;
    const add = (x: number, y: number, z: number, d: number, c: THREE.Color, k: number) => { if (n < LIGHTS && k > 0.01) { u.lp.value[n].set(x, y, z, 1 / d); u.lc.value[n++].copy(c).multiplyScalar(k); } };
    // Schüsse zuerst: sie dürfen nie aus der Liste fallen
    for (const f of this.flashes) add(f.x, f.y, 0.3, 6, f.c, 34 * (1 - f.age / 0.16) ** 2);
    for (const b of g.bullets) add(b.x, b.y, 0, 2.6, ORANGE, 6);
    for (const q of g.guards) if (q.alive && q.aiming && Math.abs(q.x - camX) < 14) add(q.x + q.face * 0.6, q.y + 1.38, 0.2, 2.6, RED, 1 + q.charge ** 2 * 9);
    for (const l of this.pool.lit) add(l.position.x, l.position.y, l.position.z, l.distance, l.color, l.intensity);
    u.ln.value = n;
    // Dampf schiebt dichten Nebel nach, laufende Wachen reißen Lücken
    let p = 0; const puff = (x: number, y: number, size: number, k: number) => { if (p < PUFFS) u.pf.value[p++].set(x, y, size, k); };
    for (const s of STEAM) if (Math.abs(s.x - camX) < 14) {
      // Während des Ausstoßes wächst eine dichte Wolke, danach kriecht sie am Boden auseinander und verfliegt
      const [on, off] = steamAge(s, g.time), a = on >= 0 ? Math.min(1, on / 0.5) : Math.exp(-off * 0.85), size = on >= 0 ? 0.7 + on * 0.8 : 1.7 + off * 0.75;
      puff(s.x, 0.25, size, a * 2); if (s.x < K.crawl.x0 || s.x > K.crawl.x1) puff(s.x, K.top - 0.5 - off * 0.35, size * 0.9, a * 1.3);
    }
    for (const q of g.guards) if (Math.abs(q.x - camX) < 14 && Math.abs(q.vx) > 0.3) puff(q.x - Math.sign(q.vx) * 0.35, q.y + 0.6, 0.75, -0.6);
    STEAM.forEach((s, i) => { const [on, off] = steamAge(s, g.time); u.hz.value[i].set(s.x, s.x > K.crawl.x0 && s.x < K.crawl.x1 ? K.crawl.y : K.top, on >= 0 ? Math.min(1, on * 6) : Math.exp(-off * 1.6)); });
    while (p < PUFFS) u.pf.value[p++].set(0, 0, 1, 0);
  }
}
const ORANGE = new THREE.Color(0xff9a50), RED = new THREE.Color(0xff1808);

/** Tastet den Weg jedes Bildpunkts durch den Nebel ab, in halber Auflösung, und legt das Ergebnis weich über das Bild */
export class FogPass extends Pass {
  private half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  private q = new FullScreenQuad(); private march: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial; private eye = { value: new THREE.Vector3() };
  constructor(from: ScenePass, field: FogField, private cam: THREE.Camera) {
    super();
    const r = rng(404), noise = new THREE.DataTexture(Uint8Array.from({ length: 4096 }, () => r() * 255), 64, 64, THREE.RedFormat);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.magFilter = noise.minFilter = THREE.LinearFilter; noise.needsUpdate = true;
    const mk = (uniforms: Record<string, THREE.IUniform>, f: string) => new THREE.ShaderMaterial({ uniforms: { ...from.shared, ...uniforms }, vertexShader: VERT, fragmentShader: DEPTH + f, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.march = mk({ ...field.u, eye: this.eye, ns: { value: noise } }, /* glsl */`uniform float t,dens,top;uniform vec4 cut;uniform int ln;uniform float back;uniform vec3 own,warm,eye,gr[${GROUNDS}],lc[${LIGHTS}];uniform vec4 lp[${LIGHTS}],pf[${PUFFS}],tr[16];uniform sampler2D ns;
      float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(ns,(i+f+.5)/64.).r;}
      float m0(vec2 p){vec3 d=pos(p)-eye;return eye.x-d.x*eye.z/d.z;}
      void main(){vec3 P=pos(u),D=P-eye;gl_FragColor=vec4(0.,0.,0.,1.);
        // Nebel liegt zwischen Bildebene z = 1,9 und dem, was man dort sieht
        float a=(1.9-eye.z)/D.z;if(a>=1.)return;
        if(P.z<back){D*=(back-eye.z)/D.z;P=eye+D;a=(1.9-eye.z)/D.z;}
        float len=length(D)*(1.-a);vec3 A=eye+D*a;
        // Boden unter diesem Bildpunkt; neben den Dächern sinkt der Nebel in die Schlucht
        float fl=-9.;for(int i=0;i<${GROUNDS};i++)fl=max(fl,mix(-9.,gr[i].z,smoothstep(-.5,.1,m0(u)-gr[i].x)*smoothstep(-.5,.1,gr[i].y-m0(u))));
        vec3 air=mix(warm,own,smoothstep(4.,20.,m0(u)));
        // Sog der Figur: Lücke und Verwirbelung entlang ihrer Spur
        vec2 m=eye.xy+D.xy*(-eye.z/D.z),sw=vec2(0.);float gap=0.;
        for(int i=0;i<16;i++){vec2 d=m-tr[i].xy,v=tr[i].zw;float s=length(v),w=exp(-dot(d,d)*2.6)*min(1.,s*.3);gap=max(gap,w);sw+=w*(v*.09+vec2(-d.y,d.x)*s*.22);}
        float T=1.;vec3 L=vec3(0.);float j=h(floor(u*res*.5)/911.);
        for(int i=0;i<12;i++){vec3 p=A+(P-A)*((float(i)+j)/12.);
          vec2 q=vec2(p.x-sw.x*2.+p.z*.2,p.y*1.9-sw.y*2.+p.z*.3);
          float f=n(q*.6+vec2(t*.2,-t*.05))*.55+n(q*1.5+vec2(-t*.3,t*.1))*.3+n(q*3.7+vec2(t*.45,-t*.2))*.15;
          float y=max(0.,p.y-fl),k=exp(-y/top)*smoothstep(.36,.68,f)*2.6+.05*exp(-y*.4);
          for(int e=0;e<${PUFFS};e++){if(pf[e].w==0.)continue;vec2 d=(p.xy-pf[e].xy)/pf[e].z;float w=exp(-dot(d,d)-p.z*p.z*.25)*pf[e].w;k+=w>0.?w*(.35+f*.65):k*w;}
          k*=(1.+.7*smoothstep(.02,.2,gap)*smoothstep(.55,.25,gap))*(1.-.85*gap*smoothstep(2.6,.6,abs(p.z)));
          // vor der Figur dünner, damit Beine und Boden lesbar bleiben
          if(p.x>cut.x&&p.x<cut.y&&p.y>cut.z&&p.y<cut.w)k=0.;
          k*=dens*mix(1.,.45,smoothstep(-.2,.5,p.z));
          vec3 c=air;
          for(int e=0;e<ln;e++){vec3 d=lp[e].xyz-p;float r=dot(d,d)*lp[e].w*lp[e].w;if(r<1.)c+=lc[e]*(1.-r)*(1.-r)*.05/(.35+dot(d,d));}
          float s=exp(-k*len/12.);L+=T*(1.-s)*c;T*=s;}
        gl_FragColor=vec4(L,T);}`);
    this.mix = mk({ hz: field.u.hz, t: field.u.t, eye: this.eye, c: { value: null }, o: { value: this.half.texture } }, /* glsl */`uniform sampler2D c,o;uniform vec3 hz[${STEAM.length}],eye;uniform float t;
      void main(){float z=lin(u),w=0.;vec2 e=2./res;vec4 s=vec4(0.);
        for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 p=u+(vec2(x,y)+.5)*e;float k=1./(.05+abs(lin(p)-z));s+=textureLod(o,p,0.)*k;w+=k;}
        s/=w;
        // Hitzeflimmern: die Luft neben den Düsen verzerrt das Bild dahinter
        vec3 w0=pos(u),d=w0-eye;vec2 m=eye.xy-d.xy*eye.z/d.z,q=u;float hot=0.;
        for(int i=0;i<${STEAM.length};i++){vec2 a=m-hz[i].xy;hot+=hz[i].z*exp(-a.x*a.x*1.6)*smoothstep(.1,-.3,a.y)*smoothstep(-.1,.3,m.y);}
        hot*=smoothstep(.02,.1,abs(w0.z-.55)); // der Strahl selbst bleibt gerade
        if(hot>.02)q+=min(hot,1.)*vec2(sin(m.y*17.-t*19.)+sin(m.y*31.-t*27.+m.x*6.),.5*sin(m.x*13.+m.y*9.-t*15.))*.00105;
        gl_FragColor=vec4(textureLod(c,q,0.).rgb*s.a+s.rgb,1.);}`);
  }
  override setSize(w: number, h: number) { this.half.setSize(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))); }
  override render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.eye.value.setFromMatrixPosition(this.cam.matrixWorld); this.mix.uniforms.c.value = read.texture;
    this.q.material = this.march; r.setRenderTarget(this.half); this.q.render(r);
    this.q.material = this.mix; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r);
  }
}
