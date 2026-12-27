import * as THREE from 'three';
import { bump, EXPRESSIONS, EYE_CENTRES, FACE, MOODS, type Expression } from './expressions';
import { paintFace, type FacePaint } from './face-paint';
import { bentNormals } from './face-relief';

/*
 * The model has one face, at rest, and no bones in it. What fear does to a face is made here as two
 * more shapes of it: the eyes wide and the brows up and together, and the jaw dropped in a scream. So are
 * speech and blinking; the quieter expressions are in expressions.ts.
 */

/** In the file she faces +z, with her left at +x. The middle of her face, and the heights of what is on it. */
const { middle: MIDDLE, mouth: MOUTH, eyes: EYES, brows: BROWS, lips: LIPS, chin: CHIN } = FACE;
const HINGE = new THREE.Vector3(MIDDLE, 1.495, 0.022);
/** How far the jaw drops, in radians. */
const DROP = 0.33;
/** How long a blink takes, in seconds. */
const BLINK = 0.46;
/** How far her brows are eased up at rest. */
const EASE = 0.38;
const ACROSS = new THREE.Vector3(1, 0, 0);

/** The mouth of a scream: half its width, how high its corners are and how far its lips part from there, up and down. */
const OPEN = { half: 0.0178, corner: -0.0075, up: 0.0092, down: 0.0172 };

/** What counts as on the line of the lips: the cuts are straight and the line is not. */
const NEAR = 3e-4;

const { smoothstep } = THREE.MathUtils;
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
/** Lines to cut the skin along: the lips, and more points about the eyes and mouth for the shapes to bend. */
export const FACE_CUTS: Height[] = [
  ...[1.44, 1.452, 1.46, 1.476, 1.484, 1.522, 1.529, 1.533, 1.541, 1.545, 1.5475, 1.551, 1.558, 1.566, 1.58].map((height): Height => (at) => at.y - height),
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

/** Eyes wide, the brows raised most at their inner ends and drawn together, the lips just apart. */
function fright(p: THREE.Vector3, isLower: boolean, move: THREE.Vector3) {
  if (p.z < 0.045) return;
  const front = smoothstep(p.z, 0.045, 0.075);
  const side = Math.sign(p.x - MIDDLE);
  const out = Math.abs(p.x - MIDDLE);
  const inner = 1 - smoothstep(out, 0.008, 0.05);
  const brow = bump(p.y, BROWS + 0.002, 0.0105) * front;
  // level or rising inwards: falling inwards they would look angry
  move.y += brow * (0.0022 + 0.0062 * inner);
  move.x -= brow * side * 0.0015 * bump(out, 0.016, 0.012);
  for (const eye of EYE_CENTRES) {
    const near = bump(p.x, eye, 0.0165) * front;
    move.y += near * 0.0027 * smoothstep(p.y, EYES, EYES + 0.005) * (1 - smoothstep(p.y, EYES + 0.009, EYES + 0.02));
    move.y -= near * 0.0011 * (1 - smoothstep(p.y, EYES - 0.009, EYES - 0.004)) * smoothstep(p.y, EYES - 0.022, EYES - 0.009);
  }
  const lips = bump(p.y, LIPS, 0.011) * front;
  // the corners drawn back, the lower lip fallen
  move.x += side * lips * 0.0008 * bump(out, MOUTH, 0.01);
  move.y -= lips * 0.0014 * bump(out, MOUTH, 0.01);
  const open = Math.max(0, 1 - (out / MOUTH) ** 2) * front;
  if (isLower || p.y < seam(p.x) - NEAR) move.y -= open * 0.0024 * smoothstep(p.y, CHIN - 0.02, LIPS - 0.008);
}

/** The jaw swung down on its hinge, the mouth a tall round "o", the brows high and the eyes as wide as they go. */
function scream(p: THREE.Vector3, isLower: boolean, move: THREE.Vector3) {
  const front = smoothstep(p.z, 0.02, 0.06);
  if (!front) return;
  const out = Math.abs(p.x - MIDDLE);
  const below = seam(p.x) - p.y;
  const isUnder = isLower || below > NEAR;
  // the closed mouth is a slit and the open one an oval: every point round the first goes to its place round the second
  const { ring, across } = roundMouth(p);
  const far = Math.acosh(Math.max(1, ring));
  const lips = 1 - smoothstep(far, 0.3, 1.25);
  const steep = Math.sqrt(Math.max(0, 1 - across ** 2));
  const aside = -(MOUTH - OPEN.half) * across;
  const x = p.x - MIDDLE;
  move.x += front * lips * aside;
  move.y += front * lips * (OPEN.corner + steep * (isUnder ? -OPEN.down : OPEN.up));
  // the face is round: nearer its middle they are further forward
  move.z += front * lips * 13 * (x ** 2 - (x + aside) ** 2);
  if (isUnder) {
    const turned = p.clone().sub(HINGE).applyAxisAngle(ACROSS, DROP).add(HINGE).sub(p);
    move.z += front * lips * steep * turned.z;
    const chin = (1 - lips) * smoothstep(below, 0, 0.034) * (1 - smoothstep(out, 0.03, 0.062)) * smoothstep(p.y, CHIN - 0.045, CHIN - 0.012);
    move.addScaledVector(turned, front * chin);
  }
  // the cheeks are drawn long and flat
  move.z -= front * 0.0028 * bump(out, 0.041, 0.012) * bump(p.y, 1.478, 0.016);
  // the brows go up whole, on top of what fear does to them
  move.y += front * bump(p.y, BROWS + 0.003, 0.0115) * (0.0028 + 0.0034 * (1 - smoothstep(out, 0.01, 0.034))) * (1 - smoothstep(out, 0.052, 0.066));
  for (const eye of EYE_CENTRES) {
    const near = front * bump(p.x, eye, 0.016);
    move.y += near * 0.0013 * smoothstep(p.y, EYES, EYES + 0.005) * (1 - smoothstep(p.y, EYES + 0.009, EYES + 0.016));
    move.y -= near * 0.0008 * (1 - smoothstep(p.y, EYES - 0.009, EYES - 0.004)) * smoothstep(p.y, EYES - 0.02, EYES - 0.009);
  }
}

/** Half the height of the inside of her mouth when it is shut: more would show under her chin. */
const DEEP = 0.021;
/** And half its width. */
const WIDE = 0.026;

/** The inside of her mouth: it is only seen once the lips part. */
function createMouth() {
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
      at.setXYZ(i, x, isEdge ? y + (isUpper ? 1 : -1) * 0.0007 * (1 - tooth) : y, -26 * x * x - 0.0006 * (1 - tooth) ** 4);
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
function talk(p: THREE.Vector3, isLower: boolean, move: THREE.Vector3) {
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
function round(p: THREE.Vector3, _: boolean, move: THREE.Vector3) {
  const front = smoothstep(p.z, 0.05, 0.075);
  const near = front * bump(p.y, LIPS - 0.001, 0.013) * (1 - smoothstep(Math.abs(p.x - MIDDLE), 0.02, 0.04));
  move.x -= (p.x - MIDDLE) * 0.24 * near;
  move.z += 0.0028 * near;
}

/** The lids closed: the upper one comes down over the eye, the lower hardly moves. */
function blink(p: THREE.Vector3, _: boolean, move: THREE.Vector3) {
  if (p.z < 0.06) return;
  for (const eye of EYE_CENTRES) {
    const near = Math.max(0, 1 - ((p.x - eye) / 0.0185) ** 2) ** 0.62;
    if (!near) continue;
    const share = smoothstep(p.y, EYES - 0.0065, EYES + 0.005) * (1 - smoothstep(p.y, EYES + 0.0075, EYES + 0.0128));
    move.y -= near * 0.0112 * share;
    move.z += near * 0.0012 * share;
  }
}

const SHAPES = [fright, scream, talk, round, blink, ...Object.values(EXPRESSIONS)];

/** What her face shows: fear, speech, where her eyes are, and that she blinks. */
export class CarolFace {
  private jaw: THREE.Object3D[];
  private inside: THREE.Object3D;
  private teeth: THREE.Object3D[];
  private rest: THREE.Vector3[];
  private first: number;
  private skin: THREE.SkinnedMesh;
  private paint: FacePaint;
  private wanted = { fear: 0, scream: 0 };
  private now = { fear: 0, scream: 0, talk: 0, round: 0 };
  private mood: Expression | null = null;
  private moods = MOODS.map(() => 0);
  private time = 0;
  /** When she blinks next, and when her eyes move on to another spot. */
  private next = { blink: 2, glance: 0 };
  private glance = new THREE.Vector2();

  /** Call after the shapes of the hands are made, with the model still in its bind pose. */
  constructor(model: THREE.Object3D, skin: THREE.SkinnedMesh) {
    this.skin = skin;
    this.paint = paintFace(skin.material as THREE.MeshStandardMaterial, LIPS, MOUTH);
    const { geometry } = skin;
    const { position } = geometry.attributes;
    const lower = (geometry.userData.lowerLip ?? new Set()) as Set<number>;
    const at = new THREE.Vector3();
    const shapes = SHAPES.map((bend) => {
      const moved = new Float32Array(position.count * 3);
      const move = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        at.fromBufferAttribute(position as THREE.BufferAttribute, i);
        if (at.y < 1.36 || at.y > 1.62) continue;
        bend(at, lower.has(i), move.set(0, 0, 0));
        move.toArray(moved, i * 3);
      }
      return new THREE.BufferAttribute(moved, 3);
    });
    const { morphAttributes } = geometry;
    this.first = morphAttributes.position?.length ?? 0;
    morphAttributes.position = [...(morphAttributes.position ?? []), ...shapes];
    morphAttributes.normal = [...(morphAttributes.normal ?? []), ...bentNormals(geometry, shapes, lower)];
    geometry.morphTargetsRelative = true;
    skin.updateMorphTargets();

    const { mouth, inside, teeth, jaw } = createMouth();
    this.teeth = teeth;
    this.inside = inside;
    this.jaw = jaw;
    this.rest = jaw.map((part) => part.position.clone());
    // from the place it has on the model to the same place on the bone of the head
    const head = model.getObjectByName('Head')!;
    const { bones, boneInverses } = skin.skeleton;
    mouth.applyMatrix4(boneInverses[bones.indexOf(head as THREE.Bone)].clone().multiply(skin.bindMatrix));
    head.add(mouth);
  }

  /** How frightened she looks, and how far she screams, from 0 to 1; it takes her a moment, unless told at once. */
  show(fear: number, scream = 0, isAtOnce = false) {
    this.wanted = { fear, scream };
    if (isAtOnce) Object.assign(this.now, this.wanted);
  }

  /** What else her face says until told otherwise. */
  express(mood: Expression | null) {
    this.mood = mood;
  }

  /** said: what goes with the line she is saying or thinking, before anything else. voice: how loud she is speaking, from 0 to 1; asleep, her eyes are shut. */
  update(dt: number, voice = 0, said: Expression | null = null, isAsleep = false) {
    const { now, wanted, time } = this;
    const { damp, clamp, randFloatSpread, smootherstep } = THREE.MathUtils;
    this.time += dt;
    now.fear = damp(now.fear, wanted.fear, 7, dt);
    now.scream = damp(now.scream, wanted.scream, 16, dt);
    // the lips part quicker than they close, and not every sound has the same shape
    now.talk = damp(now.talk, voice, voice > now.talk ? 26 : 15, dt);
    now.round = damp(now.round, voice * clamp(0.5 + 0.75 * Math.sin(time * 7.3) * Math.sin(time * 4.1 + 1), 0, 1), 12, dt);

    const mood = isAsleep ? null : (said ?? this.mood);
    this.moods = this.moods.map((share, i) => damp(share, mood?.mood === MOODS[i] ? mood.share : 0, 4.5, dt));

    // the brows of the file are drawn down, and she would look cross whenever she shows nothing else
    const [cross, glad] = [this.moods[MOODS.indexOf('stern')], this.moods[MOODS.indexOf('smile')]];
    const shown = this.moods.map((share, i) => (MOODS[i] === 'worry' ? Math.max(share, EASE * (1 - Math.min(1, cross + glad))) : share));

    // now and then a soft blink, the lids quicker down than up; frightened she hardly blinks, and her eyes dart about
    const since = time - this.next.blink;
    if (since > BLINK) this.next.blink = time + (2.8 + Math.random() * 3.6) * (1 + 1.2 * now.fear);
    const shut = isAsleep ? 1 : smootherstep(since, 0, 0.14) * (1 - smootherstep(since, 0.17, BLINK));
    if (time > this.next.glance) {
      this.next.glance = time + (now.fear > 0.5 ? 0.18 + Math.random() * 0.7 : 0.7 + Math.random() * 2.2);
      const wide = now.scream > 0.3 ? 0.0006 : 0.0012 + 0.0012 * now.fear;
      this.glance.set(randFloatSpread(2) * wide, randFloatSpread(0.8) * wide);
    }
    this.paint.gaze.value.lerp(this.glance, 1 - Math.exp(-38 * dt));
    this.paint.shock.value = Math.max(now.scream, 0.35 * now.fear);
    this.paint.pupil.value = 0.0024 - 0.0009 * now.fear;

    // eyes wide with fear have further to close
    const shapes = this.skin.morphTargetInfluences!;
    // breath and tremble in the lips of someone afraid
    const tremble = now.fear * (1 - now.scream) * (0.05 * Math.sin(time * 29) + 0.07 * Math.sin(time * 5.1));
    [now.fear, now.scream, now.talk + Math.max(0, tremble), now.round, shut * (1 + 0.55 * now.fear) * (1 - now.scream), ...shown.map((share) => share * (1 - 0.45 * now.fear) * (1 - now.scream))].forEach((share, i) => (shapes[this.first + i] = share));
    this.inside.scale.y = DEEP * (1 + 0.6 * now.scream);
    // as narrow as the round mouth, or it would come through the cheeks
    this.inside.scale.x = WIDE * (1 - 0.17 * now.scream);
    for (const row of this.teeth) row.scale.x = 1 - 0.3 * now.scream;
    const drop = DROP * now.scream * 0.9 + 0.09 * now.talk;
    this.jaw.forEach((part, i) => part.position.copy(this.rest[i]).sub(HINGE).applyAxisAngle(ACROSS, drop).add(HINGE));
    // the lower lip covers the teeth behind it
    this.jaw[0].position.y -= 0.0068 * now.scream;
  }
}
