import * as THREE from 'three';
import type { Pieces } from './carol-body';
import { type Bend, bump, EXPRESSIONS, EYE_CENTRES, FACE, MOODS, type Expression } from './expressions';
import { bentNormals } from './face-relief';
import { speak } from './mouth';

/*
 * The model has bones for her jaw and her eyes, and one face, at rest. What else moves is made here as shapes of
 * it: the lids, the brows and the lips. The quieter expressions are in expressions.ts.
 */

/** How far the jaw drops in a scream and at the loudest of what she says, in radians. */
const [DROP, SAID, GASP] = [0.47, 0.15, 0.085];
/** How long a blink takes, in seconds. */
const BLINK = 0.46;
/** How far her brows are eased up at rest. */
const EASE = 0.25;
const { smoothstep, lerp, degToRad } = THREE.MathUtils;

/** An eye: how far to the front its middle is, half the width of its opening, and where its lids are, as turns about that middle: their edges at rest, where they meet, and as far as they stretch. */
const EYE = { front: 0.048, half: 0.0148, upper: degToRad(17), lower: degToRad(-19), shut: degToRad(-13), top: degToRad(47), bottom: degToRad(-46) };

/** Turns the lids about the eye behind them. close: how far, from 0 to 1; less than 0 opens them wider. isLash: goes with the edge, as stiff as it is. */
function moveLids(p: THREE.Vector3, close: number, isLash: boolean, move: THREE.Vector3) {
  if (p.z < 0.05) return;
  for (const eye of EYE_CENTRES) {
    const aside = (p.x - eye) / EYE.half;
    // towards the corners there is less to close, and past them the skin only follows
    const open = Math.max(0, 1 - aside ** 2) ** 0.6;
    if (!open) continue;
    const [y, z] = [p.y - FACE.eyes, p.z - EYE.front];
    const [angle, round] = [Math.atan2(y, z), Math.hypot(y, z)];
    const corner = degToRad(-3);
    const [upper, lower, shut] = [EYE.upper, EYE.lower, EYE.shut].map((edge) => lerp(corner, edge, open));
    const isUpper = isLash ? y > -0.0025 : angle > (upper + lower) / 2;
    const [edge, far] = isUpper ? [upper, EYE.top] : [lower, EYE.bottom];
    // the skin under the brow stays where it is
    const share = isLash ? 1 : THREE.MathUtils.clamp((far - angle) / (far - edge), 0, 1.15) * (1 - smoothstep(round, 0.02, 0.03));
    const turned = angle + (shut - edge) * close * share;
    // over the bulge of the eye, not through it
    const out = round + 0.0006 * Math.abs(close) * share * open;
    move.y += Math.sin(turned) * out - y;
    move.z += Math.cos(turned) * out - z;
  }
}

/** Where a point is: how far to the front, how far out and on which side. */
const placeOf = (p: THREE.Vector3) => ({ front: smoothstep(p.z, 0.045, 0.072), out: Math.abs(p.x), side: Math.sign(p.x) });

/**
 * Fear: the brows go up and are drawn together at once, which tells it from mere surprise; the lips are stretched
 * tight to the sides, the lower ones off the teeth, and the nostrils open.
 */
const fright: Bend = (p, move) => {
  const { front, out, side } = placeOf(p);
  const inner = 1 - smoothstep(out, 0.01, 0.046);
  const brow = bump(p.y, FACE.brows + 0.003, 0.0125) * front * (1 - smoothstep(out, 0.052, 0.066));
  // level or rising inwards: falling inwards they would look angry
  move.y += brow * (0.0026 + 0.0062 * inner);
  move.x -= brow * side * 0.0034 * bump(out, 0.017, 0.013);
  move.z += brow * 0.0012 * bump(out, 0.009, 0.008);
  const corner = front * bump(p.y, FACE.lips - 0.001, 0.012) * bump(out, FACE.mouth, 0.013);
  const share = side > 0 ? 1 : 0.85;
  move.x += side * corner * 0.0046 * share;
  move.y -= corner * 0.0024 * share;
  move.z -= corner * 0.0016;
  // the lips thinner for being stretched
  const lips = front * bump(p.y, FACE.lips, 0.011) * (1 - smoothstep(out, 0.014, 0.026));
  move.z -= lips * 0.0014;
  move.y -= front * 0.0016 * bump(p.y, FACE.lips - 0.007, 0.006) * (1 - smoothstep(out, 0.01, 0.024));
  // the cheeks are drawn back with them, and the nostrils flare
  move.x += side * front * 0.0014 * bump(out, 0.036, 0.012) * bump(p.y, FACE.lips + 0.004, 0.016);
  move.x += side * 0.0011 * front * bump(out, 0.013, 0.005) * bump(p.y, FACE.lips + 0.0245, 0.006);
};

/** The mouth torn open, the upper teeth bare and the cheeks pushed up; the jaw is a bone. */
const scream: Bend = (p, move) => {
  const { front, out, side } = placeOf(p);
  const inner = 1 - smoothstep(out, 0.01, 0.046);
  const corner = front * bump(p.y, FACE.lips - 0.002, 0.014) * bump(out, FACE.mouth, 0.012);
  // longer than the grin of fear, or it would show the gaps behind the teeth
  move.x -= side * corner * 0.0024;
  // bares the teeth
  move.y += front * 0.0036 * bump(p.y, FACE.lips + 0.006, 0.008) * (1 - smoothstep(out, 0.012, 0.026));
  // the folds from the nose to the mouth, the cheeks above them full
  const cheek = front * bump(out, 0.034, 0.012) * bump(p.y, FACE.lips + 0.03, 0.014);
  move.y += cheek * 0.0026;
  move.z += cheek * 0.0018;
  move.z -= front * 0.0022 * bump(out, 0.041, 0.012) * bump(p.y, FACE.lips + 0.006, 0.014);
  const brow = front * bump(p.y, FACE.brows + 0.003, 0.0125) * (1 - smoothstep(out, 0.052, 0.066));
  move.y += brow * (0.0014 + 0.0024 * inner);
  move.x -= brow * side * 0.0012 * bump(out, 0.017, 0.013);
};

/** The lips drawn in and forward, as for an "o". */
const round: Bend = (p, move) => {
  const { front, out } = placeOf(p);
  const near = front * bump(p.y, FACE.lips - 0.001, 0.013) * (1 - smoothstep(out, 0.02, 0.04));
  move.x -= p.x * 0.22 * near;
  move.z += 0.0026 * near;
};

/** The lids, and then what bends the rest: in the order of the shares in update. */
const LIDS = { shut: 1, wide: -0.36 };
const SHAPES: Bend[] = [fright, scream, round, ...Object.values(EXPRESSIONS)];

interface Joint {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
}
const way = new THREE.Euler();
const by = new THREE.Quaternion();

/** Turns a bone of her face from how it is at rest: down, and to her left. */
function turn({ bone, rest }: Joint, down: number, left = 0) {
  bone.quaternion.copy(rest).multiply(by.setFromEuler(way.set(down, left, 0)));
}

/** What her face shows: fear, speech, where her eyes are, and that she blinks. */
export class CarolFace {
  /** The bones of her jaw and her eyes, and how they are at rest. */
  private jaw: Joint;
  private eyes: Joint[];
  private skins: THREE.SkinnedMesh[];
  private wanted = { fear: 0, scream: 0 };
  private now = { fear: 0, scream: 0, talk: 0, round: 0 };
  private mood: Expression | null = null;
  private moods = MOODS.map(() => 0);
  private time = 0;
  /** When she blinks next, and when her eyes move on to another spot. */
  private next = { blink: 2, glance: 0 };
  private glance = new THREE.Vector2();
  private gaze = new THREE.Vector2();

  constructor(model: THREE.Object3D, { head, brows }: Pieces) {
    const joint = (name: string): Joint => {
      const bone = model.getObjectByName(name)!;
      return { bone, rest: bone.quaternion.clone() };
    };
    this.jaw = joint('Jaw');
    this.eyes = [joint('LeftEye'), joint('RightEye')];
    this.skins = [head, brows];
    this.shape(head, false);
    this.shape(brows, true);
  }

  /** Gives a piece of her face its shapes. The brows and the lashes are one piece, of hairs that go with the skin under them. */
  private shape(piece: THREE.SkinnedMesh, isHair: boolean) {
    const { geometry } = piece;
    const { position, uv } = geometry.attributes;
    const at = new THREE.Vector3();
    const move = new THREE.Vector3();
    const make = (bend: (i: number) => void) => {
      const moved = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        at.fromBufferAttribute(position as THREE.BufferAttribute, i);
        if (at.y < 1.4 || at.y > 1.64) continue;
        bend(i);
        move.toArray(moved, i * 3);
        move.set(0, 0, 0);
      }
      return new THREE.BufferAttribute(moved, 3);
    };
    // the lashes are in the lower half of their picture
    const isLash = (i: number) => isHair && uv.getY(i) > 0.5;
    const shapes = [
      ...Object.values(LIDS).map((close) => make((i) => {
        if (!isHair || isLash(i)) moveLids(at, close, isHair, move);
      })),
      ...SHAPES.map((bend) => make(() => bend(at, move))),
    ];
    geometry.morphAttributes.position = shapes;
    if (!isHair) geometry.morphAttributes.normal = bentNormals(geometry, shapes, new Set());
    geometry.morphTargetsRelative = true;
    piece.updateMorphTargets();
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
    const { damp, randFloatSpread, smootherstep } = THREE.MathUtils;
    this.time += dt;
    now.fear = damp(now.fear, wanted.fear, 7, dt);
    now.scream = damp(now.scream, wanted.scream, 16, dt);
    speak(now, voice, time, dt);

    const mood = isAsleep ? null : (said ?? this.mood);
    this.moods = this.moods.map((share, i) => damp(share, mood?.mood === MOODS[i] ? mood.share : 0, 4.5, dt));

    // the brows of the file are drawn down a little, and she would look cross whenever she shows nothing else
    const [cross, glad] = [this.moods[MOODS.indexOf('stern')], this.moods[MOODS.indexOf('smile')]];
    const shown = this.moods.map((share, i) => (MOODS[i] === 'worry' ? Math.max(share, EASE * (1 - Math.min(1, cross + glad))) : share));

    // now and then a soft blink, the lids quicker down than up; frightened she hardly blinks, and her eyes dart about
    const since = time - this.next.blink;
    if (since > BLINK) this.next.blink = time + (2.8 + Math.random() * 3.6) * (1 + 1.2 * now.fear);
    const shut = (isAsleep ? 1 : smootherstep(since, 0, 0.14) * (1 - smootherstep(since, 0.17, BLINK))) * (1 - now.scream);
    if (time > this.next.glance) {
      this.next.glance = time + (now.fear > 0.5 ? 0.18 + Math.random() * 0.7 : 0.7 + Math.random() * 2.2);
      const wide = now.scream > 0.3 ? 0.03 : 0.07 + 0.08 * now.fear;
      this.glance.set(randFloatSpread(2) * wide, randFloatSpread(0.8) * wide);
    }
    this.gaze.lerp(this.glance, 1 - Math.exp(-38 * dt));
    for (const eye of this.eyes) turn(eye, this.gaze.y, this.gaze.x);

    // breath and tremble in the lips of someone afraid
    const tremble = now.fear * (1 - now.scream) * (0.05 * Math.sin(time * 29) + 0.07 * Math.sin(time * 5.1));
    turn(this.jaw, DROP * now.scream + (1 - now.scream) * (SAID * (now.talk + Math.max(0, tremble)) + GASP * now.fear));
    const wide = Math.max(now.scream, 0.8 * now.fear) * (1 - shut);
    const shares = [shut, wide, now.fear, now.scream, now.round, ...shown.map((share) => share * (1 - 0.45 * now.fear) * (1 - now.scream))];
    for (const { morphTargetInfluences } of this.skins) shares.forEach((share, i) => (morphTargetInfluences![i] = share));
  }
}
