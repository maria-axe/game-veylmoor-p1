import * as THREE from 'three';
import { loadPicture } from '../../shared/pictures';

/** The sixteen covers, made for the game, four by four in one picture. */
export function loadCovers() {
  const covers = loadPicture('textures/magazines.jpg');
  covers.colorSpace = THREE.SRGBColorSpace;
  covers.anisotropy = 8;
  return covers;
}

/** A magazine facing +z: a thin block of the given width with one of the covers, picked by random. */
export function coverShape(width: number, random: () => number) {
  const shape = new THREE.BoxGeometry(width, width * 1.34, 0.012);
  const pick = Math.floor(random() * 16);
  const { uv } = shape.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((pick % 4) + uv.getX(i)) / 4, (3 - Math.floor(pick / 4) + uv.getY(i)) / 4);
  return shape;
}
