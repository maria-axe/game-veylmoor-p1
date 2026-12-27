import * as THREE from 'three';

/* The skin of a figure read as points and triangles, and cut along lines. */

export interface Body {
  mesh: THREE.SkinnedMesh;
  /** For each point, how much it follows the bones whose names match. */
  share: (i: number, names: RegExp) => number;
  /** Points at the same place count as one, or the pieces would come apart at the seams. */
  weld: Int32Array;
  triangles: number[][];
}

/** For each point, the first one at the same place, give or take half a millimetre. */
function weldPoints(position: THREE.BufferAttribute) {
  const near = 0.0005;
  const cell = 0.004;
  const cells = new Map<number, number[]>();
  const place = (x: number, y: number, z: number) => (x + 1024) * 4194304 + (y + 1024) * 2048 + z + 1024;
  // the cells a point is in or almost in: nearly always the one
  const around = (v: number) => [...new Set([Math.floor((v - near) / cell), Math.floor((v + near) / cell)])];
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  return Int32Array.from({ length: position.count }, (_, i) => {
    a.fromBufferAttribute(position, i);
    for (const x of around(a.x)) {
      for (const y of around(a.y)) {
        for (const z of around(a.z)) {
          const same = cells.get(place(x, y, z))?.find((k) => b.fromBufferAttribute(position, k).distanceToSquared(a) < near * near);
          if (same !== undefined) return same;
        }
      }
    }
    const home = place(Math.floor(a.x / cell), Math.floor(a.y / cell), Math.floor(a.z / cell));
    if (!cells.has(home)) cells.set(home, []);
    cells.get(home)!.push(i);
    return i;
  });
}

export function readBody(mesh: THREE.SkinnedMesh): Body {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((bone) => bone.name);
  let weld: Int32Array | undefined;
  const index = mesh.geometry.index!;
  const triangles = Array.from({ length: index.count / 3 }, (_, t) => [0, 1, 2].map((k) => index.getX(t * 3 + k)));
  const share = (i: number, wanted: RegExp) => {
    let sum = 0;
    for (let k = 0; k < 4; k++) if (wanted.test(names[skinIndex.getComponent(i, k)])) sum += skinWeight.getComponent(i, k);
    return sum;
  };
  return {
    mesh,
    share,
    triangles,
    // slow to find, and not always needed
    get weld() {
      return (weld ??= weldPoints(position as THREE.BufferAttribute));
    },
  };
}

/**
 * Cuts the skin along the line where field turns from negative to positive, adding points there,
 * so that a garment can end in a clean hem instead of following the triangles. After the first field
 * only the place of a point can be told, not its bones.
 */
export function cut(mesh: THREE.SkinnedMesh, ...fields: ((body: Body, i: number, at: THREE.Vector3) => number)[]) {
  const body = readBody(mesh);
  const source = mesh.geometry.attributes;
  const names = Object.keys(source);
  const data = names.map((name) => Array.from({ length: source[name].count }, (_, i) => Array.from({ length: source[name].itemSize }, (_, k) => source[name].getComponent(i, k))));
  let { triangles } = body;
  for (const field of fields) {
    const values = data[names.indexOf('position')].map(([x, y, z], i) => field(body, i, new THREE.Vector3(x, y, z)));
    const made = new Map<string, number>();
    const between = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const old = made.get(key);
      if (old !== undefined) return old;
      const share = values[a] / (values[a] - values[b]);
      const index = values.length;
      values.push(0);
      const bones = new Map<number, number>();
      for (const [end, part] of [[a, 1 - share], [b, share]] as const) {
        for (let k = 0; k < 4; k++) {
          const bone = data[names.indexOf('skinIndex')][end][k];
          const weight = data[names.indexOf('skinWeight')][end][k] * part;
          if (weight > 0) bones.set(bone, (bones.get(bone) ?? 0) + weight);
        }
      }
      const heavy = [...bones].sort((x, y) => y[1] - x[1]).slice(0, 4);
      while (heavy.length < 4) heavy.push([0, 0]);
      const total = heavy.reduce((sum, [, weight]) => sum + weight, 0);
      names.forEach((name, n) => {
        if (name === 'skinIndex') data[n].push(heavy.map(([bone]) => bone));
        else if (name === 'skinWeight') data[n].push(heavy.map(([, weight]) => weight / total));
        else data[n].push(data[n][a].map((value, k) => value + (data[n][b][k] - value) * share));
      });
      made.set(key, index);
      return index;
    };
    const cutUp: number[][] = [];
    for (const corners of triangles) {
      const inside = corners.map((i) => values[i] > 0);
      const count = inside.filter(Boolean).length;
      if (count === 0 || count === 3) {
        cutUp.push(corners);
        continue;
      }
      // turn the triangle round until the lone corner comes first
      const lone = inside.indexOf(count === 1);
      const [a, b, c] = [0, 1, 2].map((k) => corners[(lone + k) % 3]);
      const [ab, ac] = [between(a, b), between(a, c)];
      cutUp.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
    }
    triangles = cutUp;
  }
  const geometry = new THREE.BufferGeometry();
  names.forEach((name, n) => {
    const flat = data[n].flat();
    const array = name === 'skinIndex' ? new Uint16Array(flat) : new Float32Array(flat);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, source[name].itemSize));
  });
  geometry.setIndex(triangles.flat());
  mesh.geometry = geometry;
}
