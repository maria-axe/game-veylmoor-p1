import { penOf } from '../../../core/pen';
import { WALLS, type Room } from '../../../audio/indoors';
import * as THREE from 'three';
import { say } from '../../../audio/voice';
import { playCarDoor, sideOf } from '../../../audio/street-sounds';
import type { Interactable } from '../../../core/interaction';
import { saveCheckpoint } from '../../../core/save';
import type { Builder, Vec3 } from '../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import { mergeStatic } from '../../shared/merge-static';
import { keepOutOfMirrors } from '../../shared/layers';
import { shadeCorners } from '../../shared/contact';
import { corners, isOnScreen } from '../../shared/room-visibility';
import { addFloor, HILL } from '../../shared/ground';
import { paint } from '../outside/paint';
import { cobwebLook, createCobweb } from '../../shared/cobweb';
import { BALCONY_DOOR, buildBalcony } from './balcony';
import { CabinDoor } from './cabin-door';
import { buildOmens } from './omens';
import { furnish } from './cabin-furniture';
import { growWoods } from './cabin-woods';
import { createLogLook, Woodpile } from './firewood';
import { createRandom } from '../../shared/random';
import { createLawn, createWeeds } from './grass';
import { Hearth } from './hearth';
import type { Luggage } from '../../props/luggage';
import { dusty } from './dust';
import { barked, createBark } from './pines';
import { plantTallPines, type TallPine } from './tall-pines';
import { createBushes } from './track';

/** Where the road ends in a crossroads, along x. */
export const ROAD_END = -1180;
/** Up the hill: where the dirt road stops and the walls of the cabin, along x, and how far south they are. */
export const CABIN_AT = 175;
/** At the head of the lake, facing out over the water. */
export const FRONT = -1478;
let yardZ = -Infinity;
/** The porch and the way out onto the water are for walking: the car is left beside the house. */
export const isFootOnly = (x: number, z: number) => x > FRONT - 0.5 && x < FRONT + 42 && Math.abs(z - yardZ) < 5.6;
const BACK = FRONT - 7;
/** The house for the ear, the forest laid out at forestZ. No doorway: its door is shut behind her. */
export const cabinRoom = (forestZ: number): Room => ({ x: [BACK, FRONT], z: [forestZ + CABIN_AT - HALF, forestZ + CABIN_AT + HALF], walls: WALLS.logs });
const HALF = 4.5;
const TALL = 3.1;
const DOOR = 0.72;
const DOORWAY = 2.4;
/** Where the upper dark window is, along at. */
const WINDOW = 2.7;
/** Metres covered by one picture of boards and of bricks. */
const BOARDS = 4.2;
const BRICKS = 2;
/** Where the roof starts and where it peaks: high enough for her head at the top of the stair, by the wall. */
const EAVES = 5.1;
/** The bedroom floor, and the stair up to it along the north wall: its width, and where it runs, from the front. */
const UPSTAIRS = TALL + 0.08;
/** The boards of the upper veranda. */
const PORCH_ABOVE = TALL + 0.13;
const STAIR = 1.2;
const [FOOT, HEAD] = [1.1, 4.9];
const RIDGE = 10.1;
/** What is kept clear of trees: the trail and the clearing about the cabin, as x and at. */
export const inClearing = (x: number, at: number) => x > FRONT - 18 && x < FRONT + 24 && Math.abs(at - CABIN_AT) < 17;

/**
 * The end of the road: a cabin without a light in it, that can be walked into. She has to
 * fetch firewood and light the hearth herself; what happens after that is not written yet.
 */
export function buildCabin(builder: Builder, parent: THREE.Object3D, forestZ: number, luggage: Luggage, isTaken: (x: number, at: number) => boolean, isWater: (x: number, at: number) => boolean) {
  const { random } = builder;
  // everything is built as on flat ground and lifted to the top of the hill
  const z = forestZ + CABIN_AT;
  yardZ = z;
  const lift = HILL.height;
  /** An invisible box; only what asks for it pushes the camera. */
  const solid = (size: Vec3, [x, y, at]: Vec3, isWall = false) => {
    const collider = builder.solid(size, [x, y + lift, at]);
    if (isWall) builder.walls.add(collider.handle);
    else builder.walls.delete(collider.handle);
    return collider;
  };
  const group = new THREE.Group();
  parent.add(group);

  const logs = createPhotoMaterial('floor', 1, 1, 0xbdbcae);
  const wood = createPhotoMaterial('floor', 1, 1, 0x6e685a);
  const boards = createPhotoMaterial('floor', 1, 1, 0xaa9a86);
  // the floor indoors, under years of dust
  const planking = dusty(createPhotoMaterial('floor', 1, 1, 0xaa9a86));
  const bricks = createPhotoMaterial('darkbrick', 1, 1, 0x9a8c84);
  const shingles = paint(256, 256, (draw) => {
    for (let row = 0; row < 8; row++) {
      for (let i = -1; i < 9; i++) {
        const tone = 34 + random() * 30;
        const x = i * 32 + (row % 2) * 16;
        draw.fillStyle = `rgb(${tone + 8}, ${tone + 2}, ${tone - 6})`;
        draw.fillRect(x, row * 32, 31, 32);
        draw.fillStyle = 'rgba(0, 0, 0, 0.55)';
        draw.fillRect(x, row * 32 + 27, 31, 5);
      }
    }
  });
  const moss = penOf(shingles.image);
  for (let i = 0; i < 260; i++) {
    moss.fillStyle = `hsla(${70 + random() * 40}, 30%, ${10 + random() * 16}%, ${0.25 + random() * 0.5})`;
    moss.beginPath();
    moss.ellipse(random() * 256, random() * 256, 2 + random() * 11, 2 + random() * 6, random() * 3, 0, Math.PI * 2);
    moss.fill();
  }
  moss.fillStyle = '#0b0806';
  for (let i = 0; i < 4; i++) moss.fillRect(Math.floor(random() * 8) * 32, Math.floor(random() * 8) * 32, 31, 30);
  shingles.wrapS = shingles.wrapT = THREE.RepeatWrapping;
  shingles.repeat.set(4, 4);
  const roof = new THREE.MeshStandardMaterial({ map: shingles, roughness: 0.9 });
  const tile = createMaterial({ color: 0x5d5a52, roughness: 1 });
  const clay = createMaterial({ color: 0x9a5530, roughness: 0.8 });
  const soot = createMaterial({ color: 0x050403, roughness: 1 });
  // lamps long out, their glass sooted
  const lampGlass = createMaterial({ color: 0x14110c, roughness: 0.35 });

  /** Lays a picture over a box at its true size, the grain running the long way. */
  const lay = (mesh: THREE.Mesh, [w, h, d]: Vec3, tile: number) => {
    const uv = mesh.geometry.attributes.uv;
    // the faces of a box in order: two across x, two across y, two across z
    [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([across, up], face) => {
      const isUpright = up > across * 3;
      for (let i = face * 4; i < face * 4 + 4; i++) {
        const [u, v] = [(uv.getX(i) * across) / tile, (uv.getY(i) * up) / tile];
        uv.setXY(i, isUpright ? v : u, isUpright ? u : v);
      }
    });
  };
  const box = (size: Vec3, material: THREE.Material, x: number, y: number, at: number, host: THREE.Object3D = group) => {
    const mesh = builder.box(size, material, [x, y, z + at], host);
    if (material === logs || material === wood || material === boards || material === planking) lay(mesh, size, BOARDS);
    if (material === bricks) lay(mesh, size, BRICKS);
    return mesh;
  };
  const block = (size: Vec3, x: number, at: number) => solid(size, [x, size[1] / 2, z + at], true);
  /** A wall of the upper floor. */
  const block3 = (size: Vec3, x: number, at: number) => solid(size, [x, TALL + size[1] / 2, z + at], true);
  const middle = (FRONT + BACK) / 2;
  const deep = FRONT - BACK;

  // room to leave the car before the house, and the woods closing in round the clearing
  // the yard runs down to the lake; on the north side it is left open for the trail
  solid([36, 1.4, 0.4], [FRONT + 2, 0.7, z + 17]);
  solid([14, 1.4, 0.4], [FRONT - 9, 0.7, z - 17]);
  solid([0.4, 1.4, 34], [FRONT - 15.5, 0.7, z]);

  // the house on the cover of the game: two floors of dark boards under a steep gable and a
  // wooden veranda on each floor
  box([deep, 0.06, HALF * 2], planking, middle, 0.03, 0);
  box([0.25, TALL, HALF * 2], logs, BACK, TALL / 2, 0);
  block([0.25, TALL, HALF * 2], BACK, 0);
  for (const side of [-HALF, HALF]) {
    box([deep, TALL, 0.25], logs, middle, TALL / 2, side);
    block([deep, TALL, 0.25], middle, side);
  }
  for (const side of [-1, 1]) {
    const length = HALF - DOOR;
    const at = side * (DOOR + length / 2);
    box([0.25, TALL, length], logs, FRONT, TALL / 2, at);
    block([0.25, TALL, length], FRONT, at);
  }
  box([0.25, TALL - DOORWAY, DOOR * 2], logs, FRONT, (TALL + DOORWAY) / 2, 0);
  /** A stretch of the bedroom floor, from x0 to x1 and from at0 to at1. */
  const storey = (x0: number, x1: number, at0: number, at1: number) => {
    box([x1 - x0, 0.08, at1 - at0], planking, (x0 + x1) / 2, TALL + 0.04, (at0 + at1) / 2);
    // and for the view the beams under it, as one
    builder.viewStop([x1 - x0, 0.3, at1 - at0], [(x0 + x1) / 2, lift + TALL - 0.07, z + (at0 + at1) / 2]);
  };
  storey(BACK, FRONT - HEAD, -HALF, HALF);
  storey(FRONT - HEAD, FRONT - FOOT, -HALF + STAIR, HALF);
  storey(FRONT - FOOT, FRONT, -HALF, HALF);

  shadeCorners(group, [BACK + 0.125, FRONT - 0.125], [0.06, TALL], [z - HALF + 0.125, z + HALF - 0.125]);

  // upstairs
  const upper = EAVES - TALL;
  box([0.25, upper, HALF * 2], logs, BACK, TALL + upper / 2, 0);
  // the front is open where the door to the veranda is, a little way up into the gable
  const beside = HALF - BALCONY_DOOR.half;
  for (const side of [-1, 1]) box([0.25, upper, beside], logs, FRONT, TALL + upper / 2, side * (HALF - beside / 2));
  for (const side of [-HALF, HALF]) box([deep, upper, 0.25], logs, middle, TALL + upper / 2, side);
  const notch = UPSTAIRS + BALCONY_DOOR.height - EAVES;
  for (const x of [FRONT, BACK]) {
    const gable = new THREE.Shape();
    gable.moveTo(-HALF, 0);
    if (x === FRONT) for (const [at, y] of [[-1, 0], [-1, 1], [1, 1], [1, 0]]) gable.lineTo(at * BALCONY_DOOR.half, y * notch);
    gable.lineTo(HALF, 0);
    gable.lineTo(0, RIDGE - EAVES);
    const triangle = new THREE.ExtrudeGeometry(gable, { depth: 0.24, bevelEnabled: false });
    // the boards of the gable at the same scale as those below
    const uv = triangle.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / BOARDS, uv.getY(i) / BOARDS);
    builder.mesh(triangle, logs, [x - 0.12, EAVES, z], group).rotation.y = Math.PI / 2;
  }
  // the roof reaches forward over the upper veranda
  const slope = Math.atan((RIDGE - EAVES) / HALF);
  const [rear, front] = [BACK - 0.6, FRONT + 2.4];
  for (const side of [-1, 1]) {
    const run = HALF + 1.5;
    const slab = box([front - rear, 0.14, run / Math.cos(slope)], roof, (front + rear) / 2, RIDGE + 0.08 - (run / 2) * Math.tan(slope), side * (run / 2));
    slab.rotation.x = side * slope;
  }
  box([front - rear + 0.1, 0.16, 0.22], roof, (front + rear) / 2, RIDGE + 0.14, 0);
  box([0.8, RIDGE + 1.1, 1.2], bricks, BACK - 0.4, (RIDGE + 1.1) / 2, -1.6);

  // the verandas: a deck below, another above it, posts from the ground to the roof, railings
  const deck = 2.4;
  box([deck, 0.14, HALF * 2 + 0.3], wood, FRONT + deck / 2, 0.02, 0);
  box([deck + 0.1, 0.14, HALF * 2 + 0.3], wood, FRONT + deck / 2, TALL + 0.06, 0);
  for (const at of [-HALF, -1.7, 1.7, HALF]) {
    box([0.16, TALL, 0.16], wood, FRONT + deck - 0.08, TALL / 2, at);
    solid([0.16, 1.4, 0.16], [FRONT + deck - 0.08, 0.7, z + at]);
    // a brace in each corner under the upper deck
    for (const side of [-1, 1]) if (Math.abs(at + side * 0.3) <= HALF) box([0.08, 0.08, 0.6], wood, FRONT + deck - 0.08, TALL - 0.28, at + side * 0.24).rotation.x = -side * 0.75;
  }
  const rail = (floor: number, from: number, to: number, x: number) => {
    box([0.09, 0.08, to - from], wood, x, floor + 0.98, (from + to) / 2);
    box([0.06, 0.05, to - from], wood, x, floor + 0.2, (from + to) / 2);
    for (let at = from + 0.12; at < to; at += 0.19) {
      if (random() < 0.1) continue;
      const bar = box([0.045, 0.8, 0.045], wood, x, floor + 0.57, at);
      if (random() < 0.1) bar.rotation.x = (random() - 0.5) * 0.6;
    }
  };
  rail(TALL + 0.1, -HALF, HALF, FRONT + deck - 0.08);
  // below, the way to the door is left open
  for (const side of [-1, 1]) rail(0.08, side < 0 ? -HALF : 1.7, side < 0 ? -1.7 : HALF, FRONT + deck - 0.08);
  for (const at of [-HALF, HALF]) {
    for (const floor of [0.08, TALL + 0.1]) {
      box([deck - 0.1, 0.08, 0.09], wood, FRONT + deck / 2, floor + 0.98, at);
      for (let x = 0.25; x < deck - 0.1; x += 0.19) box([0.045, 0.9, 0.045], wood, FRONT + x, floor + 0.52, at);
    }
  }

  // windows: all dark on her arrival; once the fire burns, it shows through the curtains below
  const curtains = paint(128, 96, (draw) => {
    const glow = draw.createRadialGradient(64, 56, 6, 64, 56, 84);
    glow.addColorStop(0, '#d9a04c');
    glow.addColorStop(1, '#57200a');
    draw.fillStyle = glow;
    draw.fillRect(0, 0, 128, 96);
    draw.fillStyle = 'rgba(70, 30, 8, 0.75)';
    for (const [from, to] of [[0, 40], [128, 82]]) {
      draw.beginPath();
      draw.moveTo(from, 0);
      draw.lineTo(to + (from ? -12 : 12), 0);
      draw.quadraticCurveTo(to, 50, from + (from ? -16 : 16), 96);
      draw.lineTo(from, 96);
      draw.fill();
    }
  });
  const amber = new THREE.MeshStandardMaterial({ map: curtains, emissive: 0xffffff, emissiveMap: curtains, emissiveIntensity: 0, color: 0x14110e, roughness: 0.4 });
  const darkGlass = createMaterial({ color: 0x050607, roughness: 0.55, metalness: 0.1 });
  const pane = (material: THREE.Material, x: number, y: number, at: number, turn: number, w = 1.15, h = 0.95) => {
    const frame = builder.group([x, y, z + at], turn, group);
    const glass = builder.mesh(new THREE.PlaneGeometry(w, h), material, [0, 0, 0.01], frame);
    glass.castShadow = false;
    glass.userData.isDynamic = material === amber;
    for (const [bw, bh, bx, by] of [[w + 0.16, 0.09, 0, h / 2], [w + 0.24, 0.1, 0, -h / 2], [0.09, h, -w / 2, 0], [0.09, h, w / 2, 0], [0.05, h, 0, 0], [w, 0.05, 0, 0.08]]) {
      builder.box([bw, bh, 0.06], wood, [bx, by, 0.04], frame).castShadow = false;
    }
  };
  pane(amber, FRONT + 0.13, 1.7, 2.9, Math.PI / 2, 1.35, 1.15);
  pane(darkGlass, FRONT + 0.13, 1.7, -2.9, Math.PI / 2, 1.35, 1.15);
  pane(darkGlass, FRONT + 0.13, TALL + 1.45, -2.7, Math.PI / 2);
  pane(darkGlass, FRONT + 0.13, TALL + 1.45, WINDOW, Math.PI / 2);
  // one of them boarded up, badly
  for (const [y, tilt, w] of [[1.95, 0.22, 1.7], [1.55, -0.16, 1.65], [1.2, 0.07, 1.5]]) box([0.05, 0.16, w], wood, FRONT + 0.24, y, -2.9).rotation.x = tilt;
  pane(amber, middle + 1, 1.55, -HALF - 0.13, Math.PI);
  pane(darkGlass, FRONT + 0.13, EAVES + 1.9, 0, Math.PI / 2, 0.7, 0.6);

  // along the front of the roof: a heavy board, a row of pale tiles and the rafters under it
  for (const side of [-1, 1]) {
    const run = HALF + 1.5;
    const along = run / Math.cos(slope);
    for (const [x, drop] of [[front - 0.05, 0.08], [FRONT + 1.2, 0.14], [FRONT + 0.25, 0.14]]) {
      box([0.14, 0.2, along], wood, x, RIDGE + 0.04 - drop - (run / 2) * Math.tan(slope), side * (run / 2)).rotation.x = side * slope;
    }
    for (let d = 0.2; d < run; d += 0.34) {
      if (random() < 0.18) continue;
      box([0.3, 0.09, 0.3], tile, front - 0.04, RIDGE + 0.19 - d * Math.tan(slope), side * d).rotation.x = side * slope;
    }
  }

  // chairs and a little table up on the veranda, a stool and a clay pot below
  const floor = PORCH_ABOVE;
  const chair = (at: number, turn: number) => {
    const seat = builder.group([FRONT + 1.05, floor, z + at], turn, group);
    for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) builder.box([0.05, 0.42, 0.05], wood, [dx, 0.21, dz], seat);
    builder.box([0.46, 0.05, 0.46], wood, [0, 0.44, 0], seat);
    for (const dx of [-0.18, 0, 0.18]) builder.box([0.05, 0.5, 0.04], wood, [dx, 0.7, -0.21], seat);
    builder.box([0.46, 0.09, 0.05], wood, [0, 0.96, -0.21], seat);
  };
  chair(3.2, -0.5);
  builder.mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14), wood, [FRONT + 1.2, floor + 0.6, z + 2.3], group);
  box([0.07, 0.6, 0.07], wood, FRONT + 1.2, floor + 0.3, 2.3);
  builder.mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12), wood, [FRONT + 0.6, 0.52, z + 1.9], group);
  box([0.08, 0.48, 0.08], wood, FRONT + 0.6, 0.28, 1.9);
  builder.mesh(new THREE.LatheGeometry([[0.1, 0], [0.2, 0.14], [0.22, 0.3], [0.1, 0.46], [0.13, 0.54]].map(([r, y]) => new THREE.Vector2(r, y)), 14), clay, [FRONT + 0.5, 0.09, z + 1.05], group);
  // lanterns on the wall
  for (const [y, at] of [[TALL + 1.75, 0.9], [2.1, 4]]) {
    box([0.14, 0.2, 0.14], lampGlass, FRONT + 0.22, y, at);
    box([0.2, 0.05, 0.2], wood, FRONT + 0.22, y + 0.13, at);
  }

  // the lamp by the door
  box([0.14, 0.22, 0.14], lampGlass, FRONT + 0.22, 2.1, -1.3);

  // tall pines round about, as on the cover
  const bark = createBark();
  const trunks: [number, number][] = [];
  const tall: TallPine[] = [];
  for (let tries = 0; tries < 200 && trunks.length < 26; tries++) {
    const [x, at] = [BACK - 9 + random() * 24, (random() < 0.5 ? -1 : 1) * (6.8 + random() * 10)];
    if (x > BACK - 3 && x < FRONT + 3 && Math.abs(at) < HALF + 3) continue;
    // none where the car comes in, nor between the house and the water
    if ((x > FRONT - 5 && at < 0) || (x > FRONT + 2 && Math.abs(at) < 17)) continue;
    if (trunks.some(([ox, oat]) => Math.hypot(ox - x, oat - at) < 2.6)) continue;
    trunks.push([x, at]);
    const height = 9 + random() * 5;
    const width = 0.14 + random() * 0.14;
    const lean = (random() - 0.5) * 0.09;
    tall.push({ x, at, height, width, lean });
  }

  // outside: a footing of brick, split firewood stacked by the wall, a stump and its axe
  for (const side of [-1, 1]) box([deep, 0.45, 0.12], bricks, middle, 0.22, side * (HALF + 0.14));
  const cut = createMaterial({ color: 0x8a6a48, roughness: 1 });
  const look = createLogLook(random);
  const pile = new Woodpile(random, group, look, FRONT - 1.2, z + HALF + 1.25, lift);
  solid([0.8, 0.9, 1.8], [FRONT - 1.2, 0.45, z + HALF + 1.25]);
  builder.mesh(barked(new THREE.CylinderGeometry(0.3, 0.38, 0.55, 12), 0.34, 0.55), bark, [FRONT + 4.2, 0.27, z + 10], group);
  builder.mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 12), cut, [FRONT + 4.2, 0.56, z + 10], group);
  box([0.05, 0.7, 0.06], wood, FRONT + 4.2, 0.86, 10.15).rotation.x = 0.5;
  box([0.05, 0.14, 0.3], builder.steel, FRONT + 4.2, 0.62, 9.96).rotation.x = 0.5;
  solid([0.7, 0.9, 0.7], [FRONT + 4.2, 0.45, z + 10]);
  box([0.55, 0.07, 1.6], wood, FRONT + 0.55, 0.5, -3.2);
  box([0.07, 0.5, 1.6], wood, FRONT + 0.22, 0.85, -3.2);
  for (const at of [-3.9, -2.5]) box([0.5, 0.45, 0.08], wood, FRONT + 0.55, 0.27, at);
  solid([0.55, 0.9, 1.6], [FRONT + 0.55, 0.45, z - 3.2]);

  // inside: a brick fireplace, beams under the floor above and boards along the walls
  for (const side of [-0.95, 0.95]) box([0.55, 1.25, 0.4], bricks, BACK + 0.37, 0.62, side);
  box([0.72, 0.16, 2.5], wood, BACK + 0.44, 1.33, 0);
  box([0.4, TALL - 1.4, 1.7], bricks, BACK + 0.3, 1.4 + (TALL - 1.4) / 2, 0);
  box([0.9, 0.08, 2.5], bricks, BACK + 0.6, 0.08, 0);
  box([0.05, 1.2, 1.5], soot, BACK + 0.16, 0.6, 0);
  solid([0.8, 1.4, 2.4], [BACK + 0.4, 0.7, z]);
  const hearth = new Hearth(builder, group, pile, look, BACK + 0.45, z, lift);
  for (let x = BACK + 0.9; x < FRONT - 0.3; x += 1.5) {
    const isOverStair = x > FRONT - HEAD && x < FRONT - FOOT;
    box([0.2, 0.22, HALF * 2 - (isOverStair ? STAIR : 0)], wood, x, TALL - 0.11, isOverStair ? STAIR / 2 : 0);
  }
  for (const at of [-HALF + 0.17, HALF - 0.17]) {
    box([deep - 0.3, 0.16, 0.07], wood, middle, 0.14, at);
    // none in the way of the stair
    for (const x of at < 0 ? [BACK + 0.2, FRONT - 0.2] : [BACK + 0.2, middle, FRONT - 0.2]) box([0.16, TALL, 0.1], wood, x, TALL / 2, at);
  }

  // the stair, its handrail and the rail round the well upstairs
  const run = HEAD - FOOT;
  const steps = 12;
  const rim = -HALF + STAIR;
  for (let i = 0; i < steps; i++) {
    const [x, y] = [FRONT - FOOT - ((i + 0.5) * run) / steps, ((i + 1) * UPSTAIRS) / steps];
    box([run / steps + 0.04, 0.07, STAIR - 0.15], boards, x, y - 0.035, -HALF + STAIR / 2);
    if (i % 2 === 0) box([0.05, 0.95, 0.05], wood, x, y + 0.46, rim);
  }
  for (const y of [0, 0.95]) box([Math.hypot(run, UPSTAIRS), 0.1, 0.09], wood, FRONT - (FOOT + HEAD) / 2, UPSTAIRS / 2 + y + 0.05, rim).rotation.z = -Math.atan(UPSTAIRS / run);
  box([run, 0.09, 0.09], wood, FRONT - (FOOT + HEAD) / 2, UPSTAIRS + 1, rim);
  box([0.09, 0.09, STAIR], wood, FRONT - FOOT, UPSTAIRS + 1, -HALF + STAIR / 2);
  for (let x = FRONT - HEAD + 0.1; x < FRONT - FOOT; x += 0.4) box([0.05, 1, 0.05], wood, x, UPSTAIRS + 0.5, rim);
  for (let at = -HALF + 0.3; at <= rim; at += 0.3) box([0.05, 1, 0.05], wood, FRONT - FOOT, UPSTAIRS + 0.5, at);
  // what keeps her out from under the stair, and from falling down its well
  solid([run, UPSTAIRS + 1, 0.08], [FRONT - (FOOT + HEAD) / 2, (UPSTAIRS + 1) / 2, z + rim + 0.02]);
  // her shoulder is wider than what stops her: kept off the wall, all the way up
  solid([deep, TALL + 2.4, 0.08], [middle, (TALL + 2.4) / 2, z - HALF + 0.165]);
  solid([0.1, 2.2, STAIR], [FRONT - HEAD - 0.02, 1.1, z - HALF + STAIR / 2]);
  solid([0.08, 1, STAIR], [FRONT - FOOT + 0.04, UPSTAIRS + 0.55, z - HALF + STAIR / 2]);
  // the walls of the bedroom; on the low side of the roof she stops before her head meets it
  block3([0.3, 2.4, HALF * 2], BACK, 0);
  for (const side of [-1, 1]) block3([0.3, 2.4, beside], FRONT, side * (HALF - beside / 2));
  // over the door, up into the gable, and the roof itself: the view must not get out there either
  const overDoor = RIDGE - UPSTAIRS - BALCONY_DOOR.height;
  solid([0.3, overDoor, BALCONY_DOOR.half * 2], [FRONT, RIDGE - overDoor / 2, z], true);
  // from the top of those walls on: overlapping them, it would be a ceiling inside the wall
  const above = TALL + 2.4;
  for (const x of [FRONT, BACK]) for (const side of [-1, 1]) solid([0.3, RIDGE - above, HALF - BALCONY_DOOR.half], [x, (RIDGE + above) / 2, z + side * (HALF + BALCONY_DOOR.half) / 2], true);
  for (const side of [-1, 1]) {
    const lid = solid([deep, 0.2, HALF / Math.cos(slope) + 0.3], [middle, RIDGE + 0.05 - (HALF / 2) * Math.tan(slope), z + side * (HALF / 2)], true);
    lid.setRotation({ x: Math.sin((side * slope) / 2), y: 0, z: 0, w: Math.cos((side * slope) / 2) });
  }
  block3([deep, 2.4, 0.25], middle, -HALF);
  block3([deep, 2.4, 0.25], middle, HALF - 0.4);
  // boards under the roof, ties across it, the flue and the two windows from inside
  for (const side of [-1, 1]) {
    box([deep - 0.25, 0.05, HALF / Math.cos(slope)], boards, middle, RIDGE - 0.05 - (HALF / 2) * Math.tan(slope), side * (HALF / 2)).rotation.x = side * slope;
  }
  for (const x of [BACK + 1.2, middle, FRONT - 1.2]) box([0.18, 0.2, 5.4], wood, x, 6.9, 0);
  box([0.35, 3.4, 1.2], bricks, BACK + 0.25, UPSTAIRS + 1.7, 0);
  solid([0.45, 2, 1.2], [BACK + 0.3, UPSTAIRS + 1, z]);
  for (const at of [-2.7, WINDOW]) pane(darkGlass, FRONT - 0.13, TALL + 1.45, at, -Math.PI / 2);
  // the boards indoors and those of the porch, as far as the walk to the lake, lie a little over the ground
  addFloor((x, atZ) => {
    if (Math.abs(atZ - z) > HALF + 0.15 || x < BACK || x > FRONT + Math.max(deck, 2.75)) return null;
    return lift + (x > FRONT ? 0.09 : 0.06);
  });
  addFloor((x, atZ) => {
    const at = atZ - z;
    if (x > FRONT && x < FRONT + deck && Math.abs(at) < HALF + 0.15) return lift + PORCH_ABOVE;
    if (x < BACK || x > FRONT || Math.abs(at) > HALF) return null;
    const isWell = at < rim && x > FRONT - HEAD && x < FRONT - FOOT;
    if (!isWell) return x > FRONT - FOOT && at < rim ? null : lift + UPSTAIRS;
    return lift + THREE.MathUtils.clamp((FRONT - FOOT + 0.3 - x) / (run + 0.25), 0, 1) * UPSTAIRS;
  });

  // claw marks by the door
  const claws = paint(64, 128, (draw) => {
    draw.strokeStyle = 'rgba(16, 7, 3, 0.9)';
    for (let i = 0; i < 4; i++) {
      draw.lineWidth = 2.5;
      draw.beginPath();
      draw.moveTo(10 + i * 13, 8 + random() * 10);
      draw.quadraticCurveTo(22 + i * 13, 60, 14 + i * 13 + random() * 8, 112 + random() * 12);
      draw.stroke();
    }
  });
  const scratched = new THREE.MeshStandardMaterial({ map: claws, transparent: true, roughness: 1 });
  builder.mesh(new THREE.PlaneGeometry(0.34, 0.8), scratched, [FRONT + 0.135, 1.45, z + DOOR + 0.3], group).rotation.y = Math.PI / 2;

  // the door, on its hinge
  const hinge = builder.group([FRONT, 0, z - DOOR], 0, group);
  hinge.userData.isDynamic = true;
  const planks = paint(256, 512, (draw) => {
    for (let x = 0; x < 256; x += 43) {
      const tone = 26 + random() * 18;
      draw.fillStyle = `rgb(${tone + 14}, ${tone}, ${tone - 10})`;
      draw.fillRect(x, 0, 43, 512);
      draw.fillStyle = '#070403';
      draw.fillRect(x, 0, 3, 512);
      for (let i = 0; i < 60; i++) draw.fillRect(x + random() * 43, random() * 512, 1, 8 + random() * 50);
    }
    // two cross pieces, nailed
    for (const y of [80, 400]) {
      draw.fillStyle = '#1c110a';
      draw.fillRect(0, y, 256, 34);
      draw.fillStyle = '#56504a';
      for (let x = 20; x < 256; x += 43) draw.fillRect(x, y + 13, 7, 7);
    }
  });
  box([0.1, DOORWAY - 0.03, DOOR * 2 - 0.04], new THREE.MeshStandardMaterial({ map: planks, roughness: 0.9 }), 0, DOORWAY / 2, -z + DOOR, hinge);
  builder.mesh(new THREE.PlaneGeometry(0.34, 0.8), scratched, [0.058, 1.2, DOOR - 0.1], hinge).rotation.y = Math.PI / 2;
  for (const x of [-0.09, 0.09]) builder.mesh(new THREE.SphereGeometry(0.045, 10, 8), builder.brass, [x, 1.05, DOOR * 2 - 0.2], hinge);
  const door = new CabinDoor(hinge, { x: FRONT, z, floor: lift, half: DOOR, height: DOORWAY, swung: -1.75, clear: [-1.1, 0.72], play: playCarDoor }, lift, solid);
  const balcony = buildBalcony(builder, group, { front: FRONT, deck, half: HALF, z, floor: UPSTAIRS, boards: PORCH_ABOVE, lift, wood, glass: darkGlass, box, solid });

  const omens = buildOmens(builder, group, FRONT, z, TALL);

  // the numbers drawn here before keep every tree and bush after them where it was
  for (let r = 14; r < 124; r += 9 + random() * 8) for (let i = 0; i <= 7; i++) random();
  // cobwebs in the corners of the porch and of the room
  const cobweb = (x: number, y: number, at: number, size: number, turn: number, isRight: boolean, kind: 0 | 1 = 0) => {
    const sheet = builder.mesh(createCobweb(size, isRight, kind), cobwebLook(), [x, y - size / 2, z + at], group);
    sheet.rotation.y = turn;
    sheet.castShadow = false;
  };
  [-HALF, -1.7, 1.7].forEach((at, i) => cobweb(FRONT + 2.32, TALL, at + 0.53, 0.9, Math.PI / 2, true, i === 1 ? 1 : 0));
  cobweb(BACK + 0.2, TALL - 0.1, -HALF + 0.65, 0.95, Math.PI / 2, true);
  cobweb(BACK + 0.2, TALL - 0.1, HALF - 0.65, 0.95, Math.PI / 2, false);

  mergeStatic(group);
  // all the roof covers, the chimney and both verandas with it
  const roofed = new THREE.Box2(new THREE.Vector2(BACK - 0.9, -HALF - 1.5), new THREE.Vector2(FRONT + 2.4, HALF + 1.5));
  for (const { x, at, width } of plantTallPines(parent, tall, z, lift, roofed)) solid([width * 2, 2, width * 2], [x, 1, z + at]);
  // bushes half dead at both ends of the porch, and grass gone wild
  group.add(createBushes(random, [
    [FRONT + 1.4, 0.7, z - 5.9, 1.3],
    [FRONT + 1.4, 0.8, z + 6, 1.4],
    [FRONT - 2, 0.6, z - 6.4, 1.2], [FRONT - 3, 0.6, z + 6.6, 1.2],
  ], 0.7));
  // ivy climbing the corners and the chimney
  const ivy: [number, number, number, number][] = [];
  for (let i = 0; i < 26; i++) ivy.push([FRONT + 0.16, 0.2 + random() ** 1.5 * 4.6, z + (i % 2 ? 1 : -1) * (HALF - random() * 0.5), 0.16 + random() * 0.2]);
  for (let i = 0; i < 16; i++) ivy.push([BACK - 0.85 + random() * 0.3, 1 + random() * 9, z - 1 + random() * 0.3, 0.2 + random() * 0.25]);
  group.add(createBushes(random, ivy, 0.65));
  const tufts: [number, number, number, number][] = [];
  for (let i = 0; i < 1500; i++) {
    const [x, at] = [FRONT + 2.5 + random() * 16, (random() - 0.5) * 32];
    // none through the boards of the deck
    if (x > FRONT + 2.8 && Math.abs(at) < 1.7) continue;
    // thinner and lower where feet and wheels have passed
    const isWorn = Math.abs(at) < 1.8;
    if (isWorn && random() < 0.8) continue;
    tufts.push([x, 0, z + at, (isWorn ? 0.1 : 0.18) + random() ** 2 * (isWorn ? 0.12 : 0.45)]);
  }
  // and up through the boards of the porch
  for (let i = 0; i < 90; i++) tufts.push([FRONT + 2.35 + random() * 0.25, 0, z + (random() - 0.5) * 9.4, 0.15 + random() * 0.25]);
  // low grass all over the yard, by numbers of its own
  const chance = createRandom(211);
  const lawn: typeof tufts = [];
  for (let i = 0; i < 12500; i++) {
    const [x, at] = [FRONT - 4.5 + chance() * 23.5, (chance() - 0.5) * 34];
    if (x < FRONT + 2.6 && Math.abs(at) < HALF + 0.3) continue;
    if (x > FRONT + 2.4 && Math.abs(at) < 1.8) continue;
    // none in the water
    if (isWater(x, at + CABIN_AT)) continue;
    lawn.push([x, -0.01, z + at, 0.09 + chance() * 0.07]);
  }
  group.add(createLawn(chance, lawn));
  group.add(createWeeds(random, tufts));
  group.position.y = lift;
  const { indoors, gramophone } = furnish(builder, group, { front: FRONT, back: BACK, half: HALF, z, lift, solid });
  growWoods(parent, FRONT, z, random, (x, at) => isTaken(x, at + CABIN_AT));

  // the only way to see in or out: every window is black
  const doorways = [
    { leaf: door, at: corners([FRONT - 0.2, FRONT + 0.2], [lift, lift + DOORWAY], [z - DOOR, z + DOOR]) },
    { leaf: balcony, at: corners([FRONT - 0.2, FRONT + 0.2], [lift + UPSTAIRS, lift + UPSTAIRS + BALCONY_DOOR.height], [z - BALCONY_DOOR.half, z + BALCONY_DOOR.half]) },
  ];

  let time = 0;
  let isInside = false;
  let hasArrived = false;
  let hasEntered = false;
  /** In her dream: how far the door has opened by itself, from 0 to 1; null when awake. */
  let dream: number | null = null;
  let isUp = false;

  const isIndoors = ({ x, z: at }: THREE.Vector3) => x < FRONT && x > BACK && Math.abs(at - z) < HALF;
  luggage.isHome = isIndoors;

  return {
    group,
    /** Which side of its walls shows from where the camera is. Call before drawing. */
    look(camera: THREE.PerspectiveCamera) {
      if (dream !== null) return { isInsideSeen: (indoors.visible = hearth.isVisible = false), isOutsideSeen: true };
      const isThrough = doorways.some(({ leaf, at }) => leaf.swing > 0.02 && isOnScreen(at, camera));
      const isCameraIn = isIndoors(camera.position);
      const isInsideSeen = isInside || isCameraIn || isThrough;
      indoors.visible = hearth.isVisible = isInsideSeen;
      return { isInsideSeen, isOutsideSeen: !isInside || !isCameraIn || isThrough };
    },
    /** Once all of it has arrived. */
    settle: () => keepOutOfMirrors(indoors),
    interactables: [door, balcony, luggage, ...luggage.cases, pile, hearth, gramophone, gramophone.others] as Interactable[],
    /** How far she is with the fire. */
    get firewood() {
      return { ...hearth.state, hasEntered };
    },
    /** Where the threshold is. */
    doorstep: new THREE.Vector3(FRONT, lift, z),
    set dream(door: number | null) {
      dream = door;
    },
    /** True where a thing on the floor would stop the door or the way through it, or lie in the fire. */
    isInTheWay(spot: THREE.Vector3) {
      const { x, y, z: at } = spot;
      return door.isBlockedBy(spot) || balcony.isBlockedBy(spot) || (y < lift + 0.8 && Math.hypot(x - BACK - 0.45, at - z) < 0.8);
    },
    /** True from the end of the road on. */
    isAt: (viewer: THREE.Vector3) => viewer.x < ROAD_END + 20,
    get isInside() {
      return isInside;
    },
    /** True while the gramophone plays. */
    get isMusicOn() {
      return gramophone.isPlaying;
    },
    update(dt: number, viewer: THREE.Vector3) {
      time += dt;
      const isThere = viewer.x < ROAD_END + 20;
      if (isThere && !hasArrived && dream === null) {
        hasArrived = true;
        saveCheckpoint('cabin');
        say('roadEnds');
      }
      isInside = isIndoors(viewer);
      hasEntered ||= isInside && dream === null;
      isUp = viewer.y > lift + 2;
      omens.update(dt);
      door.update(dt, viewer, dream);
      balcony.update(dt, viewer);
      // what gets out of the house: less by the door upstairs
      const swing = Math.max(door.swing, balcony.swing * 0.6);
      // loudest by the hearth, muffled upstairs, and only a little of it out of an open door
      const near = THREE.MathUtils.clamp(1.15 - Math.hypot(viewer.x - BACK, viewer.z - z) / 9, 0.25, 1);
      hearth.isInReach = gramophone.isInReach = isInside && !isUp;
      hearth.update(dt, isInside ? near * (isUp ? 0.45 : 1) : isThere ? swing * Math.max(0, 0.3 - Math.hypot(viewer.x - FRONT, viewer.z - z) / 30) : 0);
      if (isThere) {
        // it fills the house; outside it comes thinly through the boards, and better by the open door
        const { position } = gramophone;
        const far = Math.hypot(viewer.x - position.x, viewer.z - position.z);
        const loud = isInside ? THREE.MathUtils.clamp(1.1 - far / 14, 0.4, 1) * (isUp ? 0.6 : 1) : Math.max(0, 1 - far / 32) * (0.22 + swing * 0.28);
        gramophone.update(dt, loud, isInside ? (isUp ? 0.25 : 1) : swing * 0.4, sideOf(position));
      }
      amber.emissiveIntensity = hearth.heat * (0.4 + Math.sin(time * 11) * 0.05 + Math.sin(time * 27) * 0.03);
    },
  };
}
