import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMaterial } from '../../shared/materials';
import type { Builder } from '../../shared/builder';
import { outward, type Line } from './outline';
import { paint } from './paint';

let water: Uint8ClampedArray | undefined;

/** True where the road lies under water, u and v counted in copies of the puddle picture. */
export function isPuddle(u: number, v: number) {
  if (!water) return false;
  const [x, y] = [Math.floor((((u % 1) + 1) % 1) * 512), Math.floor((1 - (((v % 1) + 1) % 1)) * 511)];
  return water[(y * 512 + x) * 4] < 150;
}

/** How rough the road is from place to place: dark patches are water lying on it. */
export function puddles(repeatX: number, repeatY: number) {
  const texture = paint(512, 512, (draw) => {
    draw.fillStyle = '#b4b4b4';
    draw.fillRect(0, 0, 512, 512);
    let seed = 77;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // each a cluster of soft blots, so that no puddle comes out round
    for (let i = 0; i < 26; i++) {
      const [cx, cy, size] = [random() * 512, random() * 512, 12 + random() * 30];
      for (let k = 0; k < 22; k++) {
        const [x, y] = [cx + (random() - 0.5) * size * 3.4, cy + (random() - 0.5) * size * 1.6];
        const r = size * (0.2 + random() * 0.5);
        const water = draw.createRadialGradient(x, y, 0, x, y, r);
        water.addColorStop(0, 'rgba(62,62,62,0.55)');
        water.addColorStop(1, 'rgba(80,80,80,0)');
        draw.fillStyle = water;
        draw.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  });
  water = (texture.image as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 512, 512).data;
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

let stone: THREE.Material | undefined;

/** A kerb of stone blocks along a line, drawn all at once. */
export function curb(builder: Builder, z: number, line: Line) {
  stone ??= createMaterial({ color: 0x8d8a82, roughness: 0.75 });
  const blocks: { at: THREE.Vector2; turn: number; length: number }[] = [];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const length = a.distanceTo(b);
    const count = Math.max(1, Math.round(length / 1.2));
    const out = outward(a, b);
    for (let k = 0; k < count; k++) {
      blocks.push({ at: a.clone().lerp(b, (k + 0.5) / count), turn: Math.atan2(out.x, out.y), length: length / count });
    }
  }
  // joined by the square of ground they stand in, so that the kerbs of all the streets
  // there can be drawn together afterwards
  const cells = new Map<string, THREE.BufferGeometry[]>();
  const item = new THREE.Object3D();
  for (const { at, turn, length } of blocks) {
    item.position.set(at.x, 0.025, z + at.y);
    item.rotation.y = turn;
    // a hair apart, for the joints to show
    item.scale.x = Math.max(0.05, length - 0.015);
    item.updateMatrix();
    const key = `${Math.floor(at.x / 64)} ${Math.floor(at.y / 64)}`;
    cells.set(key, [...(cells.get(key) ?? []), new THREE.BoxGeometry(1, 0.09, 0.24).applyMatrix4(item.matrix)]);
  }
  for (const boxes of cells.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(boxes), stone);
    mesh.receiveShadow = true;
    builder.scene.add(mesh);
  }
}
