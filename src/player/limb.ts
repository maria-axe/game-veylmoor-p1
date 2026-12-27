import * as THREE from 'three';
import { aim } from './carol-hands';

/** Bends a limb of two bones so that its end comes to a spot, or as near as it goes, the joint between them pointing one way. */
export function bendLimb(root: THREE.Object3D, joint: THREE.Object3D, end: THREE.Object3D, spot: THREE.Vector3, way: THREE.Vector3) {
  const [a, b, c] = [root, joint, end].map((node) => node.getWorldPosition(new THREE.Vector3()));
  const [upper, lower] = [a.distanceTo(b), b.distanceTo(c)];
  const line = spot.clone().sub(a);
  const far = Math.min(line.length(), (upper + lower) * 0.995);
  line.normalize();
  const along = (upper ** 2 + far ** 2 - lower ** 2) / (2 * far);
  const aside = way.clone().addScaledVector(line, -way.dot(line)).normalize();
  const middle = line.clone().multiplyScalar(along).addScaledVector(aside, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));
  aim(root, joint, middle.clone());
  aim(joint, end, line.multiplyScalar(far).sub(middle));
}
