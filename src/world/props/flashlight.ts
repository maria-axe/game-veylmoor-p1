import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Gadget } from '../../core/interaction';
import { burden, type Corded } from '../../player/burden';
import { drawTexture } from '../shared/art';
import { createMaterial } from '../shared/materials';

const HEAD = 0.027;
/** How high the middle of the grip is when it stands on its head. */
export const STANDING = 0.134;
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

/** The cord: how thick, how many points it goes through to her wrist and round it, and how wide the loop is. */
const THREAD = 0.0017;
const [REACHING, ROUND] = [10, 16];
const LOOP = 0.034;
const SIDES = 5;

/**
 * Carol's black metal flashlight, a cord at its tail. It has no lamp of its own: it borrows one.
 * Its origin is the middle of the grip and its front is -z.
 */
export class Flashlight extends THREE.Group implements Corded, Gadget {
  readonly tail = 0.094;
  readonly cord = 0.075;
  /** Told by the story: whether she may put it away yet. */
  canBePutAway = false;
  private isPutAway = false;
  private path = Array.from({ length: REACHING + ROUND + 1 }, () => new THREE.Vector3());
  private thread = new THREE.BufferGeometry();
  private glass = createMaterial({ color: 0xaab4c0, roughness: 0.1, emissive: 0xe9f0ff, emissiveIntensity: 0 });

  constructor() {
    super();
    this.name = 'flashlight';
    this.userData.isDynamic = true;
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
    this.piece(mergeGeometries([shell, ...teeth]), black);
    this.piece(turned([[0.0153, -0.058], [0.016, -0.057], [0.016, 0.034], [0.0153, 0.035]]), grip);
    this.piece(mergeGeometries(clip), steel);
    // the inside of the head, bright metal down to the glass
    this.piece(turned([[HEAD, 0.131], [0.0232, 0.131], [0.0225, LENS - 0.001]]), steel);
    this.piece(new THREE.SphereGeometry(0.0052, 14, 8).scale(1, 0.5, 1.25).translate(0, 0.0158, -0.045), rubber);
    this.piece(new THREE.CircleGeometry(0.0228, 32).rotateY(Math.PI).translate(0, 0, -LENS), this.glass);
    this.spin(createMaterial({ color: 0x1b1b1e, roughness: 0.95 }));
    this.drop();
  }

  private piece(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    this.add(mesh);
  }

  private spin(material: THREE.Material) {
    const { path, thread } = this;
    thread.setAttribute('position', new THREE.BufferAttribute(new Float32Array(path.length * SIDES * 3), 3));
    thread.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(path.length * SIDES * 3), 3));
    const index: number[] = [];
    for (let i = 0; i + 1 < path.length; i++) {
      for (let k = 0; k < SIDES; k++) {
        const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
        index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    }
    thread.setIndex(index);
    const mesh = new THREE.Mesh(thread, material);
    mesh.frustumCulled = false;
    this.add(mesh);
  }

  /** The cord as it lies when nobody holds it, the flashlight standing on its head. */
  drop() {
    const start = new THREE.Vector3(0, 0, this.tail);
    const foot = new THREE.Vector3(-0.045, 0.03, THREAD - STANDING);
    this.lead(start, new THREE.Vector3(-0.07, 0.03, this.tail + 0.03), foot, new THREE.Vector3(-0.045 - LOOP, 0.03, foot.z), new THREE.Vector3(0, 0, 1));
  }

  tie(wrist: THREE.Vector3, along: THREE.Vector3) {
    this.updateWorldMatrix(true, false);
    const turn = this.getWorldQuaternion(new THREE.Quaternion()).invert();
    const axis = along.clone().applyQuaternion(turn).normalize();
    const centre = this.worldToLocal(wrist.clone());
    const start = new THREE.Vector3(0, 0, this.tail);
    const out = start.clone().sub(centre);
    out.addScaledVector(axis, -out.dot(axis)).setLength(LOOP);
    const knot = centre.clone().add(out);
    // what is left of its length hangs
    const slack = Math.max(0, this.cord - start.distanceTo(knot));
    const middle = start.clone().add(knot).multiplyScalar(0.5).add(new THREE.Vector3(0, -slack, 0).applyQuaternion(turn));
    this.lead(start, middle, knot, centre, axis);
  }

  /** From its tail by way of middle to the knot, and once round the centre. */
  private lead(start: THREE.Vector3, middle: THREE.Vector3, knot: THREE.Vector3, centre: THREE.Vector3, axis: THREE.Vector3) {
    const { path, thread } = this;
    const arm = knot.clone().sub(centre);
    path.forEach((point, i) => {
      const t = Math.min(1, i / REACHING);
      if (i <= REACHING) point.copy(start).multiplyScalar((1 - t) ** 2).addScaledVector(middle, 2 * t * (1 - t)).addScaledVector(knot, t * t);
      else point.copy(arm).applyAxisAngle(axis, ((i - REACHING) / ROUND) * Math.PI * 2).add(centre);
    });
    const { position, normal } = thread.attributes;
    const [ahead, side, up, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    side.set(1, 0, 0);
    path.forEach((point, i) => {
      ahead.subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
      // carried on from the last one, so that it does not twist
      side.addScaledVector(ahead, -side.dot(ahead));
      if (side.lengthSq() < 1e-4) side.set(ahead.y, -ahead.x, 0.01);
      up.crossVectors(ahead, side.normalize());
      for (let k = 0; k < SIDES; k++) {
        const angle = (k / SIDES) * Math.PI * 2;
        out.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
        normal.setXYZ(i * SIDES + k, out.x, out.y, out.z);
        out.multiplyScalar(THREAD).add(point);
        position.setXYZ(i * SIDES + k, out.x, out.y, out.z);
      }
    });
    position.needsUpdate = normal.needsUpdate = true;
  }

  /** What its own key would do: off, it goes out of sight; on, it is in her hand again. */
  prompt() {
    if (this.isPutAway) return 'Acender a lanterna';
    // not while she is still reaching for it
    return this.canBePutAway && burden.corded === this && this.parent !== null ? 'Guardar a lanterna' : null;
  }

  use() {
    this.isPutAway = !this.isPutAway;
    burden.corded = this.isPutAway ? null : this;
  }

  /** Whether she has it in hand, or on her wrist, and lit. */
  get isHeld() {
    return burden.corded === this;
  }

  set isOn(isOn: boolean) {
    this.glass.emissiveIntensity = isOn ? 3 : 0;
  }

  /**
   * Puts a lamp behind its glass, shining where it points. Hanging by its cord it would light nothing
   * but her feet: its light spreads wider then, and falls ahead of her.
   */
  light(lamp: THREE.SpotLight) {
    this.updateWorldMatrix(true, false);
    const way = this.getWorldDirection(new THREE.Vector3()).negate();
    const hanging = THREE.MathUtils.smoothstep(-way.y, 0.7, 0.92);
    this.localToWorld(lamp.position.set(0, 0, -LENS - 0.01));
    if (this.parent) way.addScaledVector(this.parent.getWorldDirection(ahead), -0.95 * hanging).normalize();
    lamp.target.position.copy(lamp.position).addScaledVector(way, 10);
    lamp.color.set(0xe9f0ff);
    lamp.intensity = THREE.MathUtils.lerp(28, 20, hanging);
    lamp.distance = 30;
    lamp.angle = THREE.MathUtils.lerp(0.54, 0.92, hanging);
    lamp.penumbra = 1;
    lamp.decay = 1.15;
  }
}

const ahead = new THREE.Vector3();
