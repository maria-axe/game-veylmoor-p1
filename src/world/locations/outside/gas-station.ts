import * as THREE from 'three';
import type { Interactable } from '../../../core/interaction';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';
import { buildShop } from './gas-shop';
import { AVENUE } from './layout';
import { board, paint } from './paint';

/** A picture that shines by itself. */
export const lit = (texture: THREE.Texture, strength = 0.8) =>
  new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: strength });

/** Plain colour that glows, for tubes and lamps. */
export const neon = (color: number, strength = 2.2) => createMaterial({ color: 0x111111, emissive: color, emissiveIntensity: strength });

/** Shorthands for building the lot; z is the middle of the garage and "at" is measured from it. */
export function tools(builder: Builder, z: number) {
  const box = (size: Vec3, material: THREE.Material, x: number, y: number, at: number) => {
    const mesh = builder.box(size, material, [x, y, z + at]);
    mesh.castShadow = false;
    return mesh;
  };
  const face = (w: number, h: number, material: THREE.Material, x: number, y: number, at: number, turn = 0) => {
    const mesh = builder.mesh(new THREE.PlaneGeometry(w, h), material, [x, y, z + at]);
    mesh.rotation.y = turn;
    return mesh;
  };
  const block = (size: Vec3, x: number, at: number) => builder.walls.add(builder.solid(size, [x, size[1] / 2, z + at]).handle);
  return { box, face, block };
}

/** Where a station stands (along x, and how far north of z it goes) and what it is called. */
export interface Site {
  from: number;
  to: number;
  back: number;
  name: string;
  /** Who serves behind the counter. */
  attendant: 'woman' | 'man';
}

/** A gas station open all night, with its shop; by default the one in the gap of the avenue. */
export function buildGasStation(builder: Builder, z: number, site: Site = { ...AVENUE.station, name: 'VEYL', attendant: 'woman' }) {
  const { from, to, back, name } = site;
  const { half } = AVENUE;
  const middle = (from + to) / 2;
  const width = to - from;
  const red = createMaterial({ color: 0xc4241c, roughness: 0.35, metalness: 0.25 });
  const yellow = createMaterial({ color: 0xf0b414, roughness: 0.4, metalness: 0.2 });
  const white = createMaterial({ color: 0xe4e2da, roughness: 0.45 });
  const dark = createMaterial({ color: 0x202327, roughness: 0.6, metalness: 0.4 });
  const glow = neon(0xfff4de, 2);
  const redTube = neon(0xff2418);
  const goldTube = neon(0xffb414);
  const { box, face, block } = tools(builder, z);

  // the forecourt, from the pavement to the back wall; the ground of the avenue ends half way
  const concrete = createPhotoMaterial('garagefloor', width / 4, (back - half) / 4, 0x9a968e);
  box([width, 0.05, back - half], concrete, middle, 0, -(half + back) / 2);
  builder.solid([width, 0.2, back - half], [middle, -0.11, z - (half + back) / 2]);
  // yellow lines showing the way past each pump
  const paintLine = createMaterial({ color: 0xd6a416, roughness: 0.6 });
  for (const at of [-2.6, -7.6]) box([26, 0.006, 0.14], paintLine, middle, 0.028, -half + at);
  // walls of brick round the lot
  const brick = createPhotoMaterial('darkbrick', width / 2.4, 2, 0xb0a098);
  box([width, 5, 0.3], brick, middle, 2.5, -back);
  block([width, 5, 0.3], middle, -back);
  const deep = back - half - 5;
  for (const x of [from, to]) {
    box([0.3, 5, deep], brick, x, 2.5, -back + deep / 2);
    block([0.3, 5, deep], x, -back + deep / 2);
  }

  // the roof over the pumps: a deep red band edged with light, lamps underneath
  const roofAt = -half - 4;
  box([24, 0.7, 9], white, middle, 5.4, roofAt);
  for (const side of [-4.55, 4.55]) {
    box([24.1, 0.75, 0.12], red, middle, 5.4, roofAt + side);
    box([24.2, 0.07, 0.06], goldTube, middle, 5.0, roofAt + side * 1.014);
    box([24.2, 0.07, 0.06], redTube, middle, 5.8, roofAt + side * 1.014);
  }
  for (const side of [-12.05, 12.05]) {
    box([0.12, 0.75, 9.2], red, middle + side, 5.4, roofAt);
    box([0.06, 0.07, 9.2], goldTube, middle + side * 1.006, 5.0, roofAt);
  }
  face(9, 0.65, lit(board(`★  ${name}  FUEL  ★`, 896, 64, '#c4241c', '#ffe9a0', '#c4241c'), 1.1), middle, 5.4, roofAt + 4.63);
  for (let x = -9; x <= 9; x += 6) for (const at of [-2.2, 2.2]) box([1.8, 0.05, 0.8], glow, middle + x, 5.03, roofAt + at);
  for (const x of [-7, 7]) builder.lights.add(0xfff1d8, 30, 15, [middle + x, 4.6, z + roofAt]).fade = 10;

  // two islands of pumps along the road, so that she drives straight in beside them
  const screen = lit(
    paint(128, 192, (draw) => {
      draw.fillStyle = '#0c1612';
      draw.fillRect(0, 0, 128, 192);
      draw.fillStyle = '#7dffb0';
      draw.font = 'bold 20px monospace';
      draw.textAlign = 'center';
      ['PAY INSIDE', 'THEN PUMP', 'REGULAR', '3.19'].forEach((line, i) => draw.fillText(line, 64, 40 + i * 42));
    }),
  );
  const hose = new THREE.TorusGeometry(0.34, 0.025, 6, 20, Math.PI * 1.35);
  [-6, 6].forEach((x, i) => {
    const at = middle + x;
    box([5.4, 0.16, 1.1], white, at, 0.08, roofAt);
    box([5.44, 0.05, 1.14], yellow, at, 0.14, roofAt);
    for (const end of [-2.45, 2.45]) {
      box([0.32, 5, 0.32], white, at + end, 2.5, roofAt);
      for (const y of [0.7, 0.95]) box([0.34, 0.16, 0.34], y > 0.8 ? yellow : red, at + end, y, roofAt);
    }
    for (const along of [-1.1, 1.1]) {
      box([0.42, 1.45, 0.62], red, at + along, 0.88, roofAt);
      box([0.43, 0.12, 0.63], yellow, at + along, 0.5, roofAt);
      box([0.46, 0.28, 0.66], white, at + along, 1.74, roofAt);
      box([0.48, 0.04, 0.68], goldTube, at + along, 1.9, roofAt);
      for (const side of [-1, 1]) {
        face(0.4, 0.56, screen, at + along, 1.22, roofAt + side * 0.315, side < 0 ? Math.PI : 0);
        builder.mesh(hose, dark, [at + along, 0.95, z + roofAt + side * 0.36]);
      }
    }
    const number = lit(board(String(i + 1), 128, 128, '#c4241c', '#ffffff'), 1);
    for (const side of [-1, 1]) face(0.6, 0.6, number, at + 2.45, 4.3, roofAt + side * 0.19, side < 0 ? Math.PI : 0);
    block([5.3, 1.8, 0.7], at, roofAt);
  });

  // the tall sign, in the corner beside the shop, out of the way in: the name in a ring of light over the prices
  const signX = to - 0.8;
  const signAt = -back + 10;
  for (const dz of [-1, 1]) builder.cylinder(0.12, 0.16, 8.5, dark, [signX, 4.25, z + signAt + dz]).castShadow = false;
  block([0.4, 3, 2.4], signX, signAt);
  const prices = lit(board('REGULAR  3.19\nPLUS  3.49\nDIESEL  3.89\nSHOP  24H', 384, 448, '#101418', '#ffe9a0', '#c4241c'), 0.9);
  const logo = lit(board(`${name}\nFUEL`, 320, 256, '#c4241c', '#ffffff'), 1.1);
  box([0.22, 3.4, 3], dark, signX, 5.2, signAt);
  box([0.24, 2.2, 3], red, signX, 8.3, signAt);
  for (const y of [7.1, 9.5]) box([0.3, 0.1, 3.2], goldTube, signX, y, signAt);
  for (const side of [-1, 1]) {
    face(2.8, 3.2, prices, signX + side * 0.12, 5.2, signAt, (side * Math.PI) / 2);
    face(2.7, 2.0, logo, signX + side * 0.13, 8.3, signAt, (side * Math.PI) / 2);
  }

  return buildShop(builder, z, site);
}

/** What the station needs of her car. */
export interface Customer {
  reaches(pump: THREE.Vector3): boolean;
  readonly fuelling: 'wanted' | 'full' | null;
  /** The part of the tank that is empty, from 0 to 1. */
  readonly fuelMissing: number;
  refuel(): void;
}

export interface Station {
  actions(car: Customer): Interactable[];
  readonly isPaid: boolean;
  isCarAtPump(): boolean;
  /** Where one stands to talk across the counter. */
  readonly till: THREE.Vector3;
  update(dt: number, viewer: THREE.Vector3): void;
}
