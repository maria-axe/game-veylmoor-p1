import { createSeat } from '../../../props/seat';
import type { Builder } from '../../../shared/builder';
import { createPhotoMaterial } from '../../../shared/materials';
import type { RooftopMaterials } from './rooftop-materials';
import { createUmbrella } from './umbrella';

/** Oiled wood and cloth, shared by the loungers and the sofa. */
const createFinishes = () => ({
  teak: createPhotoMaterial('floor', 0.6, 0.6, 0xe0a878),
  linen: createPhotoMaterial('linen', 3, 3, 0xe6ddcc),
});

type Finishes = ReturnType<typeof createFinishes>;

/**
 * Loungers by the pool, tables with umbrellas and the sofa near the elevator.
 * Returns the places to sit.
 */
export function createSeating(builder: Builder, z: number, materials: RooftopMaterials) {
  const finishes = createFinishes();
  for (const x of [-3.4, -1.6, 0.2]) createLounger(builder, x, z + 0.55, Math.PI, finishes);
  createTable(builder, -3, z + 4.3, materials);
  createTable(builder, 1.2, z + 4.3, materials);
  createSofa(builder, 5.6, z + 5.95, finishes);
  builder.place('gothic_coffee_table', { x: 5.6, z: z + 4.5, scale: 0.4, solid: true });
  return [
    ...[-3.4, -1.6, 0.2].map((x) => createSeat(x, 0.4, z + 0.7, Math.PI, true)),
    // the two chairs of the scan stand a little askew
    ...[-3, 1.2].flatMap((x) => [createSeat(x + 0.65, 0.45, z + 4.19, -1.245), createSeat(x - 0.61, 0.45, z + 4.31, 1.447)]),
    ...[-0.77, 0, 0.77].map((x) => createSeat(5.6 + x, 0.46, z + 5.95, Math.PI)),
  ];
}

/** Slatted wooden frame with a thick mattress and a raised back. */
function createLounger(builder: Builder, x: number, z: number, turn: number, { teak, linen }: Finishes) {
  const group = builder.group([x, 0, z], turn);
  for (const side of [-0.32, 0.32]) builder.roundedBox([0.06, 0.09, 1.8], teak, [side, 0.27, 0], 0.015, group);
  for (let i = 0; i < 12; i++) builder.roundedBox([0.62, 0.025, 0.09], teak, [0, 0.3, -0.15 + i * 0.092], 0.008, group);
  const back = builder.group([0, 0.3, -0.22], 0, group);
  back.rotation.x = 0.65;
  for (let i = 0; i < 7; i++) builder.roundedBox([0.62, 0.025, 0.08], teak, [0, 0, -0.06 - i * 0.092], 0.008, back);
  builder.roundedBox([0.58, 0.09, 1.08], linen, [0, 0.36, 0.33], 0.04, group);
  builder.roundedBox([0.58, 0.09, 0.66], linen, [0, 0.06, -0.33], 0.04, back);
  builder.roundedBox([0.4, 0.1, 0.18], linen, [0, 0.14, -0.55], 0.05, back);
  for (const lx of [-0.32, 0.32]) for (const lz of [-0.8, 0.8]) builder.roundedBox([0.07, 0.27, 0.07], teak, [lx, 0.135, lz], 0.012, group);
  builder.solid([0.7, 0.6, 1.75], [x, 0.3, z]);
}

/** A scanned folding table and its two chairs, under an umbrella. */
function createTable(builder: Builder, x: number, z: number, materials: RooftopMaterials) {
  builder.place('outdoor_table_chair_set_01', { x, z, turn: Math.PI / 2 });
  builder.solid([0.8, 0.75, 0.8], [x, 0.37, z]);
  for (const side of [-1, 1]) builder.solid([0.5, 0.9, 0.55], [x + side * 0.66, 0.45, z]);
  createUmbrella(builder, x, z, materials);
}

/** Wooden sofa with loose cushions. */
function createSofa(builder: Builder, x: number, z: number, { teak, linen }: Finishes) {
  builder.roundedBox([2.4, 0.2, 0.82], teak, [x, 0.22, z - 0.05], 0.025);
  for (let i = 0; i < 3; i++) builder.roundedBox([2.4, 0.09, 0.05], teak, [x, 0.44 + i * 0.16, z + 0.34], 0.015);
  for (const side of [-1.23, 1.23]) {
    builder.roundedBox([0.09, 0.06, 0.86], teak, [x + side, 0.6, z - 0.05], 0.02);
    for (const end of [-0.43, 0.33]) builder.roundedBox([0.08, 0.62, 0.08], teak, [x + side, 0.31, z + end], 0.015);
  }
  for (const at of [-0.77, 0, 0.77]) {
    builder.roundedBox([0.75, 0.15, 0.68], linen, [x + at, 0.39, z - 0.1], 0.065);
    builder.roundedBox([0.72, 0.42, 0.15], linen, [x + at, 0.67, z + 0.2], 0.07).rotation.x = 0.14;
  }
  builder.solid([2.55, 0.9, 0.9], [x, 0.45, z]);
}
