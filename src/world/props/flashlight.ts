import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawTexture } from '../shared/art';
import { createMaterial } from '../shared/materials';

/** How wide its head is, from the middle: what it rests on when it is laid down. */
export const HEAD = 0.027;
/** How far the glass is ahead of the middle of the grip. */
const LENS = 0.128;

/** A solid turned on a lathe, from [radius, how far ahead] points; the front is -z. */
const turned = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([radius, ahead]) => new THREE.Vector2(radius, ahead)), 36).rotateX(-Math.PI / 2);

/** The cross-cut pattern that keeps the grip from slipping, as bumps. */
function createKnurling() {
  const texture = drawTexture(64, 64, (draw) => {
    const picture = draw.createImageData(64, 64);
    for (let i = 0; i < 64 * 64; i++) {
      const [x, y] = [(i % 64) / 32, Math.floor(i / 64) / 32];
      const ridge = (at: number) => Math.abs((at % 1) - 0.5) * 2;
      const height = 255 * Math.min(ridge(x + y), ridge(x - y + 2));
      picture.data.set([height, height, height, 255], i * 4);
    }
    draw.putImageData(picture, 0, 0);
  });
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(12, 10);
  return texture;
}

/** Carol's black metal flashlight. It has no lamp of its own: it borrows one. */
export class Flashlight {
  /** Its origin is the middle of the grip and its front is -z. */
  readonly object = new THREE.Group();
  private glass = createMaterial({ color: 0xaab4c0, roughness: 0.1, emissive: 0xe9f0ff, emissiveIntensity: 0 });

  constructor() {
    this.object.name = 'flashlight';
    this.object.userData.isDynamic = true;
    const black = createMaterial({ color: 0x17181b, metalness: 0.55, roughness: 0.4 });
    const grip = createMaterial({ color: 0x131416, metalness: 0.45, roughness: 0.55, bumpMap: createKnurling(), bumpScale: 1.4 });
    const rubber = createMaterial({ color: 0x0b0b0c, roughness: 0.95 });
    const steel = createMaterial({ color: 0x8b9097, metalness: 0.85, roughness: 0.3 });

    // the tail cap, the neck with its cooling fins and the head, all of a piece
    const fins = [0.064, 0.071, 0.078].flatMap((at): [number, number][] => [[0.0165, at], [0.0215, at + 0.0008], [0.0215, at + 0.0038], [0.0165, at + 0.0046]]);
    const shell = turned([[0, -0.092], [0.0125, -0.092], [0.0158, -0.089], [0.0158, -0.068], [0.0142, -0.066], [0.0142, -0.063], [0.0152, -0.062], [0.0152, 0.052], [0.0165, 0.056], ...fins, [0.018, 0.087], [0.0245, 0.101], [HEAD, 0.106], [HEAD, 0.131]]);
    // teeth round the rim, as on the ones made to be knocked about
    const teeth = Array.from({ length: 8 }, (_, i) => new THREE.BoxGeometry(0.0095, 0.0032, 0.005).translate(0, HEAD - 0.0021, -0.1325).rotateZ((i / 8) * Math.PI * 2));
    const clip = [new THREE.BoxGeometry(0.0065, 0.0012, 0.062).translate(0, -0.0195, -0.012), new THREE.BoxGeometry(0.0065, 0.005, 0.004).translate(0, -0.0172, 0.018)];
    this.add(mergeGeometries([shell, ...teeth]), black);
    this.add(turned([[0.0153, -0.058], [0.016, -0.057], [0.016, 0.034], [0.0153, 0.035]]), grip);
    this.add(mergeGeometries(clip), steel);
    // the inside of the head, bright metal down to the glass
    this.add(turned([[HEAD, 0.131], [0.0232, 0.131], [0.0225, LENS - 0.001]]), steel);
    this.add(new THREE.SphereGeometry(0.0052, 14, 8).scale(1, 0.5, 1.25).translate(0, 0.0158, -0.045), rubber);
    this.add(new THREE.CircleGeometry(0.0228, 32).rotateY(Math.PI).translate(0, 0, -LENS), this.glass);
  }

  private add(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.object.add(mesh);
  }

  set isOn(isOn: boolean) {
    this.glass.emissiveIntensity = isOn ? 3 : 0;
  }

  /** Puts a lamp behind its glass, shining where it points. */
  light(lamp: THREE.SpotLight) {
    this.object.updateWorldMatrix(true, false);
    this.object.localToWorld(lamp.position.set(0, 0, -LENS - 0.01));
    this.object.localToWorld(lamp.target.position.set(0, 0, -10));
    lamp.color.set(0xe9f0ff);
    lamp.intensity = 28;
    lamp.distance = 30;
    lamp.angle = 0.54;
    lamp.penumbra = 1;
    lamp.decay = 1.15;
  }
}
