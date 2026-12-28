import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { floorHeight, groundHeight } from '../world/shared/ground';

/** Radius of the ball that feels for walls: thin, so door frames do not catch it. */
const RADIUS = 0.1;
/** Under the top of the doorways, so walking through one does not pull the camera in. */
const TOP = 2.05;
const SHOULDER = 0.3;
/**
 * Not closer than this, so it does not go into her head. With her back to a wall the camera ends up
 * inside it, not beyond it: a wall is not drawn from inside. Looking along the wall it may not, or it would see out.
 */
const CLOSEST = 0.4;
/** How much higher the camera sits when it is close, to look over her head. */
const RAISE = 0.4;
/** How quickly it follows her up and down: a step or a sill is climbed at once by her, and gently by the view. */
const CLIMB = 9;
/** Further than this at once, in metres, and she has been put somewhere else. */
const LEAP = 1.2;
/** Kept between it and what is over it. */
const HEADROOM = 0.12;
/** How nearly straight ahead counts as meant to be: about four degrees. */
const CENTRED = 0.07;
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
  private roof = 8; // how high it may be outside the car
  private trail = 1; // how much of the way back from the car is clear, from 0 to 1
  private isFresh = true; // a view that has just begun starts in its place, and does not fly there
  private held = 0; // time left before easing out
  /** The heights of her body and of the floor under her, as the view follows them. */
  private level = { body: 0, floor: 0 };

  /** Begins a view, looking a way. */
  start(heading: number, pitch: number) {
    this.yaw = heading;
    this.pitch = pitch;
    this.isFresh = true;
  }

  look(dx: number, dy: number) {
    this.yaw -= dx * 0.0025;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0025, -1.05, 0.22);
  }

  /** Turns the view part of the way to a heading it is all but on already; any other way it is left alone. */
  settle(heading: number, share: number) {
    const off = Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    if (Math.abs(off) < CENTRED) this.yaw += off * share;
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
    const roof = confine(wanted);
    // it ducks quickly under a roof and rises gently after it. Only that is eased: the mouse is obeyed at once,
    // or the camera went on rising by itself long after the hand had stopped
    this.roof = this.isFresh ? roof : THREE.MathUtils.damp(this.roof, roof, roof < this.roof ? 8 : 3, dt);
    const height = Math.min(THREE.MathUtils.clamp(3.7 - (this.pitch + 0.3) * 6, 2.4, 7), this.roof);
    const base = groundHeight(center.x, center.z);
    wanted.y = base + height;
    const from = center.clone().setY(base + 2.3);
    const line = wanted.clone().sub(from);
    const length = line.length();
    line.normalize();
    const hit = world.castRay(new RAPIER.Ray(from, line), length, false, undefined, undefined, undefined, undefined, (other) => {
      // posts and poles pass between it and the car: jumping in front of each was jarring
      const size = (other.shape as RAPIER.Cuboid).halfExtents;
      return other.handle !== ignore && walls.has(other.handle) && !(size && Math.max(size.x, size.z) < 0.4);
    });
    const room = hit ? Math.min(1, Math.max(2.5, hit.timeOfImpact - 0.2) / length) : 1;
    // in quickly by a wall, and gently out again
    this.trail = this.isFresh ? room : THREE.MathUtils.damp(this.trail, room, room < this.trail ? 14 : 2.5, dt);
    this.isFresh = false;
    camera.position.copy(from).addScaledVector(line, length * this.trail);
    const [lookX, lookZ] = [center.x + ahead.x * 4.5, center.z + ahead.z * 4.5];
    camera.lookAt(lookX, groundHeight(lookX, lookZ) + 0.6, lookZ);
    this.setNear(camera, 0.1);
  }

  private setNear(camera: THREE.PerspectiveCamera, near: number) {
    if (Math.abs(camera.near - near) <= 0.005) return;
    camera.near = near;
    camera.updateProjectionMatrix();
  }

  /** How far towards the corners of what the lens cuts off, near metres ahead, there is no wall: from 0 to 1. */
  private clearShare(camera: THREE.PerspectiveCamera, world: RAPIER.World, walls: Set<number>, near: number) {
    const high = near * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.1;
    let share = 1;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const corner = new THREE.Vector3(x * high * camera.aspect, y * high, -near).applyQuaternion(camera.quaternion);
      const hit = world.castRay(new RAPIER.Ray(camera.position, corner), 1, false, undefined, undefined, undefined, undefined, (other) => walls.has(other.handle));
      if (hit) share = Math.min(share, hit.timeOfImpact * 0.9);
    }
    return share;
  }

  /** Whether all the view looks away from a wall, from 0, when some of it runs along the wall, to 1. */
  private looksOff(camera: THREE.PerspectiveCamera, normal: RAPIER.Vector) {
    const high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let least = 1;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      least = Math.min(least, new THREE.Vector3(x * high * camera.aspect, y * high, -1).normalize().applyQuaternion(camera.quaternion).dot(normal));
    }
    return THREE.MathUtils.smoothstep(least, 0, 0.25);
  }

  /** Places the camera behind the target. */
  place(camera: THREE.PerspectiveCamera, world: RAPIER.World, target: THREE.Vector3, walls: Set<number>, dt: number) {
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // the floor she is on, with her body centre three quarters of a metre over it
    const floor = floorHeight(target.x, target.z, target.y - 0.75);
    const { level } = this;
    const isElsewhere = Math.abs(target.y - level.body) > LEAP;
    level.body = isElsewhere ? target.y : THREE.MathUtils.damp(level.body, target.y, CLIMB, dt);
    level.floor = isElsewhere ? floor : THREE.MathUtils.damp(level.floor, floor, CLIMB, dt);
    const head = new THREE.Vector3(target.x, level.body + 0.6, target.z);
    const ball = new RAPIER.Ball(RADIUS);
    const touch = (from: THREE.Vector3, direction: THREE.Vector3, distance: number, but?: number) =>
      world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, direction, ball, 0, distance, false, undefined, undefined, undefined, undefined, (other) => other.handle !== but && walls.has(other.handle));
    const free = (from: THREE.Vector3, direction: THREE.Vector3, distance: number) => {
      // starting against a wall does not count when moving away from it
      const hit = touch(from, direction, distance);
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
    const top = TOP + level.floor;
    const behind = free(head, direction, length);
    const shoulder = head.clone().addScaledVector(right, this.side * THREE.MathUtils.clamp(behind, 0.2, 1));
    const underCeiling = direction.y > 0 ? (top - shoulder.y) / direction.y : length;
    let room = free(shoulder, direction, Math.max(0, Math.min(length, underCeiling)));
    if (room < CLOSEST) {
      const wall = touch(shoulder, direction, CLOSEST);
      const next = wall ? touch(shoulder, direction, CLOSEST, wall.collider.handle) : null;
      const allowed = wall ? THREE.MathUtils.lerp(room, CLOSEST, this.looksOff(camera, wall.normal1)) : CLOSEST;
      room = Math.max(room, Math.min(allowed, next?.time_of_impact ?? CLOSEST));
    }

    if (room < this.reach) {
      this.reach = room;
      this.held = WAIT;
    } else if ((this.held -= dt) <= 0) {
      this.reach = THREE.MathUtils.damp(this.reach, room, 3, dt);
    }
    camera.position.copy(shoulder).addScaledVector(direction, this.reach);
    const closeness = THREE.MathUtils.clamp((1.4 - this.reach) / (1.4 - CLOSEST), 0, 1);
    // up to a sloping roof, and no further. A line and not a ball: against a wall, a ball is stopped by it in one frame and not in the next
    const over = world.castRayAndGetNormal(new RAPIER.Ray(camera.position, THREE.Object3D.DEFAULT_UP), RAISE + HEADROOM, false, undefined, undefined, undefined, undefined, (other) => walls.has(other.handle));
    // the top of a wall it is in, seen from inside, is no ceiling
    const overhead = over && over.normal.y < 0 ? over.timeOfImpact : Infinity;
    // at once with the distance, which is eased already
    camera.position.y += Math.min(RAISE * closeness, overhead - HEADROOM, top + 0.1 - camera.position.y);
    // close up, what sits right against the lens (a picture, the edge of a shelf) is not drawn; but never
    // so far out that it would cut into a wall beside her, and show what is behind it
    const near = 0.05 + 0.23 * closeness;
    this.setNear(camera, Math.max(0.03, near * this.clearShare(camera, world, walls, near)));
  }
}
