import type { Builder } from '../shared/builder';
import { createMaterial } from '../shared/materials';
import type { Fixture } from './light-switch';

/** Flat ceiling lamp; returns the glowing part for a light switch. */
export function createCeilingLamp(builder: Builder, x: number, z: number): Fixture {
  const glass = createMaterial({ color: 0xcfc8b8, emissive: 0xffe2b8 });
  builder.cylinder(0.17, 0.2, 0.07, glass, [x, 2.66, z]).castShadow = false;
  return [glass, 0.9];
}
