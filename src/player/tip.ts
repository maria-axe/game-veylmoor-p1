import * as THREE from 'three';

/** Turns the bone about an axis of the world (the file of her model faces +z, x is to her left). */
export function tip(bone: THREE.Object3D, x: number, y: number, z: number, angle: number) {
  bone.updateWorldMatrix(true, false);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), angle);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
}
