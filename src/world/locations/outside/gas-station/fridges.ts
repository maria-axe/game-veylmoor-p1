import * as THREE from 'three';
import type { Kit } from '../../../shared/kit';
import { FRIDGES } from '../layout';
import { show } from './atlas';
import { bottle, can, carton, priceStrip } from './goods';
import type { Materials } from './materials';

/** Tall fridges with framed glass doors, lit from inside, full of drinks. at: the middle of their depth. */
export function buildFridges(kit: Kit, look: Materials, at: number) {
  const { random } = kit;
  const [dark, seal, steel] = [0x1a1d21, 0x08090a, 0xc4c8cc];
  for (const x of FRIDGES.doors) {
    kit.box(look.glow, [1.46, 2.28, 0.02], x, 1.42, at - 0.29, 0x8fb0c8);
    for (const side of [-0.77, 0.77]) {
      kit.box(look.plain, [0.06, 2.62, 0.62], x + side, 1.31, at, dark);
      // the tube down each side of the opening
      kit.box(look.glow, [0.02, 2.2, 0.03], x + side * 0.94, 1.42, at + 0.22, 0xf4faff);
    }
    kit.box(look.plain, [1.48, 0.24, 0.62], x, 0.12, at, dark);
    for (let k = 0; k < 9; k++) kit.box(look.metal, [1.1, 0.008, 0.012], x, 0.05 + k * 0.018, at + 0.315, 0x55595e);
    kit.box(look.plain, [1.6, 0.34, 0.66], x, 2.75, at, dark);
    kit.add(look.signs.material, show(new THREE.PlaneGeometry(1.3, 0.22), look.signs.cold), x, 2.75, at + 0.333);
    for (let row = 0; row < 4; row++) {
      const y = 0.27 + row * 0.55;
      kit.box(look.metal, [1.46, 0.016, 0.5], x, y - 0.008, at - 0.03, steel);
      priceStrip(kit, look, x, y - 0.026, at + 0.225, 1.44, 0);
      // cans below, bottles above, a few of the same side by side, two deep
      let kind = 0;
      for (let i = 0; i < 9; i++) {
        if (i % 3 === 0) kind = Math.floor(random() * look.labels.drinks.length);
        for (let deep = 0; deep < 2; deep++) {
          const px = x - 0.62 + i * 0.155;
          if (row) {
            if (!deep) bottle(kit, look, [px, y, at + 0.13, 0], kind, 1.05);
          } else can(kit, look, [px, y + deep * 0.118, at + 0.13, 0], look.labels.drinks[kind], 0.033, 0.115);
        }
      }
    }
    // the door: a frame with its black seal, the pane and a long handle
    for (const side of [-0.72, 0.72]) {
      kit.box(look.metal, [0.055, 2.36, 0.05], x + side, 1.42, at + 0.31, steel);
      kit.box(look.plain, [0.012, 2.26, 0.04], x + side * 0.955, 1.42, at + 0.305, seal);
    }
    for (const y of [0.27, 2.57]) kit.box(look.metal, [1.49, 0.055, 0.05], x, y, at + 0.31, steel);
    kit.add(look.glass, new THREE.PlaneGeometry(1.4, 2.26), x, 1.42, at + 0.32);
    kit.rod(look.metal, 0.016, 0.016, 0.8, x + 0.62, 1.35, at + 0.375, 0xe0e4e8);
    for (const y of [0.99, 1.71]) kit.box(look.metal, [0.03, 0.025, 0.06], x + 0.62, y, at + 0.345, steel);
  }
}

/** A low freezer of ice cream with sliding glass lids. */
export function buildChestFreezer(kit: Kit, look: Materials, x: number, at: number) {
  const { random } = kit;
  const white = 0xd8dade;
  kit.box(look.plain, [1.8, 0.56, 0.72], x, 0.32, at, white);
  for (const side of [-0.37, 0.37]) kit.box(look.plain, [1.8, 0.28, 0.04], x, 0.74, at + side * 0.92, white);
  for (const side of [-0.88, 0.88]) kit.box(look.plain, [0.04, 0.28, 0.72], x + side, 0.74, at, white);
  kit.box(look.glow, [1.72, 0.01, 0.62], x, 0.61, at, 0x46606e);
  for (let i = 0; i < 8; i++) {
    for (let k = 0; k < 3; k++) {
      const [px, pa] = [x - 0.75 + i * 0.215, at - 0.21 + k * 0.21];
      if (random() < 0.5) can(kit, look, [px, 0.62, pa, random() * 6], look.labels.packets[(i + k * 5) % 16], 0.075, 0.12);
      else carton(kit, look, [px, 0.62, pa, 0], (i + k * 5) % 16, 0.17, 0.08, 0.15);
    }
  }
  kit.box(look.metal, [1.84, 0.035, 0.76], x, 0.045, at, 0x33363a);
  for (const side of [-0.355, 0.355]) kit.box(look.metal, [1.82, 0.035, 0.035], x, 0.895, at + side, 0x9a9ea4);
  for (const side of [-0.9, 0, 0.9]) kit.box(look.metal, [0.035, 0.035, 0.74], x + side, 0.9, at, 0x9a9ea4);
  kit.add(look.glass, new THREE.PlaneGeometry(1.76, 0.68), x, 0.9, at, [-Math.PI / 2, 0, 0]);
  kit.add(look.signs.material, show(new THREE.PlaneGeometry(0.9, 0.15), look.signs.ice), x, 0.42, at + 0.362);
}
