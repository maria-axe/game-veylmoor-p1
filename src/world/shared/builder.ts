import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel } from './assets';
import { groundIt, shadeCorners } from './contact';
import { LightPool } from './light-pool';
import { createMaterial, createPhotoMaterial, createSteel } from './materials';
import { createRandom } from './random';

export type Vec3 = [number, number, number];

export interface Placement {
  x: number;
  z: number;
  /** Height of the base. */
  y?: number;
  turn?: number;
  scale?: number;
  solid?: boolean;
}

const BOOK_COLORS = [0x5a1f1a, 0x1f3040, 0x2f3b24, 0x6b4a22, 0x2a1d2e, 0x7a6a50, 0x161616, 0x8a3a20];

/** Tools shared by every place: shapes, walls, colliders, ready-made models and lights. */
/** Groups of what only the view stops at (a floor she is kept on by its height), and of all that stops her. */
const VIEW_ONLY = 0x0002;
export const STOPS_HER = (0xffff << 16) | (0xffff & ~VIEW_ONLY);

export class Builder {
  readonly lights: LightPool;
  /** Walls, doors and tall furniture push the camera; low things do not. */
  readonly walls = new Set<number>();
  /** Models still on their way. */
  readonly loading: Promise<unknown>[] = [];
  /** Every mirror, so they can be drawn once before the game starts. */
  readonly mirrors: THREE.Object3D[] = [];
  /** Told about each model when it arrives, and the things built on top of it. */
  onArrival?: (room: string, object: THREE.Object3D) => void;
  /** The room being built now. */
  room?: string;
  readonly random = createRandom(11);
  readonly trim = createMaterial({ color: 0x1f130c, roughness: 0.5 });
  readonly brass = createMaterial({ color: 0xb08d4a, metalness: 0.8, roughness: 0.35 });
  readonly steel = createSteel();
  readonly bookMaterials = BOOK_COLORS.map((color) => createMaterial({ color, roughness: 0.65 }));

  constructor(readonly scene: THREE.Scene, readonly world: RAPIER.World) {
    this.lights = new LightPool(scene);
  }

  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: Vec3, parent: THREE.Object3D = this.scene) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  box(size: Vec3, material: THREE.Material, position: Vec3, parent?: THREE.Object3D) {
    return this.mesh(new THREE.BoxGeometry(...size), material, position, parent);
  }

  roundedBox(size: Vec3, material: THREE.Material, position: Vec3, radius = 0.04, parent?: THREE.Object3D) {
    return this.mesh(new RoundedBoxGeometry(...size, 3, radius), material, position, parent);
  }

  cylinder(top: number, bottom: number, height: number, material: THREE.Material, position: Vec3, parent?: THREE.Object3D) {
    return this.mesh(new THREE.CylinderGeometry(top, bottom, height, 24), material, position, parent);
  }

  group(position: Vec3, turn = 0, parent: THREE.Object3D = this.scene) {
    const group = new THREE.Group();
    group.position.set(...position);
    group.rotation.y = turn;
    parent.add(group);
    return group;
  }

  /** An invisible box that nothing walks through. */
  solid(size: Vec3, position: Vec3) {
    const shape = RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...position);
    const collider = this.world.createCollider(shape);
    if (position[1] + size[1] / 2 > 1.6) this.walls.add(collider.handle);
    return collider;
  }

  /** An invisible box that holds the camera and lets her through. */
  viewStop(size: Vec3, position: Vec3) {
    const collider = this.solid(size, position);
    collider.setCollisionGroups((VIEW_ONLY << 16) | 0xffff);
    this.walls.add(collider.handle);
  }

  wall(size: Vec3, position: Vec3, material?: THREE.Material) {
    const length = Math.max(size[0], size[2]);
    const mesh = this.box(size, material ?? createPhotoMaterial('wall', length / 2, size[1] / 2, 0x9a948a), position);
    mesh.castShadow = false;
    mesh.userData.isStructure = true;
    this.walls.add(this.solid(size, position).handle);
  }

  /** A walkable floor from corner (x0, z0) to corner (x1, z1). */
  floor(x0: number, x1: number, z0: number, z1: number, material: THREE.Material) {
    const size: Vec3 = [x1 - x0, 0.2, z1 - z0];
    const centre: Vec3 = [(x0 + x1) / 2, -0.1, (z0 + z1) / 2];
    this.box(size, material, centre).userData.isStructure = true;
    this.solid(size, centre);
  }

  /** Floor and ceiling of an indoor room. */
  shell(x0: number, x1: number, z0: number, z1: number, material: THREE.Material) {
    this.floor(x0, x1, z0, z1, material);
    this.ceiling([x1 - x0, 0.1, z1 - z0], [(x0 + x1) / 2, 2.75, (z0 + z1) / 2]);
    shadeCorners(this.scene, [x0, x1], [0, 2.7], [z0, z1]).userData.isStructure = true;
  }

  ceiling(size: Vec3, position: Vec3) {
    const mesh = this.box(size, createMaterial({ color: 0x55504a }), position);
    mesh.castShadow = false;
    mesh.userData.isStructure = true;
  }

  /** The piece of floor under a doorway. */
  threshold(size: Vec3, position: Vec3, material: THREE.Material = createPhotoMaterial('floor', 0.5, 0.5, 0xa89080)) {
    this.box(size, material, position).userData.isStructure = true;
    this.solid(size, position);
  }

  /** Skirting board and cornice along a stretch of wall. */
  skirting(x0: number, x1: number, z0: number, z1: number) {
    const size: Vec3 = [Math.max(x1 - x0, 0.03), 0.12, Math.max(z1 - z0, 0.03)];
    for (const y of [0.06, 2.66]) this.box(size, this.trim, [(x0 + x1) / 2, y, (z0 + z1) / 2]);
  }

  /** Places a model by its centre and base, whatever the origin of the file. */
  place(name: string, { x, z, y = 0, turn = 0, scale = 1, solid = false }: Placement) {
    const { room } = this;
    const promise = loadModel(name).then((object) => {
      object.rotation.y = turn;
      object.scale.setScalar(scale);
      const bounds = new THREE.Box3().setFromObject(object);
      const center = bounds.getCenter(new THREE.Vector3());
      object.position.set(x - center.x, y - bounds.min.y, z - center.z);
      this.scene.add(object);
      object.updateMatrixWorld(true);
      if (y === 0) groundIt(object);
      if (room) this.onArrival?.(room, object);
      if (solid) {
        const size = bounds.getSize(new THREE.Vector3());
        this.solid([size.x, size.y, size.z], [x, y + size.y / 2, z]);
      }
      return object;
    });
    this.loading.push(promise);
    return promise;
  }

  /** Places things on top of another model once it arrives. */
  placeOn(base: Promise<THREE.Object3D>, then: (top: number, base: THREE.Object3D) => void) {
    const { room } = this;
    this.loading.push(base.then((object) => this.build(room, () => then(new THREE.Box3().setFromObject(object).max.y, object))));
  }

  /** Runs a piece of building and reports what it added to the scene as part of the room. */
  build<T>(room: string | undefined, make: () => T): T {
    const before = new Set(this.scene.children);
    const outer = this.room;
    this.room = room;
    const made = make();
    this.room = outer;
    if (room) for (const object of this.scene.children.filter((child) => !before.has(child))) this.onArrival?.(room, object);
    return made;
  }

  /** A row of books of different sizes, some leaning; one mesh per colour. */
  bookRow(x: number, y: number, z: number, width: number, maxHeight: number, turn = 0) {
    const { random } = this;
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const add = (material: THREE.Material, geometry: THREE.BufferGeometry) => parts.set(material, [...(parts.get(material) ?? []), geometry]);
    let at = -width / 2;
    while (at < width / 2 - 0.05) {
      if (random() < 0.08) at += 0.08 + random() * 0.1; // gap
      const thick = 0.022 + random() * 0.035;
      const height = maxHeight * (0.6 + random() * 0.38);
      const depth = 0.13 + random() * 0.05;
      const lean = random() < 0.07 ? 0.25 : 0;
      if (lean) at += height * 0.12;
      // never beyond the end of the row: something may stand there
      if (at + thick + (lean ? height * 0.13 : 0) > width / 2) break;
      const settle = (geometry: THREE.BufferGeometry) =>
        geometry.rotateZ(lean).translate(at + thick / 2, y + height / 2, (random() - 0.5) * 0.02).rotateY(turn).translate(x, 0, z);
      add(this.bookMaterials[Math.floor(random() * this.bookMaterials.length)], settle(new THREE.BoxGeometry(thick, height, depth)));
      add(this.brass, settle(new THREE.BoxGeometry(thick + 0.001, 0.012, 0.002).translate(0, -height * 0.22, depth / 2))); // spine band
      at += thick + 0.003;
    }
    for (const [material, geometries] of parts) this.mesh(mergeGeometries(geometries), material, [0, 0, 0]);
  }

  /** Finds the shelves of a model with a ray from above. */
  shelfHeights(object: THREE.Object3D, x: number, z: number) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    const normal = new THREE.Vector3();
    const heights: number[] = [];
    for (const hit of ray.intersectObject(object, true)) {
      normal.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld);
      const y = hit.point.y;
      if (normal.y > 0.8 && y > 0.05 && y < 1.9 && heights.every((other) => Math.abs(other - y) > 0.2)) heights.push(y);
    }
    return heights.sort((a, b) => a - b);
  }
}
