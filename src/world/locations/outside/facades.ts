import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';
import { flat, inset, lengthOf, outward, pointAlong, type Line } from './outline';
import { board } from './paint';
import { createRoomGlass, EATERY, HOME, LOBBY, STORE } from './rooms';
import { weather } from './weathering';

/** A spot on a facade: where it is and which way it looks. */
interface Opening {
  position: Vec3;
  turn: number;
}

/** The names over the open shops, their colours, and what sort of room is behind the glass. */
const SHOPS: [string, string, string, number][] = [
  ['DINER', '#5a0f12', '#ffd9a0', EATERY],
  ['CAFE', '#2c1a0e', '#ffe6c0', EATERY],
  ['HOTEL MOOR', '#3a0d24', '#ff9ac4', LOBBY],
  ['WORKSHOP', '#10233f', '#ffffff', STORE],
  ['HARDWARE', '#3b2a10', '#ffe6b0', STORE],
  ['ANTIQUES', '#1f2a1c', '#e8dfb8', STORE],
  ['PAWN SHOP', '#2a2a2a', '#ffcc33', STORE],
  ['BOOKS', '#2b1a2e', '#f0dcff', STORE],
  ['LOUNGE', '#101010', '#ff6a5a', EATERY],
  ['GUEST HOUSE', '#0e3a2a', '#d8ffe8', LOBBY],
];

const SHOP_SPACING = 2.6;

/**
 * The shapes of window a house may have: the opening and how far apart. Their sashes and glazing bars are
 * drawn by the glass (see rooms.ts), which tells them apart by width.
 */
const STYLES = [
  // the old sash window
  { width: 1.1, height: 1.56, spacing: 2.6, lintel: 0.2 },
  // narrow and tall, close together
  { width: 0.72, height: 1.9, spacing: 1.8, lintel: 0.2 },
  // broad, for flats
  { width: 2.1, height: 1.35, spacing: 3.3, lintel: 0.2 },
  // small and square, far apart
  { width: 0.95, height: 1.0, spacing: 2.9, lintel: 0.1 },
];
export const STYLE_COUNT = STYLES.length;

/** One flat or solid piece of an opening, sized, placed and tilted against it. */
interface Part {
  isFlat: boolean;
  size: [number, number, number];
  at: [number, number, number];
  tiltX: number;
  tiltZ: number;
}

/** Buildings and everything on their walls; the repeated parts are drawn together at the end. */
export class Facades {
  private walls = [
    createPhotoMaterial('brick', 1, 1, 0xb89080),
    createPhotoMaterial('darkbrick', 1, 1, 0xc0b0a8),
    createPhotoMaterial('palebrick', 1, 1, 0x9c9088),
    createPhotoMaterial('stone', 1, 1, 0xa8a090),
    createPhotoMaterial('whitebrick', 1, 1, 0x8c8680),
    createPhotoMaterial('redbrick', 1, 1, 0xa89088),
  ].map((material) => weather(material));
  /** Every other house is rendered and painted, or of cast panels, so the street is not all brick. */
  private painted = this.paintedWalls();
  private balconies: Opening[] = [];
  readonly base = createPhotoMaterial('stone', 1, 1, 0x958d80);
  private windows: Opening[][] = STYLES.map(() => []);
  private shops: Opening[] = [];
  private escapes: Opening[] = [];
  private pipes: (Opening & { size: Vec3 })[] = [];
  private ledges: (Opening & { size: Vec3 })[] = [];
  private built = 0;
  private piers: (Opening & { size: Vec3 })[] = [];

  constructor(private builder: Builder, private z: number) {}

  /** One picture each of render and of concrete, shared by every colour of it. */
  private paintedWalls() {
    const render = createPhotoMaterial('plaster', 0.7, 0.7);
    const panels = createPhotoMaterial('panels', 0.6, 0.6);
    return ([[render, 0xb3a184], [panels, 0xa9aca6], [render, 0xa8705a], [render, 0x7f8a74], [panels, 0xc4b8a2], [render, 0x8d8f98]] as const).map(([wall, color]) => {
      const material = wall.clone();
      material.color.setHex(color);
      return weather(material);
    });
  }

  /** The next wall material, so that neighbours never match. */
  wall() {
    const at = this.built++;
    const from = at % 2 ? this.painted : this.walls;
    return from[(at >> 1) % from.length];
  }

  /** A wall standing on a line, straight or curved, its bricks the same size all along. */
  ribbon(line: Line, y0: number, y1: number, material: THREE.Material) {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const sides = line.slice(1).map((point, i) => outward(line[i], point));
    // smooth round a curve, sharp at a corner
    const normal = (side: number, other: number) =>
      sides[other] && sides[side].dot(sides[other]) > 0.9 ? sides[side].clone().add(sides[other]).normalize() : sides[side];
    let along = 0;
    sides.forEach((_, i) => {
      const [a, b] = [line[i], line[i + 1]];
      const next = along + a.distanceTo(b);
      const [na, nb] = [normal(i, i - 1), normal(i, i + 1)];
      const corner = (p: THREE.Vector2, n: THREE.Vector2, u: number, y: number) => {
        positions.push(p.x, y, p.y);
        normals.push(n.x, 0, n.y);
        uvs.push(u / 2.4, y / 2.4);
      };
      corner(a, na, along, y0);
      corner(a, na, along, y1);
      corner(b, nb, next, y1);
      corner(a, na, along, y0);
      corner(b, nb, next, y1);
      corner(b, nb, next, y0);
      along = next;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const mesh = this.builder.mesh(geometry, material, [0, 0, this.z]);
    mesh.castShadow = false;
    mesh.userData.isStructure = true;
  }

  /** Stops cars, people and the camera along a line. */
  block(line: Line) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const out = outward(a, b);
      const middle = a.clone().add(b).multiplyScalar(0.5).addScaledVector(out, -0.2);
      const collider = this.builder.solid([a.distanceTo(b), 6, 0.4], [middle.x, 3, this.z + middle.y]);
      const turn = Math.atan2(out.x, out.y);
      collider.setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) });
      this.builder.walls.add(collider.handle);
    }
  }

  /** A stone ledge running along a line at height y. */
  ledge(line: Line, y: number, height: number, depth: number) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const out = outward(a, b);
      this.ledges.push({
        position: [(a.x + b.x) / 2, y, this.z + (a.y + b.y) / 2],
        turn: Math.atan2(out.x, out.y),
        size: [a.distanceTo(b) + depth / 4, height, depth],
      });
    }
  }

  /** Small stone blocks holding up a cornice. */
  private brackets(line: Line, y: number) {
    const count = Math.floor(lengthOf(line) / 0.75);
    for (let i = 0; i < count; i++) {
      const { point, out } = pointAlong(line, (i + 0.5) * 0.75);
      const at = point.clone().addScaledVector(out, 0.1);
      this.ledges.push({ position: [at.x, y, this.z + at.y], turn: Math.atan2(out.x, out.y), size: [0.16, 0.26, 0.2] });
    }
  }

  /** A rainwater pipe down one end of a front, from its head under the coping. */
  private drainpipe(line: Line, top: number) {
    const { point, out } = pointAlong(line, lengthOf(line) - 0.12);
    const turn = Math.atan2(out.x, out.y);
    const at = point.clone().addScaledVector(out, 0.17);
    this.pipes.push({ position: [at.x, (top - 0.5) / 2, this.z + at.y], turn, size: [0.09, top - 0.5, 0.09] });
    this.pipes.push({ position: [at.x, top - 0.45, this.z + at.y], turn, size: [0.22, 0.2, 0.18] });
  }

  roof(line: Line, y: number, material: THREE.Material) {
    this.builder.mesh(flat(line), material, [0, y, this.z]).castShadow = false;
  }

  /**
   * Windows from the second floor up, or shop fronts, spread along a line; isClear says where
   * the lower floors stay bare, for the way out of the garage.
   */
  openings(line: Line, top: number, parts: 'both' | 'windows' | 'shops' = 'both', isClear: (at: THREE.Vector2) => boolean = () => false, style = 0) {
    const length = lengthOf(line);
    const spot = (along: number) => {
      const { point, out } = pointAlong(line, along);
      // a little out, or the middle of a flat pane would sink into a curved wall
      const at = point.clone().addScaledVector(out, 0.05);
      return { point, place: (y: number): Opening => ({ position: [at.x, y, this.z + at.y], turn: Math.atan2(out.x, out.y) }) };
    };
    if (parts !== 'windows') {
      // their own distance apart, whatever the windows above: the names over them are wide
      const count = Math.floor((length + 0.2) / SHOP_SPACING);
      for (let i = 0; i < count; i++) {
        const { point, place } = spot((length / count) * (i + 0.5));
        if (!isClear(point)) this.shops.push(place(1.35));
      }
      if (parts === 'shops') return;
    }
    const count = Math.floor((length + 0.2) / STYLES[style].spacing);
    const step = length / count;
    const escape = this.builder.random() < 0.3 ? Math.floor(this.builder.random() * count) : -1;
    for (let i = 0; i < count; i++) {
      const { point, place } = spot(step * (i + 0.5));
      const bare = isClear(point);
      for (let y = 4.4; y < top - 1; y += 2.9) {
        if (y < 5 && bare) continue;
        this.windows[style].push(place(y));
        // broad windows open onto little balconies, on some floors
        if (style === 2 && y > 5 && this.builder.random() < 0.5) this.balconies.push(place(y));
        if (i === escape) this.escapes.push(place(y - 1));
      }
    }
  }

  /** A house whose front follows the line, with its ledges, roof and, on some, things on top. */
  house(front: Line, height: number, depth: number, style = 0, material = this.wall()) {
    const { builder, z } = this;
    const { random, trim } = builder;
    const back = inset(front, depth);
    const [first, last] = [front[0], front[front.length - 1]];
    const top = height + 0.5;
    this.ribbon(front, 0, top, material);
    // the ends show above a lower neighbour
    this.ribbon([back[0], first], 0, top, material);
    this.ribbon([last, back[back.length - 1]], 0, top, material);
    this.roof([...front, ...back.slice().reverse()], height, this.base);
    this.block(front);
    this.ledge(front, height, 0.22, 0.4);
    this.ledge(front, 3.05, 0.18, 0.22);
    // a plinth at the foot and a coping along the top
    this.ledge(front, 0.2, 0.4, 0.16);
    this.ledge(front, top, 0.14, 0.34);
    // the cornice steps out in two courses, so that it throws a line of shade
    this.ledge(front, height - 0.2, 0.18, 0.26);
    this.drainpipe(front, top);
    // stone bands across the taller ones, and brackets under the cornice of every other
    for (let y = 8.85; y < height - 4; y += 8.7) this.ledge(front, y, 0.16, 0.14);
    if (this.built % 2) this.brackets(front, height - 0.24);
    // a pier of stone where one house meets the next
    const lean = outward(first, front[1]);
    this.piers.push({ position: [first.x + lean.x * 0.07, top / 2, z + first.y + lean.y * 0.07], turn: Math.atan2(lean.x, lean.y), size: [0.36, top, 0.16] });
    this.openings(front, height, 'both', undefined, style);

    const spot = inset(front, depth / 2)[Math.floor(front.length / 2)];
    if (random() < 0.45) builder.box([1.4, 0.8, 1.1], builder.steel, [spot.x, height + 0.6, z + spot.y]).castShadow = false;
    else if (random() < 0.35) {
      // a wooden water tank on its legs
      const at = z + spot.y;
      for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) builder.box([0.1, 1.4, 0.1], trim, [spot.x + dx, height + 0.7, at + dz]).castShadow = false;
      builder.cylinder(1.05, 1.05, 1.8, trim, [spot.x, height + 2.3, at]).castShadow = false;
      builder.cylinder(0.05, 1.2, 0.7, this.base, [spot.x, height + 3.55, at]).castShadow = false;
    }
  }

  private kit?: ReturnType<Facades['materials']>;

  private materials() {
    return {
      // air conditioners
      frame: createMaterial({ color: 0xa8a296, roughness: 0.7 }),
      dark: createRoomGlass(HOME, false),
      iron: createMaterial({ color: 0x1b1d20, roughness: 0.5, metalness: 0.7 }),
      lit: createRoomGlass(HOME, true),
      shutters: [createPhotoMaterial('shutter', 0.85, 1, 0x8b9094), createPhotoMaterial('rustyshutter', 0.85, 1, 0x8a8078)],
      names: SHOPS.map(([name, ground, ink]) => new THREE.MeshBasicMaterial({ map: board(name, 512, 96, ground, ink), color: 0xbdbdbd })),
      rooms: new Map([STORE, EATERY, LOBBY].map((kind) => [kind, createRoomGlass(kind, true)])),
      cloth: [0x5a1a1a, 0x1c3a2a, 0x1c2a4a].map((color) => createMaterial({ color, roughness: 0.9 })),
    };
  }

  /**
   * All the windows are a few shapes repeated, so the streets cost little to draw. Draws what
   * was gathered since the last time, so that a long street can be left out piece by piece.
   */
  finish() {
    const { builder } = this;
    const { random, trim } = builder;
    const { frame, dark, iron, lit, shutters, names, rooms, cloth } = (this.kit ??= this.materials());

    // every part is a unit box or square, stretched into place: all that shares a material is
    // one drawing, whatever its shape
    const boxes = new Map<THREE.Material, THREE.Matrix4[]>();
    const panes = new Map<THREE.Material, THREE.Matrix4[]>();
    const item = new THREE.Object3D();
    const add = (into: Map<THREE.Material, THREE.Matrix4[]>, material: THREE.Material, matrix: THREE.Matrix4) => {
      const list = into.get(material);
      if (list) list.push(matrix);
      else into.set(material, [matrix]);
    };
    const repeat = (part: Part, material: THREE.Material, spots: Opening[]) => {
      item.position.set(...part.at);
      item.rotation.set(part.tiltX, 0, part.tiltZ);
      item.scale.set(...part.size);
      item.updateMatrix();
      const local = item.matrix.clone();
      for (const { position, turn } of spots) {
        item.position.set(...position);
        item.rotation.set(0, turn, 0);
        item.scale.set(1, 1, 1);
        item.updateMatrix();
        add(part.isFlat ? panes : boxes, material, item.matrix.clone().multiply(local));
      }
    };
    const pane = (width: number, height: number, ahead: number, up = 0): Part => ({ isFlat: true, size: [width, height, 1], at: [0, up, ahead], tiltX: 0, tiltZ: 0 });
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number, tiltX = 0, tiltZ = 0): Part => ({ isFlat: false, size: [w, h, d], at: [x, y, z], tiltX, tiltZ });

    STYLES.forEach(({ width, height, lintel }, style) => {
      const spots = this.windows[style];
      const [asleep, awake]: Opening[][] = [[], []];
      for (const spot of spots) (random() < 0.8 ? asleep : awake).push(spot);
      // the opening runs from the sill to the lintel
      repeat(pane(width, height + 0.155, 0.04, 0.0025), dark, asleep);
      repeat(pane(width, height + 0.155, 0.04, 0.0025), lit, awake);
      // a surround of stone standing out from the wall, so that the glass lies deep in it
      for (const side of [-1, 1]) repeat(bar(0.11, height + 0.16, 0.16, side * (width / 2 + 0.055), 0, 0.06), this.base, spots);
      repeat(bar(width + 0.4, 0.11, 0.26, 0, -height / 2 - 0.13, 0.07), this.base, spots);
      repeat(bar(width + 0.36, lintel, 0.24, 0, height / 2 + 0.08 + lintel / 2, 0.06), this.base, spots);
    });
    // balconies: a slab, its rail and the bars under it
    repeat(bar(2.6, 0.12, 0.75, 0, -0.85, 0.38), this.base, this.balconies);
    repeat(bar(2.6, 0.05, 0.05, 0, 0.1, 0.73), iron, this.balconies);
    for (let x = -1.27; x <= 1.28; x += 0.318) repeat(bar(0.03, 0.9, 0.03, x, -0.36, 0.73), iron, this.balconies);

    const open = this.shops.filter(() => random() < 0.3);
    const shut = this.shops.filter((spot) => !open.includes(spot));
    repeat(bar(1.96, 2.3, 0.06, 0, 0, 0), trim, this.shops);
    shutters.forEach((material, i) => repeat(pane(1.7, 2.05, 0.035), material, shut.filter((_, j) => (j % 5 === 2 ? 1 : 0) === i)));
    // the box each rolls up into, and the bar along its foot
    repeat(bar(1.8, 0.2, 0.16, 0, 1.0, 0.07), iron, shut);
    repeat(bar(1.7, 0.06, 0.05, 0, -0.98, 0.05), iron, shut);
    // between the fronts a pilaster of stone, and a step under each
    repeat(bar(0.2, 2.96, 0.2, -SHOP_SPACING / 2 + 0.05, 0.13, 0.05), this.base, this.shops);
    repeat(bar(1.96, 0.14, 0.24, 0, -1.28, 0.08), this.base, this.shops);
    // names over the open ones, and an awning over every other
    names.forEach((material, i) => {
      const these = open.filter((_, j) => j % SHOPS.length === i);
      repeat(pane(2.3, 0.43, 0.1, 1.42), material, these);
      repeat(pane(1.7, 2.05, 0.035), rooms.get(SHOPS[i][3])!, these);
    });
    cloth.forEach((material, i) =>
      repeat(bar(2.1, 0.05, 0.85, 0, 1.08, 0.42, 0.38), material, open.filter((_, j) => j % 6 === i * 2)),
    );
    for (const { position, turn, size } of [...this.ledges, ...this.piers]) {
      item.position.set(...position);
      item.rotation.set(0, turn, 0);
      item.scale.set(...size);
      item.updateMatrix();
      add(boxes, this.base, item.matrix.clone());
    }
    for (const { position, turn, size } of this.pipes) {
      item.position.set(...position);
      item.rotation.set(0, turn, 0);
      item.scale.set(...size);
      item.updateMatrix();
      add(boxes, iron, item.matrix.clone());
    }
    // air conditioners hanging under some of the windows
    const cooled = this.windows[0].filter(() => random() < 0.14);
    repeat(bar(0.72, 0.42, 0.34, 0, -0.6, 0.2), frame, cooled);
    repeat(bar(0.62, 0.3, 0.02, 0, -0.6, 0.375), iron, cooled);
    // fire escapes: a landing under each window, its rail, and the ladder down
    repeat(bar(1.9, 0.07, 0.85, 0, 0, 0.45), iron, this.escapes);
    repeat(bar(1.9, 0.05, 0.04, 0, 0.9, 0.86), iron, this.escapes);
    for (const x of [-0.93, -0.47, 0, 0.47, 0.93]) repeat(bar(0.035, 0.9, 0.035, x, 0.45, 0.86), iron, this.escapes);
    for (const x of [0.45, 0.8]) repeat(bar(0.04, 3.1, 0.04, x - 0.6, -1.45, 0.7, 0, 0.38), iron, this.escapes);
    for (const [shape, batches] of [[new THREE.BoxGeometry(1, 1, 1), boxes], [new THREE.PlaneGeometry(1, 1), panes]] as const) {
      for (const [material, matrices] of batches) {
        const mesh = new THREE.InstancedMesh(shape, material, matrices.length);
        matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        builder.scene.add(mesh);
      }
    }
    this.windows = STYLES.map(() => []);
    [this.shops, this.balconies, this.escapes, this.ledges, this.piers, this.pipes] = [[], [], [], [], [], []];
  }
}
