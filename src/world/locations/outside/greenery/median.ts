import { Bed, type Kind } from './plants';
import type { Builder } from '../../../shared/builder';
import type { Sample } from '../road';

/** What grows between two trees, a stretch of each after the other. */
const PLANTING: Kind[][] = [
  ['periwinkle', 'periwinkle', 'fern'],
  ['gazania', 'ursinia', 'gazania'],
  ['shrub', 'fern', 'heliophila'],
  ['ursinia', 'periwinkle', 'shrub'],
];

/** Grass all over a piece of the median, taller things in drifts down its middle; wide is half its width. */
export function sow(bed: Bed, random: () => number, long: number, wide: number, place: (along: number, across: number) => [number, number, number], start: number) {
  for (let along = 0.4; along < long - 0.3; along += 0.42) {
    for (let k = 0; k < 2; k++) bed.add(random() < 0.07 ? 'dandelion' : 'grass', ...place(along + random() * 0.4, (random() * 2 - 1) * (wide - 0.35)), 0.6 + random() * 0.4);
  }
  // each drift thins out before the next one begins
  for (let along = 0.8; along < long - 0.6; along += 0.36) {
    const drift = PLANTING[(start + Math.floor(along / 9)) % PLANTING.length];
    if (random() < Math.abs(((along % 9) / 9) * 2 - 1) ** 3) continue;
    bed.add(drift[Math.floor(random() * drift.length)], ...place(along, (random() + random() - 1) * (wide - 0.7)));
  }
}

/** The same along a winding stretch of road. */
export function sowAlong(builder: Builder, samples: Sample[], z: number, wide: number, start: number) {
  const bed = new Bed(builder);
  for (let i = 0; i < samples.length - 1; i++) {
    const [a, b] = [samples[i], samples[i + 1]];
    const long = Math.hypot(b.x - a.x, b.at - a.at);
    const place = (along: number, across: number): [number, number, number] => [
      a.x + ((b.x - a.x) * along) / long + a.nx * across,
      0.05,
      z + a.at + ((b.at - a.at) * along) / long + a.nz * across,
    ];
    sow(bed, builder.random, long + 0.4, wide, place, Math.floor((start + i) / 2));
  }
  bed.finish();
}
