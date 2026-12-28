import * as THREE from 'three';
import { createMaterial } from '../shared/materials';
import { loadPicture } from '../shared/pictures';

/** Oil paintings of the nineteenth century, width over height. */
const PAINTINGS = { abbey: 768 / 491, house: 768 / 504, island: 768 / 400, lake: 634 / 768, lane: 647 / 768, moongazers: 768 / 601 };
export type Painting = keyof typeof PAINTINGS;

const materials = new Map<Painting, THREE.Material>();

function materialOf(name: Painting) {
  if (!materials.has(name)) {
    const map = loadPicture(`textures/paintings/${name}.jpg`);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    // old varnish catches a little of the light
    materials.set(name, createMaterial({ map, color: 0xb8b0a4, roughness: 0.55 }));
  }
  return materials.get(name)!;
}

/** The canvas of a painting, cropped to fill the frame. */
export function createPaintedCanvas(name: Painting, width: number, height: number) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const share = width / height / PAINTINGS[name];
  const [across, down] = [Math.min(1, share), Math.min(1, 1 / share)];
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * across, 0.5 + (uv.getY(i) - 0.5) * down);
  return { geometry, material: materialOf(name) };
}
