import * as THREE from 'three';
import { flowAlong } from './hair-material';
import type { Shoulders } from './shoulders';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
/** The height of the line of her forehead at x: a clean arch, coming down at the temples. */
export const HAIRLINE = { top: 1.612, bend: 12, middle: 0.004 };
export const edge = (x: number) => HAIRLINE.top - HAIRLINE.bend * (x - HAIRLINE.middle) ** 2;

/** Directions from the middle of her head: so many steps round and up. */
const [ROUND, UP] = [72, 36];
const LOCKS = 820;
const STEPS = 9;
/** Over each ear, and their steps. */
const SIDE_LOCKS = 150;
const SIDE_STEPS = 38;
/** From the parting to either side of her face, and their steps. */
const FRONT_LOCKS = 320;
const FRONT_STEPS = 40;
/** How far the hair at her sides stands off her head, for volume. */
export const VOLUME = 0.006;
/** The front is cut in so many layers, from her chin down. */
const LAYERS = 5;
/** Her hair gathers in so many tresses at each side. */
const TRESSES = 6;
/** How much of a lock at her sides lies on her head; the rest hangs. */
const ON_HEAD = 0.36;

/** How far out her head reaches each way, over skin and hair, from the points of its surfaces. */
export function measure(surfaces: THREE.BufferGeometry[], centre: THREE.Vector3) {
  const far = new Float32Array(ROUND * (UP + 1));
  const at = new THREE.Vector3();
  const cell = (d: THREE.Vector3) => [((Math.atan2(d.x, d.z) / (Math.PI * 2) + 1) % 1) * ROUND, (Math.acos(clamp(d.y, -1, 1)) / Math.PI) * UP];
  for (const { attributes: { position } } of surfaces) {
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position as THREE.BufferAttribute, i).sub(centre);
      const length = at.length();
      if (length > 0.17) continue;
      const [u, v] = cell(at.divideScalar(length)).map(Math.round);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const k = clamp(v + b, 0, UP) * ROUND + ((u + a + ROUND) % ROUND);
        far[k] = Math.max(far[k], length);
      }
    }
  }
  return (direction: THREE.Vector3) => {
    const [u, v] = cell(direction);
    const [i, j] = [Math.floor(u), Math.min(UP - 1, Math.floor(v))];
    const read = (a: number, b: number) => far[b * ROUND + (a % ROUND)];
    return lerp(lerp(read(i, j), read(i + 1, j), u - i), lerp(read(i, j + 1), read(i + 1, j + 1), u - i), v - j);
  };
}

interface Lock {
  /** From the root to the tip: where it is, and which way is out from her head there. */
  line: { at: THREE.Vector3; towards: THREE.Vector3 }[];
  width: number;
  /** Long: it thins slowly, from further up. */
  isFull?: boolean;
  tone: number;
  /** How much lighter and warmer it is away from the root. */
  warmth?: number;
}
type Reach = ReturnType<typeof measure>;

/** Evenly spread along the arch of the forehead, which is steep at the temples: from 0 to 1 to x. */
const ARCH = (() => {
  const [from, to, steps] = [-0.079, 0.085, 80];
  const far = [0];
  const x = (i: number) => lerp(from, to, i / steps);
  for (let i = 1; i <= steps; i++) far.push(far[i - 1] + Math.hypot(x(i) - x(i - 1), edge(x(i)) - edge(x(i - 1))));
  return (t: number) => {
    const goal = t * far[steps];
    const i = clamp(far.findIndex((d) => d >= goal), 1, steps);
    return x(i - 1 + (goal - far[i - 1]) / (far[i] - far[i - 1]));
  };
})();

/**
 * The way a lock hangs from beside her face, to lie on her shoulder and well below it, before or behind:
 * all but straight, the locks of one tress together.
 */
function hanging(from: THREE.Vector3, side: number, centre: THREE.Vector3, isFront: boolean, random: () => number) {
  const tress = Math.floor(random() * TRESSES);
  const out = lerp(0.06, 0.13, (tress + 0.5 + (random() - 0.5) * 1.3) / TRESSES);
  const end = 1.095 + 0.035 * Math.sin(tress * 2.3 + side) + random() * 0.1;
  const at = (x: number, y: number, z: number) => new THREE.Vector3(centre.x + side * x, y, z);
  const path = new THREE.CatmullRomCurve3([
    from,
    at(lerp(Math.abs(from.x - centre.x), out, 0.35), 1.44, from.z + (isFront ? 0.002 : -0.022)),
    at(lerp(Math.abs(from.x - centre.x), out, 0.8), 1.37, isFront ? 0.028 : -0.06),
    at(out, lerp(1.37, end, 0.5), isFront ? 0.055 : -0.085),
    at(isFront ? out - 0.022 : out + 0.006, end, isFront ? 0.068 : -0.09),
  ]);
  const phase = tress * 1.15 + side * 0.8 + random() * 0.35;
  const deep = 0.002 + random() * 0.002;
  return (t: number) => {
    const point = path.getPoint(t);
    const wave = deep * smoothstep(t, 0.25, 0.85);
    point.x += side * wave * Math.sin(t * 9 + phase);
    point.z += (isFront ? 0.8 : -0.8) * wave * (1 + Math.sin(t * 9 + phase + 1.4));
    return point;
  };
}

/**
 * A lock of the layers that frame her face: it swings out from her cheek in one long curve, and its tip
 * turns back in; those cut shortest, near her chin, flick outwards instead.
 */
function layered(from: THREE.Vector3, side: number, centre: THREE.Vector3, random: () => number) {
  // the locks of one layer are cut and curve together
  const layer = Math.floor(random() * LAYERS);
  const low = layer / (LAYERS - 1);
  const end = lerp(1.355, 1.12, low) + (random() - 0.5) * 0.034;
  const near = Math.abs(from.x - centre.x);
  const swing = lerp(0.03, 0.036, low) + (random() - 0.5) * 0.02;
  const turn = swing + (layer ? lerp(-0.024, -0.046, low) : 0.014) + (random() - 0.5) * 0.008;
  const at = (out: number, part: number, ahead: number) => new THREE.Vector3(centre.x + side * (near + out), lerp(from.y, end, part), from.z + ahead);
  const path = new THREE.CatmullRomCurve3([from, at(swing * 0.45, 0.25, -0.012), at(swing, 0.58, -0.016), at(lerp(swing, turn, 0.4), 0.86, 0), at(turn, 1, 0.012)]);
  return (t: number) => path.getPoint(t);
}

/** Fine locks from the line of her forehead, combed from the parting to the sides, their roots uneven. */
function foreheadLocks(reach: Reach, centre: THREE.Vector3, part: number, random: () => number): Lock[] {
  return Array.from({ length: LOCKS }, (_, lock) => {
    const x = ARCH((lock + random()) / LOCKS);
    const side = x > part ? 1 : -1;
    // from the skin a little below the line; most short, some reaching far back
    const height = edge(x) - 0.0005 - random() ** 3 * 0.0055 + random() * 0.0015;
    const forward = Math.sqrt(Math.max(0.0004, 0.0118 - (x - centre.x) ** 2 - ((height - centre.y) * 0.8) ** 2));
    const root = new THREE.Vector3(x - centre.x, height - centre.y, forward).normalize();
    // away from the parting and down the side of her forehead, hardly back at all
    const away = Math.abs(x - part) / 0.09;
    const goal = new THREE.Vector3(side, lerp(0.42, -0.5, clamp(away + random() * 0.2, 0, 1)), lerp(0.5, 0.12, clamp(away, 0, 1)) - random() * 0.12).normalize();
    const length = 0.5 + random() * 0.5;
    const width = 0.0012 + random() * 0.0028;
    const tone = 0.72 + random() * 0.5;
    const lift = 0.0012 + random() * 0.0022;
    const line = Array.from({ length: STEPS + 1 }, (_, step) => {
      const t = step / STEPS;
      const towards = root.clone().lerp(goal, t * length).normalize();
      return { towards, at: towards.clone().multiplyScalar(reach(towards) + lift * smoothstep(t, 0, 0.3) + 0.0004).add(centre) };
    });
    return { line, width, tone };
  });
}

/**
 * The front of her hair, a long fringe in layers: from the parting it rises a little and sweeps to either
 * side, over the corners of her forehead, her temples and the edge of her cheeks.
 */
function frontLocks(reach: Reach, shoulders: Shoulders, centre: THREE.Vector3, part: number, random: () => number): Lock[] {
  return Array.from({ length: 2 * FRONT_LOCKS }, (_, lock) => {
    const side = lock % 2 ? 1 : -1;
    // from the line of her forehead to some way behind it
    const back = random();
    const isWisp = random() < 0.08;
    const isLayer = random() < 0.6;
    // the layers come furthest forward over her cheeks
    const sweep = isLayer ? (1 - back) * (0.35 + 0.65 * random()) : 0;
    const rise = 0.0055 * random();
    const lift = 0.0008 + random() * 0.0034;
    const gap = 0.007 + random() * 0.013;
    const puff = VOLUME * random();
    const to = (x: number, y: number, z: number) => new THREE.Vector3(x - centre.x, y - centre.y, z - centre.z);
    const across = (t: number) => lerp(part, centre.x + side * 0.079, t);
    const down = back * 0.012 + random() * 0.005;
    const path = new THREE.CatmullRomCurve3([
      to(part + side * 0.001, lerp(1.618, 1.665, back), lerp(0.092, 0.045, back)),
      to(across(0.5), lerp(1.598, 1.64, back) - 0.01 * sweep, lerp(0.093, 0.052, back)),
      to(across(0.88 - 0.05 * sweep), lerp(1.556, 1.592, back) - 0.008 * sweep, lerp(0.082, 0.05, back) + 0.008 * sweep),
      to(centre.x + side * (0.081 - 0.01 * sweep), lerp(1.522, 1.54, back), lerp(0.066, 0.036, back) + 0.019 * sweep),
      to(centre.x + side * (0.08 - 0.008 * sweep), 1.482 - down, lerp(0.058, 0.026, back) + 0.02 * sweep),
    ]);
    const onHead = (t: number) => {
      const towards = path.getPoint(t).normalize();
      return towards.clone().multiplyScalar(reach(towards) + lift * smoothstep(t, 0.05, 0.4) + puff * smoothstep(t, 0.3, 0.95) + rise * Math.sin(Math.PI * smoothstep(t, 0, 0.8)) + 0.0003).add(centre);
    };
    const cheek = onHead(1);
    const below = isLayer ? layered(cheek, side, centre, random) : hanging(cheek, side, centre, true, random);
    const phase = Math.floor(back * 4) * 1.3 + side + random() * 1.4;
    const line = Array.from({ length: FRONT_STEPS + 1 }, (_, step) => {
      const t = step / FRONT_STEPS;
      const at = t < ON_HEAD ? onHead(t / ON_HEAD) : below((t - ON_HEAD) / (1 - ON_HEAD));
      const sway = (isWisp ? 0.005 : 0.001) * smoothstep(t, ON_HEAD, 0.85);
      at.x += side * sway * (1 + Math.sin(t * 12 + phase));
      at.z += sway * Math.sin(t * 10 + phase);
      if (t > ON_HEAD) shoulders(at, true, gap);
      return { at, towards: at.clone().sub(centre).setY(Math.max(0, at.y - centre.y)).normalize() };
    });
    return { line, isFull: true, width: isWisp ? 0.0015 + random() * 0.0015 : 0.007 + random() * 0.009, tone: 0.82 + random() * 0.3, warmth: random() < 0.35 ? 0.5 + random() * 0.7 : 0.2 };
  });
}

/** Locks from the crown down over her ears, falling on her shoulders. */
function sideLocks(reach: Reach, shoulders: Shoulders, centre: THREE.Vector3, random: () => number): Lock[] {
  return Array.from({ length: 2 * SIDE_LOCKS }, (_, lock) => {
    const side = lock % 2 ? 1 : -1;
    // from behind the ear to a little before it
    const along = random();
    const forward = lerp(-0.05, 0.06, along) - 0.014 * random();
    const lift = 0.0015 + random() * 0.0045;
    const puff = VOLUME * random();
    // some stray as fine wisps before the rest, or its edge would hang like a curtain
    const isWisp = random() < 0.22;
    const phase = Math.floor(along * 6) * 2.1 * side + random();
    const loose = smoothstep(along, 0.3, 1);
    const to = (x: number, y: number, z: number) => new THREE.Vector3(side * x, y - centre.y, z - centre.z);
    const over = [to(0.045, 1.645, forward * 0.9), to(0.076, 1.595, forward), to(0.084, 1.535, forward), to(0.08, 1.478, forward - 0.01 * (1 - loose))];
    const path = new THREE.CatmullRomCurve3(over);
    const onHead = (t: number) => {
      const towards = path.getPoint(t).normalize();
      return towards.clone().multiplyScalar(reach(towards) + lift * smoothstep(t, 0, 0.25) + puff * smoothstep(t, 0.12, 0.7)).add(centre);
    };
    const lobe = onHead(1);
    // before the shoulder or behind it, never across
    const isFront = along > 0.36;
    const gap = 0.006 + random() * 0.013;
    const below = hanging(lobe, side, centre, isFront, random);
    const line = Array.from({ length: SIDE_STEPS + 1 }, (_, step) => {
      const t = step / SIDE_STEPS;
      const at = t < ON_HEAD ? onHead(t / ON_HEAD) : below((t - ON_HEAD) / (1 - ON_HEAD));
      const sway = (isWisp ? 0.005 : 0.001) * smoothstep(t, ON_HEAD, 0.75);
      at.x += side * sway * 0.5 * (1 + Math.sin(t * 13 + phase));
      at.z += sway * Math.sin(t * 11 + phase) + (isWisp ? 0.006 * Math.sin(Math.PI * smoothstep(t, 0.4, 1)) : 0);
      if (t > ON_HEAD) shoulders(at, isFront, gap);
      return { at, towards: at.clone().sub(centre).setY(Math.max(0, at.y - centre.y)).normalize() };
    });
    return { line, isFull: true, width: isWisp ? 0.0015 + random() * 0.002 : (0.006 + random() * 0.008) * (1 - 0.5 * loose), tone: 0.8 + random() * 0.45 };
  });
}

/** Takes the bend out of a lock where it leaves her head. */
function relax(line: Lock['line']) {
  for (let pass = 0; pass < 6; pass++) {
    const middles = line.slice(1, -1).map((_, i) => line[i].at.clone().add(line[i + 2].at).multiplyScalar(0.5));
    middles.forEach((middle, i) => line[i + 1].at.lerp(middle, 0.5 * smoothstep(i / line.length, 0.2, 0.34)));
  }
}

/**
 * The hair round her face: without the locks of the forehead it would start like the rim of a cap,
 * and those of the sides cover her ears. chest: the bone their tips follow.
 */
export function createHairline(surfaces: THREE.BufferGeometry[], shoulders: Shoulders, centre: THREE.Vector3, part: number, head: number, chest: number) {
  const reach = measure(surfaces, centre);
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const data = { position: [] as number[], flow: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  const point = new THREE.Vector3();
  for (const { line, width, tone, isFull, warmth = 0 } of [...foreheadLocks(reach, centre, part, random), ...frontLocks(reach, shoulders, centre, part, random), ...sideLocks(reach, shoulders, centre, random)]) {
    const first = data.position.length / 3;
    const last = line.length - 1;
    if (isFull) relax(line);
    line.forEach(({ towards, at }, step) => {
      const t = step / last;
      const along = line[Math.min(last, step + 1)].at.clone().sub(line[Math.max(0, step - 1)].at);
      const across = along.cross(towards).normalize();
      const half = (width / 2) * lerp(0.12, 1, smoothstep(t, 0, 0.4)) * (1 - (isFull ? 0.75 : 0.6) * smoothstep(t, isFull ? 0.6 : 0.75, 1));
      const low = 1 - smoothstep(at.y, 1.36, 1.5);
      for (const end of [-1, 1]) {
        point.copy(at).addScaledVector(across, end * half);
        data.position.push(point.x, point.y, point.z);
        data.normal.push(towards.x, towards.y, towards.z);
        // the texture is thin at the end of its strands: that is the root
        // fine ones take a few strands of the texture, not all of them squeezed
        const threads = Math.min(1, width / 0.008);
        data.uv.push(((line.length * 0.37 + tone * 9) % (1 - threads * 0.999)) + ((end + 1) / 2) * threads, lerp(0.93, 0.15, smoothstep(t, 0, 0.4)));
        const shade = tone * lerp(0.45, 1, smoothstep(t, 0, 0.3));
        const warm = warmth * smoothstep(t, 0.2, 0.7);
        data.color.push(shade * (1 + warm), shade * (1 + warm * 0.75), shade * (1 + warm * 0.5));
        data.skinIndex.push(head, chest, 0, 0);
        data.skinWeight.push(1 - low, low, 0, 0);
      }
      if (step) {
        const a = first + (step - 1) * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
    flowAlong(data.position, first, data.flow);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['flow', 3], ['normal', 3], ['uv', 2], ['color', 3], ['skinWeight', 4]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], size));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setIndex(index);
  return geometry;
}
