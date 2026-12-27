/** Half the shack's width, how deep it is, its height, and half the doorway. */
export const WIDE = 5;
export const DEEP = 7;
export const TALL = 3.2;
export const DOOR = 0.9;
/** Metres from the middle of the road: the pumps and the front wall. */
export const PUMPS_AT = -11;
export const FRONT = -19;
export const BACK = FRONT - DEEP;
export const INSIDE = FRONT - DEEP / 2;
export const COUNTER_AT = BACK + 2.3;
/** The top of the counter. */
export const COUNTER_TOP = 1.075;
/** The ridge of the house, and how high its roof leaves the tops of the side walls. */
export const RIDGE = 7;
export const EAVE = TALL + 0.06;
/** The canopy over the pumps: half the width between its posts, how far out it runs, its eaves and ridge. */
export const CANOPY = { half: 4.9, from: FRONT + 0.05, to: -10.5, eave: 2.95, ridge: 5.7 };
/** Where its posts stand, across and from the road. */
export const POSTS = [-CANOPY.half, CANOPY.half].flatMap((x): [number, number][] => [
  [x, PUMPS_AT + 0.05],
  [x, FRONT + 3.6],
]);
/** The poles of the line along the road, back from the way in and out of the pumps. */
export const POLES: [number, number][] = [
  [-20, -12.6],
  [19.5, -12.4],
];
