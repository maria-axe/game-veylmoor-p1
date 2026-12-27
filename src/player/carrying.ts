import * as THREE from 'three';
import { burden, type Corded } from './burden';
import type { Grip, Grips, Side } from './carol-hands';
import { Pendulum } from './pendulum';

/** Where a load across her arms lies, from the middle of her body, and how far apart her hands are under it. */
const LOAD = new THREE.Vector3(0, 0.27, -0.33);
const GRASP = 0.17;
/** Where a hand holds what hangs from it: beside the hip, a little ahead. */
const HANG = new THREE.Vector3(0.29, 0.1, -0.03);
/** The handle of a suitcase: its weight draws the arm down. */
const HEAVY = new THREE.Vector3(0.275, 0.055, -0.02);
/** How far under the middle of her wrist the cord leaves it. */
const UNDER = 0.03;
/** Ahead of the middle of her body, clear of her thighs as she walks: what hangs from her wrist stays there. */
const CLEAR = -0.2;
/** With a suitcase in that hand it hangs on the outer side of it. */
const BESIDE = 0.47;
/** How far the wrist is jolted, step by step. */
const JOLT = 0.012;
/** Seconds until her hand is on what she reaches for, until it is closed on it, and until she stands straight with it. */
const [THERE, CLOSED, UP] = [0.8, 1, 1.85];
/** How high her hand passes over the edge before it. */
const OVER = 0.13;
/** Seconds from where a thing was into her hand. */
const TAKING = 0.3;
/** How far to the side and up or down what lights her way is pointed. */
const [ASIDE, TILT] = [0.8, 0.6];
/** Metres walked between one swing of what hangs and the next. */
const STRIDE = 1.3;

const goal = new THREE.Vector3();
const wrist = new THREE.Vector3();
const arm = new THREE.Vector3();
const from = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, -1);
const turn = new THREE.Quaternion();
const EULER = new THREE.Euler();
const createStart = () => ({ position: new THREE.Vector3(), turn: new THREE.Quaternion(), seconds: TAKING });
const createGrip = (): Grip => ({ point: new THREE.Vector3(), inward: new THREE.Vector3(), ahead: new THREE.Vector3(), elbow: new THREE.Vector3() });

/** What Carol has in her arms and hands, and where these must be to hold it. */
export class Carrying {
  private held: typeof burden = { load: null, left: null, right: null, corded: null };
  private walked = 0;
  private swing = 0;
  private aim = new THREE.Vector2();
  /** From 0, in her right hand, to 1, let go of and hanging by its cord. */
  private dropped = 0;
  private pendulum: Pendulum | null = null;
  /** Seconds since she put her right hand out for something, and where that was. */
  private reach: { seconds: number; spot: THREE.Vector3 } | null = null;
  /** Where each thing was, as her body sees it, and how long ago she took it. */
  private taken = { load: createStart(), left: createStart(), right: createStart(), corded: createStart() };
  /** Where each hand is, as her body sees it, on its way from one hold to another. */
  private at: Record<Side, THREE.Vector3> = { Left: HANG.clone().setX(-HANG.x), Right: HANG.clone() };
  readonly grips: Grips = { Left: createGrip(), Right: createGrip() };
  /** How far each arm is given to it, from 0 to 1. */
  readonly shares: Record<Side, number> = { Left: 0, Right: 0 };

  constructor(private model: THREE.Object3D) {}

  /** True while she bends down for something. */
  get isReaching() {
    return this.reach !== null;
  }

  /** How far she is bent down for it, from 0 to 1. */
  get stoop() {
    if (!this.reach) return 0;
    const { seconds } = this.reach;
    return THREE.MathUtils.smootherstep(seconds, 0, THERE) - THREE.MathUtils.smootherstep(seconds, CLOSED, UP);
  }

  /** Seated, all of it is put down beside her. */
  set isVisible(isVisible: boolean) {
    for (const thing of Object.values(this.held)) if (thing) thing.visible = isVisible;
  }

  /** speed: how fast she walks; yaw and pitch: where the player looks. */
  update(dt: number, speed: number, yaw: number, pitch: number) {
    const { model, held, at, shares } = this;
    for (const slot of ['load', 'left', 'right', 'corded'] as const) {
      const thing = burden[slot];
      if (thing === held[slot]) continue;
      // unless it has already been put somewhere else
      if (held[slot]?.parent === model) held[slot]!.removeFromParent();
      (held as Record<string, THREE.Object3D | null>)[slot] = thing;
      if (!thing) continue;
      if (slot === 'corded' && thing.parent) {
        this.reach = { seconds: 0, spot: new THREE.Vector3() };
        continue;
      }
      const start = this.taken[slot];
      // what was nowhere before is simply there
      start.seconds = thing.parent ? 0 : TAKING;
      model.attach(thing);
      start.position.copy(thing.position);
      start.turn.copy(thing.quaternion);
    }
    this.walked += speed * dt;
    this.swing = THREE.MathUtils.damp(this.swing, Math.min(1, speed / 1.2), 6, dt);
    const swing = Math.sin((this.walked / STRIDE) * Math.PI * 2) * this.swing;

    // what lights her way is pointed where the player looks, as far as the wrist goes
    const off = Math.atan2(Math.sin(yaw - model.rotation.y), Math.cos(yaw - model.rotation.y));
    // with the camera round in front of her, straight ahead
    const aside = Math.abs(off) > 2 ? 0 : THREE.MathUtils.clamp(off, -ASIDE, ASIDE);
    this.aim.x = THREE.MathUtils.damp(this.aim.x, aside, 9, dt);
    this.aim.y = THREE.MathUtils.damp(this.aim.y, THREE.MathUtils.clamp(pitch + 0.2, -TILT, TILT), 9, dt);

    model.updateMatrixWorld();
    for (const [side, slot, sign] of [['Left', 'left', -1], ['Right', 'right', 1]] as const) {
      const { load, [slot]: thing } = held;
      const corded = side === 'Right' ? held.corded : null;
      shares[side] = THREE.MathUtils.damp(shares[side], load || thing || corded ? 1 : 0, 9, dt);
      const grip = this.grips[side];
      if (load || thing || corded) grip.fist = THREE.MathUtils.damp(grip.fist ?? 0, thing && !load ? 1 : 0, 12, dt);
      if (corded && this.reach) {
        this.fetch(corded, this.reach, dt);
        continue;
      }
      if (load) {
        // her palms up under it, the fingers forward
        ease(at[side], sign * GRASP, LOAD.y - 0.045, LOAD.z, dt);
        ease(grip.inward, 0, 1, 0, dt);
        ease(grip.ahead, 0, 0, -1, dt);
        ease(grip.elbow!, sign * 0.5, -1, 0, dt);
      } else if (thing || corded) {
        // the arm hanging, the fingers round the handle and the palm to her side
        const { x, y, z } = thing ? HEAVY : HANG;
        ease(at[side], sign * x, y, z + swing * sign * 0.035, dt);
        ease(grip.inward, -sign, 0, 0, dt);
        ease(grip.ahead, 0, -1, 0, dt);
        ease(grip.elbow!, sign * 0.35, -0.2, 1, dt);
      }
      if (thing) {
        thing.position.copy(at[side]);
        thing.rotation.set(swing * 0.05, 0, 0);
        this.bring(thing, slot, dt);
      }
      if (!corded) continue;
      corded.position.copy(at[side]);
      corded.rotation.set(this.aim.y, this.aim.x, 0, 'YXZ');
      this.bring(corded, 'corded', dt);
    }
    if (!held.load) return;
    held.load.position.copy(LOAD);
    held.load.rotation.set(0, 0, 0);
    this.bring(held.load, 'load', dt);
  }

  /** Her right hand goes out for a thing, closes on it and comes back with it. */
  private fetch(thing: Corded, reach: NonNullable<Carrying['reach']>, dt: number) {
    const { model } = this;
    const grip = this.grips.Right;
    reach.seconds += dt;
    const { seconds, spot } = reach;
    const start = this.taken.corded;
    const { smootherstep } = THREE.MathUtils;
    if (thing.parent !== model) {
      model.worldToLocal(thing.getWorldPosition(spot));
      if (seconds >= CLOSED) {
        model.attach(thing);
        start.turn.copy(thing.quaternion);
        start.seconds = TAKING;
      }
    }
    const share = seconds < CLOSED ? smootherstep(seconds, 0, THERE) : 1 - smootherstep(seconds, CLOSED, UP);
    this.at.Right.lerpVectors(HANG, spot, share);
    this.at.Right.y += Math.sin(Math.PI * share) * OVER;
    // the palm to it from the side, the fingers going ahead
    grip.inward.set(-1, 0, 0);
    grip.ahead.set(0, -1, 0).lerp(goal.set(0, -0.35, -1), share).normalize();
    grip.elbow!.set(0.35, -0.2, 1).lerp(goal.set(1, -0.3, 0.3), share);
    if (thing.parent !== model) return;
    thing.position.copy(this.at.Right);
    thing.quaternion.setFromEuler(EULER.set(this.aim.y, this.aim.x, 0, 'YXZ')).slerp(start.turn, smootherstep(share, 0, 1));
    if (seconds >= UP) this.reach = null;
  }

  /** Call when her arms are where they will be drawn: what is on a cord hangs from her wrist when that hand is full. */
  hang(dt: number) {
    const { model } = this;
    const { corded: thing, load, right } = this.held;
    if (!thing || thing.parent !== model) return;
    model.getObjectByName('RightHand')!.getWorldPosition(wrist);
    model.getObjectByName('RightForeArm')!.getWorldPosition(from);
    arm.subVectors(wrist, from).normalize();
    this.dropped = THREE.MathUtils.damp(this.dropped, load || right ? 1 : 0, 9, dt);
    const long = thing.cord + thing.tail;
    this.pendulum ??= new Pendulum(long);
    if (this.dropped < 0.002) this.pendulum.reset();
    else {
      const beat = (this.walked / STRIDE) * Math.PI * 2;
      from.set(Math.sin(beat), 0, Math.sin(beat * 2) * 0.6).multiplyScalar(JOLT * this.swing).applyQuaternion(model.quaternion).add(wrist);
      from.y -= UNDER;
      this.pendulum.swing(dt, from, (weight) => {
        model.worldToLocal(weight);
        if (right) weight.x = Math.max(weight.x, BESIDE);
        else weight.z = Math.min(weight.z, CLEAR);
        model.localToWorld(weight);
      });
      const { along } = this.pendulum;
      model.worldToLocal(goal.copy(wrist).setY(wrist.y - UNDER).addScaledVector(along, long));
      thing.position.lerp(goal, this.dropped);
      turn.setFromUnitVectors(FORWARD, goal.copy(along).applyQuaternion(turn.copy(model.quaternion).invert()));
      thing.quaternion.slerp(turn, this.dropped);
    }
    thing.tie(goal.copy(wrist).addScaledVector(arm, 0.012), arm);
  }

  /** The first moments after she takes it, from where it was. */
  private bring(thing: THREE.Object3D, slot: keyof typeof burden, dt: number) {
    const start = this.taken[slot];
    if (start.seconds >= TAKING) return;
    start.seconds += dt;
    const left = 1 - THREE.MathUtils.smoothstep(start.seconds, 0, TAKING);
    thing.position.lerp(start.position, left);
    thing.quaternion.slerp(start.turn, left);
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
      to.fist = from.fist;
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
