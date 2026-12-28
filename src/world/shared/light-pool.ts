import * as THREE from 'three';
import { isTouchDevice } from '../../core/settings';
import { drawInTurn, nextShadowFrame, throwShadows } from './shadows';

export interface LightSource {
  position: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
  isOn: boolean;
  /** Metres over which it comes and goes; long for lamps she drives past. */
  fade: number;
  /** Whether things throw shadows in it, when it is the nearest that does. */
  throwsShadows: boolean;
}

const POOL_SIZE = 5;
/** How much nearer another light must be, in metres, for the shadows to go over to it. */
const CLEARLY = 1;
/** Seconds in which shadows come and go. */
const SHADOW_FADE = 0.45;

/**
 * Every extra light weighs on every pixel. Places only describe their lights, and a fixed
 * number of real ones goes to the closest to Carol (a fixed number, so three.js never has
 * to recompile materials). The first of them throws shadows: they are drawn in all six directions,
 * so only one light at a time can have them.
 */
export class LightPool {
  private sources: LightSource[] = [];
  private lamps: THREE.PointLight[];
  /** Whose shadows are thrown now, and how strongly. */
  private shown: LightSource | null = null;
  private strength = 0;

  constructor(scene: THREE.Scene) {
    this.lamps = Array.from({ length: POOL_SIZE }, () => {
      const lamp = new THREE.PointLight(0xffffff, 0, 5, 1.6);
      scene.add(lamp);
      return lamp;
    });
    // not on phones
    if (!isTouchDevice()) throwShadows(this.lamps[0], 1024, { bias: -0.004, near: 0.42 });
  }

  add(color: number, intensity: number, distance: number, position: [number, number, number]) {
    const source: LightSource = { position: new THREE.Vector3(...position), color, intensity, distance, isOn: true, fade: 1.5, throwsShadows: true };
    this.sources.push(source);
    return source;
  }

  /** Each light fades as it gets close to being left out, so the swap never blinks. */
  update(viewer: THREE.Vector3, dt: number) {
    const near = this.sources
      .filter((source) => source.isOn && source.intensity > 0)
      .map((source) => ({ source, far: source.position.distanceTo(viewer) }))
      .sort((a, b) => a.far - b.far);
    const limit = near[this.lamps.length]?.far ?? Infinity;
    const lit = near.slice(0, this.lamps.length);
    this.chooseShadows(lit, dt);
    const [first, ...others] = this.lamps;
    const rest = lit.filter(({ source }) => source !== this.shown);
    const show = (lamp: THREE.PointLight, entry: (typeof near)[number] | undefined) => {
      if (!entry) return void (lamp.intensity = 0);
      lamp.position.copy(entry.source.position);
      lamp.color.set(entry.source.color);
      lamp.distance = entry.source.distance;
      lamp.intensity = entry.source.intensity * THREE.MathUtils.smoothstep(limit - entry.far, 0, entry.source.fade);
    };
    show(first, lit.find(({ source }) => source === this.shown) ?? (rest.length > others.length ? rest.pop() : undefined));
    others.forEach((lamp, i) => show(lamp, rest[i]));
  }

  /** The nearest light that throws shadows has them. They fade out before they go over to another, so that nothing jumps. */
  private chooseShadows(lit: { source: LightSource; far: number }[], dt: number) {
    const { shadow } = this.lamps[0];
    const wanted = lit.find(({ source }) => source.throwsShadows);
    const held = lit.find(({ source }) => source === this.shown);
    const isStaying = held !== undefined && held.source.throwsShadows && held.far < wanted!.far + CLEARLY;
    this.strength = THREE.MathUtils.clamp(this.strength + (isStaying ? dt : -dt) / SHADOW_FADE, 0, 1);
    if (!held || (!isStaying && this.strength === 0)) {
      this.shown = wanted?.source ?? null;
      this.strength = 0;
    }
    shadow.intensity = this.strength;
    nextShadowFrame();
    if (this.shown && this.strength > 0) drawInTurn(this.lamps[0]);
  }
}
