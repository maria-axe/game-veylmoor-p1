import * as THREE from 'three';

export interface LightSource {
  position: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
  isOn: boolean;
  /** Metres over which it comes and goes; long for lamps she drives past. */
  fade: number;
}

const POOL_SIZE = 5;

/**
 * Every extra light weighs on every pixel. Places only describe their lights, and a fixed
 * number of real ones goes to the closest to Carol (a fixed number, so three.js never has
 * to recompile materials).
 */
export class LightPool {
  private sources: LightSource[] = [];
  private lamps: THREE.PointLight[];

  constructor(scene: THREE.Scene) {
    this.lamps = Array.from({ length: POOL_SIZE }, () => {
      const lamp = new THREE.PointLight(0xffffff, 0, 5, 1.6);
      scene.add(lamp);
      return lamp;
    });
  }

  add(color: number, intensity: number, distance: number, position: [number, number, number]) {
    const source: LightSource = { position: new THREE.Vector3(...position), color, intensity, distance, isOn: true, fade: 1.5 };
    this.sources.push(source);
    return source;
  }

  /** Each light fades as it gets close to being left out, so the swap never blinks. */
  update(viewer: THREE.Vector3) {
    const near = this.sources
      .filter((source) => source.isOn && source.intensity > 0)
      .map((source) => ({ source, far: source.position.distanceTo(viewer) }))
      .sort((a, b) => a.far - b.far);
    const limit = near[this.lamps.length]?.far ?? Infinity;
    this.lamps.forEach((lamp, i) => {
      const entry = near[i];
      if (!entry) return void (lamp.intensity = 0);
      lamp.position.copy(entry.source.position);
      lamp.color.set(entry.source.color);
      lamp.distance = entry.source.distance;
      lamp.intensity = entry.source.intensity * THREE.MathUtils.smoothstep(limit - entry.far, 0, entry.source.fade);
    });
  }
}
