import * as THREE from 'three';
import { say, whenQuiet } from '../../../audio/voice';
import { playCarDoor } from '../../../audio/street-sounds';
import { hold } from '../../../core/hold';
import type { Interactable } from '../../../core/interaction';
import { clearSave, saveCheckpoint } from '../../../core/save';
import { fade, showEnding } from '../../../ui/hud';
import type { Builder, Vec3 } from '../../shared/builder';
import { createMaterial } from '../../shared/materials';
import { mergeStatic } from '../../shared/merge-static';
import { HILL } from '../../shared/ground';
import { paint } from '../outside/paint';
import { createBark, createBushes, createSand } from './track';

/** Where the road ends in a crossroads, along x. */
export const ROAD_END = -1180;
/** Up the hill: where the dirt road stops and the walls of the cabin, along x, and how far south they are. */
export const CABIN_AT = 40;
/** The middle of the car goes no further than this: it stops just short of the veranda. */
export const PARKING = -1258;
const FRONT = -1264;
const BACK = -1271;
const HALF = 3.5;
const TALL = 2.8;
const DOOR = 0.65;
/** Where the roof starts and where it peaks. */
const EAVES = 4.05;
const RIDGE = 7.85;
/** What is kept clear of trees: the trail and the clearing about the cabin, as x and at. */
export const inClearing = (x: number, at: number) =>
  (x > -1282 && x < -1250 && Math.abs(at - CABIN_AT) < 13) || (x >= -1250 && x < -1240 && Math.abs(at - CABIN_AT) < 7);

/**
 * The end of the road: a trail walked by the light of her phone, a cabin with one lamp still
 * lit, and what waits inside. The same ending as in game-veylmoor.
 */
export function buildCabin(builder: Builder, parent: THREE.Object3D, forestZ: number, hasKey: () => boolean) {
  const { random } = builder;
  // everything is built as on flat ground and lifted to the top of the hill
  const z = forestZ + CABIN_AT;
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

  const logs = new THREE.MeshStandardMaterial({
    roughness: 0.95,
    map: paint(256, 256, (draw) => {
      for (let y = 0; y < 256; y += 32) {
        const tone = 46 + random() * 26;
        draw.fillStyle = `rgb(${tone + 52}, ${tone + 14}, ${tone - 22})`;
        draw.fillRect(0, y, 256, 32);
        draw.fillStyle = '#0e0906';
        draw.fillRect(0, y, 256, 4);
        for (let i = 0; i < 40; i++) draw.fillRect(random() * 256, y + random() * 30, 4 + random() * 22, 1);
      }
    }),
  });
  // the gable is taller than one picture of the boards
  logs.map!.wrapS = logs.map!.wrapT = THREE.RepeatWrapping;
  const wood = createMaterial({ color: 0x5a3519, roughness: 0.85 });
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
  shingles.wrapS = shingles.wrapT = THREE.RepeatWrapping;
  shingles.repeat.set(4, 4);
  const roof = new THREE.MeshStandardMaterial({ map: shingles, roughness: 0.9 });
  const tile = createMaterial({ color: 0x8b857a, roughness: 1 });
  const clay = createMaterial({ color: 0x9a5530, roughness: 0.8 });
  const stone = createMaterial({ color: 0x4a4743, roughness: 1 });
  const soot = createMaterial({ color: 0x050403, roughness: 1 });
  const rug = createMaterial({ color: 0x4d1512, roughness: 1 });
  const paper = createMaterial({ color: 0xbfb49a, roughness: 0.9 });
  const lampGlass = createMaterial({ color: 0x201a10, emissive: 0xffc070, emissiveIntensity: 2 });

  const box = (size: Vec3, material: THREE.Material, x: number, y: number, at: number, host: THREE.Object3D = group) => {
    const mesh = builder.box(size, material, [x, y, z + at], host);
    mesh.castShadow = false;
    return mesh;
  };
  const block = (size: Vec3, x: number, at: number) => solid(size, [x, size[1] / 2, z + at], true);
  const middle = (FRONT + BACK) / 2;
  const deep = FRONT - BACK;

  // room to leave the car before the house, and the woods closing in round the clearing
  const yard = new THREE.PlaneGeometry(14, 11).rotateX(-Math.PI / 2).translate(FRONT + 8.5, 0.012, z);
  const spot = yard.attributes.position;
  for (let i = 0; i < spot.count; i++) yard.attributes.uv.setXY(i, spot.getX(i) * 0.25, -spot.getZ(i) * 0.25);
  builder.mesh(yard, createSand(random), [0, 0, 0], group).castShadow = false;
  for (const side of [-1, 1]) {
    solid([0.4, 1.4, 6], [-1252, 0.7, z + side * 8.5]);
    solid([28, 1.4, 0.4], [-1266, 0.7, z + side * 11.5]);
  }
  solid([0.4, 1.4, 24], [-1279.5, 0.7, z]);

  // the house on the cover of the game: two floors of dark boards under a steep gable, amber
  // behind drawn curtains, and a wooden veranda on each floor
  box([deep, 0.06, HALF * 2], wood, middle, 0.03, 0);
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
  box([0.25, TALL - 2.15, DOOR * 2], logs, FRONT, (TALL + 2.15) / 2, 0);
  box([deep, 0.08, HALF * 2], wood, middle, TALL + 0.04, 0);

  // upstairs
  const upper = EAVES - TALL;
  for (const x of [FRONT, BACK]) box([0.25, upper, HALF * 2], logs, x, TALL + upper / 2, 0);
  for (const side of [-HALF, HALF]) box([deep, upper, 0.25], logs, middle, TALL + upper / 2, side);
  const gable = new THREE.Shape();
  gable.moveTo(-HALF, 0);
  gable.lineTo(HALF, 0);
  gable.lineTo(0, RIDGE - EAVES);
  const triangle = new THREE.ExtrudeGeometry(gable, { depth: 0.24, bevelEnabled: false });
  // the boards of the gable at the same scale as those below
  const uv = triangle.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (HALF * 2), uv.getY(i) / upper);
  for (const x of [FRONT, BACK]) builder.mesh(triangle, logs, [x - 0.12, EAVES, z], group).rotation.y = Math.PI / 2;
  // the roof reaches forward over the upper veranda
  const slope = Math.atan((RIDGE - EAVES) / HALF);
  const [rear, front] = [BACK - 0.6, FRONT + 2.4];
  for (const side of [-1, 1]) {
    const run = HALF + 1.5;
    const slab = box([front - rear, 0.14, run / Math.cos(slope)], roof, (front + rear) / 2, RIDGE + 0.08 - (run / 2) * Math.tan(slope), side * (run / 2));
    slab.rotation.x = side * slope;
  }
  box([front - rear + 0.1, 0.16, 0.22], roof, (front + rear) / 2, RIDGE + 0.14, 0);
  box([0.8, RIDGE + 1.1, 1.2], stone, BACK - 0.4, (RIDGE + 1.1) / 2, -1.6);

  // the verandas: a deck below, another above it, posts from the ground to the roof, railings
  const deck = 2.1;
  box([deck, 0.14, HALF * 2 + 0.3], wood, FRONT + deck / 2, 0.02, 0);
  box([deck + 0.1, 0.14, HALF * 2 + 0.3], wood, FRONT + deck / 2, TALL + 0.06, 0);
  for (const at of [-HALF, -1.5, 1.5, HALF]) {
    box([0.16, TALL, 0.16], wood, FRONT + deck - 0.08, TALL / 2, at);
    solid([0.16, 1.4, 0.16], [FRONT + deck - 0.08, 0.7, z + at]);
    // a brace in each corner under the upper deck
    for (const side of [-1, 1]) if (Math.abs(at + side * 0.3) <= HALF) box([0.08, 0.08, 0.6], wood, FRONT + deck - 0.08, TALL - 0.28, at + side * 0.24).rotation.x = -side * 0.75;
  }
  const rail = (floor: number, from: number, to: number, x: number) => {
    box([0.09, 0.08, to - from], wood, x, floor + 0.98, (from + to) / 2);
    box([0.06, 0.05, to - from], wood, x, floor + 0.2, (from + to) / 2);
    for (let at = from + 0.12; at < to; at += 0.19) box([0.045, 0.8, 0.045], wood, x, floor + 0.57, at);
  };
  rail(TALL + 0.1, -HALF, HALF, FRONT + deck - 0.08);
  // below, the way to the door is left open
  for (const side of [-1, 1]) rail(0.08, side < 0 ? -HALF : 1.5, side < 0 ? -1.5 : HALF, FRONT + deck - 0.08);
  for (const at of [-HALF, HALF]) {
    for (const floor of [0.08, TALL + 0.1]) {
      box([deck - 0.1, 0.08, 0.09], wood, FRONT + deck / 2, floor + 0.98, at);
      for (let x = 0.25; x < deck - 0.1; x += 0.19) box([0.045, 0.9, 0.045], wood, FRONT + x, floor + 0.52, at);
    }
  }

  // windows: amber through curtains not quite drawn, as on the cover; one of them dark
  const curtains = paint(128, 96, (draw) => {
    const glow = draw.createRadialGradient(64, 56, 6, 64, 56, 84);
    glow.addColorStop(0, '#ffd27a');
    glow.addColorStop(1, '#a8520f');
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
  const amber = new THREE.MeshStandardMaterial({ map: curtains, emissive: 0xffffff, emissiveMap: curtains, emissiveIntensity: 1.25, color: 0x222222 });
  const darkGlass = createMaterial({ color: 0x07090c, roughness: 0.1, metalness: 0.6 });
  const pane = (material: THREE.Material, x: number, y: number, at: number, turn: number, w = 1.15, h = 0.95) => {
    const frame = builder.group([x, y, z + at], turn, group);
    const glass = builder.mesh(new THREE.PlaneGeometry(w, h), material, [0, 0, 0.01], frame);
    glass.castShadow = false;
    for (const [bw, bh, bx, by] of [[w + 0.16, 0.09, 0, h / 2], [w + 0.24, 0.1, 0, -h / 2], [0.09, h, -w / 2, 0], [0.09, h, w / 2, 0], [0.05, h, 0, 0], [w, 0.05, 0, 0.08]]) {
      builder.box([bw, bh, 0.06], wood, [bx, by, 0.04], frame).castShadow = false;
    }
  };
  for (const at of [-2.2, 2.2]) pane(amber, FRONT + 0.13, 1.55, at, Math.PI / 2);
  pane(amber, FRONT + 0.13, TALL + 1.45, -2.1, Math.PI / 2);
  pane(darkGlass, FRONT + 0.13, TALL + 1.45, 2.1, Math.PI / 2);
  pane(darkGlass, FRONT + 0.13, TALL + 1.15, 0, Math.PI / 2, 0.95, 1.95);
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
      box([0.3, 0.09, 0.3], tile, front - 0.04, RIDGE + 0.19 - d * Math.tan(slope), side * d).rotation.x = side * slope;
    }
  }

  // chairs and a little table up on the veranda, a stool and a clay pot below
  const floor = TALL + 0.13;
  const chair = (at: number, turn: number) => {
    const seat = builder.group([FRONT + 1.05, floor, z + at], turn, group);
    for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) builder.box([0.05, 0.42, 0.05], wood, [dx, 0.21, dz], seat);
    builder.box([0.46, 0.05, 0.46], wood, [0, 0.44, 0], seat);
    for (const dx of [-0.18, 0, 0.18]) builder.box([0.05, 0.5, 0.04], wood, [dx, 0.7, -0.21], seat);
    builder.box([0.46, 0.09, 0.05], wood, [0, 0.96, -0.21], seat);
  };
  chair(-2.5, 0.5);
  chair(2.5, -0.5);
  builder.mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14), wood, [FRONT + 1.2, floor + 0.6, z - 1.75], group);
  box([0.07, 0.6, 0.07], wood, FRONT + 1.2, floor + 0.3, -1.75);
  builder.mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12), wood, [FRONT + 0.6, 0.52, z + 1.9], group);
  box([0.08, 0.48, 0.08], wood, FRONT + 0.6, 0.28, 1.9);
  builder.mesh(new THREE.LatheGeometry([[0.1, 0], [0.2, 0.14], [0.22, 0.3], [0.1, 0.46], [0.13, 0.54]].map(([r, y]) => new THREE.Vector2(r, y)), 14), clay, [FRONT + 0.5, 0.09, z + 1.05], group);
  // lanterns on the wall
  for (const [y, at] of [[TALL + 1.75, 0.8], [1.9, 2.9]]) {
    box([0.14, 0.2, 0.14], lampGlass, FRONT + 0.22, y, at);
    box([0.2, 0.05, 0.2], wood, FRONT + 0.22, y + 0.13, at);
  }

  // the lamp somebody still leaves on
  box([0.14, 0.22, 0.14], lampGlass, FRONT + 0.22, 1.9, -1.15);

  // tall bare trunks round about, as on the cover
  const bark = createBark(random);
  const trunks: [number, number][] = [];
  for (let tries = 0; tries < 200 && trunks.length < 26; tries++) {
    const [x, at] = [BACK - 9 + random() * 24, (random() < 0.5 ? -1 : 1) * (6.8 + random() * 10)];
    if (x > BACK - 3 && x < FRONT + 3 && Math.abs(at) < HALF + 3) continue;
    if (trunks.some(([ox, oat]) => Math.hypot(ox - x, oat - at) < 2.6)) continue;
    trunks.push([x, at]);
    const height = 9 + random() * 5;
    const width = 0.14 + random() * 0.14;
    const trunk = builder.mesh(new THREE.CylinderGeometry(width * 0.45, width, height, 7), bark, [x, height / 2, z + at], group);
    trunk.rotation.z = (random() - 0.5) * 0.09;
    trunk.castShadow = false;
    solid([width * 2, 2, width * 2], [x, 1, z + at]);
    for (let i = 0; i < 6; i++) {
      const length = 0.7 + random() * 1.6;
      const [turn, tilt, y] = [random() * Math.PI * 2, 0.8 + random() * 0.6, height * (0.35 + random() * 0.55)];
      const reach = (Math.sin(tilt) * length) / 2;
      const branch = builder.mesh(new THREE.CylinderGeometry(0.008, 0.04, length, 5), bark, [x + Math.cos(turn) * reach, y + (Math.cos(tilt) * length) / 2, z + at - Math.sin(turn) * reach], group);
      branch.rotation.set(0, turn, -tilt, 'YZX');
      branch.castShadow = false;
    }
  }

  // inside: the fireplace, a table with a photograph, a chair and a rug
  for (const side of [-0.85, 0.85]) box([0.5, 1.2, 0.3], stone, BACK + 0.35, 0.6, side);
  box([0.65, 0.22, 2.1], stone, BACK + 0.4, 1.3, 0);
  box([0.05, 1.1, 1.4], soot, BACK + 0.16, 0.55, 0);
  for (const [at, turn] of [[-0.18, 0.5], [0.2, -0.4]]) box([0.16, 0.16, 0.7], wood, BACK + 0.38, 0.14, at).rotation.y = turn;
  box([2.2, 0.02, 2.6], rug, middle - 0.4, 0.07, 0);
  box([0.9, 0.06, 0.9], wood, middle + 0.3, 0.74, -2.2);
  for (const [dx, dz] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) box([0.07, 0.72, 0.07], wood, middle + 0.3 + dx, 0.36, -2.2 + dz);
  block([0.9, 0.8, 0.9], middle + 0.3, -2.2);
  box([0.22, 0.01, 0.16], paper, middle + 0.25, 0.78, -2.15).rotation.y = 0.4;
  box([0.5, 0.06, 0.5], wood, middle - 0.9, 0.45, 2.1);
  box([0.06, 0.6, 0.5], wood, middle - 1.15, 0.75, 2.1);

  // stairs going up into the dark
  for (let i = 0; i < 11; i++) box([0.34, 0.07, 1], wood, FRONT - 1.1 - i * 0.34, 0.24 + i * 0.245, HALF - 0.65);
  box([3.9, 0.09, 0.08], wood, FRONT - 2.8, 2.25, HALF - 1.18).rotation.z = -0.62;
  block([3.8, 1.8, 1], FRONT - 2.8, HALF - 0.65);

  // the fire, unlit until it lights itself
  const flames = new THREE.Group();
  flames.userData.isDynamic = true;
  group.add(flames);
  const blaze = paint(64, 128, (draw) => {
    const hot = draw.createRadialGradient(32, 104, 2, 32, 80, 60);
    hot.addColorStop(0, '#fff3c0');
    hot.addColorStop(0.35, '#ff9a2a');
    hot.addColorStop(1, '#5a0c00');
    draw.fillStyle = hot;
    draw.beginPath();
    draw.moveTo(32, 2);
    draw.bezierCurveTo(48, 40, 62, 74, 56, 102);
    draw.bezierCurveTo(50, 128, 14, 128, 8, 102);
    draw.bezierCurveTo(2, 74, 20, 56, 32, 2);
    draw.fill();
  });
  const flame = new THREE.MeshBasicMaterial({ map: blaze, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const [w, h] = [0.16 + random() * 0.16, 0.28 + random() * 0.36];
    const tongue = builder.mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), flame, [BACK + 0.34 + random() * 0.1, 0.2, z + (i - 4) * 0.11], flames);
    tongue.rotation.y = Math.PI / 2 + (random() - 0.5) * 0.7;
    tongue.castShadow = false;
  }
  flames.visible = false;

  // the door, on its hinge
  const hinge = builder.group([FRONT, 0, z - DOOR], 0, group);
  hinge.userData.isDynamic = true;
  box([0.1, 2.12, DOOR * 2 - 0.04], wood, 0, 1.06, -z + DOOR, hinge);
  builder.mesh(new THREE.SphereGeometry(0.045, 10, 8), builder.brass, [0.09, 1.05, DOOR * 2 - 0.2], hinge);
  const shut = solid([0.2, 2.2, DOOR * 2], [FRONT, 1.1, z], true);

  mergeStatic(group);
  // bushes crowding both ends of the porch, and a bough hanging over the roof
  group.add(createBushes(random, [
    [FRONT + 2.4, 0.5, z - 3.4, 1.1], [FRONT + 2.9, 0.4, z - 4.7, 0.9], [FRONT + 1.2, 0.7, z - 4.8, 1.3],
    [FRONT + 2.4, 0.5, z + 3.4, 1.1], [FRONT + 2.9, 0.4, z + 4.7, 0.9], [FRONT + 1.2, 0.8, z + 4.9, 1.4],
    [FRONT - 2, 0.6, z - 5.4, 1.2], [FRONT - 3, 0.6, z + 5.6, 1.2], [FRONT + 5, 0.3, z - 6.2, 0.8], [FRONT + 5, 0.3, z + 6.4, 0.8],
    [FRONT + 2.8, 7.4, z + 2.6, 0.8], [FRONT + 2.9, 6.6, z + 1.7, 0.6], [FRONT + 2.6, 8.1, z + 3.6, 1],
  ]));
  group.position.y = lift;

  builder.lights.add(0xffc070, 8, 11, [FRONT + 0.6, 1.9 + lift, z - 1.15]).fade = 6;
  builder.lights.add(0x9fb8a0, 14, 18, [BACK - 4, 5 + lift, z + 4]).fade = 8;
  builder.lights.add(0xffa640, 6, 8, [FRONT + 1.4, TALL + 1.2 + lift, z - 2]).fade = 5;
  const fire = builder.lights.add(0xff7a1e, 14, 10, [BACK + 0.8, 0.9 + lift, z]);
  fire.isOn = false;
  // the light of her phone goes with her on foot
  const phone = builder.lights.add(0xdfe8ff, 7, 9, [ROAD_END, 1.4, z]);
  phone.isOn = false;

  let open = false;
  let swing = 0;
  /** Seconds since she stepped inside; negative while she has not. */
  let inside = -1;
  let step = 0;
  let time = 0;
  let hasSeenEnd = false;

  const door: Interactable = {
    position: new THREE.Vector3(FRONT + 0.45, lift + 1.1, z + 0.35),
    prompt: () => (open ? null : hasKey() ? 'Destrancar a porta' : 'Abrir a porta'),
    use: () => {
      if (!hasKey()) return say('doorLocked');
      open = true;
      say('keyFits');
      playCarDoor(true);
      shut.setEnabled(false);
    },
  };

  /** Each thing that happens once she is in, at so many seconds. */
  const script: [number, () => void][] = [
    [1.5, () => {
      open = false;
      shut.setEnabled(true);
      playCarDoor(false);
    }],
    [3.8, () => {
      fire.isOn = true;
      flames.visible = true;
    }],
    [6.5, () => say('whisper')],
    [9.5, () => say('someone')],
    [13, () => {
      hold.isTalking = true;
      fade(true);
      fire.isOn = false;
      flames.visible = false;
      say('whisper');
    }],
    [16, () =>
      whenQuiet(() => {
        clearSave();
        showEnding();
      })],
  ];

  return {
    door,
    /** True from the end of the road on. */
    isAt: (viewer: THREE.Vector3) => viewer.x < ROAD_END + 20,
    get isInside() {
      return inside >= 0;
    },
    update(dt: number, viewer: THREE.Vector3, isInCar: boolean) {
      time += dt;
      const isThere = viewer.x < ROAD_END + 20;
      if (isThere && !hasSeenEnd) {
        hasSeenEnd = true;
        saveCheckpoint('cabin');
        say('roadEnds');
      }
      phone.isOn = isThere && !isInCar && inside < 0;
      // held up and a little ahead of her
      if (phone.isOn) phone.position.set(viewer.x - 0.5, viewer.y + 0.55, viewer.z);
      swing = THREE.MathUtils.damp(swing, open ? 1 : 0, inside > 0 ? 14 : 3, dt);
      hinge.rotation.y = swing * 1.75;
      if (fire.isOn) {
        fire.intensity = 12 + Math.sin(time * 11) * 2.4 + Math.sin(time * 27) * 1.6;
        // each tongue leaps at its own pace
        flames.children.forEach((tongue, i) => tongue.scale.set(1 + Math.sin(time * 9 + i * 2.1) * 0.15, 1 + Math.sin(time * (11 + i) + i) * 0.28, 1));
      }
      if (inside < 0 && open && viewer.x < FRONT - 1.1 && Math.abs(viewer.z - z) < HALF) inside = 0;
      if (inside < 0) return;
      inside += dt;
      while (step < script.length && inside >= script[step][0]) script[step++][1]();
    },
  };
}
