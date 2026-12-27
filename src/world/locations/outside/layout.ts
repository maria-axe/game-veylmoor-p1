/** The plan of the streets, seen from above; z is measured from the middle of the garage. */
export const SIDEWALK = 4;
export const ROAD = 18;
const STREET = ROAD + 2 * SIDEWALK;

/** How wide the road swings round the four far corners, and the buildings inside that bend. */
export const BEND = 18;
export const CORNER = BEND - STREET / 2;
export const OUTER_CORNER = BEND + STREET / 2;

/** Her building. */
export const BLOCK = { west: -8.4, east: 18, half: 14 };
/** The block across the street from the way out of the garage. */
export const SECOND = { west: BLOCK.west - STREET - 26, east: BLOCK.west - STREET };
/** Where the houses closing the streets begin. */
export const OUTER = { west: SECOND.west - STREET, east: BLOCK.east + STREET, half: BLOCK.half + STREET };

/** Middles of the roads that run along z, and of those that run along x. */
export const ROADS_X = [SECOND.west - STREET / 2, BLOCK.west - STREET / 2, BLOCK.east + STREET / 2];
export const ROADS_Z = [-BLOCK.half - STREET / 2, BLOCK.half + STREET / 2];
/** From the middle of a road to the middle of each lane. */
export const LANE = 4.5;

/**
 * The avenue that leaves the western street westwards, at the middle of the garage along z:
 * half its width with and without the pavements, half the median, and where it ends.
 */
export const AVENUE = {
  half: 27.5,
  road: 21.5,
  median: 2,
  end: OUTER.west - 420,
  crossings: [OUTER.west - 95, OUTER.west - 205, OUTER.west - 315],
  /** The gap in the north side where the gas station stands, and how far back it goes. */
  station: { from: OUTER.west - 172, to: OUTER.west - 128, back: 47.5 },
};
/** The shop of that station: half its width, how deep it is from the back wall of the lot, and half its doorway. */
export const SHOP = { half: 11, deep: 9, door: 1.2 };
/** Its row of fridges: the middle of each from the middle of the shop, half a width, and how far their middle and front stand from the back wall. */
export const FRIDGES = { doors: [-1.6, 0, 1.6, 3.2], half: 0.8, middle: 0.6, front: 0.9 };
/** From its middle to the middle of each of the four lanes of one way; past them, cars stand. */
export const AVENUE_LANES = [4.3, 8.5, 12.7, 16.9];
/** Half the width of one of them. */
export const HALF_LANE = 2.1;

export const DEPTH = 5;
export const GATE_HALF = 1.9;

export interface Crossing {
  x: number;
  z: number;
  /** Where its streets lead: unit steps from the middle. */
  arms: [number, number][];
}

/** The far corners are bends; only the road past the way out of the garage has crossings. */
export const CROSSINGS: Crossing[] = ROADS_Z.map((z, j) => ({
  x: ROADS_X[1],
  z,
  arms: [
    [0, j === 0 ? 1 : -1],
    [-1, 0],
    [1, 0],
  ],
}));
