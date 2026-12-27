import * as THREE from 'three';
import { BROWN, GREY, type Kit } from './kit';
import type { Materials } from './materials';

/** A pitched roof, its ridge running out from the road: `half` wide to the top of its walls on each side. */
export interface Gable {
  half: number;
  eave: number;
  ridge: number;
  over: number;
  from: number;
  to: number;
  /** Where the roof has given way: which side, how far up from the edge and where along. */
  holes: { side: number; up: [number, number]; along: [number, number] }[];
}

/** Old split shingles, ragged and some gone, on boards laid over bare rafters. */
export function buildRoof(kit: Kit, look: Materials, roof: Gable) {
  const { random } = kit;
  const { from, to, ridge, holes } = roof;
  const pitch = Math.atan2(ridge - roof.eave, roof.half);
  const out = roof.half + roof.over;
  const edge = roof.eave - Math.tan(pitch) * roof.over;
  const slant = out / Math.cos(pitch);
  const long = to - from;
  const isGone = (side: number, up: number, along: number) =>
    holes.some((hole) => hole.side === side && up > hole.up[0] && up < hole.up[1] && along > hole.along[0] && along < hole.along[1]);
  /** A place on one side: so far up from the edge, so far along, and lifted off the boards. */
  const place = (side: number, up: number, at: number, lift = 0): [number, number, number] => [
    side * (out - up * Math.cos(pitch) + lift * Math.sin(pitch)),
    edge + up * Math.sin(pitch) + lift * Math.cos(pitch),
    at,
  ];

  // a few tones of weathered wood, each tone laid at once
  const tones = [0x6a625a, 0x514a44, 0x413c38, 0x5c5348, 0x35302c];
  const laid = tones.map(() => ({ position: [] as number[], uv: [] as number[] }));
  for (const side of [-1, 1]) {
    for (let up = 0; up < slant - 0.05; up += 0.3) {
      for (let at = from - random() * 0.2; at < to; ) {
        const wide = 0.19 + random() * 0.19;
        const [a, b] = [Math.max(at, from), Math.min(at + wide - 0.012, to)];
        at += wide;
        if (b - a < 0.04 || isGone(side, up, a) || random() < 0.035) continue;
        const low = up + (random() - 0.6) * 0.07;
        const high = Math.min(low + 0.42, slant);
        const curl = 0.03 + (random() < 0.08 ? 0.045 : 0);
        const corners = [place(side, low, a, curl), place(side, low, b, curl), place(side, high, b, 0.012), place(side, high, a, 0.012)];
        const lip = [place(side, low, a, 0.008), place(side, low, b, 0.008), corners[1], corners[0]];
        const strip = (Math.floor(random() * GREY.planks) + 0.1) / GREY.planks;
        const offset = random();
        const picture = [[strip, offset], [strip + 0.16, offset], [strip + 0.16, offset + 0.22], [strip, offset + 0.22]];
        const { position, uv } = laid[Math.floor(random() * tones.length)];
        for (const face of [corners, lip])
          for (const i of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
            position.push(...face[i]);
            uv.push(...picture[i]);
          }
      }
    }
  }
  laid.forEach(({ position, uv }, i) => {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    shape.computeVertexNormals();
    kit.add(look.wall, shape, 0, 0, 0, [0, 0, 0], tones[i]);
  });

  for (const side of [-1, 1]) {
    const tilt: [number, number, number] = [0, 0, -side * pitch];
    // the boards the shingles are nailed to, seen from below
    for (let up = 0.14; up < slant; up += 0.29) {
      const joint = from + long * (0.3 + random() * 0.4);
      for (const [a, b] of [[from + 0.04, joint], [joint, to - 0.04]]) {
        if (isGone(side, up, a + 0.1) || isGone(side, up, (a + b) / 2) || isGone(side, up, b - 0.1)) {
          // what is left of it, either side of the hole
          const hole = holes.find((one) => one.side === side && up > one.up[0] && up < one.up[1] && b > one.along[0] && a < one.along[1])!;
          for (const [c, d] of [[a, hole.along[0]], [hole.along[1], b]]) if (d - c > 0.2) kit.board(look.floor, BROWN, [0.272, 0.022, d - c], ...place(side, up, (c + d) / 2, -0.012), tilt);
        } else kit.board(look.floor, BROWN, [0.272, 0.022, b - a - 0.006], ...place(side, up, (a + b) / 2, -0.012), tilt);
      }
    }
    for (let at = from + 0.25; at < to - 0.1; at += (long - 0.5) / Math.round(long / 1.15)) kit.board(look.wall, GREY, [slant - 0.04, 0.13, 0.08], ...place(side, slant / 2, at, -0.09), tilt);
    // the boards down the edges of the gables, and along the eave
    for (const at of [from, to]) kit.board(look.wall, GREY, [slant + 0.08, 0.17, 0.05], ...place(side, slant / 2, at, -0.055), tilt, 0.05);
    kit.board(look.wall, GREY, [0.06, 0.09, long], ...place(side, 0.04, (from + to) / 2, -0.06), tilt);
    kit.board(look.wall, GREY, [0.2, 0.035, long + 0.06], ...place(side, slant - 0.06, (from + to) / 2, 0.055), tilt);
  }
}
