import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import { SwingDoor } from '../../../props/swing-door';
import type { Builder } from '../../../shared/builder';
import { createPhotoMaterial } from '../../../shared/materials';

/** Where it hangs, and its knob on the leaf, from the hinge. */
const HINGE_Z = -2.6;
const KNOB = new THREE.Vector3(1.07, 1.05, 0.09);
const UP = new THREE.Vector3(0, 1, 0);

/** Where the knob on her side is with the leaf so far open. */
export const bedroomKnob = (angle: number, into = new THREE.Vector3()) => into.copy(KNOB).applyAxisAngle(UP, angle).setZ(HINGE_Z - KNOB.x * Math.sin(angle) + KNOB.z * Math.cos(angle));

/** Opens towards the hallway. */
export class BedroomDoor implements Interactable {
  readonly position = new THREE.Vector3(0.6, 1.1, -2.6);
  private door: SwingDoor;
  /** The open leaf stands in the hallway and cannot be walked through either. */
  private leaf: RAPIER.Collider;
  private viewer = new THREE.Vector3();

  constructor(builder: Builder) {
    const frame = [-0.04, 1.24].map((x) => builder.box([0.08, 2.24, 0.26], builder.trim, [x, 1.12, -2.6]));
    frame.push(builder.box([1.36, 0.08, 0.26], builder.trim, [0.6, 2.22, -2.6]));
    // seen from both sides
    for (const piece of frame) piece.userData.isStructure = true;
    this.door = new SwingDoor(builder, [0, 0, -2.6], { size: [1.2, 2.2, 0.08], position: [0.6, 1.1, -2.6] }, 1.6, 2);
    const wood = createPhotoMaterial('doorwood', 1, 1.6);
    const { hinge } = this.door;
    builder.box([1.2, 2.18, 0.07], wood, [0.6, 1.09, 0], hinge);
    for (const y of [0.55, 1.55]) builder.box([0.85, 0.75, 0.02], wood, [0.6, y, 0.045], hinge);
    builder.mesh(new THREE.SphereGeometry(0.045, 16, 12), builder.brass, KNOB.toArray(), hinge);
    this.leaf = builder.solid([0.08, 2.2, 1.2], [-0.02, 1.1, -3.2]);
    this.leaf.setEnabled(false);
    builder.walls.add(this.leaf.handle);
  }

  get isOpenNow() {
    return this.door.isOpen;
  }

  /** Still true while the leaf swings shut, so the hallway does not vanish behind it. */
  get isOpen() {
    return this.door.isOpen || this.door.hinge.rotation.y > 0.02;
  }

  /** Both faces of the doorway and, when open, also of the leaf. */
  points() {
    const doorway = [-2.55, -2.65].map((z) => new THREE.Vector3(0.6, 1.1, z));
    if (!this.door.isOpen) return doorway;
    return [...doorway, ...[-0.07, 0.03].map((x) => new THREE.Vector3(x, 1.1, -3.2))];
  }

  prompt() {
    if (this.door.isOpen && this.isInDoorway()) return null;
    return this.door.isOpen ? 'Fechar porta' : 'Abrir porta';
  }

  use() {
    this.door.setOpen(!this.door.isOpen);
    this.leaf.setEnabled(this.door.isOpen);
  }

  /** Holds the leaf just so far open, without a sound: for who pushes it by hand in the film. */
  pose(angle: number) {
    this.door.isOpen = angle > 0;
    this.door.hinge.rotation.y = angle;
  }

  update(dt: number, viewer: THREE.Vector3) {
    this.viewer = viewer;
    this.door.update(dt);
  }

  private isInDoorway() {
    return Math.abs(this.viewer.z + 2.6) < 0.4 && Math.abs(this.viewer.x - 0.6) < 0.7;
  }
}
