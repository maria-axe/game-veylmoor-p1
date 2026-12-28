import * as THREE from 'three';
import { bump } from './expressions';

/*
 * A mouth that opens, for a face that was made in one piece with its lips shut: where to cut it, how it moves
 * when it speaks and what is inside. All of it by the measures of the face it was first made for; other-mouth.ts
 * fits it to others.
 */

/** The middle of that face, half the width of its mouth, and the heights of its lips and chin. */
export const FACE = { middle: 0.003, mouth: 0.0245, lips: 1.4675, chin: 1.425 };
const { middle: MIDDLE, mouth: MOUTH, lips: LIPS, chin: CHIN } = FACE;
const { smoothstep, damp, clamp } = THREE.MathUtils;
const HINGE = new THREE.Vector3(MIDDLE, 1.495, 0.022);
const ACROSS = new THREE.Vector3(1, 0, 0);
/** What counts as on the line of the lips: the cuts are straight and the line is not. */
const NEAR = 3e-4;

/** The line between her lips, turned down a little at the corners. */
const seam = (x: number) => LIPS - 1.6 * (x - MIDDLE) ** 2;

/** Where a point is about the closed mouth: 1 on the slit and growing outwards, and from -1 to 1 along it. */
function roundMouth(p: THREE.Vector3) {
  const [x, y] = [p.x - MIDDLE, p.y - seam(p.x)];
  const [right, left] = [Math.hypot(x + MOUTH, y), Math.hypot(x - MOUTH, y)];
  return { ring: (right + left) / (2 * MOUTH), across: (right - left) / (2 * MOUTH) };
}
/** Only about the mouth, and no further. */
const AROUND = 1.32;

type Height = (at: THREE.Vector3) => number;
/** Lines to cut the skin along, for the lips to part and open round. */
export const MOUTH_CUTS: Height[] = [
  (at) => at.y - seam(at.x),
  // rings about the mouth and lines across its lips, for it to open round
  ...[1.03, 1.1, 1.2, AROUND].map((ring): Height => (at) => (at.z < 0.05 ? 1 : roundMouth(at).ring - ring)),
  ...[-0.97, -0.87, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.87, 0.97].map((share): Height => (at) => {
    const { ring, across } = roundMouth(at);
    return at.z < 0.05 ? 1 : Math.max(across - share, ring - AROUND);
  }),
];

/** Parts the lips: along their line the lower one gets points of its own. Call after the cuts. */
export function partLips(mesh: THREE.SkinnedMesh) {
  const { geometry } = mesh;
  const { position } = geometry.attributes;
  const index = Array.from(geometry.index!.array);
  const at = new THREE.Vector3();
  const isOnLine = (i: number) => {
    at.fromBufferAttribute(position as THREE.BufferAttribute, i);
    return at.z > 0.06 && Math.abs(at.x - MIDDLE) < MOUTH && Math.abs(at.y - seam(at.x)) < NEAR;
  };
  const twins = new Map<number, number>();
  let count = position.count;
  for (let t = 0; t < index.length; t += 3) {
    const corners = [0, 1, 2].map((k) => index[t + k]);
    const middle = corners.reduce((sum, i) => sum + position.getY(i) - seam(position.getX(i)), 0);
    if (middle >= 0) continue;
    corners.forEach((i, k) => {
      if (!isOnLine(i)) return;
      if (!twins.has(i)) twins.set(i, count++);
      index[t + k] = twins.get(i)!;
    });
  }
  for (const [name, old] of Object.entries(geometry.attributes)) {
    const array = new (old.array.constructor as new (length: number) => THREE.TypedArray)(count * old.itemSize);
    array.set(old.array);
    for (const [from, to] of twins) for (let k = 0; k < old.itemSize; k++) array[to * old.itemSize + k] = old.array[from * old.itemSize + k];
    geometry.setAttribute(name, new THREE.BufferAttribute(array, old.itemSize, old.normalized));
  }
  geometry.setIndex(index);
  geometry.userData.lowerLip = new Set(twins.values());
}

/** Half the height of the inside of her mouth when it is shut: more would show under her chin. */
const DEEP = 0.021;
/** And half its width. */
const WIDE = 0.026;

/** The inside of her mouth: it is only seen once the lips part. uneven: how much the teeth differ at their edges. */
export function createMouth(uneven = 1) {
  const mouth = new THREE.Group();
  // red flesh by the lips and below, where the tongue lies, and dark towards the throat
  const bowl = new THREE.SphereGeometry(1, 28, 20);
  const { position } = bowl.attributes;
  const shades = Array.from({ length: position.count }, (_, i) => {
    const light = (0.4 + 0.6 * smoothstep(position.getZ(i), -1, 0.2)) * smoothstep(-position.getY(i), -0.35, 0.6);
    return [0.02 + 0.34 * light, 0.006 + 0.09 * light, 0.006 + 0.08 * light];
  });
  bowl.setAttribute('color', new THREE.Float32BufferAttribute(shades.flat(), 3));
  const inside = new THREE.Mesh(bowl, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.BackSide }));
  inside.scale.set(WIDE, DEEP, 0.034);
  inside.position.set(MIDDLE, LIPS - 0.0085, 0.0705);
  const enamel = new THREE.MeshStandardMaterial({ color: 0x968873, roughness: 0.6, side: THREE.DoubleSide });
  /** An arc of teeth, scalloped at its edge. */
  const row = (width: number, height: number, isUpper: boolean) => {
    const arc = new THREE.PlaneGeometry(width, height, 64, 3);
    const at = arc.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const [x, y] = [at.getX(i), at.getY(i)];
      const tooth = Math.abs(Math.sin(((x + width / 2) / width) * Math.PI * 7));
      const isEdge = isUpper ? y < -height * 0.4 : y > height * 0.4;
      at.setXYZ(i, x, isEdge ? y + (isUpper ? 1 : -1) * 0.0007 * uneven * (1 - tooth) : y, -26 * x * x - 0.0006 * (1 - tooth) ** 4);
    }
    arc.computeVertexNormals();
    return new THREE.Mesh(arc, enamel);
  };
  const upper = row(0.035, 0.0085, true);
  upper.position.set(MIDDLE, LIPS + 0.0014, 0.0975);
  const lower = row(0.03, 0.007, false);
  lower.position.set(MIDDLE, LIPS - 0.0095, 0.092);
  // the tongue, low behind the teeth
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), new THREE.MeshStandardMaterial({ color: 0x7d3230, roughness: 0.72 }));
  tongue.scale.set(0.0125, 0.0052, 0.021);
  tongue.position.set(MIDDLE, LIPS - 0.0145, 0.0665);
  mouth.add(inside, upper, lower, tongue);
  return { mouth, inside, teeth: [upper, lower], jaw: [lower, tongue] };
}

/** Speaking: the jaw a little down, the lips apart. */
export function talk(p: THREE.Vector3, isLower: boolean, move: THREE.Vector3) {
  const front = smoothstep(p.z, 0.03, 0.065);
  if (!front) return;
  const out = Math.abs(p.x - MIDDLE);
  const below = seam(p.x) - p.y;
  const joined = Math.max(0, 1 - (out / MOUTH) ** 2) ** 0.7;
  if (isLower || below > NEAR) {
    const share = Math.max(joined, smoothstep(below, 0.002, 0.03)) * (1 - smoothstep(out, 0.028, 0.055)) * smoothstep(p.y, CHIN - 0.04, CHIN - 0.01);
    move.y -= front * 0.0078 * share;
    move.z -= front * 0.0018 * share;
  } else move.y += front * 0.0013 * joined * bump(p.y, LIPS + 0.002, 0.007);
}

/** The lips drawn in and forward, as for an "o". */
export function round(p: THREE.Vector3, _: boolean, move: THREE.Vector3) {
  const front = smoothstep(p.z, 0.05, 0.075);
  const near = front * bump(p.y, LIPS - 0.001, 0.013) * (1 - smoothstep(Math.abs(p.x - MIDDLE), 0.02, 0.04));
  move.x -= (p.x - MIDDLE) * 0.24 * near;
  move.z += 0.0028 * near;
}

/** How far the jaw is down and how far the lips are drawn in, from 0 to 1. */
export interface Speech {
  talk: number;
  round: number;
}

/** Lets them follow the voice, from 0 to 1: the lips part quicker than they close, and not every sound has the same shape. */
export function speak(now: Speech, voice: number, time: number, dt: number) {
  now.talk = damp(now.talk, voice, voice > now.talk ? 26 : 15, dt);
  now.round = damp(now.round, voice * clamp(0.5 + 0.75 * Math.sin(time * 7.3) * Math.sin(time * 4.1 + 1), 0, 1), 12, dt);
}

/** What moves of the inside when the jaw is so far down, in radians. */
export function dropJaw(jaw: THREE.Object3D[], rest: THREE.Vector3[], angle: number) {
  jaw.forEach((part, i) => part.position.copy(rest[i]).sub(HINGE).applyAxisAngle(ACROSS, angle).add(HINGE));
}
/** How far that is at the loudest of what is said. */
export const SAID = 0.09;
