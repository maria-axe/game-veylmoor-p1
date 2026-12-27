import * as THREE from 'three';

/** Squares over her shoulders, chest and back, seen from the front: where they start and their size. */
const [LEFT, LOW, SIZE] = [-0.24, 0.98, 0.014];
const [ACROSS, HIGH] = [36, 36];

/** How far her clothes reach to the front and to the back, at each place: what falls on her lies on them. */
export function measureShoulders(cloth: THREE.BufferGeometry) {
  const front = new Float32Array(ACROSS * HIGH).fill(-Infinity);
  const back = new Float32Array(ACROSS * HIGH).fill(Infinity);
  const { position } = cloth.attributes;
  const cell = (x: number, y: number) => [(x - LEFT) / SIZE, (y - LOW) / SIZE];
  for (let i = 0; i < position.count; i++) {
    const [u, v] = cell(position.getX(i), position.getY(i)).map(Math.round);
    for (let a = u - 1; a <= u + 1; a++) for (let b = v - 1; b <= v + 1; b++) {
      if (a < 0 || b < 0 || a >= ACROSS || b >= HIGH) continue;
      front[b * ACROSS + a] = Math.max(front[b * ACROSS + a], position.getZ(i));
      back[b * ACROSS + a] = Math.min(back[b * ACROSS + a], position.getZ(i));
    }
  }
  /** Between the squares round the place that have cloth in them. */
  const read = (from: Float32Array, x: number, y: number) => {
    const [u, v] = cell(x, y);
    let [sum, share] = [0, 0];
    for (const a of [Math.floor(u), Math.floor(u) + 1]) for (const b of [Math.floor(v), Math.floor(v) + 1]) {
      if (a < 0 || b < 0 || a >= ACROSS || b >= HIGH || !Number.isFinite(from[b * ACROSS + a])) continue;
      const weight = (1 - Math.abs(u - a)) * (1 - Math.abs(v - b));
      sum += from[b * ACROSS + a] * weight;
      share += weight;
    }
    return share > 0.02 ? sum / share : null;
  };
  /** A point in front of her, or behind her, brought out of her clothes by at least the gap. */
  return (at: THREE.Vector3, isFront: boolean, gap: number) => {
    const edge = read(isFront ? front : back, at.x, at.y);
    if (edge !== null) at.z = isFront ? Math.max(at.z, edge + gap) : Math.min(at.z, edge - gap);
    return at;
  };
}
export type Shoulders = ReturnType<typeof measureShoulders>;
