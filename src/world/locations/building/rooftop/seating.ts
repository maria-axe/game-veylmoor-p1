import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';
import type { RooftopMaterials } from './rooftop-materials';

/** Loungers by the pool, tables with umbrellas and the sofa near the elevator. */
export function createSeating(builder: Builder, z: number, materials: RooftopMaterials) {
  const { white, cushion } = materials;
  for (const x of [-3.4, -1.6, 0.2]) createLounger(builder, x, z + 0.55, Math.PI, materials);
  createTable(builder, -3, z + 4.3, materials);
  createTable(builder, 1.2, z + 4.3, materials);

  builder.roundedBox([2.4, 0.36, 0.8], white, [5.6, 0.22, z + 5.9], 0.08);
  builder.roundedBox([2.4, 0.5, 0.2], white, [5.6, 0.62, z + 6.25], 0.08);
  for (const x of [4.8, 5.6, 6.4]) builder.roundedBox([0.74, 0.14, 0.62], cushion, [x, 0.47, z + 5.8], 0.06);
  builder.solid([2.4, 0.9, 0.85], [5.6, 0.45, z + 5.95]);
  builder.place('gothic_coffee_table', { x: 5.6, z: z + 4.5, scale: 0.4, solid: true });
}

function createLounger(builder: Builder, x: number, z: number, turn: number, { white, cushion, metal }: RooftopMaterials) {
  const group = builder.group([x, 0, z], turn);
  builder.roundedBox([0.68, 0.08, 1.75], white, [0, 0.28, 0], 0.03, group);
  builder.roundedBox([0.6, 0.08, 1.15], cushion, [0, 0.36, 0.27], 0.035, group);
  builder.roundedBox([0.6, 0.08, 0.66], cushion, [0, 0.55, -0.58], 0.035, group).rotation.x = 0.65;
  for (const lx of [-0.29, 0.29]) for (const lz of [-0.75, 0.75]) builder.box([0.05, 0.26, 0.05], metal, [lx, 0.13, lz], group);
  builder.solid([0.7, 0.6, 1.75], [x, 0.3, z]);
}

function createTable(builder: Builder, x: number, z: number, { white, cushion, metal }: RooftopMaterials) {
  builder.cylinder(0.45, 0.45, 0.04, white, [x, 0.72, z]);
  builder.cylinder(0.035, 0.035, 0.72, metal, [x, 0.36, z]);
  builder.cylinder(0.25, 0.28, 0.03, metal, [x, 0.015, z]);
  builder.solid([0.8, 0.75, 0.8], [x, 0.37, z]);
  for (const side of [-1, 1]) {
    const chair = x + side * 0.72;
    builder.roundedBox([0.45, 0.07, 0.45], cushion, [chair, 0.45, z], 0.025);
    builder.roundedBox([0.07, 0.5, 0.45], cushion, [chair + side * 0.22, 0.72, z], 0.025);
    for (const lx of [-0.18, 0.18]) for (const lz of [-0.18, 0.18]) builder.box([0.035, 0.42, 0.035], metal, [chair + lx, 0.21, z + lz]);
    builder.solid([0.5, 0.95, 0.5], [chair, 0.48, z]);
  }
  builder.cylinder(0.02, 0.02, 1.6, metal, [x, 1.5, z]);
  builder.mesh(new THREE.ConeGeometry(0.95, 0.35, 8, 1, true), createMaterial({ color: 0x8a2f2f, side: THREE.DoubleSide }), [x, 2.32, z]);
}
