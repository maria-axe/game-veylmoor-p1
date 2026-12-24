import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Sign } from '../../../props/sign';
import type { Builder } from '../../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';

/** One cabin and its sliding doors. There is an identical one in each area. */
export class ElevatorCabin {
  private leaves: { side: number; mesh: THREE.Mesh }[];
  private shaft: RAPIER.Collider;
  private indicators: Sign[];
  private isOpen = false;

  constructor(builder: Builder, readonly z: number, floorNames: string[]) {
    const steel = createMaterial({ color: 0x8d9296, metalness: 0.85, roughness: 0.38 });
    const upper = createMaterial({ color: 0x8c8168, roughness: 0.95 });
    const inside = createMaterial({ color: 0x5c4a38, roughness: 0.55, metalness: 0.2 });
    const lit = createMaterial({ color: 0xffd27a, emissive: 0xffb030, emissiveIntensity: 0.7 });

    builder.shell(10.2, 12.2, z - 1, z + 1, createPhotoMaterial('bathfloor', 1, 1, 0x6a605a));
    builder.threshold([0.2, 0.2, 1.4], [10.1, -0.1, z], steel);
    builder.wall([0.2, 2.7, 0.3], [10.1, 1.35, z - 0.85], upper);
    builder.wall([0.2, 2.7, 0.3], [10.1, 1.35, z + 0.85], upper);
    builder.wall([0.2, 0.45, 1.4], [10.1, 2.475, z], upper);
    builder.wall([0.2, 2.7, 2.2], [12.3, 1.35, z], inside);
    builder.wall([2, 2.7, 0.2], [11.2, 1.35, z - 1.1], inside);
    builder.wall([2, 2.7, 0.2], [11.2, 1.35, z + 1.1], inside);
    for (const side of [-0.97, 0.97]) builder.box([1.9, 0.05, 0.05], builder.brass, [11.2, 0.95, z + side]);
    for (const side of [-0.73, 0.73]) builder.box([0.24, 2.27, 0.06], steel, [10.1, 1.13, z + side]);
    // the two leaves slide into the wall
    this.leaves = [-1, 1].map((side) => ({ side, mesh: builder.box([0.05, 2.25, 0.7], steel, [10.1, 1.125, z + side * 0.35]) }));
    this.shaft = builder.solid([0.12, 2.3, 1.4], [10.1, 1.15, z]);
    builder.walls.add(this.shaft.handle);
    this.indicators = [
      new Sign(builder, 0.3, 0.16, [9.99, 2.45, z], -Math.PI / 2),
      new Sign(builder, 0.3, 0.16, [10.215, 2.45, z], Math.PI / 2),
    ];
    // call button outside, floor panel inside
    builder.box([0.015, 0.22, 0.1], builder.brass, [9.99, 1.15, z + 0.84]);
    builder.mesh(new THREE.SphereGeometry(0.022, 12, 8), lit, [9.975, 1.15, z + 0.84]);
    builder.box([0.3, 0.68, 0.015], builder.brass, [10.75, 1.31, z + 0.99]);
    // G at the bottom, then the floors in pairs, L on top (facing the panel, +x is on the left)
    floorNames.forEach((name, i) => {
      const x = 10.815 - (i % 2) * 0.13;
      new Sign(builder, 0.095, 0.095, [x, 1.055 + Math.floor(i / 2) * 0.125, z + 0.981], Math.PI).write(name, '#ffd27a');
    });
    builder.lights.add(0xdfe8ff, 2.2, 3.5, [11.2, 2.4, z]);
  }

  showFloor(name: string) {
    this.indicators.forEach((sign) => sign.write(name));
  }

  setOpen(isOpen: boolean) {
    this.isOpen = isOpen;
    this.shaft.setEnabled(!isOpen);
  }

  update(dt: number) {
    for (const { side, mesh } of this.leaves) {
      mesh.position.z = THREE.MathUtils.damp(mesh.position.z, this.z + side * (this.isOpen ? 1.05 : 0.35), 5, dt);
    }
  }
}
