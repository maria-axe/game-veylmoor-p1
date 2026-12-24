import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial } from '../../../shared/materials';
import { Car, createCarMaterials } from './car';

/** Garage. The elevator door is at x = 10, z = doorZ. */
export class Garage extends Location {
  constructor(builder: Builder, private z: number) {
    super(builder);
    this.buildStructure();
    this.parkCars();
    this.buildLights();
  }

  private buildStructure() {
    const { builder, z } = this;
    const concrete = createMaterial({ color: 0x6d6b67, roughness: 0.95 });
    const paint = createMaterial({ color: 0xc9c4ae, roughness: 0.8 });
    const yellow = createMaterial({ color: 0xb8901c, roughness: 0.7 });
    builder.floor(-8, 10, z - 7, z + 7, createMaterial({ color: 0x3a3a3c, roughness: 0.75 }));
    builder.box([18, 0.1, 14], concrete, [1, 2.75, z]).castShadow = false;
    builder.wall([18, 2.7, 0.2], [1, 1.35, z - 7.1], concrete);
    builder.wall([18, 2.7, 0.2], [1, 1.35, z + 7.1], concrete);
    builder.wall([0.2, 2.7, 14], [-8.1, 1.35, z], concrete);
    for (const side of [-1, 1]) builder.wall([0.2, 2.7, 5.6], [10.1, 1.35, z + side * 4.2], concrete);
    // ramp gate, shut
    const gate = createMaterial({ color: 0x4a4f55, metalness: 0.6, roughness: 0.5 });
    for (let y = 0.1; y < 2.4; y += 0.16) builder.box([0.04, 0.14, 3.6], gate, [-7.97, y, z]);
    // pillars with a yellow band
    for (const x of [-4.6, 1, 5.4]) {
      for (const pz of [z - 2, z + 2]) {
        builder.wall([0.35, 2.7, 0.35], [x, 1.35, pz], concrete);
        builder.box([0.37, 0.5, 0.37], yellow, [x, 0.8, pz]);
      }
    }
    // parking spaces
    for (const side of [-1, 1]) {
      for (let x = -7.4; x <= 4; x += 2.8) builder.box([0.09, 0.006, 4.4], paint, [x, 0.004, z + side * 4.7]);
    }
  }

  private parkCars() {
    const { builder, z } = this;
    const materials = createCarMaterials();
    [0x7a1016, 0x1c2f55, 0xb9bcc0, 0x18191c].forEach((color, i) => new Car(builder, -6 + i * 2.8, z - 4.7, -Math.PI / 2, color, materials));
    // front row: the second space stays free for Carol's motorbike
    for (const [x, color] of [[-6, 0x2f4a38], [-0.4, 0xd8d5cc], [2.4, 0x4a4d55]]) new Car(builder, x, z + 4.7, Math.PI / 2, color, materials);
  }

  private buildLights() {
    const { builder, z } = this;
    const tube = createMaterial({ color: 0xe8f0ff, emissive: 0xc8d8ff, emissiveIntensity: 1 });
    for (const [x, offset] of [[-5.5, 0], [-1.5, 0], [3, 0], [7.5, 0], [-3, -4.5], [1, 4.5]]) {
      builder.box([1.2, 0.05, 0.14], tube, [x, 2.68, z + offset]).castShadow = false;
      builder.lights.add(0xc4d4ff, 3, 7.5, [x, 2.4, z + offset]);
    }
  }
}
