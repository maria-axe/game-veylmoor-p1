import * as THREE from 'three';
import { throwByMoon } from '../../shared/shadows';
import { groundHeight } from '../../shared/ground';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import { paint } from '../outside/paint';
import { sway } from '../../shared/sway';
import { createBeam } from '../../shared/timber';
import { thins } from '../../shared/undergrowth';
import { beside, ribbon, type Sample } from '../outside/road';
import { createForestFloor, wear } from './forest-floor';
import { createBark, createNeedles, createTrunkShape, crown, foliageLook } from './pines';
import { loadCutOut } from '../../shared/cut-out';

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

/**
 * Where it leaves the asphalt: wide, with rounded corners and a wavering edge, worn to earth
 * along the asphalt and where cars turn in, with grass on both sides.
 */
function mouth(x: number, z: number, random: Random) {
  const [from, to, across] = [6.4, 11.6, 48];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const bare: number[] = [];
  const rows = 8;
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i <= across; i++) {
      // the outer edge wavers gently, as earth spread by wheels does
      const at = from + ((to - from) * row) / rows + (row ? 0 : Math.sin(i * 0.55) * 0.16 + Math.sin(i * 1.7) * 0.07 + (random() - 0.5) * 0.08);
      const half = 4.4 + 5.6 * Math.max(0, 1 - (at - from) / (to - from)) ** 2;
      const px = x + ((i / across) * 2 - 1) * half;
      position.push(px, 0.012, z + at);
      uv.push(px * 0.25, -(z + at) * 0.25);
      const byRoad = 1 - THREE.MathUtils.smoothstep(at, from + 0.6, from + 2);
      const byWheels = 1 - THREE.MathUtils.smoothstep(Math.abs(px - x), half * 0.3, half * 0.3 + 1);
      bare.push(Math.max(byRoad, byWheels));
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
  wear(geometry, (i) => bare[i]);
  const mesh = new THREE.Mesh(geometry, createForestFloor());
  mesh.receiveShadow = true;
  return mesh;
}

/** Offsets across the way, and how far each is worn to earth: a rut for the wheels of either side, thin grass between them. */
const WORN = [[-4.5, 0], [-2, 0], [-1.35, 1], [-0.75, 1], [-0.3, 0.42], [0.3, 0.42], [0.75, 1], [1.35, 1], [2, 0], [4.5, 0]] as const;

/** Two ruts worn through the grass by wheels. */
function layRuts(samples: Sample[], z: number, up: (x: number, at: number) => number, parent: THREE.Object3D) {
  for (let i = 1; i < WORN.length; i++) {
    const from = parent.children.length;
    ribbon(samples, WORN[i - 1][0], WORN[i][0], 0.014, z, createForestFloor(), parent, 0.25, false, up);
    // the points of a ribbon come in pairs: one at from, one at to
    for (const piece of parent.children.slice(from)) wear((piece as THREE.Mesh).geometry, (k) => WORN[i - 1 + (k % 2)][1]);
  }
}

/** The way up to the cabin: ruts in the grass, loose stones, a rail fence and tall pines on both sides. */
export function buildTrack(parent: THREE.Object3D, samples: Sample[], z: number, random: Random, isOpen: (x: number, at: number) => boolean, isYard: (x: number, at: number) => boolean) {
  // the sand of the lake's edge is painted here: all that grows after it is set out by the numbers that follow
  createSand(random);
  const up = (x: number, at: number) => groundHeight(x, z + at);
  layRuts(samples.filter((sample) => sample.at >= 10), z, up, parent);
  parent.add(mouth(samples[0].x, z, random));
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, at: number) => {
    item.position.set(x, y + up(x, at), z + at);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
  };

  const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), createMaterial({ color: 0x6b6357, roughness: 1 }), 700);
  const beyond = samples.filter((sample) => sample.at >= 8);
  for (let i = 0; i < pebbles.count; i++) {
    const sample = beyond[Math.floor(random() * beyond.length)];
    // laid bare by the wheels
    const offset = (random() < 0.5 ? -1 : 1) * (0.55 + random());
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
  const wood = createPhotoMaterial('oldwood', 1, 1, 0xc8a88a);
  const sides = [-5, 5].map((offset) => beyond.map((sample) => beside(sample, offset)));
  const posts = new THREE.InstancedMesh(createBeam([0.16, 1.15, 0.16]), wood, beyond.length * 2);
  const rails = new THREE.InstancedMesh(createBeam([0.06, 0.11, 1]), wood, (beyond.length - 1) * 4);
  for (const mesh of [posts, rails]) mesh.castShadow = mesh.receiveShadow = true;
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
  const spots: [number, number, boolean][] = [];
  beyond.forEach((sample, i) => {
    if (i % 2) return;
    for (const offset of [-8.2, -12, 8.2, 12]) {
      const spot = beside(sample, offset + (random() - 0.5) * 1.6);
      const [x, at] = [spot.x + (random() - 0.5) * 2, spot.y + (random() - 0.5) * 2];
      // the row by the fence hangs over the way, so its boughs begin above her head
      if (isOpen(x, at)) spots.push([x, at, Math.abs(offset) < 10]);
    }
  });
  const trunks = new THREE.InstancedMesh(createTrunkShape(8), createBark(), spots.length);
  trunks.castShadow = trunks.receiveShadow = true;
  const needles = createNeedles();
  const crowns = [crown(11, 1.2), crown(23, 2.2)].map((shape) => new THREE.InstancedMesh(shape, needles, spots.length));
  crowns.forEach((mesh) => (mesh.count = 0));
  throwByMoon(...crowns);
  spots.forEach(([x, at, isByFence], i) => {
    item.rotation.y = random() * Math.PI * 2;
    item.scale.setScalar(0.75 + random() * 0.5);
    put(trunks, i, x, -0.1, at);
    const mesh = crowns[isByFence ? 1 : 0];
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

/** The part of the picture of leaves a card shows: how much of it, and from where. The stem stays at its foot. */
const SPRAY = { size: 0.8, u: 0.07, v: 0.15 };

let brushLeaves: THREE.MeshLambertMaterial | undefined;

/** The leaves of bushes and ivy: a photographed spray, greyed down to the green of the pines and lit as they are. */
function createLeaves() {
  if (brushLeaves) return brushLeaves;
  const material = foliageLook(
    // takes the picture's clear green to the dull one of the needles, channel by channel
    { map: loadCutOut('leaves'), alphaTest: 0.42, color: new THREE.Color(1, 0.72, 1.36) },
    (plain) => sway(plain, 0.09, '1.0', { kind: 'leaf' }),
  );
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n      vMapUv = uv * ${SPRAY.size.toFixed(2)} + vec2(${SPRAY.u.toFixed(2)}, ${SPRAY.v.toFixed(2)});`)
      // cards thrown every way would be lit every way: each is taken to face partly upwards
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
      vec3 upwards = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      transformedNormal = normalize(mix(transformedNormal * (dot(transformedNormal, upwards) < 0.0 ? -1.0 : 1.0), upwards, 0.5));`,
      );
  };
  material.customProgramCacheKey = () => `${key} leaves`;
  return (brushLeaves = material);
}

/** Leafy clumps, each as [x, y, z, radius]: hundreds of small cards of leaves, drawn at once. */
export function createBushes(random: Random, clumps: [number, number, number, number][], shade = 1) {
  const each = 90;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), createLeaves(), clumps.length * each);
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
      // dead leaves among them, the more the darker the place
      const dry = random() < 0.15 + (1 - shade) * 0.6;
      mesh.setColorAt(c * each + i, tint.setRGB(dry ? 1.3 : 1, dry ? 0.85 : 1, dry ? 0.95 : 1).multiplyScalar((0.6 + random() * 0.4) * shade));
    }
  });
  return thins(mesh, { least: 0.5 });
}
