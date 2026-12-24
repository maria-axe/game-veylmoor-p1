import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

/**
 * Over-the-shoulder camera. It goes from the head to the side first, then back, so it
 * does not pass through door frames. Snaps in at a wall and eases back out.
 */
export class FollowCamera {
  yaw = 0;
  private pitch = -0.15;
  private reach = 1.6; // current distance

  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0025;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0025, -0.6, 0.22);
  }

  /** Places the camera; returns false when it is so close that the model would cover the screen. */
  place(camera: THREE.PerspectiveCamera, world: RAPIER.World, target: THREE.Vector3, walls: Set<number>, dt: number) {
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const head = target.clone().add(new THREE.Vector3(0, 0.6, 0));
    const ball = new RAPIER.Ball(0.2);
    const free = (from: THREE.Vector3, direction: THREE.Vector3, distance: number) => {
      const hit = world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, direction, ball, 0, distance, true, undefined, undefined, undefined, undefined, (other) => walls.has(other.handle));
      return hit ? hit.time_of_impact : distance;
    };
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    const shoulder = head.clone().addScaledVector(right, free(head, right, 0.35));
    const back = new THREE.Vector3(0, 0.25, 1.6).applyQuaternion(camera.quaternion);
    const distance = back.length();
    const direction = back.normalize();
    const room = free(shoulder, direction, distance);
    this.reach = room < this.reach ? room : THREE.MathUtils.damp(this.reach, room, 4, dt);
    camera.position.copy(shoulder).addScaledVector(direction, this.reach);
    camera.position.y = Math.min(camera.position.y, 2.5); // below the ceiling
    return this.reach > 0.45;
  }
}
