import * as THREE from 'three';
import { type Palm, readPalm, turnPalm } from './palm';

/** Her hands: where they go to hold something, and how their fingers close on it. */

export type Side = 'Left' | 'Right';
const SIDES: readonly Side[] = ['Left', 'Right'];
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'] as const;

/** Where a hand holds a wheel: the middle of the rim there, towards the hub, and away from her. */
export interface Grip {
  point: THREE.Vector3;
  inward: THREE.Vector3;
  ahead: THREE.Vector3;
  /** Which way the elbow goes; down and out when not said. */
  elbow?: THREE.Vector3;
  /** How far the fingers close on it, 1 when not said: round a wheel. */
  closed?: number;
  /** Instead of closing round it, how far she holds it flat between the thumb and the fingers. */
  pinch?: number;
  /** Instead of round a wheel, how far they close into a fist round something thin, the thumb over them. */
  fist?: number;
  /** Instead of round a wheel, whether they close round something as thick as a glass: its middle is the point. */
  isCup?: boolean;
}
export type Grips = Record<Side, Grip>;

/** From the wrist along the hand to the middle of a rim she holds, and from the bones of the fingers to it. */
export const KNUCKLES = 0.066;
export const ROUND = 0.0245;
/** The same for a thin handle, as of a suitcase, and for a glass. */
const THIN = { ahead: 0.071, middle: 0.0175 };
export const AROUND = { ahead: 0.066, middle: 0.0425 };
/** Something flat in her right hand: from the wrist to its edge, and from the bone to its middle, on the side of the palm. */
export const PINCH = { edge: 0.056, middle: 0.027 };

/** Which way each of the three parts of a thumb points: out of the palm, along the fingers and across the hand to its own side. */
type Way = [palm: number, along: number, across: number];
type Thumb = [Way, Way, Way];
/** What a hand does: how far each finger bends at each joint, in radians, and where its thumb goes. */
interface Hold {
  fingers: number[][];
  thumb: Thumb;
  /** How far each finger leans to the side of the thumb, in radians. */
  spread?: number[];
}
type HoldName = 'wheel' | 'fist' | 'flat' | 'cup' | 'lap';

/** Hanging by her side the fingers are never straight, the last ones least of all. */
const LOOSE: Hold = { fingers: [[0.16, 0.3, 0.16], [0.24, 0.36, 0.2], [0.3, 0.4, 0.22], [0.34, 0.42, 0.24]], thumb: [[0.22, 0.8, 0.55], [0.25, 0.92, 0.3], [0.35, 0.92, 0.15]] };
const FLAT: Hold = { fingers: [[-0.05, 0.03, 0.03], [-0.05, 0.03, 0.03], [-0.04, 0.04, 0.03], [-0.04, 0.05, 0.04]], thumb: [[0.78, 0.6, 0.15], [0.35, 0.93, 0], [-0.03, 1, 0]] };
/** Lying at ease on her thighs: curved over them, the last fingers more, and a little apart. */
const LAP: Hold = {
  fingers: [[0.09, 0.22, 0.12], [0.13, 0.27, 0.15], [0.18, 0.31, 0.17], [0.23, 0.34, 0.19]],
  thumb: [[0.3, 0.75, 0.55], [0.3, 0.92, 0.22], [0.38, 0.92, 0.08]],
  spread: [0.07, 0.015, -0.05, -0.13],
};
const THUMBS: Record<'wheel' | 'fist' | 'cup', Thumb> = {
  wheel: [[0.45, 0.51, 0.73], [0.72, 0.62, -0.3], [-0.13, 0.84, -0.4]],
  fist: [[0.55, 0.55, 0.6], [0.75, 0.5, -0.4], [0.15, 0.5, -0.85]],
  cup: [[0.95, 0.12, 0.28], [0.84, 0.54, 0], [0.46, 0.88, 0]],
};

/** The same, worked out for one hand: how each part of the thumb is turned. */
interface Bent {
  fingers: number[][];
  spread?: number[];
  thumb: THREE.Quaternion[];
}

interface Hand {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  own: Palm;
  /** What the fingers bend about. */
  bend: THREE.Vector3;
  /** What they lean to the side of the thumb about. */
  lean: THREE.Vector3;
  joints: THREE.Object3D[][];
  thumbs: THREE.Object3D[];
  /** Half way down the forearm, which turns with the wrist. */
  twist: THREE.Object3D;
  forearm: THREE.Vector3;
  holds: Record<HoldName, Bent>;
  loose: Bent;
}

/** How far the joints of a finger bend to lie round something: it touches the middle of each part of it. */
function wrap(long: [number, number], round: number): number[] {
  const first = 2 * Math.atan(long[0] / 2 / round);
  const last = 2 * Math.atan(Math.max(0, long[1] / round - Math.tan(first / 2)));
  return [first, first, last];
}

const turn = new THREE.Quaternion();
const mixed = new THREE.Quaternion();

export class CarolHands {
  private hands = {} as Record<Side, Hand>;
  private isHolding = false;
  /** How far the fingers of each hand are closed, from 0 to 1. */
  private closed: Record<Side, number> = { Left: 0, Right: 0 };
  private fist: Record<Side, number> = { Left: 0, Right: 0 };
  private flat = 0;
  private isCup = false;
  /** How far the hands lie on her thighs, from 0 to 1. */
  private lap = 0;
  /** The arms as the clips left them, before they were lifted to carry something. */
  private lifted: [THREE.Object3D, THREE.Quaternion][] = [];

  /** Call with the model still in its bind pose. */
  constructor(private model: THREE.Object3D) {
    model.updateMatrixWorld(true);
    for (const side of SIDES) this.hands[side] = this.readHand(side);
    for (const side of SIDES) this.shape(side);
  }

  private readHand(side: Side): Hand {
    const bone = (name: string) => this.model.getObjectByName(side + name)!;
    const hand = bone('Hand');
    const at = (name: string) => hand.worldToLocal(bone(name).getWorldPosition(new THREE.Vector3()));
    const joints = FINGERS.map((name) => [1, 2, 3].map((k) => bone(`Hand${name}${k}`)));
    const own = readPalm(this.model, side);
    const { fingers, palm, across: over } = own;
    const thumbs = [1, 2, 3].map((k) => bone(`HandThumb${k}`));
    const [root, knuckle, last] = [1, 2, 3].map((k) => at(`HandThumb${k}`));
    // the last part has no bone at its end, and goes on as the one before
    const parts = [knuckle.clone().sub(root), last.clone().sub(knuckle), last.clone().sub(knuckle)].map((part) => part.normalize());
    const isBent = ({ fingers: bends, thumb, spread }: Hold): Bent => {
      const whole = new THREE.Quaternion();
      return {
        fingers: bends,
        spread,
        thumb: thumb.map(([out, along, across], k) => {
          const wanted = new THREE.Vector3().addScaledVector(palm, out).addScaledVector(fingers, along).addScaledVector(over, across).normalize();
          const own = new THREE.Quaternion().setFromUnitVectors(parts[k], wanted.applyQuaternion(whole.clone().invert()));
          whole.multiply(own);
          return own;
        }),
      };
    };
    const long = (name: string): [number, number] => [at(`${name}1`).distanceTo(at(`${name}2`)), at(`${name}2`).distanceTo(at(`${name}3`))];
    const round = (thick: number) => FINGERS.map((name) => wrap(long(`Hand${name}`), thick));
    return {
      bone: hand,
      rest: hand.quaternion.clone(),
      own,
      bend: new THREE.Vector3().crossVectors(fingers, palm).normalize(),
      lean: new THREE.Vector3().crossVectors(fingers, over).normalize(),
      joints,
      thumbs,
      twist: bone('ForeArmTwist'),
      forearm: hand.position.clone().normalize(),
      holds: {
        wheel: isBent({ fingers: round(ROUND), thumb: THUMBS.wheel }),
        fist: isBent({ fingers: round(THIN.middle), thumb: THUMBS.fist }),
        cup: isBent({ fingers: round(AROUND.middle), thumb: THUMBS.cup }),
        flat: isBent(FLAT),
        lap: isBent(LAP),
      },
      loose: isBent(LOOSE),

    };
  }

  /** Bends the fingers of a hand as far as it is closed. */
  private shape(side: Side) {
    const hand = this.hands[side];
    const isRight = side === 'Right';
    const [closed, fist, flat] = [this.closed[side], this.fist[side], isRight ? this.flat : 0];
    const isCup = isRight && this.isCup;
    const shares: [Bent, number][] = [
      [hand.holds.cup, isCup ? closed : 0],
      [hand.holds.wheel, isCup ? 0 : closed * (1 - fist)],
      [hand.holds.fist, isCup ? 0 : closed * fist],
      [hand.holds.flat, flat],
    ];
    const used = shares.reduce((sum, [, share]) => sum + share, 0);
    const free = Math.max(0, 1 - used);
    const still = free * (1 - this.lap);
    shares.push([hand.holds.lap, free * this.lap]);
    hand.joints.forEach((finger, i) => finger.forEach((joint, k) => {
      const angle = shares.reduce((all, [hold, share]) => all + hold.fingers[i][k] * share, hand.loose.fingers[i][k] * still);
      joint.quaternion.setFromAxisAngle(hand.bend, angle);
      if (k > 0) return;
      const aside = shares.reduce((all, [hold, share]) => all + (hold.spread?.[i] ?? 0) * share, 0);
      if (aside) joint.quaternion.premultiply(turn.setFromAxisAngle(hand.lean, aside));
    }));
    hand.thumbs.forEach((joint, k) => {
      joint.quaternion.copy(hand.loose.thumb[k]);
      let all = still;
      for (const [hold, share] of shares) if (share > 0) joint.quaternion.slerp(hold.thumb[k], share / (all += share));
    });
  }

  /** Bends each arm, elbow down and out, and puts the hand on its grip. Share: how much of the way this frame. */
  hold(grips: Grips, share: number) {
    this.isHolding = true;
    this.isCup = false;
    for (const side of SIDES) {
      this.close(side, this.closed[side] + (1 - this.closed[side]) * share);
      this.reach(side, grips[side], share, this.closed[side]);
    }
  }

  /** fist: how much of it is a fist, and not round a wheel. */
  private close(side: Side, share: number, fist = 0) {
    this.closed[side] = share;
    this.fist[side] = fist;
    this.shape(side);
  }

  /** Lays the fingers on her thighs, or takes them off. Call before the rest. */
  settle(dt: number, isOnLap: boolean) {
    const before = this.lap;
    this.lap = THREE.MathUtils.damp(before, isOnLap ? 1 : 0, 8, dt);
    if (Math.abs(this.lap - before) > 1e-4) for (const side of SIDES) this.shape(side);
  }

  /** Holds what she carries over whatever her arms are doing; the share of each grows to 1 as she takes hold. */
  carry(grips: Grips, shares: Record<Side, number>) {
    for (const side of SIDES) {
      const share = shares[side];
      if (side === 'Right') {
        this.isCup = grips.Right.isCup ?? false;
        this.flat = share * (grips.Right.pinch ?? 0);
      }
      this.close(side, share * (grips[side].closed ?? 1), grips[side].fist);
      if (share < 0.01) {
        this.twist(side);
        continue;
      }
      for (const part of ['Arm', 'ForeArm', 'Hand']) {
        const bone = this.model.getObjectByName(`${side}${part}`)!;
        this.lifted.push([bone, bone.quaternion.clone()]);
      }
      this.reach(side, grips[side], share, share, this.hands[side].bone.quaternion.clone());
    }
  }

  /** Gives the arms back to the clips, which do not set again what has not changed. Call before they play. */
  lower() {
    for (const [bone, turn] of this.lifted.splice(0)) bone.quaternion.copy(turn);
  }

  letGo(dt: number) {
    // a pose may have turned the wrists
    for (const side of SIDES) this.twist(side);
    if (!this.isHolding && this.closed.Left + this.closed.Right < 1e-3) return;
    this.flat = 0;
    for (const side of SIDES) this.close(side, this.closed[side] * Math.exp(-12 * dt), this.fist[side]);
    if (!this.isHolding) return;
    this.isHolding = false;
    // nothing else would turn the wrists back
    for (const side of SIDES) {
      this.hands[side].bone.quaternion.copy(this.hands[side].rest);
      this.twist(side);
    }
  }

  /** The forearm turns half as far as the wrist does, or the skin there would be wrung like a cloth. */
  private twist(side: Side) {
    const { bone, rest, forearm, twist } = this.hands[side];
    turn.copy(bone.quaternion).multiply(mixed.copy(rest).invert());
    const along = turn.x * forearm.x + turn.y * forearm.y + turn.z * forearm.z;
    const angle = 2 * Math.atan2(along, turn.w);
    twist.quaternion.setFromAxisAngle(forearm, Math.atan2(Math.sin(angle), Math.cos(angle)) / 2);
  }

  /** turned: how far the hand itself has turned to it, and from how it was. */
  private reach(side: Side, grip: Grip, share: number, turned: number, from = this.hands[side].rest) {
    const bone = (part: string) => this.model.getObjectByName(`${side}${part}`)!;
    const [arm, fore] = [bone('Arm'), bone('ForeArm')];
    const hand = this.hands[side];
    this.model.updateWorldMatrix(true, true);
    const at = (node: THREE.Object3D) => node.getWorldPosition(new THREE.Vector3());
    const shoulder = at(arm);
    const upper = shoulder.distanceTo(at(fore));
    const lower = at(fore).distanceTo(at(hand.bone));
    const out = shoulder.clone().sub(at(this.model.getObjectByName('Spine01')!)).setY(0).normalize();
    // the wrist is behind what is held, and the bones of the hand outside it
    const { lerp } = THREE.MathUtils;
    const fist = grip.fist ?? 0;
    const [ahead, middle] = grip.isCup ? [AROUND.ahead, AROUND.middle] : [lerp(KNUCKLES, THIN.ahead, fist), lerp(ROUND, THIN.middle, fist)];
    const wrist = grip.point.clone().addScaledVector(grip.inward, -middle).addScaledVector(grip.ahead, -ahead);
    const goal = at(hand.bone).lerp(wrist, share);
    const line = goal.sub(shoulder);
    const length = THREE.MathUtils.clamp(line.length(), Math.abs(upper - lower) + 0.01, upper + lower - 0.004);
    line.normalize();
    const bend = Math.acos(THREE.MathUtils.clamp((upper * upper + length * length - lower * lower) / (2 * upper * length), -1, 1));
    const pole = grip.elbow?.clone() ?? new THREE.Vector3(out.x * 0.5, -1, out.z * 0.5);
    pole.addScaledVector(line, -pole.dot(line)).normalize();
    aim(arm, fore, line.clone().multiplyScalar(Math.cos(bend)).addScaledVector(pole, Math.sin(bend)));
    aim(fore, hand.bone, shoulder.clone().addScaledVector(line, length).sub(at(fore)));

    hand.bone.quaternion.copy(from).slerp(turnPalm(hand.bone, hand.own, grip.ahead, grip.inward), turned);
    this.twist(side);
  }
}

/** Turns the bone so it points in the given direction, in world coordinates. */
export function aim(bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3) {
  bone.updateWorldMatrix(true, true);
  const current = child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(current, direction.normalize());
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
}
