import * as THREE from 'three';

/** How often each point takes after its neighbours: enough to lose the facets and keep the folds. */
const PASSES = 3;

/**
 * How the light falls on each shape of the face, as a change from the face at rest. Without it cheeks and
 * brows would move and stay lit as if they had not, like something printed on a mask.
 */
export function bentNormals(geometry: THREE.BufferGeometry, shapes: THREE.BufferAttribute[], lowerLip: Set<number>) {
  const { position } = geometry.attributes;
  const index = geometry.index!;
  const isFace = (i: number) => position.getY(i) > 1.37 && position.getY(i) < 1.625 && position.getZ(i) > 0.01;
  // points in the same place are one, but for the two lips
  const ids = new Map<string, number>();
  const weld = new Map<number, number>();
  const triangles: number[][] = [];
  for (let t = 0; t < index.count; t += 3) {
    const corners = [0, 1, 2].map((k) => index.getX(t + k));
    if (!corners.every(isFace)) continue;
    triangles.push(corners);
    for (const i of corners) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map((n) => Math.round(n * 1e5)).join() + lowerLip.has(i);
      if (!ids.has(key)) ids.set(key, ids.size);
      weld.set(i, ids.get(key)!);
    }
  }
  const near = Array.from({ length: ids.size }, () => new Set<number>());
  for (const corners of triangles) {
    const [a, b, c] = corners.map((i) => weld.get(i)!);
    for (const [from, to] of [[a, b], [b, c], [c, a], [b, a], [c, b], [a, c]]) near[from].add(to);
  }
  const relief = (move: THREE.BufferAttribute | null) => {
    const at = [0, 1, 2].map(() => new THREE.Vector3());
    const by = new THREE.Vector3();
    let ways = near.map(() => new THREE.Vector3());
    for (const corners of triangles) {
      corners.forEach((i, k) => {
        at[k].fromBufferAttribute(position as THREE.BufferAttribute, i);
        if (move) at[k].add(by.fromBufferAttribute(move, i));
      });
      const out = at[1].sub(at[0]).cross(at[2].sub(at[0]));
      for (const i of corners) ways[weld.get(i)!].add(out);
    }
    ways.forEach((way) => way.normalize());
    for (let pass = 0; pass < PASSES; pass++) {
      ways = ways.map((way, i) => {
        const sum = way.clone();
        for (const other of near[i]) sum.addScaledVector(ways[other], 1 / near[i].size);
        return sum.normalize();
      });
    }
    return ways;
  };
  const rest = relief(null);
  return shapes.map((shape) => {
    const bent = relief(shape);
    const change = new Float32Array(position.count * 3);
    const by = new THREE.Vector3();
    for (const [i, id] of weld) by.copy(bent[id]).sub(rest[id]).toArray(change, i * 3);
    return new THREE.BufferAttribute(change, 3);
  });
}
