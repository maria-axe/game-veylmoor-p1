import * as THREE from 'three';
import { createPainting } from '../shared/art';
import type { Builder, Vec3 } from '../shared/builder';
import { createMaterial } from '../shared/materials';

/** A framed painting on a wall. */
export function createPictureFrame(builder: Builder, position: Vec3, turn: number, width: number, height: number) {
  const group = builder.group(position, turn);
  builder.box([width + 0.08, height + 0.08, 0.035], builder.trim, [0, 0, 0], group);
  builder.box([width + 0.02, height + 0.02, 0.008], builder.brass, [0, 0, 0.018], group);
  const canvas = createMaterial({ map: createPainting(Math.round(width * 500), Math.round(height * 500)) });
  builder.mesh(new THREE.PlaneGeometry(width, height), canvas, [0, 0, 0.024], group);
}
