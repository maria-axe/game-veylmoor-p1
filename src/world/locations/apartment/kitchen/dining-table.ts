import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Table against the far wall, leaving the middle of the kitchen free. */
export function createDiningTable(builder: Builder) {
  builder.placeOn(builder.place('dining_table', { x: 3.15, z: -6.74, scale: 0.6, solid: true }), (top) => {
    builder.place('wooden_bowl_01', { x: 3.05, z: -6.8, y: top });
    builder.place('food_apple_01', { x: 3.03, z: -6.8, y: top + 0.04 });
    builder.place('wine_bottles_01', { x: 3.25, z: -7.02, y: top, scale: 0.8 });
    builder.place('russian_food_cans_01', { x: 2.7, z: -6.85, y: top });
    const glass = createMaterial({ color: 0xaecbd0, transparent: true, opacity: 0.45, roughness: 0.05 });
    builder.cylinder(0.035, 0.03, 0.12, glass, [3.5, top + 0.06, -6.65]);
  });
  builder.place('dining_chair_02', { x: 2.3, z: -6.74, turn: Math.PI / 2, solid: true });
  builder.place('dining_chair_02', { x: 4.02, z: -6.74, turn: -Math.PI / 2, solid: true });
}
