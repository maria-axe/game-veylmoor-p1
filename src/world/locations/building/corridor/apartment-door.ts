import * as THREE from 'three';
import { Sign } from '../../../props/sign';
import type { Builder } from '../../../shared/builder';
import { createPhotoMaterial } from '../../../shared/materials';

/** A neighbour's door, or the stairs: always locked. */
export class ApartmentDoor {
  private plate?: Sign;

  constructor(builder: Builder, wood: THREE.Material, x: number, z: number, turn: number, private number?: number) {
    const door = builder.group([x, 0, z], turn); // the front of the door is the group's +z
    builder.box([0.95, 2.15, 0.05], wood, [0, 1.075, 0], door);
    for (const side of [-0.52, 0.52]) builder.box([0.09, 2.24, 0.08], builder.trim, [side, 1.12, 0], door);
    builder.box([1.13, 0.09, 0.08], builder.trim, [0, 2.2, 0], door);
    for (const y of [0.55, 1.5]) builder.box([0.66, 0.68, 0.012], wood, [0, y, 0.03], door);
    builder.mesh(new THREE.SphereGeometry(0.04, 12, 8), builder.brass, [0.34, 1.02, 0.06], door);
    builder.mesh(new THREE.SphereGeometry(0.014, 8, 6), builder.brass, [0, 1.55, 0.042], door);
    if (number !== undefined) this.plate = new Sign(builder, 0.2, 0.09, [0, 1.72, 0.04], 0, door);
  }

  static createWood() {
    return createPhotoMaterial('doorwood', 1, 1.6, 0xc8b8a8);
  }

  showFloor(floor: number) {
    if (this.number !== undefined) this.plate?.write(String(floor * 100 + this.number));
  }
}
