import * as THREE from 'three';

export interface LampDef { x: number; y: number; z: number; color: number; k: number; dist: number; seed?: number; halo?: THREE.Sprite; spot?: boolean; /** aktuelle Stärke 0..1 */ on?: () => number; at?: (v: THREE.Vector3) => void }

/**
 * Jedes Licht kostet in jedem Pixel Rechenzeit. Deshalb gibt es nur wenige echte Lichter,
 * die immer den Lampen zugeteilt werden, die der Kamera am nächsten sind.
 */
export class LightPool {
  defs: LampDef[] = [];
  private points: THREE.PointLight[] = []; private spots: THREE.SpotLight[] = [];
  /** Lampen, die gerade wirklich leuchten */
  get lit(): (THREE.PointLight | THREE.SpotLight)[] { return [...this.points, ...this.spots].filter(l => l.intensity > 0); }
  private v = new THREE.Vector3();
  constructor(scene: THREE.Scene, points: number, spots: number) {
    for (let i = 0; i < points; i++) { const l = new THREE.PointLight(0xffffff, 0, 8, 1.7); this.points.push(l); scene.add(l); }
    for (let i = 0; i < spots; i++) { const l = new THREE.SpotLight(0xffffff, 0, 13, 1.05, 0.8, 1.6); this.spots.push(l); scene.add(l, l.target); }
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
      const near = this.defs.filter(d => !!d.spot === spot).map(d => ({ d, v: level(d), q: Math.abs(d.x - camX) + Math.max(0, Math.abs(d.y - camY) - 5) })).filter(e => e.v > 0.001).sort((a, b) => a.q - b.q);
      list.forEach((l, i) => {
        const e = near[i];
        if (!e) { l.intensity = 0; return; }
        // am Rand der Auswahl ausblenden, damit beim Wechsel nichts aufblitzt
        const fade = Math.min(1, Math.max(0, (21 - e.q) / 4));
        l.color.setHex(e.d.color); l.intensity = e.d.k * e.v * fade; l.distance = e.d.dist;
        if (l instanceof THREE.SpotLight) { l.position.set(e.d.x, e.d.y, e.d.z + 0.5); l.target.position.set(e.d.x, e.d.y - 4.7, e.d.z + 3.6); } else l.position.set(e.d.x, e.d.y, e.d.z);
      });
    };
    assign(this.points, false); assign(this.spots, true);
  }
}
