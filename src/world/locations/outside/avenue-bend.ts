import * as THREE from 'three';
import { createPhotoMaterial } from '../../shared/materials';
import type { Builder } from '../../shared/builder';
import type { Facades } from './facades';
import { createAsphalt, createRoadPaint } from './asphalt';
import { sowAlong } from './greenery/median';
import { curb } from './ground';
import { AVENUE, AVENUE_LANES, DEPTH, HALF_LANE } from './layout';
import { beside, ribbon, samplePath } from './road';
import { DROP } from './road-height';

/** Where the avenue goes on after its straight part: west, winding. */
export const BEND_PATH = samplePath(
  ([[0, 0], [-50, 0], [-130, -32], [-210, -40], [-290, 8], [-360, 40], [-440, 28], [-500, 0], [-580, -18], [-670, 0], [-780, 0]] as [number, number][]).map(([x, at]) => [AVENUE.end + x, at]),
);
/** Driving past this, the city is left behind. */
export const CITY_END = AVENUE.end - 500;

/** Lamps down both sides of the winding part, as [x, at, way of the arm along x, along z]. */
export const bendLamps = (): [number, number, number, number][] =>
  BEND_PATH.filter((_, i) => i % 6 === 2).flatMap((sample) =>
    [-1, 1].map((side) => {
      const spot = beside(sample, side * (AVENUE.road + 0.6));
      return [spot.x, spot.y, 0, -side] as [number, number, number, number];
    }),
  );

type Trees = (trees: [number, number][]) => void;

/** The road, the pavements, the planted median and the houses of the winding part. */
export function buildBend(builder: Builder, z: number, facades: Facades, plantTrees: Trees) {
  const { road, half, median } = AVENUE;
  const { random, scene } = builder;
  const asphalt = createAsphalt({ lanes: { first: AVENUE_LANES[0], apart: HALF_LANE * 2, last: AVENUE_LANES[AVENUE_LANES.length - 1] } });
  const paving = createPhotoMaterial('sidewalk', 0.55, 0.55, 0xc4c2bc);
  const yellow = createRoadPaint(0xc69a1c);
  const white = createRoadPaint(0xbfc0ba);
  const grass = createPhotoMaterial('grass', 1, 1, 0x7f9a62);

  const [first, last] = [AVENUE.end, BEND_PATH[BEND_PATH.length - 1].x];
  builder.solid([first - last, 0.2, 160], [(first + last) / 2, -0.15 - DROP, z]);
  ribbon(BEND_PATH, -road, road, -0.01 - DROP, z, asphalt, scene);
  ribbon(BEND_PATH, -half, -road, 0.025, z, paving, scene, 1);
  ribbon(BEND_PATH, road, half, 0.025, z, paving, scene, 1);
  ribbon(BEND_PATH, -median, median, 0.05, z, grass, scene);
  for (const side of [-1, 1]) {
    ribbon(BEND_PATH, side * (median + 0.2) - 0.08, side * (median + 0.2) + 0.08, -0.003 - DROP, z, yellow, scene);
    const edge = AVENUE_LANES[AVENUE_LANES.length - 1] + HALF_LANE;
    ribbon(BEND_PATH, side * edge - 0.07, side * edge + 0.07, -0.003 - DROP, z, white, scene);
    for (let i = 1; i < AVENUE_LANES.length; i++) {
      const at = side * ((AVENUE_LANES[i] + AVENUE_LANES[i - 1]) / 2);
      ribbon(BEND_PATH, at - 0.07, at + 0.07, -0.003 - DROP, z, white, scene, 0.25, true);
    }
  }
  for (let start = 0; start < BEND_PATH.length - 1; start += 18) {
    const piece = BEND_PATH.slice(start, start + 19);
    for (const offset of [-road, -median, median, road]) curb(builder, z, piece.map((sample) => beside(sample, offset)));
  }
  // the median is solid, and planted
  for (let i = 4; i < BEND_PATH.length - 4; i += 2) {
    const [a, b] = [BEND_PATH[i], BEND_PATH[i + 2]];
    const box = builder.solid([Math.hypot(b.x - a.x, b.at - a.at), 0.5, median * 2 - 0.3], [(a.x + b.x) / 2, 0.25, z + (a.at + b.at) / 2]);
    box.setRotation(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(-(b.at - a.at), b.x - a.x)));
  }
  for (let start = 4; start < BEND_PATH.length - 4; start += 16) {
    plantTrees(BEND_PATH.slice(start, start + 16).filter((_, i) => i % 3 === 0).map((sample) => [sample.x, sample.at]));
    sowAlong(builder, BEND_PATH.slice(start, Math.min(start + 17, BEND_PATH.length - 3)), z, median, start);
  }

  // houses shoulder to shoulder round every bend
  const heights = [17.4, 23.2, 29, 34.8];
  for (let i = 0, built = 0; i < BEND_PATH.length - 1; i += 3) {
    const [a, b] = [BEND_PATH[i], BEND_PATH[Math.min(i + 3, BEND_PATH.length - 1)]];
    for (const side of [-1, 1]) {
      const [from, to] = [beside(a, side * half), beside(b, side * half)];
      // the fronts look at the road, whichever side they stand on
      facades.house(side < 0 ? [from, to] : [to, from], heights[Math.floor(random() * heights.length)], DEPTH, Math.floor(random() * 4));
    }
    if (++built % 6 === 0) facades.finish();
  }
  // no house closes it: it goes on past where the eye reaches
  const end = BEND_PATH[BEND_PATH.length - 1];
  builder.solid([1, 2, half * 2], [end.x - 1, 1, z + end.at]);
  facades.finish();
}
