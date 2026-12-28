import type * as THREE from 'three';

/** Bones that the poses and the clips leave alone: the hands, the face and the turn of the wrists have their own say. */
const OWN = /Hand(Thumb|Index|Middle|Ring|Pinky)|Twist$|Eye$|^Jaw$/;

/** The bones that a pose of her body sets. */
export function bodyBones(model: THREE.Object3D) {
  const bones: THREE.Object3D[] = [];
  model.traverse((node) => {
    if ((node as THREE.Bone).isBone && !OWN.test(node.name)) bones.push(node);
  });
  return bones;
}
