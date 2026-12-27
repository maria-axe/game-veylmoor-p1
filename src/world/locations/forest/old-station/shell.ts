import * as THREE from 'three';
import { buildCanopy } from './canopy';
import { BROWN, GREY, type Kit } from './kit';
import type { Letter } from './lettering';
import type { Materials } from './materials';
import { buildRoof } from './roof';
import { lap } from './siding';
import { BACK, DEEP, DOOR, EAVE, FRONT, INSIDE, RIDGE, TALL, WIDE } from './size';

/** The window in each half of the front: from and to, out from the middle, and how high. */
const WINDOW = { from: DOOR + 0.4, to: WIDE - 0.4, low: 1.1, high: 2.3 };

/** The house itself: walls of single boards under lap boards, floor, roof, and the canopy before it. */
export function buildShell(kit: Kit, look: Materials, letter: Letter) {
  buildWalls(kit, look, letter);
  buildFloor(kit, look);
  buildSiding(kit, look);
  buildTop(kit, look);
  buildCanopy(kit, look, letter);
}

/** Upright boards from one place to another, with gaps between, some snapped off short and some gone. */
function boards(kit: Kit, look: Materials, from: number, to: number, y0: number, y1: number, place: (along: number) => [number, number], turn: number, gone = 0) {
  const { random } = kit;
  for (let along = from; along < to - 0.05; ) {
    const wide = Math.min(0.19 + random() * 0.13, to - along);
    const [x, at] = place(along + wide / 2);
    along += wide + 0.004 + random() ** 3 * 0.025;
    const fate = random();
    // a missing one shows the dark behind; the foot of it is often left
    const top = fate < gone ? y0 + 0.15 + random() * 0.5 : y1 - (random() < 0.3 ? random() * 0.07 : 0);
    const tall = top - y0;
    if (tall < 0.05) continue;
    const lean = (random() - 0.5) * 0.022;
    kit.board(look.wall, GREY, [wide, tall, 0.05], x, y0 + tall / 2, at, [0, turn + (random() - 0.5) * 0.035, lean], fate < gone ? 0.3 : 0.03);
    // rusty nail heads near each end
    if (tall > 1) for (const y of [y0 + 0.12, top - 0.14]) for (const face of [-0.028, 0.028]) kit.box(look.iron, [0.016, 0.016, 0.008], x + Math.sin(turn) * face, y, at + Math.cos(turn) * face, 0x3a1c10, [0, turn, 0]);
  }
}

function buildWalls(kit: Kit, look: Materials, letter: Letter) {
  const { random } = kit;
  boards(kit, look, -WIDE, WIDE, 0, TALL, (x) => [x, BACK], 0, 0.04);
  for (const side of [-1, 1]) boards(kit, look, BACK, FRONT, 0, TALL, (at) => [side * WIDE, at], Math.PI / 2, 0.05);
  for (const side of [-1, 1]) {
    const front = (x: number): [number, number] => [side * x, FRONT];
    // a mirrored run, so that both halves are laid from the door outwards
    boards(kit, look, DOOR, WINDOW.from, 0, TALL, front, 0);
    boards(kit, look, WINDOW.to, WIDE, 0, TALL, front, 0);
    boards(kit, look, WINDOW.from, WINDOW.to, 0, WINDOW.low, front, 0);
    boards(kit, look, WINDOW.from, WINDOW.to, WINDOW.high, TALL, front, 0, 0.1);
    const [middle, wide] = [(side * (WINDOW.from + WINDOW.to)) / 2, WINDOW.to - WINDOW.from];
    const high = WINDOW.high - WINDOW.low;
    // the frame and its bars, the panes grey with dust, and planks nailed across from outside
    for (const y of [WINDOW.low, (WINDOW.low + WINDOW.high) / 2, WINDOW.high]) kit.board(look.wall, GREY, [wide + 0.14, y === WINDOW.low ? 0.1 : 0.06, 0.09], middle, y, FRONT, [0, 0, (random() - 0.5) * 0.012]);
    for (let i = 0; i <= 4; i++) kit.board(look.wall, GREY, [0.06, high, 0.07], middle + (i / 4 - 0.5) * wide, WINDOW.low + high / 2, FRONT);
    for (let i = 0; i < 4; i++) {
      if (random() < 0.2) continue;
      letter(kit, 'dust', wide / 4, high, middle + ((i + 0.5) / 4 - 0.5) * wide, WINDOW.low + high / 2, FRONT);
    }
    boardUp(kit, look, middle, FRONT, wide, 0, true);
  }
  boards(kit, look, -DOOR, DOOR, 2.3, TALL, (x) => [x, FRONT], 0);
  for (const side of [-1, 1]) kit.board(look.wall, GREY, [0.12, 2.36, 0.14], side * DOOR, 1.18, FRONT, [0, 0, side * 0.012]);
  kit.board(look.wall, GREY, [DOOR * 2 + 0.3, 0.13, 0.15], 0, 2.34, FRONT, [0, 0, -0.022]);
  // one more on each side wall, dark
  for (const side of [-1, 1]) boardUp(kit, look, side * (WIDE + 0.01), INSIDE + side * 0.6, 1.1, (side * Math.PI) / 2, false);
  // the frame within: rails along the sides and back
  for (const y of [1.15, 2.45]) {
    kit.board(look.wall, GREY, [WIDE * 2, 0.11, 0.05], 0, y, BACK + 0.06, [0, 0, (random() - 0.5) * 0.008]);
    for (const x of [-WIDE + 0.06, WIDE - 0.06]) kit.board(look.wall, GREY, [0.05, 0.11, DEEP], x, y, INSIDE, [(random() - 0.5) * 0.01, 0, 0]);
  }
  // the door hangs open on one hinge
  const [hinge, swing] = [-DOOR - 0.7, -0.35];
  const leaf = (along: number, y: number, size: [number, number, number], out = 0, tilt = 0.04) =>
    kit.board(look.wall, GREY, size, hinge + along * Math.cos(swing) + out * Math.sin(swing), y, FRONT + 0.3 - along * Math.sin(swing) + out * Math.cos(swing), [0, swing, tilt], 0.04);
  for (let i = 0; i < 5; i++) leaf((i - 2) * 0.3, 1.13 - i * 0.012, [0.285, 2.18 - (i === 3 ? 0.35 : 0), 0.045]);
  for (const y of [0.4, 1.85]) leaf(0, y, [1.46, 0.14, 0.03], 0.04);
  leaf(0, 1.12, [1.75, 0.12, 0.028], 0.042, 0.82);
  // scratched into the boards
  letter(kit, 'dontStop', 1.7, 0.8, 3, 0.62, FRONT + 0.105);
  letter(kit, 'yourName', 2.6, 1.1, -2.8, 2.1, BACK + 0.095);
}

/** Boards from front to back over the bare dark, worn and not quite level. */
function buildFloor(kit: Kit, look: Materials) {
  const { random } = kit;
  kit.box(look.dull, [WIDE * 2, 0.01, DEEP], 0, 0.012, INSIDE, 0x050403);
  for (let x = -WIDE + 0.02; x < WIDE - 0.1; ) {
    const wide = Math.min(0.14 + random() * 0.07, WIDE - x);
    const joint = BACK + 1.5 + random() * (DEEP - 3);
    for (const [from, to] of [[BACK, joint], [joint, FRONT]]) {
      kit.board(look.floor, BROWN, [wide, 0.028, to - from - 0.008], x + wide / 2, 0.03 + (random() - 0.5) * 0.006, (from + to) / 2, [0, (random() - 0.5) * 0.004, 0]);
    }
    x += wide + 0.006 + random() ** 4 * 0.02;
  }
}

/** The roof of the house, its boarded gables, the pipe and vent through it. */
function buildTop(kit: Kit, look: Materials) {
  const { random } = kit;
  // the ties across, where the ceiling was
  for (let at = BACK + 0.9; at < FRONT; at += 1.3) kit.board(look.wall, GREY, [WIDE * 2, 0.14, 0.11], 0, TALL - 0.03, at, [0, (random() - 0.5) * 0.015, (random() - 0.5) * 0.008]);
  buildRoof(kit, look, {
    half: WIDE,
    eave: EAVE,
    ridge: RIDGE,
    over: 0.6,
    from: BACK - 0.55,
    to: FRONT + 0.55,
    holes: [
      { side: -1, up: [3.4, 4.3], along: [-23.6, -22.7] },
      { side: 1, up: [1.6, 2.3], along: [-22, -21.2] },
      { side: 1, up: [4.6, 5.2], along: [-25.3, -24.6] },
    ],
  });
  const under = (y: number) => (WIDE * (RIDGE - y)) / (RIDGE - EAVE);
  lap(kit, look, { from: -WIDE, to: WIDE, place: (x) => [x, FRONT], turn: 0, half: under }, TALL, RIDGE);
  lap(kit, look, { from: -WIDE, to: WIDE, place: (x) => [x, BACK], turn: Math.PI, half: under }, TALL, RIDGE);
  // a small tin vent on the ridge
  kit.rod(look.tin, 0.11, 0.11, 0.34, 0, RIDGE + 0.2, INSIDE - 1.4, 0x8a857c, undefined, 10);
  kit.rod(look.tin, 0.05, 0.2, 0.1, 0, RIDGE + 0.44, INSIDE - 1.4, 0x6a655c, undefined, 10);
  // and the cap of the stove pipe
  kit.rod(look.tin, 0.02, 0.15, 0.08, -4.25, TALL + 1.28, BACK + 0.75, 0x3a2a1c, undefined, 10);
}

/** Lap boards outside, over the upright ones seen from within. */
function buildSiding(kit: Kit, look: Materials) {
  const windows = [-1, 1].map((side): [number, number, number, number] => [...([side * WINDOW.from, side * WINDOW.to].sort((a, b) => a - b) as [number, number]), WINDOW.low, WINDOW.high]);
  lap(kit, look, { from: -WIDE, to: WIDE, place: (x) => [x, FRONT], turn: 0, open: [[-DOOR, DOOR, 0, 2.36], ...windows] }, 0, TALL);
  lap(kit, look, { from: -WIDE, to: WIDE, place: (x) => [x, BACK], turn: Math.PI }, 0, TALL);
  for (const side of [-1, 1]) lap(kit, look, { from: BACK, to: FRONT, place: (at) => [side * WIDE, at], turn: (side * Math.PI) / 2 }, 0, TALL);
  // square posts at the corners, and the casing of the door
  for (const x of [-WIDE, WIDE]) for (const at of [BACK, FRONT]) kit.board(look.wall, GREY, [0.22, TALL + 0.1, 0.22], x + Math.sign(x) * 0.02, TALL / 2, at + (at === FRONT ? 0.02 : -0.02), [0, 0, (kit.random() - 0.5) * 0.012]);
  for (const side of [-1, 1]) kit.board(look.wall, GREY, [0.13, 2.38, 0.05], side * (DOOR + 0.04), 1.19, FRONT + 0.1, [0, 0, side * 0.008]);
  kit.board(look.wall, GREY, [DOOR * 2 + 0.3, 0.15, 0.06], 0, 2.4, FRONT + 0.1, [0, 0, -0.016]);
}

/** A window from outside: its casing and the planks nailed crooked across it, the light inside showing between. */
function boardUp(kit: Kit, look: Materials, middle: number, at: number, wide: number, turn: number, isLit: boolean) {
  const { random } = kit;
  const high = WINDOW.high - WINDOW.low;
  const y = WINDOW.low + high / 2;
  /** A place on the wall's face, so far along it and out from it. */
  const on = (along: number, out: number): [number, number] => [middle + along * Math.cos(turn) + out * Math.sin(turn), at - along * Math.sin(turn) + out * Math.cos(turn)];
  const plank = (size: [number, number, number], along: number, up: number, out: number, tilt: number, broken = 0) => {
    const [x, z] = on(along, out);
    const isSide = Math.abs(Math.sin(turn)) > 0.5;
    kit.board(look.wall, GREY, isSide ? [size[2], size[1], size[0]] : size, x, up, z, isSide ? [tilt, 0, 0] : [0, 0, tilt], broken);
  };
  if (isLit) {
    const [x, z] = on(0, 0.01);
    const pane = new THREE.PlaneGeometry(wide, high);
    // the lamp is towards the middle of the house
    if (middle > 0) for (let i = 0; i < 4; i++) pane.attributes.uv.setX(i, 1 - pane.attributes.uv.getX(i));
    kit.add(look.glow, pane, x, y, z, [0, turn, 0]);
  }
  for (const up of [WINDOW.low - 0.03, WINDOW.high + 0.03]) plank([wide + 0.26, 0.1, 0.07], 0, up, 0.09, (random() - 0.5) * 0.01);
  for (const side of [-1, 1]) plank([0.1, high + 0.1, 0.07], side * (wide / 2 + 0.05), y, 0.09, 0);
  for (let i = 0; i < 6; i++) plank([wide + 0.1 + random() * 0.4, 0.11 + random() * 0.05, 0.03], (random() - 0.5) * 0.14, WINDOW.low + 0.1 + i * 0.205, 0.13 + (i % 2) * 0.02, (random() - 0.5) * (i % 3 ? 0.09 : 0.26), 0.14);
}
