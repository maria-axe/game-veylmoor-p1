import * as THREE from 'three';
import { paint } from './paint';

let night: THREE.Texture | undefined;

/** What glossy paint mirrors out in the street: a dark sky, lit windows and lamps. */
export function streetReflection() {
  if (night) return night;
  night = paint(512, 256, (draw) => {
    const sky = draw.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#1c2036');
    sky.addColorStop(0.47, '#4a3c4c');
    sky.addColorStop(0.53, '#1a1614');
    sky.addColorStop(1, '#0c0b0b');
    draw.fillStyle = sky;
    draw.fillRect(0, 0, 512, 256);
    let seed = 41;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    draw.fillStyle = '#ffd79a';
    for (let i = 0; i < 70; i++) draw.fillRect(random() * 512, 96 + random() * 30, 3 + random() * 5, 4 + random() * 7);
    draw.fillStyle = '#fff2da';
    for (let x = 30; x < 512; x += 92) draw.fillRect(x, 68, 16, 9);
  });
  night.mapping = THREE.EquirectangularReflectionMapping;
  return night;
}

const polished = new Map<THREE.Material, THREE.Material>();

/** Gives a car in the street the gloss of clean paint and glass. */
export function shine(model: THREE.Object3D) {
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    const dull = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (!mesh.isMesh || !dull?.isMeshStandardMaterial) return;
    let glossy = polished.get(dull) as THREE.MeshStandardMaterial | undefined;
    if (!glossy) {
      // a copy: the cars parked in the garage share the file, and stay as they were
      glossy = dull.clone();
      glossy.envMap = streetReflection();
      glossy.envMapIntensity = 1.6;
      glossy.roughness *= 0.6;
      for (const map of [glossy.map, glossy.normalMap]) if (map) map.anisotropy = 8;
      polished.set(dull, glossy);
    }
    mesh.material = glossy;
  });
}
