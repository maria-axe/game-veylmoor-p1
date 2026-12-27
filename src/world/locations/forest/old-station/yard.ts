import * as THREE from 'three';
import { barked, createBark } from '../pines';
import { GREY, type Kit } from './kit';
import type { Letter } from './lettering';
import type { Materials } from './materials';
import { FRONT, PUMPS_AT, WIDE } from './size';

/** Across from the middle of the station, the two pumps. */
export const PUMPS = [-4, 4];
/** Where the lamp on the first pump hangs, out from it and up. */
export const PUMP_LAMP = { x: PUMPS[0] + 0.55, y: 2.55 };
/** The oil cabinet by the second pump. */
export const CABINET: [number, number] = [PUMPS[1] - 0.72, PUMPS_AT];

/** Paints as they are after years out: rust red, a dull green. */
const [RED, GREEN, RUST] = [0x5e1d14, 0x37443a, 0x4a2712];

/** Pumps of another age with glass heads, a pickup that will not leave again, drums and a dead tree. */
export function buildYard(kit: Kit, look: Materials, letter: Letter) {
  for (const x of PUMPS) buildPump(kit, look, letter, x);
  buildCabinet(kit, look);
  // a lamp hung from the canopy by the first: what light there is by the pumps comes from here
  kit.rod(look.iron, 0.008, 0.008, 0.16, PUMP_LAMP.x, PUMP_LAMP.y + 0.3, PUMPS_AT, 0x241c16);
  kit.add(look.tin, new THREE.CylinderGeometry(0.05, 0.19, 0.13, 12, 1, true), PUMP_LAMP.x, PUMP_LAMP.y + 0.18, PUMPS_AT);
  kit.add(look.lamp, new THREE.SphereGeometry(0.05, 10, 8), PUMP_LAMP.x, PUMP_LAMP.y + 0.1, PUMPS_AT);

  buildWreck(kit, look);
  for (const [dx, at] of [[-6.4, -19.8], [-7.2, -20.4], [-6.6, -21.2], [6.5, -24]]) buildDrum(kit, look.paint, dx, at, [RUST, RED, GREEN][Math.floor(kit.random() * 3)]);
  buildTree(kit);
  // and one indoors, by the front wall
  buildDrum(kit, look.drum, WIDE - 0.55, FRONT - 0.6, 0x2a2820);
}

/** A tall pump of long ago: slim red body, the glass the petrol was seen in and its cap, on a cracked kerb. */
function buildPump(kit: Kit, look: Materials, letter: Letter, x: number) {
  const { random } = kit;
  const at = PUMPS_AT;
  // the kerb, its ends round
  const half = 0.85;
  const kerb = new THREE.Shape();
  kerb.absarc(half, 0, 0.45, -Math.PI / 2, Math.PI / 2, false);
  kerb.absarc(-half, 0, 0.45, Math.PI / 2, (Math.PI * 3) / 2, false);
  kit.add(look.dull, new THREE.ExtrudeGeometry(kerb, { depth: 0.09, curveSegments: 8, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 1 }).rotateX(-Math.PI / 2), x + Math.sign(x) * 0.25, 0.01, at, [0, 0, 0], 0x4c4942);
  for (let i = 0; i < 4; i++) {
    let [cx, cz] = [x + (random() - 0.5) * 1.8, at + (random() < 0.5 ? -0.4 : 0.1)];
    for (let step = 0; step < 4; step++) {
      const turn = (random() - 0.5) * 1.6 + Math.PI / 2;
      kit.box(look.dull, [0.012, 0.004, 0.11], cx + Math.sin(turn) * 0.05, 0.127, cz + Math.cos(turn) * 0.05, 0x141210, [0, turn, 0]);
      [cx, cz] = [cx + Math.sin(turn) * 0.1, cz + Math.cos(turn) * 0.1];
    }
  }
  kit.turned(look.paint, [[0, 0.12], [0.27, 0.12], [0.27, 0.2], [0.21, 0.25], [0.18, 0.34], [0, 0.34]], x, 0, at, RUST, 14);
  kit.turned(look.paint, [[0, 0.3], [0.17, 0.3], [0.15, 1.55], [0.19, 1.6], [0.19, 1.68], [0, 1.68]], x, 0, at, RED, 16);
  // the glass, the marks inside it and the cap
  kit.rod(look.globe, 0.14, 0.14, 0.5, x, 1.93, at, 0x9ab0a4, undefined, 14);
  kit.rod(look.iron, 0.012, 0.012, 0.5, x, 1.93, at, 0x6a5a34, undefined, 6);
  for (let i = 0; i < 4; i++) kit.rod(look.iron, 0.045, 0.045, 0.008, x, 1.77 + i * 0.11, at, 0x6a5a34, undefined, 10);
  for (let i = 0; i < 4; i++) {
    const turn = (i + 0.5) * (Math.PI / 2);
    kit.rod(look.iron, 0.01, 0.01, 0.52, x + Math.cos(turn) * 0.148, 1.93, at + Math.sin(turn) * 0.148, 0x4a2a1c, undefined, 5);
  }
  kit.turned(look.paint, [[0, 2.17], [0.19, 2.17], [0.19, 2.24], [0.14, 2.31], [0.05, 2.36], [0.035, 2.42], [0, 2.45]], x, 0, at, RED, 14);
  for (const side of [-1, 1]) letter(kit, 'pumpFace', 0.25, 0.25, x, 1.22, at + side * 0.178, [0, side < 0 ? Math.PI : 0, 0]);
  const out = Math.sign(x);
  const hose = new THREE.CatmullRomCurve3([[0.16, 1.45, 0], [0.34, 1.1, 0.05], [0.42, 0.4, 0.1], [0.56, 0.22, 0.06], [0.5, 0.75, 0.02], [0.24, 1.05, 0]].map(([a, b, c]) => new THREE.Vector3(a * out, b, c)));
  kit.add(look.dull, new THREE.TubeGeometry(hose, 24, 0.024, 6), x, 0, at, [0, 0, 0], 0x0d0c0b);
  kit.rod(look.iron, 0.028, 0.032, 0.15, x + out * 0.22, 1.1, at, 0x3a342c, [0, 0, out * 0.6]);
  kit.rod(look.iron, 0.012, 0.012, 0.22, x - out * 0.21, 1.0, at, 0x3a342c, [0, 0, out * 0.35]);
}

/** The oil cabinet, its lid aslant, beside one of the pumps. */
function buildCabinet(kit: Kit, look: Materials) {
  const [x, at] = CABINET;
  kit.box(look.paint, [0.46, 0.66, 0.36], x, 0.45, at, 0x7a6a28);
  kit.box(look.paint, [0.5, 0.05, 0.42], x, 0.8, at, RUST, [0.16, 0, 0]);
  kit.box(look.iron, [0.34, 0.012, 0.012], x, 0.62, at + 0.185, 0x2a2018);
  for (let i = 0; i < 3; i++) kit.rod(look.paint, 0.045, 0.045, 0.13, x - 0.13 + i * 0.13, 0.9, at - 0.04, [RED, GREEN, RUST][i], undefined, 10);
}

/** A pickup long left: rounded body cut from its side view, empty windows, sunk on three wheels. */
function buildWreck(kit: Kit, look: Materials) {
  const [x, at, turn] = [13, -20, 0.5];
  /** A place in the pickup, across it and along it, in the yard. */
  const place = (across: number, along: number): [number, number] => [x + across * Math.cos(turn) + along * Math.sin(turn), at - across * Math.sin(turn) + along * Math.cos(turn)];
  const side = new THREE.Shape();
  side.moveTo(-2.25, 0.55);
  // over the back wheel, the sill, over the front wheel, then round by the top
  side.lineTo(-1.95, 0.55);
  side.absarc(-1.5, 0.5, 0.45, Math.PI, 0, true);
  side.lineTo(1.05, 0.55);
  side.absarc(1.5, 0.5, 0.45, Math.PI, 0, true);
  side.lineTo(2.25, 0.6);
  side.quadraticCurveTo(2.32, 1.05, 2.05, 1.14);
  side.quadraticCurveTo(1.5, 1.28, 0.95, 1.3);
  side.lineTo(0.55, 1.84);
  side.quadraticCurveTo(0, 1.98, -0.55, 1.86);
  side.lineTo(-0.68, 1.22);
  side.lineTo(-2.25, 1.2);
  side.closePath();
  const body = new THREE.ExtrudeGeometry(side, { depth: 1.64, bevelThickness: 0.11, bevelSize: 0.09, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.82).rotateY(-Math.PI / 2);
  const { uv } = body.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
  kit.add(look.paint, body, x, -0.06, at, [0, turn, 0.025], GREEN);
  const pane = (shape: THREE.BufferGeometry, across: number, y: number, along: number, tilt: [number, number, number]) => {
    const [px, pz] = place(across, along);
    kit.add(look.glass, shape, px, y, pz, tilt, 0x0b0d0e);
  };
  for (const across of [-0.945, 0.945]) {
    const window = new THREE.Shape([[-0.45, 0], [0.72, 0], [0.45, 0.4], [-0.38, 0.42]].map(([a, b]) => new THREE.Vector2(a, b)));
    pane(new THREE.ShapeGeometry(window), across, 1.34, 0, [0, turn + (Math.sign(across) * Math.PI) / 2, 0]);
  }
  // the windscreen leans back, cracked through; the rear window stands upright
  const glass = new THREE.PlaneGeometry(1.5, 0.58);
  const [wx, wz] = place(0, 0.845);
  kit.add(look.glass, glass.clone().rotateX(-0.64), wx, 1.52, wz, [0, turn, 0], 0x0d1012);
  pane(new THREE.PlaneGeometry(1.4, 0.4), 0, 1.55, -0.72, [0, turn + Math.PI, 0]);
  for (const across of [-0.62, 0.62]) {
    const [px, pz] = place(across, 2.31);
    kit.add(look.glass, new THREE.CircleGeometry(0.12, 14), px, 0.93, pz, [0, turn, 0], 0x2c2e28);
  }
  const [bx, bz] = place(0, 2.36);
  kit.box(look.paint, [1.9, 0.16, 0.14], bx, 0.62, bz, RUST, [0, turn, 0.04]);
  const wheel = (across: number, along: number) => {
    const [px, pz] = place(across, along);
    kit.add(look.dull, new THREE.TorusGeometry(0.29, 0.14, 10, 20), px, 0.4, pz, [0, turn + Math.PI / 2, 0], 0x0c0b0a);
    kit.add(look.paint, new THREE.CylinderGeometry(0.2, 0.2, 0.2, 14), px, 0.4, pz, [0, turn, Math.PI / 2], RUST);
  };
  wheel(-0.92, 1.5);
  wheel(0.92, 1.5);
  wheel(-0.92, -1.5);
}

function buildDrum(kit: Kit, material: THREE.Material, x: number, at: number, colour: number) {
  kit.turned(material, [[0, 0], [0.31, 0], [0.325, 0.015], [0.31, 0.04], [0.31, 0.9], [0.325, 0.93], [0.31, 0.945], [0.29, 0.92], [0, 0.915]], x, 0, at, colour, 18);
  for (const y of [0.32, 0.63]) kit.add(material, new THREE.TorusGeometry(0.31, 0.014, 6, 18), x, y, at, [Math.PI / 2, 0, 0], colour);
}

/** A tree dead on its feet, its branches forking. */
function buildTree(kit: Kit) {
  const { random } = kit;
  const bark = createBark();
  const limb = (from: THREE.Vector3, to: THREE.Vector3, thick: number, thin: number, sides: number) => {
    const way = to.clone().sub(from);
    const shape = barked(new THREE.CylinderGeometry(thin, thick, way.length(), sides, 1), thick, way.length());
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
    const middle = from.clone().addScaledVector(way, 0.5);
    kit.add(bark, shape, middle.x, middle.y, middle.z);
  };
  const trunk = [[0, 0, 0, 0.3], [0.08, 1.8, 0.03, 0.22], [-0.06, 3.4, -0.05, 0.16], [0.1, 5.1, 0, 0.06]].map(([dx, y, dz, r]) => ({ at: new THREE.Vector3(-12 + dx, y, -18 + dz), r }));
  for (let i = 1; i < trunk.length; i++) limb(trunk[i - 1].at, trunk[i].at, trunk[i - 1].r, trunk[i].r, 10);
  for (const [height, turn, long] of [[2.6, 4, 1.5], [3.3, 0.2, 2.3], [4, 2.8, 2], [4.6, 1.4, 1.5]]) {
    const from = new THREE.Vector3(-12, height, -18);
    const knee = from.clone().add(new THREE.Vector3(Math.cos(turn) * long * 0.6, long * 0.25, Math.sin(turn) * long * 0.6));
    const tip = knee.clone().add(new THREE.Vector3(Math.cos(turn + 0.5) * long * 0.4, long * 0.45, Math.sin(turn + 0.5) * long * 0.4));
    limb(from, knee, 0.085, 0.05, 6);
    limb(knee, tip, 0.05, 0.008, 5);
    limb(knee, knee.clone().add(new THREE.Vector3((random() - 0.5) * 0.7, 0.2 + random() * 0.5, (random() - 0.5) * 0.7)), 0.03, 0.006, 4);
  }
}

/** A crate or two against the front wall, and boards that have come off it. */
export function buildLitter(kit: Kit, look: Materials) {
  const { random } = kit;
  for (const [x, at, turn] of [[-3.9, -17.9, 0.4], [4.3, -18.6, -0.2]]) kit.board(look.wall, GREY, [0.2, 0.035, 1.4 + random() * 0.6], x, 0.03, at, [0, turn, 0.02], 0.2);
}
