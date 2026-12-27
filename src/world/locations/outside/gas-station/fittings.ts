import * as THREE from 'three';
import type { Kit } from '../../../shared/kit';
import { show } from './atlas';
import { bottle, carton, magazine, priceStrip, stockShelf } from './goods';
import type { Materials } from './materials';

const [STEEL, WHITE, DARK, RED, WOOD] = [0x9aa0a6, 0xd4d3ce, 0x22262b, 0xa8140e, 0x8a6a48];

/** Three gondolas of shelves, stocked on both sides. at: their middle. */
export function buildGondolas(kit: Kit, look: Materials, xs: number[], at: number) {
  for (const x of xs) {
    kit.box(look.plain, [0.1, 1.55, 5], x, 0.82, at, WHITE);
    kit.box(look.plain, [0.8, 0.1, 5], x, 0.09, at, DARK);
    for (const end of [-2.52, 2.52]) kit.box(look.metal, [0.84, 1.62, 0.04], x, 0.85, at + end, STEEL);
    for (const side of [-1, 1]) {
      const turn = (side * Math.PI) / 2;
      for (const y of [0.16, 0.66, 1.14]) {
        kit.box(look.metal, [0.36, 0.025, 5], x + side * 0.22, y - 0.013, at, STEEL);
        priceStrip(kit, look, x + side * 0.403, y - 0.03, at, 4.96, turn);
        stockShelf(kit, look, [x + side * 0.3, y, at + side * 2.45], 4.9, turn, y > 1 ? 0.24 : 0.4);
      }
    }
    for (const side of [-1, 1]) kit.add(look.signs.material, show(new THREE.PlaneGeometry(0.72, 0.3), look.signs.snacks), x, 1.82, at + 2.5 + side * 0.012, [0, side < 0 ? Math.PI : 0, 0]);
  }
}

/** Behind the attendant: a cupboard below, shelves of small bottles, boxes and magazines above, lit from over them. */
export function buildBackWall(kit: Kit, look: Materials, x: number, at: number) {
  const { random } = kit;
  const facing = -Math.PI / 2;
  kit.box(look.plain, [0.05, 2.45, 4.1], x + 0.22, 1.22, at, DARK);
  kit.box(look.plain, [0.46, 0.52, 4.1], x, 0.26, at, WOOD);
  for (let k = -1; k <= 1; k++) kit.box(look.metal, [0.012, 0.02, 0.3], x - 0.237, 0.4, at + k * 1.3, STEEL);
  for (let k = -1.5; k <= 1.5; k++) kit.box(look.plain, [0.008, 0.46, 0.014], x - 0.232, 0.26, at + k * 1.36, DARK);
  for (const end of [-2.05, 0, 2.05]) kit.box(look.metal, [0.44, 2.45, 0.035], x + 0.02, 1.22, at + end, STEEL);
  for (const y of [0.56, 1.02, 1.5, 1.96]) {
    kit.box(look.metal, [0.4, 0.022, 4.08], x + 0.02, y - 0.011, at, STEEL);
    priceStrip(kit, look, x - 0.183, y - 0.028, at, 4.04, facing);
  }
  for (const half of [-1.02, 1.02]) {
    // boxes and tins
    stockShelf(kit, look, [x - 0.08, 0.56, at + half - 0.98], 1.96, facing, 0.4);
    stockShelf(kit, look, [x - 0.08, 1.96, at + half - 0.98], 1.96, facing, 0.24);
    // small bottles, two rows of them
    let kind = 0;
    for (let i = 0; i < 19; i++) {
      if (i % 4 === 0) kind = Math.floor(random() * look.labels.drinks.length);
      for (const deep of i % 2 ? [0] : [0, 1]) bottle(kit, look, [x - 0.1 + deep * 0.17, 1.02 + deep * 0.04, at + half - 0.9 + i * 0.1 + deep * 0.05, facing], (kind + deep * 3) % 8, 0.75);
    }
    for (let i = 0; i < 9; i++) magazine(kit, look, x - 0.1, 1.5, at + half - 0.86 + i * 0.215, facing, 0.16, 0.2);
  }
  kit.box(look.plain, [0.5, 0.14, 4.2], x - 0.02, 2.52, at, RED);
  kit.box(look.glow, [0.06, 0.025, 4], x - 0.22, 2.438, at, 0xfff4e2);
}

/** A rack of magazines in three slanted steps, its front towards the shop. */
export function buildMagazineRack(kit: Kit, look: Materials, x: number, at: number) {
  const { random } = kit;
  const back = Math.PI;
  kit.box(look.plain, [2.1, 1.5, 0.05], x, 0.75, at + 0.2, DARK);
  for (const end of [-1.06, 1.06]) kit.box(look.metal, [0.035, 1.55, 0.44], x + end, 0.775, at, STEEL);
  for (let i = 0; i < 3; i++) {
    const [y, out] = [0.22 + i * 0.4, at - 0.18 + i * 0.12];
    kit.box(look.metal, [2.1, 0.02, 0.14], x, y, out + 0.04, STEEL);
    kit.box(look.metal, [2.1, 0.06, 0.008], x, y + 0.035, out - 0.03, STEEL);
    for (let k = 0; k < 8; k++) {
      if (random() < 0.06) continue;
      magazine(kit, look, x - 0.91 + k * 0.26, y + 0.015, out, back, 0.28, 0.235);
    }
  }
  kit.add(look.signs.material, show(new THREE.PlaneGeometry(1.5, 0.25), look.signs.magazines), x, 1.66, at + 0.16, [0, back, 0]);
}

/** The coffee corner along a side wall: counter, machine, cups and lids. Its front looks towards +x. */
export function buildCoffee(kit: Kit, look: Materials, x: number, at: number) {
  const facing = Math.PI / 2;
  kit.box(look.plain, [0.62, 0.92, 2.2], x, 0.46, at, WOOD);
  kit.box(look.plain, [0.68, 0.045, 2.26], x + 0.02, 0.945, at, DARK);
  // the machine: a steel cabinet with its screen, two spouts and the drip tray
  kit.box(look.metal, [0.42, 0.62, 0.55], x - 0.06, 1.28, at - 0.55, 0xa8acb0);
  kit.box(look.plain, [0.02, 0.2, 0.4], x + 0.155, 1.45, at - 0.55, DARK);
  kit.box(look.glow, [0.006, 0.09, 0.2], x + 0.168, 1.47, at - 0.55, 0x3a9a78);
  for (const side of [-0.1, 0.1]) kit.rod(look.metal, 0.02, 0.014, 0.07, x + 0.2, 1.24, at - 0.55 + side, 0x33363a);
  kit.box(look.metal, [0.22, 0.025, 0.4], x + 0.22, 0.985, at - 0.55, 0x44484c);
  for (let i = 0; i < 3; i++) {
    const [cz, high] = [at + 0.1 + i * 0.16, 0.22 + (i % 2) * 0.06];
    kit.rod(look.plain, 0.055, 0.04, high, x + 0.05, 0.968 + high / 2, cz, 0xe2d8c6, undefined, 12);
  }
  kit.rod(look.plain, 0.06, 0.06, 0.05, x + 0.1, 0.995, at + 0.65, DARK, undefined, 12);
  for (let i = 0; i < 6; i++) carton(kit, look, [x - 0.14, 0.968, at + 0.62 + i * 0.075, facing], 4 + (i % 2), 0.07, 0.09, 0.05);
  kit.add(look.signs.material, show(new THREE.PlaneGeometry(1.6, 0.27), look.signs.coffee), x - 0.32, 2.05, at, [0, facing, 0]);
}
