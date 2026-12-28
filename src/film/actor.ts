import * as THREE from 'three';
import type { Grip } from '../player/carol-hands';
import type { Carol } from '../player/carol';
import type { Mood } from '../player/expressions';
import type { Pose } from '../player/carol-animation';
import { playSound } from '../audio/film-sounds';
import { floorHeight, groundHeight } from '../world/shared/ground';

type Way = [x: number, z: number][];
/** Metres run from one footfall to the next. */
const STRIDE = 1.05;
/** How far out her elbow goes when nothing else is said, against how far down. */
const ASIDE = 0.55;
/** From her shoulder to her wrist, not quite stretched. */
const REACH = 0.48;
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A hand told where to be from the middle of her body: to the right, up and ahead. */
export interface Reach {
  at: [number, number, number];
  /** Which way the fingers point and the palm faces, told the same way. */
  fingers: [number, number, number];
  palm: [number, number, number];
  /** Whether what she holds is as thick as a glass. */
  isCup?: boolean;
}

/** Carol as the film moves her: told where to go once, she goes on by herself while the camera cuts. */
export class Actor {
  readonly position = new THREE.Vector3();
  heading = 0;
  private pose: Pose = 'idle';
  private way: { path: THREE.CatmullRomCurve3; length: number; gone: number; pace: number; pose: Pose; then?: () => void } | null = null;
  private speed = 0;
  private time = 0;
  /** How fast she turns, in radians a second. */
  private spin = 0;
  private tilt = new THREE.Vector2();
  private tilted = 0;
  private goal: number | null = null;
  private seat: THREE.Vector3 | null = null;
  private gaze: THREE.Vector3 | null = null;
  private right: Reach | null = null;
  /** The same, but told in the world: what her hand holds is where it is told to be. */
  private grasped: (Required<Pick<Grip, 'point' | 'inward' | 'ahead' | 'pinch'>> & { closed?: number }) | null = null;
  /** How far out to her side the elbow goes. */
  private aside = ASIDE;
  private share = 0;
  private grip: Grip = { point: new THREE.Vector3(), inward: new THREE.Vector3(1, 0, 0), ahead: new THREE.Vector3(0, 0, -1), elbow: new THREE.Vector3(0, -1, 0) };
  private hand = new THREE.Vector3(0.25, 0.1, 0);
  private held = new THREE.Vector3();
  private stepped = 0;
  private count = 0;
  private foot = 0;
  /** How loud her steps are. */
  tread = 0.5;

  constructor(private carol: Carol) {}

  /** Puts her somewhere at once, for the start of a scene. */
  stand(x: number, z: number, heading: number, pose: Pose = 'idle') {
    this.position.set(x, floorHeight(x, z, groundHeight(x, z)), z);
    this.seat = this.way = this.gaze = this.goal = null;
    this.heading = heading;
    this.speed = this.spin = this.tilted = 0;
    this.tilt.set(0, 0);
    this.pose = pose;
    this.let();
    this.share = 0;
    this.feel(0, 0, true);
    this.express(null);
  }

  /** What she wears from here on. */
  wear(what: 'clothes' | 'pyjamas') {
    this.carol.change(what === 'pyjamas');
  }

  /** On the bed or a chair: the hips on a cushion so high. Moves there if she was already seated. */
  rest(x: number, height: number, z: number, heading: number, pose: Pose, isAtOnce = false) {
    this.way = null;
    this.pose = pose;
    this.goal = heading;
    const seat = new THREE.Vector3(x, height, z);
    if (isAtOnce || !this.seat) {
      this.position.copy(seat);
      this.heading = heading;
      if (isAtOnce) this.gaze = null;
    }
    this.seat = seat;
  }

  /** Walks a rounded way through the spots, starting where she is. */
  walk(way: Way, pace: number, then?: () => void) {
    const y = 0;
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(this.position.x, y, this.position.z), ...way.map(([x, z]) => new THREE.Vector3(x, y, z))], false, 'centripetal');
    this.seat = null;
    this.goal = null;
    this.way = { path, length: path.getLength(), gone: 0, pace, pose: pace > 2 ? 'run' : 'walk', then };
  }

  /** Turns on the spot to face somewhere. */
  face(x: number, z: number) {
    this.goal = Math.atan2(this.position.x - x, this.position.z - z);
  }

  act(pose: Pose) {
    this.pose = pose;
  }

  /** Turns her head to something; null looks ahead again. */
  look(at: THREE.Vector3 | null) {
    this.gaze = at;
  }

  /** Shows on her face how frightened she is, and how far she screams, from 0 to 1. */
  feel(fear: number, scream = 0, isAtOnce = false) {
    this.carol.showFear(fear, scream, isAtOnce);
  }

  /** What else shows on her face, until told otherwise. */
  express(mood: Mood | null, share = 0.8) {
    this.carol.express(mood && { mood, share });
  }

  /** Her right hand goes to a place and closes on what is there. */
  reach(reach: Reach) {
    this.grasped = null;
    this.aside = ASIDE;
    this.right = reach;
  }

  /**
   * Her right hand goes to a spot of the world and, once there, stays on it exactly. pinch: how far she holds
   * something flat; closed: how far she closes instead round something as thick as a glass; aside: how far out her
   * elbow goes. Call every frame.
   */
  grasp(point: THREE.Vector3, ahead: THREE.Vector3, inward: THREE.Vector3, pinch: number, closed?: number, aside = ASIDE) {
    this.grasped = { point, ahead, inward, pinch, closed };
    this.aside = aside;
  }

  let() {
    this.right = this.grasped = null;
  }

  /** Brings a place for her right wrist within reach of her arm; returns how far it was moved. */
  within(wrist: THREE.Vector3) {
    const shoulder = this.carol.rightShoulder(new THREE.Vector3());
    const line = wrist.clone().sub(shoulder);
    return line.clone().setLength(Math.min(REACH, line.length())).sub(line);
  }

  /** The middle of what the right hand holds, and how far it has got hold of it. */
  get holding() {
    return { point: this.held, share: this.share };
  }

  /** Where she sees from. */
  eyes(into: THREE.Vector3) {
    return this.carol.eyes(this.heading, into);
  }

  /** From right, up and ahead of her feet to the world. */
  toWorld(spot: THREE.Vector3) {
    const { x, y, z } = spot;
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    return spot.set(this.position.x + x * cos - z * sin, this.position.y + y, this.position.z - x * sin - z * cos);
  }

  update(dt: number) {
    const { way, position } = this;
    let pose = this.pose;
    let turning = 5;
    if (way) {
      const left = way.length - way.gone;
      // sets off and stops gently
      this.time += dt;
      // nobody keeps quite the same pace
      const uneven = 1 + 0.06 * Math.sin(this.time * 1.1) + 0.04 * Math.sin(this.time * 2.7 + 1);
      this.speed = THREE.MathUtils.damp(this.speed, Math.min(way.pace * uneven, 0.12 + left * 1.5), 3.2, dt);
      way.gone = Math.min(way.length, way.gone + this.speed * dt);
      const share = way.gone / way.length;
      const spot = way.path.getPointAt(share);
      const ahead = way.path.getTangentAt(share);
      // up onto a floor in one easy step
      position.set(spot.x, THREE.MathUtils.damp(position.y, floorHeight(spot.x, spot.z, position.y), 14, dt), spot.z);
      this.goal = Math.atan2(-ahead.x, -ahead.z);
      turning = 7;
      pose = way.pose;
      this.sound(way.pose === 'run', dt);
      if (left < 0.02) {
        this.way = null;
        this.speed = 0;
        this.pose = pose = 'idle';
        way.then?.();
      }
    } else if (this.seat) position.lerp(this.seat, 1 - Math.exp(-4 * dt));
    const [heading, speed] = [this.heading, this.tilted];
    if (this.goal !== null) {
      // the turn gathers and dies away, as a body does
      const wanted = THREE.MathUtils.clamp(turnTo(this.heading, this.goal) * turning * 0.62, -3.4, 3.4);
      this.spin = THREE.MathUtils.damp(this.spin, wanted, 9, dt);
      this.heading += this.spin * dt;
    } else this.spin = 0;
    this.tilted = way ? this.speed : 0;
    // into the bend, forward as she sets off and back as she stops
    if (dt > 0) {
      const lean = THREE.MathUtils.clamp(((this.tilted - speed) / dt) * 0.03, -0.035, 0.045);
      const aside = THREE.MathUtils.clamp((turnTo(heading, this.heading) / dt) * this.tilted * 0.045, -0.05, 0.05);
      this.tilt.x = THREE.MathUtils.damp(this.tilt.x, -lean, 4, dt);
      this.tilt.y = THREE.MathUtils.damp(this.tilt.y, aside, 4, dt);
    }

    const { model } = this.carol;
    this.share = THREE.MathUtils.damp(this.share, this.right || this.grasped ? 1 : 0, 6, dt);
    // down at the floor her elbow is behind her hand, or the wrist would have to bend like nobody's
    const low = THREE.MathUtils.smoothstep(-this.hand.y, 0, 0.45);
    this.grip.elbow!.set(this.aside, -1 + 1.2 * low, 0.1 + low).applyQuaternion(model.quaternion);
    if (this.grasped) {
      const { ahead, inward, pinch, closed } = this.grasped;
      this.grip.ahead.copy(ahead);
      this.grip.inward.copy(inward);
      this.grip.closed = closed ?? 0;
      this.grip.pinch = pinch;
      this.grip.isCup = closed !== undefined;
    }
    if (this.right) {
      this.grip.closed = 1;
      const { at, fingers, palm, isCup = false } = this.right;
      this.grip.pinch = 0;
      this.grip.isCup = isCup;
      this.hand.lerp(new THREE.Vector3(at[0], at[1], -at[2]), 1 - Math.exp(-5 * dt));
      this.grip.ahead.lerp(new THREE.Vector3(fingers[0], fingers[1], -fingers[2]).normalize().applyQuaternion(model.quaternion), 1 - Math.exp(-6 * dt)).normalize();
      this.grip.inward.lerp(new THREE.Vector3(palm[0], palm[1], -palm[2]).normalize().applyQuaternion(model.quaternion), 1 - Math.exp(-6 * dt)).normalize();
    }
    // where the body will be once she is posed
    if (this.grasped) model.worldToLocal(this.hand.copy(this.grip.point.copy(this.grasped.point)));
    else model.localToWorld(this.grip.point.copy(this.hand));
    this.carol.perform(dt, {
      position,
      heading: this.heading,
      tilt: this.tilt,
      pose,
      isSeated: this.seat !== null,
      speed: this.speed,
      gaze: this.gaze,
      hand: this.share > 0.01 ? this.grip : null,
      share: this.share,
    });
    this.carol.rightPalm(this.held, this.grip);
  }

  private sound(isRunning: boolean, dt: number) {
    if (isRunning) {
      this.stepped += this.speed * dt;
      if (this.stepped < STRIDE) return;
      this.stepped -= STRIDE;
    } else {
      // heard when the foot is seen to come down
      const { foot } = this.carol;
      if (foot === this.foot) return;
      this.foot = foot;
      if (this.speed < 0.12) return;
    }
    playSound(`step-${this.count++ % 4}`, { volume: this.tread * (0.85 + Math.random() * 0.3), pace: 0.94 + Math.random() * 0.12 });
  }
}
