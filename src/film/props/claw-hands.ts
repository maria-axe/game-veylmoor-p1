import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Builder } from '../../world/shared/builder';
import { createPhotoMaterial } from '../../world/shared/materials';

const FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const JOINTS = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
/** How much longer than a person's each part of a finger is, from the knuckle out. */
const LONGER = [1.05, 1.35, 1.5, 1.45];
const ARM = 0.95;

interface Finger {
  joints: { bone: THREE.Object3D; rest: THREE.Quaternion }[];
  isThumb: boolean;
}

/** A nail grown into a claw: a cone that bends towards the palm. */
function createClaw() {
  const shape = new THREE.ConeGeometry(0.0062, 0.062, 9, 10).translate(0, 0.031, 0);
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    at.setXYZ(i, at.getX(i) * 0.8, y, at.getZ(i) + (y / 0.062) ** 2 * 0.02);
  }
  shape.computeVertexNormals();
  return shape;
}

/** Forearm of skin and bone, its cords showing, that ends nowhere in the dark. */
function createForearm() {
  const shape = new THREE.CylinderGeometry(0.024, 0.038, ARM, 22, 24, true).translate(0, -ARM / 2, 0);
  const at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const turn = Math.atan2(z, x);
    const share = -y / ARM;
    // thin at the wrist, fuller below, with two bones and their cords
    const size = (0.82 + 0.4 * Math.sin(Math.min(1, share * 1.6) * Math.PI)) * (1 + 0.1 * Math.cos(turn * 2) + 0.05 * Math.cos(turn * 7 + share * 5) + 0.02 * Math.sin(share * 60 + turn * 3));
    at.setXYZ(i, x * size * 1.12, y, z * size * 0.86);
  }
  shape.computeVertexNormals();
  return shape;
}

/** One hand: its group stands at the wrist, fingers to +y and the palm to +z. */
class ClawHand {
  readonly group = new THREE.Group();
  private fingers: Finger[] = [];

  constructor(model: THREE.Object3D, skin: THREE.Material, horn: THREE.Material, forearm: THREE.BufferGeometry, claw: THREE.BufferGeometry, isLeft: boolean) {
    model.updateMatrixWorld(true);
    const bone = (name: string) => model.getObjectByName(name)!;
    model.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.material = skin;
      mesh.frustumCulled = false;
    });
    const at = (name: string) => bone(name).getWorldPosition(new THREE.Vector3());
    // the way the hand lies in the file: to the middle finger, and across the knuckles
    const wrist = at('wrist');
    const ahead = at('middle-finger-phalanx-proximal').sub(wrist).normalize();
    const across = at('index-finger-phalanx-proximal').sub(at('pinky-finger-phalanx-proximal')).normalize();
    // out of the palm, whichever hand it is
    const palm = new THREE.Vector3().crossVectors(across, ahead).multiplyScalar(isLeft ? 1 : -1).normalize();
    const side = new THREE.Vector3().crossVectors(ahead, palm).normalize();

    // in the file every bone hangs from the armature: string them together to bend them
    for (const finger of FINGERS) {
      const names = JOINTS.map((joint) => `${finger}-${joint}`).filter((name) => model.getObjectByName(name));
      const bones = names.map(bone);
      bones.forEach((joint, i) => (i ? bones[i - 1] : bone('wrist')).attach(joint));
      const isThumb = finger === 'thumb';
      bones.slice(1).forEach((joint, i) => joint.position.multiplyScalar(LONGER[i + (isThumb ? 1 : 0)] * (isThumb ? 0.85 : 1)));
      this.fingers.push({ joints: bones.slice(1, -1).map((joint) => ({ bone: joint, rest: joint.quaternion.clone() })), isThumb });
      model.updateMatrixWorld(true);
      const [end, before] = [bones.at(-1)!, bones.at(-2)!].map((joint) => joint.getWorldPosition(new THREE.Vector3()));
      const along = end.clone().sub(before).normalize();
      const nail = new THREE.Mesh(claw, horn);
      const inward = palm.clone().addScaledVector(along, -palm.dot(along)).normalize();
      nail.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along, inward), along, inward));
      nail.position.copy(end).addScaledVector(along, -0.012);
      model.add(nail);
      model.updateMatrixWorld(true);
      bones.at(-2)!.attach(nail);
    }
    const inner = new THREE.Group();
    inner.add(model);
    model.position.sub(wrist);
    inner.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, ahead, palm)).invert();
    this.axis.copy(side).normalize();
    const arm = new THREE.Mesh(forearm, skin);
    arm.position.y = 0.022;
    this.group.add(inner, arm);
    this.group.scale.setScalar(1.18);
  }

  /** What a finger bends about, as the file sees it. */
  private axis = new THREE.Vector3();

  /** From 0, spread wide, to 1, closed on something; each finger a little late after the other. */
  close(share: number) {
    const world = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    this.fingers.forEach(({ joints, isThumb }, i) => {
      const late = THREE.MathUtils.clamp(share * 1.4 - i * 0.1, 0, 1);
      joints.forEach(({ bone, rest }, k) => {
        const angle = isThumb ? 0.15 + late * 0.45 : (k ? 0.3 : -0.28) + late * (k ? 0.75 : 0.85);
        bone.quaternion.copy(rest);
        // about an axis of the hand, not of the bone
        bone.parent!.getWorldQuaternion(world);
        const axis = this.axis.clone().transformDirection(this.group.children[0].matrixWorld).applyQuaternion(world.invert());
        bone.quaternion.premultiply(turn.setFromAxisAngle(axis, angle));
        bone.updateMatrixWorld(true);
      });
    });
  }
}

/** Two dark hands with claws that come out of the dark. Right and left, and where they come from. */
export class ClawHands {
  readonly group = new THREE.Group();
  private hands: ClawHand[] = [];

  constructor(builder: Builder) {
    const skin = createPhotoMaterial('bark', 1.6, 2.4, 0x4a3f3a);
    skin.roughness = 0.62;
    skin.normalScale.setScalar(1.3);
    const horn = new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.28 });
    const [forearm, claw] = [createForearm(), createClaw()];
    this.group.visible = false;
    builder.scene.add(this.group);
    builder.loading.push(
      // not through loadModel, whose copies would share the bones
      Promise.all(['left', 'right'].map((side) => new GLTFLoader().loadAsync(`models/hands/${side}.glb`))).then((models) => {
        this.hands = models.map(({ scene: model }, i) => new ClawHand(model, skin, horn, forearm, claw, i === 0));
        this.hands.forEach((hand) => this.group.add(hand.group));
      }),
    );
  }

  /** Puts each wrist somewhere, reaching towards a spot, palm turned to the middle; closed from 0 to 1. */
  reach(wrists: THREE.Vector3[], towards: THREE.Vector3[], palms: THREE.Vector3[], closed: number) {
    this.group.visible = true;
    this.hands.forEach((hand, i) => {
      const ahead = towards[i].clone().sub(wrists[i]).normalize();
      const palm = palms[i].clone().addScaledVector(ahead, -palms[i].dot(ahead)).normalize();
      hand.group.position.copy(wrists[i]);
      hand.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(ahead, palm), ahead, palm));
      hand.group.updateMatrixWorld(true);
      hand.close(closed);
    });
  }
}
