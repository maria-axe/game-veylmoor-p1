import * as THREE from 'three';

/**
 * Her hands have no finger bones. To hold a wheel, a second shape of the hands is made here,
 * the fingers curled round the rim, and the whole hand is turned to sit on it.
 */

export type Side = 'Left' | 'Right';
const SIDES: readonly Side[] = ['Left', 'Right'];
/** Where the shapes of a fist begin, after those round a wheel, and those of her right hand alone: holding something flat, and round a glass. */
const [FIST, FLAT, CUP] = [2, 4, 5];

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

/** From the wrist to the knuckles, and from the palm's middle to the middle of the rim. */
export const KNUCKLES = 0.085;
export const ROUND = 0.029;
const MOST = 3.3;
/** The same for a thin handle, as of a suitcase, from the middle of the fingers, which are 0.085 long. */
const [ROUND_THIN, MOST_THIN, FINGERS] = [0.022, 3.4, 0.085];
/** From the wrist to the middle of a glass; the middle of her fingers goes as far from it as the palm is. */
export const AROUND = { ahead: 0.1, middle: 0.044 };
/** Something flat in her right hand: from the wrist to its edge, and from the bone to its middle, on the side of the palm. */
export const PINCH = { edge: 0.082, middle: 0.021 };

const { smoothstep } = THREE.MathUtils;
/** The thumb comes over to the side of the palm, leaving room for a book between it and the fingers, which lie nearly straight. */
function pinch(along: number, across: number, depth: number, move: THREE.Vector3) {
  const thumb = smoothstep(across, 0.028, 0.037) * smoothstep(along, 0.045, 0.075);
  const tip = smoothstep(along, 0.045, 0.1);
  // x: along the fingers, y: across the hand towards the thumb, z: to the side of the palm
  move.set(-0.012 * tip, -0.012 * tip, 0.036 * tip).multiplyScalar(thumb);
  const fingers = (1 - thumb) * smoothstep(along, 0.09, 0.18);
  move.z += fingers * -0.004;
  // the ball of the thumb makes room for the edge
  if (depth > 0.004) move.z -= (depth - 0.004) * 0.8 * (1 - thumb) * smoothstep(along, 0.07, 0.085);
}

/** Where the thumb begins, back from the fingertips and across the hand, and the way it goes in a fist: over the fingers. */
const THUMB = { back: 0.105, across: 0.047, depth: 0.008, over: new THREE.Vector3(0.45, -0.72, 0.42).normalize() };
const THUMB_OPEN = new THREE.Vector3(1, -0.08, 0).normalize();
/** Round a glass it goes the other way, by the near side. */
const THUMB_ROUND = new THREE.Vector3(-0.22, 0.05, 0.97).normalize();
/** How much of a spot of the hand is thumb: x along the fingers from the wrist, y across towards it, z to the side of the palm. */
function thumbShare({ x, y, z }: THREE.Vector3, far: number) {
  return smoothstep(y, 0.031, 0.037) * smoothstep(z, -0.012, -0.001) * (1 - smoothstep(x, far - 0.034, far - 0.024));
}

/** The same told more closely: all of the thumb past where it parts from the hand, below the first finger. */
function apartShare(spot: THREE.Vector3, far: number) {
  const { x, y, z } = spot;
  const free = smoothstep(y, 0.03, 0.033) * smoothstep(z, -0.006, -0.003) * (1 - smoothstep(x, far - 0.036, far - 0.034));
  return THREE.MathUtils.lerp(thumbShare(spot, far), free, smoothstep(x, far - 0.095, far - 0.082));
}

interface Hand {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  /** The way the fingers point and the palm faces, as the hand bone sees them. */
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
  /** From the wrist to the middle of what is held in the fist: along the fingers, and to the side of the palm. */
  held: THREE.Vector2;
}

export class CarolHands {
  private hands = {} as Record<Side, Hand>;
  private meshes: THREE.SkinnedMesh[] = [];
  /** Her skin, which alone has the shapes of holding something flat and a glass. */
  private gripping: THREE.SkinnedMesh | null = null;
  private isHolding = false;
  /** How far the fingers of each hand are closed, from 0 to 1. */
  private closed: Record<Side, number> = { Left: 0, Right: 0 };
  private fist: Record<Side, number> = { Left: 0, Right: 0 };
  private isCup = false;
  /** The arms as the clips left them, before they were lifted to carry something. */
  private lifted: [THREE.Object3D, THREE.Quaternion][] = [];

  /** Call with the model still in its bind pose. */
  constructor(private model: THREE.Object3D) {
    model.traverse((node) => (node as THREE.SkinnedMesh).isSkinnedMesh && this.meshes.push(node as THREE.SkinnedMesh));
    for (const mesh of this.meshes) this.curl(mesh);
  }

  private curl(mesh: THREE.SkinnedMesh) {
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    // a shape for each hand, since only one of them may be holding something: round a wheel, then in a fist
    const createShapes = () => [...SIDES, ...SIDES].map(() => new Float32Array(position.count * 3));
    const [moved, turned] = [createShapes(), createShapes()];
    const names = mesh.skeleton.bones.map((bone) => bone.name);
    // not bindMatrixInverse: three keeps in it the armature's scale of 100
    const back = mesh.bindMatrix.clone().invert().setPosition(0, 0, 0);
    for (const [shape, side] of SIDES.entries()) {
      const index = names.indexOf(`${side}Hand`);
      if (index < 0) continue;
      const bind = mesh.skeleton.boneInverses[index].clone().invert();
      const wrist = new THREE.Vector3().setFromMatrixPosition(bind);
      const shares: [number, number, THREE.Vector3][] = [];
      for (let i = 0; i < position.count; i++) {
        let share = 0;
        for (let k = 0; k < 4; k++) if (skinIndex.getComponent(i, k) === index) share += skinWeight.getComponent(i, k);
        if (share > 0.01) shares.push([i, share, new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix)]);
      }
      // her clothes hang on the same bones but have no hands: a sleeve may only brush the wrist
      if (shares.filter(([, share]) => share > 0.9).length < 100) continue;
      // the fingers point from the wrist to the far end of the hand
      const far = Math.max(...shares.map(([, , p]) => p.distanceTo(wrist)));
      const tips = shares.filter(([, , p]) => p.distanceTo(wrist) > far * 0.85);
      const fingers = tips.reduce((sum, [, , p]) => sum.add(p), new THREE.Vector3()).divideScalar(tips.length).sub(wrist).normalize();
      // arms hang in the bind pose, so the palms face the body
      const palm = new THREE.Vector3(side === 'Left' ? -1 : 1, 0, 0);
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();

      // the bone matrix carries a scale, which must come off before reading its turn
      const inBone = new THREE.Quaternion();
      bind.decompose(new THREE.Vector3(), inBone, new THREE.Vector3());
      inBone.invert();
      this.hands[side] = {
        bone: this.model.getObjectByName(`${side}Hand`)!,
        rest: this.model.getObjectByName(`${side}Hand`)!.quaternion.clone(),
        fingers: fingers.clone().applyQuaternion(inBone),
        palm: palm.clone().applyQuaternion(inBone),
        held: new THREE.Vector2(),
      };

      const over = new THREE.Vector3().crossVectors(fingers, palm).normalize().multiplyScalar(side === 'Right' ? 1 : -1);
      if (side === 'Right') {
        const move = new THREE.Vector3();
        const flat = new Float32Array(position.count * 3);
        for (const [i, share, p] of shares) {
          const from = p.clone().sub(wrist);
          pinch(from.dot(fingers), from.dot(over), from.dot(palm), move);
          const { x, y, z } = move;
          move.set(0, 0, 0).addScaledVector(fingers, x).addScaledVector(over, y).addScaledVector(palm, z);
          move.multiplyScalar(share).applyMatrix4(back).toArray(flat, i * 3);
        }
        moved[FLAT] = flat;
        turned[FLAT] = new Float32Array(position.count * 3);
        this.gripping = mesh;
      }

      const knuckle = wrist.clone().addScaledVector(fingers, KNUCKLES);
      const axis = new THREE.Vector3().crossVectors(fingers, palm).normalize();
      /** Rolls a spot past root round something on the side of inner. Returns by what angle. */
      const roll = (p: THREE.Vector3, root: THREE.Vector3, ahead: THREE.Vector3, inner: THREE.Vector3, round: number, most: number) => {
        const from = p.clone().sub(root);
        const along = from.dot(ahead);
        if (along <= 0) return 0;
        const depth = from.dot(inner);
        const angle = Math.min(along / round, most);
        const rest = along - angle * round; // past the full curl the tip goes on straight
        p.copy(root)
          .addScaledVector(axis, from.dot(axis))
          .addScaledVector(ahead, (round - depth) * Math.sin(angle) + rest * Math.cos(angle))
          .addScaledVector(inner, round - (round - depth) * Math.cos(angle) + rest * Math.sin(angle));
        return angle;
      };
      const write = (into: number, i: number, share: number, by: THREE.Vector3, turn: THREE.Quaternion) => {
        by.multiplyScalar(share).applyMatrix4(back).toArray(moved[into], i * 3);
        const n = new THREE.Vector3().fromBufferAttribute(normal, i);
        const spun = n.clone().transformDirection(mesh.bindMatrix).applyQuaternion(turn).transformDirection(back);
        spun.sub(n).multiplyScalar(share).toArray(turned[into], i * 3);
      };
      for (const [i, share, p] of shares) {
        const bent = p.clone();
        const angle = roll(bent, knuckle, fingers, palm, ROUND, MOST);
        if (angle) write(shape, i, share, bent.sub(p), new THREE.Quaternion().setFromAxisAngle(axis, angle));
      }

      // the fist: her fingers rise from the knuckles at a slant, so they are bent about their own middle line
      const seen = (p: THREE.Vector3) => new THREE.Vector3(p.dot(fingers), p.dot(over), p.dot(palm));
      const spots = shares.map(([, , p]) => seen(p.clone().sub(wrist)));
      const middle = (from: number, to: number) => {
        const those = spots.filter((q) => q.x > from && q.x < to && thumbShare(q, far) < 0.1);
        const sum = those.reduce((all, q) => all.add(q), new THREE.Vector3()).divideScalar(those.length);
        return wrist.clone().addScaledVector(fingers, sum.x).addScaledVector(palm, sum.z);
      };
      const root = middle(far - FINGERS - 0.008, far - FINGERS + 0.008);
      const ahead = middle(far - 0.015, Infinity).sub(root).normalize();
      const inner = new THREE.Vector3().crossVectors(axis, ahead).normalize();
      const handle = root.clone().addScaledVector(inner, ROUND_THIN).sub(wrist);
      this.hands[side].held.set(handle.dot(fingers), handle.dot(palm));
      const world = ({ x, y, z }: THREE.Vector3) => new THREE.Vector3().addScaledVector(fingers, x).addScaledVector(over, y).addScaledVector(palm, z);
      const base = world(new THREE.Vector3(far - THUMB.back, THUMB.across, THUMB.depth)).add(wrist);
      const across = new THREE.Quaternion().setFromUnitVectors(world(THUMB_OPEN), world(THUMB.over));
      const [still, turn] = [new THREE.Quaternion(), new THREE.Quaternion()];
      shares.forEach(([i, share, p], k) => {
        const thumb = thumbShare(spots[k], far);
        const bent = p.clone();
        const angle = roll(bent, root, ahead, inner, ROUND_THIN, MOST_THIN);
        const isMoved = angle > 0 || thumb > 0;
        if (!isMoved) return;
        // from its root on it comes over more and more
        turn.slerpQuaternions(still, across, smoothstep(spots[k].x, far - THUMB.back - 0.015, far - THUMB.back + 0.03));
        const laid = p.clone().sub(base).applyQuaternion(turn).add(base);
        turn.slerp(new THREE.Quaternion().setFromAxisAngle(axis, angle), 1 - thumb);
        write(shape + FIST, i, share, bent.lerp(laid, thumb).sub(p), turn);
      });

      if (side === 'Left') continue;
      // round a glass: the fingers by its far side, the thumb by the near one
      const start = wrist.clone().addScaledVector(fingers, AROUND.ahead);
      const aside = new THREE.Quaternion().setFromUnitVectors(world(THUMB_OPEN), world(THUMB_ROUND));
      moved[CUP] = new Float32Array(position.count * 3);
      turned[CUP] = new Float32Array(position.count * 3);
      shares.forEach(([i, share, p], k) => {
        const thumb = apartShare(spots[k], far);
        const bent = p.clone();
        const angle = roll(bent, start, fingers, palm, AROUND.middle, MOST);
        if (angle === 0 && thumb === 0) return;
        turn.slerpQuaternions(still, aside, smoothstep(spots[k].x, far - THUMB.back - 0.015, far - THUMB.back + 0.03));
        const laid = p.clone().sub(base).applyQuaternion(turn).add(base);
        turn.slerp(new THREE.Quaternion().setFromAxisAngle(axis, angle), 1 - thumb);
        write(CUP, i, share, bent.lerp(laid, thumb).sub(p), turn);
      });
    }
    mesh.geometry.morphAttributes.position = moved.map((shape) => new THREE.BufferAttribute(shape, 3));
    mesh.geometry.morphAttributes.normal = turned.map((shape) => new THREE.BufferAttribute(shape, 3));
    mesh.geometry.morphTargetsRelative = true;
    mesh.updateMorphTargets();
  }

  /** Bends each arm, elbow down and out, and puts the hand on its grip. Share: how much of the way this frame. */
  hold(grips: Grips, share: number) {
    this.isHolding = true;
    for (const side of SIDES) {
      this.close(side, this.closed[side] + (1 - this.closed[side]) * share);
      this.reach(side, grips[side], share, this.closed[side]);
    }
  }

  /** fist: how much of it is a fist, and not round a wheel. */
  private close(side: Side, share: number, fist = 0) {
    this.closed[side] = share;
    this.fist[side] = fist;
    for (const mesh of this.meshes) {
      const isCup = this.isCup && side === 'Right' && mesh === this.gripping;
      mesh.morphTargetInfluences![SIDES.indexOf(side)] = isCup ? 0 : share * (1 - fist);
      if (mesh === this.gripping && side === 'Right') mesh.morphTargetInfluences![CUP] = isCup ? share : 0;
      mesh.morphTargetInfluences![SIDES.indexOf(side) + FIST] = share * fist;
    }
  }

  private flatten(share: number) {
    if (this.gripping) this.gripping.morphTargetInfluences![FLAT] = share;
  }

  /** Holds what she carries over whatever her arms are doing; the share of each grows to 1 as she takes hold. */
  carry(grips: Grips, shares: Record<Side, number>) {
    this.isHolding = true;
    for (const side of SIDES) {
      const share = shares[side];
      if (side === 'Right') this.isCup = grips.Right.isCup ?? false;
      this.close(side, share * (grips[side].closed ?? 1), grips[side].fist);
      if (side === 'Right') this.flatten(share * (grips.Right.pinch ?? 0));
      if (share < 0.01) {
        const { bone, rest } = this.hands[side];
        bone.quaternion.copy(rest);
        continue;
      }
      for (const part of ['Arm', 'ForeArm']) {
        const bone = this.model.getObjectByName(`${side}${part}`)!;
        this.lifted.push([bone, bone.quaternion.clone()]);
      }
      this.reach(side, grips[side], share, share);
    }
  }

  /** Gives the arms back to the clips, which do not set again what has not changed. Call before they play. */
  lower() {
    for (const [bone, turn] of this.lifted.splice(0)) bone.quaternion.copy(turn);
  }

  letGo(dt: number) {
    for (const side of SIDES) this.close(side, this.closed[side] * Math.exp(-12 * dt), this.fist[side]);
    if (!this.isHolding) return;
    this.isHolding = false;
    this.flatten(0);
    // the clips do not move the wrists, so nothing else would turn them back
    for (const hand of Object.values(this.hands)) hand.bone.quaternion.copy(hand.rest);
  }

  /** turned: how far the hand itself has turned to it. */
  private reach(side: Side, grip: Grip, share: number, turned: number) {
    const bone = (part: string) => this.model.getObjectByName(`${side}${part}`)!;
    const [arm, fore] = [bone('Arm'), bone('ForeArm')];
    const hand = this.hands[side];
    this.model.updateWorldMatrix(true, true);
    const at = (node: THREE.Object3D) => node.getWorldPosition(new THREE.Vector3());
    const shoulder = at(arm);
    const upper = shoulder.distanceTo(at(fore));
    const lower = at(fore).distanceTo(at(hand.bone));
    const out = shoulder.clone().sub(at(this.model.getObjectByName('Spine01')!)).setY(0).normalize();
    // the wrist is behind the knuckles, and these outside the rim
    const { lerp } = THREE.MathUtils;
    const fist = grip.fist ?? 0;
    const [ahead, middle] = grip.isCup ? [AROUND.ahead, AROUND.middle] : [lerp(KNUCKLES, hand.held.x, fist), lerp(ROUND, hand.held.y, fist)];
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

    const basis = (a: THREE.Vector3, b: THREE.Vector3) => {
      const second = b.clone().addScaledVector(a, -b.dot(a)).normalize();
      return new THREE.Matrix4().makeBasis(a, second, new THREE.Vector3().crossVectors(a, second));
    };
    const turn = basis(grip.ahead, grip.inward).multiply(basis(hand.fingers, hand.palm).transpose());
    const world = new THREE.Quaternion().setFromRotationMatrix(turn);
    const local = fore.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world);
    hand.bone.quaternion.copy(hand.rest).slerp(local, turned);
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
