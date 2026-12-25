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
