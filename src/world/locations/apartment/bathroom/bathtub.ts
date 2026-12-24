import { createPleatedCurtain } from '../../../props/pleated-curtain';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';
import * as THREE from 'three';

/** Bathtub with its shower curtain. */
export function createBathtub(builder: Builder, white: THREE.Material) {
  builder.roundedBox([1.7, 0.1, 0.75], white, [-2.45, 0.08, -5.18]);
  builder.roundedBox([1.7, 0.55, 0.09], white, [-2.45, 0.32, -4.85]);
  builder.roundedBox([1.7, 0.55, 0.09], white, [-2.45, 0.32, -5.52]);
  for (const x of [-3.33, -1.57]) builder.roundedBox([0.09, 0.55, 0.75], white, [x, 0.32, -5.18]);
  const water = createMaterial({ color: 0x1b2a26, roughness: 0.05, metalness: 0.4 });
  builder.box([1.6, 0.01, 0.6], water, [-2.45, 0.34, -5.18]);
  builder.cylinder(0.015, 0.015, 0.5, builder.steel, [-3.3, 0.85, -5.18]);
  builder.solid([1.8, 0.6, 0.8], [-2.45, 0.3, -5.2]);
  builder.cylinder(0.012, 0.012, 2.9, builder.steel, [-2.05, 2.05, -4.8]).rotation.z = Math.PI / 2;
  const curtain = createMaterial({ color: 0x8c9a92, side: THREE.DoubleSide, roughness: 0.6, transparent: true, opacity: 0.92 });
  createPleatedCurtain(builder, curtain, [-1.95, 1.16, -4.8], { width: 0.8, height: 1.75, folds: 40, depth: 0.05, segments: 50 });
}
