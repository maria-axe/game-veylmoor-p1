import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Builder } from '../../shared/builder';

/** A spot along a winding road: x, at (along z), and the unit step to its left side going west (+at). */
export interface Sample {
  x: number;
  at: number;
  nx: number;
  nz: number;
}

/** Spots every so many metres along a smooth curve through the points given as [x, at]. */
export function samplePath(points: [number, number][], step = 4): Sample[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, at]) => new THREE.Vector3(x, 0, at)), false, 'centripetal');
  const count = Math.round(curve.getLength() / step);
  return Array.from({ length: count + 1 }, (_, i) => {
    const point = curve.getPointAt(i / count);
    const way = curve.getTangentAt(i / count);
    return { x: point.x, at: point.z, nx: way.z, nz: -way.x };
  });
}

/** The spot that far to the side of the road: negative is north, going west. */
export const beside = (sample: Sample, offset: number) => new THREE.Vector2(sample.x + sample.nx * offset, sample.at + sample.nz * offset);

/** How many samples are drawn together, so that the far pieces can be left out. */
const PIECE = 18;

/**
 * A strip following the road between two offsets. scale is how much texture goes in a metre;
 * with dashed, only every other stretch is laid.
 */
export function ribbon(samples: Sample[], from: number, to: number, y: number, z: number, material: THREE.Material, parent: THREE.Object3D, scale = 0.25, dashed = false, lift: (x: number, at: number) => number = () => 0) {
  for (let start = 0; start < samples.length - 1; start += PIECE) {
    const position: number[] = [];
    const uv: number[] = [];
    // how far from the middle of the road, for the wheel tracks of the asphalt
    const across: number[] = [];
    const index: number[] = [];
    for (let i = start; i < Math.min(start + PIECE, samples.length - 1); i++) {
      if (dashed && i % 2) continue;
      const base = position.length / 3;
      for (const point of [beside(samples[i], from), beside(samples[i], to), beside(samples[i + 1], from), beside(samples[i + 1], to)]) {
        position.push(point.x, y + lift(point.x, point.y), z + point.y);
        uv.push(point.x * scale, -(z + point.y) * scale);
      }
      across.push(from, to, from, to);
      // facing up
      index.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    if (!index.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('across', new THREE.Float32BufferAttribute(across, 1));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    if (geometry.getAttribute('normal').getY(0) < 0) {
      geometry.setIndex(index.reverse());
      geometry.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

/** An invisible barrier along the road at that offset; skip says where to leave it open. */
export function barrier(builder: Builder, samples: Sample[], offset: number, height: number, z: number, skip?: (point: THREE.Vector2) => boolean, lift: (x: number, at: number) => number = () => 0) {
  for (let i = 1; i < samples.length; i++) {
    const [a, b] = [beside(samples[i - 1], offset), beside(samples[i], offset)];
    if (skip?.(a) || skip?.(b)) continue;
    const turn = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(-(b.y - a.y), b.x - a.x));
    builder.world.createCollider(
      RAPIER.ColliderDesc.cuboid(a.distanceTo(b) / 2 + 0.1, height / 2, 0.2)
        .setTranslation((a.x + b.x) / 2, height / 2 + lift((a.x + b.x) / 2, (a.y + b.y) / 2), z + (a.y + b.y) / 2)
        .setRotation(turn),
    );
  }
}
