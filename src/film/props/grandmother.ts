import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Builder } from '../../world/shared/builder';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** How far behind where the group stands the model does, so that her eyes are just ahead of it. */
const BACK = 0.1;
/** Where each bone of an arm comes to point when she reaches: out and up from the shoulder, then forward and in. */
const UPPER = new THREE.Vector3(0.9, -0.3, 0.3).normalize();
const FORE = new THREE.Vector3(-0.55, 0.75, 0.35).normalize();

interface Arm {
  shoulder: THREE.Object3D;
  elbow: THREE.Object3D;
  /** The turns that take the hanging arm all the way out. */
  lift: THREE.Quaternion;
  bend: THREE.Quaternion;
}

/** What bends one arm, worked out from how it hangs in the file. */
function rigArm(model: THREE.Object3D, side: 'L' | 'R'): Arm {
  const bone = (name: string) => model.getObjectByName(name + side)!;
  const [shoulder, elbow, hand] = [bone('shoulder'), bone('elbow'), bone('hand')];
  const out = (to: THREE.Vector3) => to.clone().setX(to.x * Math.sign(shoulder.position.x));
  const lift = new THREE.Quaternion().setFromUnitVectors(elbow.position.clone().normalize(), out(UPPER));
  // the elbow turns within what the shoulder has already turned
  const bend = new THREE.Quaternion().setFromUnitVectors(hand.position.clone().normalize(), out(FORE).applyQuaternion(lift.clone().invert()));
  return { shoulder, elbow, lift, bend };
}

/**
 * Her grandmother, close enough to see every line of her: the group stands at her feet, facing +z,
 * hidden until the film wants her. Made from MakeHuman's CC0 parts, with one shape for the scream.
 */
export function createGrandmother(builder: Builder) {
  const group = new THREE.Group();
  group.visible = false;
  builder.scene.add(group);
  const screams: number[][] = [];
  const arms: Arm[] = [];
  let head: THREE.Object3D | null = null;
  const still = new THREE.Quaternion();

  builder.loading.push(
    loader.loadAsync('models/grandmother/grandmother.glb').then(({ scene: model }) => {
      model.position.z = -BACK;
      model.traverse((node) => {
        const mesh = node as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        // her arms go far from where they were measured
        mesh.frustumCulled = false;
        if (mesh.morphTargetInfluences) screams.push(mesh.morphTargetInfluences);
        const skin = mesh.material as THREE.MeshStandardMaterial;
        // lit from below only, the ridge of her nose would be a black hole
        if (skin.name === 'skin') Object.assign(skin, { emissive: new THREE.Color(0.06, 0.065, 0.085), emissiveMap: skin.map });
      });
      head = model.getObjectByName('head')!;
      arms.push(rigArm(model, 'L'), rigArm(model, 'R'));
      group.add(model);
    }),
  );

  return {
    group,
    /** From 0, calm and staring, to 1, her mouth torn open. */
    face(share: number) {
      for (const shapes of screams) shapes[0] = share;
    },
    /** From 0, arms hanging, to 1, both hands coming round the one who looks. */
    reach(share: number) {
      for (const { shoulder, elbow, lift, bend } of arms) {
        shoulder.quaternion.slerpQuaternions(still, lift, share);
        elbow.quaternion.slerpQuaternions(still, bend, share);
      }
    },
    /** Her head on one side, in radians, the chin dropping a little with it. */
    tilt(angle: number) {
      head?.rotation.set(Math.abs(angle) * 0.35, 0, angle);
    },
  };
}
