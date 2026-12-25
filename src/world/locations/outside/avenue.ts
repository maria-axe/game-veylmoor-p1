import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder } from '../../shared/builder';
import type { Facades } from './facades';
import { buildBend } from './avenue-bend';
import { furnishAvenue } from './avenue-things';
import { buildGasStation } from './gas-station';
import { curb, puddles } from './ground';
import { AVENUE, AVENUE_LANES, DEPTH, OUTER, OUTER_CORNER, SIDEWALK } from './layout';
import { flat, type Line } from './outline';
import { board, paint } from './paint';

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
  buildMedian(builder, z);
  buildHouses(builder, facades);
  buildBend(builder, z, facades, leafyTrees(builder, z));
  buildDetails(builder, z);
  furnishAvenue(builder, z);
  return buildGasStation(builder, z);
}

function buildGround(builder: Builder, z: number) {
  const { end, half, road, median } = AVENUE;
  // abuts the ground of the streets, never lying over it
  const [from, to] = [end - DEPTH, OUTER.west - DEPTH];
  const [width, length] = [to - from, (half + DEPTH) * 2];
  const asphalt = createPhotoMaterial('road', width / 4, length / 4, 0x5c5f66);
  asphalt.roughness = 1;
  asphalt.roughnessMap = puddles(width / 26, length / 26);
  builder.box([width, 0.2, length], asphalt, [from + width / 2, -0.11, z]).castShadow = false;
  builder.solid([width, 0.2, length], [from + width / 2, -0.11, z]);

  const paving = createPhotoMaterial('sidewalk', 0.55, 0.55, 0xc4c2bc);
  for (const side of [-1, 1]) {
    const line: Line = [point(end, side * road), point(OUTER.west, side * road), point(OUTER.west, side * half), point(end, side * half)];
    // the shape must go the same way round on both sides
    builder.mesh(flat(side < 0 ? line : line.reverse()), paving, [0, 0.025, z]).castShadow = false;
    // lowered all along the front of the gas station; it runs on until it meets the street's
    const { from: start, to: stop } = AVENUE.station;
    const corner = bendAt(OUTER_CORNER - SIDEWALK, road);
    for (const [a, b] of side < 0 ? [[end, start], [stop, corner]] : [[end, corner]]) curb(builder, z, [point(a, side * road), point(b, side * road)]);
  }

  // between the outer pavement and the avenue's, where the street has begun to bend
  for (const side of [-1, 1]) {
    const bend = [road, (road + half) / 2, half].map((at) => point(bendAt(OUTER_CORNER, at), side * at));
    const corner = [point(OUTER.west, side * road), ...bend, point(OUTER.west, side * half)];
    builder.mesh(flat(side < 0 ? corner : corner.reverse()), paving, [0, 0.024, z]).castShadow = false;
  }

  const yellow = createMaterial({ color: 0xc69a1c, roughness: 0.6 });
  const white = createMaterial({ color: 0xbfc0ba, roughness: 0.6 });
  const mark = (w: number, d: number, x: number, at: number, material: THREE.Material) =>
    (builder.box([w, 0.006, d], material, [x, -0.006, z + at]).castShadow = false);
  const between = AVENUE_LANES.slice(1).map((lane, i) => (lane + AVENUE_LANES[i]) / 2);
  const last = AVENUE_LANES[AVENUE_LANES.length - 1] + 1.75;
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
    const slant = builder.box([0.18, 0.006, median * 2.6], yellow, [x, -0.005, z]);
    slant.rotation.y = 0.75;
    slant.castShadow = false;
  }
  // stripes to walk over, at the mouth and at every crossing
  for (const x of [OUTER.west - 8, ...AVENUE.crossings]) {
    for (let at = -road + 0.7; at < road; at += 1.1) if (Math.abs(at) > median) mark(3.2, 0.55, x, at, white);
  }
}

/** A strip of earth and grass between the two ways, with its trees. */
function buildMedian(builder: Builder, z: number) {
  const { end, median } = AVENUE;
  const grass = createMaterial({ color: 0x1f3320, roughness: 1 });
  const bark = createMaterial({ color: 0x2e2118, roughness: 0.95 });
  const leaves = new THREE.MeshLambertMaterial({ map: sprig(builder), alphaTest: 0.5, side: THREE.DoubleSide });
  // cut where people cross, and short of the two places where the cars turn round
  const cuts = [end + 26, ...[...AVENUE.crossings].reverse().flatMap((x) => [x - 3, x + 3]), OUTER.west - 26];
  for (let i = 0; i < cuts.length; i += 2) {
    for (let from = cuts[i]; from < cuts[i + 1]; from += PIECE / 2) {
      const to = Math.min(from + PIECE / 2, cuts[i + 1]);
      const length = to - from;
      builder.box([length, 0.14, median * 2], grass, [from + length / 2, 0.07, z]).castShadow = false;
      builder.solid([length, 0.5, median * 2], [from + length / 2, 0.25, z]);
      for (const side of [-1, 1]) curb(builder, z, side < 0 ? [point(from, -median), point(to, -median)] : [point(to, median), point(from, median)]);
      const trees: [number, number][] = [];
      for (let x = from + 3; x < to - 1; x += 9) trees.push([x, 0]);
      if (trees.length) plant(builder, z, trees, bark, leaves);
    }
  }
}

/** Plants the same trees as the median's wherever asked. */
function leafyTrees(builder: Builder, z: number) {
  const bark = createMaterial({ color: 0x2e2118, roughness: 0.95 });
  const leaves = new THREE.MeshLambertMaterial({ map: sprig(builder), alphaTest: 0.5, side: THREE.DoubleSide });
  return (trees: [number, number][]) => plant(builder, z, trees, bark, leaves);
}

/** A spray of small leaves on nothing: what shows between them is cut away. */
function sprig(builder: Builder) {
  return paint(256, 256, (draw) => {
    for (let i = 0; i < 260; i++) {
      // thick in the middle, ragged at the edge
      const [angle, far] = [builder.random() * Math.PI * 2, builder.random() ** 0.7 * 112];
      draw.save();
      draw.translate(128 + Math.cos(angle) * far, 128 + Math.sin(angle) * far);
      draw.rotate(builder.random() * Math.PI * 2);
      draw.fillStyle = `hsl(${92 + builder.random() * 36}, ${28 + builder.random() * 22}%, ${14 + builder.random() * 20}%)`;
      draw.beginPath();
      draw.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
      draw.fill();
      draw.restore();
    }
  });
}

/** All the trunks and boughs in one go and all the leaves in another. */
function plant(builder: Builder, z: number, trees: [number, number][], bark: THREE.Material, leaves: THREE.Material) {
  const { random } = builder;
  const boughs = 4;
  const sprigs = 90;
  const wood = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 1, 1, 7).translate(0, 0.5, 0), bark, trees.length * (boughs + 1));
  const crowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.85, 0.85), leaves, trees.length * sprigs);
  const item = new THREE.Object3D();
  trees.forEach(([x, at], i) => {
    const limb = (k: number, y: number, thick: number, long: number, lean: number, round: number) => {
      item.position.set(x, y, z + at);
      item.rotation.set(0, round, lean, 'YXZ');
      item.scale.set(thick, long, thick);
      item.updateMatrix();
      wood.setMatrixAt(i * (boughs + 1) + k, item.matrix);
    };
    limb(0, 0, 0.17, 2.7, 0, 0);
    for (let k = 1; k <= boughs; k++) limb(k, 2.3, 0.07, 1.3 + random() * 0.5, 0.5 + random() * 0.3, (k / boughs) * Math.PI * 2 + i);
    for (let k = 0; k < sprigs; k++) {
      // anywhere inside an egg round the top of the trunk
      const [turn, rise, far] = [random() * Math.PI * 2, random() * 2 - 1, 0.45 + 0.55 * Math.sqrt(random())];
      const level = Math.sqrt(1 - rise * rise) * far;
      item.position.set(x + Math.cos(turn) * level * 1.6, 3.7 + rise * far * 1.3, z + at + Math.sin(turn) * level * 1.6);
      item.rotation.set(random() * 3, random() * 3, random() * 3);
      item.scale.setScalar(0.75 + random() * 0.6);
      item.updateMatrix();
      crowns.setMatrixAt(i * sprigs + k, item.matrix);
    }
  });
  builder.scene.add(wood, crowns);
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
