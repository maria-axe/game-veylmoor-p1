import * as THREE from 'three';
import { createCitySky } from '../../../shared/city-sky';

/** Sky dome with the city and the moon around the rooftop. */
export function createNightSky(scene: THREE.Scene, z: number) {
  const material = createCitySky(0, new THREE.Vector3(-1, 0.35, -1), 1, THREE.BackSide);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(24, 48, 24), material);
  sky.position.set(2, -1, z);
  scene.add(sky);
  return sky;
}
