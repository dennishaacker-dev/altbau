import * as THREE from 'three';
import { LAMP_SHADE } from './lights';
import { rng } from './pix';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

export const VERT = `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`;
/** Tiefenpuffer lesen: lineare Tiefe und Ort in der Welt */
export const DEPTH = /* glsl */`uniform sampler2D dep;uniform mat4 inv;uniform vec2 nf,res;varying vec2 u;
float lin(vec2 p){float d=textureLod(dep,p,0.).r*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-d*(nf.y-nf.x));}
vec3 pos(vec2 p){vec4 w=inv*vec4(vec3(p,textureLod(dep,p,0.).r)*2.-1.,1.);return w.xyz/w.w;}`;

/** Was der nasse Boden vom letzten Bild spiegelt: Farbe und Tiefe in halber Auflösung */
export const mirror = { hist: { value: null as THREE.Texture | null }, vp: { value: new THREE.Matrix4() }, wet: { value: 0 } };

/** Pfützenkarte der ganzen Welt, vier Punkte je Meter. Schnee und Boden lesen dieselbe Karte: wo Wasser steht, ist er geschmolzen */
const PX = -20, PZ = -6, PW = 2000, PH = 40, pool = (() => {
  const r = rng(911), G = 128, g = Array.from({ length: G * G }, () => r()), at = (x: number, y: number) => g[(y & 127) * G + (x & 127)], f = (t: number) => t * t * (3 - 2 * t);
  const n = (x: number, y: number) => { const a = Math.floor(x), b = Math.floor(y), u = f(x - a), v = f(y - b); return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v; };
  return Uint8Array.from({ length: PW * PH }, (_, i) => { const x = i % PW / 4, z = (i / PW | 0) / 4; return 255 * (n(x * 0.42, z * 0.8) * 0.72 + n(x * 1.7 + 40, z * 2.6) * 0.28); });
})();
/** 0 = trocken, 1 = Pfütze */
export const puddle = (x: number, z: number) => { const a = Math.round((x - PX) * 4), b = Math.round((z - PZ) * 4); return a < 0 || a >= PW || b < 0 || b >= PH ? 0 : Math.min(1, Math.max(0, (pool[b * PW + a] / 255 - 0.5) / 0.08)); };

/** Macht ein Bodenmaterial nass: Pfützen auf dem Pixelraster, die das letzte Bild spiegeln */
export function makeWet(m: THREE.MeshStandardMaterial) {
  const map = new THREE.DataTexture(pool, PW, PH, THREE.RedFormat); map.magFilter = map.minFilter = THREE.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true;
  m.onBeforeCompile = s => {
    s.uniforms.pool = { value: map };
    Object.assign(s.uniforms, { hist: mirror.hist, hvp: mirror.vp, wetOn: mirror.wet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;').replace('#include <project_vertex>', '#include <project_vertex>\nvWw=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vWw;uniform sampler2D hist,pool;uniform mat4 hvp;uniform float wetOn;
      float wh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
      vec3 wq=(floor(vWw*32.)+.5)/32.;
      float wm=wetOn*step(-100.,vWw.x);
      float pn=texture2D(pool,((wq.xz-vec2(-20.,-6.))*4.+.5)/vec2(2000.,40.)).r;
      // Je Raum eine andere Oberfläche: draußen Wasser, in der Halle Öl, im Tunnel Eis, im Turm polierter Boden
      float X=vWw.x,oil=step(100.,X)*step(X,180.),ice=step(180.,X)*step(X,280.),pol=step(391.,X),out1=1.-oil-ice-pol;
      float pud=wm*(out1*smoothstep(.5,.58,pn)+oil*smoothstep(.57,.61,pn)+ice*smoothstep(.36,.52,pn)*.85+pol*.55);
      float wet=(wm*(.35*out1+.12*oil+.3*ice+.3*pol)+pud*.65)*(1.-.35*pol);
      roughnessFactor=mix(roughnessFactor,mix(.3,.38,ice),wet*.8);
      vec3 dry=diffuseColor.rgb;diffuseColor.rgb*=1.-(.45+.3*oil)*wet*(1.-ice);
      // Öl schillert am Rand, Eis ist milchig mit hellen Rissen und Reif am Rand
      float rim=smoothstep(.57,.6,pn)*smoothstep(.68,.61,pn);
      diffuseColor.rgb+=wm*oil*rim*.05*(.5+.5*cos(6.283*(pn*16.+vec3(0.,.33,.67))));
      float crack=step(.985,1.-abs(fract(wq.x*.37+sin(wq.z*2.3+wq.x*.9)*.31)-.5)*2.)+step(.985,1.-abs(fract(wq.z*.45+sin(wq.x*1.7)*.27)-.5)*2.);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.38,.5,.56),dry,.25)+crack*.3+step(.72,wh(floor(vWw.xz*32.)*.11))*.3*smoothstep(.54,.4,pn),wm*ice*smoothstep(.3,.42,pn)*.85);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pud*(.92-.3*pol)));')
      .replace('#include <opaque_fragment>', /* glsl */`if(wm>.01){
        vec3 V=normalize(wq-cameraPosition),acc=vec3(0.);float j=wh(floor(vWw.xz*32.)*.37);
        for(int s=0;s<4;s++){
          // Nasser Boden zieht Lichter senkrecht in die Länge: deshalb mehrere, steiler gestellte Strahlen
          float q=(float(s)+j)/4.,st=mix(mix(1.3,4.6,q),mix(1.4,2.6,q),pud),tt=.12;
          vec3 R=normalize(vec3(V.x+(wh(vec2(j,q))-.5)*mix(.08,.035,pud),-V.y*st,V.z)),hit=vec3(.012,.014,.017);
          for(int i=0;i<18;i++){tt*=1.3;vec4 c=hvp*vec4(wq+R*tt,1.);vec2 p=c.xy/c.w*.5+.5;
            if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)break;
            vec4 h=textureLod(hist,p,0.);float dz=c.w-h.a;if(dz>0.&&dz<.3+tt*.4){hit=min(textureLod(hist,p,1.+ice*.7+min(tt*.7,1.7)).rgb,vec3(2.2));break;}}
          acc+=hit*.25;}
        outgoingLight=mix(outgoingLight,acc,mix(.14*wm*(1.-.5*oil),.5-.1*ice,pud));}
      ${LAMP_SHADE}
      #include <opaque_fragment>`);
  };
}

/** Ungültige oder maßlose Glanzpunkte blitzen sonst für ein Bild weiß auf */
const CLEAN = 'vec3 clean(vec3 v){return v.r+v.g+v.b<300.?max(v,vec3(0.)):vec3(.02);}';

/** Zeichnet die Szene mit Tiefenpuffer und legt Umgebungsverdeckung darüber */
export class ScenePass extends Pass {
  base = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  // Mit Verkleinerungsstufen: aus ihnen kommt die weiche Spiegelung
  private hist = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private ao = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  readonly shared = { dep: { value: null as THREE.Texture | null }, inv: { value: new THREE.Matrix4() }, nf: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() } };
  private q = new FullScreenQuad(); private copy: THREE.ShaderMaterial; private occ: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial;
  private vp = new THREE.Matrix4();

  constructor(private scene: THREE.Scene, private cam: THREE.PerspectiveCamera) {
    super();
    this.base.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); this.shared.dep.value = this.base.depthTexture;
    const mk = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: { ...this.shared, ...uniforms }, vertexShader: VERT, fragmentShader: DEPTH + fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.copy = mk({ c: { value: this.base.texture } }, `uniform sampler2D c;${CLEAN}void main(){gl_FragColor=vec4(clean(textureLod(c,u,0.).rgb),lin(u));}`);
    this.occ = mk({}, /* glsl */`
      float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      void main(){float z=lin(u);if(z>42.){gl_FragColor=vec4(1.);return;}
        vec3 P=pos(u);vec2 e=1./res;
        // Flächenrichtung aus den näheren Nachbarn, damit Kanten sauber bleiben
        vec3 a=pos(u+vec2(e.x,0.))-P,b=P-pos(u-vec2(e.x,0.)),c=pos(u+vec2(0.,e.y))-P,d=P-pos(u-vec2(0.,e.y));
        vec3 N=normalize(cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(d,d)?c:d));
        float s=0.,r0=h(floor(u*res*.5))*6.283,R=1.15/z*2.;
        for(int i=0;i<14;i++){float k=(float(i)+.5)/14.,an=r0+float(i)*2.4;vec2 o=vec2(cos(an)*res.y/res.x,sin(an))*R*k*k;
          vec3 v=pos(u+o)-P;float l=dot(v,v);s+=max(0.,dot(v,N)-.03-z*.0008)/(l+.06)*smoothstep(1.6,.5,l);}
        gl_FragColor=vec4(vec3(clamp(1.-s/14.*1.3,0.,1.)),1.);}`);
    this.mix = mk({ c: { value: this.base.texture }, o: { value: this.ao.texture } }, /* glsl */`uniform sampler2D c,o;${CLEAN}
      void main(){vec4 t=textureLod(c,u,0.);float z=lin(u),s=0.,w=0.;vec2 e=2./res;
        for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 p=u+(vec2(x,y)+.5)*e;float k=1./(.05+abs(lin(p)-z));s+=textureLod(o,p,0.).r*k;w+=k;}
        // Leuchtendes bleibt hell
        float a=mix(s/w,1.,smoothstep(.5,1.6,max(t.r,max(t.g,t.b))));
        if(!(a>=0.))a=1.;gl_FragColor=vec4(clean(t.rgb)*mix(vec3(.05,.06,.08),vec3(1.),a),1.);}`);
    mirror.hist.value = this.hist.texture;
  }
  override setSize(w: number, h: number) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const a = Math.ceil(w / 2), b = Math.ceil(h / 2);
    this.base.setSize(w, h); this.hist.setSize(a, b); this.ao.setSize(a, b); this.shared.res.value.set(w, h);
  }
  override render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
    const { cam, shared: s } = this, pass = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) => { this.q.material = m; r.setRenderTarget(t); this.q.render(r); };
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); s.inv.value.copy(this.vp).invert(); s.nf.value.set(cam.near, cam.far);
    r.setRenderTarget(this.base); r.clear(); r.render(this.scene, cam);
    pass(this.copy, this.hist); mirror.vp.value.copy(this.vp);
    pass(this.occ, this.ao); pass(this.mix, this.renderToScreen ? null : write);
  }
}

/** Unscharf werden nur ferne Stadt und der dunkle Vordergrund. Die Spielebene bleibt immer scharf. */
export class FocusPass extends Pass {
  private q: FullScreenQuad; private m: THREE.ShaderMaterial;
  /** Kamera frei im Raum: Entfernung, auf die scharf gestellt ist. 0 = Seitenansicht */
  readonly at = { value: 0 };
  constructor(from: ScenePass) {
    super();
    this.m = new THREE.ShaderMaterial({ uniforms: { ...from.shared, c: { value: null }, at: this.at }, vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: DEPTH + /* glsl */`uniform sampler2D c;uniform float at;
      // Größe des Unschärfekreises in Anteilen der Bildhöhe; negativ = Vordergrund
      float coc(vec2 p){if(at>0.){float l=lin(p);return l<at?-.006*smoothstep(.62,.2,l/at):.0042*smoothstep(2.2,6.,l/at);}float z=pos(p).z;return z>3.4?-.0075*smoothstep(3.4,5.2,z):.0052*smoothstep(-9.,-34.,z);}
      float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      void main(){float me=coc(u);vec3 s=textureLod(c,u,0.).rgb;float w=1.,r0=h(u*res/911.)*6.283;vec2 asp=vec2(res.y/res.x,1.);
        for(int i=0;i<28;i++){float k=sqrt((float(i)+.5)/28.)*.0075,a=r0+float(i)*2.39996;vec2 p=u+vec2(cos(a),sin(a))*asp*k;
          float q=coc(p),f=q<0.?smoothstep(0.,.0012,-q-k):smoothstep(0.,.0012,min(q,abs(me))-k);
          if(f>0.){s+=min(textureLod(c,p,0.).rgb,vec3(6.))*f;w+=f;}}
        gl_FragColor=vec4(s/w,1.);}` });
    this.q = new FullScreenQuad(this.m);
  }
  override render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) { this.m.uniforms.c.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}

/** Kleine gemalte Umgebung, damit Metall etwas zu spiegeln hat: Abendglut links, kühler Himmel rechts */
export function makeSurroundings(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene(), g = new THREE.PMREMGenerator(r);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);float h=n.y;vec3 c=mix(vec3(.05,.045,.045),vec3(.1,.16,.2),smoothstep(-.2,.5,h));
      c+=vec3(2.6,1.05,.35)*exp(-pow((h-.06)*6.,2.))*smoothstep(.1,-.9,n.x);c+=vec3(.5,1.1,1.3)*exp(-pow((h-.3)*9.,2.))*smoothstep(.2,.9,n.x);c+=vec3(1.1,1.3,1.4)*smoothstep(.93,.97,n.z*.6+h*.8);gl_FragColor=vec4(c,1.);}` })));
  const t = g.fromScene(s, 0.02).texture; g.dispose(); return t;
}
