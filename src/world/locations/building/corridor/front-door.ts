import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import { Sign } from '../../../props/sign';
import { SwingDoor } from '../../../props/swing-door';
import type { Builder } from '../../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';

/** Carol's front door. It only opens on her floor. */
export class FrontDoor implements Interactable {
  readonly position = new THREE.Vector3(3.2, 1.1, -12.3);
  /** False on the other floors, where the door belongs to a neighbour. */
  isHome = true;
  private door: SwingDoor;
  private plate: Sign;
  private viewer = new THREE.Vector3();

  constructor(builder: Builder) {
    const wood = createPhotoMaterial('floor', 0.5, 1, 0x7a5a44);
    // threshold and frame go through the wall
    builder.threshold([1, 0.2, 0.2], [3.2, -0.1, -12.3], wood);
    for (const x of [2.69, 3.71]) builder.box([0.07, 2.22, 0.28], builder.trim, [x, 1.11, -12.3]);
    builder.box([1.09, 0.07, 0.28], builder.trim, [3.2, 2.2, -12.3]);
    this.door = new SwingDoor(builder, [3.67, 0, -12.22], { size: [0.95, 2.2, 0.06], position: [3.2, 1.1, -12.22] }, -1.65, 4);
    const { hinge } = this.door;
    builder.box([0.95, 2.15, 0.05], wood, [-0.47, 1.075, 0], hinge);
    for (const z of [-0.03, 0.03]) {
      for (const y of [0.55, 1.5]) builder.box([0.66, 0.68, 0.012], wood, [-0.47, y, z], hinge);
      builder.mesh(new THREE.SphereGeometry(0.04, 12, 8), builder.brass, [-0.83, 1.02, z * 2.4], hinge);
    }
    this.plate = new Sign(builder, 0.2, 0.09, [-0.47, 1.75, -0.035], Math.PI, hinge);
    builder.box([0.8, 0.02, 0.45], createMaterial({ color: 0x3b2c1c, roughness: 1 }), [3.2, 0.012, -12.75]); // doormat
  }

  showFloor(floor: number, isHome: boolean) {
    this.plate.write(String(floor * 100 + 4));
    this.setHome(isHome);
  }

  setHome(isHome: boolean) {
    this.isHome = isHome;
    if (!isHome) this.door.slam();
  }

  /** Both faces of the doorway and, when open, also the leaf, which swung into the corridor. */
  points() {
    const doorway = [-12.18, -12.26].map((z) => new THREE.Vector3(3.2, 1.1, z));
    if (!this.door.isOpen) return doorway;
    return [...doorway, this.door.hinge.localToWorld(new THREE.Vector3(-0.6, 1.1, 0))];
  }

  prompt() {
    if (!this.isHome || (this.door.isOpen && this.isInDoorway())) return null;
    return this.door.isOpen ? 'Fechar a porta' : 'Abrir a porta';
  }

  private isInDoorway() {
    return Math.abs(this.viewer.z + 12.3) < 0.5 && Math.abs(this.viewer.x - 3.2) < 0.7;
  }

  use() {
    this.door.setOpen(!this.door.isOpen);
  }

  update(dt: number, viewer: THREE.Vector3) {
    this.viewer = viewer;
    this.door.update(dt);
  }
}
