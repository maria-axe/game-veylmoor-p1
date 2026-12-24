import * as THREE from 'three';
import { WallMirror } from '../../../props/wall-mirror';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Cabinet, basin, tap, bottles and the mirror, facing the door. Returns the mirror. */
export function createWashbasin(builder: Builder, white: THREE.Material) {
  const dark = createMaterial({ color: 0x17120f, roughness: 0.6 });
  builder.roundedBox([0.46, 0.72, 0.8], dark, [-3.16, 0.4, -4.1], 0.02);
  for (const z of [-4.3, -3.9]) builder.mesh(new THREE.SphereGeometry(0.018, 10, 8), builder.brass, [-2.91, 0.55, z]);
  builder.roundedBox([0.52, 0.09, 0.86], white, [-3.14, 0.81, -4.1]);
  builder.cylinder(0.2, 0.15, 0.03, createMaterial({ color: 0xaeb4b2, roughness: 0.15 }), [-3.1, 0.855, -4.1]);
  builder.cylinder(0.015, 0.02, 0.2, builder.steel, [-3.33, 0.95, -4.1]);
  builder.box([0.16, 0.025, 0.025], builder.steel, [-3.26, 1.05, -4.1]);
  const mirror = new WallMirror(builder, {
    size: [0.66, 0.8], position: [-3.385, 1.55, -4.1], turn: Math.PI / 2, color: 0x7f8a86,
    resolution: { desktop: [512, 640], touch: [256, 320] },
  });
  for (const z of [-4.46, -3.74]) builder.box([0.05, 0.86, 0.05], builder.trim, [-3.37, 1.55, z]);
  for (const y of [1.12, 1.98]) builder.box([0.05, 0.05, 0.77], builder.trim, [-3.37, y, -4.1]);
  builder.solid([0.55, 0.9, 0.86], [-3.14, 0.45, -4.1]);
  for (const [z, color, height] of [[-3.8, 0x3d6f7a, 0.17], [-3.74, 0x9a4a42, 0.12], [-4.44, 0xc9b58a, 0.14]]) {
    builder.cylinder(0.028, 0.028, height, createMaterial({ color, roughness: 0.3 }), [-3.2, 0.86 + height / 2, z]);
  }
  return mirror;
}
