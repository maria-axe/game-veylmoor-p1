import { penOf } from '../../core/pen';
import * as THREE from 'three';
import type { Builder } from '../../world/shared/builder';

/** A torn, soft patch of vapour. */
function createPatch() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const paint = penOf(canvas);
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const [turn, far] = [random() * Math.PI * 2, random() ** 0.7 * 72];
    const [x, y, r] = [128 + Math.cos(turn) * far, 128 + Math.sin(turn) * far * 0.6, 18 + random() * 34];
    const blot = paint.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, 'rgba(255,255,255,0.09)');
    blot.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = blot;
    paint.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

const PATCHES = 16;

/** Low mist that crawls over the ground of a place: along x from its origin, to both sides of it. */
export function createMist(builder: Builder) {
  const group = new THREE.Group();
  const map = createPatch();
  const patches = Array.from({ length: PATCHES }, (_, i) => {
    const material = new THREE.SpriteMaterial({ map, color: 0x4d5a68, opacity: 0.5, transparent: true, depthWrite: false, fog: false });
    const patch = new THREE.Sprite(material);
    patch.scale.set(6 + (i % 4) * 1.5, 1.9 + (i % 3) * 0.5, 1);
    group.add(patch);
    return patch;
  });
  group.visible = false;
  builder.scene.add(group);
  return {
    group,
    /** Where it has drifted to by then. */
    drift(t: number) {
      patches.forEach((patch, i) => {
        const side = i % 2 ? 1 : -1;
        patch.position.set(3 + ((i * 1.9) % 26), patch.scale.y * 0.42 + 0.06 * Math.sin(t * 0.3 + i), side * (1.5 + ((i * 2.3) % 6)) + ((t * 0.16 + i) % 4) - 2);
        patch.material.opacity = 0.42 + 0.16 * Math.sin(t * 0.21 + i * 1.7);
      });
    },
  };
}
