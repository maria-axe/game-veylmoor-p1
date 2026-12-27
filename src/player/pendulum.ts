import * as THREE from 'three';

const GRAVITY = 9.81;
/** How quickly it comes to rest: more, and it only follows her. */
const DRAG = 2.2;

/** A weight on a cord: it hangs from a point that moves, falls behind it and swings. */
export class Pendulum {
  private weight = new THREE.Vector3();
  private speed = new THREE.Vector3();
  private before = new THREE.Vector3();
  private isHanging = false;
  /** From the point down to the weight. */
  readonly along = new THREE.Vector3(0, -1, 0);

  constructor(private length: number) {}

  /** Straight down and still the next time it swings. */
  reset() {
    this.isHanging = false;
  }

  /** keepOff: moves the weight out of whatever it must not go into. */
  swing(dt: number, from: THREE.Vector3, keepOff: (weight: THREE.Vector3) => void) {
    const { weight, speed, before, along, length } = this;
    if (!this.isHanging || weight.distanceTo(from) > length * 4) {
      weight.copy(from).setY(from.y - length);
      speed.set(0, 0, 0);
      this.isHanging = true;
    }
    const steps = Math.max(1, Math.ceil(dt * 120));
    const step = dt / steps;
    for (let i = 0; i < steps && step > 0; i++) {
      before.copy(weight);
      speed.y -= GRAVITY * step;
      weight.addScaledVector(speed.multiplyScalar(Math.exp(-DRAG * step)), step);
      keepOff(weight);
      weight.sub(from).setLength(length).add(from);
      speed.subVectors(weight, before).divideScalar(step);
    }
    along.subVectors(weight, from).normalize();
  }
}
