import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Parts every car shares. */
export const createCarMaterials = () => ({
  glass: createMaterial({ color: 0x0b1016, metalness: 0.8, roughness: 0.08 }),
  tyre: createMaterial({ color: 0x0d0d0e, roughness: 0.9 }),
  rim: createMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 }),
  headlight: createMaterial({ color: 0xeef2ff, emissive: 0x555a66 }),
  taillight: createMaterial({ color: 0x8a0f0f, emissive: 0x3a0202 }),
  grille: createMaterial({ color: 0x141518, roughness: 0.6 }),
  plate: createMaterial({ color: 0xc9c4ae, roughness: 0.8 }),
});

/** A parked car built from shapes, drawn facing +x; "turn" parks it. */
export class Car {
  private group: THREE.Group;

  constructor(private builder: Builder, x: number, z: number, turn: number, color: number, materials: ReturnType<typeof createCarMaterials>) {
    const { glass, tyre, rim, headlight, taillight, grille, plate } = materials;
    this.group = builder.group([x, 0, z], turn);
    const body = createMaterial({ color, metalness: 0.65, roughness: 0.28 });
    this.extrude([[-2, 0.34], [2, 0.34], [2.05, 0.62], [1.85, 0.78], [0.85, 0.9], [-1.45, 0.92], [-2.02, 0.84]], 1.52, body);
    this.extrude([[0.82, 0.93], [0.2, 1.38], [-0.9, 1.4], [-1.45, 0.95]], 1.34, glass);
    builder.roundedBox([1.12, 0.07, 1.48], body, [-0.37, 1.43, 0], 0.03, this.group);
    for (const side of [-0.73, 0.73]) builder.box([0.09, 0.5, 0.04], body, [-0.33, 1.17, side], this.group);
    for (const wx of [-1.3, 1.32]) {
      for (const wz of [-0.77, 0.77]) {
        builder.cylinder(0.33, 0.33, 0.24, tyre, [wx, 0.33, wz], this.group).rotation.x = Math.PI / 2;
        builder.cylinder(0.19, 0.19, 0.25, rim, [wx, 0.33, wz], this.group).rotation.x = Math.PI / 2;
      }
    }
    for (const wz of [-0.55, 0.55]) {
      builder.roundedBox([0.06, 0.12, 0.34], headlight, [2.08, 0.63, wz], 0.02, this.group);
      builder.roundedBox([0.06, 0.12, 0.3], taillight, [-2.08, 0.72, wz], 0.02, this.group);
      builder.roundedBox([0.12, 0.09, 0.14], body, [0.7, 0.98, wz * 1.62], 0.03, this.group); // wing mirror
    }
    builder.roundedBox([0.05, 0.14, 0.6], grille, [2.09, 0.46, 0], 0.02, this.group);
    for (const end of [-2.1, 2.11]) builder.box([0.02, 0.11, 0.36], plate, [end, end > 0 ? 0.34 : 0.55, 0], this.group);
    builder.solid([1.9, 1.5, 4.4], [x, 0.75, z]);
  }

  /** A side outline given thickness. */
  private extrude(points: [number, number][], width: number, material: THREE.Material) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 });
    this.builder.mesh(geometry.translate(0, 0, -width / 2), material, [0, 0, 0], this.group);
  }
}
