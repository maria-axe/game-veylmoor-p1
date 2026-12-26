import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Builder } from '../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import { board, paint } from './paint';

const WIDE = 3.4;
const DEEP = 2;
const TALL = 2.55;
/** Depth: the back wall, the counter's front, and how far the roof reaches over the pavement. */
const BACK = -DEEP / 2;
const COUNTER = 0.42;
const EAVES = DEEP / 2 + 0.55;

type Kit = ReturnType<typeof createKit>;
let kit: Kit | undefined;

/** A front page: the masthead, a picture and columns of print too small to read. */
function frontPage(name: string, headline: string, shade: string) {
  return paint(256, 340, (draw) => {
    draw.fillStyle = '#cfc9ba';
    draw.fillRect(0, 0, 256, 340);
    draw.fillStyle = '#17150f';
    draw.textAlign = 'center';
    draw.font = 'bold 30px "Times New Roman", serif';
    draw.fillText(name, 128, 34, 236);
    draw.fillRect(12, 44, 232, 2);
    draw.font = 'bold 25px "Times New Roman", serif';
    headline.split('\n').forEach((line, i) => draw.fillText(line, 128, 74 + i * 27, 236));
    const sky = draw.createLinearGradient(0, 112, 0, 212);
    sky.addColorStop(0, shade);
    sky.addColorStop(1, '#8f8a7e');
    draw.fillStyle = sky;
    draw.fillRect(12, 112, 150, 98);
    draw.fillStyle = '#2b2923';
    for (let x = 12; x < 162; x += 15) draw.fillRect(x, 210 - 18 - ((x * 37) % 46), 14, 18 + ((x * 37) % 46));
    draw.fillStyle = 'rgba(30,28,22,0.55)';
    for (const [x, from] of [[12, 222], [91, 222], [170, 112]]) for (let y = from; y < 328; y += 5) draw.fillRect(x, y, y % 45 < 5 ? 40 : 72, 2);
  });
}

function createKit() {
  const covers = new THREE.TextureLoader().load('textures/magazines.jpg');
  covers.colorSpace = THREE.SRGBColorSpace;
  covers.anisotropy = 8;
  const glossy = (map: THREE.Texture, glow: number, roughness = 0.35) =>
    new THREE.MeshStandardMaterial({ map, roughness, emissive: 0xffe2b8, emissiveMap: map, emissiveIntensity: glow });
  const cloth = paint(256, 64, (draw) => {
    for (let x = 0; x < 256; x += 32) {
      draw.fillStyle = x % 64 ? '#b9b2a0' : '#5c1512';
      draw.fillRect(x, 0, 32, 64);
    }
    for (let i = 0; i < 260; i++) {
      draw.fillStyle = `rgba(20,14,8,${(i % 7) * 0.02})`;
      draw.fillRect((i * 97) % 256, (i * 41) % 64, 2 + (i % 9), 3 + (i % 21));
    }
  });
  return {
    body: createPhotoMaterial('shutter', 1, 1, 0x3f6e58),
    frame: createMaterial({ color: 0x15291f, roughness: 0.45, metalness: 0.5 }),
    steel: createMaterial({ color: 0x7c8286, roughness: 0.35, metalness: 0.8 }),
    wood: createPhotoMaterial('floor', 1, 1, 0x9a7c5c),
    dim: createMaterial({ color: 0x3a3128, roughness: 0.95, emissive: 0x2a1a0c }),
    paper: createMaterial({ color: 0xa8a293, roughness: 0.95 }),
    // lit by the tube inside, or by the street alone
    inside: glossy(covers, 0.3),
    outside: glossy(covers, 0.13),
    cloth: createMaterial({ map: cloth, roughness: 0.95, side: THREE.DoubleSide }),
    tube: createMaterial({ color: 0x111111, emissive: 0xffe3b0, emissiveIntensity: 2.6 }),
    sign: glossy(board('NEWS  •  MAGAZINES  •  LOTTO', 1024, 128, '#14271d', '#f0dfae', '#a98d4c'), 0.75, 0.5),
    pages: [
      frontPage('The Veyl Herald', 'RAIN TO LAST\nALL WEEK', '#55585c'),
      frontPage('CITY POST', 'BRIDGE WORK\nDELAYED AGAIN', '#6b6257'),
      frontPage('Morning Ledger', 'HARBOR LIGHTS\nBACK ON', '#3d4349'),
    ].map((map) => glossy(map, 0.12, 0.95)),
    sweets: glossy(
      paint(256, 128, (draw) => {
        ['#b3261e', '#d9a21b', '#2f6d3a', '#2a4f9c', '#7b2f86', '#c9592a'].forEach((colour, i) => {
          for (let row = 0; row < 3; row++) {
            draw.fillStyle = colour;
            draw.fillRect(i * 43 + 2, row * 43 + 2, 38, 38);
            draw.fillStyle = 'rgba(255,255,255,0.75)';
            draw.fillRect(i * 43 + 7, row * 43 + 15, 28, 8);
          }
        });
      }),
      0.25,
    ),
  };
}

/**
 * A newsstand open to the pavement: one looks in over the counter to the racks at the back, and its
 * doors, folded out, carry more. x, z: its middle; turn: the way it looks.
 */
export function createNewsstand(builder: Builder, x: number, z: number, turn: number) {
  const { random } = builder;
  const { body, frame, steel, wood, dim, paper, inside, outside, cloth, tube, sign, pages, sweets } = (kit ??= createKit());
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (material: THREE.Material, geometry: THREE.BufferGeometry) => {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    parts.set(material, [...(parts.get(material) ?? []), plain]);
  };
  const box = (material: THREE.Material, w: number, h: number, d: number, at: [number, number, number], scale = 0) => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    if (scale) {
      // the picture at its true size, whatever the size of the board
      const { uv, normal } = geometry.attributes;
      for (let i = 0; i < uv.count; i++) {
        const [nx, ny] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i))];
        uv.setXY(i, uv.getX(i) * (nx > 0.5 ? d : w) * scale, uv.getY(i) * (ny > 0.5 ? d : h) * scale);
      }
    }
    put(material, geometry.translate(...at));
  };

  /** A magazine: a thin block with one of the sixteen covers. place sets it down where it belongs. */
  const magazine = (material: THREE.Material, w: number, place: (geometry: THREE.BufferGeometry) => void) => {
    const geometry = new THREE.BoxGeometry(w, w * 1.34, 0.012);
    const pick = Math.floor(random() * 16);
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((pick % 4) + uv.getX(i)) / 4, (3 - Math.floor(pick / 4) + uv.getY(i)) / 4);
    place(geometry);
    put(material, geometry);
  };
  /** A row standing on a ledge, leaning back, now and then one missing or askew. */
  const row = (material: THREE.Material, from: number, to: number, y: number, at: number, w: number, lean: number) => {
    for (let along = from + w / 2; along < to - w / 2 + 0.01; along += w * 1.08) {
      if (random() < 0.05) continue;
      const deep = random() < 0.5 ? 1 : 2;
      for (let k = 0; k < deep; k++) {
        magazine(material, w * (0.94 + random() * 0.06), (geometry) =>
          geometry.rotateZ((random() - 0.5) * 0.05).translate(k * 0.012, w * 0.67, -k * 0.016).rotateX(-lean).translate(along, y, at),
        );
      }
    }
  };

  // the shell: plinth, back, sides and the posts at the corners
  box(frame, WIDE + 0.1, 0.14, DEEP + 0.1, [0, 0.07, 0]);
  box(body, WIDE, TALL, 0.06, [0, TALL / 2, BACK + 0.03], 0.5);
  box(dim, WIDE - 0.12, TALL, 0.02, [0, TALL / 2, BACK + 0.07]);
  for (const side of [-1, 1]) {
    box(body, 0.06, TALL, DEEP - 0.1, [side * (WIDE / 2 - 0.03), TALL / 2, -0.05], 0.5);
    box(dim, 0.02, TALL, DEEP - 0.2, [side * (WIDE / 2 - 0.07), TALL / 2, -0.05]);
    for (const at of [BACK + 0.04, DEEP / 2 - 0.05]) box(frame, 0.1, TALL, 0.1, [side * (WIDE / 2 - 0.02), TALL / 2, at]);
  }
  // under the counter, and the counter itself with a steel lip
  box(body, WIDE - 0.14, 0.82, 0.05, [0, 0.53, COUNTER], 0.5);
  box(wood, WIDE - 0.1, 0.05, 0.62, [0, 0.965, COUNTER - 0.12], 0.6);
  box(steel, WIDE - 0.1, 0.055, 0.02, [0, 0.965, COUNTER + 0.2]);

  // racks at the back, one above the other, each on its ledge
  for (let i = 0; i < 4; i++) {
    const [y, at] = [1.0 + i * 0.37, BACK + 0.36 - i * 0.06];
    box(wood, WIDE - 0.2, 0.025, 0.12, [0, y, at], 0.6);
    box(steel, WIDE - 0.2, 0.05, 0.008, [0, y + 0.035, at + 0.06]);
    row(inside, -WIDE / 2 + 0.14, WIDE / 2 - 0.14, y + 0.015, at + 0.03, 0.235, 0.2);
  }
  // shelves along both side walls, seen slantwise from outside
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y = 1.12 + i * 0.42;
      box(wood, 0.16, 0.025, 0.9, [side * (WIDE / 2 - 0.16), y, -0.15], 0.6);
      for (let k = 0; k < 4; k++) {
        magazine(inside, 0.2, (geometry) => geometry.translate(0, 0.134, 0).rotateX(-0.12).rotateY((-side * Math.PI) / 2).translate(side * (WIDE / 2 - 0.14), y + 0.015, -0.5 + k * 0.225));
      }
    }
  }

  // two steps of papers leaning out below the counter
  for (const [y, at] of [[0.2, COUNTER + 0.42], [0.55, COUNTER + 0.22]]) {
    box(steel, WIDE - 0.2, 0.02, 0.2, [0, y, at]);
    box(steel, WIDE - 0.2, 0.07, 0.01, [0, y + 0.035, at + 0.1]);
    row(outside, -WIDE / 2 + 0.12, WIDE / 2 - 0.12, y + 0.012, at + 0.06, 0.25, 0.34);
  }

  // on the counter: piles of newspapers, a rack of sweets and the till
  [-1.32, -0.86, 0.86].forEach((along, i) => {
    const high = 0.07 + random() * 0.13;
    const askew = (random() - 0.5) * 0.16;
    const pile = (material: THREE.Material, geometry: THREE.BufferGeometry, y: number) => put(material, geometry.rotateY(askew).translate(along, y, COUNTER - 0.1));
    for (let y = 0; y < high; y += 0.017) pile(paper, new THREE.BoxGeometry(0.33 + random() * 0.012, 0.0145, 0.43 + random() * 0.012), 0.998 + y);
    pile(pages[i], new THREE.PlaneGeometry(0.33, 0.43).rotateX(-Math.PI / 2), 1.002 + Math.ceil(high / 0.017) * 0.017);
  });
  put(sweets, new THREE.BoxGeometry(0.62, 0.2, 0.2).rotateX(-0.35).translate(0.24, 1.1, COUNTER - 0.05));
  box(frame, 0.34, 0.16, 0.3, [-0.35, 1.07, COUNTER - 0.24]);
  put(steel, new THREE.BoxGeometry(0.3, 0.02, 0.16).rotateX(0.5).translate(-0.35, 1.19, COUNTER - 0.28));

  // a wire across the opening with the best ones clipped to it
  box(steel, WIDE - 0.2, 0.012, 0.012, [0, 2.2, DEEP / 2 - 0.12]);
  for (let along = -WIDE / 2 + 0.3; along < WIDE / 2 - 0.2; along += 0.31) {
    if (random() < 0.12) continue;
    magazine(inside, 0.22, (geometry) => geometry.translate(0, -0.15, 0).rotateX((random() - 0.5) * 0.12).rotateY((random() - 0.5) * 0.3).translate(along, 2.18, DEEP / 2 - 0.12));
    box(frame, 0.02, 0.05, 0.02, [along, 2.19, DEEP / 2 - 0.12]);
  }

  // the doors, folded back past the corners, hung with more
  for (const side of [-1, 1]) {
    const open = (geometry: THREE.BufferGeometry) => geometry.translate(side * 0.42, 0, 0).rotateY(-side * 0.5).translate(side * (WIDE / 2 + 0.03), 0, DEEP / 2 - 0.02);
    put(body, open(new THREE.BoxGeometry(0.82, 1.95, 0.05).translate(0, 1.15, 0)));
    for (const [w, h, dx, y] of [[0.86, 0.05, 0, 0.18], [0.86, 0.05, 0, 2.13], [0.05, 1.95, -0.41, 1.15], [0.05, 1.95, 0.41, 1.15]]) put(frame, open(new THREE.BoxGeometry(w, h, 0.07).translate(dx, y, 0)));
    for (let i = 0; i < 4; i++) {
      put(steel, open(new THREE.BoxGeometry(0.76, 0.05, 0.05).translate(0, 0.42 + i * 0.42, 0.05)));
      for (let k = 0; k < 3; k++) magazine(outside, 0.23, (geometry) => void open(geometry.translate(0, 0.155, 0).rotateX(-0.08).translate(-0.25 + k * 0.25, 0.42 + i * 0.42, 0.07)));
    }
  }

  // the roof, its gutter, the name over the front, and the box its shutter rolls up into
  box(frame, WIDE + 0.3, 0.09, DEEP + 0.35, [0, TALL + 0.05, 0.05]);
  box(body, WIDE + 0.1, 0.1, DEEP + 0.1, [0, TALL + 0.14, 0], 0.5);
  box(frame, WIDE + 0.06, 0.44, 0.08, [0, TALL + 0.32, DEEP / 2 + 0.08]);
  put(sign, new THREE.PlaneGeometry(WIDE - 0.06, 0.36).translate(0, TALL + 0.32, DEEP / 2 + 0.125));
  put(steel, new THREE.CylinderGeometry(0.11, 0.11, WIDE - 0.16, 12).rotateZ(Math.PI / 2).translate(0, TALL - 0.13, DEEP / 2 - 0.18));
  // the awning: a slope of old striped cloth with a scalloped edge, on two arms
  const slope = new THREE.PlaneGeometry(WIDE + 0.1, 1, 24, 6);
  const { position } = slope.attributes;
  for (let i = 0; i < position.count; i++) {
    const [along, share] = [position.getX(i), 0.5 - position.getY(i)];
    const hem = Math.max(0, share - 0.84) / 0.16;
    // it sags between the arms; the last strip hangs straight down
    const sag = Math.sin(share * Math.PI) * 0.05 * (1 - (along / (WIDE / 2)) ** 2);
    const out = Math.min(share / 0.84, 1) * (EAVES - DEEP / 2 + 0.28);
    position.setXYZ(i, along, TALL + 0.06 - out * 0.42 - sag - hem * (0.1 + 0.045 * Math.abs(Math.cos(along * 9))), DEEP / 2 + 0.12 + out);
  }
  slope.computeVertexNormals();
  put(cloth, slope);
  for (const side of [-1, 1]) put(frame, new THREE.BoxGeometry(0.03, 0.03, 0.86).rotateX(0.4).translate(side * (WIDE / 2 - 0.06), TALL - 0.14, DEEP / 2 + 0.5));
  // the tube under the roof
  box(steel, 1.5, 0.05, 0.12, [0, TALL - 0.03, -0.1]);
  box(tube, 1.4, 0.035, 0.05, [0, TALL - 0.07, -0.1]);

  const place = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
  for (const [material, geometries] of parts) {
    const mesh = builder.mesh(mergeGeometries(geometries).applyMatrix4(place), material, [0, 0, 0]);
    mesh.castShadow = false;
  }
  const front = new THREE.Vector3(0, 2.1, 0.35).applyMatrix4(place);
  builder.lights.add(0xffd7a0, 7, 6, [front.x, front.y, front.z]).fade = 4;
  builder.walls.add(builder.solid([WIDE + 0.2, TALL, DEEP + 0.4], [x, TALL / 2, z]).handle);
  // and the doors, each on its slant
  for (const side of [-1, 1]) {
    const middle = new THREE.Vector3(side * (WIDE / 2 + 0.4), 1.15, DEEP / 2 + 0.18).applyMatrix4(place);
    const door = builder.solid([0.86, 2, 0.12], [middle.x, middle.y, middle.z]);
    door.setRotation(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn - side * 0.5));
    builder.walls.add(door.handle);
  }
}
