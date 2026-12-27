import * as THREE from 'three';
import { GREY, type Kit } from './kit';
import type { Letter } from './lettering';
import type { Materials } from './materials';
import { buildRoof } from './roof';
import { lap } from './siding';
import { CANOPY, FRONT, POSTS, PUMPS_AT } from './size';

/** Where the one bulb still alive hangs. */
export const BULB: [number, number, number] = [0.8, 2.34, FRONT + 2.2];

/** The roof out over the pumps, on thick posts with stone feet, with the name of the place in its gable. */
export function buildCanopy(kit: Kit, look: Materials, letter: Letter) {
  const { random } = kit;
  const { half, from, to, eave, ridge } = CANOPY;
  const over = 0.4;
  buildRoof(kit, look, {
    half,
    eave,
    ridge,
    over,
    from,
    to: to + 0.32,
    holes: [
      { side: -1, up: [1.4, 2.2], along: [-15.2, -14.3] },
      { side: 1, up: [3.1, 3.7], along: [-12.9, -12.3] },
    ],
  });
  // the gable to the road, boarded like the walls, and the name hung on it
  lap(kit, look, { from: -half, to: half, place: (x) => [x, to], turn: 0, half: (y) => (half * (ridge - y)) / (ridge - eave) }, eave, ridge);
  kit.board(look.floor, GREY, [4.9, 0.68, 0.04], 0, 3.6, to + 0.1, [0, 0, -0.008], 0.08);
  kit.board(look.floor, GREY, [1.35, 0.4, 0.04], 0, 4.38, to + 0.1, [0, 0, 0.02], 0.05);
  letter(kit, 'lastStop', 4.6, 0.62, 0, 3.6, to + 0.128);
  letter(kit, 'gas', 1.15, 0.36, 0, 4.38, to + 0.128);

  // the beam across the front, those along the posts and the ties
  kit.board(look.wall, GREY, [half * 2 + 0.3, 0.2, 0.18], 0, eave - 0.07, to + 0.02);
  for (const x of [-half, half]) kit.board(look.wall, GREY, [0.18, 0.18, to - from + 0.1], x, eave - 0.1, (from + to) / 2, [0, 0, 0]);
  for (const at of [PUMPS_AT + 0.05, BULB[2], FRONT + 3.6]) kit.board(look.wall, GREY, [half * 2, 0.14, 0.12], 0, eave - 0.06, at, [0, 0, (random() - 0.5) * 0.006]);
  for (const [x, at] of POSTS) {
    const inward = -Math.sign(x);
    kit.board(look.wall, GREY, [0.26, eave - 0.45, 0.26], x, (eave - 0.45) / 2 + 0.34, at, [0, (random() - 0.5) * 0.06, (random() - 0.5) * 0.014]);
    kit.board(look.wall, GREY, [0.09, 0.66, 0.08], x + inward * 0.28, eave - 0.38, at, [0, 0, inward * 0.75]);
    // a foot of stones in old mortar
    kit.box(look.dull, [0.42, 0.36, 0.42], x, 0.18, at, 0x3c3832, [0, (random() - 0.5) * 0.15, 0]);
    for (let i = 0; i < 9; i++) {
      const side = (i % 4) * (Math.PI / 2);
      const stone = new THREE.DodecahedronGeometry(0.085 + random() * 0.04).scale(1.2, 0.8, 0.45).rotateY(side);
      const slide = (random() - 0.5) * 0.24;
      kit.add(look.dull, stone, x + Math.sin(side) * 0.21 + Math.cos(side) * slide, 0.08 + random() * 0.22, at + Math.cos(side) * 0.21 - Math.sin(side) * slide, [random() * 0.3, 0, 0], random() < 0.5 ? 0x57514a : 0x46423c);
    }
    kit.box(look.dull, [0.34, 0.07, 0.34], x, 0.385, at, 0x4a453e);
  }

  // a string of bare bulbs across and down the sides, sagging; all dead but one
  const string = (points: [number, number, number][], bulbs: number) => {
    const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    kit.add(look.dull, new THREE.TubeGeometry(curve, 40, 0.007, 4), 0, 0, 0, [0, 0, 0], 0x0c0a08);
    for (let i = 0; i < bulbs; i++) {
      const { x, y, z } = curve.getPointAt((i + 0.5) / bulbs);
      if (Math.abs(x - BULB[0]) < 0.7 && Math.abs(z - BULB[2]) < 0.3) continue;
      kit.rod(look.iron, 0.022, 0.028, 0.05, x, y - 0.035, z, 0x2a2018, undefined, 6);
      kit.add(look.glass, new THREE.SphereGeometry(0.045, 8, 6), x, y - 0.1, z, [0, 0, 0], 0x4a463a);
    }
  };
  for (const x of [-half - 0.12, half + 0.12]) string([[x, 2.73, to], [x, 2.54, -12.9], [x, 2.71, -15.4], [x, 2.55, -17.1], [x, 2.73, from + 0.2]], 8);
  const [x, y, at] = BULB;
  string([[-half, 2.8, at], [-2.4, 2.62, at], [x, y + 0.16, at], [2.9, 2.6, at], [half, 2.8, at]], 7);
  kit.rod(look.dull, 0.005, 0.005, 0.08, x, y + 0.12, at, 0x0c0a08, undefined, 4);
  kit.rod(look.iron, 0.028, 0.035, 0.05, x, y + 0.07, at, 0x2a2018);
  kit.add(look.bulb, new THREE.SphereGeometry(0.055, 10, 8), x, y, at);
}
