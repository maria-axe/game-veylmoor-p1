import { penOf } from '../../../core/pen';
import * as THREE from 'three';
import type { Builder } from '../../shared/builder';
import { groundHeight } from '../../shared/ground';
import { createPhotoMaterial } from '../../shared/materials';
import { board } from '../outside/paint';
import { keepOutOfMirrors } from '../../shared/layers';
import { createRandom } from '../../shared/random';
import { thins } from '../../shared/undergrowth';
import { beside, type Sample } from '../outside/road';
import { createLawn, createWeeds } from './grass';
import { createDebris, type Fallen } from './forest-floor';
import { barked, createBark } from './pines';
import { createForestStones } from './stones';

/** The signs on the way, each at a share of it: words, the board and the ink. */
const SIGNS: [number, string, string, string][] = [
  [0.12, 'VEYLMOOR LAKE\nPRIVATE PROPERTY', '#4a321c', '#eadbb8'],
  [0.24, 'NO TRESPASSING', '#7a1f16', '#f2e6cf'],
  [0.37, 'SLOW\nNARROW TRAIL', '#a8861c', '#17120a'],
  [0.52, 'DEEP WATER\nNO SWIMMING', '#d9cfb4', '#701a12'],
  [0.68, 'NO HUNTING\nNO CAMPING', '#4a321c', '#eadbb8'],
  [0.84, 'VEYLMOOR CABIN\nAHEAD', '#4a321c', '#eadbb8'],
];

/**
 * What makes the way a trail through old woods: its signs, the grass about the ruts, and stones, stumps and fallen trunks along its sides.
 */
export function dressTrail(builder: Builder, group: THREE.Object3D, samples: Sample[], z: number, isOpen: (x: number, at: number) => boolean, isDry: (x: number, at: number) => boolean, surface: (x: number, z: number) => number) {
  const { random } = builder;
  const up = (x: number, at: number) => groundHeight(x, z + at);
  // the trail proper, past its mouth at the road
  const trail = samples.filter((sample) => sample.at >= 12);

  const wood = createPhotoMaterial('floor', 1, 1, 0x6e5a44);
  for (const [share, words, ground, ink] of SIGNS) {
    const sample = trail[Math.floor(share * (trail.length - 1))];
    // on the right hand of whoever comes, turned to meet them
    const spot = beside(sample, -5.6);
    const sign = builder.group([spot.x, up(spot.x, spot.y), z + spot.y], Math.atan2(sample.nz, -sample.nx) + 0.18, group);
    for (const side of [-0.75, 0.75]) builder.box([0.13, 2.2, 0.13], wood, [side, 1.1, -0.08], sign).castShadow = false;
    builder.box([1.9, 0.92, 0.07], wood, [0, 1.75, 0], sign).castShadow = false;
    const picture = board(words, 512, 240, ground, ink);
    // weathered: stains, scratches and a shot or two through it
    const paint = penOf(picture.image);
    for (let i = 0; i < 260; i++) {
      paint.fillStyle = `rgba(${30 + random() * 40}, ${22 + random() * 25}, 10, ${random() * 0.3})`;
      paint.fillRect(random() * 512, random() * 240, 2 + random() * 20, 1 + random() * 6);
    }
    for (let i = 0; i < 3; i++) {
      paint.fillStyle = '#0a0705';
      paint.beginPath();
      paint.arc(40 + random() * 430, 30 + random() * 180, 3 + random() * 4, 0, Math.PI * 2);
      paint.fill();
    }
    // a little light of its own, so that it can be read at night
    const face = new THREE.MeshStandardMaterial({ map: picture, emissive: 0xffffff, emissiveMap: picture, emissiveIntensity: 0.16, roughness: 0.9 });
    builder.mesh(new THREE.PlaneGeometry(1.8, 0.84), face, [0, 1.75, 0.045], sign).castShadow = false;
  }

  const tufts: [number, number, number, number][] = [];
  const stones: [number, number, number][] = [];
  const stumps: [number, number, number][] = [];
  const logs: [number, number, number][] = [];
  trail.forEach((sample, i) => {
    const near = (offset: number) => {
      const spot = beside(sample, offset);
      return [spot.x + (random() - 0.5) * 1.6, spot.y + (random() - 0.5) * 1.6] as const;
    };
    // grass down the middle and thick along both edges
    for (let k = 0; k < 9; k++) {
      const middle = k < 2;
      const spot = beside(sample, middle ? (random() - 0.5) * 0.7 : (random() < 0.5 ? -1 : 1) * (3.9 + random() * 2.6));
      const [x, at] = [spot.x + (random() - 0.5) * 2, spot.y + (random() - 0.5) * 2];
      if (isOpen(x, at)) tufts.push([x, up(x, at), z + at, middle ? 0.07 + random() * 0.09 : 0.2 + random() * 0.45]);
    }
    for (const side of [-1, 1]) {
      const [x, at] = near(side * (4.3 + random() * 2.2));
      if (isOpen(x, at)) stones.push([x, at, 0.08 + random() ** 3 * 0.45]);
      if (random() < 0.06) {
        const [sx, sat] = near(side * (6 + random()));
        if (isOpen(sx, sat)) stumps.push([sx, sat, 0.6 + random() * 0.7]);
      }
      if (random() < 0.05) {
        const [lx, lat] = near(side * (6.4 + random()));
        // lying along the way, give or take
        if (isOpen(lx, lat)) logs.push([lx, lat, Math.atan2(-sample.nx, -sample.nz) + (random() - 0.5) * 0.5 + (i % 2) * 0.1]);
      }
    }
  });
  // a closed lawn past the fences on both sides, torn and trodden low about the ruts, by numbers of its own
  const short = createRandom(223);
  const lawn: [number, number, number, number][] = [];
  for (const sample of trail) {
    for (let k = 0; k < 640; k++) {
      const offset = (short() - 0.5) * 15;
      // how near the wheels it is: none in the ruts themselves, little between and beside them
      const near = Math.abs(Math.abs(offset) - 1.05);
      if (near < 0.42 + short() * 0.25) continue;
      const isTrodden = Math.abs(offset) < 2.2;
      if (isTrodden && short() < 0.55) continue;
      const spot = beside(sample, offset);
      const along = (short() - 0.5) * 4.2;
      const [x, at] = [spot.x - sample.nz * along, spot.y + sample.nx * along];
      if (!isDry(x, at)) continue;
      lawn.push([x, surface(x, z + at) - 0.01, z + at, isTrodden ? 0.045 + short() * 0.04 : 0.1 + short() * 0.07]);
    }
  }
  const carpet = createLawn(short, lawn);
  keepOutOfMirrors(carpet);
  group.add(carpet);
  // twigs, cones and leaves along both sides, off the way, by numbers of their own
  const chance = createRandom(149);
  const bits: Fallen[] = [];
  for (const sample of trail) {
    for (const side of [-1, 1]) {
      const spot = beside(sample, side * (4.75 + chance() ** 1.5 * 2.5));
      const [x, at] = [spot.x + (chance() - 0.5) * 0.8, spot.y + (chance() - 0.5) * 0.8];
      // where the way bends, a spot beside one stretch may lie on another
      if (isOpen(x, at) && trail.every((other) => Math.hypot(other.x - x, other.at - at) > 4.7)) bits.push([x, surface(x, z + at) + 0.006, z + at]);
    }
  }
  group.add(createDebris(bits, 151, true));
  const grass = createWeeds(random, tufts);
  keepOutOfMirrors(grass);
  group.add(grass);
  // and thick grass over the bank between the fence and the water
  const bank: [number, number, number, number][] = [];
  for (const sample of trail) {
    for (let k = 0; k < 10; k++) {
      const spot = beside(sample, 5.4 + random() * 4.6);
      const [x, at] = [spot.x + (random() - 0.5) * 3, spot.y + (random() - 0.5) * 3];
      if (isOpen(x, at)) bank.push([x, up(x, at), z + at, 0.25 + random() ** 2 * 0.5]);
    }
  }
  group.add(createWeeds(random, bank));

  const item = new THREE.Object3D();
  const { mesh: rocks, coarse } = createForestStones(163, stones.length, (item, i) => {
    const [x, at, size] = stones[i];
    item.position.set(x, surface(x, z + at) + size * 0.1, z + at);
    item.rotation.set((random() - 0.5) * 0.6, random() * 6, (random() - 0.5) * 0.6);
    item.scale.set(size * (1 + random() * 0.6), size * 0.65, size);
  });
  const bark = createBark();
  const cut = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 1 });
  const stubs = new THREE.InstancedMesh(barked(new THREE.CylinderGeometry(0.22, 0.32, 0.55, 9), 0.27, 0.55), [bark, cut, bark], stumps.length);
  stumps.forEach(([x, at, size], i) => {
    item.position.set(x, up(x, at) + 0.22 * size, z + at);
    item.rotation.set((random() - 0.5) * 0.1, random() * 6, (random() - 0.5) * 0.1);
    item.scale.setScalar(size);
    item.updateMatrix();
    stubs.setMatrixAt(i, item.matrix);
  });
  const trunks = new THREE.InstancedMesh(barked(new THREE.CylinderGeometry(0.19, 0.26, 3.2, 9), 0.22, 3.2).rotateZ(Math.PI / 2), [bark, cut, cut], logs.length);
  logs.forEach(([x, at, turn], i) => {
    item.position.set(x, up(x, at) + 0.2, z + at);
    item.rotation.set(0, turn, (random() - 0.5) * 0.14);
    item.scale.set(0.6 + random() * 0.6, 1, 1);
    item.updateMatrix();
    trunks.setMatrixAt(i, item.matrix);
  });
  keepOutOfMirrors(thins(rocks, { least: 0.3, gone: 120, coarse }));
  group.add(rocks, stubs, trunks);
}
