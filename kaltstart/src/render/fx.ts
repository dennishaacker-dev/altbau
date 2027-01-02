import * as THREE from 'three';
import { rng } from './pix';

export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}`;
const VERT = /* glsl */`varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;

export class Fx {
  time = { value: 0 };
  /** Vom Wind zurückgelegter Weg der Flocken */
  gust = { value: 0 };
  /** Fahrtwind in der Anfangsszene, in Metern */
  flow = { value: 0 };
  /** 0: kein Schnee, solange ein Gebäudestück das Bild füllt */
  calm = { value: 1 };
  group = new THREE.Group();
  /** Sog hinter der Figur: Spur aus Orten (xy) und Geschwindigkeit mal Stärke (zw) */
  readonly trail = { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, -99, 0, 0)) };
  private wakes = Array.from({ length: 16 }, () => ({ vx: 0, vy: 0, age: 9 })); private wakeAt = 0; private wakeT = 0;
  wake(dt: number, x: number, y: number, vx: number, vy: number) {
    const LIFE = 1.5, n = this.wakes.length; this.wakeT += dt;
    if (this.wakeT >= LIFE / n) { this.wakeT = 0; const i = this.wakeAt = (this.wakeAt + 1) % n; this.trail.value[i].set(x, y, 0, 0); this.wakes[i] = { vx, vy: vy * 0.6, age: 0 }; }
    // schwillt sanft an und klingt aus, damit keine Flocke springt
    this.wakes.forEach((w, i) => { w.age += dt; const k = w.age >= LIFE ? 0 : (1 - w.age / LIFE) ** 2 * (1 - Math.exp(-w.age * 11)); this.trail.value[i].z = w.vx * k; this.trail.value[i].w = w.vy * k; });
  }
  private snow: THREE.Points;
  private burst: THREE.Points;
  private parts: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; c: THREE.Color; g: number }[] = [];
  glowTex: THREE.Texture;

  constructor() {
    this.glowTex = this.radial();
    // Schnee
    // die letzten 420 fallen auf Höhe der Figur, damit man den Sog sieht
    const n = 1920, r = rng(5), pos = new Float32Array(n * 3), rnd = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos.set([r() * 30, r() * 16, i < 1500 ? -9 + r() * 14 : -1.5 + r() * 3], i * 3); rnd.set([r(), r(), r()], i * 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 3));
    // Flocken schreiben Tiefe, damit sie vor der unscharfen Stadt scharf bleiben
    this.snow = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { on: this.calm, t: this.time, gu: this.gust, fl: this.flow, tr: this.trail, cam: { value: new THREE.Vector3() }, px: { value: 100 } },
      vertexShader: /* glsl */`attribute vec3 rnd;uniform float t,px,gu,fl;uniform vec3 cam;uniform vec4 tr[16];varying float vA;varying vec3 vC;
        void main(){vec3 p=position;
          p.x+=-t*(1.2+rnd.x*1.6)+sin(t*.9+rnd.y*40.)*.35+gu*(.7+rnd.y*.6)+fl;p.y-=t*(.9+rnd.z*1.1);
          p.x=cam.x-15.+mod(p.x-cam.x,30.);p.y=cam.y-8.+mod(p.y-cam.y,16.);
          // Sog: in der Spur mitgerissen, daneben zurückströmend, dazu kleine Wirbel
          vec2 sw=vec2(0.);float zf=exp(-p.z*p.z*.2);
          for(int i=0;i<16;i++){vec2 d=p.xy-tr[i].xy,v=tr[i].zw;float q=dot(d,d),w=exp(-q*1.1)*zf;
            sw+=w*(v*(1.-.9*q)*.1+length(v)*.075*vec2(sin(rnd.x*40.+t*5.),cos(rnd.y*40.+t*6.)+.5));}
          p.xy+=sw;
          vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;
          gl_PointSize=max(1.5,px*(rnd.x>.85?2.:1.)/32.*1.1/max(-m.z,7.));
          // in der überdachten Kammer schneit es nicht
          float inside=step(20.,p.x)*step(p.x,28.)*step(p.y,5.1)*step(-4.5,p.z);inside=max(inside,step(100.,p.x)*step(p.x,280.));inside=max(inside,step(391.,p.x)*step(-5.3,p.z));inside=max(inside,step(363.,p.x)*step(p.y,7.8)*step(-5.,p.z));
          vA=(.35+.5*rnd.y)*(1.-inside)*smoothstep(1.,4.,-m.z);
          vC=mix(vec3(1.3,.72,.42),vec3(.6,.95,1.05),smoothstep(4.,18.,p.x));}`,
      fragmentShader: `uniform float on;varying float vA;varying vec3 vC;void main(){if(vA*on<.05)discard;gl_FragColor=vec4(vC,vA*on);}`,
    }));
    this.snow.frustumCulled = false;
    this.group.add(this.snow);

    const m = 260, bg = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['col', 4]] as const) bg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(m * s), s).setUsage(THREE.DynamicDrawUsage));
    this.burst = new THREE.Points(bg, new THREE.ShaderMaterial({
      transparent: true, uniforms: { px: { value: 100 } },
      vertexShader: `attribute vec4 col;uniform float px;varying vec4 vC;void main(){vC=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=px/32.*1.6/-m.z;}`,
      fragmentShader: `varying vec4 vC;void main(){if(vC.a<.02)discard;gl_FragColor=vC;}`,
    }));
    this.burst.frustumCulled = false;
    this.group.add(this.burst);
  }

  private radial() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#fff'); g.addColorStop(0.2, 'rgba(255,255,255,.42)'); g.addColorStop(0.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  /** Partikel mitnehmen, wenn unterwegs der Raum wechselt */
  shift(dx: number, dy: number) { for (const p of this.parts) { p.x += dx; p.y += dy; } for (const v of this.trail.value) { v.x += dx; v.y += dy; } }
  halo(x: number, y: number, z: number, size: number, color: number, k = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.set(x, y, z); s.scale.setScalar(size);
    this.group.add(s);
    return s;
  }

  /** Lichtschacht: Viereck aus vier Punkten, a/b oben (hell), c/d unten (ausklingend). */
  beam(a: number[], b: number[], c: number[], d: number[], z: number, color: number, k: number, hardLeft = 0.25, hardRight = 0.25) {
    const g = new THREE.BufferGeometry(), N = 12, p: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let v = 0; v <= N; v++) for (let u = 0; u <= N; u++) {
      const s = u / N, t = v / N;
      const L = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], R = [b[0] + (d[0] - b[0]) * t, b[1] + (d[1] - b[1]) * t];
      p.push(L[0] + (R[0] - L[0]) * s, L[1] + (R[1] - L[1]) * s, z); uv.push(s, t);
      if (u < N && v < N) { const q = v * (N + 1) + u; ix.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { t: this.time, c: { value: new THREE.Color(color).multiplyScalar(k) }, hl: { value: hardLeft }, hr: { value: hardRight } },
      vertexShader: VERT,
      fragmentShader: NOISE + /* glsl */`uniform float t,hl,hr;uniform vec3 c;varying vec2 vUv;varying vec3 vW;
        void main(){float e=smoothstep(0.,hl,vUv.x)*smoothstep(0.,hr,1.-vUv.x);
          float n=.55+.75*fbm(vW.xy*.5+vec2(t*.12,t*.05));
          float f=pow(1.-vUv.y,.9)*smoothstep(0.,.06,vUv.y);
          gl_FragColor=vec4(c*e*n*f,1.);}`,
    }));
    this.group.add(m);
    return m;
  }

  /**
   * Dampfstrahl aus einer Bodendüse: schießt hoch, staut sich unter der Decke, reißt ab und löst sich auf.
   * Gemalt wie Rauch, also deckend statt leuchtend, auf dem Pixelraster der Spielebene.
   */
  steam(x: number, top: number, left: THREE.Color, right: THREE.Color) {
    const W = 5.6, m = new THREE.Mesh(new THREE.PlaneGeometry(W, top), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: this.time, x0: { value: x }, top: { value: top }, on: { value: -1 }, off: { value: 9 }, pre: { value: 0 }, cl: { value: left }, cr: { value: right }, tr: this.trail },
      vertexShader: VERT,
      fragmentShader: NOISE + /* glsl */`uniform float t,x0,top,on,off,pre;uniform vec3 cl,cr;uniform vec4 tr[16];varying vec2 vUv;varying vec3 vW;float gap=0.,rim=0.;
        // Dichte an einer Stelle: x ab Düse, y ab Boden
        float dens(vec2 p){
          float hot=step(0.,on),y=p.y,front=hot>.5?on*17.-abs(p.x)*2.2-p.x*p.x*9.+(vn(vec2(p.x*9.,t*20.))-.5)*.5:99.,tail=hot>.5?-1.:off*6.-.4,age=hot>.5?0.:off;
          // Strahl: schmal an der Düse, nach oben breiter und zerfranst
          float wob=(vn(vec2(y*1.7-t*7.,x0))-.5)*mix(.34,.2,hot)*y/(1.+y*.5)*(1.+age*2.);
          float w=mix(.16+y*.19,(.1+y*.13+.09*y*y/(1.+y*.5))*(1.+.07*sin(t*47.)+.05*sin(t*83.)),hot)+age*.75,ax=abs(p.x+wob)/w;
          float n=fbm(vec2(p.x*mix(2.6,3.6,hot)+x0,y*mix(1.5,.95,hot)-t*mix(2.2,13.,hot))),jet=smoothstep(1.,mix(.25,.5,hot),ax+(n-.5)*mix(1.5,.5+min(y,2.)*.55,hot));
          jet*=smoothstep(front,front-.7,y)*smoothstep(tail,tail+1.1,y)*exp(-age*2.4);
          // Stau unter der Decke: rollt nach beiden Seiten weg und sinkt langsam ab
          float life=hot>.5?min(1.,max(0.,on*17.-top)*.16):1.,r=hot>.5?.6+2.*(1.-exp(-on*1.6)):min(2.6,2.35+off*.35);
          float drop=top-y,n2=fbm(vec2(abs(p.x)*1.5-t*1.3,drop*2.2+t*.5+x0)+n*.6);
          float roll=smoothstep(r,r*.35,abs(p.x)+(n2-.5)*1.3)*smoothstep(min(top*.5,.75+age*.5),.05,drop+(n2-.5)*.9)*life*exp(-age*1.1);
          // Reste: dünne Schwaden auf Körperhöhe, die auseinandertreiben
          float rest=0.;if(hot<.5&&off<2.6){float rr=.45+off*.85;rest=smoothstep(.34,.66,fbm(vec2(p.x*1.5+x0,y*1.9-off*.9)+n*.5))*exp(-p.x*p.x/(rr*rr))*smoothstep(3.,1.4,y)*smoothstep(0.,.2,off)*smoothstep(2.6,.9,off)*.8;}
          // Der Druck fegt am Boden nach beiden Seiten weg
          float foot=hot*smoothstep(-.02,.1,y)*smoothstep(.42,.05,y+(n-.5)*.5)*smoothstep(min(1.35,.2+on*5.),.15,abs(p.x)+(fbm(vec2(abs(p.x)*3.5-t*8.,y*5.+x0))-.5)*1.1)*.9;jet=max(jet,foot);
          // leises Zischen als Vorwarnung
          float puff=pre*smoothstep(.16,.02,abs(p.x+wob))*smoothstep(.75,.1,y+n*.5)*1.3;
          return max(max(max(jet,roll*.9),rest)*(1.-gap)*(1.+rim),puff);
        }
        void main(){vec2 p=floor(vec2(vW.x-x0,vW.y)*32.+.5)/32.;
          // Die Figur drückt den Dampf beiseite und zieht ihn in Wirbeln mit. Der heiße Strahl gibt nur wenig nach, er bleibt gefährlich
          vec2 sw=vec2(0.);float give=on>=0.?.3:1.;
          for(int i=0;i<16;i++){vec2 d=p+vec2(x0,0.)-tr[i].xy,v=tr[i].zw;float s=length(v),w=exp(-dot(d*vec2(1.,.75),d*vec2(1.,.75))*2.4)*min(1.,s*.35);
            gap=max(gap,w);sw+=w*(v*.1+vec2(-d.y,d.x)*s*.26);}
          // Verdrängter Dampf sammelt sich am Rand der Lücke
          rim=on>=0.?0.:smoothstep(.02,.2,gap)*smoothstep(.55,.25,gap)*.9;gap=on>=0.?0.:smoothstep(.2,.75,gap)*.92;p-=sw*give;
          float d=dens(p);
          #ifdef CORE
          if(d<mix(.5,.42,smoothstep(0.,.3,off)))discard;gl_FragColor=vec4(0.);return;
          #endif
          if(d<.02)discard;
          // Licht von der Decke: wer oben weniger Dampf über sich hat, ist heller. Das gibt den Wolken Körper
          float v=on>=0.?7.:2.,curl=fbm(vec2(p.x*4.2+x0,p.y*2.6-t*v)+vn(vec2(p.x*3.,p.y*2.-t*v*.8))*1.4);
          float sh=clamp(.12+(d-dens(p+vec2(.07,.16)))*1.1+smoothstep(.25,.75,curl)*.8,0.,1.);
          float e=smoothstep(.5,.4,abs(vUv.x-.5));
          vec3 c=mix(vec3(.05,.068,.08),vec3(.34,.4,.43),sh)*(.75+.25*d);
          // Lampen links und rechts färben die Flanken
          float side=clamp(.5+p.x/(.5+p.y*.4),0.,1.);c+=(.25+.75*sh)*mix(cl*(1.-side*.6),cr*(.4+side*.6),side);
          float al=smoothstep(0.,.95,d)*.93*e;
          // Heißer Kern: rasende, senkrecht gezogene Schlieren, an der Düse weißglühend, darüber orange auslaufend
          if(on>=0.){float wb=(vn(vec2(p.y*1.7-t*7.,x0))-.5)*.2*p.y/(1.+p.y*.5),st=vn(vec2((p.x+wb)*22.,p.y*1.1-t*21.))*.6+vn(vec2((p.x+wb)*45.,p.y*2.3-t*30.))*.4;
            float cw=.075+p.y*.075,core=smoothstep(1.,.2,abs(p.x+wb)/cw+(st-.5)*.8)*smoothstep(on*17.-.1,on*17.-.9,p.y),up=exp(-p.y*.8);
            c=mix(c,c*vec3(1.5,.92,.62)+vec3(.1,.035,.008),clamp(up*1.3,0.,.85)*(.5+.5*sh));
            c+=core*(vec3(1.9,.85,.28)*up*up*(.3+st)+vec3(.55,.5,.44)*smoothstep(2.2,.3,p.y)*(.2+st));
            al=max(al,core*.95*smoothstep(1.7,.9,p.y));}
          gl_FragColor=vec4(c,al);}`,
    }));
    m.position.set(x, top / 2, 0.55); m.renderOrder = 3; this.group.add(m);
    // Der dichte Kern schreibt nur Tiefe: so legt sich der Nebel dahinter und nicht davor, und die Gefahr bleibt klar sichtbar
    const c = m.material.clone(); c.uniforms = m.material.uniforms; c.defines = { CORE: 1 }; c.depthWrite = true; c.colorWrite = false;
    const core = new THREE.Mesh(m.geometry, c); core.renderOrder = 4; m.add(core);
    return m;
  }

  /** Ziehender Nebel. `cold` blendet von Warm (links) nach Kalt (rechts). */
  mist(x: number, y: number, z: number, w: number, h: number, warm: number, cold: number, k: number, speed: number, scale = 0.22) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: this.time, a: { value: new THREE.Color(warm) }, b: { value: new THREE.Color(cold) }, k: { value: k }, v: { value: speed }, s: { value: scale } },
      vertexShader: VERT,
      fragmentShader: NOISE + /* glsl */`uniform float t,k,v,s;uniform vec3 a,b;varying vec2 vUv;varying vec3 vW;
        void main(){vec2 q=vW.xy*s*vec2(1.,1.9);float n=fbm(q+vec2(t*v,0.)+fbm(q*1.7-vec2(t*v*.6,0.)));
          float e=smoothstep(0.,.45,vUv.y)*smoothstep(0.,.5,1.-vUv.y)*smoothstep(0.,.06,vUv.x)*smoothstep(0.,.06,1.-vUv.x);
          gl_FragColor=vec4(mix(a,b,smoothstep(6.,17.,vW.x)),e*smoothstep(.28,.95,n)*k);}`,
    }));
    m.position.set(x, y, z);
    this.group.add(m);
    return m;
  }

  private tracers = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true }), 24);
  private m4 = new THREE.Matrix4(); private tmp = new THREE.Object3D(); private tc = new THREE.Color();
  /** Leuchtspuren und Ziellinien der Wachen: [x, y, Winkel, Länge, Dicke, r, g, b] */
  lines(list: number[][]) {
    if (!this.tracers.parent) { this.tracers.frustumCulled = false; this.tracers.renderOrder = 2; this.group.add(this.tracers); }
    for (let i = 0; i < 24; i++) {
      const l = list[i];
      if (!l) { this.tracers.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); continue; }
      const o = this.tmp; o.position.set(l[0], l[1], 0.12); o.rotation.set(0, 0, l[2]); o.scale.set(l[3], l[4], 1); o.updateMatrix();
      this.tracers.setMatrixAt(i, o.matrix); this.tracers.setColorAt(i, this.tc.setRGB(l[5], l[6], l[7]));
    }
    this.tracers.instanceMatrix.needsUpdate = true; if (this.tracers.instanceColor) this.tracers.instanceColor.needsUpdate = true;
  }

  emit(n: number, x: number, y: number, spread: number, vx: number, vy: number, rnd: number, color: THREE.Color, life: number, g = 9) {
    for (let i = 0; i < n && this.parts.length < 260; i++) {
      const q = () => Math.random() - 0.5;
      this.parts.push({ x: x + q() * spread, y: y + Math.random() * 0.1, z: 0.1 + q() * 0.5, vx: vx + q() * rnd, vy: vy + Math.random() * rnd * 0.6, vz: q() * rnd * 0.4, life, max: life * (0.6 + Math.random() * 0.6), c: color, g });
    }
  }

  update(dt: number, cam: THREE.Camera, pxPerUnitAt1: number) {
    this.time.value += dt;
    const su = (this.snow.material as THREE.ShaderMaterial).uniforms;
    su.cam.value.copy(cam.position); su.px.value = pxPerUnitAt1;
    (this.burst.material as THREE.ShaderMaterial).uniforms.px.value = pxPerUnitAt1;
    const P = this.burst.geometry.attributes.position, C = this.burst.geometry.attributes.col;
    this.parts = this.parts.filter(p => (p.life -= dt) > 0);
    for (let i = 0; i < P.count; i++) {
      const p = this.parts[i];
      if (!p) { C.setW(i, 0); continue; }
      p.vy -= p.g * dt; p.vx *= 1 - dt * 1.5; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P.setXYZ(i, Math.round(p.x * 32) / 32, Math.round(p.y * 32) / 32, p.z);
      C.setXYZW(i, p.c.r, p.c.g, p.c.b, Math.min(1, p.life / p.max * 1.6));
    }
    P.needsUpdate = C.needsUpdate = true;
  }
}
