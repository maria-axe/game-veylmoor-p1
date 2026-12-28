import * as THREE from 'three';

/*
 * The quieter things her face says, each a shape of it. They are small, and never quite the same on
 * both sides, or they would look put on.
 */

/** The middle of her face, half the width of her mouth, and the heights of what is on it, as in the file. */
export const FACE = { middle: 0, mouth: 0.0235, eyes: 1.558, brows: 1.5765, lips: 1.4953, chin: 1.468 };
export const EYE_CENTRES = [-0.03, 0.03];

/** What one shape does to a point of her face: how it moves. */
export type Bend = (at: THREE.Vector3, move: THREE.Vector3) => void;

const { smoothstep } = THREE.MathUtils;
export const bump = (value: number, centre: number, width: number) => Math.exp(-(((value - centre) / width) ** 2));

/** Where a point is: how far to the front, on which side, how far out, and how much of brow and mouth corner it is. */
function placeOf(p: THREE.Vector3) {
  const front = smoothstep(p.z, 0.045, 0.075);
  const out = Math.abs(p.x - FACE.middle);
  return {
    front,
    side: Math.sign(p.x - FACE.middle),
    out,
    brow: front * bump(p.y, FACE.brows + 0.002, 0.0105),
    inner: 1 - smoothstep(out, 0.008, 0.045),
    corner: front * bump(out, FACE.mouth, 0.011) * bump(p.y, FACE.lips, 0.012),
  };
}

/** Moves the edge of the upper lids of the eyes down so far; which: the share for the right and the left one. */
function narrow(p: THREE.Vector3, front: number, far: number, which: [number, number], move: THREE.Vector3) {
  EYE_CENTRES.forEach((eye, i) => {
    move.y -= front * which[i] * far * bump(p.x, eye, 0.0165) * smoothstep(p.y, FACE.eyes - 0.001, FACE.eyes + 0.005) * (1 - smoothstep(p.y, FACE.eyes + 0.008, FACE.eyes + 0.015));
  });
}

/** The corners of the mouth up and out, the cheeks with them, and the lower lids a little. */
const smile: Bend = (p, move) => {
  const { front, side, out, corner } = placeOf(p);
  const share = side > 0 ? 1 : 0.78;
  move.y += corner * 0.0049 * share;
  move.x += side * corner * 0.0026 * share;
  move.z -= corner * 0.0012 * share;
  const cheek = front * bump(out, 0.037, 0.014) * bump(p.y, FACE.lips + 0.0295, 0.013) * share;
  move.y += cheek * 0.0024;
  move.z += cheek * 0.0014;
  for (const eye of EYE_CENTRES) move.y += front * 0.001 * bump(p.x, eye, 0.0165) * bump(p.y, FACE.eyes - 0.007, 0.004);
};

/** One brow up and the other down, that eye narrower, and the mouth drawn a little to one side. */
const doubt: Bend = (p, move) => {
  const { front, side, out, brow, inner, corner } = placeOf(p);
  if (side > 0) move.y += brow * (0.0022 + 0.0024 * bump(out, 0.036, 0.016));
  else {
    move.y -= brow * (0.0012 + 0.0016 * inner);
    move.x += brow * 0.0014 * inner;
  }
  narrow(p, front, 0.0016, [1, 0.15], move);
  move.x += (side > 0 ? 0.0012 : 0.0018) * corner;
  move.y += (side > 0 ? 0.0010 : -0.0008) * corner;
};

/** The inner ends of the brows up and together, the corners of the mouth down. */
const worry: Bend = (p, move) => {
  const { front, side, brow, inner, corner } = placeOf(p);
  move.y += brow * (0.0046 * inner - 0.0010);
  move.x -= side * brow * 0.0015 * inner;
  narrow(p, front, 0.0009, [1, 0.8], move);
  move.y -= corner * 0.0025;
  move.x -= side * corner * 0.0006;
};

/** The brows down and together, the eyes narrower, the lips pressed thin. */
const stern: Bend = (p, move) => {
  const { front, side, out, brow, inner, corner } = placeOf(p);
  move.y -= brow * (0.0012 + 0.0024 * inner);
  move.x -= side * brow * 0.0020 * inner;
  narrow(p, front, 0.0018, [1, 1], move);
  const lips = front * bump(p.y, FACE.lips, 0.011) * (1 - smoothstep(out, 0.02, 0.032));
  move.y -= (p.y - FACE.lips) * 0.2 * lips;
  move.y -= corner * 0.0010;
};

export const EXPRESSIONS = { smile, doubt, worry, stern };
export type Mood = keyof typeof EXPRESSIONS;
export const MOODS = Object.keys(EXPRESSIONS) as Mood[];
/** What her face says, and how much of it, from 0 to 1. */
export interface Expression {
  mood: Mood;
  share: number;
}
