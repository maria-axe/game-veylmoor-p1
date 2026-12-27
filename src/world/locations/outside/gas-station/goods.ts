import * as THREE from 'three';
import type { Kit, Turn } from '../../../shared/kit';
import { coverShape } from '../magazines';
import { show } from './atlas';
import type { Materials } from './materials';

/** Where a thing stands: from the middle of the station, its foot, and which way its front looks. */
export type Spot = [x: number, y: number, at: number, turn: number];

/** A bag of crisps: fat in the middle, pressed flat and crimped at both ends, leaning as such things do. */
export function bag(kit: Kit, look: Materials, [x, y, at, turn]: Spot, kind: number, w = 0.17, h = 0.24, d = 0.09) {
  const shape = new THREE.BoxGeometry(w, h, d, 2, 4, 1);
  const { position, uv } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const up = Math.abs(py) / (h / 2);
    const side = Math.abs(px) / (w / 2);
    position.setXYZ(i, px * (up > 0.9 ? 1.04 : 1 - 0.06 * (1 - up)), py, pz * (up > 0.9 ? 0.08 : (1 - 0.55 * side * side) * (1 - 0.35 * up * up)));
    uv.setXY(i, px / w + 0.5, py / h + 0.5);
  }
  shape.computeVertexNormals();
  const lean = (kit.random() - 0.5) * 0.12;
  kit.add(look.labels.material, show(shape, look.labels.packets[kind]), x, y + h / 2, at, [-0.04, turn + lean, lean * 0.4]);
}

/** A printed carton: the label on its front and back, its ground colour round the sides. */
export function carton(kit: Kit, look: Materials, [x, y, at, turn]: Spot, kind: number, w = 0.14, h = 0.2, d = 0.08) {
  const shape = new THREE.BoxGeometry(w, h, d);
  const { uv, normal } = shape.attributes;
  for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getZ(i)) < 0.5) uv.setXY(i, 0.04, 0.97);
  kit.add(look.labels.material, show(shape, look.labels.packets[kind]), x, y + h / 2, at, [0, turn + (kit.random() - 0.5) * 0.08, 0]);
}

/** A tin or a drink can: a printed band and a metal lid. */
export function can(kit: Kit, look: Materials, [x, y, at, turn]: Spot, label: [number, number, number, number], radius = 0.036, h = 0.11) {
  kit.add(look.labels.material, show(new THREE.CylinderGeometry(radius, radius, h * 0.86, 10, 1, true), label), x, y + h / 2, at, [0, turn - Math.PI, 0]);
  kit.add(look.metal, new THREE.CircleGeometry(radius, 10), x, y + h * 0.93, at, [-Math.PI / 2, 0, 0], 0xb8bcc0);
  kit.add(look.metal, new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, h * 0.07, 10, 1, true), x, y + h * 0.965, at, undefined, 0xb8bcc0);
}

/** The colour of what is in each bottle, in the order of the drinks. */
const LIQUIDS = [0x9fc4d8, 0x2a0c06, 0x3a0a34, 0xc87808, 0x1a2008, 0x6a7a18, 0x3a2010, 0xb8b41c];

export function bottle(kit: Kit, look: Materials, [x, y, at, turn]: Spot, kind: number, size = 1) {
  const [r, h] = [0.036 * size, 0.24 * size];
  const outline = [[0, 0], [r * 0.9, 0], [r, h * 0.08], [r, h * 0.62], [r * 0.38, h * 0.85], [r * 0.38, h * 0.93]].map(([a, b]) => new THREE.Vector2(a, b));
  kit.add(look.metal, new THREE.LatheGeometry(outline, 6), x, y, at, undefined, LIQUIDS[kind]);
  kit.add(look.labels.material, show(new THREE.CylinderGeometry(r * 1.01, r * 1.01, h * 0.28, 6, 1, true), look.labels.drinks[kind]), x, y + h * 0.4, at, [0, turn - Math.PI, 0]);
  kit.rod(look.plain, r * 0.42, r * 0.42, h * 0.08, x, y + h * 0.95, at, kind % 2 ? 0xd8d4cc : 0xa8140e, undefined, 6);
}

/** A magazine stood or laid with its cover to the front, leaning back by so much. */
export function magazine(kit: Kit, look: Materials, x: number, y: number, at: number, turn: number, lean: number, width = 0.2) {
  const shape = coverShape(width, kit.random).translate(0, width * 0.67, 0).rotateX(-lean);
  kit.add(look.covers, shape, x, y, at, [0, turn + (kit.random() - 0.5) * 0.06, 0] as Turn);
}

/**
 * A shelf filled from one end to the other with runs of the same thing, its price strip under it. from: the
 * first place on it, along the way across the front of what stands there; turn: the way they face.
 */
export function stockShelf(kit: Kit, look: Materials, from: [number, number, number], length: number, turn: number, height: number) {
  const { random } = kit;
  const [x, y, at] = from;
  const along = [Math.cos(turn), -Math.sin(turn)];
  let kind = 0;
  let form = 0;
  for (let s = 0.09, run = 0; s < length - 0.07; run--) {
    if (run <= 0) {
      kind = Math.floor(random() * look.labels.packets.length);
      // tins and boxes by what they are; the rest comes in bags
      form = [9, 10, 15].includes(kind) ? 2 : [4, 5, 7, 8, 12, 13, 14].includes(kind) ? 1 : 0;
      run = 3 + Math.floor(random() * 3);
    }
    const spot: Spot = [x + along[0] * s, y, at + along[1] * s, turn];
    if (form === 0) {
      bag(kit, look, spot, kind, 0.16, Math.min(0.23, height));
      s += 0.185;
    } else if (form === 1) {
      const low = kind === 14 || kind === 5;
      carton(kit, look, spot, kind, 0.13, low ? 0.09 : Math.min(0.2, height), 0.07);
      s += 0.145;
    } else {
      for (let k = 0; k < (height > 0.22 ? 2 : 1); k++) can(kit, look, [spot[0], y + k * 0.112, spot[2], turn], look.labels.packets[kind]);
      s += 0.092;
    }
  }
}

/** The strip of tickets along the front of a shelf. */
export function priceStrip(kit: Kit, look: Materials, x: number, y: number, at: number, length: number, turn: number) {
  const [u0, v0, u1, v1] = look.labels.prices;
  const shape = show(new THREE.PlaneGeometry(length, 0.04), [u0, v0, u0 + (u1 - u0) * Math.min(1, length / 2.6), v1]);
  kit.add(look.labels.material, shape, x, y, at, [0, turn, 0]);
}
