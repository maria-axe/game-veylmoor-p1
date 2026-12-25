import * as THREE from 'three';
import type { Builder, Vec3 } from '../../shared/builder';
import { createMaterial } from '../../shared/materials';

/**
 * The chair upstairs that rocks with nobody in it. Built in the cabin's own group, on flat
 * ground; front is its x.
 */
export function buildOmens(builder: Builder, group: THREE.Group, front: number, z: number, tall: number) {
  const twig = createMaterial({ color: 0x2a1d12, roughness: 1 });
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, position: Vec3) => {
    const mesh = builder.mesh(geometry, twig, position, parent);
    mesh.castShadow = false;
    return mesh;
  };
  const rod = (parent: THREE.Object3D, from: Vec3, to: Vec3, width: number) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const mesh = add(parent, new THREE.CylinderGeometry(width * 0.6, width, a.distanceTo(b), 5), a.clone().add(b).multiplyScalar(0.5).toArray() as Vec3);
    mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, b.sub(a).normalize());
  };

  const chair = new THREE.Group();
  chair.userData.isDynamic = true;
  group.add(chair);
  chair.position.set(front + 1.2, tall + 0.14, z - 3.1);
  for (const side of [-0.24, 0.24]) {
    const runner = add(chair, new THREE.TorusGeometry(0.75, 0.025, 6, 16, 0.95), [0, 0.77, side]);
    runner.rotation.z = -Math.PI / 2 - 0.475;
    for (const x of [-0.2, 0.2]) rod(chair, [x, 0.05, side], [x, 0.5, side], 0.028);
    rod(chair, [-0.22, 0.5, side], [-0.38, 1.25, side], 0.028);
    rod(chair, [-0.28, 0.72, side], [0.24, 0.7, side], 0.024);
  }
  add(chair, new THREE.BoxGeometry(0.5, 0.05, 0.54), [0, 0.5, 0]);
  for (const y of [0.8, 1, 1.18]) add(chair, new THREE.BoxGeometry(0.04, 0.09, 0.5), [-0.22 - (y - 0.5) * 0.21, y, 0]);

  let time = 0;
  return {
    update(dt: number) {
      time += dt;
      // it rocks, stops for a while, and begins again
      chair.rotation.z = Math.sin(time * 2.1) * 0.13 * Math.max(0, Math.min(1, Math.sin(time * 0.17) * 3 + 1));
    },
  };
}
