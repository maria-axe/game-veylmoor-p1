import * as THREE from 'three';
import type { Builder, Vec3 } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { createFlowers } from './flowers';
import { createNightSky } from './night-sky';
import { Pool } from './pool';
import { createRooftopMaterials, type RooftopMaterials } from './rooftop-materials';
import { createSeating } from './seating';

/** Leisure rooftop. The elevator door is at x = 10, z = doorZ. */
export class Rooftop extends Location {
  private pool: Pool;

  constructor(builder: Builder, private z: number) {
    super(builder);
    const materials = createRooftopMaterials();
    createNightSky(builder.scene, z);
    builder.floor(-6, 10, z - 7, z + 7, createPhotoMaterial('floor', 4, 4, 0xc09a78));
    this.buildEdges(materials);
    this.pool = new Pool(builder, -1.2, z - 2.6, materials);
    createSeating(builder, z, materials);
    createFlowers(builder, z, materials);
    this.buildStringLights(materials);
  }

  override update(dt: number) {
    this.pool.update(dt);
  }

  /** Glass railing around, and the facade around the elevator. */
  private buildEdges({ metal, white }: RooftopMaterials) {
    const { builder, z } = this;
    const glass = createMaterial({ color: 0x9fc4cc, transparent: true, opacity: 0.22, roughness: 0.05 });
    for (const [size, position] of [
      [[16, 1.05, 0.04], [2, 0.55, z - 6.95]],
      [[16, 1.05, 0.04], [2, 0.55, z + 6.95]],
      [[0.04, 1.05, 14], [-5.95, 0.55, z]],
    ] as [Vec3, Vec3][]) {
      builder.box(size, glass, position).castShadow = false;
      builder.box([size[0] + 0.04, 0.05, size[2] + 0.04], metal, [position[0], 1.1, position[2]]);
      builder.solid([size[0], 1.5, size[2]], [position[0], 0.75, position[2]]);
    }
    for (const side of [-1, 1]) builder.wall([0.2, 2.7, 5.6], [10.1, 1.35, z + side * 4.2], white);
  }

  private buildStringLights({ metal }: RooftopMaterials) {
    const { builder, z } = this;
    const bulb = createMaterial({ color: 0xffe0a8, emissive: 0xffb860, emissiveIntensity: 1.4 });
    for (const lineZ of [z - 5.5, z + 2.4]) {
      for (const x of [-5.8, 8.6]) builder.cylinder(0.035, 0.04, 2.7, metal, [x, 1.35, lineZ]);
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        const y = 2.68 - Math.sin(t * Math.PI) * 0.4;
        builder.mesh(new THREE.SphereGeometry(0.035, 8, 6), bulb, [-5.8 + t * 14.4, y, lineZ]).castShadow = false;
      }
    }
    builder.lights.add(0xffc27a, 3.5, 8, [-2, 2.4, z + 2.4]);
    builder.lights.add(0xffc27a, 3.5, 8, [5, 2.4, z + 2.4]);
    builder.lights.add(0xffc27a, 3, 8, [5, 2.4, z - 5]);
    builder.lights.add(0xbcc8ff, 2, 9, [-3, 2.5, z - 5]);
  }
}
