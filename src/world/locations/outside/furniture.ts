import * as THREE from 'three';
import { groundHeight } from '../../shared/ground';
import { createMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';
import { bendLamps } from './avenue-bend';
import { AVENUE, BLOCK, CROSSINGS, OUTER, ROAD, ROADS_X, ROADS_Z, SECOND, SIDEWALK } from './layout';
import { board, paint } from './paint';

const NAMES_X = ['HARBOR ST', 'VEYL ST', 'MILL ST'];
const NAMES_Z = ['MOOR AVE', 'ALDER AVE'];

function buildLamps(builder: Builder, z: number) {
  const iron = createMaterial({ color: 0x23262a, metalness: 0.7, roughness: 0.45 });
  const glow = createMaterial({ color: 0xfff0d8, emissive: 0xffc27a, emissiveIntensity: 2.4 });
  // the pool of light on the ground, for the lamps too far to have a real light
  const fade = paint(128, 128, (draw) => {
    const spread = draw.createRadialGradient(64, 64, 4, 64, 64, 64);
    spread.addColorStop(0, 'rgba(255,184,110,0.55)');
    spread.addColorStop(1, 'rgba(255,184,110,0)');
    draw.fillStyle = spread;
    draw.fillRect(0, 0, 128, 128);
  });
  const pool = new THREE.MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

  /** dx, dz: the direction of the arm, towards the road. */
  const lamp = (x: number, at: number, dx: number, dz: number) => {
    builder.cylinder(0.06, 0.1, 5, iron, [x, 2.5, z + at]).castShadow = false;
    builder.box([dx ? 1.1 : 0.08, 0.08, dz ? 1.1 : 0.08], iron, [x + dx * 0.55, 4.96, z + at + dz * 0.55]).castShadow = false;
    const head: Vec3 = [x + dx * 1.1, 4.9, z + at + dz * 1.1];
    builder.box([0.42, 0.14, 0.3], iron, head).castShadow = false;
    builder.box([0.3, 0.05, 0.2], glow, [head[0], 4.81, head[2]]).castShadow = false;
    builder.walls.add(builder.solid([0.24, 3, 0.24], [x, 1.5, z + at]).handle);
    // she drives past these: each comes up and dies down over a long stretch, never blinking
    builder.lights.add(0xffc58a, 30, 15, [head[0], 4.6, head[2]]).fade = 10;
    // it lies on the road as on the pavement, over the edge between them
    const patch = new THREE.PlaneGeometry(7, 7, 20, 20).rotateX(-Math.PI / 2).translate(head[0], 0, head[2]);
    const { position } = patch.attributes;
    for (let i = 0; i < position.count; i++) position.setY(i, 0.035 + groundHeight(position.getX(i), position.getZ(i)));
    builder.mesh(patch, pool, [0, 0, 0]).castShadow = false;
  };
  const curb = SIDEWALK - 0.4;
  const { half } = BLOCK;
  for (const block of [BLOCK, SECOND]) {
    for (const at of [-8, 8]) {
      lamp(block.west - curb, at, -1, 0);
      lamp(block.east + curb, at, 1, 0);
    }
    const middle = (block.west + block.east) / 2;
    lamp(middle, -half - curb, 0, -1);
    lamp(middle, half + curb, 0, 1);
  }
  // none on the west side: the avenue opens there
  for (const at of [-9, 9]) lamp(OUTER.east - curb, at, -1, 0);
  // down both sides of the avenue, and over its far end
  for (let x = OUTER.west - 12; x > AVENUE.end + 6; x -= 24) {
    if (x < AVENUE.station.from || x > AVENUE.station.to) lamp(x, -AVENUE.road - 0.6, 0, 1);
    lamp(x - 12, AVENUE.road + 0.6, 0, -1);
  }
  for (const [x, at, dx, dz] of bendLamps()) lamp(x, at, dx, dz);
  for (const x of [-42, -26, -4, 12]) {
    lamp(x, -OUTER.half + curb, 0, 1);
    lamp(x, OUTER.half - curb, 0, -1);
  }
}

/** A board on a post; it faces the way turn says, and reads from the back too. */
function post(builder: Builder, material: THREE.Material, size: [number, number], x: number, y: number, z: number, turn: number) {
  for (const back of [0, Math.PI]) builder.mesh(new THREE.PlaneGeometry(...size), material, [x, y, z], builder.scene).rotation.y = turn + back;
}

function buildSigns(builder: Builder, z: number) {
  const pole = createMaterial({ color: 0x6c7176, metalness: 0.7, roughness: 0.4 });
  const sign = (texture: THREE.Texture) => new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.22 });
  const stand = (x: number, at: number, height: number) => {
    builder.cylinder(0.04, 0.04, height, pole, [x, height / 2, z + at]).castShadow = false;
    builder.walls.add(builder.solid([0.1, 2, 0.1], [x, 1, z + at]).handle);
  };

  // green blades with the names of the two streets, at every corner of the outer ring
  CROSSINGS.forEach((crossing) => {
    const side = crossing.z < 0 ? -1 : 1;
    const [x, at] = [crossing.x + ROAD / 2 + 0.7, crossing.z + side * (ROAD / 2 + 0.7)];
    stand(x, at, 3.1);
    const i = ROADS_X.indexOf(crossing.x);
    const j = ROADS_Z.indexOf(crossing.z);
    post(builder, sign(board(NAMES_X[i], 384, 80, '#0f5a34', '#ffffff')), [1.15, 0.24], x, 3.2, z + at, Math.PI / 2);
    post(builder, sign(board(NAMES_Z[j], 384, 80, '#0f5a34', '#ffffff')), [1.15, 0.24], x, 2.94, z + at, 0);
  });

  const speed = sign(board('SPEED\nLIMIT\n30', 192, 256, '#f2f2ee', '#111111'));
  const parking = sign(board('NO\nPARKING\nANY TIME', 192, 256, '#f2f2ee', '#a11212'));
  const plate = (material: THREE.Material, x: number, at: number, turn: number) => {
    stand(x, at, 2.4);
    post(builder, material, [0.52, 0.7], x, 2.45, z + at, turn);
  };
  plate(speed, BLOCK.west - SIDEWALK + 0.3, -11, 0);
  plate(speed, SECOND.east + SIDEWALK - 0.3, 11, 0);
  plate(speed, -30, -OUTER.half + SIDEWALK - 0.3, Math.PI / 2);
  plate(parking, BLOCK.west - 0.5, 4.2, -Math.PI / 2);
  plate(parking, BLOCK.west - 0.5, -4.2, -Math.PI / 2);
  plate(parking, 6, BLOCK.half + SIDEWALK - 0.3, 0);
}

/** Hydrants, bins and benches along the pavements. */
function buildSmallThings(builder: Builder, z: number) {
  const red = createMaterial({ color: 0x8e1a14, roughness: 0.5, metalness: 0.3 });
  const green = createMaterial({ color: 0x1e3b2c, roughness: 0.6, metalness: 0.4 });
  const wood = createMaterial({ color: 0x5a3a1e, roughness: 0.75 });
  const hydrant = (x: number, at: number) => {
    builder.cylinder(0.13, 0.16, 0.6, red, [x, 0.33, z + at]);
    builder.cylinder(0.05, 0.14, 0.14, red, [x, 0.7, z + at]);
    builder.cylinder(0.07, 0.07, 0.42, red, [x, 0.45, z + at]).rotation.z = Math.PI / 2;
    builder.solid([0.36, 0.8, 0.36], [x, 0.4, z + at]);
  };
  const bin = (x: number, at: number) => {
    builder.cylinder(0.3, 0.26, 0.9, green, [x, 0.47, z + at]);
    builder.cylinder(0.33, 0.33, 0.07, builder.steel, [x, 0.95, z + at]);
    builder.solid([0.6, 1, 0.6], [x, 0.5, z + at]);
  };
  const bench = (x: number, at: number, turn: number) => {
    const group = builder.group([x, 0, z + at], turn);
    builder.box([1.7, 0.07, 0.45], wood, [0, 0.47, 0], group);
    builder.box([1.7, 0.4, 0.06], wood, [0, 0.82, -0.22], group);
    for (const side of [-0.72, 0.72]) builder.box([0.07, 0.47, 0.42], builder.steel, [side, 0.23, 0], group);
    builder.solid(turn % Math.PI ? [0.5, 0.9, 1.7] : [1.7, 0.9, 0.5], [x, 0.45, z + at]);
  };
  hydrant(BLOCK.west - 2, -5.5);
  hydrant(SECOND.east + 2, 4);
  hydrant(-35, OUTER.half - 2);
  for (const [x, at] of [[BLOCK.west - 0.45, 5.6], [SECOND.east + 0.45, -6], [SECOND.west - 0.45, 3], [BLOCK.east + 0.45, -4], [0, -BLOCK.half - 0.45]]) bin(x, at);
  bench(SECOND.east + 0.6, 2, Math.PI / 2);
  bench(SECOND.east + 2.4, BLOCK.half + 0.6, 0);
}

export function furnish(builder: Builder, z: number) {
  buildLamps(builder, z);
  buildSigns(builder, z);
  buildSmallThings(builder, z);
}
