import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Old fridge with magnets. */
export function createFridge(builder: Builder) {
  const enamel = createMaterial({ color: 0xc8cfc4, roughness: 0.25, metalness: 0.2 });
  builder.roundedBox([0.7, 1.75, 0.7], enamel, [5.03, 0.875, -6.7], 0.1);
  builder.box([0.01, 0.012, 0.66], createMaterial({ color: 0x17120f, roughness: 0.6 }), [4.675, 1.2, -6.7]);
  for (const y of [0.95, 1.42]) builder.box([0.04, 0.28, 0.035], builder.steel, [4.66, y, -6.45]);
  builder.solid([0.7, 1.75, 0.7], [5.03, 0.875, -6.7]);
  const { random } = builder;
  for (let i = 0; i < 5; i++) {
    const magnet = createMaterial({ color: [0xd9c46a, 0xc46a5a, 0x6a9ac4][i % 3] });
    builder.box([0.005, 0.09, 0.07], magnet, [4.672, 1.35 + random() * 0.3, -6.95 + random() * 0.4]);
  }
}
