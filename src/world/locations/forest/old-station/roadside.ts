import * as THREE from 'three';
import { createWeeds } from '../grass';
import { GREY, type Kit } from './kit';
import type { Letter } from './lettering';
import type { Materials } from './materials';
import { BACK, FRONT, POLES, POSTS, PUMPS_AT, WIDE } from './size';

const WOOD = 0x8a7c6c;

/** The line along the road, the lamp on the side wall, the warning by the pumps. */
export function buildRoadside(kit: Kit, look: Materials, letter: Letter) {
  const { random } = kit;
  /** A wire hung between two places, sagging. */
  const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const low = a.clone().lerp(b, 0.5);
    low.y -= sag * 2;
    kit.add(look.dull, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, low, b), 24, 0.014, 3), 0, 0, 0, [0, 0, 0], 0x0a0908);
  };
  const tops = POLES.map(([x, at], i) => {
    const lean = i ? -0.075 : 0.05;
    const tall = 7.2;
    /** A place up the leaning pole, and out along its arm. */
    const up = (y: number, out = 0) => new THREE.Vector3(x - Math.sin(lean) * y, Math.cos(lean) * y, at + out);
    const middle = up(tall / 2);
    kit.rod(look.wall, 0.09, 0.14, tall, middle.x, middle.y, middle.z, WOOD, [0, 0, lean], 7);
    for (const y of [tall - 0.25, tall - 0.75]) {
      const arm = up(y);
      kit.board(look.wall, GREY, [0.09, 0.11, 1.5], arm.x, arm.y, arm.z, [(random() - 0.5) * 0.12, 0, lean]);
      for (const out of [-0.65, 0.65]) kit.rod(look.glass, 0.028, 0.04, 0.09, arm.x, arm.y + 0.09, arm.z + out, 0x2a4038, undefined, 6);
    }
    return [up(tall - 0.15, -0.65), up(tall - 0.15, 0.65), up(tall - 0.65, -0.65)];
  });
  tops[0].forEach((from, i) => wire(from, tops[1][i], 0.4 + i * 0.08));
  // on to the next poles, lost in the dark
  tops.forEach((pole, i) => pole.forEach((from) => wire(from, from.clone().add(new THREE.Vector3(i ? 14 : -14, -1.2, -0.5)), 0.5)));
  // the transformer on the nearer, and the line down to the house
  const [px, pz] = POLES[1];
  kit.turned(look.drum, [[0, 0], [0.22, 0], [0.24, 0.05], [0.24, 0.55], [0.18, 0.62], [0, 0.63]], px + 0.72, 4.9, pz, 0x5a5e58, 10);
  for (const dx of [-0.08, 0.08]) kit.rod(look.glass, 0.02, 0.035, 0.12, px + 0.72 + dx, 5.58, pz, 0x2a2822, undefined, 6);
  wire(new THREE.Vector3(px + 0.64, 5.62, pz), new THREE.Vector3(3.5, 3.85, FRONT + 0.1), 0.35);

  // a tin shade on an iron arm, long dark
  const [x, y, at] = [WIDE + 0.36, 2.72, FRONT - 1.6];
  kit.rod(look.iron, 0.016, 0.016, 0.34, x - 0.16, y + 0.1, at, 0x241c16, [0, 0, Math.PI / 2], 6);
  kit.add(look.dull, new THREE.CylinderGeometry(0.05, 0.2, 0.15, 12, 1, true), x, y, at, [0, 0, 0.06], 0x24382c);
  kit.add(look.glass, new THREE.SphereGeometry(0.045, 8, 6), x, y - 0.07, at, [0, 0, 0], 0x3a382c);

  // hung from the post by the left pump
  const post = POSTS[0];
  const hung: [number, number, number] = [post[0] - 0.42, 1.95, PUMPS_AT + 0.12];
  kit.rod(look.iron, 0.01, 0.01, 0.7, post[0] - 0.4, 2.27, hung[2], 0x241c16, [0, 0, Math.PI / 2], 5);
  kit.box(look.dull, [0.66, 0.34, 0.025], ...hung, 0x8a8574, [0, 0, -0.06]);
  letter(kit, 'noSmoking', 0.62, 0.3, hung[0], hung[1], hung[2] + 0.015, [0, 0, -0.06]);
}

/** Dry grass in uneven clumps at the foot of walls, posts and poles, bare earth between; in the yard's places. */
export function createTufts(random: () => number, middle: number, z: number) {
  const spots: [number, number, number, number][] = [];
  /** A clump: tufts crowded about a place, the tallest near its heart. */
  const clump = (x: number, at: number, many: number, tall: number, spread = 0.28) => {
    for (let i = 0; i < many; i++) {
      const [turn, out] = [random() * Math.PI * 2, random() * spread];
      spots.push([middle + x + Math.cos(turn) * out, 0, z + at + Math.sin(turn) * out, tall * (1 - (out / spread) * 0.55) * (0.7 + random() * 0.5)]);
    }
  };
  // tallest at the corners, where no foot goes
  for (const x of [-WIDE - 0.3, WIDE + 0.3]) for (const at of [BACK - 0.2, FRONT + 0.25]) clump(x, at, 8, 0.62, 0.42);
  // along the walls, here and there
  for (const side of [-1, 1]) {
    for (const [at, many, tall] of [[-24.4, 5, 0.34], [-22.9, 3, 0.22], [-20.4, 6, 0.42]]) clump(side * (WIDE + 0.28), at + side * 0.3, many, tall);
  }
  for (const [x, many, tall] of [[-3.4, 6, 0.5], [-1.1, 3, 0.3], [2.7, 7, 0.55]]) clump(x, BACK - 0.32, many, tall);
  clump(-3.8, FRONT + 0.3, 4, 0.26);
  clump(1.6, FRONT + 0.28, 2, 0.18);
  // against the posts, the poles and the ends of the kerbs
  POSTS.forEach(([x, at], i) => clump(x + Math.sign(x) * 0.28, at - 0.15, 2 + (i % 3), 0.2 + (i % 2) * 0.12, 0.2));
  for (const [x, at] of POLES) clump(x, at, 6, 0.48);
  for (const [x, at] of [[-6, -11.4], [5.9, -10.7], [-8.3, -15.5], [8.8, -17.2], [7.4, -13]]) clump(x, at, 3 + Math.floor(random() * 3), 0.24 + random() * 0.2, 0.4);
  return createWeeds(random, spots);
}
