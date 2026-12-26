import * as THREE from 'three';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';
import { AVENUE, AVENUE_LANES, OUTER } from './layout';
import { createNewsstand } from './newsstand';
import { board } from './paint';
import { Bed, type Kind } from './greenery/plants';
import { DROP } from './road-height';

/** What the troughs hold: something tall at the back, something low in front. */
const POTS: [Kind, Kind][] = [['shrub', 'ursinia'], ['periwinkle', 'gazania'], ['fern', 'heliophila']];

/** Everything that stands on the pavements of a big city. */
export function furnishAvenue(builder: Builder, z: number) {
  const { end, road, half, station } = AVENUE;
  const { random } = builder;
  const iron = createMaterial({ color: 0x1d2024, metalness: 0.7, roughness: 0.45 });
  const steel = createMaterial({ color: 0x767c82, metalness: 0.8, roughness: 0.35 });
  const blue = createMaterial({ color: 0x14356e, roughness: 0.45, metalness: 0.3 });
  const red = createMaterial({ color: 0x8e1a14, roughness: 0.5, metalness: 0.3 });
  const orange = createMaterial({ color: 0xd85a10, roughness: 0.6, emissive: 0x401800 });
  const white = createMaterial({ color: 0xd8d6cf, roughness: 0.5 });
  const bag = createMaterial({ color: 0x0c0d10, roughness: 0.3, metalness: 0.2 });
  const stone = createPhotoMaterial('plaster', 1, 0.5, 0x8a867d);
  const soil = createMaterial({ color: 0x1c130d, roughness: 1 });
  let potted = 0;
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.22 });
  const lit = (texture: THREE.Texture, strength = 0.7) =>
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: strength });

  /** x along the avenue, side -1 north or 1 south, far: metres from the middle. */
  const spot = (x: number, side: number) => {
    const box = (size: Vec3, material: THREE.Material, dx: number, y: number, far: number) => {
      const mesh = builder.box(size, material, [x + dx, y, z + side * far]);
      mesh.castShadow = false;
      return mesh;
    };
    const tube = (top: number, bottom: number, high: number, material: THREE.Material, dx: number, y: number, far: number) => {
      const mesh = builder.cylinder(top, bottom, high, material, [x + dx, y, z + side * far]);
      mesh.castShadow = false;
      return mesh;
    };
    // facing the road
    const face = (w: number, h: number, material: THREE.Material, dx: number, y: number, far: number) =>
      (builder.mesh(new THREE.PlaneGeometry(w, h), material, [x + dx, y, z + side * far]).rotation.y = side < 0 ? 0 : Math.PI);
    const block = (size: Vec3, dx: number, far: number) => builder.walls.add(builder.solid(size, [x + dx, size[1] / 2, z + side * far]).handle);
    return { box, tube, face, block };
  };
  const inStation = (x: number, side: number) => side < 0 && x > station.from - 3 && x < station.to + 3;

  const ads = ['SEE IT\nTONIGHT', 'FRESH\nCOFFEE', 'LIVE JAZZ\nFRIDAYS'].map((text, i) =>
    lit(board(text, 256, 384, ['#3a0d52', '#2c1a0e', '#12351f'][i], '#f4ecd8')),
  );
  const shelter = (x: number, side: number, ad: number) => {
    const { box, face, block } = spot(x, side);
    box([3.6, 0.1, 1.5], iron, 0, 2.55, road + 2.4);
    for (const dx of [-1.75, 1.75]) box([0.08, 2.5, 0.08], steel, dx, 1.25, road + 3.05);
    box([3.5, 1.9, 0.04], glass, 0, 1.3, road + 3.05);
    box([1.1, 2, 0.12], iron, -1.75, 1.25, road + 2.4).rotation.y = Math.PI / 2;
    // lit on both faces, for those coming along the pavement
    for (const way of [-1, 1]) {
      builder.mesh(new THREE.PlaneGeometry(0.9, 1.6), ads[ad], [x - 1.75 + way * 0.07, 1.3, z + side * (road + 2.4)]).rotation.y = (way * Math.PI) / 2;
    }
    box([2, 0.08, 0.4], steel, 0.4, 0.5, road + 2.8);
    face(1.2, 0.3, lit(board('BUS  M15', 256, 64, '#14356e', '#ffffff'), 0.5), 0.9, 2.3, road + 1.68);
    block([3.6, 2.5, 0.2], 0, road + 3.05);
  };
  const newsstand = (x: number, side: number) => createNewsstand(builder, x, z + side * (half - 1.25), side < 0 ? 0 : Math.PI);
  const cart = (x: number, side: number) => {
    const { box, tube, face, block } = spot(x, side);
    box([1.7, 0.8, 0.85], steel, 0, 0.85, road + 2);
    for (const dx of [-0.6, 0.6]) tube(0.26, 0.26, 0.1, iron, dx, 0.28, road + 1.55).rotation.x = Math.PI / 2;
    tube(0.025, 0.025, 1.4, steel, 0, 1.95, road + 2);
    for (let i = 0; i < 8; i++) {
      const cone = builder.mesh(new THREE.ConeGeometry(1.15, 0.4, 3, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? red : white, [x, 2.7, z + side * (road + 2)]);
      cone.castShadow = false;
    }
    face(1.5, 0.35, lit(board('HOT DOGS $2', 384, 88, '#e8b820', '#7a1410')), 0, 0.95, road + 1.56);
    block([1.8, 1.4, 0.9], 0, road + 2);
  };
  const mailbox = (x: number, side: number) => {
    const { box, tube, face, block } = spot(x, side);
    box([0.6, 0.85, 0.55], blue, 0, 0.68, road + 1);
    tube(0.3, 0.3, 0.55, blue, 0, 1.1, road + 1).rotation.x = Math.PI / 2;
    for (const dx of [-0.23, 0.23]) box([0.08, 0.26, 0.45], blue, dx, 0.13, road + 1);
    face(0.4, 0.12, lit(board('U.S. MAIL', 192, 56, '#f2f2ee', '#14356e'), 0.3), 0, 0.85, road + 0.72);
    block([0.62, 1.3, 0.58], 0, road + 1);
  };
  const trash = (x: number, side: number) => {
    const { block } = spot(x, side);
    for (let i = 0; i < 5; i++) {
      const size = 0.26 + random() * 0.14;
      const at: Vec3 = [x + random() * 1.3 - 0.65, i < 3 ? size * 0.8 : 0.55, z + side * (half - 0.8 - random() * 0.5)];
      const sack = builder.mesh(new THREE.DodecahedronGeometry(size, 1), bag, at);
      sack.scale.y = 0.85;
      sack.castShadow = false;
    }
    block([1.6, 0.8, 0.9], 0, half - 1);
  };
  const planter = (x: number, side: number) => {
    const { box, block } = spot(x, side);
    const at = road + 4.6;
    // a trough of stone with a lip, and earth in it
    box([1.7, 0.5, 0.62], stone, 0, 0.27, at);
    for (const way of [-1, 1]) {
      box([1.8, 0.09, 0.09], stone, 0, 0.55, at + way * 0.31);
      box([0.09, 0.09, 0.62], stone, way * 0.855, 0.55, at);
    }
    box([1.62, 0.04, 0.54], soil, 0, 0.54, at);
    const [tall, low] = POTS[potted++ % POTS.length];
    const bed = new Bed(builder);
    for (let i = 0; i < 4; i++) bed.add(tall, x - 0.55 + i * 0.37, 0.54, z + side * (at + 0.06), 0.85);
    for (let i = 0; i < 6; i++) bed.add(low, x - 0.68 + i * 0.27, 0.54, z + side * (at - 0.14), 0.55);
    bed.finish();
    block([1.6, 0.9, 0.6], 0, road + 4.6);
  };
  const hydrant = (x: number, side: number) => {
    const { tube, block } = spot(x, side);
    tube(0.13, 0.16, 0.6, red, 0, 0.33, road + 0.6);
    tube(0.05, 0.14, 0.14, red, 0, 0.7, road + 0.6);
    block([0.36, 0.8, 0.36], 0, road + 0.6);
  };
  const works = (x: number, side: number) => {
    const { box, tube, face, block } = spot(x, side);
    for (let i = 0; i < 5; i++) {
      tube(0.03, 0.17, 0.7, orange, i * 1.1 - 2.2, 0.35 - DROP, road - 0.9);
      tube(0.09, 0.11, 0.14, white, i * 1.1 - 2.2, 0.42 - DROP, road - 0.9);
    }
    box([3, 0.35, 0.08], orange, 0, 0.9, road + 0.5);
    for (const dx of [-1.4, 1.4]) box([0.08, 1, 0.4], iron, dx, 0.5, road + 0.5);
    face(1.9, 0.6, lit(board('ROAD WORK', 384, 112, '#e8820c', '#111111'), 0.4), 0, 1.45, road + 0.45);
    block([5, 0.9, 0.5], 0, road - 0.9);
  };

  // one thing after another down both pavements, never the same two sides
  const things = [mailbox, trash, planter, newsstand, hydrant, planter, cart, mailbox, trash];
  for (const side of [-1, 1]) {
    let i = side < 0 ? 0 : 4;
    for (let x = OUTER.west - 18; x > end + 12; x -= 13 + random() * 5, i++) {
      if (!inStation(x, side)) things[i % things.length](x, side);
    }
  }
  shelter(OUTER.west - 52, 1, 0);
  shelter(OUTER.west - 112, -1, 1);
  shelter(OUTER.west - 245, 1, 2);
  shelter(OUTER.west - 355, -1, 2);
  works(OUTER.west - 265, 1);

  // covers and drains in the road
  const cover = createMaterial({ color: 0x2b2d30, metalness: 0.75, roughness: 0.55 });
  for (let x = OUTER.west - 16; x > end + 14; x -= 23) {
    const at = (random() < 0.5 ? -1 : 1) * AVENUE_LANES[Math.floor(random() * 4)];
    builder.mesh(new THREE.CircleGeometry(0.45, 20).rotateX(-Math.PI / 2), cover, [x, 0.004 - DROP, z + at]).castShadow = false;
    for (const side of [-1, 1]) spot(x - 7, side).box([0.9, 0.008, 0.4], iron, 0, 0.002 - DROP, road - 0.35);
  }
}
