import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeight } from '../../shared/ground';
import { createMaterial } from '../../shared/materials';
import { paint } from '../outside/paint';
import { sway } from '../../shared/sway';
import { beside, ribbon, type Sample } from '../outside/road';

type Random = () => number;

const tiled = (texture: THREE.Texture, u = 1, v = 1) => {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(u, v);
  return texture;
};

let sand: THREE.MeshStandardMaterial | undefined;

/**
 * Sandy earth strewn with small stones, four metres to the picture. One for everywhere, and laid
 * by where it is on the ground, so that pieces meet without a seam.
 */
export function createSand(random: Random) {
  if (sand) return sand;
  const picture = paint(512, 512, (draw) => {
    draw.fillStyle = '#8a7453';
    draw.fillRect(0, 0, 512, 512);
    // grain, then stones with their shadow, each drawn again across the edges so no seam shows
    for (let i = 0; i < 16000; i++) {
      draw.fillStyle = `hsl(${32 + random() * 10}, ${22 + random() * 18}%, ${26 + random() * 36}%)`;
      draw.fillRect(random() * 512, random() * 512, 1 + random() * 2.5, 1 + random() * 2.5);
    }
    for (let i = 0; i < 520; i++) {
      const [x, y, r, turn] = [random() * 512, random() * 512, 2 + random() ** 3 * 9, random() * 3];
      const light = 34 + random() * 34;
      for (const [dx, dy] of [[0, 0], [-512, 0], [512, 0], [0, -512], [0, 512]]) {
        for (const [shift, color] of [[2, 'rgba(30, 20, 10, 0.5)'], [0, `hsl(34, ${8 + (i % 5) * 4}%, ${light}%)`]] as const) {
          draw.fillStyle = color;
          draw.beginPath();
          draw.ellipse(x + dx + shift, y + dy + shift, r, r * 0.7, turn, 0, Math.PI * 2);
          draw.fill();
        }
      }
    }
  });
  return (sand = new THREE.MeshStandardMaterial({ map: tiled(picture), roughness: 1 }));
}

/** Furrowed bark. */
export function createBark(random: Random) {
  const picture = paint(128, 256, (draw) => {
    draw.fillStyle = '#4a382a';
    draw.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 700; i++) {
      draw.fillStyle = `hsl(${24 + random() * 14}, ${18 + random() * 16}%, ${8 + random() * 30}%)`;
      draw.fillRect(random() * 128, random() * 256, 2 + random() * 4, 6 + random() * 30);
    }
  });
  return new THREE.MeshStandardMaterial({ map: tiled(picture, 2, 4), roughness: 1 });
}

/** A bough seen from above: a twig, its side twigs and thousands of needles. */
export function createNeedles(random: Random) {
  const picture = paint(512, 256, (draw) => {
    const stroke = (x0: number, y0: number, x1: number, y1: number, color: string, width: number) => {
      draw.strokeStyle = color;
      draw.lineWidth = width;
      draw.beginPath();
      draw.moveTo(x0, y0);
      draw.lineTo(x1, y1);
      draw.stroke();
    };
    const needles = (x0: number, y0: number, x1: number, y1: number) => {
      for (let i = 0; i < 70; i++) {
        const along = random();
        const [x, y] = [x0 + (x1 - x0) * along, y0 + (y1 - y0) * along];
        stroke(x, y, x + 6 + random() * 14, y + (random() - 0.5) * 34, `hsl(${95 + random() * 45}, ${25 + random() * 25}%, ${12 + random() * 20}%)`, 1.6);
      }
    };
    for (let x = 20; x < 450; x += 34) {
      for (const side of [-1, 1]) {
        const reach = (1 - x / 620) * (70 + random() * 45);
        stroke(x, 128, x + reach * 0.7, 128 + side * reach, '#3a2a1c', 3);
        needles(x, 128, x + reach * 0.7, 128 + side * reach);
      }
    }
    stroke(0, 128, 490, 128, '#3a2a1c', 7);
    needles(0, 128, 490, 128);
  });
  return sway(new THREE.MeshLambertMaterial({ map: picture, alphaTest: 0.4, side: THREE.DoubleSide }), 0.11, 'clamp(length(position.xz) * 0.5, 0.0, 1.0)');
}

/** The boughs of one pine, tier over tier, shorter towards the top. */
export function crown(random: Random) {
  const boughs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const share = i / 46;
    const height = 1.8 + share * 7.4;
    const length = (1 - share) * 2.3 + 0.5;
    const [turn, droop] = [i * 2.4 + random(), 0.2 + random() * 0.35];
    // one flat and one upright, so it has body from any side
    for (const lay of [-Math.PI / 2, -0.35]) {
      boughs.push(new THREE.PlaneGeometry(length, length * 0.6).rotateX(lay).translate(length / 2, 0, 0).rotateZ(-droop).rotateY(turn).translate(0, height, 0));
    }
  }
  return mergeGeometries(boughs);
}

/**
 * Where it leaves the asphalt: wide, with rounded corners and a ragged edge, in the same sand
 * so that no join shows.
 */
function mouth(x: number, z: number, material: THREE.Material, random: Random) {
  const [from, to, across] = [6.4, 11.6, 48];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const rows = 8;
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i <= across; i++) {
      // the outer edge wavers gently, as sand spread by wheels does
      const at = from + ((to - from) * row) / rows + (row ? 0 : Math.sin(i * 0.55) * 0.16 + Math.sin(i * 1.7) * 0.07 + (random() - 0.5) * 0.08);
      const half = 4.4 + 5.6 * Math.max(0, 1 - (at - from) / (to - from)) ** 2;
      const px = x + ((i / across) * 2 - 1) * half;
      position.push(px, 0.012, z + at);
      uv.push(px * 0.25, -(z + at) * 0.25);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < across; i++) {
      const a = row * (across + 1) + i;
      const b = a + across + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** The dirt road up to the cabin: sand, loose stones, a rail fence and tall pines on both sides. */
export function buildTrack(parent: THREE.Object3D, samples: Sample[], z: number, random: Random, isOpen: (x: number, at: number) => boolean, isYard: (x: number, at: number) => boolean) {
  const up = (x: number, at: number) => groundHeight(x, z + at);
  const sand = createSand(random);
  ribbon(samples.filter((sample) => sample.at >= 10), -4.4, 4.4, 0.008, z, sand, parent, 0.25, false, up);
  parent.add(mouth(samples[0].x, z, sand, random));
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, at: number) => {
    item.position.set(x, y + up(x, at), z + at);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
  };

  const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), createMaterial({ color: 0x9b9080, roughness: 1 }), 700);
  const beyond = samples.filter((sample) => sample.at >= 8);
  for (let i = 0; i < pebbles.count; i++) {
    const sample = beyond[Math.floor(random() * beyond.length)];
    // more of them thrown to the edges than left where wheels pass
    const offset = (random() < 0.5 ? -1 : 1) * (4.4 - random() ** 2 * 4.4);
    const spot = beside(sample, offset);
    const size = 0.025 + random() ** 3 * 0.09;
    item.scale.set(size * (1 + random()), size * 0.7, size * (1 + random()));
    item.rotation.set(random(), random() * Math.PI, random());
    put(pebbles, i, spot.x + random() - 0.5, size * 0.3, spot.y + random() - 0.5);
    pebbles.setColorAt(i, tint.setScalar(0.45 + random() * 0.55));
  }
  // grit carried out onto the asphalt by everything that ever turned in here
  const grit = new THREE.InstancedMesh(pebbles.geometry, pebbles.material, 260);
  for (let i = 0; i < grit.count; i++) {
    const at = 6.4 - random() ** 2 * 2.6;
    const x = samples[0].x + (random() - 0.5) * 2 * (6 + (at - 3.5) * 1.1);
    const size = 0.012 + random() ** 3 * 0.04;
    item.scale.set(size * 1.6, size * 0.6, size * 1.6);
    item.rotation.set(random(), random() * Math.PI, random());
    put(grit, i, x, 0, at);
    grit.setColorAt(i, tint.setScalar(0.2 + random() * 0.25));
  }
  parent.add(grit);
  item.scale.setScalar(1);
  item.rotation.set(0, 0, 0);

  // a fence of posts and two rails
  const wood = createMaterial({ color: 0x4a3320, roughness: 0.95 });
  const sides = [-5, 5].map((offset) => beyond.map((sample) => beside(sample, offset)));
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), wood, beyond.length * 2);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.11, 1), wood, (beyond.length - 1) * 4);
  // no fence across the yard of the cabin: there the posts are sunk out of sight
  sides.flat().forEach((spot, i) => put(posts, i, spot.x, isYard(spot.x, spot.y) ? -9 : 0.55, spot.y));
  let rail = 0;
  for (const side of sides) {
    for (let i = 1; i < side.length; i++) {
      if ([side[i - 1], side[i]].some((spot) => isYard(spot.x, spot.y))) continue;
      for (const height of [0.5, 0.92]) {
        const [a, b] = [side[i - 1], side[i]].map((spot) => new THREE.Vector3(spot.x, height + up(spot.x, spot.y), z + spot.y));
        item.position.copy(a).add(b).multiplyScalar(0.5);
        item.lookAt(b);
        item.scale.set(1, 1, a.distanceTo(b) + 0.05);
        item.updateMatrix();
        rails.setMatrixAt(rail++, item.matrix);
      }
    }
  }
  item.scale.setScalar(1);
  item.rotation.set(0, 0, 0);

  // pines standing close behind the fence, two rows deep
  const spots: [number, number][] = [];
  beyond.forEach((sample, i) => {
    if (i % 2) return;
    for (const offset of [-8.2, -12, 8.2, 12]) {
      const spot = beside(sample, offset + (random() - 0.5) * 1.6);
      const [x, at] = [spot.x + (random() - 0.5) * 2, spot.y + (random() - 0.5) * 2];
      if (isOpen(x, at)) spots.push([x, at]);
    }
  });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.24, 9.4, 8).translate(0, 4.7, 0), createBark(random), spots.length);
  const needles = createNeedles(random);
  const crowns = [crown(random), crown(random)].map((shape) => new THREE.InstancedMesh(shape, needles, Math.ceil(spots.length / 2)));
  crowns.forEach((mesh) => (mesh.count = 0));
  spots.forEach(([x, at], i) => {
    item.rotation.y = random() * Math.PI * 2;
    item.scale.setScalar(0.75 + random() * 0.5);
    put(trunks, i, x, -0.1, at);
    const mesh = crowns[i % 2];
    mesh.setMatrixAt(mesh.count, item.matrix);
    mesh.setColorAt(mesh.count++, tint.setScalar(0.65 + random() * 0.35));
  });
  // low brush along the outside of the fence, so that no bare dark ground shows behind it
  const brush: [number, number, number, number][] = [];
  beyond.forEach((sample, i) => {
    if (i % 2 || sample.at < 13) return;
    for (const offset of [-6.2, 6.2]) {
      const spot = beside(sample, offset + (random() - 0.5) * 0.6);
      if (!isYard(spot.x, spot.y)) brush.push([spot.x, up(spot.x, spot.y) + 0.25, z + spot.y, 0.6 + random() * 0.35]);
    }
  });
  rails.count = rail;
  parent.add(createBushes(random, brush), pebbles, posts, rails, trunks, ...crowns);
}

/** Leafy clumps, each as [x, y, z, radius]: hundreds of small cards of leaves, drawn at once. */
export function createBushes(random: Random, clumps: [number, number, number, number][], shade = 1) {
  const leaves = paint(128, 128, (draw) => {
    for (let i = 0; i < 90; i++) {
      const [turn, far] = [random() * Math.PI * 2, random() ** 0.6 * 52];
      draw.fillStyle = `hsl(${80 + random() * 45}, ${30 + random() * 25}%, ${16 + random() * 24}%)`;
      draw.beginPath();
      draw.ellipse(64 + Math.cos(turn) * far, 64 + Math.sin(turn) * far, 9, 4.5, random() * 3, 0, Math.PI * 2);
      draw.fill();
    }
  });
  const each = 90;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), sway(new THREE.MeshLambertMaterial({ map: leaves, alphaTest: 0.45, side: THREE.DoubleSide }), 0.09), clumps.length * each);
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  clumps.forEach(([x, y, z, radius], c) => {
    for (let i = 0; i < each; i++) {
      const spread = () => (random() - 0.5) * 2 * radius * 0.8;
      item.position.set(x + spread(), Math.max(0.1, y + spread() * 0.7), z + spread());
      item.rotation.set(random() * 3, random() * 6, random() * 3);
      item.scale.setScalar(radius * (0.35 + random() * 0.3));
      item.updateMatrix();
      mesh.setMatrixAt(c * each + i, item.matrix);
      // some of the leaves gone brown
      const dry = random() < 1 - shade;
      mesh.setColorAt(c * each + i, tint.setRGB(dry ? 1.3 : 1, dry ? 0.7 : 1, dry ? 0.5 : 1).multiplyScalar((0.6 + random() * 0.4) * shade));
    }
  });
  return mesh;
}

/** Tufts of dry grass, one at each of the spots [x, y, z, height]. */
export function createWeeds(random: Random, spots: [number, number, number, number][]) {
  const blades = paint(128, 128, (draw) => {
    for (let i = 0; i < 70; i++) {
      const x = 24 + random() * 80;
      draw.strokeStyle = `hsl(${48 + random() * 45}, ${22 + random() * 24}%, ${20 + random() * 26}%)`;
      draw.lineWidth = 1.2 + random() * 2.2;
      draw.beginPath();
      draw.moveTo(x, 128);
      draw.quadraticCurveTo(x + (random() - 0.5) * 20, 70, x + (random() - 0.5) * 70, 6 + random() * 70);
      draw.stroke();
    }
  });
  const tuft = mergeGeometries([0, 1, 2].map((i) => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY((i * Math.PI) / 3)));
  const material = sway(new THREE.MeshLambertMaterial({ map: blades, alphaTest: 0.4, side: THREE.DoubleSide }), 0.14, 'position.y * position.y');
  const mesh = new THREE.InstancedMesh(tuft, material, spots.length);
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(([x, y, z, height], i) => {
    item.position.set(x, y, z);
    item.rotation.y = random() * Math.PI;
    item.scale.set(height * (1 + random() * 0.5), height, height * (1 + random() * 0.5));
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    mesh.setColorAt(i, tint.setScalar(0.3 + random() * 0.3));
  });
  return mesh;
}
