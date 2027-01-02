import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FogPass, type FogField } from './fog';
import { FocusPass, ScenePass, makeSurroundings, mirror } from './depth';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export function makePost(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, field: FogField) {
  const c = new EffectComposer(r, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
  // Zwei Wege: einfach, oder mit Tiefe für Verdeckung, Spiegelung und Schärfe
  const plain = new RenderPass(scene, cam), deep = new ScenePass(scene, cam), fog = new FogPass(deep, field, cam), focus = new FocusPass(deep);
  for (const p of [plain, deep, fog, focus]) c.addPass(p);
  scene.environment = makeSurroundings(r); scene.environmentIntensity = 0;
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.75, 0.85); c.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, t: { value: 0 }, fade: { value: 0 }, hit: { value: 0 }, bars: { value: 0 }, rush: { value: 0 }, hub: { value: new THREE.Vector2(0.5, 0.5) }, res: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: /* glsl */`uniform sampler2D tDiffuse;uniform float t,fade,hit,bars,rush;uniform vec2 res,hub;varying vec2 u;
      float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 d=u-.5;float r2=dot(d,d);vec2 o=d*r2*(.006+hit*.03);
        vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);
        // Geschwindigkeit: zum Rand hin vom Fluchtpunkt weg verwischt, der Gleiter in der Mitte bleibt scharf
        if(rush>.01){vec2 a=u-hub;float q=rush*smoothstep(.16,.62,length(d*vec2(1.,.8)));if(q>.01){float w=1.,j=h(u*res/700.+t);for(int i=0;i<8;i++){c+=texture2D(tDiffuse,u-a*q*.11*(float(i)+j)/8.).rgb;w++;}c/=w;}}
        c*=1.-r2*1.15;c=aces(c*.82);
        float l=dot(c,vec3(.3,.59,.11));
        c=mix(c,c*vec3(.84,1.04,1.1),(1.-smoothstep(0.,.45,l))*.75);c=mix(c,c*vec3(1.05,1.,.93),smoothstep(.35,1.,l));
        c=pow(c,vec3(1./2.2));
        vec2 g=floor(u*res/1.5);float n=h(g/900.+fract(t*7.13))-.5;c+=n*.075*(1.-l*.55);
        // Kinobalken
        float b=min(.115,.5)*bars;c*=step(b,u.y)*step(b,1.-u.y);
        gl_FragColor=vec4(c*(1.-fade),1.);}`,
  });
  c.addPass(grade);
  /** `rich`: schöne Grafik, `env`: wie viel Himmel sich in Metall spiegelt */
  const draw = (dt: number, rich: boolean, env = 0.55, foggy = false) => {
    plain.enabled = !rich; fog.enabled = rich && foggy; deep.enabled = focus.enabled = rich; mirror.wet.value = rich ? 1 : 0;
    // Der Nebel leuchtet schon selbst um die Lampen, deshalb weniger Überstrahlen
    bloom.strength = rich ? 0.38 : 0.5; bloom.threshold = rich ? 1 : 0.85; bloom.radius = rich ? 0.68 : 0.75;
    // Nur für die Umgebung, nicht für die Figuren: die werden vorher einzeln gezeichnet
    scene.environmentIntensity = rich ? env : 0; c.render(dt); scene.environmentIntensity = 0;
  };
  return { composer: c, u: grade.uniforms, draw, focus: focus.at };
}
