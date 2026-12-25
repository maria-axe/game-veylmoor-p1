import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';
import { flat, inset, lengthOf, outward, pointAlong, type Line } from './outline';
import { board } from './paint';

/** A spot on a facade: where it is and which way it looks. */
interface Opening {
  position: Vec3;
  turn: number;
}

/** The names over the open shops, in the order of the photos of their insides (textures/interiors). */
const SHOPS: [string, string, string][] = [
  ['DINER', '#5a0f12', '#ffd9a0'],
  ['CAFE', '#2c1a0e', '#ffe6c0'],
  ['HOTEL MOOR', '#3a0d24', '#ff9ac4'],
  ['WORKSHOP', '#10233f', '#ffffff'],
  ['HARDWARE', '#3b2a10', '#ffe6b0'],
  ['ANTIQUES', '#1f2a1c', '#e8dfb8'],
  ['PAWN SHOP', '#2a2a2a', '#ffcc33'],
  ['BOOKS', '#2b1a2e', '#f0dcff'],
  ['LOUNGE', '#101010', '#ff6a5a'],
  ['GUEST HOUSE', '#0e3a2a', '#d8ffe8'],
];
const ROOMS = 6;

/** A photo of a room, lit from within. */
function inside(name: string, intensity: number) {
  const map = new THREE.TextureLoader().load(`textures/interiors/${name}.jpg`);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // the glass in front of it catches the street a little
  return createMaterial({ color: 0x0a0c10, roughness: 0.12, metalness: 0.4, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: intensity });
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
  ];
  readonly base = createPhotoMaterial('stone', 1, 1, 0x6a645c);
  private windows: Opening[] = [];
  private shops: Opening[] = [];
  private escapes: Opening[] = [];
  private ledges: (Opening & { size: Vec3 })[] = [];
  private built = 0;

  constructor(private builder: Builder, private z: number) {}

  /** The next wall material, so that neighbours never match. */
  wall() {
    return this.walls[this.built++ % this.walls.length];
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

  roof(line: Line, y: number, material: THREE.Material) {
    this.builder.mesh(flat(line), material, [0, y, this.z]).castShadow = false;
  }

  /**
   * Windows from the second floor up, or shop fronts, spread along a line; isClear says where
   * the lower floors stay bare, for the way out of the garage.
   */
  openings(line: Line, top: number, parts: 'both' | 'windows' | 'shops' = 'both', isClear: (at: THREE.Vector2) => boolean = () => false) {
    const length = lengthOf(line);
    const count = Math.floor((length + 0.2) / 2.6);
    const step = length / count;
    const escape = this.builder.random() < 0.3 ? Math.floor(this.builder.random() * count) : -1;
    for (let i = 0; i < count; i++) {
      const { point, out } = pointAlong(line, step * (i + 0.5));
      // a little out, or the middle of a flat pane would sink into a curved wall
      const at = point.clone().addScaledVector(out, 0.05);
      const place = (y: number): Opening => ({ position: [at.x, y, this.z + at.y], turn: Math.atan2(out.x, out.y) });
      const bare = isClear(point);
      if (parts !== 'windows' && !bare) this.shops.push(place(1.35));
      if (parts === 'shops') continue;
      for (let y = 4.4; y < top - 1; y += 2.9) {
        if (y < 5 && bare) continue;
        this.windows.push(place(y));
        if (i === escape) this.escapes.push(place(y - 1));
      }
    }
  }

  /** A house whose front follows the line, with its ledges, roof and, on some, things on top. */
  house(front: Line, height: number, depth: number, material = this.wall()) {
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
    this.openings(front, height);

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

  /** All the windows are a few shapes repeated, so the streets cost little to draw. */
  finish() {
    const { builder } = this;
    const { random, trim } = builder;
    const frame = createMaterial({ color: 0xa8a296, roughness: 0.7 });
    const dark = createMaterial({ color: 0x0b0f16, roughness: 0.12, metalness: 0.7 });
    const iron = createMaterial({ color: 0x1b1d20, roughness: 0.5, metalness: 0.7 });
    const lit = Array.from({ length: ROOMS }, (_, i) => inside(`room_${i}`, 0.62));
    const shutter = createMaterial({ color: 0x3a3d40, roughness: 0.5, metalness: 0.5 });

    const repeat = (geometry: THREE.BufferGeometry, material: THREE.Material, spots: Opening[]) => {
      if (!spots.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
      const item = new THREE.Object3D();
      spots.forEach(({ position, turn }, i) => {
        item.position.set(...position);
        item.rotation.y = turn;
        item.updateMatrix();
        mesh.setMatrixAt(i, item.matrix);
      });
      builder.scene.add(mesh);
    };
    const pane = (width: number, height: number, ahead: number) => new THREE.PlaneGeometry(width, height).translate(0, 0, ahead);
    const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

    const groups: Opening[][] = Array.from({ length: ROOMS + 1 }, () => []);
    for (const spot of this.windows) groups[random() < 0.74 ? ROOMS : Math.floor(random() * ROOMS)].push(spot);
    repeat(bar(1.26, 1.72, 0.07, 0, 0, 0), frame, this.windows);
    groups.forEach((spots, i) => repeat(pane(1.1, 1.56, 0.04), i === ROOMS ? dark : lit[i], spots));
    repeat(bar(0.05, 1.56, 0.02, 0, 0, 0.05), frame, this.windows);
    repeat(bar(1.1, 0.06, 0.02, 0, 0, 0.05), frame, this.windows);
    // sill and lintel of stone
    repeat(bar(1.46, 0.11, 0.22, 0, -0.91, 0.05), this.base, this.windows);
    repeat(bar(1.46, 0.2, 0.12, 0, 0.96, 0.02), this.base, this.windows);

    const open = this.shops.filter(() => random() < 0.3);
    const shut = this.shops.filter((spot) => !open.includes(spot));
    repeat(bar(1.96, 2.3, 0.06, 0, 0, 0), trim, this.shops);
    repeat(pane(1.7, 2.05, 0.035), shutter, shut);
    for (let y = -0.9; y < 1; y += 0.22) repeat(bar(1.7, 0.02, 0.02, 0, y, 0.045), trim, shut);
    repeat(bar(0.06, 2.05, 0.03, 0.3, 0, 0.05), trim, open);
    repeat(bar(1.7, 0.07, 0.03, 0, -0.45, 0.05), trim, open);
    // names over the open ones, and an awning over every other
    SHOPS.forEach(([name, ground, ink], i) => {
      const material = new THREE.MeshBasicMaterial({ map: board(name, 512, 96, ground, ink), color: 0xbdbdbd });
      const these = open.filter((_, j) => j % SHOPS.length === i);
      repeat(pane(2.3, 0.43, 0.1).translate(0, 1.42, 0), material, these);
      repeat(pane(1.7, 2.05, 0.035), inside(`shop_${i}`, 0.62), these);
    });
    const cloth = [0x5a1a1a, 0x1c3a2a, 0x1c2a4a].map((color) => createMaterial({ color, roughness: 0.9 }));
    cloth.forEach((material, i) =>
      repeat(new THREE.BoxGeometry(2.1, 0.05, 0.85).rotateX(0.38).translate(0, 1.08, 0.42), material, open.filter((_, j) => j % 6 === i * 2)),
    );
    const ledges = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.base, this.ledges.length);
    const item = new THREE.Object3D();
    this.ledges.forEach(({ position, turn, size }, i) => {
      item.position.set(...position);
      item.rotation.y = turn;
      item.scale.set(...size);
      item.updateMatrix();
      ledges.setMatrixAt(i, item.matrix);
    });
    builder.scene.add(ledges);
    // fire escapes: a landing under each window, its rail, and the ladder down
    repeat(bar(1.9, 0.07, 0.85, 0, 0, 0.45), iron, this.escapes);
    repeat(bar(1.9, 0.05, 0.04, 0, 0.9, 0.86), iron, this.escapes);
    for (const x of [-0.93, -0.47, 0, 0.47, 0.93]) repeat(bar(0.035, 0.9, 0.035, x, 0.45, 0.86), iron, this.escapes);
    for (const x of [0.45, 0.8]) repeat(new THREE.BoxGeometry(0.04, 3.1, 0.04).rotateZ(0.38).translate(x - 0.6, -1.45, 0.7), iron, this.escapes);
  }
}
