import * as THREE from 'three';
import { mergeStatic } from './merge-static';

/** Floor area of a room, walls included. */
export interface RoomArea {
  name: string;
  x: [number, number];
  z: [number, number];
}

/** An opening between two rooms, as a box as deep as the wall. */
export interface Doorway {
  between: [string, string];
  x: [number, number];
  y: [number, number];
  z: [number, number];
  /** Missing when there is no door to close. */
  isOpen?: () => boolean;
}

/** Part of the screen, from -1 to 1. */
type Window = [left: number, bottom: number, right: number, top: number];

const SCREEN: Window = [-1, -1, 1, 1];

/** The part of the window covered by the points, or null when none of it is. */
function cover(points: THREE.Vector3[], view: THREE.Matrix4, window: Window): Window | null {
  const p = new THREE.Vector4();
  let [left, bottom, right, top] = [Infinity, Infinity, -Infinity, -Infinity];
  let behind = 0;
  for (const point of points) {
    p.set(point.x, point.y, point.z, 1).applyMatrix4(view);
    if (p.w < 0.05) {
      behind++;
      continue;
    }
    left = Math.min(left, p.x / p.w);
    right = Math.max(right, p.x / p.w);
    bottom = Math.min(bottom, p.y / p.w);
    top = Math.max(top, p.y / p.w);
  }
  if (behind === points.length) return null;
  // partly behind the eye: the projection is not reliable, so keep the whole window
  if (behind) return window;
  const part: Window = [Math.max(left, window[0]), Math.max(bottom, window[1]), Math.min(right, window[2]), Math.min(top, window[3])];
  return part[0] < part[2] && part[1] < part[3] ? part : null;
}

export function corners([x0, x1]: [number, number], [y0, y1]: [number, number], [z0, z1]: [number, number]) {
  return [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => new THREE.Vector3(x, y, z))));
}

/** Whether any of what the points span is on the screen. */
export function isOnScreen(points: THREE.Vector3[], camera: THREE.PerspectiveCamera) {
  camera.updateMatrixWorld();
  const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return cover(points, view, SCREEN) !== null;
}

/** Turns a view into what is seen of it in a mirror. */
function reflection(mirror: THREE.Object3D) {
  const n = new THREE.Vector3(0, 0, 1).transformDirection(mirror.matrixWorld);
  const d = 2 * n.dot(new THREE.Vector3().setFromMatrixPosition(mirror.matrixWorld));
  return new THREE.Matrix4().set(
    1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, d * n.x,
    -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, d * n.y,
    -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, d * n.z,
    0, 0, 0, 1,
  );
}

/**
 * Draws only the contents of the rooms that show on screen, directly, through a doorway or
 * in a mirror. Walls, floors, ceilings and doors are never hidden.
 */
export class RoomVisibility {
  private groups = new Map<string, THREE.Group>();
  private openings: { doorway: Doorway; points: THREE.Vector3[] }[];

  constructor(scene: THREE.Scene, private areas: RoomArea[], doorways: Doorway[], private mirrors: THREE.Object3D[]) {
    for (const { name } of areas) {
      const group = new THREE.Group();
      group.name = name;
      scene.add(group);
      this.groups.set(name, group);
    }
    this.openings = doorways.map((doorway) => ({ doorway, points: corners(doorway.x, doorway.y, doorway.z) }));
  }

  /** Puts an object in a room. Lights stay outside: their number must not change. */
  add(room: string, object: THREE.Object3D) {
    if (object.userData.isStructure) return;
    let hasLight = false;
    object.traverse((child) => (hasLight ||= (child as THREE.Light).isLight === true));
    if (!hasLight) this.groups.get(room)?.add(object);
  }

  /** Call once everything has arrived. */
  merge() {
    this.groups.forEach(mergeStatic);
  }

  /** Call after the camera is placed and before drawing. */
  update(camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld();
    const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const eye = camera.position;
    const here = this.areas.filter(({ x, z }) => eye.x >= x[0] && eye.x <= x[1] && eye.z >= z[0] && eye.z <= z[1]);
    const seen = new Set<string>();
    for (const { name } of here) this.look(name, view, SCREEN, seen, []);
    // a mirror on screen shows its own room and what its doorways let through
    for (const mirror of this.mirrors) {
      const room = mirror.parent?.name;
      if (!mirror.visible || !room || !seen.has(room)) continue;
      const { width, height } = (mirror as THREE.Mesh<THREE.PlaneGeometry>).geometry.parameters;
      const glass = corners([-width / 2, width / 2], [-height / 2, height / 2], [0, 0]).map((p) => p.applyMatrix4(mirror.matrixWorld));
      const window = cover(glass, view, SCREEN);
      if (window) this.look(room, view.clone().multiply(reflection(mirror)), window, seen, []);
    }
    // outside these rooms (corridor, rooftop, garage) everything is drawn
    for (const [name, group] of this.groups) group.visible = !here.length || seen.has(name);
  }

  private look(room: string, view: THREE.Matrix4, window: Window, seen: Set<string>, path: string[]) {
    seen.add(room);
    for (const { doorway, points } of this.openings) {
      const next = doorway.between[0] === room ? doorway.between[1] : doorway.between[1] === room ? doorway.between[0] : null;
      if (!next || path.includes(next) || doorway.isOpen?.() === false) continue;
      const part = cover(points, view, window);
      if (part) this.look(next, view, part, seen, [...path, room]);
    }
  }
}
