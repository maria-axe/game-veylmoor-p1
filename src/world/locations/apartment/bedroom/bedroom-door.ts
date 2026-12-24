import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import { SwingDoor } from '../../../props/swing-door';
import type { Builder } from '../../../shared/builder';
import { createPhotoMaterial } from '../../../shared/materials';

/** Opens once, towards the hallway. */
export class BedroomDoor implements Interactable {
  readonly position = new THREE.Vector3(0.6, 1.1, -2.6);
  private door: SwingDoor;

  constructor(private builder: Builder) {
    const frame = [-0.04, 1.24].map((x) => builder.box([0.08, 2.24, 0.26], builder.trim, [x, 1.12, -2.6]));
    frame.push(builder.box([1.36, 0.08, 0.26], builder.trim, [0.6, 2.22, -2.6]));
    // seen from both sides
    for (const piece of frame) piece.userData.isStructure = true;
    this.door = new SwingDoor(builder, [0, 0, -2.6], { size: [1.2, 2.2, 0.08], position: [0.6, 1.1, -2.6] }, 1.6, 2);
    const wood = createPhotoMaterial('floor', 0.5, 1, 0x6a5040);
    const { hinge } = this.door;
    builder.box([1.2, 2.18, 0.07], wood, [0.6, 1.09, 0], hinge);
    for (const y of [0.55, 1.55]) builder.box([0.85, 0.75, 0.02], wood, [0.6, y, 0.045], hinge);
    builder.mesh(new THREE.SphereGeometry(0.045, 16, 12), builder.brass, [1.07, 1.05, 0.09], hinge);
  }

  get isOpen() {
    return this.door.isOpen;
  }

  prompt() {
    return this.door.isOpen ? null : 'Abrir porta';
  }

  use() {
    this.door.setOpen(true);
    // the open leaf stands in the hallway and cannot be walked through either
    this.builder.walls.add(this.builder.solid([0.08, 2.2, 1.2], [-0.02, 1.1, -3.2]).handle);
  }

  update(dt: number) {
    this.door.update(dt);
  }
}
