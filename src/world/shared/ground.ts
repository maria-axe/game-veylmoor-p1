import * as THREE from 'three';

/**
 * The one hill of the game, out on the forest road: flat to FOOT, then up to the cabin, south of the
 * asphalt, which carries on level.
 * Everywhere else the ground is at zero.
 */
export const HILL = { foot: -1196, top: -1240, height: 6 };

let forestZ = -Infinity;

/** Told once where the forest is laid out. */
export function setForest(z: number) {
  forestZ = z;
}

/** How high the ground stands at a spot. */
export function groundHeight(x: number, z: number) {
  if (x >= HILL.foot || z > forestZ + 400) return 0;
  return HILL.height * THREE.MathUtils.smoothstep(-x, -HILL.foot, -HILL.top) * THREE.MathUtils.smoothstep(z - forestZ, 10, 26);
}

/** A surface above the ground, a floor or a stair: its height at a spot, or null off it. */
type Floor = (x: number, z: number) => number | null;
const floors: Floor[] = [];

export function addFloor(floor: Floor) {
  floors.push(floor);
}

/** What someone whose feet are at from stands on: the highest surface within a step up. */
export function floorHeight(x: number, z: number, from: number) {
  let height = groundHeight(x, z);
  for (const floor of floors) {
    const y = floor(x, z);
    if (y !== null && y > height && y <= from + 0.45) height = y;
  }
  return height;
}
