import * as THREE from 'three';
import type { createRandom } from '../../shared/random';
import { createMaterial } from '../../shared/materials';
import { groundHeight } from '../../shared/ground';
import { paint } from '../outside/paint';
import { createBark, createBushes, createNeedles, createWeeds, crown } from './track';

/** Fallen leaves and twigs on black earth, the floor of these woods. */
export function createLitter(random: ReturnType<typeof createRandom>) {
  const litter = paint(512, 512, (draw) => {
    draw.fillStyle = '#1d180f';
    draw.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      const [x, y, turn] = [random() * 512, random() * 512, random() * Math.PI];
      draw.strokeStyle = `hsl(${22 + random() * 60}, ${22 + random() * 30}%, ${9 + random() * 22}%)`;
      draw.lineWidth = 1 + random() * 3;
      draw.beginPath();
      draw.moveTo(x, y);
      draw.lineTo(x + Math.cos(turn) * (4 + random() * 14), y + Math.sin(turn) * (4 + random() * 14));
      draw.stroke();
    }
  });
  litter.wrapS = litter.wrapT = THREE.RepeatWrapping;
  return litter;
}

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
    ground.attributes.uv.setXY(i, x * 0.28, -at * 0.28);
  }
  ground.computeVertexNormals();
  const floor = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ map: createLitter(random), roughness: 1 }));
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
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.24, 9.4, 7).translate(0, 4.7, 0), createBark(random), pines.length);
  const needles = createNeedles(random);
  const crowns = [crown(random), crown(random)].map((shape) => new THREE.InstancedMesh(shape, needles, Math.ceil(pines.length / 2)));
  crowns.forEach((mesh) => (mesh.count = 0));
  pines.forEach(([x, at], i) => {
    // saplings among the old trees close the view between the trunks
    const size = random() < 0.4 ? 0.3 + random() * 0.25 : 0.75 + random() * 0.6;
    item.position.set(x, up(x, at) - 0.1, z + at);
    item.rotation.set(0, random() * Math.PI * 2, 0);
    item.scale.setScalar(size);
    item.updateMatrix();
    trunks.setMatrixAt(i, item.matrix);
    const mesh = crowns[i % 2];
    mesh.setMatrixAt(mesh.count, item.matrix);
    mesh.setColorAt(mesh.count++, tint.setScalar(0.45 + random() * 0.35));
  });
  parent.add(trunks, ...crowns);

  parent.add(createBushes(random, scatter(2.4, (x, at) => isFree(x, at, 0.6) && random() < 0.75).map(([x, at]) => [x, up(x, at) + 0.2, z + at, 0.45 + random() * 0.6]), 0.6));
  parent.add(createWeeds(random, scatter(0.75, (x, at) => isFree(x, at)).map(([x, at]) => [x, up(x, at), z + at, 0.2 + random() * 0.45])));

  const stones = scatter(4.5, (x, at) => isFree(x, at) && random() < 0.6);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), createMaterial({ color: 0x4d5048, roughness: 1, flatShading: true }), stones.length);
  stones.forEach(([x, at], i) => {
    const size = 0.15 + random() ** 2 * 0.55;
    item.position.set(x, up(x, at) + size * 0.2, z + at);
    item.rotation.set(random(), random() * 6, random());
    item.scale.set(size * (1 + random() * 0.6), size * 0.6, size);
    item.updateMatrix();
    rocks.setMatrixAt(i, item.matrix);
  });
  const logs = scatter(8, (x, at) => isFree(x, at, 1.5));
  const fallen = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.23, 3, 8).rotateZ(Math.PI / 2), createBark(random), logs.length);
  logs.forEach(([x, at], i) => {
    item.position.set(x, up(x, at) + 0.18, z + at);
    item.rotation.set(0, random() * Math.PI, (random() - 0.5) * 0.16);
    item.scale.set(0.6 + random() * 0.7, 1, 1);
    item.updateMatrix();
    fallen.setMatrixAt(i, item.matrix);
  });
  parent.add(rocks, fallen);
}
