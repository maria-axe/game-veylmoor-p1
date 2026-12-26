import * as THREE from 'three';
import { createEye, sway, type Shot } from './camera';

/**
 * A stretch of the film in one place. What happens in it goes on by itself; the shots only
 * choose where it is seen from, so that she never stops for a cut.
 */
export interface Scene {
  name: string;
  seconds: number;
  /** How much light the film takes in; the game has 1.3. */
  exposure?: number;
  /** Sets the place, unseen. */
  start(): void;
  /** What happens, and when. */
  cues: [at: number, happen: () => void][];
  /** Which camera sees it from each moment on. */
  shots: [at: number, shot: Shot][];
  /** What goes on all the while. */
  update?(t: number, dt: number): void;
  /** The same, once she and the world have moved: for what she holds in her hand. */
  settle?(t: number, dt: number): void;
  end?(): void;
}

/** How long the picture may be behind before it catches up: the sound does not wait for it. */
const LONGEST = 0.1;

/** Runs the scenes one after another. */
export class Film {
  private index = -1;
  private time = 0;
  private clock = 0;
  private eye = createEye();
  private cue = 0;

  constructor(private scenes: Scene[], private camera: THREE.PerspectiveCamera, private step: (dt: number) => void, private hideHead: (isHidden: boolean) => void, private onEnd: () => void) {}

  get isPlaying() {
    return this.index >= 0;
  }

  /** How far away the camera is looking. */
  get focus() {
    return this.eye.at.distanceTo(this.eye.to);
  }

  get exposure() {
    return this.scenes[this.index]?.exposure;
  }

  /** From the beginning, or, while developing, from some seconds into a scene. */
  play(name?: string, at = 0) {
    this.enter(Math.max(0, this.scenes.findIndex((scene) => scene.name === name)));
    for (let t = 0; t < at; t += 1 / 30) this.update(1 / 30);
  }

  private enter(index: number) {
    this.index = index;
    this.time = 0;
    this.cue = 0;
    this.scenes[index].start();
  }

  update(passed: number) {
    const dt = Math.min(passed, LONGEST);
    const scene = this.scenes[this.index];
    this.time += dt;
    this.clock += dt;
    for (; this.cue < scene.cues.length && scene.cues[this.cue][0] <= this.time; this.cue++) scene.cues[this.cue][1]();
    scene.update?.(this.time, dt);
    this.step(dt);
    scene.settle?.(this.time, dt);
    const now = scene.shots.filter(([at]) => at <= this.time).length - 1;
    const [from, shot] = scene.shots[now];
    const until = scene.shots[now + 1]?.[0] ?? scene.seconds;
    this.eye.isHers = false;
    shot(this.time - from, Math.min(1, (this.time - from) / (until - from)), this.eye);
    this.hideHead(this.eye.isHers);
    sway(this.eye, this.clock, this.camera);
    if (this.time < scene.seconds) return;
    scene.end?.();
    if (this.index + 1 < this.scenes.length) return this.enter(this.index + 1);
    this.index = -1;
    this.onEnd();
  }
}
