import * as THREE from 'three';

export interface LampDef { x: number; y: number; z: number; color: number; k: number; dist: number; seed?: number; /** gehört zur Fahrt zwischen den Räumen */ ride?: boolean; halo?: THREE.Sprite; spot?: boolean; /** aktuelle Stärke 0..1 */ on?: () => number; at?: (v: THREE.Vector3) => void }

/**
 * Dunkler, nasser Boden zeigt Schatten kaum. Deshalb dunkelt der Schatten der nächsten Lampe hier das fertige Bild
 * mit ab, samt Spiegelung und übrigem Licht. Nah an der Lampe stark, zum Rand des Lichtkegels auslaufend.
 */
export const LAMP_SHADE = /* glsl */`
  #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  { vec3 lv=spotLights[0].position+vViewPosition;float ld=length(lv),
      lw=smoothstep(8.5,3.,ld)*smoothstep(.5,.68,dot(lv/ld,spotLights[0].direction))*min(1.,max(spotLights[0].color.r,max(spotLights[0].color.g,spotLights[0].color.b))*.08);
    if(lw>.01)outgoingLight*=1.-.72*lw*(1.-getShadow(spotShadowMap[0],spotLightShadows[0].shadowMapSize,spotLightShadows[0].shadowIntensity,spotLightShadows[0].shadowBias,spotLightShadows[0].shadowRadius,vSpotLightCoord[0])); }
  #endif
`;

/**
 * Jedes Licht kostet in jedem Pixel Rechenzeit. Deshalb gibt es nur wenige echte Lichter,
 * die immer den Lampen zugeteilt werden, die der Kamera am nächsten sind.
 */
export class LightPool {
  defs: LampDef[] = [];
  private points: THREE.PointLight[] = []; private spots: THREE.SpotLight[] = [];
  /** Lampen, die gerade wirklich leuchten */
  get lit(): (THREE.PointLight | THREE.SpotLight)[] { return [...this.points, ...this.spots].filter((l, i) => l.intensity > 0 && !(this.flash && i === this.points.length)); }
  /** Mündungsfeuer: übernimmt für einen Augenblick die Schattenlampe und wirft die Figuren groß an die Wand */
  flash: { x: number; y: number; c: THREE.Color; /** 1 → 0 */ k: number } | null = null;
  private v = new THREE.Vector3();
  /** Nur bei schöner Grafik: die Lampe, die der Kamera am nächsten ist, wirft Schatten */
  set shadows(on: boolean) { this.spots[0].castShadow = on; }
  /** Nur die Lampen der Fahrt, wenn sonst nichts zu sehen ist */
  only = false;
  private power = 0;
  /** Das Mündungsfeuer steht dicht vor dem Schützen: Figuren bekommen nur einen Bruchteil ab, sonst überstrahlen sie */
  set forFigures(on: boolean) { if (this.flash && this.shadows) this.spots[0].intensity = this.power * (on ? 0.1 : 1); }
  get shadows() { return this.spots[0].castShadow; }
  constructor(scene: THREE.Scene, points: number, spots: number) {
    for (let i = 0; i < points; i++) { const l = new THREE.PointLight(0xffffff, 0, 8, 1.7); this.points.push(l); scene.add(l); }
    for (let i = 0; i < spots; i++) { const l = new THREE.SpotLight(0xffffff, 0, 13, 1.05, 0.8, 1.6); this.spots.push(l); scene.add(l, l.target); }
    const s = this.spots[0].shadow; s.mapSize.set(1024, 1024); s.camera.near = 0.35; s.bias = -0.0015; s.normalBias = 0.03; s.radius = 3;
  }
  update(camX: number, camY: number, t: number) {
    for (const d of this.defs) if (d.at) { d.at(this.v); d.x = this.v.x; d.y = this.v.y; d.z = this.v.z; }
    const level = (d: LampDef) => {
      let v = d.on ? d.on() : 1;
      if (d.seed) { const n = Math.sin(t * 13 + d.seed) * Math.sin(t * 31.7 + d.seed * 3) * Math.sin(t * 2.3 + d.seed); if (n > 0.45) v *= 0.25; }
      if (d.halo) d.halo.material.opacity = v;
      return v;
    };
    const assign = (list: THREE.PointLight[] | THREE.SpotLight[], spot: boolean) => {
      const near = this.defs.filter(d => !!d.spot === spot && (!this.only || d.ride)).map(d => ({ d, v: level(d), q: Math.abs(d.x - camX) + Math.max(0, Math.abs(d.y - camY) - 5) })).filter(e => e.v > 0.001).sort((a, b) => a.q - b.q);
      // Wechselt die nächste Lampe, blendet der Schatten vorher aus und danach wieder ein
      if (spot) { const gap = near[1] ? near[1].q - near[0].q : 9; list[0].shadow!.intensity = Math.min(1, gap / 1.6); }
      const f = spot && this.shadows ? this.flash : null;
      if (f) {
        const l = list[0] as THREE.SpotLight; l.color.copy(f.c); l.intensity = this.power = 175 * f.k; l.distance = 14; l.angle = 1.2; l.shadow.intensity = 1;
        l.position.set(f.x, f.y + 0.1, 1.35); l.target.position.set(f.x, f.y + 0.1, -3);
      }
      list.forEach((l, i) => {
        if (f) { if (!i) return; i--; }
        const e = near[i];
        if (!e) { l.intensity = 0; return; }
        // am Rand der Auswahl ausblenden, damit beim Wechsel nichts aufblitzt
        const fade = Math.min(1, Math.max(0, (21 - e.q) / 4));
        l.color.setHex(e.d.color); l.intensity = e.d.k * e.v * fade; l.distance = e.d.dist;
        if (l instanceof THREE.SpotLight) { l.angle = 1.05; l.position.set(e.d.x, e.d.y, e.d.z + 0.5); l.target.position.set(e.d.x, e.d.y - 4.7, e.d.z + 3.6); } else l.position.set(e.d.x, e.d.y, e.d.z);
      });
    };
    assign(this.points, false); assign(this.spots, true);
  }
}
