import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';
import type { Interactable } from '../../../core/interaction';
import { AVENUE } from './layout';
import { board, paint } from './paint';

/** The part of her car the pumps deal with. */
interface Customer {
  reaches(pump: THREE.Vector3): boolean;
  readonly fuelling: 'wanted' | 'full' | null;
  refuel(): void;
}

/** One action at each island of pumps; z is the middle of the garage. */
export function pumpActions(z: number, car: Customer): Interactable[] {
  const { from, to } = AVENUE.station;
  const at = z - AVENUE.half - 4;
  return [-6, 6].map((dx) => {
    const position = new THREE.Vector3((from + to) / 2 + dx, 1.2, at);
    // the faces of both pumps, just outside what stops her walking through them
    const faces = [-0.55, 0.55].flatMap((x) => [-1.1, 1.1].map((along) => new THREE.Vector3(position.x + x, 1.2, at + along)));
    return {
      position,
      points: () => faces,
      prompt: () => {
        if (!car.reaches(position)) return 'Pare o carro ao lado da bomba';
        return car.fuelling === 'wanted' ? 'Abastecer o carro' : car.fuelling === 'full' ? 'Tanque cheio' : null;
      },
      use: () => {
        if (car.reaches(position) && car.fuelling === 'wanted') car.refuel();
      },
    };
  });
}

/** Veyl Fuel: a gas station in a gap of the avenue's north side, open all night. */
export function buildGasStation(builder: Builder, z: number) {
  const { from, to, back } = AVENUE.station;
  const { half } = AVENUE;
  const middle = (from + to) / 2;
  const width = to - from;
  const red = createMaterial({ color: 0xa8201a, roughness: 0.45, metalness: 0.2 });
  const white = createMaterial({ color: 0xd8d6cf, roughness: 0.5 });
  const dark = createMaterial({ color: 0x202327, roughness: 0.6, metalness: 0.4 });
  const glow = createMaterial({ color: 0xffffff, emissive: 0xfff4de, emissiveIntensity: 2 });
  const lit = (texture: THREE.Texture, strength = 0.8) =>
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: strength });
  const box = (size: Vec3, material: THREE.Material, x: number, y: number, at: number) => {
    const mesh = builder.box(size, material, [x, y, z + at]);
    mesh.castShadow = false;
    return mesh;
  };
  const face = (w: number, h: number, material: THREE.Material, x: number, y: number, at: number, turn = 0) =>
    (builder.mesh(new THREE.PlaneGeometry(w, h), material, [x, y, z + at]).rotation.y = turn);
  const block = (size: Vec3, x: number, at: number) => builder.walls.add(builder.solid(size, [x, size[1] / 2, z + at]).handle);

  // the forecourt, from the pavement to the back wall; the ground of the avenue ends half way
  const concrete = createPhotoMaterial('garagefloor', width / 4, (back - half) / 4, 0x8d8a84);
  box([width, 0.05, back - half], concrete, middle, 0, -(half + back) / 2);
  builder.solid([width, 0.2, back - half], [middle, -0.11, z - (half + back) / 2]);
  // walls of brick round the lot
  const brick = createPhotoMaterial('darkbrick', width / 2.4, 2, 0xb0a098);
  box([width, 5, 0.3], brick, middle, 2.5, -back);
  block([width, 5, 0.3], middle, -back);
  // and down both sides, behind the houses next door
  const deep = back - half - 5;
  for (const x of [from, to]) {
    box([0.3, 5, deep], brick, x, 2.5, -back + deep / 2);
    block([0.3, 5, deep], x, -back + deep / 2);
  }

  // the roof over the pumps, with its red band and its lamps underneath
  const roofAt = -half - 4;
  box([24, 0.5, 9], white, middle, 5.3, roofAt);
  for (const side of [-4.55, 4.55]) box([24.1, 0.55, 0.12], red, middle, 5.3, roofAt + side);
  for (const side of [-12.05, 12.05]) box([0.12, 0.55, 9.2], red, middle + side, 5.3, roofAt);
  face(7, 0.5, lit(board('VEYL  FUEL', 896, 64, '#a8201a', '#ffffff', '#a8201a')), middle, 5.3, roofAt + 4.63);
  for (let x = -9; x <= 9; x += 6) for (const at of [-2.2, 2.2]) box([1.6, 0.05, 0.7], glow, middle + x, 5.02, roofAt + at);
  for (const x of [-7, 7]) builder.lights.add(0xfff1d8, 26, 14, [middle + x, 4.6, z + roofAt]).fade = 10;

  // two islands of pumps between the columns
  const screen = lit(
    paint(128, 192, (draw) => {
      draw.fillStyle = '#0c1612';
      draw.fillRect(0, 0, 128, 192);
      draw.fillStyle = '#7dffb0';
      draw.font = 'bold 26px monospace';
      draw.textAlign = 'center';
      ['$ 0.00', '0.00 GAL', 'REGULAR', '3.19'].forEach((line, i) => draw.fillText(line, 64, 40 + i * 42));
    }),
  );
  const hose = new THREE.TorusGeometry(0.34, 0.025, 6, 20, Math.PI * 1.35);
  for (const x of [-6, 6]) {
    box([1.1, 0.16, 6], white, middle + x, 0.08, roofAt);
    for (const end of [-3.2, 3.2]) {
      const at = roofAt + end * 0.86;
      box([0.3, 5, 0.3], white, middle + x, 2.5, at);
      block([0.34, 3, 0.34], middle + x, at);
    }
    for (const along of [-1.1, 1.1]) {
      const at = roofAt + along;
      box([0.62, 1.45, 0.42], red, middle + x, 0.88, at);
      box([0.66, 0.28, 0.46], white, middle + x, 1.74, at);
      for (const side of [-1, 1]) {
        face(0.4, 0.56, screen, middle + x + side * 0.315, 1.22, at, (side * Math.PI) / 2);
        builder.mesh(hose, dark, [middle + x + side * 0.36, 0.95, z + at]).rotation.y = Math.PI / 2;
      }
    }
    block([0.9, 1.8, 3], middle + x, roofAt);
  }

  // the shop at the back, its window lit
  const shopAt = -back + 3.6;
  box([18, 4.2, 6], createPhotoMaterial('whitebrick', 7, 2, 0xb8b2a8), middle, 2.1, shopAt);
  block([18, 4.2, 6], middle, shopAt);
  box([18.4, 0.35, 6.4], red, middle, 4.35, shopAt);
  const inside = new THREE.TextureLoader().load('textures/interiors/shop_1.jpg');
  inside.colorSpace = THREE.SRGBColorSpace;
  for (const x of [-5.6, -1.9]) face(3.4, 2.5, lit(inside, 0.75), middle + x, 1.5, shopAt + 3.02);
  for (const x of [-7.4, -3.75, -0.1]) box([0.12, 2.6, 0.12], dark, middle + x, 1.5, shopAt + 3.05);
  face(1.3, 2.5, lit(inside, 0.5), middle + 1.5, 1.3, shopAt + 3.02);
  face(8, 0.8, lit(board('MART  •  OPEN 24H', 960, 96, '#10233f', '#ffd9a0')), middle - 2.4, 3.55, shopAt + 3.03);
  // ice, drinks and the air pump
  box([1.5, 1.6, 0.8], white, middle + 4, 0.8, shopAt + 3.4);
  face(1.2, 0.5, lit(board('ICE', 192, 80, '#dff2ff', '#14589a'), 0.5), middle + 4, 1.1, shopAt + 3.81);
  box([0.95, 2, 0.75], red, middle + 6, 1, shopAt + 3.4);
  face(0.7, 1.3, lit(board('COLD\nDRINKS', 128, 240, '#7a1410', '#ffffff'), 0.9), middle + 6, 1.15, shopAt + 3.79);
  box([0.45, 1.2, 0.4], dark, middle + 8, 0.6, shopAt + 3.4);
  face(0.36, 0.3, lit(board('AIR', 96, 80, '#e8b820', '#111111'), 0.5), middle + 8, 0.95, shopAt + 3.61);
  block([5, 1.6, 0.9], middle + 6, shopAt + 3.4);

  // the prices, high by the road where they are read from far off
  const prices = lit(board('VEYL FUEL\nREGULAR  3.19\nPLUS  3.49\nDIESEL  3.89', 384, 512, '#f2f2ee', '#111111', '#a8201a'), 0.6);
  const signX = to - 2.5;
  builder.cylinder(0.14, 0.18, 6, dark, [signX, 3, z - half + 0.6]).castShadow = false;
  block([0.4, 3, 0.4], signX, -half + 0.6);
  box([0.2, 3.3, 2.5], dark, signX, 6.8, -half + 0.6);
  for (const side of [-1, 1]) face(2.35, 3.15, prices, signX + side * 0.11, 6.8, -half + 0.6, (side * Math.PI) / 2);
}
