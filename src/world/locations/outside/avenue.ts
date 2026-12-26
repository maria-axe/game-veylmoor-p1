import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder } from '../../shared/builder';
import type { Facades } from './facades';
import { buildBend } from './avenue-bend';
import { furnishAvenue } from './avenue-things';
import { buildGasStation } from './gas-station';
import { createAsphalt, createRoadPaint } from './asphalt';
import { curb, ramp } from './ground';
import { AVENUE, AVENUE_LANES, DEPTH, HALF_LANE, OUTER, OUTER_CORNER, SIDEWALK } from './layout';
import { flat, type Line } from './outline';
import { board } from './paint';
import { Bed } from './greenery/plants';
import { sow } from './greenery/median';
import { DROP, SLOPE } from './road-height';
import { createTrees } from './greenery/trees';

/** The lanes of either way, for the asphalt to be worn along them. */
const LANES = { first: AVENUE_LANES[0], apart: HALF_LANE * 2, last: AVENUE_LANES[AVENUE_LANES.length - 1] };

const point = (x: number, at: number) => new THREE.Vector2(x, at);

/** Long stretches are drawn in pieces of this length, so that the far ones can be left out. */
const PIECE = 70;

/** Where the rounded side of the street, at that radius, passes so far from the middle of the avenue. */
const bendAt = (radius: number, at: number) => OUTER.west + OUTER_CORNER - Math.sqrt(radius ** 2 - (at - (OUTER.half - OUTER_CORNER)) ** 2);

/**
 * Veyl Avenue: four lanes each way and a planted median, leaving the western street halfway
 * along. z is the middle of the garage.
 */
export function buildAvenue(builder: Builder, z: number, facades: Facades) {
  buildGround(builder, z);
  const plantTrees = createTrees(builder, z);
  buildMedian(builder, z, plantTrees);
  buildHouses(builder, facades);
  buildBend(builder, z, facades, plantTrees);
  buildDetails(builder, z);
  furnishAvenue(builder, z);
  return buildGasStation(builder, z);
}

function buildGround(builder: Builder, z: number) {
  const { end, half, road, median } = AVENUE;
  // abuts the ground of the streets, never lying over it
  const [from, to] = [end - DEPTH, OUTER.west - DEPTH];
  const [width, length] = [to - from, (half + DEPTH) * 2];
  const asphalt = createAsphalt({ lanes: { ...LANES, middle: z } });
  builder.box([width, 0.2, length], asphalt, [from + width / 2, -0.11 - DROP, z]).castShadow = false;
  builder.solid([width, 0.2, length], [from + width / 2, -0.15 - DROP, z]);

  const paving = createPhotoMaterial('sidewalk', 0.55, 0.55, 0xc4c2bc);
  for (const side of [-1, 1]) {
    const { from: start, to: stop } = AVENUE.station;
    // lowered all along the front of the gas station, for the cars to go in
    const way = side < 0 ? [point(start, -road), point(start, -road - SLOPE), point(stop, -road - SLOPE), point(stop, -road)] : [];
    const line: Line = [point(end, side * road), ...way, point(OUTER.west, side * road), point(OUTER.west, side * half), point(end, side * half)];
    // the shape must go the same way round on both sides
    builder.mesh(flat(side < 0 ? line : line.reverse()), paving, [0, 0.025, z]).castShadow = false;
    if (way.length) {
      const slope = ramp([start, stop], [-road - SLOPE, -road], (_, at) => (at > -road - 0.1 ? -DROP - 0.012 : 0.025));
      builder.mesh(slope, paving, [0, 0, z]).castShadow = false;
      for (const x of [start - 0.1, stop + 0.1]) curb(builder, z, [point(x, -road), point(x, -road - SLOPE)]);
    }
    // the curb runs on until it meets the street's
    const corner = bendAt(OUTER_CORNER - SIDEWALK, road);
    for (const [a, b] of side < 0 ? [[end, start], [stop, corner]] : [[end, corner]]) curb(builder, z, [point(a, side * road), point(b, side * road)]);
  }

  // between the outer pavement and the avenue's, where the street has begun to bend
  for (const side of [-1, 1]) {
    const bend = [road, (road + half) / 2, half].map((at) => point(bendAt(OUTER_CORNER, at), side * at));
    const corner = [point(OUTER.west, side * road), ...bend, point(OUTER.west, side * half)];
    builder.mesh(flat(side < 0 ? corner : corner.reverse()), paving, [0, 0.024, z]).castShadow = false;
  }

  const yellow = createRoadPaint(0xc69a1c);
  const white = createRoadPaint(0xbfc0ba);
  const mark = (w: number, d: number, x: number, at: number, material: THREE.Material) =>
    (builder.box([w, 0.006, d], material, [x, -0.006 - DROP, z + at]).castShadow = false);
  const between = AVENUE_LANES.slice(1).map((lane, i) => (lane + AVENUE_LANES[i]) / 2);
  const last = AVENUE_LANES[AVENUE_LANES.length - 1] + HALF_LANE;
  for (const side of [-1, 1]) {
    for (let from = end; from < OUTER.west - 3; from += PIECE) {
      const long = Math.min(PIECE, OUTER.west - 3 - from);
      // solid beside the median and before the cars that stand, broken between the lanes
      mark(long, 0.16, from + long / 2, side * (median + 0.2), yellow);
      mark(long, 0.14, from + long / 2, side * last, white);
    }
    for (const at of between) for (let x = end + 2; x < OUTER.west - 4; x += 6) mark(2.6, 0.14, x, side * at, white);
  }
  // slanted lines where the planted strip has not begun yet
  for (let x = OUTER.west - 25; x < OUTER.west - 11; x += 2) {
    const slant = builder.box([0.18, 0.006, median * 2.6], yellow, [x, -0.005 - DROP, z]);
    slant.rotation.y = 0.75;
    slant.castShadow = false;
  }
  // stripes to walk over, at the mouth and at every crossing
  for (const x of [OUTER.west - 8, ...AVENUE.crossings]) {
    for (let at = -road + 0.7; at < road; at += 1.1) if (Math.abs(at) > median) mark(3.2, 0.55, x, at, white);
  }
}

/** A strip of earth and grass between the two ways, with its trees. */
function buildMedian(builder: Builder, z: number, plantTrees: (trees: [number, number][]) => void) {
  const { end, median } = AVENUE;
  const grass = createPhotoMaterial('grass', PIECE / 5, 1.6, 0x7f9a62);
  // cut where people cross, and short of the two places where the cars turn round
  const cuts = [end + 26, ...[...AVENUE.crossings].reverse().flatMap((x) => [x - 3, x + 3]), OUTER.west - 26];
  for (let i = 0; i < cuts.length; i += 2) {
    for (let from = cuts[i]; from < cuts[i + 1]; from += PIECE / 2) {
      const to = Math.min(from + PIECE / 2, cuts[i + 1]);
      const length = to - from;
      builder.box([length, 0.32, median * 2], grass, [from + length / 2, -0.1, z]).castShadow = false;
      builder.solid([length, 0.5, median * 2], [from + length / 2, 0.25, z]);
      for (const side of [-1, 1]) curb(builder, z, side < 0 ? [point(from, -median), point(to, -median)] : [point(to, median), point(from, median)]);
      const trees: [number, number][] = [];
      for (let x = from + 3; x < to - 1; x += 9) trees.push([x, 0]);
      if (trees.length) plantTrees(trees);
      const bed = new Bed(builder);
      sow(bed, builder.random, length, median, (along, across) => [from + along, 0.05, z + across], i + Math.round(Math.abs(from) / 35));
      bed.finish();
    }
  }
}

/** Taller houses than those of the streets, and one closing the far end. */
function buildHouses(builder: Builder, facades: Facades) {
  const { end, half } = AVENUE;
  const { random } = builder;
  // towers beside brownstones, as downtown
  const heights = [17.4, 23.2, 29, 34.8, 40.6];
  let last = 0;
  const house = (from: THREE.Vector2, to: THREE.Vector2) => {
    const choice = heights.filter((height) => height !== last);
    last = choice[Math.floor(random() * choice.length)];
    facades.house([from, to], last, DEPTH, Math.floor(random() * 4));
  };
  // the first house takes over exactly where the street's last one ends
  const start = bendAt(OUTER_CORNER, half);
  for (let from = start; from > end; from -= PIECE) {
    const to = from - PIECE < end + 20 ? end : from - PIECE;
    for (const side of [-1, 1]) {
      for (let x = from; x > to + 0.5; ) {
        let next = x - to < 24 ? to : x - 11 - random() * 11;
        const { station } = AVENUE;
        if (side < 0 && x > station.from && x <= station.to) {
          // the gas station's gap, with a wall down each side of it
          facades.block([point(station.from, -station.back), point(station.from, -half)]);
          facades.block([point(station.to, -half), point(station.to, -station.back)]);
          x = station.from;
          continue;
        }
        if (side < 0 && x > station.to && next < station.to) next = station.to;
        // the fronts look at the avenue, whichever side they stand on
        if (side < 0) house(point(x, -half), point(next, -half));
        else house(point(next, half), point(x, half));
        x = next;
      }
    }
    facades.finish();
    if (to === end) break;
  }
}

/** Names, billboards, benches and bins. */
function buildDetails(builder: Builder, z: number) {
  const { end, road, half } = AVENUE;
  const pole = createMaterial({ color: 0x6c7176, metalness: 0.7, roughness: 0.4 });
  const wood = createMaterial({ color: 0x5a3a1e, roughness: 0.75 });
  const green = createMaterial({ color: 0x1e3b2c, roughness: 0.6, metalness: 0.4 });
  const lit = (texture: THREE.Texture, strength: number) =>
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: strength });

  const name = lit(board('VEYL AVE', 384, 80, '#0f5a34', '#ffffff'), 0.25);
  for (const side of [-1, 1]) {
    const [x, at] = [OUTER.west - 2, side * (road + 0.7)];
    builder.cylinder(0.04, 0.04, 3.1, pole, [x, 1.55, z + at]).castShadow = false;
    builder.walls.add(builder.solid([0.1, 2, 0.1], [x, 1, z + at]).handle);
    for (const turn of [Math.PI / 2, -Math.PI / 2]) builder.mesh(new THREE.PlaneGeometry(1.15, 0.24), name, [x, 3.2, z + at], builder.scene).rotation.y = turn;
  }

  // billboards flat on the fronts, high up
  const ads: [string, string, string, number, number][] = [
    ['VEYL MOTORS', '#7a1410', '#ffe9c0', OUTER.west - 30, -1],
    ['HOTEL MOOR\nVACANCY', '#14213d', '#ff9ac4', OUTER.west - 70, 1],
    ['NIGHT RADIO 98.6', '#101010', '#7fe0ff', OUTER.west - 120, -1],
    ['BROADWAY\nTONIGHT', '#3a0d52', '#ffe45c', OUTER.west - 165, 1],
    ['COFFEE 24H', '#2c1a0e', '#ffcf8a', OUTER.west - 230, -1],
    ['VEYL CITY BANK\nOPEN AN ACCOUNT', '#12351f', '#f2eed8', OUTER.west - 300, 1],
    ['JOE\'S PIZZA\nBY THE SLICE', '#4a2a08', '#ffe9c0', OUTER.west - 370, -1],
  ];
  for (const [text, ground, ink, x, side] of ads) {
    // clear of the balconies and the ladders
    const at = z + side * (half - 1.15);
    builder.box([9.4, 4, 0.12], pole, [x, 9.5, at + side * 0.08]).castShadow = false;
    builder.mesh(new THREE.PlaneGeometry(9, 3.6), lit(board(text, 640, 256, ground, ink), 0.7), [x, 9.5, at]).rotation.y = side < 0 ? 0 : Math.PI;
  }

  for (let x = end + 14, i = 0; x < OUTER.west - 12; x += 19, i++) {
    const side = i % 2 ? 1 : -1;
    if (side < 0 && x > AVENUE.station.from && x < AVENUE.station.to) continue;
    const at = z + side * (half - 0.7);
    builder.box([1.7, 0.07, 0.45], wood, [x, 0.47, at]);
    builder.box([1.7, 0.4, 0.06], wood, [x, 0.82, at + side * 0.22]);
    for (const leg of [-0.72, 0.72]) builder.box([0.07, 0.47, 0.42], builder.steel, [x + leg, 0.23, at]);
    builder.solid([1.7, 0.9, 0.5], [x, 0.45, at]);
    builder.cylinder(0.3, 0.26, 0.9, green, [x + 1.5, 0.47, at]);
    builder.solid([0.6, 1, 0.6], [x + 1.5, 0.5, at]);
  }
}
