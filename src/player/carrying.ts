import * as THREE from 'three';
import { burden } from './burden';
import type { Grip, Grips, Side } from './carol-hands';

/** Where a load across her arms lies, from the middle of her body, and how far apart her hands are under it. */
const LOAD = new THREE.Vector3(0, 0.27, -0.33);
const GRASP = 0.17;
/** Where a hand holds what hangs from it: beside the hip, a little ahead. */
const HANG = new THREE.Vector3(0.29, 0.1, -0.03);
/** What the right hand held rides on top of the load when both arms are full: from the middle of the topmost piece. */
const ON_TOP = new THREE.Vector3(0, 0.092, 0.04);
/** How far to the side and up or down what is in the right hand is pointed. */
const [ASIDE, TILT] = [0.8, 0.6];
/** Metres walked between one swing of what hangs and the next. */
const STRIDE = 1.3;

const goal = new THREE.Vector3();
const createGrip = (): Grip => ({ point: new THREE.Vector3(), inward: new THREE.Vector3(), ahead: new THREE.Vector3(), elbow: new THREE.Vector3() });

/** What Carol has in her arms and hands, and where these must be to hold it. */
export class Carrying {
  private held: typeof burden = { load: null, left: null, right: null };
  private walked = 0;
  private swing = 0;
  private aim = new THREE.Vector2();
  /** Where each hand is, as her body sees it, on its way from one hold to another. */
  private at: Record<Side, THREE.Vector3> = { Left: HANG.clone().setX(-HANG.x), Right: HANG.clone() };
  readonly grips: Grips = { Left: createGrip(), Right: createGrip() };
  /** How far each arm is given to it, from 0 to 1. */
  readonly shares: Record<Side, number> = { Left: 0, Right: 0 };

  constructor(private model: THREE.Object3D) {}

  /** Seated, all of it is put down beside her. */
  set isVisible(isVisible: boolean) {
    for (const thing of [this.held.load, this.held.left, this.held.right]) if (thing) thing.visible = isVisible;
  }

  /** speed: how fast she walks; yaw and pitch: where the player looks. */
  update(dt: number, speed: number, yaw: number, pitch: number) {
    const { model, held, at, shares } = this;
    for (const slot of ['load', 'left', 'right'] as const) {
      const thing = burden[slot];
      if (thing === held[slot]) continue;
      // unless it has already been put somewhere else
      if (held[slot]?.parent === model) held[slot]!.removeFromParent();
      held[slot] = thing;
      if (thing) {
        thing.rotation.set(0, 0, 0);
        model.add(thing);
      }
    }
    this.walked += speed * dt;
    this.swing = THREE.MathUtils.damp(this.swing, Math.min(1, speed / 1.2), 6, dt);
    const swing = Math.sin((this.walked / STRIDE) * Math.PI * 2) * this.swing;

    // what lights her way is pointed where the player looks, as far as the wrist goes
    const turn = Math.atan2(Math.sin(yaw - model.rotation.y), Math.cos(yaw - model.rotation.y));
    // with the camera round in front of her, straight ahead
    const aside = Math.abs(turn) > 2 ? 0 : THREE.MathUtils.clamp(turn, -ASIDE, ASIDE);
    this.aim.x = THREE.MathUtils.damp(this.aim.x, aside, 9, dt);
    this.aim.y = THREE.MathUtils.damp(this.aim.y, THREE.MathUtils.clamp(pitch + 0.2, -TILT, TILT), 9, dt);

    model.updateMatrixWorld();
    for (const [side, slot, sign] of [['Left', 'left', -1], ['Right', 'right', 1]] as const) {
      const { load, [slot]: thing } = held;
      shares[side] = THREE.MathUtils.damp(shares[side], load || thing ? 1 : 0, 9, dt);
      const grip = this.grips[side];
      if (load) {
        // her palms up under it, the fingers forward
        ease(at[side], sign * GRASP, LOAD.y - 0.045, LOAD.z, dt);
        ease(grip.inward, 0, 1, 0, dt);
        ease(grip.ahead, 0, 0, -1, dt);
        ease(grip.elbow!, sign * 0.5, -1, 0, dt);
      } else if (thing) {
        // the arm hanging, the fingers round the handle and the palm to her side
        ease(at[side], sign * HANG.x, HANG.y, HANG.z + swing * sign * 0.035, dt);
        ease(grip.inward, -sign, 0, 0, dt);
        ease(grip.ahead, 0, -1, 0, dt);
        ease(grip.elbow!, sign * 0.35, -0.2, 1, dt);
      }
      if (!thing) continue;
      if (load) {
        const highest = Math.max(...load.children.filter((piece) => piece.visible).map((piece) => piece.position.y));
        thing.position.lerp(goal.addVectors(LOAD, ON_TOP).setY(LOAD.y + highest + ON_TOP.y), 1 - Math.exp(-9 * dt));
      } else thing.position.copy(at[side]);
      if (slot === 'right') thing.rotation.set(this.aim.y, this.aim.x, 0, 'YXZ');
      else thing.rotation.x = swing * 0.05;
    }
    held.load?.position.copy(LOAD);
  }

  /** The grips as the world sees them; null when her arms are free. */
  get worldGrips(): Grips | null {
    if (this.shares.Left < 0.01 && this.shares.Right < 0.01) return null;
    const { quaternion } = this.model;
    const world = createWorldGrips();
    for (const side of ['Left', 'Right'] as const) {
      const [from, to] = [this.grips[side], world[side]];
      this.model.localToWorld(to.point.copy(this.at[side]));
      to.inward.copy(from.inward).normalize().applyQuaternion(quaternion);
      to.ahead.copy(from.ahead).normalize().applyQuaternion(quaternion);
      to.elbow!.copy(from.elbow!).applyQuaternion(quaternion);
    }
    return world;
  }
}

const createWorldGrips = (): Grips => ({ Left: createGrip(), Right: createGrip() });

function ease(value: THREE.Vector3, x: number, y: number, z: number, dt: number) {
  // the first time there is nowhere to come from
  if (value.lengthSq() === 0) value.set(x, y, z);
  value.lerp(goal.set(x, y, z), 1 - Math.exp(-12 * dt));
}
