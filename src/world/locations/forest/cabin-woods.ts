import * as THREE from 'three';
import type { createRandom } from '../../shared/random';
import { groundHeight } from '../../shared/ground';
import { keepOutOfMirrors } from '../../shared/layers';
import { thins } from '../../shared/undergrowth';
import { createRandom as createOwnRandom } from '../../shared/random';
import { createWeeds } from './grass';
import { createDebris, createForestFloor, heightOn, withSpill, type Fallen } from './forest-floor';
import { barked, createBark, createNeedles, createTrunkShape, crown } from './pines';
import { createForestStones } from './stones';
import { createBushes } from './track';

/**
 * The woods pressing in on the cabin, so that no bare ground is left about it: leaf litter,
 * pines young and old, brush, grass, stones and fallen trunks. x and z are the middle of the
 * front wall.
 */
export function growWoods(parent: THREE.Object3D, front: number, z: number, random: ReturnType<typeof createRandom>, isTaken: (x: number, at: number) => boolean) {
  const up = (x: number, at: number) => groundHeight(x, z + at);
  /** The house and the way up to it are left clear. at: across from the middle of the house. */
  const isFree = (x: number, at: number, margin = 0) => !isTaken(x, at) && !(x > front - 1 && Math.abs(at) < 17 + margin) && !(x > front - 5 - margin && at < -5 && at > -12.5 - margin) && !(x > front - 8.5 - margin && x < front + 3 + margin && Math.abs(at) < 5.6 + margin) && !(x >= front + 2 && Math.abs(at) < 5.6 + margin);

  const [west, east] = [front - 40, front + 24];
  const ground = new THREE.PlaneGeometry(east - west, 58, 64, 58).rotateX(-Math.PI / 2).translate((west + east) / 2, 0, z);
  const points = ground.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const [x, at] = [points.getX(i), points.getZ(i) - z];
    // under the trail where it runs, a hair above the earth everywhere else
    points.setY(i, up(x, at) + 0.004);
  }
  ground.computeVertexNormals();
  // litter spilt over the edges of the sand of the yard, which reaches from 5 behind the front wall to 19
  // before it and 17 to either side, its corners rounded off
  const [back, fore] = [front - 5, front + 19];
  /** How wide the spill is, and how round the corners. */
  const [wide, round] = [0.9, 2.5];
  const corners = [[back, -17], [fore, -17], [fore, 17], [back, 17]].map(([x, at]) => new THREE.Vector2(x, at));
  const within = new THREE.Box2(corners[0].clone(), corners[2].clone()).expandByScalar(-(wide + round));
  const spill: [THREE.Vector2, THREE.Vector2][][] = [[]];
  // only the deck and the trail break it
  const isDeck = (p: THREE.Vector2) => p.x > fore - 0.01 && Math.abs(p.y) < 2.6;
  /**
   * The trail comes in over the north side alone, well short of the water. isTaken answers within 6.5 of it
   * and its sand reaches 4.4: the sand is where all that is 2.5 round about is taken, the strip lapping it a little.
   */
  const isWayIn = (p: THREE.Vector2) =>
    p.y < -16.99 && p.x < front + 10 && Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).every((turn) => isTaken(p.x + 2.5 * Math.cos(turn), p.y + 2.5 * Math.sin(turn)));
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % 4];
    const steps = Math.ceil(from.distanceTo(to) * 2);
    for (let k = 0; k <= steps; k++) {
      const outer = from.clone().lerp(to, k / steps);
      if (isDeck(outer) || isWayIn(outer)) {
        spill.push([]);
        continue;
      }
      const core = within.clampPoint(outer, new THREE.Vector2());
      const inner = outer.clone().sub(core).setLength(round).add(core);
      spill[spill.length - 1].push([inner, outer.clone().addScaledVector(outer.clone().sub(inner).normalize(), 0.05)]);
    }
  });
  const height = heightOn(ground);
  const floor = new THREE.Mesh(withSpill(ground, spill, z), createForestFloor());
  floor.receiveShadow = true;
  parent.add(floor);

  /** Spots on a shaken grid, so that nothing lines up and no gap is left. */
  const scatter = (step: number, keep: (x: number, at: number) => boolean) => {
    const spots: [number, number][] = [];
    for (let x = front - 34; x < front + 18; x += step) {
      for (let at = -27; at < 27; at += step) {
        const [px, pat] = [x + (random() - 0.5) * step * 0.9, at + (random() - 0.5) * step * 0.9];
        if (keep(px, pat)) spots.push([px, pat]);
      }
    }
    return spots;
  };
  const item = new THREE.Object3D();
  const tint = new THREE.Color();

  const pines = scatter(3, (x, at) => isFree(x, at, 2.2) && !(x > front + 2 && Math.abs(at) < 9.5));
  const trunks = new THREE.InstancedMesh(createTrunkShape(7), createBark(), pines.length);
  const needles = createNeedles();
  const crowns = [crown(31, 1.2), crown(47, 2.2)].map((shape) => new THREE.InstancedMesh(shape, needles, pines.length));
  crowns.forEach((mesh) => (mesh.count = 0));
  /** Where she walks under them: the yard, and along the way. */
  const isPassed = (x: number, at: number) =>
    (x > front - 17 && Math.abs(at) < 19) || [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dat]) => isTaken(x + dx, at + dat));
  pines.forEach(([x, at], i) => {
    // saplings among the old trees close the view between the trunks
    const size = random() < 0.4 ? 0.3 + random() * 0.25 : 0.75 + random() * 0.6;
    item.position.set(x, up(x, at) - 0.1, z + at);
    item.rotation.set(0, random() * Math.PI * 2, 0);
    item.scale.setScalar(size);
    item.updateMatrix();
    trunks.setMatrixAt(i, item.matrix);
    // a sapling's boughs reach nobody, however low
    const mesh = crowns[size > 0.6 && isPassed(x, at) ? 1 : 0];
    mesh.setMatrixAt(mesh.count, item.matrix);
    mesh.setColorAt(mesh.count++, tint.setScalar(0.45 + random() * 0.35));
  });
  parent.add(trunks, ...crowns);

  parent.add(createBushes(random, scatter(2.4, (x, at) => isFree(x, at, 0.6) && random() < 0.75).map(([x, at]) => [x, up(x, at) + 0.2, z + at, 0.45 + random() * 0.6]), 0.6));
  const grass = createWeeds(random, scatter(0.75, (x, at) => isFree(x, at)).map(([x, at]) => [x, up(x, at), z + at, 0.2 + random() * 0.45]));

  const stones = scatter(4.5, (x, at) => isFree(x, at) && random() < 0.6);
  const { mesh: rocks, coarse } = createForestStones(157, stones.length, (item, i) => {
    const [x, at] = stones[i];
    const size = 0.15 + random() ** 2 * 0.55;
    // sunk into the litter as it is drawn
    item.position.set(x, height(x, z + at) + size * 0.1, z + at);
    item.rotation.set((random() - 0.5) * 0.6, random() * 6, (random() - 0.5) * 0.6);
    item.scale.set(size * (1 + random() * 0.6), size * 0.65, size);
  });
  const logs = scatter(8, (x, at) => isFree(x, at, 1.5));
  // what has fallen about the house and round the yard, and drifted against trunks and logs, by numbers of
  // their own
  const chance = createOwnRandom(131);
  const fallenBits: Fallen[] = [];
  const lay = (x: number, at: number, heap = 1) => {
    const isYard = x > front - 5.5 && x < front + 19.5 && Math.abs(at) < 17.5;
    const isHouse = x > front - 7.8 && x < front + 3 && Math.abs(at) < 5;
    if (!isYard && !isHouse && !isTaken(x, at)) fallenBits.push([x, height(x, z + at) + 0.006, z + at, heap]);
  };
  // only where she comes near enough to see them
  for (const [x, at] of [...logs, ...pines.filter(([x, at]) => x > front - 15 && Math.abs(at) < 21)]) {
    const turn = chance() * Math.PI * 2;
    lay(x + Math.cos(turn) * 0.4, at + Math.sin(turn) * 0.4, 2.2);
  }
  for (let i = 0; i < 900 && fallenBits.length < 260; i++) lay(front - 20 + chance() * 42, (chance() - 0.5) * 44);
  parent.add(createDebris(fallenBits, 137));
  const fallen = new THREE.InstancedMesh(barked(new THREE.CylinderGeometry(0.17, 0.23, 3, 8), 0.2, 3).rotateZ(Math.PI / 2), createBark(), logs.length);
  logs.forEach(([x, at], i) => {
    item.position.set(x, up(x, at) + 0.18, z + at);
    item.rotation.set(0, random() * Math.PI, (random() - 0.5) * 0.16);
    item.scale.set(0.6 + random() * 0.7, 1, 1);
    item.updateMatrix();
    fallen.setMatrixAt(i, item.matrix);
  });
  thins(rocks, { least: 0.3, gone: 120, coarse });
  // behind the house and low on the ground: the lake never shows them
  for (const low of [grass, rocks, fallen]) keepOutOfMirrors(low);
  parent.add(grass, rocks, fallen);
}
