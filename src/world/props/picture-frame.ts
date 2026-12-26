import type { Builder, Vec3 } from '../shared/builder';
import { createPaintedCanvas, type Painting } from './painting';

/** A framed painting on a wall. */
export function createPictureFrame(builder: Builder, position: Vec3, turn: number, width: number, height: number, painting: Painting) {
  const group = builder.group(position, turn);
  builder.box([width + 0.08, height + 0.08, 0.035], builder.trim, [0, 0, 0], group);
  builder.box([width + 0.02, height + 0.02, 0.008], builder.brass, [0, 0, 0.018], group);
  const { geometry, material } = createPaintedCanvas(painting, width, height);
  builder.mesh(geometry, material, [0, 0, 0.024], group);
}
