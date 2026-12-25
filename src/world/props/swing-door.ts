import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { playHouseDoor } from '../../audio/street-sounds';
import type { Builder, Vec3 } from '../shared/builder';

/** A door on hinges with its collider. Put the leaf meshes inside "hinge". */
export class SwingDoor {
  readonly hinge: THREE.Group;
  isOpen = false;
  private collider: RAPIER.Collider;

  constructor(builder: Builder, hingeAt: Vec3, closed: { size: Vec3; position: Vec3 }, private openAngle: number, private speed: number) {
    this.hinge = builder.group(hingeAt);
    this.hinge.userData.isStructure = true;
    this.collider = builder.solid(closed.size, closed.position);
    builder.walls.add(this.collider.handle);
  }

  setOpen(isOpen: boolean) {
    if (isOpen !== this.isOpen) playHouseDoor(isOpen);
    this.shut(isOpen);
  }

  /** Opens or shuts without a sound. */
  private shut(isOpen: boolean) {
    this.isOpen = isOpen;
    this.collider.setEnabled(!isOpen);
  }

  /** Shuts at once, without animation. */
  slam() {
    this.shut(false);
    this.hinge.rotation.y = 0;
  }

  update(dt: number) {
    this.hinge.rotation.y = THREE.MathUtils.damp(this.hinge.rotation.y, this.isOpen ? this.openAngle : 0, this.speed, dt);
  }
}
