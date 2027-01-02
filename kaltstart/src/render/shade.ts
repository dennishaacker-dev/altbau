import * as THREE from 'three';
import { footing } from '../sim/footing';
import type { Solid } from '../sim/level';
import type { Character } from './character';

/**
 * Weicher Schatten unter jeder Figur: ein breiter Hof unter dem Körper und ein dunkler Kern unter jedem Fuß.
 * Er liegt flach auf dem Boden, endet an Kanten und wird in der Luft kleiner und blasser.
 */
export class FootShade {
  private items: { c: Character; m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> }[];
  constructor(scene: THREE.Scene, all: Character[]) {
    const geo = new THREE.PlaneGeometry(4, 1.9).rotateX(-Math.PI / 2);
    this.items = all.map(c => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        uniforms: { body: { value: new THREE.Vector4() }, fl: { value: new THREE.Vector3() }, fr: { value: new THREE.Vector3() }, edge: { value: new THREE.Vector2() }, k: { value: 1 } },
        vertexShader: 'varying vec2 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}',
        // body: Mitte x, Mitte z, halbe Breite, Stärke. Füße: x, z, Stärke
        fragmentShader: /* glsl */`uniform vec4 body;uniform vec3 fl,fr;uniform vec2 edge;uniform float k;varying vec2 w;
          float foot(vec2 p,vec3 f){vec2 d=(p-f.xy)/vec2(.24,.15);return f.z*exp(-dot(d,d)*1.4);}
          void main(){if(w.x<edge.x||w.x>edge.y)discard;
            vec2 p=(floor(w*32.)+.5)/32.,d=(p-body.xy)/vec2(body.z,body.z*.5+.45);
            float a=1.-(1.-body.w*(1.-smoothstep(.1,1.5,length(d))))*(1.-foot(p,fl))*(1.-foot(p,fr));
            gl_FragColor=vec4(.004,.006,.01,a*k);}`,
      }));
      m.frustumCulled = false; m.visible = false; scene.add(m); return { c, m };
    });
  }
  update(solids: Solid[], snowy: (x: number, y: number) => boolean) {
    for (const { c, m } of this.items) {
      const s = c.stance(), f = s && footing(solids, s.x, s.y + 0.3);
      m.visible = !!f; if (!s || !f) continue;
      const u = m.material.uniforms, up = Math.max(0, s.y - f.y), air = Math.exp(-up * 0.45), size = 0.55 + 0.45 * air;
      m.position.set(s.x, f.y + (snowy(s.x, f.y) ? 0.075 : 0.012), s.z);
      u.body.value.set(s.mid, s.z, (s.wide + 0.42) * size, 0.9 * air);
      const core = (foot: THREE.Vector3, v: THREE.Vector3) => v.set(foot.x, foot.z, 0.8 * Math.exp(-Math.max(0, foot.y - f.y - 0.1) * 9));
      core(s.l, u.fl.value); core(s.r, u.fr.value); u.edge.value.set(f.x0, f.x1); u.k.value = 1 - s.cloak * 0.7;
    }
  }
}
