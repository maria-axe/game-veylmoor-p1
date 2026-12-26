import * as THREE from 'three';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
/** The height of the line of her forehead at x: a clean arch, coming down at the temples. */
export const HAIRLINE = { top: 1.612, bend: 12, middle: 0.004 };
export const edge = (x: number) => HAIRLINE.top - HAIRLINE.bend * (x - HAIRLINE.middle) ** 2;

/** Directions from the middle of her head: so many steps round and up. */
const [ROUND, UP] = [72, 36];
const LOCKS = 460;
const STEPS = 9;
/** Over each ear, and their steps. */
const SIDE_LOCKS = 150;
const SIDE_STEPS = 18;

/** How far out her head reaches each way, over skin and hair, from the points of its surfaces. */
function measure(surfaces: THREE.BufferGeometry[], centre: THREE.Vector3) {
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
  tone: number;
}
type Reach = ReturnType<typeof measure>;

/** Fine locks from the line of her forehead, combed back over the crown, their roots uneven. */
function foreheadLocks(reach: Reach, centre: THREE.Vector3, part: number, random: () => number): Lock[] {
  return Array.from({ length: LOCKS }, (_, lock) => {
    const x = lerp(-0.077, 0.083, (lock + random()) / LOCKS);
    const side = x > part ? 1 : -1;
    // from the skin a little below the line; most short, some reaching far back
    const height = edge(x) - 0.0005 - random() ** 3 * 0.0045;
    const forward = Math.sqrt(Math.max(0.0004, 0.0118 - (x - centre.x) ** 2 - ((height - centre.y) * 0.8) ** 2));
    const root = new THREE.Vector3(x - centre.x, height - centre.y, forward).normalize();
    // away from the parting and back
    const away = Math.abs(x - part) / 0.09;
    const goal = new THREE.Vector3(side * lerp(0.42, 1, clamp(away + random() * 0.25, 0, 1)), lerp(0.95, 0.12, clamp(away, 0, 1)), lerp(0.1, -0.35, random())).normalize();
    const length = 0.5 + random() * 0.5;
    const width = 0.0018 + random() * 0.0034;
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

/** Locks from the crown down over her ears, swept back below them to join what hangs behind. */
function sideLocks(reach: Reach, centre: THREE.Vector3, random: () => number): Lock[] {
  return Array.from({ length: 2 * SIDE_LOCKS }, (_, lock) => {
    const side = lock % 2 ? 1 : -1;
    // from behind the ear to a little before it
    const along = random();
    const forward = lerp(-0.05, 0.06, along) - 0.006 * random();
    const lift = 0.002 + random() * 0.007;
    const to = (x: number, y: number, z: number) => new THREE.Vector3(side * x, y - centre.y, z - centre.z);
    const over = [to(0.05, 1.66, forward * 0.9), to(0.085, 1.6, forward), to(0.088, 1.535, forward), to(0.08, 1.478, forward - 0.010)];
    const path = new THREE.CatmullRomCurve3(over);
    const onHead = (t: number) => {
      const towards = path.getPoint(t).normalize();
      return towards.clone().multiplyScalar(reach(towards) + lift * smoothstep(t, 0, 0.25)).add(centre);
    };
    const lobe = onHead(1);
    const tip = new THREE.Vector3(centre.x + side * (0.066 + random() * 0.01), 1.385 + random() * 0.03, -0.062 - (1 - along) * 0.025 - random() * 0.012);
    const bend = new THREE.Vector3(lerp(lobe.x, tip.x, 0.25), 1.438, lerp(lobe.z, tip.z, 0.35));
    const below = new THREE.QuadraticBezierCurve3(lobe, bend, tip);
    const line = Array.from({ length: SIDE_STEPS + 1 }, (_, step) => {
      const t = step / SIDE_STEPS;
      const at = t < 0.62 ? onHead(t / 0.62) : below.getPoint((t - 0.62) / 0.38);
      return { at, towards: at.clone().sub(centre).setY(Math.max(0, at.y - centre.y)).normalize() };
    });
    return { line, width: 0.008 + random() * 0.009, tone: 0.8 + random() * 0.45 };
  });
}

/**
 * The hair round her face: without the locks of the forehead it would start like the rim of a cap,
 * and those of the sides cover her ears. chest: the bone their tips follow.
 */
export function createHairline(surfaces: THREE.BufferGeometry[], centre: THREE.Vector3, part: number, head: number, chest: number) {
  const reach = measure(surfaces, centre);
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const data = { position: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  const point = new THREE.Vector3();
  for (const { line, width, tone } of [...foreheadLocks(reach, centre, part, random), ...sideLocks(reach, centre, random)]) {
    const first = data.position.length / 3;
    const last = line.length - 1;
    line.forEach(({ towards, at }, step) => {
      const t = step / last;
      const along = line[Math.min(last, step + 1)].at.clone().sub(line[Math.max(0, step - 1)].at);
      const across = along.cross(towards).normalize();
      const half = (width / 2) * lerp(0.12, 1, smoothstep(t, 0, 0.4)) * (1 - 0.6 * smoothstep(t, 0.75, 1));
      const low = 1 - smoothstep(at.y, 1.36, 1.5);
      for (const end of [-1, 1]) {
        point.copy(at).addScaledVector(across, end * half);
        data.position.push(point.x, point.y, point.z);
        data.normal.push(towards.x, towards.y, towards.z);
        // the texture is thin at the end of its strands: that is the root
        data.uv.push((end + 1) / 2, lerp(0.93, 0.15, smoothstep(t, 0, 0.4)));
        data.color.push(tone, tone, tone);
        data.skinIndex.push(head, chest, 0, 0);
        data.skinWeight.push(1 - low, low, 0, 0);
      }
      if (step) {
        const a = first + (step - 1) * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['skinWeight', 4]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], size));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setIndex(index);
  return geometry;
}
