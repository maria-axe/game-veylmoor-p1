import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';
import type { RooftopMaterials } from './rooftop-materials';

const COLORS = [0xe0526e, 0xf2c14e, 0xf4efe6, 0xa05fc8, 0xe8743b];

/** Flower planters around the terrace, merged into one mesh per colour. */
export function createFlowers(builder: Builder, z: number, { stone }: RooftopMaterials) {
  const { random } = builder;
  const petals: THREE.BufferGeometry[][] = COLORS.map(() => []);
  const foliage: THREE.BufferGeometry[] = [];

  const planter = (x: number, pz: number, width: number, depth: number) => {
    builder.roundedBox([width, 0.42, depth], stone, [x, 0.21, pz], 0.03);
    builder.solid([width, 0.85, depth], [x, 0.42, pz]);
    const count = Math.round(width * depth * 110);
    for (let i = 0; i < count; i++) {
      const fx = x + (random() - 0.5) * (width - 0.12);
      const fz = pz + (random() - 0.5) * (depth - 0.12);
      const height = 0.48 + random() * 0.22;
      foliage.push(new THREE.IcosahedronGeometry(0.055 + random() * 0.04, 0).translate(fx, 0.44 + random() * 0.06, fz));
      if (random() < 0.6) {
        const color = Math.floor(random() * COLORS.length);
        petals[color].push(new THREE.IcosahedronGeometry(0.028 + random() * 0.018, 0).scale(1, 0.6, 1).translate(fx, height, fz));
        foliage.push(new THREE.CylinderGeometry(0.005, 0.005, height - 0.44, 4).translate(fx, (height + 0.44) / 2, fz).toNonIndexed());
      }
    }
  };
  for (const x of [-4.5, -1.5, 1.5, 4.5, 7.5]) planter(x, z - 6.55, 2.2, 0.5);
  for (const pz of [z - 4, z - 0.8, z + 2.4]) planter(-5.55, pz, 0.5, 2.2);
  planter(5.6, z - 2.6, 1.6, 1.6);
  planter(9.6, z - 2.4, 0.5, 1.6);
  planter(9.6, z + 2.4, 0.5, 1.6);

  builder.mesh(mergeGeometries(foliage), createMaterial({ color: 0x2f5a2c, roughness: 0.9 }), [0, 0, 0]);
  petals.forEach((list, i) => builder.mesh(mergeGeometries(list), createMaterial({ color: COLORS[i], emissive: COLORS[i], emissiveIntensity: 0.18 }), [0, 0, 0]));
  builder.place('potted_plant_02', { x: 8.9, z: z + 6.3, solid: true });
  builder.place('potted_plant_02', { x: 8.9, z: z - 5.6, solid: true });
}
