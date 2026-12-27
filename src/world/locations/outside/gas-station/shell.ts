import * as THREE from 'three';
import type { Kit } from '../../../shared/kit';
import { SHOP } from '../layout';
import { show } from './atlas';
import type { Materials } from './materials';

/** The height of the ceiling. */
export const TALL = 3.8;
const [CREAM, DARK, RED, STEEL] = [0xe9e3d3, 0x22262b, 0xa8140e, 0xaab0b6];

/** A box whose picture repeats every so many metres, whatever its size. */
export function paved(kit: Kit, material: THREE.Material, size: [number, number, number], x: number, y: number, at: number, metres: number, colour?: number) {
  const shape = new THREE.BoxGeometry(...size);
  const { uv, normal } = shape.attributes;
  const [w, h, d] = size;
  for (let i = 0; i < uv.count; i++) {
    const [nx, ny] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i))];
    uv.setXY(i, (uv.getX(i) * (nx > 0.5 ? d : w)) / metres, (uv.getY(i) * (ny > 0.5 ? d : h)) / metres);
  }
  kit.add(material, shape, x, y, at, undefined, colour);
}

/** Floor, ceiling and its lamps, the walls with their band, and the glazed front. back: the wall of the lot. */
export function buildShell(kit: Kit, look: Materials, back: number) {
  const { half: wide, deep, door } = SHOP;
  const [front, inside] = [back + deep, back + deep / 2];
  paved(kit, look.floor, [wide * 2, 0.02, deep], 0, 0.03, inside, 1.2, 0xc8c6c0);
  paved(kit, look.ceiling, [wide * 2 + 0.3, 0.2, deep + 0.2], 0, TALL + 0.1, inside, 1.2, 0xd0d0cc);
  kit.box(look.wall, [wide * 2, TALL, 0.1], 0, TALL / 2, back + 0.2, CREAM);
  for (const side of [-wide, wide]) kit.box(look.wall, [0.2, TALL, deep], side, TALL / 2, inside, CREAM);
  // a skirting of steel, and the band of the house colour high round the walls
  for (const [y, tall, out, colour] of [[0.1, 0.2, 0.012, DARK], [2.92, 0.32, 0.008, RED], [2.71, 0.03, 0.01, STEEL]]) {
    kit.box(look.plain, [wide * 2 - 0.2, tall, out], 0, y, back + 0.25 + out / 2, colour);
    for (const side of [-1, 1]) kit.box(look.plain, [out, tall, deep - 0.1], side * (wide - 0.1 - out / 2), y, inside, colour);
  }
  // flat lamps set in the ceiling, each in its frame
  for (const x of [-7.8, -3.9, 0, 3.9, 7.8]) {
    for (const at of [inside - 2.1, inside + 1.9]) {
      kit.box(look.metal, [1.26, 0.012, 0.66], x, TALL - 0.004, at, STEEL);
      kit.box(look.glow, [1.18, 0.012, 0.58], x, TALL - 0.012, at, 0xfff8ec);
    }
  }
  // the front: a low plinth, glass to the beam in slim frames, and the doorway in the middle
  for (const side of [-1, 1]) {
    const length = wide - door;
    const x = side * (door + length / 2);
    kit.box(look.metal, [length, 0.5, 0.2], x, 0.25, front, 0x5a5e64);
    kit.add(look.glass, new THREE.PlaneGeometry(length, 2.5), x, 1.75, front);
    for (let k = 0; k <= 4; k++) kit.box(look.metal, [0.05, 2.5, 0.09], side * (door + (length / 4) * k), 1.75, front, STEEL);
    kit.box(look.metal, [length, 0.05, 0.09], x, 0.52, front, STEEL);
  }
  kit.box(look.plain, [wide * 2, 0.8, 0.22], 0, 3.4, front, 0xd8d8d4);
  kit.box(look.metal, [wide * 2 + 0.3, 0.8, 0.3], 0, TALL + 0.6, front, 0x3a3e44);
  for (const [y, colour] of [[3.02, 0xff2a1c], [3.8, 0xfff0d0], [TALL + 1.02, 0xff2a1c]]) kit.box(look.glow, [wide * 2, 0.035, 0.03], 0, y, front + 0.155, colour);
  const sign = (shape: THREE.PlaneGeometry, region: Parameters<typeof show>[1], x: number, y: number, at: number) => kit.add(look.signs.material, show(shape, region), x, y, at);
  sign(new THREE.PlaneGeometry(9, 0.75), look.signs.mart, 0, TALL + 0.6, front + 0.17);
  sign(new THREE.PlaneGeometry(2.4, 0.5), look.signs.open, 0, 3.4, front + 0.13);
  const { poster0, poster1, poster2, poster3 } = look.signs;
  [poster0, poster1, poster2, poster3].forEach((region, i) => sign(new THREE.PlaneGeometry(1.1, 1.35), region, [-8.4, -4.4, 4.4, 8.4][i], 1.9, front + 0.05));
}
