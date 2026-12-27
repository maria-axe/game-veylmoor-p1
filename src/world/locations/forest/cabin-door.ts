import * as THREE from 'three';
import type { Interactable } from '../../../core/interaction';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from '../../shared/builder';

/** Where a door of the cabin is, in a wall that faces x. */
interface Doorway {
  /** The wall along x, the middle of the doorway along z, and the floor before it. */
  x: number;
  z: number;
  floor: number;
  /** Half its width, and its height. */
  half: number;
  height: number;
  /** How far the leaf turns about its hinge, on the side of the lower z. */
  swung: number;
  /** Where she stands clear of it, from the middle of the doorway, on the side it swings to. */
  clear: [number, number];
  /** Heard when it opens or shuts. */
  play: (isOpening: boolean) => void;
}

/** How far to the other side she steps out of the doorway. */
const STEP = 0.75;
/** Room her body takes up about her middle, with a little to spare. */
const BODY = 0.33;

/** A door that swings on its hinge, opened and shut from either side. Put the leaf into the hinge, along z from 0. */
export class CabinDoor implements Interactable {
  readonly position: THREE.Vector3;
  isOpen = false;
  /** How far it is open, from 0 to 1. */
  swing = 0;
  private along: THREE.Vector2;
  private shut: RAPIER.Collider;
  /** The leaf where it stands when open. */
  private leaf: RAPIER.Collider;
  private isLeafSolid = false;
  private viewer = new THREE.Vector3();
  private spots = Array.from({ length: 4 }, () => new THREE.Vector3());

  /** solid: makes an invisible box, its height told as the group of the cabin has it, lift under what the world has. */
  constructor(private hinge: THREE.Object3D, private way: Doorway, lift: number, solid: (size: Vec3, position: Vec3, isWall?: boolean) => RAPIER.Collider) {
    const { x, z, floor, half, height, swung } = way;
    this.position = new THREE.Vector3(x, floor + 1.1, z);
    this.along = new THREE.Vector2(Math.sin(swung), Math.cos(swung));
    const middle = floor - lift + height / 2;
    this.shut = solid([0.2, height, half * 2], [x, middle, z], true);
    this.leaf = solid([0.12, height, half * 2 - 0.06], [x + this.along.x * half, middle, z - half + this.along.y * half]);
    this.leaf.setRotation({ x: 0, y: Math.sin(swung / 2), z: 0, w: Math.cos(swung / 2) });
    this.leaf.setEnabled(false);
  }

  /** The side of the wall it swings to. */
  private get side() {
    return Math.sign(this.along.x);
  }

  /** She is on this storey. */
  private get isNear() {
    return Math.abs(this.viewer.y - 0.75 - this.way.floor) < 1;
  }

  /** Where she stands in the doorway, it cannot shut. */
  private get isInWay() {
    const { x, z, half } = this.way;
    return this.isNear && Math.abs(this.viewer.x - x) < 0.55 && Math.abs(this.viewer.z - z) < half + 0.3;
  }

  /** All across the doorway, just before it on her side, and on the leaf where that has swung to. */
  points() {
    const { x, z, half } = this.way;
    const { y } = this.position;
    const side = this.viewer.x < x ? -1 : 1;
    [-0.6, 0, 0.6].forEach((share, i) => this.spots[i].set(x + side * 0.12, y, z + share * half));
    if (this.isOpen) this.spots[3].set(x + this.along.x * half * 1.4, y, z - half + this.along.y * half * 1.4);
    else this.spots[3].copy(this.spots[1]);
    return this.spots;
  }

  /** Out of the doorway and of the way of the leaf. */
  standAt() {
    const { x, z, half, clear } = this.way;
    const isOnItsSide = (this.viewer.x - x) * this.side > 0;
    const isSwept = isOnItsSide && Math.hypot(this.viewer.x - x, this.viewer.z - (z - half)) < half * 2 + BODY;
    if (!isSwept && !this.isInWay) return null;
    const [aside, at] = isOnItsSide ? clear : [-this.side * STEP, 0];
    return new THREE.Vector3(x + aside, this.viewer.y, z + at);
  }

  prompt() {
    return !this.isNear ? null : this.isOpen ? 'Fechar a porta' : 'Abrir a porta';
  }

  use() {
    // something kept her from stepping out of it
    if (this.isOpen && this.isInWay) return;
    this.isOpen = !this.isOpen;
    this.shut.setEnabled(!this.isOpen);
    this.way.play(this.isOpen);
  }

  /** True where a thing standing on the floor would stop the leaf, or the way through. */
  isBlockedBy({ x: atX, y, z: atZ }: THREE.Vector3) {
    const { x, z, floor, half } = this.way;
    if (Math.abs(y - floor) > 1.9) return false;
    const [dx, dz] = [(atX - x) * this.side, atZ - (z - half)];
    const isUnderIt = dx >= 0 && dx < half * 2 + 0.3 && dz > -0.45 && Math.hypot(dx, dz) < half * 2 + 0.3;
    // folded right back, it also passes over what stands along the wall
    const isBehind = dx >= 0 && dz <= -0.45 && this.along.y < -0.5 && Math.hypot(dx, dz) < half * 2 + 0.3;
    const isBeforeIt = dx > -1.1 && dx < 0.3 && Math.abs(atZ - z) < half + 0.2;
    return isUnderIt || isBehind || isBeforeIt;
  }

  /** forced: how far it stands open whatever has been done to it, for a film. */
  update(dt: number, viewer: THREE.Vector3, forced: number | null = null) {
    this.viewer.copy(viewer);
    const { x, z, half, swung } = this.way;
    this.swing = forced ?? THREE.MathUtils.damp(this.swing, this.isOpen ? 1 : 0, 4, dt);
    this.hinge.rotation.y = this.swing * swung;
    // solid once it has swung, but never closing on her where she stands
    const [dx, dz] = [viewer.x - x, viewer.z - (z - half)];
    const along = THREE.MathUtils.clamp(dx * this.along.x + dz * this.along.y, 0, half * 2);
    const isClear = !this.isNear || Math.hypot(dx - this.along.x * along, dz - this.along.y * along) > BODY;
    if (!this.isOpen) this.isLeafSolid = false;
    else if (this.swing > 0.9 && isClear) this.isLeafSolid = true;
    this.leaf.setEnabled(this.isLeafSolid);
  }
}
