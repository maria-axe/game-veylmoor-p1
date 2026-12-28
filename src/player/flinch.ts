import * as THREE from 'three';
import { tip } from './tip';

/** How far each part of her goes at the height of a start: turns about the way across her, back being less than 0. */
const BACK: [string, number][] = [['Spine01', -0.05], ['Spine', -0.07], ['neck', -0.1], ['Head', 0.13]];
const SHOULDERS = 0.3;
/** Standing, her forearms come up as well. */
const FOREARMS = 0.42;
/** How much of it stays for as long as she is afraid. */
const HELD = 0.3;
/** Seconds until a start is at its height, and how quickly it leaves her. */
const [RISES, FADES] = [0.13, 1.7];

/** What fear does to her body: she starts, the shoulders up and the head drawn back, and then stays tense. */
export class Flinch {
  private fear = 0;
  private held = 0;
  private size = 0;
  private since = Infinity;

  /** isAtOnce: she is so already, and does not start. */
  feel(fear: number, scream: number, isAtOnce: boolean) {
    const more = fear - this.fear + 0.4 * scream;
    this.fear = fear;
    if (isAtOnce) {
      this.held = fear * HELD;
      this.since = Infinity;
    } else if (more > 0.1) {
      this.size = Math.min(1, more * 1.3);
      this.since = 0;
    }
  }

  /** note: told of each bone before it is turned. */
  update(dt: number, model: THREE.Object3D, isStanding: boolean, note: (bone: THREE.Object3D) => void) {
    this.since += dt;
    this.held = THREE.MathUtils.damp(this.held, this.fear * HELD, 2.5, dt);
    const start = this.since < 6 ? this.size * THREE.MathUtils.smoothstep(this.since, 0, RISES) * Math.exp(-Math.max(0, this.since - RISES) * FADES) : 0;
    const share = Math.min(1, this.held + start);
    if (share < 0.004) return;
    const facing = model.getWorldQuaternion(new THREE.Quaternion());
    const across = new THREE.Vector3(1, 0, 0).applyQuaternion(facing);
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(facing);
    const turn = (name: string, way: THREE.Vector3, angle: number) => {
      const bone = model.getObjectByName(name)!;
      note(bone);
      tip(bone, way.x, way.y, way.z, angle * share);
    };
    for (const [name, angle] of BACK) turn(name, across, angle);
    for (const [side, up] of [['Left', SHOULDERS], ['Right', -SHOULDERS * 0.88]] as const) {
      turn(`${side}Shoulder`, ahead, up);
      // the arms hang on from them, and do not spread like wings
      turn(`${side}Arm`, ahead, -up * 0.92);
      if (isStanding) turn(`${side}ForeArm`, across, -FOREARMS * (side === 'Left' ? 1 : 0.8));
    }
  }
}
