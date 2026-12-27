import * as THREE from 'three';
import { BROWN, GREY, type Kit, type Turn } from './kit';
import { cobwebLook, createCobweb } from '../../../shared/cobweb';
import type { Letter } from './lettering';
import type { Materials } from './materials';
import { BACK, COUNTER_AT, COUNTER_TOP, FRONT, INSIDE, TALL, WIDE } from './size';

/** An old country store, all but bare: the counter and till, crooked shelves, a cold stove and what was left. */
export function buildStore(kit: Kit, look: Materials, letter: Letter) {
  buildCounter(kit, look);
  buildTill(kit, look);
  buildShelves(kit, look);
  buildStove(kit, look);
  buildSacks(kit, look);
  buildCoat(kit, look);
  // webs in the corners and under the beams
  const web = (size: number, x: number, at: number, turn: number, flip = false, y = TALL - size / 2 - 0.05) => kit.add(cobwebLook(), createCobweb(size, flip), x, y, at, [0, turn, 0]);
  web(1.1, -WIDE + 0.62, BACK + 0.11, 0);
  web(0.9, WIDE - 0.52, BACK + 0.11, 0, true);
  web(1, -WIDE + 0.11, BACK + 0.6, Math.PI / 2, true);
  web(0.7, WIDE - 0.11, FRONT - 0.45, -Math.PI / 2, true);
  web(0.6, -1.2, FRONT - 0.09, Math.PI);
}

function buildCounter(kit: Kit, look: Materials) {
  const { random } = kit;
  for (let x = -2.1; x < 2.05; ) {
    const wide = Math.min(0.17 + random() * 0.09, 2.1 - x);
    for (const at of [COUNTER_AT + 0.39, COUNTER_AT - 0.39]) kit.board(look.wall, GREY, [wide - 0.006, 0.93 + random() * 0.02, 0.028], x + wide / 2, 0.51, at, [0, 0, (random() - 0.5) * 0.012]);
    x += wide;
  }
  for (const x of [-2.1, 2.1]) for (let i = 0; i < 4; i++) kit.board(look.wall, GREY, [0.03, 0.95, 0.19], x, 0.52, COUNTER_AT - 0.29 + i * 0.195);
  for (const y of [0.13, 0.9]) kit.board(look.wall, GREY, [4.26, 0.09, 0.035], 0, y, COUNTER_AT + 0.415);
  // three thick planks for a top, rubbed smooth and never quite flush
  for (let i = 0; i < 3; i++) kit.board(look.floor, BROWN, [4.4 - random() * 0.08, 0.06, 0.31], (random() - 0.5) * 0.04, COUNTER_TOP - 0.03 - random() * 0.004, COUNTER_AT - 0.315 + i * 0.315);
  goods(kit, look, -1.85, -1.3, COUNTER_TOP, COUNTER_AT - 0.15, 0.55);
  goods(kit, look, 0.55, 0.95, COUNTER_TOP, COUNTER_AT - 0.2, 0.7);
  // an open ledger and its pencil
  for (const side of [-1, 1]) kit.box(look.dull, [0.17, 0.012, 0.25], 0.12 + side * 0.087, COUNTER_TOP + 0.01, COUNTER_AT + 0.12, 0x8d8266, [0, 0.14, side * 0.05]);
  kit.rod(look.dull, 0.005, 0.005, 0.15, 0.42, COUNTER_TOP + 0.008, COUNTER_AT + 0.2, 0x6a4a1c, [Math.PI / 2, 0, 0.5], 6);
}

/**
 * An old brass register, gone dark: drawer, sloped face of round keys, the hooded window the sum shows in and a
 * crank at the side. It is turned towards the man, so that from across the counter its shape shows.
 */
function buildTill(kit: Kit, look: Materials) {
  const turn: Turn = [0, -1.02, 0];
  const [brass, trim, dark, ivory, red] = [0x3b301d, 0x5a4a2b, 0x15110d, 0x8d846a, 0x4a170f];
  /** A piece laid out about the middle of the till's foot, its keys towards +z. */
  const part = (shape: THREE.BufferGeometry, colour: number, x = 0, y = 0, z = 0, material: THREE.Material = look.iron) =>
    kit.add(material, shape.translate(x, y, z), 1.4, COUNTER_TOP, COUNTER_AT, turn, colour);
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const disc = (radius: number, thick: number, sides = 8) => new THREE.CylinderGeometry(radius, radius, thick, sides);

  for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) part(disc(0.022, 0.02), trim, x, 0.01, z);
  // the drawer under it all
  part(box(0.44, 0.085, 0.43), brass, 0, 0.062);
  part(box(0.38, 0.055, 0.012), dark, 0, 0.062, 0.217);
  part(box(0.36, 0.042, 0.012), brass, 0, 0.062, 0.222);
  part(disc(0.014, 0.022).rotateX(Math.PI / 2), trim, 0, 0.062, 0.236);
  part(box(0.45, 0.014, 0.44), trim, 0, 0.11);
  // the body from its side, sloping down to the front
  const side = new THREE.Shape([[-0.19, 0], [0.2, 0], [0.2, 0.035], [0.015, 0.2], [-0.19, 0.2]].map(([z, y]) => new THREE.Vector2(z, y)));
  part(new THREE.ExtrudeGeometry(side, { depth: 0.37, bevelEnabled: false }).translate(0, 0, -0.185).rotateY(-Math.PI / 2), brass, 0, 0.117);
  for (const x of [-0.19, 0.19]) part(box(0.016, 0.016, 0.25).rotateX(0.728), trim, x, 0.235, 0.108);
  // three rows of round keys on their stems, square to the slope
  const lean = 0.842;
  const out = new THREE.Vector2(Math.sin(lean), Math.cos(lean));
  for (let row = 0; row < 3; row++) {
    const [z, y] = [0.162 - row * 0.05, 0.186 + row * 0.0445];
    for (let k = 0; k < 6; k++) {
      const x = -0.14 + k * 0.056 + (row % 2) * 0.008;
      part(disc(0.005, 0.03, 5).rotateX(lean), dark, x, y + out.y * 0.012, z + out.x * 0.012);
      part(disc(0.019, 0.01).rotateX(lean), k === 5 ? red : ivory, x, y + out.y * 0.03, z + out.x * 0.03);
    }
  }
  // the window on top, under its rounded hood, read from both sides
  part(box(0.34, 0.1, 0.11), brass, 0, 0.367, -0.11);
  part(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), brass, 0, 0.417, -0.11);
  part(box(0.36, 0.014, 0.125), trim, 0, 0.32, -0.11);
  for (const face of [-1, 1]) {
    part(box(0.27, 0.07, 0.006), dark, 0, 0.37, -0.11 + face * 0.056);
    for (const x of [-0.05, 0.012, 0.062]) part(box(0.045, 0.048, 0.004), ivory, x, 0.366, -0.11 + face * 0.06, look.dull);
    part(box(0.29, 0.008, 0.012), trim, 0, 0.41, -0.11 + face * 0.056);
  }
  // a raised panel on the back, towards whoever pays
  part(box(0.3, 0.13, 0.008), trim, 0, 0.215, -0.194);
  part(box(0.27, 0.102, 0.008), brass, 0, 0.215, -0.198);
  // the crank
  part(disc(0.034, 0.02, 10).rotateZ(Math.PI / 2), trim, 0.197, 0.22, -0.04);
  part(box(0.012, 0.1, 0.018).rotateX(-0.7), trim, 0.212, 0.252, -0.008);
  part(disc(0.012, 0.055).rotateZ(Math.PI / 2), dark, 0.245, 0.29, 0.024);
}

/** Dusty tins, bottles, boxes and here and there a lantern, strewn along a stretch. along: 'x' or 'at'. */
function goods(kit: Kit, look: Materials, from: number, to: number, y: number, across: number, fill: number, along: 'x' | 'at' = 'x') {
  const { random } = kit;
  const pick = (list: number[]) => list[Math.floor(random() * list.length)];
  for (let s = from; s < to; s += 0.11 + random() * 0.05) {
    if (random() > fill) continue;
    const slip = (random() - 0.5) * 0.06;
    const [x, at] = along === 'x' ? [s, across + slip] : [across + slip, s];
    const fate = random();
    if (fate < 0.36) {
      // tins, now and then two high, a paper band round each
      for (let i = 0; i < (random() < 0.3 ? 2 : 1); i++) {
        kit.rod(look.iron, 0.04, 0.04, 0.105, x, y + 0.053 + i * 0.106, at, 0x57524a, undefined, 10);
        kit.add(look.dull, new THREE.CylinderGeometry(0.0412, 0.0412, 0.066, 10, 1, true), x, y + 0.053 + i * 0.106, at, [0, random() * 6, 0], pick([0x6a2c1c, 0x2f4230, 0x8a744a, 0x29384a, 0x7a6a50]));
      }
    } else if (fate < 0.66) {
      const tall = 0.75 + random() * 0.45;
      const outline: [number, number][] = [[0, 0], [0.034, 0], [0.038, 0.012], [0.038, 0.16 * tall], [0.014, 0.21 * tall], [0.013, 0.27 * tall], [0.016, 0.28 * tall], [0, 0.28 * tall]];
      kit.turned(look.glass, outline, x, y, at, pick([0x2a3320, 0x3d2a12, 0x4a4c46, 0x1d2a22]), 8);
    } else if (fate < 0.92) {
      const size: [number, number, number] = [0.07 + random() * 0.05, 0.06 + random() * 0.13, 0.06 + random() * 0.06];
      kit.box(look.dull, size, x, y + size[1] / 2, at, pick([0x6a5436, 0x574632, 0x6e6450, 0x4a2e22]), [0, (random() - 0.5) * 0.6 + (along === 'x' ? 0 : Math.PI / 2), 0]);
    } else lantern(kit, look, x, y, at);
  }
}

/** A storm lantern, unlit. */
function lantern(kit: Kit, look: Materials, x: number, y: number, at: number) {
  kit.turned(look.iron, [[0, 0], [0.07, 0], [0.075, 0.025], [0.045, 0.06], [0, 0.06]], x, y, at, 0x35302a, 10);
  kit.turned(look.glass, [[0.035, 0.06], [0.055, 0.11], [0.038, 0.18], [0, 0.18]], x, y, at, 0x55564e, 10);
  kit.turned(look.iron, [[0, 0.18], [0.05, 0.18], [0.02, 0.23], [0.025, 0.25], [0, 0.255]], x, y, at, 0x35302a, 10);
  kit.add(look.iron, new THREE.TorusGeometry(0.075, 0.004, 4, 12, Math.PI), x, y + 0.16, at, [0, 0, 0], 0x35302a);
}

/** A board on two brackets, sunk a little at one end. */
function shelf(kit: Kit, look: Materials, long: number, x: number, y: number, at: number, along: 'x' | 'at', tilt: number) {
  const isX = along === 'x';
  kit.board(look.floor, BROWN, isX ? [long, 0.028, 0.26] : [0.3, 0.028, long], x, y - 0.014, at, isX ? [0, 0, tilt] : [tilt, 0, 0], 0.03);
  for (const end of [-long / 2 + 0.2, long / 2 - 0.2]) {
    const drop = y - 0.07 + (isX ? end * tilt : -end * tilt);
    kit.box(look.iron, isX ? [0.02, 0.11, 0.2] : [0.24, 0.11, 0.02], isX ? x + end : x, drop, isX ? at - 0.02 : at + end, 0x33241a);
  }
}

function buildShelves(kit: Kit, look: Materials) {
  // down the right wall
  const x = WIDE - 0.3;
  for (const [y, tilt, fill] of [[0.7, 0.008, 0.55], [1.35, -0.022, 0.4], [2, 0.014, 0.22]]) {
    shelf(kit, look, 3.2, x, y, INSIDE, 'at', tilt);
    goods(kit, look, INSIDE - 1.45, INSIDE + 1.4, y + 0.015, x, fill, 'at');
  }
  for (const end of [-1.62, 1.62]) kit.board(look.wall, GREY, [0.09, 2.35, 0.06], x - 0.12, 1.17, INSIDE + end, [0, 0, 0.012 * Math.sign(end)], 0.05);
  // and two short ones behind the man
  for (const [y, long, shift, tilt] of [[1.42, 2.8, -0.2, 0.018], [1.98, 2.2, 0.35, -0.035]]) {
    shelf(kit, look, long, shift, y, BACK + 0.19, 'x', tilt);
    goods(kit, look, shift - long / 2 + 0.15, shift + long / 2 - 0.15, y + 0.01, BACK + 0.19, 0.45);
  }
  // an unlit lantern on a nail by the door
  kit.box(look.iron, [0.02, 0.02, 0.12], -1.35, 2.05, FRONT - 0.08, 0x33241a);
  lantern(kit, look, -1.35, 1.78, FRONT - 0.15);
}

/** A pot-bellied stove, cold, its pipe up through the roof. */
function buildStove(kit: Kit, look: Materials) {
  const [x, at] = [-4.25, BACK + 0.75];
  const black = 0x1d1a18;
  kit.turned(look.iron, [[0, 0.14], [0.2, 0.15], [0.23, 0.2], [0.33, 0.38], [0.32, 0.52], [0.21, 0.72], [0.19, 0.76], [0.24, 0.8], [0.24, 0.83], [0, 0.85]], x, 0.04, at, black, 16);
  for (let i = 0; i < 4; i++) {
    const turn = (i + 0.5) * (Math.PI / 2);
    kit.rod(look.iron, 0.025, 0.018, 0.2, x + Math.cos(turn) * 0.19, 0.13, at + Math.sin(turn) * 0.19, black, [Math.sin(turn) * 0.3, 0, -Math.cos(turn) * 0.3], 6);
  }
  kit.rod(look.iron, 0.075, 0.075, TALL + 0.35, x, 0.87 + (TALL + 0.35) / 2, at, 0x2e241c, [0, 0, 0.012], 10);
  for (const y of [1.6, 2.6]) kit.rod(look.iron, 0.085, 0.085, 0.05, x - 0.02, y, at, black, undefined, 10);
  kit.rod(look.iron, 0.11, 0.11, 0.025, x + 0.2, 0.47, at + 0.24, 0x3a2416, [Math.PI / 2, 0, 0.7], 12);
  kit.box(look.dull, [0.9, 0.012, 0.9], x, 0.048, at, 0x151310);
}

function buildSacks(kit: Kit, look: Materials) {
  const { random } = kit;
  const sack = (x: number, at: number, size: number, lean: number) => {
    const shape = new THREE.SphereGeometry(size, 12, 9);
    const { position } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      // slumped: wide below, drawn in at the neck, and creased
      const up = py / size;
      const girth = 1 - 0.35 * Math.max(0, up) + 0.07 * Math.sin(Math.atan2(pz, px) * 7 + up * 5);
      position.setXYZ(i, px * girth, Math.max(py * 1.25, -size * 0.8), pz * girth * 0.8);
    }
    shape.computeVertexNormals();
    kit.add(look.dull, shape, x, size * 0.8, at, [0, random() * 6, lean], 0x655236);
    kit.rod(look.dull, size * 0.22, size * 0.08, size * 0.3, x - Math.sin(lean) * size * 1.25, size * 2.1, at, 0x55442c, [0, 0, lean], 8);
  };
  sack(-3.45, BACK + 0.45, 0.3, 0.08);
  sack(-4.55, BACK + 1.55, 0.27, -0.12);
  sack(-4.5, FRONT - 0.7, 0.24, 0.3);
}

/** A long coat left on a nail. */
function buildCoat(kit: Kit, look: Materials) {
  const [x, at, top] = [-WIDE + 0.13, INSIDE + 0.5, 1.95];
  const outline = [[0.02, 0], [0.09, -0.04], [0.24, -0.16], [0.21, -0.55], [0.27, -0.95], [0.31, -1.2]];
  const shape = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 20);
  const { position } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const fold = 1 + 0.16 * Math.sin(Math.atan2(pz, px) * 9) * Math.min(1, -py * 1.5);
    // flat against the wall
    position.setXYZ(i, px * fold * 0.3, py, pz * fold);
  }
  shape.computeVertexNormals();
  kit.add(look.dull, shape, x, top, at, [0, 0, 0], 0x2b251c);
  for (const side of [-1, 1]) kit.rod(look.dull, 0.055, 0.045, 0.8, x + 0.04, top - 0.55, at + side * 0.24, 0x262018, [-side * 0.09, 0, 0], 8);
  kit.box(look.iron, [0.14, 0.015, 0.015], x - 0.05, top + 0.02, at, 0x33241a);
}
