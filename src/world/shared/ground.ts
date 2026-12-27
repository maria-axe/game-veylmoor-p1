import * as THREE from 'three';

/**
 * The one hill of the game, out on the forest road: flat to FOOT, then up to the cabin, south of the
 * asphalt, which carries on level.
 * In the city the roads lie a little lower than the pavements; everywhere else the ground is at zero.
 */
export const HILL = { foot: -1196, top: -1240, height: 6 };

let forestZ = -Infinity;

/** Told once where the forest is laid out. */
export function setForest(z: number) {
  forestZ = z;
}

let cityHeight: (x: number, z: number) => number = () => 0;

/** Told once how the roads and pavements of the city lie. */
export function setCity(height: (x: number, z: number) => number) {
  cityHeight = height;
}

/** How high the ground stands at a spot. */
export function groundHeight(x: number, z: number) {
  if (z > forestZ + 400) return z < -60 ? cityHeight(x, z) : 0;
  if (x >= HILL.foot) return 0;
  return HILL.height * THREE.MathUtils.smoothstep(-x, -HILL.foot, -HILL.top) * THREE.MathUtils.smoothstep(z - forestZ, 10, 26);
}

/** Out in the woods and off the asphalt to the south: the dirt road and the yard at its end. */
export const isDirt = (z: number) => z > forestZ + 9 && z < forestZ + 400;

export type Underfoot = 'grass' | 'wood';

/** What feet at that height stand on out in the woods: the grass of the trail and the yard, or boards laid over it (the pier, the cabin). Null elsewhere. */
export function underfoot(x: number, feet: number, z: number): Underfoot | null {
  if (!isDirt(z) || x >= -1172) return null;
  return feet - groundHeight(x, z) < 0.045 ? 'grass' : 'wood';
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
