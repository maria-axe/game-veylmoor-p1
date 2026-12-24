import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Counter with sink and the cupboards above, along the right wall. */
export function createCounter(builder: Builder) {
  const cabinet = createMaterial({ color: 0x46574e, roughness: 0.5 });
  const top = createMaterial({ color: 0x3b332c, roughness: 0.25 });
  builder.box([0.6, 0.84, 2.1], cabinet, [5.1, 0.42, -4.9]);
  builder.box([0.66, 0.05, 2.15], top, [5.08, 0.87, -4.9]);
  for (let z = -5.7; z < -4; z += 0.52) {
    builder.box([0.02, 0.7, 0.48], cabinet, [4.79, 0.44, z]);
    builder.box([0.02, 0.02, 0.16], builder.brass, [4.77, 0.72, z]);
  }
  builder.box([0.4, 0.01, 0.5], builder.steel, [5.08, 0.9, -5.2]);
  builder.cylinder(0.015, 0.02, 0.28, builder.steel, [5.3, 1.04, -5.2]);
  builder.box([0.2, 0.025, 0.025], builder.steel, [5.21, 1.18, -5.2]);
  builder.solid([0.66, 0.9, 2.15], [5.1, 0.45, -4.9]);
  builder.box([0.36, 0.7, 2.1], cabinet, [5.23, 2.05, -4.9]);
  for (let z = -5.7; z < -4; z += 0.52) builder.box([0.02, 0.1, 0.02], builder.brass, [5.04, 1.8, z + 0.18]);
}
