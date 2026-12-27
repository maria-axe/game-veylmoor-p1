import type { Builder } from '../../../shared/builder';
import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { createDishRack } from './dish-rack';

/** The hole of the sink in the counter. */
const SINK = { x0: 4.88, x1: 5.25, z0: -5.43, z1: -4.97 };

/** A deep steel basin with a rolled rim, a drain and a swan-necked tap. */
function createSink(builder: Builder) {
  const { x0, x1, z0, z1 } = SINK;
  const [x, z, width, length] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
  builder.box([width, 0.008, length], builder.steel, [x, 0.705, z]);
  for (const side of [x0, x1]) {
    builder.box([0.006, 0.19, length], builder.steel, [side, 0.8, z]);
  }
  for (const side of [z0, z1]) {
    builder.box([width, 0.19, 0.006], builder.steel, [x, 0.8, side]);
  }
  const outer = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector2(a * (width / 2 + 0.018), b * (length / 2 + 0.018))));
  outer.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([a, b]) => new THREE.Vector2(a * (width / 2 - 0.004), b * (length / 2 - 0.004)))));
  const rim = new THREE.ExtrudeGeometry(outer, { depth: 0.003, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 3 });
  builder.mesh(rim, builder.steel, [x, 0.895, z]).rotation.x = -Math.PI / 2;
  builder.cylinder(0.03, 0.03, 0.006, builder.trim, [x, 0.711, z]);
  // the tap: a foot, the neck bent over the basin, and its handle
  const chrome = createMaterial({ color: 0xc8cac8, metalness: 0.9, roughness: 0.2, envMapIntensity: 4 });
  builder.cylinder(0.024, 0.03, 0.035, chrome, [5.32, 0.912, z]);
  const neck = new THREE.CatmullRomCurve3([[5.32, 0.9], [5.32, 1.1], [5.295, 1.19], [5.19, 1.24], [5.08, 1.21], [5.06, 1.165]].map(([a, b]) => new THREE.Vector3(a, b, z)));
  builder.mesh(new THREE.TubeGeometry(neck, 40, 0.012, 14), chrome, [0, 0, 0]);
  builder.cylinder(0.015, 0.015, 0.02, chrome, [5.06, 1.172, z]);
  builder.cylinder(0.008, 0.008, 0.09, chrome, [5.32, 0.955, z + 0.06]).rotation.x = Math.PI / 2.4;
}

/** Counter with sink and the cupboards above, along the right wall. */
export function createCounter(builder: Builder) {
  const cabinet = createMaterial({ color: 0x46574e, roughness: 0.5 });
  const top = createPhotoMaterial('stone', 0.5, 1.4, 0x6a6058);
  builder.box([0.6, 0.68, 2.1], cabinet, [5.1, 0.34, -4.9]);
  // the top and what is under it, in four pieces round the sink
  const { x0, x1, z0, z1 } = SINK;
  for (const [height, y, material, west, east, north, south] of [[0.16, 0.76, cabinet, 4.8, 5.4, -5.95, -3.85], [0.055, 0.8675, top, 4.75, 5.41, -5.975, -3.825]] as const) {
    builder.box([east - west, height, z0 - north], material, [(west + east) / 2, y, (north + z0) / 2]);
    builder.box([east - west, height, south - z1], material, [(west + east) / 2, y, (z1 + south) / 2]);
    builder.box([x0 - west, height, z1 - z0], material, [(west + x0) / 2, y, (z0 + z1) / 2]);
    builder.box([east - x1, height, z1 - z0], material, [(x1 + east) / 2, y, (z0 + z1) / 2]);
  }
  createSink(builder);
  createDishRack(builder);
  for (let z = -5.7; z < -4; z += 0.52) {
    builder.box([0.02, 0.7, 0.48], cabinet, [4.79, 0.44, z]);
    builder.box([0.02, 0.02, 0.16], builder.brass, [4.77, 0.72, z]);
  }
  builder.solid([0.66, 0.9, 2.15], [5.1, 0.45, -4.9]);
  builder.box([0.36, 0.7, 2.1], cabinet, [5.23, 2.05, -4.9]);
  for (let z = -5.7; z < -4; z += 0.52) builder.box([0.02, 0.1, 0.02], builder.brass, [5.04, 1.8, z + 0.18]);
}
