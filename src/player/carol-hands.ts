import * as THREE from 'three';

/**
 * Her hands have no finger bones. To hold a wheel, a second shape of the hands is made here,
 * the fingers curled round the rim, and the whole hand is turned to sit on it.
 */

export type Side = 'Left' | 'Right';
const SIDES: readonly Side[] = ['Left', 'Right'];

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
}
export type Grips = Record<Side, Grip>;

/** From the wrist to the knuckles, and from the palm's middle to the middle of the rim. */
export const KNUCKLES = 0.085;
export const ROUND = 0.029;
const MOST = 3.3;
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

interface Hand {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  /** The way the fingers point and the palm faces, as the hand bone sees them. */
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
}

export class CarolHands {
  private hands = {} as Record<Side, Hand>;
  private meshes: THREE.SkinnedMesh[] = [];
  /** Her skin, which alone has the shape of holding something flat. */
  private pinching: THREE.SkinnedMesh | null = null;
  private isHolding = false;
  /** How far the fingers of each hand are closed, from 0 to 1. */
  private closed: Record<Side, number> = { Left: 0, Right: 0 };
  /** The arms as the clips left them, before they were lifted to carry something. */
  private lifted: [THREE.Object3D, THREE.Quaternion][] = [];

  /** Call with the model still in its bind pose. */
  constructor(private model: THREE.Object3D) {
    model.traverse((node) => (node as THREE.SkinnedMesh).isSkinnedMesh && this.meshes.push(node as THREE.SkinnedMesh));
    for (const mesh of this.meshes) this.curl(mesh);
  }

  private curl(mesh: THREE.SkinnedMesh) {
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    // a shape for each hand, since only one of them may be holding something
    const moved = SIDES.map(() => new Float32Array(position.count * 3));
    const turned = SIDES.map(() => new Float32Array(position.count * 3));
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
      };

      if (side === 'Right') {
        const over = new THREE.Vector3().crossVectors(fingers, palm).normalize();
        const flat = new Float32Array(position.count * 3);
        const move = new THREE.Vector3();
        for (const [i, share, p] of shares) {
          const from = p.clone().sub(wrist);
          pinch(from.dot(fingers), from.dot(over), from.dot(palm), move);
          const { x, y, z } = move;
          move.set(0, 0, 0).addScaledVector(fingers, x).addScaledVector(over, y).addScaledVector(palm, z);
          move.multiplyScalar(share).applyMatrix4(back).toArray(flat, i * 3);
        }
        moved.push(flat);
        turned.push(new Float32Array(position.count * 3));
        this.pinching = mesh;
      }

      const knuckle = wrist.clone().addScaledVector(fingers, KNUCKLES);
      const axis = new THREE.Vector3().crossVectors(fingers, palm).normalize();
      for (const [i, share, p] of shares) {
        const from = p.clone().sub(knuckle);
        const along = from.dot(fingers);
        if (along <= 0) continue;
        const depth = from.dot(palm);
        const angle = Math.min(along / ROUND, MOST);
        const rest = along - angle * ROUND; // past the full curl the tip goes on straight
        const bent = knuckle
          .clone()
          .addScaledVector(axis, from.dot(axis))
          .addScaledVector(fingers, (ROUND - depth) * Math.sin(angle) + rest * Math.cos(angle))
          .addScaledVector(palm, ROUND - (ROUND - depth) * Math.cos(angle) + rest * Math.sin(angle));
        bent.sub(p).multiplyScalar(share).applyMatrix4(back).toArray(moved[shape], i * 3);
        const n = new THREE.Vector3().fromBufferAttribute(normal, i);
        const spun = n.clone().transformDirection(mesh.bindMatrix).applyAxisAngle(axis, angle).transformDirection(back);
        spun.sub(n).multiplyScalar(share).toArray(turned[shape], i * 3);
      }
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

  private close(side: Side, share: number) {
    this.closed[side] = share;
    for (const mesh of this.meshes) mesh.morphTargetInfluences![SIDES.indexOf(side)] = share;
  }

  private flatten(share: number) {
    if (this.pinching) this.pinching.morphTargetInfluences![SIDES.length] = share;
  }

  /** Holds what she carries over whatever her arms are doing; the share of each grows to 1 as she takes hold. */
  carry(grips: Grips, shares: Record<Side, number>) {
    this.isHolding = true;
    for (const side of SIDES) {
      const share = shares[side];
      this.close(side, share * (grips[side].closed ?? 1));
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
    for (const side of SIDES) this.close(side, this.closed[side] * Math.exp(-12 * dt));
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
    const wrist = grip.point.clone().addScaledVector(grip.inward, -ROUND).addScaledVector(grip.ahead, -KNUCKLES);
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
