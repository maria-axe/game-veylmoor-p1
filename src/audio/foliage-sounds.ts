import * as THREE from 'three';
import { groundHeight } from '../world/shared/ground';
import { FEET, PASS_RADIUS } from '../world/shared/passage';
import { sideOf, soundOut } from './street-sounds';

/**
 * The brush of foliage against her as she walks: needles, leaves and grass. What she touches is worked out here
 * from where the plants stand, in the same measures as their bending in the shader.
 */

/** Short takes of dry leaves (public/audio/LICENSES.md). */
const TAKES = 8;
/** At once, of which the last is kept for a bough swinging back. */
const VOICES = 4;
/** Slower than this nothing is heard; further than JUMP in a frame she was put there. */
const [STILL, JUMP] = [0.2, 1.5];
/** How far round a line of a bough its twigs are felt, and the angle at which it slips off her. */
const [CLEAR, SLIP] = [PASS_RADIUS + 0.07, 1.15];
/** Sides of the squares of ground the boughs, and the small things, are found by. */
const [WIDE, FINE] = [2, 1];

/**
 * gain: how loud at a walk; pace, low and high: of the take and of its two filters; every: metres walked
 * between two of them.
 */
const KINDS = {
  needles: { gain: 0.95, pace: 1.25, low: 1000, high: 5000, every: 0.42 },
  swish: { gain: 0.95, pace: 0.85, low: 500, high: 4200, every: 0 },
  leaves: { gain: 0.72, pace: 0.95, low: 600, high: 6500, every: 0.38 },
  grass: { gain: 0.32, pace: 1.35, low: 1800, high: 5000, every: 0.66 },
};
type Kind = keyof typeof KINDS;

/** Squares of ground, each with what may be reached from within it. */
type Grid = Map<number, number[]>;
const squareOf = (x: number, z: number, side: number) => (Math.floor(x / side) + 50000) * 100000 + Math.floor(z / side) + 50000;

function file(grid: Grid, side: number, x0: number, z0: number, x1: number, z1: number, item: number) {
  for (let x = Math.floor(x0 / side); x <= Math.floor(x1 / side); x++) {
    for (let z = Math.floor(z0 / side); z <= Math.floor(z1 / side); z++) {
      const key = squareOf(x * side + side / 2, z * side + side / 2, side);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key)!.push(item);
    }
  }
}

/** Boughs within her height: where each is held (x, y, z) and the way to its tip (x, y, z). */
const boughs: number[] = [];
const boughGrid: Grid = new Map();
/** Spots of bushes and of grass: x, y, z. */
const leaves: number[] = [];
const leafGrid: Grid = new Map();
const tufts: number[] = [];
const tuftGrid: Grid = new Map();

/** A spot of a bush or a tuft, felt within reach of it: one for all that lie in the same small box. */
function spot(list: number[], grid: Grid, taken: Set<string>, x: number, y: number, z: number, reach: number) {
  const box = `${Math.round(x / 0.35)} ${Math.round(y / 0.5)} ${Math.round(z / 0.35)}`;
  if (taken.has(box)) return;
  taken.add(box);
  file(grid, FINE, x - reach, z - reach, x + reach, z + reach, list.length);
  list.push(x, y, z);
}

/** Learns where all that gives way to her stands, under root. Once, before the undergrowth is cut up. */
export function indexFoliage(root: THREE.Object3D) {
  const taken = new Set<string>();
  const matrix = new THREE.Matrix4();
  const [place, hold, tip] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    const mesh = object as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh) return;
    const kind = (mesh.material as THREE.Material).userData?.sway as string | undefined;
    if (kind !== 'bough' && kind !== 'pine' && kind !== 'leaf' && kind !== 'blade') return;
    // the lines of the boughs of this shape, each once
    const lines: THREE.Vector4[] = [];
    const attribute = mesh.geometry.getAttribute('boughLine');
    for (let i = 0; kind === 'bough' && i < attribute.count; i++) {
      const line = new THREE.Vector4().fromBufferAttribute(attribute as THREE.BufferAttribute, i);
      if (Math.hypot(line.x, line.z) > 0 && !lines.at(-1)?.equals(line)) lines.push(line);
    }
    for (let n = 0; n < mesh.count; n++) {
      mesh.getMatrixAt(n, matrix);
      matrix.premultiply(mesh.matrixWorld);
      place.setFromMatrixPosition(matrix);
      const { x, y, z } = place;
      const height = Math.hypot(matrix.elements[4], matrix.elements[5], matrix.elements[6]);
      for (const line of lines) {
        hold.set(0, line.w, 0).applyMatrix4(matrix);
        tip.set(line.x, line.w + line.y, line.z).applyMatrix4(matrix);
        const ground = groundHeight(hold.x, hold.z);
        if (Math.min(hold.y, tip.y) > ground + 2.1 || Math.max(hold.y, tip.y) < ground - 0.3) continue;
        const reach = Math.hypot(tip.x - hold.x, tip.z - hold.z) * 1.12 + CLEAR;
        file(boughGrid, WIDE, hold.x - reach, hold.z - reach, hold.x + reach, hold.z + reach, boughs.length);
        boughs.push(hold.x, hold.y, hold.z, tip.x - hold.x, tip.y - hold.y, tip.z - hold.z);
      }
      // a sapling is a bush to the ear
      if (kind === 'pine' && height < 0.35) for (const up of [0.6, 1.1]) spot(leaves, leafGrid, taken, x, y + up, z, 0.5);
      if (kind === 'leaf') spot(leaves, leafGrid, taken, x, y, z, 0.42);
      if (kind === 'blade' && height > 0.15) spot(tufts, tuftGrid, taken, x, y, z, 0.3);
    }
  });
}

/** The boughs she has to do with: which, the side she holds it on (0 once it is off her) and how far round. */
const HELD = 16;
const [which, side, turned] = [new Int32Array(HELD), new Int8Array(HELD), new Float32Array(HELD)];
let held = 0;

interface Voice {
  low: BiquadFilterNode;
  high: BiquadFilterNode;
  level: GainNode;
  pan: StereoPannerNode;
  until: number;
}
let voices: Voice[] | null = null;
const takes: AudioBuffer[] = [];
let lastTake = 0;

function start(context: AudioContext, out: AudioNode) {
  const filter = (type: BiquadFilterType) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.Q.value = 0.5;
    return node;
  };
  for (let i = 0; i < TAKES; i++) {
    fetch(`audio/forest/leaves-${i}.mp3`)
      .then((response) => response.arrayBuffer())
      .then((data) => context.decodeAudioData(data))
      .then((sound) => (takes[i] = sound))
      .catch((error) => console.warn('Sound did not load', 'leaves', error));
  }
  return Array.from({ length: VOICES }, (): Voice => {
    const [low, high] = [filter('highpass'), filter('lowpass')];
    const [level, pan] = [context.createGain(), context.createStereoPanner()];
    low.connect(high).connect(level).connect(pan).connect(out);
    return { low, high, level, pan, until: 0 };
  });
}

/** Plays one brush, unlike the one before it. at: where it comes from, none for under her feet. */
function brush(kind: Kind, speed: number, at?: THREE.Vector3) {
  const sound = soundOut();
  if (!sound || !voices) return;
  const now = sound.context.currentTime;
  const count = kind === 'swish' ? VOICES : VOICES - 1;
  let voice: Voice | undefined;
  for (let i = 0; i < count && !voice; i++) if (voices[i].until <= now) voice = voices[i];
  lastTake = (lastTake + 1 + Math.floor(Math.random() * (TAKES - 1))) % TAKES;
  const take = takes[lastTake];
  if (!voice || !take) return;
  const { gain, pace, low, high } = KINDS[kind];
  const vary = (by: number) => 1 + (Math.random() * 2 - 1) * by;
  const rate = pace * vary(0.12) * (0.94 + 0.04 * speed);
  voice.low.frequency.setValueAtTime(low * vary(0.2), now);
  voice.high.frequency.setValueAtTime(high * vary(0.2), now);
  // louder the faster she goes, from a touch at a creep to half again as loud at a run
  voice.level.gain.setValueAtTime(gain * Math.min(1.5, 0.55 + 0.35 * speed) * vary(0.25), now);
  voice.pan.pan.setValueAtTime(at ? sideOf(at) * 0.7 : 0, now);
  const source = sound.context.createBufferSource();
  source.buffer = take;
  source.playbackRate.value = rate;
  source.connect(voice.low);
  const from = Math.random() * 0.04;
  source.start(now, from);
  voice.until = now + (take.duration - from) / rate;
}

/** Metres still to walk before each is heard again while she touches it. */
const due = { needles: 0, leaves: 0, grass: 0 };
const last = new THREE.Vector3(Infinity, 0, 0);
const from = new THREE.Vector3();
let speed = 0;
/** When the next bough may be heard to swing back, on the clock of the sound. */
let swished = 0;

/** True when a spot of the list is against her, between low and top above her feet. */
function touches(list: number[], grid: Grid, at: THREE.Vector3, reach: number, low: number, top: number) {
  const near = grid.get(squareOf(at.x, at.z, FINE));
  if (!near) return false;
  for (let k = 0; k < near.length; k++) {
    const i = near[k];
    const [dx, dy, dz] = [list[i] - at.x, list[i + 1] - (at.y - FEET), list[i + 2] - at.z];
    if (dy > low && dy < top && dx * dx + dz * dz < reach * reach) {
      from.set(list[i], list[i + 1], list[i + 2]);
      return true;
    }
  }
  return false;
}

/**
 * How far round she holds the bough at i on the side way, as the shader does it: -1 when it is past her end or
 * not at her height, 0 when she is clear of it. Also leaves in from the point of it nearest to her.
 */
function holds(i: number, way: number, at: THREE.Vector3) {
  const [hx, hy, hz, lx, ly, lz] = [boughs[i], boughs[i + 1], boughs[i + 2], boughs[i + 3], boughs[i + 4], boughs[i + 5]];
  const span = Math.hypot(lx, lz);
  const [x, z] = [at.x - hx, at.z - hz];
  const far = Math.hypot(x, z);
  const along = (x * lx + z * lz) / span;
  const bearing = Math.atan2((z * lx - x * lz) / span, along);
  const share = Math.min(1, far / span);
  const height = hy + ly * share - (at.y - FEET);
  if (far > span * 1.12 + CLEAR || Math.abs(bearing) > 2 || height < 0.1 || height > 2) return -1;
  from.set(hx + lx * share, hy + ly * share, hz + lz * share);
  const takes = Math.min(0.7, Math.asin(Math.min(1, CLEAR / Math.max(far, 0.001))));
  return Math.max(0, (way || (bearing <= 0 ? 1 : -1)) * bearing + takes);
}

/** The side she would hold the bough at i on: the one she is on. */
function sideFor(i: number, at: THREE.Vector3) {
  return (at.z - boughs[i + 2]) * boughs[i + 3] - (at.x - boughs[i]) * boughs[i + 5] <= 0 ? 1 : -1;
}

/** The angle past which the tip slips off her, at her distance from where it is held. */
function slipOf(i: number, at: THREE.Vector3) {
  const takes = Math.asin(Math.min(1, CLEAR / Math.max(Math.hypot(at.x - boughs[i], at.z - boughs[i + 2]), CLEAR)));
  return Math.max(SLIP, 2 * Math.min(0.7, takes) + 0.05);
}

/** Follows the boughs she holds and takes up new ones. True while any is against her. */
function feel(at: THREE.Vector3, now: number) {
  let isTouched = false;
  for (let n = held - 1; n >= 0; n--) {
    const i = which[n];
    const need = holds(i, side[n], at);
    const isOff = need > slipOf(i, at) || (need < 0 && turned[n] > 0.3);
    if (side[n] && isOff) {
      // off the tip of it, or past its end: it swings back
      // one swish for a whole armful of them
      if (now >= swished) {
        brush('swish', speed, from);
        swished = now + 0.35;
      }
      side[n] = 0;
    } else if (need <= 0) {
      // clear of it, and done with it
      [which[n], side[n], turned[n]] = [which[held - 1], side[held - 1], turned[held - 1]];
      held--;
    } else if (side[n]) {
      turned[n] = need;
      isTouched = true;
    }
  }
  const near = boughGrid.get(squareOf(at.x, at.z, WIDE));
  if (!near) return isTouched;
  for (let k = 0; k < near.length && held < HELD; k++) {
    const i = near[k];
    const way = sideFor(i, at);
    const need = holds(i, way, at);
    if (need <= 0 || isHeld(i)) continue;
    which[held] = i;
    // already past it when first met, it was never in her way
    side[held] = need > slipOf(i, at) ? 0 : way;
    turned[held] = need;
    if (side[held++]) isTouched = true;
  }
  return isTouched;
}

function isHeld(i: number) {
  for (let n = 0; n < held; n++) if (which[n] === i) return true;
  return false;
}

/** Sounds one kind every so many metres for as long as it touches her. */
function every(kind: keyof typeof due, isTouched: boolean, step: number, at?: THREE.Vector3) {
  // the first touch is heard at once
  if (!isTouched) return void (due[kind] = Math.min(due[kind], 0.05));
  due[kind] -= step;
  if (due[kind] > 0) return;
  brush(kind, speed, at);
  due[kind] = KINDS[kind].every * (0.7 + Math.random() * 0.6);
}

/** at: the position of Carol. isOut: on foot and under the sky. Call every frame in the woods. */
export function hearFoliage(dt: number, at: THREE.Vector3, isOut: boolean) {
  if (dt <= 0) return;
  const step = Math.hypot(at.x - last.x, at.z - last.z);
  last.copy(at);
  if (!isOut || step > JUMP) {
    held = speed = 0;
    return;
  }
  speed += (step / dt - speed) * (1 - Math.exp(-12 * dt));
  // standing, she stirs nothing
  if (speed < STILL || step < STILL * dt) return;
  const sound = soundOut();
  if (!sound) return;
  // nothing is fetched until she walks out there
  voices ??= start(sound.context, sound.out);
  every('needles', feel(at, sound.context.currentTime), step, from);
  every('leaves', touches(leaves, leafGrid, at, 0.42, 0, 1.6), step, from);
  every('grass', touches(tufts, tuftGrid, at, 0.3, -0.4, 0.4), step);
}
