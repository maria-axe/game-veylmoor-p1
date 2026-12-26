import { MathUtils } from 'three';
import { AVENUE, BLOCK, CORNER, GATE_HALF, OUTER, OUTER_CORNER, SECOND, SIDEWALK } from './layout';
import type { Sample } from './road';

const { clamp, lerp } = MathUtils;

/** How far the roads lie below the pavements, which stand level with the floors of the houses. */
export const DROP = 0.15;
/** How far into the pavement the way into the gas station slopes. */
export const SLOPE = 1.4;

type Radii = [number, number, number, number];

/** Metres to the edge of a rectangle rounded NW, NE, SE, SW: less than nothing inside. */
function toEdge(x: number, at: number, [x0, x1, half]: [number, number, number], radii: Radii) {
  const [dx, dz] = [x - (x0 + x1) / 2, at];
  const radius = radii[dz < 0 ? (dx < 0 ? 0 : 1) : dx < 0 ? 3 : 2];
  const [qx, qz] = [Math.abs(dx) - (x1 - x0) / 2 + radius, Math.abs(dz) - half + radius];
  return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - radius;
}

const CURB = OUTER_CORNER - SIDEWALK;
const ROUND = CORNER + SIDEWALK;
const inner: [number, number, number] = [OUTER.west + SIDEWALK, OUTER.east - SIDEWALK, OUTER.half - SIDEWALK];
const own: [number, number, number] = [BLOCK.west - SIDEWALK, BLOCK.east + SIDEWALK, BLOCK.half + SIDEWALK];
const second: [number, number, number] = [SECOND.west - SIDEWALK, SECOND.east + SIDEWALK, BLOCK.half + SIDEWALK];

/** The height of the ground anywhere in the city; z is the middle of the garage. */
export function roadHeight(z: number, bend: Sample[]) {
  const { station, road, end } = AVENUE;
  const last = bend[bend.length - 1].x;
  /** Metres into the pavement from the nearest curb; less than nothing on the road. */
  const fromRoad = (x: number, at: number) => {
    if (x < end) {
      if (x < last) return 1;
      let nearest = bend[0];
      let best = Infinity;
      for (const sample of bend) {
        if (Math.abs(sample.x - x) > 60) continue;
        const far = (sample.x - x) ** 2 + (sample.at - at) ** 2;
        if (far < best) [best, nearest] = [far, sample];
      }
      return Math.abs((x - nearest.x) * nearest.nx + (at - nearest.at) * nearest.nz) - road;
    }
    const streets = Math.max(
      toEdge(x, at, inner, [CURB, CURB, CURB, CURB]),
      -toEdge(x, at, own, [SIDEWALK, ROUND, ROUND, SIDEWALK]),
      -toEdge(x, at, second, [ROUND, SIDEWALK, SIDEWALK, ROUND]),
    );
    return Math.min(streets, x < OUTER.west + 2 * SIDEWALK ? Math.abs(at) - road : Infinity);
  };
  return (x: number, worldZ: number) => {
    const at = worldZ - z;
    // the way out of the garage slopes down across the pavement
    if (Math.abs(at) < GATE_HALF && x <= BLOCK.west && x >= BLOCK.west - SIDEWALK) return (-DROP * (BLOCK.west - x)) / SIDEWALK;
    // and so does the way into the station
    if (x > station.from && x < station.to && at < 0) return lerp(-DROP, 0, clamp((-at - road) / SLOPE, 0, 1));
    return -DROP * clamp((0.12 - fromRoad(x, at)) / 0.25, 0, 1);
  };
}

