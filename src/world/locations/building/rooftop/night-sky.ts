import * as THREE from 'three';
import { createCitySky, createCityStars } from '../../../shared/city-sky';

/** Sky dome with the city and the moon around the rooftop. */
export function createNightSky(scene: THREE.Scene, z: number) {
  const material = createCitySky(0, new THREE.Vector3(-1, 0.35, -1), 1, THREE.BackSide);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(24, 48, 24), material);
  sky.position.set(2, -1, z);
  const stars = createCityStars(material, 17);
  stars.position.copy(sky.position);
  scene.add(sky, stars);
  return sky;
}
