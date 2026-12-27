import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { Kit, type Turn } from '../../../shared/kit';

/** The top of the counter. */
const TOP = 0.895;
/** The rack on it, from the middle of the room: the front and back of the counter's depth, and along it. */
const [FRONT, BACK, NEAR, FAR] = [4.86, 5.21, -4.93, -4.54];
/** The corner kept for the glass, nearest whoever stands at the sink: nothing rises round it but a low collar. */
const [CORNER_X, CORNER_Z] = [5.0, -4.79];
/** Where the middle of the tumbler rests (createGlass, upright). */
export const GLASS_SPOT = new THREE.Vector3(4.915, 0.957, -4.875);

/** A worn wire rack over its drip tray: plates in their slots, a mug upside down, cutlery, and a glass left to dry. */
export function createDishRack(builder: Builder) {
  const kit = new Kit(builder.random);
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.38, envMapIntensity: 4 });
  const glazed = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, envMapIntensity: 2 });
  const [wire, dull] = [0xaeb0ac, 0x77756e];
  const [middle, along] = [(FRONT + BACK) / 2, (NEAR + FAR) / 2];

  /** A length of wire from one place to another. */
  const bar = (from: [number, number, number], to: [number, number, number], radius = 0.0032) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a);
    const shape = new THREE.CylinderGeometry(radius, radius, way.length(), 5);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
    const half = a.add(b).multiplyScalar(0.5);
    kit.add(steel, shape, half.x, half.y, half.z, [0, 0, 0], wire);
  };

  // the tray and its lip
  kit.box(steel, [BACK - FRONT, 0.006, FAR - NEAR], middle, TOP + 0.005, along, dull);
  for (const x of [FRONT, BACK]) kit.box(steel, [0.006, 0.016, FAR - NEAR + 0.006], x, TOP + 0.012, along, dull);
  for (const z of [NEAR, FAR]) kit.box(steel, [BACK - FRONT, 0.016, 0.006], middle, TOP + 0.012, z, dull);
  // the rail round the top, stepping in from the glass, on its posts
  const rail: [number, number][] = [[CORNER_X, NEAR], [BACK, NEAR], [BACK, FAR], [FRONT, FAR], [FRONT, CORNER_Z], [CORNER_X, CORNER_Z]];
  const high = TOP + 0.085;
  rail.forEach(([x, z], i) => {
    const [nx, nz] = rail[(i + 1) % rail.length];
    bar([x, high, z], [nx, high, nz], 0.004);
    bar([x, TOP + 0.008, z], [x, high, z]);
  });
  // the hoops the plates stand between
  for (const z of [-4.74, -4.7, -4.66, -4.62]) {
    for (const x of [4.965, 5.095]) {
      for (const side of [-0.014, 0.014]) bar([x + side, TOP + 0.008, z], [x + side, TOP + 0.055, z], 0.0026);
      bar([x - 0.014, TOP + 0.055, z], [x + 0.014, TOP + 0.055, z], 0.0026);
    }
  }
  // three plates, none quite upright
  const plate = [[0, 0], [0.072, 0.001], [0.108, 0.017], [0.11, 0.021], [0.104, 0.022], [0.07, 0.008], [0, 0.007]].map(([r, y]) => new THREE.Vector2(r, y));
  [-4.73, -4.69, -4.65].forEach((z, i) => {
    const turn: Turn = [Math.PI / 2 + 0.05 + i * 0.035, 0, 0];
    kit.add(glazed, new THREE.LatheGeometry(plate, 28), 5.03, TOP + 0.122 - i * 0.002, z, turn, i === 1 ? 0xb8b2a0 : 0xd6d0c0);
  });
  // a mug on its mouth
  kit.add(glazed, new THREE.LatheGeometry([[0.041, 0], [0.042, 0.088], [0.036, 0.096], [0, 0.096]].map(([r, y]) => new THREE.Vector2(r, y)), 24), 4.93, TOP + 0.008, -4.588, [0, 0, 0], 0x51685c);
  kit.add(glazed, new THREE.TorusGeometry(0.025, 0.0065, 8, 14, Math.PI), 4.93 - 0.041, TOP + 0.058, -4.588, [0, 0, Math.PI / 2], 0x51685c);
  // the cutlery in its holder
  const [cx, cz] = [5.165, -4.585];
  kit.add(steel, new THREE.CylinderGeometry(0.037, 0.034, 0.1, 14, 1, true), cx, TOP + 0.058, cz, [0, 0, 0], dull);
  kit.add(steel, new THREE.TorusGeometry(0.037, 0.0035, 6, 18), cx, TOP + 0.108, cz, [Math.PI / 2, 0, 0], wire);
  for (const [dx, dz, tall, lean] of [[-0.016, 0.006, 0.185, 0.09], [0.012, -0.014, 0.17, -0.11], [0.014, 0.013, 0.2, -0.05], [-0.006, -0.012, 0.16, 0.14]]) {
    const [x, y, z] = [cx + dx, TOP + tall, cz + dz];
    bar([x + lean * 0.08, TOP + 0.012, z], [x - lean * 0.08, y, z], 0.004);
    kit.add(steel, new THREE.SphereGeometry(0.013, 8, 6).scale(0.8, 1.6, 0.3), x - lean * 0.08, y + 0.012, z, [0, dx * 60, -lean], wire);
  }
  // the slot for the glass: a collar of wire on the tray
  kit.add(steel, new THREE.TorusGeometry(0.037, 0.003, 6, 24), GLASS_SPOT.x, TOP + 0.012, GLASS_SPOT.z, [Math.PI / 2, 0, 0], wire);
  kit.build(builder.group([0, 0, 0]));
}
