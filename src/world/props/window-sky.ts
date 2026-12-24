import * as THREE from 'three';
import type { Builder, Vec3 } from '../shared/builder';
import { createCitySky } from '../shared/city-sky';

/** Night city seen behind a window facing +x. */
export function createWindowSky(builder: Builder, position: Vec3) {
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), createCitySky(0.02, new THREE.Vector3(1, 0.09, 0.22), 1.25));
  sky.position.set(...position);
  sky.rotation.y = -Math.PI / 2;
  builder.scene.add(sky);
}
