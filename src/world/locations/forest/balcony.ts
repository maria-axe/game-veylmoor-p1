import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { playHouseDoor } from '../../../audio/street-sounds';
import type { Builder, Vec3 } from '../../shared/builder';
import { CabinDoor } from './cabin-door';

/** The door from the bedroom out onto the upper veranda: half its width and its height. */
export const BALCONY_DOOR = { half: 0.6, height: 2.25 };

interface Balcony {
  /** The wall it is in, how far the veranda reaches from it, half the width of the house and its middle. */
  front: number;
  deck: number;
  half: number;
  z: number;
  /** The floor of the bedroom and the boards of the veranda, over the ground, and how high that is. */
  floor: number;
  boards: number;
  lift: number;
  wood: THREE.Material;
  glass: THREE.Material;
  box: (size: Vec3, material: THREE.Material, x: number, y: number, at: number, host?: THREE.Object3D) => THREE.Mesh;
  solid: (size: Vec3, position: Vec3, isWall?: boolean) => RAPIER.Collider;
}

/** What makes the upper veranda a place to walk: its door, half of old glass, and what keeps her from falling off it. Returns the door. */
export function buildBalcony(builder: Builder, group: THREE.Group, { front, deck, half: wide, z, floor, boards, lift, wood, glass, box, solid }: Balcony) {
  const { half, height } = BALCONY_DOOR;
  // the frame, on both faces of the wall, and the sill
  for (const x of [front - 0.14, front + 0.14]) {
    for (const side of [-1, 1]) box([0.05, height + 0.09, 0.09], wood, x, floor + (height + 0.09) / 2, side * (half + 0.045));
    box([0.05, 0.1, half * 2 + 0.24], wood, x, floor + height + 0.05, 0);
  }
  box([0.27, 0.06, half * 2], wood, front, floor + 0.03, 0);
  // what the leaf shuts against, so that no light comes past it
  for (const side of [-1, 1]) box([0.05, height, 0.05], wood, front + 0.045, floor + height / 2, side * (half - 0.025));
  box([0.05, 0.05, half * 2], wood, front + 0.045, floor + height - 0.025, 0);
  box([0.05, 0.1, half * 2], wood, front + 0.045, floor + 0.05, 0);

  const hinge = builder.group([front + 0.1, 0, z - half], 0, group);
  hinge.userData.isDynamic = true;
  const [low, high] = [floor + 0.075, floor + height - 0.01];
  const wideLeaf = half * 2 - 0.03;
  /** A piece of the leaf: from and to along it, and its foot and top. */
  const piece = (from: number, to: number, foot: number, top: number, material = wood, thick = 0.055) =>
    box([thick, top - foot, to - from], material, 0, (foot + top) / 2, (from + to) / 2 - z, hinge);
  const [stile, sill, waist] = [0.11, low + 0.17, low + 0.72];
  piece(0.015, stile, low, high);
  piece(wideLeaf - stile, wideLeaf, low, high);
  for (const [foot, top] of [[low, sill], [waist, waist + 0.1], [high - 0.12, high]]) piece(stile, wideLeaf - stile, foot, top);
  piece(stile, wideLeaf - stile, sill, waist, wood, 0.028);
  piece(stile, wideLeaf - stile, waist + 0.1, high - 0.12, glass, 0.012);
  // the bars over the glass
  const middle = wideLeaf / 2;
  piece(middle - 0.02, middle + 0.02, waist + 0.1, high - 0.12, wood, 0.035);
  const across = (waist + high) / 2;
  piece(stile, wideLeaf - stile, across - 0.02, across + 0.02, wood, 0.035);
  for (const x of [-0.06, 0.06]) builder.mesh(new THREE.SphereGeometry(0.032, 10, 8), builder.brass, [x, floor + 1.02, wideLeaf - stile / 2], hinge);

  // the rails and what stands about, for her to stop at
  const rail = (size: Vec3, x: number, at: number) => solid(size, [front + x, boards + size[1] / 2, z + at]);
  rail([0.12, 1.2, wide * 2 + 0.2], deck - 0.08, 0);
  for (const side of [-1, 1]) rail([deck, 1.2, 0.12], deck / 2, side * wide);
  rail([0.5, 1, 0.5], 1.05, 3.2);
  rail([0.6, 0.65, 0.6], 1.2, 2.3);
  rail([0.95, 1.2, 0.6], 1.15, -3.1);

  return new CabinDoor(hinge, { x: front, z, floor: lift + floor, half, height, swung: 2.85, clear: [0.75, 1.05], play: playHouseDoor }, lift, solid);
}
