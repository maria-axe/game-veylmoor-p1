import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { floorHeight, groundHeight } from '../world/shared/ground';

/** Radius of the ball that feels for walls: thin, so door frames do not catch it. */
const RADIUS = 0.1;
/** Under the top of the doorways, so walking through one does not pull the camera in. */
const TOP = 2.05;
const SHOULDER = 0.3;
/**
 * Never closer than this, so it never goes into her head. With her back to a wall the
 * camera ends up inside it (and a wall is not drawn from inside), not beyond it.
 */
const CLOSEST = 0.4;
/** How much higher the camera sits when it is close, to look over her head. */
const RAISE = 0.4;
/** Seconds to wait before easing back out, so a passing edge does not make it pump. */
const WAIT = 0.35;

/**
 * Over-the-shoulder camera. It goes from the head to the side first, then back, so it
 * does not pass through door frames. Against a wall it comes closer at once and eases
 * back out. Only the mouse tilts it.
 */
export class FollowCamera {
  yaw = 0;
  pitch = -0.15;
  private reach = 1.6; // current distance
  private side = SHOULDER; // current shoulder offset
  private height = 2.8; // of the camera outside the car
  private trail = 8; // how far behind the car it is
  private held = 0; // time left before easing out

  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0025;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0025, -1.05, 0.22);
  }

  /** Turns the view part of the way to a heading and a tilt. */
  ease(heading: number, pitch: number, share: number) {
    this.yaw += Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw)) * share;
    this.pitch += (pitch - this.pitch) * share;
  }

  /** Keeps the view within limit radians of a heading. */
  keepNear(heading: number, limit: number) {
    const off = Math.atan2(Math.sin(this.yaw - heading), Math.cos(this.yaw - heading));
    this.yaw = heading + THREE.MathUtils.clamp(off, -limit, limit);
  }

  /** Through her eyes: looking around from a spot. */
  placeInside(camera: THREE.PerspectiveCamera, eye: THREE.Vector3) {
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    camera.position.copy(eye);
    this.setNear(camera, 0.06);
  }

  /**
   * High behind the car, looking over its roof at the road ahead; the mouse circles it and
   * raises or lowers. ignore is the car itself, confine holds the camera in the room and gives its height there.
   */
  placeAround(camera: THREE.PerspectiveCamera, world: RAPIER.World, center: THREE.Vector3, walls: Set<number>, ignore: number, confine: (wanted: THREE.Vector3) => number, dt: number) {
    const ahead = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const wanted = center.clone().addScaledVector(ahead, -7);
    // the roof over the camera, not over the car, decides: it trails far behind
    const height = Math.min(THREE.MathUtils.clamp(3.7 - (this.pitch + 0.3) * 6, 2.4, 7), confine(wanted));
    // it ducks quickly under a roof and rises gently after it
    this.height = THREE.MathUtils.damp(this.height, height, height < this.height ? 8 : 3, dt);
    const base = groundHeight(center.x, center.z);
    wanted.y = base + this.height;
    const from = center.clone().setY(base + 2.3);
    const line = wanted.clone().sub(from);
    const length = line.length();
    line.normalize();
    const hit = world.castRay(new RAPIER.Ray(from, line), length, false, undefined, undefined, undefined, undefined, (other) => {
      // posts and poles pass between it and the car: jumping in front of each was jarring
      const size = (other.shape as RAPIER.Cuboid).halfExtents;
      return other.handle !== ignore && walls.has(other.handle) && !(size && Math.max(size.x, size.z) < 0.4);
    });
    const room = hit ? Math.min(length, Math.max(2.5, hit.timeOfImpact - 0.2)) : length;
    // in quickly by a wall, and gently out again
    this.trail = THREE.MathUtils.damp(this.trail, room, room < this.trail ? 14 : 2.5, dt);
    camera.position.copy(from).addScaledVector(line, Math.min(this.trail, length));
    const [lookX, lookZ] = [center.x + ahead.x * 4.5, center.z + ahead.z * 4.5];
    camera.lookAt(lookX, groundHeight(lookX, lookZ) + 0.6, lookZ);
    this.setNear(camera, 0.1);
  }

  private setNear(camera: THREE.PerspectiveCamera, near: number) {
    if (Math.abs(camera.near - near) <= 0.005) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }

  /** Places the camera behind the target. */
  place(camera: THREE.PerspectiveCamera, world: RAPIER.World, target: THREE.Vector3, walls: Set<number>, dt: number) {
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const head = target.clone().add(new THREE.Vector3(0, 0.6, 0));
    const ball = new RAPIER.Ball(RADIUS);
    const free = (from: THREE.Vector3, direction: THREE.Vector3, distance: number) => {
      // starting against a wall does not count when moving away from it
      const hit = world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, direction, ball, 0, distance, false, undefined, undefined, undefined, undefined, (other) => walls.has(other.handle));
      return hit ? hit.time_of_impact : distance;
    };
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    const side = free(head, right, SHOULDER);
    this.side = side < this.side ? side : THREE.MathUtils.damp(this.side, side, 3, dt);
    const back = new THREE.Vector3(0, 0.25, 1.6).applyQuaternion(camera.quaternion);
    const length = back.length();
    const direction = back.normalize();
    // close up she is kept nearer the middle of the screen. This is measured from the head:
    // taken from the camera's own distance, it fed back into it and pumped by door frames
    // the floor she is on, with her body centre three quarters of a metre over it
    const top = TOP + floorHeight(target.x, target.z, target.y - 0.75);
    const behind = free(head, direction, length);
    const shoulder = head.clone().addScaledVector(right, this.side * THREE.MathUtils.clamp(behind, 0.2, 1));
    const underCeiling = direction.y > 0 ? (top - shoulder.y) / direction.y : length;
    const room = Math.max(CLOSEST, free(shoulder, direction, Math.max(0, Math.min(length, underCeiling))));

    if (room < this.reach) {
      this.reach = room;
      this.held = WAIT;
    } else if ((this.held -= dt) <= 0) {
      this.reach = THREE.MathUtils.damp(this.reach, room, 3, dt);
    }
    camera.position.copy(shoulder).addScaledVector(direction, this.reach);
    const closeness = THREE.MathUtils.clamp((1.4 - this.reach) / (1.4 - CLOSEST), 0, 1);
    camera.position.y = Math.min(camera.position.y + RAISE * closeness, top + 0.1);
    // close up, what sits right against the lens (a picture, the edge of a shelf) is not drawn
    const near = 0.05 + 0.23 * closeness;
    this.setNear(camera, near);
  }
}
