import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Builder, Vec3 } from '../../../shared/builder';
import { Kit } from '../../../shared/kit';
import { AVENUE } from '../layout';
import { show, type Region } from './atlas';
import type { Materials } from './materials';
import { paved } from './shell';
import type { Site } from '.';

const [WHITE, DARK, RED, STEEL] = [0xd8dade, 0x22262b, 0xa8140e, 0xaab0b6];

/** The lot, the slim roof over two islands of flat pumps, and the tall sign. */
export function buildForecourt(builder: Builder, z: number, { from, to, back }: Site, look: Materials, random: () => number) {
  const { half } = AVENUE;
  const middle = (from + to) / 2;
  const width = to - from;
  const block = (size: Vec3, x: number, at: number) => builder.walls.add(builder.solid(size, [middle + x, size[1] / 2, z + at]).handle);
  const lot = builder.group([middle, 0, z]);
  const kit = new Kit(random);
  const sign = (region: Region, w: number, h: number, x: number, y: number, at: number, turn = 0) => kit.add(look.signs.material, show(new THREE.PlaneGeometry(w, h), region), x, y, at, [0, turn, 0]);

  // the forecourt, from the pavement to the back wall; the ground of the avenue ends half way
  paved(kit, look.concrete, [width, 0.05, back - half], 0, 0, -(half + back) / 2, 4, 0x9a968e);
  builder.solid([width, 0.2, back - half], [middle, -0.11, z - (half + back) / 2]);
  // yellow lines showing the way past each pump
  for (const at of [-2.6, -7.6]) kit.box(look.plain, [26, 0.006, 0.14], 0, 0.028, -half + at, 0xc89812);
  // walls of brick round the lot
  paved(kit, look.brick, [width, 5, 0.3], 0, 2.5, -back, 2.4, 0xb0a098);
  block([width, 5, 0.3], 0, -back);
  const deep = back - half - 5;
  for (const side of [-width / 2, width / 2]) {
    paved(kit, look.brick, [0.3, 5, deep], side, 2.5, -back + deep / 2, 2.4, 0xb0a098);
    block([0.3, 5, deep], side, -back + deep / 2);
  }

  // the roof over the pumps: a thin white deck, its edge banded in red with lines of light
  const roofAt = -half - 4;
  kit.box(look.plain, [24, 0.3, 9], 0, 5.34, roofAt, WHITE);
  for (const side of [-4.55, 4.55]) {
    kit.box(look.metal, [24.2, 0.46, 0.1], 0, 5.4, roofAt + side, 0xc8ccd0);
    kit.box(look.plain, [24.22, 0.1, 0.11], 0, 5.24, roofAt + side, RED);
    kit.box(look.glow, [24.24, 0.03, 0.04], 0, 5.16, roofAt + side * 1.012, 0xfff4e0);
  }
  for (const side of [-12.05, 12.05]) {
    kit.box(look.metal, [0.1, 0.46, 9.2], side, 5.4, roofAt, 0xc8ccd0);
    kit.box(look.plain, [0.11, 0.1, 9.22], side, 5.24, roofAt, RED);
    kit.box(look.glow, [0.04, 0.03, 9.22], side * 1.006, 5.16, roofAt, 0xfff4e0);
  }
  sign(look.signs.fuel, 6, 0.42, 0, 5.43, roofAt + 4.61);
  for (let x = -9; x <= 9; x += 6) {
    for (const at of [-2.2, 2.2]) {
      kit.box(look.metal, [1.32, 0.03, 0.62], x, 5.18, roofAt + at, STEEL);
      kit.box(look.glow, [1.22, 0.012, 0.52], x, 5.16, roofAt + at, 0xfff6e6);
    }
  }
  for (const x of [-7, 7]) builder.lights.add(0xf4f7ff, 30, 15, [middle + x, 4.6, z + roofAt]).fade = 10;

  // two islands of pumps along the road, so that she drives straight in beside them
  [-6, 6].forEach((x, i) => {
    kit.add(look.concrete, new RoundedBoxGeometry(5.4, 0.18, 1.1, 2, 0.08), x, 0.09, roofAt, undefined, 0xb8b4ac);
    for (const end of [-2.45, 2.45]) {
      kit.rod(look.metal, 0.13, 0.13, 5.1, x + end, 2.63, roofAt, 0xc8ccd0, undefined, 16);
      kit.rod(look.plain, 0.145, 0.145, 0.5, x + end, 0.55, roofAt, RED, undefined, 16);
      // a low hoop of steel to keep bumpers off
      kit.add(look.metal, new THREE.TorusGeometry(0.26, 0.035, 8, 16, Math.PI), x + end + Math.sign(end) * 0.2, 0.62, roofAt, [0, Math.PI / 2, 0], 0xd0a010);
      for (const side of [-0.26, 0.26]) kit.rod(look.metal, 0.035, 0.035, 0.44, x + end + Math.sign(end) * 0.2, 0.4, roofAt + side, 0xd0a010);
    }
    for (const along of [-1.1, 1.1]) {
      const px = x + along;
      kit.add(look.metal, new RoundedBoxGeometry(0.42, 1.5, 0.56, 2, 0.04), px, 0.93, roofAt, undefined, 0xb4b8bc);
      kit.box(look.plain, [0.44, 0.3, 0.58], px, 1.82, roofAt, RED);
      kit.box(look.glow, [0.46, 0.022, 0.6], px, 1.985, roofAt, 0xfff4e0);
      for (const side of [-1, 1]) {
        const face = roofAt + side * 0.284;
        kit.box(look.plain, [0.36, 0.86, 0.012], px, 1.18, face, DARK);
        sign(look.signs.screen, 0.26, 0.39, px, 1.36, face + side * 0.008, side < 0 ? Math.PI : 0);
        // keys, the slot for a card and the grade buttons
        for (let k = 0; k < 12; k++) kit.box(look.metal, [0.035, 0.025, 0.012], px - 0.075 + (k % 3) * 0.045, 1.08 - Math.floor(k / 3) * 0.036, face + side * 0.008, STEEL);
        kit.box(look.glow, [0.05, 0.008, 0.008], px + 0.1, 1.04, face + side * 0.008, 0x40ff90);
        for (let k = -1; k <= 1; k++) kit.box(look.plain, [0.07, 0.05, 0.016], px + k * 0.095, 0.85, face + side * 0.006, [0x2a7a3a, 0x2a4a9a, 0x151515][k + 1]);
        // the nozzle in its holder, and its hose looping down to the foot
        kit.box(look.plain, [0.07, 0.16, 0.08], px + 0.235, 1.1, roofAt + side * 0.16, DARK);
        kit.rod(look.metal, 0.016, 0.016, 0.16, px + 0.27, 1.19, roofAt + side * 0.16, STEEL, [0, 0, -0.8]);
        const hose = new THREE.CatmullRomCurve3([[0.235, 1.03, 0.16], [0.34, 0.7, 0.2], [0.33, 0.28, 0.2], [0.24, 0.24, 0.16], [0.2, 0.45, 0.12]].map(([a, b, c]) => new THREE.Vector3(a, b, c * side)));
        kit.add(look.plain, new THREE.TubeGeometry(hose, 20, 0.022, 6), px, 0, roofAt, undefined, 0x0c0d0e);
      }
    }
    for (const side of [-1, 1]) sign(i ? look.signs.two : look.signs.one, 0.55, 0.55, x + 2.45, 4.3, roofAt + side * 0.19, side < 0 ? Math.PI : 0);
    block([5.3, 1.8, 0.7], x, roofAt);
  });

  // the tall sign, in the corner beside the shop, out of the way in: the name over the prices on a slim slab
  const signX = width / 2 - 0.8;
  const signAt = -back + 10;
  kit.box(look.metal, [0.26, 9.3, 2.4], signX, 4.65, signAt, 0x3a3e44);
  for (const side of [-1.22, 1.22]) kit.box(look.glow, [0.05, 6, 0.03], signX, 6.3, signAt + side, 0xff2a1c);
  kit.box(look.glow, [0.3, 0.04, 2.5], signX, 9.32, signAt, 0xfff0d0);
  block([0.4, 3, 2.4], signX, signAt);
  for (const side of [-1, 1]) {
    sign(look.signs.logo, 2.3, 1.84, signX + side * 0.136, 8.15, signAt, (side * Math.PI) / 2);
    sign(look.signs.prices, 2.3, 2.69, signX + side * 0.136, 5.4, signAt, (side * Math.PI) / 2);
  }
  kit.build(lot);
}
