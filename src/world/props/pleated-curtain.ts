import * as THREE from 'three';
import type { Builder, Vec3 } from '../shared/builder';

/** Fabric hanging in folds. */
export function createPleatedCurtain(
  builder: Builder, material: THREE.Material, position: Vec3,
  { width, height, folds, depth, segments = 30 }: { width: number; height: number; folds: number; depth: number; segments?: number },
) {
  const cloth = new THREE.PlaneGeometry(width, height, segments, 1);
  const points = cloth.attributes.position;
  for (let i = 0; i < points.count; i++) points.setZ(i, Math.sin(points.getX(i) * folds) * depth);
  cloth.computeVertexNormals();
  return builder.mesh(cloth, material, position);
}
