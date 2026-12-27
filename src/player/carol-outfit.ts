import { penOf } from '../core/pen';
import * as THREE from 'three';
import { FACE_CUTS, partLips } from './carol-face';
import { createHairMaterial, flowAlong, flowFromParting } from './hair-material';
import { createHairline, edge, measure, VOLUME } from './hairline';
import { CHAINS, LINKS, moveHair } from './hair-physics';
import { measureShoulders, type Shoulders } from './shoulders';

/*
 * The model is one piece with her clothes painted on. This dresses it: each garment is a copy of
 * the body under it, pushed out a little and hung on the same bones, so that it moves with her.
 */

const load = (name: string, colour = false) => {
  const texture = new THREE.TextureLoader().load(`textures/${name}.jpg`);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

/** Small random bumps, for the grain of skin and of knitted cloth. */
function grain(size: number, strength: number, repeat: number) {
  const data = new Uint8Array(size * size * 4);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < size * size; i++) {
    const [x, y] = [(random() - 0.5) * strength, (random() - 0.5) * strength];
    data.set([128 + x * 127, 128 + y * 127, 255, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

interface Body {
  mesh: THREE.SkinnedMesh;
  /** For each point, how much it follows the bones whose names match. */
  share: (i: number, names: RegExp) => number;
  /** Points at the same place count as one, or the pieces would come apart at the seams. */
  weld: Int32Array;
  triangles: number[][];
}

/** For each point, the first one at the same place, give or take half a millimetre. */
function weldPoints(position: THREE.BufferAttribute) {
  const near = 0.0005;
  const cell = 0.004;
  const cells = new Map<number, number[]>();
  const place = (x: number, y: number, z: number) => (x + 1024) * 4194304 + (y + 1024) * 2048 + z + 1024;
  // the cells a point is in or almost in: nearly always the one
  const around = (v: number) => [...new Set([Math.floor((v - near) / cell), Math.floor((v + near) / cell)])];
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  return Int32Array.from({ length: position.count }, (_, i) => {
    a.fromBufferAttribute(position, i);
    for (const x of around(a.x)) {
      for (const y of around(a.y)) {
        for (const z of around(a.z)) {
          const same = cells.get(place(x, y, z))?.find((k) => b.fromBufferAttribute(position, k).distanceToSquared(a) < near * near);
          if (same !== undefined) return same;
        }
      }
    }
    const home = place(Math.floor(a.x / cell), Math.floor(a.y / cell), Math.floor(a.z / cell));
    if (!cells.has(home)) cells.set(home, []);
    cells.get(home)!.push(i);
    return i;
  });
}

function readBody(mesh: THREE.SkinnedMesh): Body {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((bone) => bone.name);
  let weld: Int32Array | undefined;
  const index = mesh.geometry.index!;
  const triangles = Array.from({ length: index.count / 3 }, (_, t) => [0, 1, 2].map((k) => index.getX(t * 3 + k)));
  const share = (i: number, wanted: RegExp) => {
    let sum = 0;
    for (let k = 0; k < 4; k++) if (wanted.test(names[skinIndex.getComponent(i, k)])) sum += skinWeight.getComponent(i, k);
    return sum;
  };
  return {
    mesh,
    share,
    triangles,
    // slow to find, and not always needed
    get weld() {
      return (weld ??= weldPoints(position as THREE.BufferAttribute));
    },
  };
}

/**
 * Cuts the skin along the line where field turns from negative to positive, adding points there,
 * so that a garment can end in a clean hem instead of following the triangles. After the first field
 * only the place of a point can be told, not its bones.
 */
function cut(mesh: THREE.SkinnedMesh, ...fields: ((body: Body, i: number, at: THREE.Vector3) => number)[]) {
  const body = readBody(mesh);
  const source = mesh.geometry.attributes;
  const names = Object.keys(source);
  const data = names.map((name) => Array.from({ length: source[name].count }, (_, i) => Array.from({ length: source[name].itemSize }, (_, k) => source[name].getComponent(i, k))));
  let { triangles } = body;
  for (const field of fields) {
    const values = data[names.indexOf('position')].map(([x, y, z], i) => field(body, i, new THREE.Vector3(x, y, z)));
    const made = new Map<string, number>();
    const between = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const old = made.get(key);
      if (old !== undefined) return old;
      const share = values[a] / (values[a] - values[b]);
      const index = values.length;
      values.push(0);
      const bones = new Map<number, number>();
      for (const [end, part] of [[a, 1 - share], [b, share]] as const) {
        for (let k = 0; k < 4; k++) {
          const bone = data[names.indexOf('skinIndex')][end][k];
          const weight = data[names.indexOf('skinWeight')][end][k] * part;
          if (weight > 0) bones.set(bone, (bones.get(bone) ?? 0) + weight);
        }
      }
      const heavy = [...bones].sort((x, y) => y[1] - x[1]).slice(0, 4);
      while (heavy.length < 4) heavy.push([0, 0]);
      const total = heavy.reduce((sum, [, weight]) => sum + weight, 0);
      names.forEach((name, n) => {
        if (name === 'skinIndex') data[n].push(heavy.map(([bone]) => bone));
        else if (name === 'skinWeight') data[n].push(heavy.map(([, weight]) => weight / total));
        else data[n].push(data[n][a].map((value, k) => value + (data[n][b][k] - value) * share));
      });
      made.set(key, index);
      return index;
    };
    const cutUp: number[][] = [];
    for (const corners of triangles) {
      const inside = corners.map((i) => values[i] > 0);
      const count = inside.filter(Boolean).length;
      if (count === 0 || count === 3) {
        cutUp.push(corners);
        continue;
      }
      // turn the triangle round until the lone corner comes first
      const lone = inside.indexOf(count === 1);
      const [a, b, c] = [0, 1, 2].map((k) => corners[(lone + k) % 3]);
      const [ab, ac] = [between(a, b), between(a, c)];
      cutUp.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
    }
    triangles = cutUp;
  }
  const geometry = new THREE.BufferGeometry();
  names.forEach((name, n) => {
    const flat = data[n].flat();
    const array = name === 'skinIndex' ? new Uint16Array(flat) : new Float32Array(flat);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, source[name].itemSize));
  });
  geometry.setIndex(triangles.flat());
  mesh.geometry = geometry;
}

interface Garment {
  material: THREE.Material;
  /** Positive on the points of the body it covers, negative on the others. */
  field: (body: Body, i: number, at: THREE.Vector3) => number;
  /** How far off the skin, and how many times the folds of the body underneath are smoothed. */
  gap: number | ((at: THREE.Vector3) => number);
  smoothing: number;
  /** Metres of one repeat of the cloth, or where each point falls on it. */
  tile: number | ((at: THREE.Vector3) => [number, number]);
}

/** Builds the garment. Returns the triangles of the body it hides, and the points of its hems. */
function wear(body: Body, garment: Garment) {
  const { mesh, weld } = body;
  const source = mesh.geometry.attributes;
  const at = (i: number) => new THREE.Vector3().fromBufferAttribute(source.position, i);
  const value = Array.from({ length: source.position.count }, (_, i) => garment.field(body, i, at(i)));
  // after the cut every triangle is wholly in or out, the ones on the line holding its points
  const mine = body.triangles.filter((corners) => corners.reduce((sum, i) => sum + value[i], 0) > 0);

  const points = new Map<number, THREE.Vector3>();
  const near = new Map<number, Set<number>>();
  const open = new Map<string, number>();
  for (const corners of mine) {
    corners.forEach((i, k) => {
      const [a, b] = [weld[i], weld[corners[(k + 1) % 3]]];
      if (!points.has(a)) points.set(a, at(a));
      for (const [from, to] of [[a, b], [b, a]]) {
        if (!near.has(from)) near.set(from, new Set());
        near.get(from)!.add(to);
      }
      const edge = a < b ? `${a},${b}` : `${b},${a}`;
      open.set(edge, (open.get(edge) ?? 0) + 1);
    });
  }
  // the hems stay where they are while the rest is smoothed
  const hem = new Set([...open].filter(([, uses]) => uses === 1).flatMap(([edge]) => edge.split(',').map(Number)));
  for (let pass = 0; pass < garment.smoothing; pass++) {
    const moved = [...points].map(([i, point]) => {
      if (hem.has(i)) return [i, point] as const;
      const middle = new THREE.Vector3();
      for (const other of near.get(i)!) middle.add(points.get(other)!);
      return [i, point.clone().lerp(middle.divideScalar(near.get(i)!.size), 0.6)] as const;
    });
    for (const [i, point] of moved) points.set(i, point);
  }

  const normals = () => {
    const sums = new Map<number, THREE.Vector3>([...points.keys()].map((i) => [i, new THREE.Vector3()]));
    for (const corners of mine) {
      const [a, b, c] = corners.map((i) => points.get(weld[i])!);
      const face = b.clone().sub(a).cross(c.clone().sub(a));
      for (const i of corners) sums.get(weld[i])!.add(face);
    }
    for (const sum of sums.values()) sum.normalize();
    return sums;
  };
  const before = normals();
  for (const [i, point] of points) point.addScaledVector(before.get(i)!, typeof garment.gap === 'number' ? garment.gap : garment.gap(point));
  const normal = normals();

  const data = { position: [] as number[], normal: [] as number[], uv: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  for (const corners of mine) {
    const [a, b, c] = corners.map((i) => points.get(weld[i])!);
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    // the cloth is projected onto each triangle from whichever side it faces most
    const [x, y, z] = [Math.abs(face.x), Math.abs(face.y), Math.abs(face.z)];
    for (const i of corners) {
      const point = points.get(weld[i])!;
      const n = normal.get(weld[i])!;
      data.position.push(point.x, point.y, point.z);
      data.normal.push(n.x, n.y, n.z);
      const [u, v] = x > y && x > z ? [point.z, point.y] : y > z ? [point.x, point.z] : [point.x, point.y];
      if (typeof garment.tile === 'number') data.uv.push(u / garment.tile, v / garment.tile);
      else data.uv.push(...garment.tile(point));
      for (let k = 0; k < 4; k++) {
        data.skinIndex.push(source.skinIndex.getComponent(i, k));
        data.skinWeight.push(source.skinWeight.getComponent(i, k));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  dress(mesh, geometry, garment.material);
  // well inside the garment, the skin is left out, so that it never shows through
  return {
    hidden: mine.filter((corners) => corners.every((i) => !hem.has(weld[i]))),
    hems: [...hem].map((i) => points.get(i)!),
    geometry,
  };
}

/** A new piece on her skeleton. */
function dress(body: THREE.SkinnedMesh, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const piece = new THREE.SkinnedMesh(geometry, material);
  piece.bind(body.skeleton, body.bindMatrix);
  piece.position.copy(body.position);
  piece.quaternion.copy(body.quaternion);
  piece.scale.copy(body.scale);
  piece.castShadow = piece.receiveShadow = true;
  piece.frustumCulled = false;
  body.parent!.add(piece);
  return piece;
}

/** How high the shoe stands along its length, from the heel (0) to the toe (1). */
const PROFILE: [number, number][] = [[0, 0.095], [0.08, 0.112], [0.38, 0.115], [0.55, 0.085], [0.75, 0.06], [0.93, 0.05], [1, 0.034]];
/** The top of the rubber sole. */
const SOLE = 0.028;

const heightAt = (t: number) => {
  const next = Math.max(1, PROFILE.findIndex(([at]) => at >= t));
  const [[a, low], [b, high]] = [PROFILE[next - 1], PROFILE[next]];
  return THREE.MathUtils.lerp(low, high, (t - a) / (b - a));
};

/** Between which heights a sock is seen or could be: from inside the shoe to well up the leg of the jeans. */
const SOCK = [0.075, 0.2];

/** A sock round the ankle, seen between shoe and jeans as the foot is lifted. */
function sock(mesh: THREE.SkinnedMesh, side: number, ankle: number, leg: number) {
  const { position } = mesh.geometry.attributes;
  const skin = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i)).filter((p) => Math.sign(p.x) === side && p.y < SOCK[1] + 0.03);
  const [rings, around] = [10, 20];
  const data = { position: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  // the heel and the instep reach out below the ankle: no wider than the leg just above them
  const ankleWide = new THREE.Box3().setFromPoints(skin.filter((p) => p.y > 0.115 && p.y < 0.145));
  for (let i = 0; i <= rings; i++) {
    const y = THREE.MathUtils.lerp(SOCK[0], SOCK[1], i / rings);
    const slice = new THREE.Box3().setFromPoints(skin.filter((p) => Math.abs(p.y - Math.max(y, 0.13)) < 0.015));
    const size = (y < 0.13 ? ankleWide : slice).getSize(new THREE.Vector3());
    const middle = (y < 0.13 ? ankleWide : slice).getCenter(new THREE.Vector3());
    const bent = THREE.MathUtils.smoothstep(y, 0.09, 0.16);
    for (let k = 0; k <= around; k++) {
      const angle = (k / around) * Math.PI * 2;
      data.position.push(middle.x + Math.cos(angle) * (size.x / 2 + 0.001), y, middle.z + Math.sin(angle) * (size.z / 2 + 0.001));
      data.skinIndex.push(ankle, leg, 0, 0);
      data.skinWeight.push(1 - bent, bent, 0, 0);
      if (i < rings && k < around) {
        const a = i * (around + 1) + k;
        const b = a + around + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A sneaker built round each foot: canvas over a rubber sole, with a rubber toe cap and laces. */
function shoe(body: Body) {
  const { mesh } = body;
  const position = mesh.geometry.attributes.position;
  const { bones, boneInverses } = mesh.skeleton;
  const bone = (name: string) => bones.findIndex((one) => one.name === name);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.85, normalMap: grain(128, 0.9, 6) });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xc9c6bb, roughness: 0.6 });
  const knit = new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.95, side: THREE.DoubleSide });

  for (const [side, name] of [[1, 'Left'], [-1, 'Right']] as const) {
    const foot = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i)).filter((p) => Math.sign(p.x) === side && p.y < 0.07);
    const zs = foot.map((p) => p.z);
    const [heel, toe] = [Math.min(...zs) - 0.008, Math.max(...zs) + 0.01];
    const sizes = [0.12, 0.3, 0.5, 0.7, 0.85].map((t) => {
      const slice = foot.filter((p) => Math.abs(p.z - THREE.MathUtils.lerp(heel, toe, t)) < 0.02).map((p) => p.x);
      return { t, middle: (Math.min(...slice) + Math.max(...slice)) / 2, half: (Math.max(...slice) - Math.min(...slice)) / 2 + 0.006 };
    });
    const sizeAt = (t: number) => {
      const next = THREE.MathUtils.clamp(sizes.findIndex((one) => one.t >= t), 1, sizes.length - 1);
      const [a, b] = [sizes[t > 0.85 ? sizes.length - 2 : next - 1], sizes[t > 0.85 ? sizes.length - 1 : next]];
      const k = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
      // rounded off at both ends
      const round = (1 - Math.abs(2 * t - 1) ** 5) ** 0.4;
      return { middle: THREE.MathUtils.lerp(a.middle, b.middle, k), half: THREE.MathUtils.lerp(a.half, b.half, k) * round };
    };

    const [ankle, ball] = [bone(`${name}Foot`), bone(`${name}ToeBase`)];
    const bend = THREE.MathUtils.lerp(heel, toe, 0.68);
    /** A tube of rings from heel to toe, closed and rounded at both, between two heights of the cross section. */
    const part = (material: THREE.Material, from: number, to: number, floor: (top: number) => number, roof: (top: number) => number, wider: number) => {
      const rings = 28;
      const around = 24;
      const data = { position: [] as number[], uv: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
      const index: number[] = [];
      for (let i = 0; i <= rings; i++) {
        // closer together at the ends, where it curves in
        const t = from + (to - from) * (0.5 - 0.5 * Math.cos((Math.PI * i) / rings));
        // what is wider is longer too, so that the canvas stands within the sole
        const z = THREE.MathUtils.lerp(heel, toe, 0.5 + (t - 0.5) * (1 + (wider - 1) * 0.35));
        const { middle, half } = sizeAt(t);
        const top = heightAt(t);
        const [y0, y1] = [floor(top), roof(top)];
        for (let k = 0; k <= around; k++) {
          const angle = (k / around) * Math.PI * 2;
          const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6;
          const y = (y0 + y1) / 2 + (square(Math.sin(angle)) * (y1 - y0)) / 2;
          // drawn in round the ankle, under the hem of the jeans
          const slim = 1 - 0.24 * THREE.MathUtils.smoothstep(y, 0.055, 0.1);
          data.position.push(middle + square(Math.cos(angle)) * half * wider * slim, y, z);
          data.uv.push(k / around, t);
          const bent = THREE.MathUtils.smoothstep(z, bend - 0.02, bend + 0.02);
          data.skinIndex.push(ankle, ball, 0, 0);
          data.skinWeight.push(1 - bent, bent, 0, 0);
        }
      }
      for (let i = 0; i < rings; i++) {
        for (let k = 0; k < around; k++) {
          const a = i * (around + 1) + k;
          const b = a + around + 1;
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      dress(mesh, geometry, material);
    };
    part(cloth, 0, 0.99, () => SOLE - 0.006, (top) => Math.max(top, SOLE), 1);
    part(rubber, 0, 1, () => 0, () => SOLE, 1.07);
    part(rubber, 0.78, 1, () => SOLE - 0.006, (top) => top + 0.002, 1.02);
    dress(mesh, sock(mesh, side, ankle, bone(`${name}Leg`)), knit);

    const cotton = new THREE.MeshStandardMaterial({ color: 0xcfccc2, roughness: 0.9 });
    for (let t = 0.44; t < 0.76; t += 0.065) {
      for (const slant of [-0.35, 0.35]) {
        const string = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.004, 0.005), cotton);
        string.position.set(sizeAt(t).middle, heightAt(t) + 0.001, THREE.MathUtils.lerp(heel, toe, t));
        string.rotation.y = slant;
        string.updateMatrix();
        // from where it lies on the model as made to where that is as seen by the bone
        string.matrix.premultiply(mesh.bindMatrix).premultiply(boneInverses[ankle]);
        string.matrix.decompose(string.position, string.quaternion, string.scale);
        bones[ankle].add(string);
      }
    }
  }
}

/** The height of her belt. */
const WAIST = 1.028;

/** Draws her in at the waist, before anything is cut from her. */
function cinch(body: Body) {
  const position = body.mesh.geometry.attributes.position;
  let middle = 0;
  let count = 0;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getY(i) - WAIST) < 0.02 && body.share(i, /Arm|Hand/) < 0.1) {
      middle += position.getZ(i);
      count++;
    }
  }
  middle /= count;
  for (let i = 0; i < position.count; i++) {
    const off = (position.getY(i) - WAIST) / 0.085;
    if (Math.abs(off) >= 1 || body.share(i, /Arm|Hand/) >= 0.1) continue;
    const draw = 1 - 0.09 * (1 - off * off) ** 2;
    position.setXYZ(i, position.getX(i) * draw, position.getY(i), middle + (position.getZ(i) - middle) * draw);
  }
}

/** Which points of her head are painted as hair. */
function paintedHair(mesh: THREE.SkinnedMesh) {
  const map = (mesh.material as THREE.MeshStandardMaterial).map!.image as HTMLImageElement;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [map.width, map.height];
  const paint = penOf(canvas);
  paint.drawImage(map, 0, 0);
  const pixels = paint.getImageData(0, 0, map.width, map.height).data;
  const { uv } = mesh.geometry.attributes;
  return (i: number, at: THREE.Vector3) => {
    // not the brows, eyes and lashes
    if (at.y < (at.z < -0.02 ? 1.43 : 1.5) || (at.z > 0.05 && at.y < 1.625)) return false;
    const x = Math.min(map.width - 1, Math.max(0, Math.floor(uv.getX(i) * map.width)));
    const y = Math.min(map.height - 1, Math.max(0, Math.floor(uv.getY(i) * map.height)));
    const k = (y * map.width + x) * 4;
    return pixels[k] * 0.3 + pixels[k + 1] * 0.6 + pixels[k + 2] * 0.1 < 75;
  };
}

/**
 * The hair painted on the model is near black: where it still shows, at the forehead and temples,
 * it is dyed the colour of the rest.
 */
function dye(body: Body) {
  const skin = body.mesh.material as THREE.MeshStandardMaterial;
  const map = skin.map!;
  const image = map.image as HTMLImageElement;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [image.width, image.height];
  const paint = penOf(canvas);
  paint.drawImage(image, 0, 0);
  const pixels = paint.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const hair = new THREE.Color(HAIR).convertLinearToSRGB();
  const { position, uv } = body.mesh.geometry.attributes;
  // the head, leaving the eyes, brows and lashes their own colour
  const ours = (i: number) => {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    return y > (z < -0.02 ? 1.43 : 1.5) && !(z > 0.05 && y < 1.612 && Math.abs(x) < 0.066);
  };
  for (const corners of body.triangles) {
    if (!corners.every(ours)) continue;
    const [a, b, c] = corners.map((i) => new THREE.Vector2(uv.getX(i) * canvas.width, uv.getY(i) * canvas.height));
    const whole = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (!whole) continue;
    // a texel or so beyond each edge too, or the old colour shows along the seams
    const margin = 1.5 / Math.sqrt(Math.abs(whole));
    for (let y = Math.floor(Math.min(a.y, b.y, c.y)) - 1; y <= Math.max(a.y, b.y, c.y) + 1; y++) {
      for (let x = Math.floor(Math.min(a.x, b.x, c.x)) - 1; x <= Math.max(a.x, b.x, c.x) + 1; x++) {
        const v = ((x + 0.5 - a.x) * (c.y - a.y) - (c.x - a.x) * (y + 0.5 - a.y)) / whole;
        const w = ((b.x - a.x) * (y + 0.5 - a.y) - (x + 0.5 - a.x) * (b.y - a.y)) / whole;
        if (v < -margin || w < -margin || v + w > 1 + margin) continue;
        const k = (y * canvas.width + x) * 4;
        const light = data[k] * 0.3 + data[k + 1] * 0.6 + data[k + 2] * 0.1;
        // only what is painted dark; the dyed texels are no longer below this a second time
        if (light >= 75 || data[k] > data[k + 2] * 1.9 + 12) continue;
        const shade = 0.6 + light / 90;
        data[k] = Math.min(255, hair.r * 255 * shade);
        data[k + 1] = Math.min(255, hair.g * 255 * shade);
        data[k + 2] = Math.min(255, hair.b * 255 * shade);
      }
    }
  }
  paint.putImageData(pixels, 0, 0);
  const dyed = new THREE.CanvasTexture(canvas);
  dyed.flipY = map.flipY;
  dyed.colorSpace = map.colorSpace;
  dyed.wrapS = map.wrapS;
  dyed.wrapT = map.wrapT;
  dyed.anisotropy = 8;
  skin.map = dyed;
}

/** One colour for all her hair, on top and hanging. */
export const HAIR = 0x422d23;

/** Her hair is parted in the middle: where that is on the model. */
const PART = 0.007;

/** The skull under her hair, as the file was made. */
const SKULL = { centre: new THREE.Vector3(0.004, 1.565, 0), x: 0.086, y: 0.114, z: 0.106 };

/**
 * In the file her head goes on widening above the ears and is too high for her face, to carry the bun: with
 * hair over it, it looked like a helmet. The eyes of a head are half way up it.
 */
function lowerCrown(mesh: THREE.SkinnedMesh) {
  const { position } = mesh.geometry.attributes;
  const { smoothstep } = THREE.MathUtils;
  const { centre } = SKULL;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    if (y < 1.555 || Math.abs(x) > 0.15) continue;
    const high = smoothstep(y, 1.555, 1.635);
    const over = Math.max(0, y - 1.592);
    position.setXYZ(i, centre.x + (x - centre.x) * (1 - 0.17 * high), y - over * 0.27 * smoothstep(over, 0, 0.03), z * (1 - (z < 0 ? 0.05 : 0.03) * high));
  }
}

/** Her ears lie flat under the hair that falls over them, or their tips would show from the front. */
function tuckEars(mesh: THREE.SkinnedMesh) {
  const { position } = mesh.geometry.attributes;
  const { lerp, smoothstep } = THREE.MathUtils;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i) - SKULL.centre.x, position.getY(i), position.getZ(i)];
    if (y < 1.465 || y > 1.6 || z > 0.056) continue;
    const widest = lerp(0.054, 0.08, smoothstep(y, 1.465, 1.575));
    const over = Math.abs(x) - widest;
    if (over > 0) position.setX(i, SKULL.centre.x + Math.sign(x) * (widest + over * 0.12));
  }
}

/** The model wears a bun: it is pressed flat against the skull, to let the hair down. */
function undoBun(mesh: THREE.SkinnedMesh) {
  const position = mesh.geometry.attributes.position;
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).sub(SKULL.centre);
    if (point.y < -0.01 || point.z > -0.02) continue;
    const far = Math.hypot(point.x / SKULL.x, point.y / SKULL.y, point.z / SKULL.z);
    if (far > 1) point.divideScalar(far);
    point.add(SKULL.centre);
    position.setXYZ(i, point.x, point.y, point.z);
  }
}

/** Fine strands, thinning towards the tips. */
function strands(random: () => number, ground?: string) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [128, 512];
  const paint = penOf(canvas);
  if (ground) {
    paint.fillStyle = ground;
    paint.fillRect(0, 0, 128, 512);
  }
  // straight and fine
  for (let i = 0; i < 260; i++) {
    const x = 6 + random() * 116;
    const light = 120 + random() * 135;
    paint.strokeStyle = `rgb(${light}, ${light}, ${light})`;
    paint.lineWidth = 0.6 + random() * 0.9;
    paint.beginPath();
    paint.moveTo(x, 0);
    paint.lineTo(x + random() * 4 - 2, 330 + random() * 182);
    paint.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 8;
  return texture;
}

/** How far back her back reaches at each height, under the hair. */
const BACK: [number, number][] = [[1.14, -0.09], [1.2, -0.11], [1.26, -0.117], [1.32, -0.112], [1.38, -0.084], [1.44, -0.07], [1.5, -0.1], [1.56, -0.113]];

/** Loose locks: their edges fade with the smoothing of the picture instead of being cut out. */
const lockMaterial = (random: () => number) => createHairMaterial({ map: strands(random), color: HAIR, vertexColors: true, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide });

/** Fine hairs that stray from the rest, and their locks: how many of each. */
const [LOCKS, STRAYS] = [520, 130];

/** Loose straight hair, parted in the middle, falling down her back and beside her face. */
function hair(mesh: THREE.SkinnedMesh, under: THREE.BufferGeometry[], shoulders: Shoulders) {
  const reach = measure(under, SKULL.centre);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { bones } = mesh.skeleton;
  const head = bones.findIndex((one) => one.name === 'Head');
  const chest = bones.findIndex((one) => one.name === 'Spine');
  const data = { position: [] as number[], flow: [] as number[], uv: [] as number[], color: [] as number[], strand: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  const steps = 28;
  const point = new THREE.Vector3();
  const { centre } = SKULL;
  const { smoothstep, lerp } = THREE.MathUtils;
  const sums = Array.from({ length: CHAINS * LINKS }, () => ({ at: new THREE.Vector3(), count: 0 }));

  for (let lock = 0; lock < LOCKS + STRAYS; lock++) {
    // round the head from one temple to the other, the face left clear
    const side = random() < 0.49 ? 1 : -1;
    const around = lerp(1.32, Math.PI, random());
    const layer = random();
    const isStray = lock >= LOCKS;
    const lift = 0.0015 + layer * 0.0055 + (isStray ? 0.002 + random() * 0.004 : 0);
    // neighbours gather together, each a little in its own way
    const clump = Math.floor(around * 7) * side;
    const phase = clump * 1.1 + random() * 0.5;
    const wave = (isStray ? 0.006 : 0.0015) * (0.6 + random() * 0.7);
    const gather = isStray ? 0 : ((Math.floor(around * 7) + 0.5) / 7 - around) * 0.35;
    // fuller at the sides than behind
    const puff = VOLUME * (0.25 + 0.75 * layer) * (0.35 + 0.65 * Math.sin(around));
    const beside = puff + reach(new THREE.Vector3(Math.sin(around) * side, 0, Math.cos(around)));
    const start = 0.08 + random() * 0.5;
    const end = 1.05 + random() ** 1.5 * 0.15 + 0.012 * Math.sin(clump * 3.1);
    // some locks catch more light than others
    const tone = 0.85 + random() ** 2 * 0.4;
    const width = isStray ? 0.0012 + random() * 0.0014 : 0.009 + random() * 0.015;
    // a stray one takes a few strands of the texture, not all of them squeezed
    const [thread, threads] = isStray ? [0.1 + random() * 0.7, 0.09] : [0, 1];
    const first = data.position.length / 3;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      let x: number;
      let y: number;
      let z: number;
      let angle = around;
      if (t < 0.4) {
        // lying on the skull, from the parting across and down to its widest
        const forward = lerp(-0.6, 0.72, (Math.PI - around) / 1.82) + (start - 0.33) * 0.3;
        const parting = new THREE.Vector3(PART / SKULL.x, 0, forward);
        parting.y = Math.sqrt(Math.max(0.05, 1 - parting.x ** 2 - parting.z ** 2));
        const wide = new THREE.Vector3(Math.sin(angle) * side, 0, Math.cos(angle));
        const on = parting.normalize().lerp(wide, t / 0.4).normalize();
        const far = reach(on) + lift + puff * smoothstep(t, 0.1, 0.36);
        x = on.x * far + centre.x;
        y = on.y * far + centre.y;
        z = on.z * far + centre.z;
      } else {
        // then hanging, swept behind the shoulders
        const fall = (t - 0.4) / 0.6;
        y = lerp(centre.y, end, fall);
        angle = lerp(around, Math.PI - (Math.PI - around) * 0.85, smoothstep(fall, 0.05, 0.45)) + gather * smoothstep(fall, 0.5, 1);
        const wide = beside + lift;
        x = Math.sin(angle) * wide * (1 + 0.2 * smoothstep(fall, 0.2, 0.7)) * side + centre.x;
        z = Math.cos(angle) * wide + centre.z;
        const next = Math.max(1, BACK.findIndex(([at]) => at >= y));
        const [[a, near], [b, far]] = [BACK[next - 1], BACK[next]];
        const skin = lerp(near, far, THREE.MathUtils.clamp((y - a) / (b - a), 0, 1));
        z = lerp(z, Math.min(z, skin - 0.01 - layer * 0.02), 1 - smoothstep(y, 1.39, 1.555));
        const sway = wave * smoothstep(fall, 0.3, 0.85);
        x += Math.cos(angle) * side * sway * Math.sin(fall * 9 + phase);
        z -= sway * 0.7 * (1 + Math.sin(fall * 8 + phase * 1.7));
        if (y < 1.42) z = shoulders(point.set(x, y, z), false, 0.006 + layer * 0.016).z;
      }
      const half = (width / 2) * (1 - 0.85 * smoothstep(t, 0.65, 1));
      // darker at the roots and underneath, lighter towards the tips
      const shine = tone * lerp(0.72, 1.12, smoothstep(t, 0, 0.75)) * (1 - 0.25 * (1 - layer) * smoothstep(t, 0.3, 0.6));
      const low = 1 - smoothstep(y, 1.36, 1.5);
      for (const edge of [-1, 1]) {
        data.position.push(x + Math.cos(angle) * side * edge * half, y, z - Math.sin(angle) * edge * half);
        data.uv.push(thread + ((edge + 1) / 2) * threads, isStray ? t * 0.7 : t);
        data.color.push(shine, shine, shine);
        // which chains and which of their points carry it
        const chain = THREE.MathUtils.clamp((side * (Math.PI - around)) / 1.82 / 2 + 0.5, 0, 1) * (CHAINS - 1);
        const link = THREE.MathUtils.clamp((t - 0.4) / 0.6, 0, 1) * (LINKS - 1);
        data.strand.push(chain, link);
        if (edge === 1 && Math.abs(link - Math.round(link)) < 0.15) {
          const sum = sums[Math.round(chain) * LINKS + Math.round(link)];
          sum.at.add(new THREE.Vector3(x, y, z));
          sum.count++;
        }
        data.skinIndex.push(head, chest, 0, 0);
        data.skinWeight.push(1 - low, low, 0, 0);
      }
    }
    flowAlong(data.position, first, data.flow);
    for (let step = 0; step < steps; step++) {
      const a = first + step * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.color, 3));
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(data.flow, 3));
  geometry.setAttribute('strand', new THREE.Float32BufferAttribute(data.strand, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  geometry.setIndex(index);
  // lit as one mass of hair round her head, not as so many flat ribbons
  const normal = new Float32Array(data.position.length);
  for (let i = 0; i < data.position.length; i += 3) {
    new THREE.Vector3(data.position[i] - centre.x, Math.max(0, data.position[i + 1] - centre.y), data.position[i + 2] - centre.z).normalize().toArray(normal, i);
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  const material = lockMaterial(random);
  const piece = dress(mesh, geometry, material);
  const points = sums.map((sum) => sum.at.divideScalar(sum.count));
  moveHair(piece, material, { points, chest: points.map((p) => 1 - smoothstep(p.y, 1.36, 1.5)) }, head, chest);
  return piece;
}

/** A band following a closed line round her, each point moving with the skin nearest to it. */
function band(body: Body, line: THREE.Vector3[], height: number, depth: number, material: THREE.Material, up = new THREE.Vector3(0, 1, 0)) {
  const { mesh } = body;
  const source = mesh.geometry.attributes;
  const skin = Array.from({ length: source.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(source.position, i));
  const curve = new THREE.CatmullRomCurve3(line, true);
  const [steps, around] = [96, 10];
  const data = { position: [] as number[], uv: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  const centre = line.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(line.length);
  for (let i = 0; i <= steps; i++) {
    const at = curve.getPointAt((i / steps) % 1);
    const out = curve.getTangentAt((i / steps) % 1).cross(up).normalize();
    if (out.dot(at.clone().sub(centre)) < 0) out.negate();
    let nearest = 0;
    skin.forEach((point, k) => {
      if (point.distanceToSquared(at) < skin[nearest].distanceToSquared(at)) nearest = k;
    });
    for (let k = 0; k <= around; k++) {
      const angle = (k / around) * Math.PI * 2;
      const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5;
      const point = at.clone().addScaledVector(out, (square(Math.cos(angle)) * depth) / 2);
      point.addScaledVector(up, (square(Math.sin(angle)) * height) / 2);
      data.position.push(point.x, point.y, point.z);
      data.uv.push(i / steps, k / around);
      for (let n = 0; n < 4; n++) {
        data.skinIndex.push(source.skinIndex.getComponent(nearest, n));
        data.skinWeight.push(source.skinWeight.getComponent(nearest, n));
      }
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < around; k++) {
      const a = i * (around + 1) + k;
      const b = a + around + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  dress(mesh, geometry, material);
}

/** Something for chrome to mirror: a dim room with a few bright windows. */
function studio() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [256, 128];
  const paint = penOf(canvas);
  const sky = paint.createLinearGradient(0, 0, 0, 128);
  for (const [at, colour] of [[0, '#8890a0'], [0.45, '#e8ecf4'], [0.55, '#20222a'], [1, '#55504a']] as const) sky.addColorStop(at, colour);
  paint.fillStyle = sky;
  paint.fillRect(0, 0, 256, 128);
  paint.fillStyle = '#ffffff';
  for (let x = 10; x < 256; x += 52) paint.fillRect(x, 30, 16, 44);
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Where a ray first meets any of these pieces, in the space the model was made in. */
function probe(pieces: THREE.BufferGeometry[]) {
  const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = pieces.map((geometry) => new THREE.Mesh(geometry, both));
  const caster = new THREE.Raycaster();
  return (from: THREE.Vector3, towards: THREE.Vector3) => {
    caster.set(from, towards);
    return meshes.map((one) => caster.intersectObject(one)[0]?.distance).filter((d) => d !== undefined);
  };
}

/**
 * A black leather belt lying on her top and jeans: its face just outside the cloth and its two
 * edges closed back into it, so there is no looking into it from any side. Returns its front.
 */
function belt(body: Body, cloth: THREE.BufferGeometry[]) {
  const [steps, half, proud, sunk] = [96, 0.014, 0.004, 0.006];
  const position = body.mesh.geometry.attributes.position;
  const skin = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  const waist = skin.filter((p, i) => Math.abs(p.y - WAIST) < 0.02 && body.share(i, /Arm|Hand/) < 0.1);
  const middle = new THREE.Box3().setFromPoints(waist).getCenter(new THREE.Vector3());
  const hit = probe(cloth);
  const measure = (y: number) => {
    const found = Array.from({ length: steps }, (_, i) => {
      const angle = (i / steps) * Math.PI * 2;
      const towards = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      // how far her own body reaches this way: anything much beyond it is an arm, met
      // through the seam between top and jeans
      const body = Math.max(
        0,
        ...waist.filter((p) => new THREE.Vector3(p.x - middle.x, 0, p.z - middle.z).angleTo(towards) < 0.14).map((p) => (p.x - middle.x) * towards.x + (p.z - middle.z) * towards.z),
      );
      // from inside her outwards
      const near = hit(new THREE.Vector3(middle.x, y, middle.z), towards).filter((d) => !body || d < body + 0.016);
      return near.length ? Math.max(...near) : body + 0.006;
    });
    // evened out, never sinking into the cloth
    return found.map((r, i) => Math.max(r, (found[(i + steps - 1) % steps] + found[(i + 1) % steps]) / 2));
  };
  // a little in from each edge too, where the hems of the cloth are
  const radius = [WAIST + half, WAIST - half].map((y) => measure(y - Math.sign(y - WAIST) * 0.002));
  const corner = (edge: number, i: number, out: number) => {
    const angle = (i / steps) * Math.PI * 2;
    const far = radius[edge][i % steps] + out;
    return new THREE.Vector3(middle.x + Math.sin(angle) * far, WAIST + (edge ? -half : half), middle.z + Math.cos(angle) * far);
  };

  const data = { position: [] as number[], uv: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  /** A strip all the way round, between two of its corners. */
  const strip = (from: [number, number], to: [number, number]) => {
    const first = data.position.length / 3;
    for (let i = 0; i <= steps; i++) {
      for (const [edge, out] of [from, to]) {
        const at = corner(edge, i, out);
        let nearest = 0;
        skin.forEach((point, k) => {
          if (point.distanceToSquared(at) < skin[nearest].distanceToSquared(at)) nearest = k;
        });
        data.position.push(at.x, at.y, at.z);
        data.uv.push(i / steps, edge);
        for (let n = 0; n < 4; n++) {
          data.skinIndex.push(body.mesh.geometry.attributes.skinIndex.getComponent(nearest, n));
          data.skinWeight.push(body.mesh.geometry.attributes.skinWeight.getComponent(nearest, n));
        }
      }
    }
    for (let i = 0; i < steps; i++) {
      const a = first + i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  };
  strip([0, proud], [1, proud]); // its face
  strip([0, -sunk], [0, proud]); // upper edge
  strip([1, proud], [1, -sunk]); // lower edge
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  dress(body.mesh, geometry, new THREE.MeshStandardMaterial({ color: 0x0e0d0e, roughness: 0.45 }));
  return new THREE.Vector3(middle.x, WAIST, middle.z + radius[0][0] + proud);
}

/** The chrome buckle of her belt. */
function buckle(body: Body, front: THREE.Vector3) {
  const chrome = new THREE.MeshStandardMaterial({ color: 0xf2f4f8, metalness: 1, roughness: 0.12, envMap: studio(), envMapIntensity: 1.4 });
  const oval = (w: number, h: number) => new THREE.Path().absellipse(0, 0, w, h, 0, Math.PI * 2);
  const frame = new THREE.Shape(oval(0.019, 0.0145).getPoints(32));
  frame.holes.push(oval(0.014, 0.0095));
  const oblong = new THREE.ExtrudeGeometry(frame, { depth: 0.002, curveSegments: 32, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 3 });
  const pin = new THREE.BoxGeometry(0.022, 0.0025, 0.002).translate(0.006, 0, 0.0035).toNonIndexed();
  for (const part of [oblong, pin]) {
    part.translate(front.x, front.y, front.z + 0.002);
    const count = part.attributes.position.count;
    const hips = body.mesh.skeleton.bones.findIndex((one) => one.name === 'Hips');
    part.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: count }, () => [hips, 0, 0, 0]).flat(), 4));
    part.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4));
    dress(body.mesh, part, chrome);
  }
}

/** The darker knit of the collar and cuffs. */
const ribbed = () => new THREE.MeshStandardMaterial({ color: 0x4a111a, roughness: 0.95, normalMap: grain(64, 1, 24) });

/** Where a joint sits in the body as the file was made. */
function joint(mesh: THREE.SkinnedMesh, name: string) {
  const { bones, boneInverses } = mesh.skeleton;
  const bind = boneInverses[bones.findIndex((one) => one.name === name)].clone().invert();
  return new THREE.Vector3().setFromMatrixPosition(bind).applyMatrix4(mesh.bindMatrix.clone().invert());
}

/** The line of each forearm, from the elbow to the wrist. */
function forearms(mesh: THREE.SkinnedMesh) {
  return ['Left', 'Right'].map((side) => {
    const elbow = joint(mesh, `${side}ForeArm`);
    const wrist = joint(mesh, `${side}Hand`);
    return { elbow, axis: wrist.clone().sub(elbow).normalize(), length: elbow.distanceTo(wrist) };
  });
}

/** Where the sleeves end, as a share of the way from the elbow to the wrist. */
const CUFF = 0.9;

/** The ribbed cuffs, round the ends of the sleeves. */
function cuffs(body: Body, hems: THREE.Vector3[], material: THREE.Material) {
  for (const { elbow, axis, length } of forearms(body.mesh)) {
    const end = elbow.clone().addScaledVector(axis, length * CUFF);
    const near = hems.filter((p) => p.distanceTo(end) < 0.07);
    if (near.length < 6) continue;
    const middle = near.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(near.length);
    const a = new THREE.Vector3(0, 0, 1).projectOnPlane(axis).normalize();
    const b = axis.clone().cross(a);
    const far = near.map((p) => p.clone().sub(middle).projectOnPlane(axis).length()).sort((x, y) => x - y);
    const radius = far[Math.floor(far.length * 0.75)];
    const line = Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2;
      return middle.clone().addScaledVector(a, Math.cos(angle) * radius).addScaledVector(b, Math.sin(angle) * radius);
    });
    band(body, line, 0.032, 0.008, material, axis);
  }
}

/** The ribbed collar, lying along the neckline of her top. */
function collar(body: Body, hems: THREE.Vector3[]) {
  const neck = hems.filter((p) => p.y > 1.35 && Math.abs(p.x) < 0.11);
  const middle = new THREE.Box3().setFromPoints(neck).getCenter(new THREE.Vector3());
  const steps = 24;
  const sums = Array.from({ length: steps }, () => ({ far: 0, y: 0, count: 0 }));
  for (const p of neck) {
    const angle = Math.atan2(p.x - middle.x, p.z - middle.z);
    const sum = sums[(Math.round((angle / (Math.PI * 2)) * steps) + steps) % steps];
    [sum.far, sum.y, sum.count] = [sum.far + Math.hypot(p.x - middle.x, p.z - middle.z), sum.y + p.y, sum.count + 1];
  }
  const found = sums.map((sum, i) => ({ i, far: sum.far / sum.count, y: sum.y / sum.count })).filter((one) => one.far > 0);
  // evened out, for a clean round line
  const line = found.map((one, k) => {
    const [a, b] = [found[(k + found.length - 1) % found.length], found[(k + 1) % found.length]];
    const far = (a.far + 2 * one.far + b.far) / 4;
    const angle = (one.i / steps) * Math.PI * 2;
    return new THREE.Vector3(middle.x + Math.sin(angle) * far, (a.y + 2 * one.y + b.y) / 4, middle.z + Math.cos(angle) * far);
  });
  band(body, line, 0.018, 0.012, ribbed());
}

/**
 * Scalp seen between the hairs. A real parting is no ruled line: it is widest at the forehead, wanders
 * a little, and the hair comes out of it on either side in small uneven bunches, dark at the roots.
 */
function scalp() {
  const canvas = document.createElement('canvas');
  const [wide, long] = [128, 1024];
  [canvas.width, canvas.height] = [wide, long];
  const paint = penOf(canvas);
  let seed = 31;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wander = (y: number) => 5 * Math.sin(y * 0.013) + 3 * Math.sin(y * 0.041 + 1);
  // skin, in the shade of the hair at either side and fading under it
  for (let y = 0; y < long; y++) {
    const half = 30 + 5 * Math.sin(y * 0.05) + 4 * Math.sin(y * 0.17 + 2) + 3 * Math.sin(y * 0.43);
    const middle = wide / 2 + wander(y);
    const skin = paint.createLinearGradient(middle - half, 0, middle + half, 0);
    for (const [at, colour] of [[0, 'rgba(60, 38, 29, 0)'], [0.16, 'rgba(78, 51, 40, 1)'], [0.36, 'rgb(164, 131, 118)'], [0.5, 'rgb(186, 156, 144)'], [0.64, 'rgb(164, 131, 118)'], [0.84, 'rgba(78, 51, 40, 1)'], [1, 'rgba(60, 38, 29, 0)']] as const) skin.addColorStop(at, colour);
    paint.fillStyle = skin;
    paint.fillRect(middle - half, y, half * 2, 1);
  }
  // each hair out of its own root, lifting away to its side; they come in bunches, and a few cross
  for (let i = 0; i < 1500; i++) {
    const side = i % 2 ? 1 : -1;
    const y = random() * long;
    const bunch = 6 * Math.sin(y * 0.09 + side) + 5 * Math.sin(y * 0.27 + side * 2);
    const from = wide / 2 + wander(y) + side * (random() < 0.04 ? -6 : 15 + bunch * 0.8 + random() ** 0.7 * 15);
    paint.strokeStyle = `rgba(${44 + random() * 30}, ${28 + random() * 20}, ${20 + random() * 15}, ${0.75 + random() * 0.25})`;
    paint.lineWidth = 0.7 + random() * 1.3;
    paint.beginPath();
    paint.moveTo(from, y);
    paint.quadraticCurveTo(from + side * 12, y + 3, from + side * 64, y + 8 + random() * 22);
    paint.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The line of scalp that shows where the hair parts. */
function parting(body: Body, under: THREE.BufferGeometry[]) {
  const hit = probe(under);
  const data = { position: [] as number[], normal: [] as number[], uv: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const head = body.mesh.skeleton.bones.findIndex((one) => one.name === 'Head');
  const steps = 24;
  const index: number[] = [];
  /** How far out the hair reaches, this far forward from the top of her head. */
  const reach = (x: number, angle: number) => {
    const towards = new THREE.Vector3(0, Math.cos(angle), Math.sin(angle));
    const from = new THREE.Vector3(x, SKULL.centre.y, SKULL.centre.z).addScaledVector(towards, 0.3);
    return 0.3 - Math.min(...hit(from, towards.clone().negate()));
  };
  const at = (t: number) => THREE.MathUtils.lerp(-0.12, 1.17, t);
  /** It bends a little to the middle as it goes back. */
  const place = (t: number) => PART - 0.003 * (1 - t) ** 2;
  // on top of whatever hair is there, evened out so the line runs clean
  const raw = Array.from({ length: steps + 1 }, (_, i) => reach(place(i / steps), at(i / steps)));
  if (!raw.every(Number.isFinite)) return;
  const high = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 1), i + 2)));
  const far = high.map((_, i) => {
    const some = high.slice(Math.max(0, i - 2), i + 3);
    return some.reduce((sum, r) => sum + r, 0) / some.length;
  });
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // open at the forehead, closing within a few centimetres
    const half = 0.0062 * THREE.MathUtils.smoothstep(t, 0.42, 1) + 0.0005;
    const radius = far[i] + 0.0019;
    for (const edge of [-1, 1]) {
      data.position.push(place(t) + edge * half, SKULL.centre.y + Math.cos(at(t)) * radius, SKULL.centre.z + Math.sin(at(t)) * radius);
      data.normal.push(0, Math.cos(at(t)), Math.sin(at(t)));
      data.uv.push((edge + 1) / 2, t);
      data.skinIndex.push(head, 0, 0, 0);
      data.skinWeight.push(1, 0, 0, 0);
    }
    if (i) {
      const a = (i - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normal, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(data.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(data.skinWeight, 4));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setIndex(index);
  dress(body.mesh, geometry, new THREE.MeshLambertMaterial({ map: scalp(), color: 0xd6cbc6, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide }));
}

/**
 * Shades the skin of her head and neck as one soft surface: in the file it breaks where pieces of the
 * texture meet, and has small dents. Each point takes after its neighbours a few times over.
 */
function soften({ mesh, weld, triangles }: Body) {
  const { position, normal } = mesh.geometry.attributes;
  const isOurs = (i: number) => position.getY(i) > 1.37;
  let ways = new Map<number, THREE.Vector3>();
  const near = new Map<number, Set<number>>();
  for (let i = 0; i < position.count; i++) {
    if (!isOurs(i)) continue;
    const sum = ways.get(weld[i]) ?? new THREE.Vector3();
    ways.set(weld[i], sum.add(new THREE.Vector3().fromBufferAttribute(normal, i)));
  }
  for (const way of ways.values()) way.normalize();
  for (const corners of triangles) {
    if (!corners.every(isOurs)) continue;
    const [a, b, c] = corners.map((i) => weld[i]);
    for (const [from, to] of [[a, b], [b, c], [c, a], [b, a], [c, b], [a, c]]) {
      if (!near.has(from)) near.set(from, new Set());
      near.get(from)!.add(to);
    }
  }
  for (let pass = 0; pass < 12; pass++) {
    ways = new Map([...ways].map(([i, way]) => {
      const sum = way.clone();
      const others = near.get(i);
      for (const other of others ?? []) sum.addScaledVector(ways.get(other)!, 1 / others!.size);
      return [i, sum.normalize()];
    }));
  }
  for (let i = 0; i < position.count; i++) if (isOurs(i)) normal.setXYZ(i, ...ways.get(weld[i])!.toArray());
}

/** Returns her skin, and her hair for the view through her eyes to leave out. */
export function dressCarol(model: THREE.Object3D) {
  let found: THREE.SkinnedMesh | undefined;
  model.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) found = node;
  });
  const mesh = found!;

  // how far inside each garment a point is: the least of the things it asks for
  const jeans: Garment['field'] = ({ share }, i, p) =>
    Math.min(p.y - 0.09, 1.036 - p.y, (share(i, /Hips|UpLeg|Leg$|Foot|Spine02/) - 0.5) * 0.2, (0.1 - share(i, /Arm|Hand/)) * 0.2);
  const top: Garment['field'] = (body, i, p) =>
    // a round neck, a little higher towards the shoulders
    Math.min(1.405 + 0.35 * Math.min(Math.abs(p.x), 0.14) - p.y, clothed(body, i, p));
  const arms = forearms(mesh);
  const clothed: Garment['field'] = ({ share }, i, p) => {
    const { elbow, axis, length } = arms[p.x > 0 === arms[0].elbow.x > 0 ? 0 : 1];
    const along = p.clone().sub(elbow).dot(axis) / length;
    return Math.max(
      // down the arms to just short of the wrists
      Math.min((share(i, /Arm|Hand/) - 0.3) * 0.2, (CUFF - along) * length),
      // and from the foot of the neck down to the hips, tucked well into the jeans
      Math.min(p.y - 0.975, (0.3 - share(i, /Head|Hand/)) * 0.2),
    );
  };
  undoBun(mesh);
  lowerCrown(mesh);
  tuckEars(mesh);
  cinch(readBody(mesh));
  // where the hair begins over her forehead: a clean arch, coming down at the temples over
  // the dark hair painted there
  const hairline: Garment['field'] = (_, i, p) => p.y - edge(p.x);
  for (const field of [jeans, top, hairline]) cut(mesh, field);
  cut(mesh, ...FACE_CUTS.map((height): Garment['field'] => (_, __, p) => height(p)));
  partLips(mesh);

  const body = readBody(mesh);
  soften(body);
  const hidden = new Set<number[]>();
  const put = (garment: Garment) => {
    const made = wear(body, garment);
    made.hidden.forEach((corners) => hidden.add(corners));
    return made;
  };

  const trousers = put({
    material: new THREE.MeshStandardMaterial({ map: load('denim_diff', true), normalMap: load('denim_nor'), color: 0x737b8c, roughness: 0.85 }),
    field: jeans,
    // close on the hips, straight and loose from the knee down
    gap: (p) => 0.006 + 0.014 * THREE.MathUtils.smoothstep(0.7 - p.y, 0, 0.35),
    smoothing: 5,
    tile: 0.22,
  });
  const sweater = put({
    material: new THREE.MeshStandardMaterial({ color: 0x5a1620, roughness: 0.92, normalMap: grain(128, 0.7, 1) }),
    field: top,
    // inside the jeans it lies closer than they do, so as not to show through
    gap: (p) => 0.015 - 0.009 * THREE.MathUtils.smoothstep(1.11 - p.y, 0, 0.08) - 0.004 * THREE.MathUtils.smoothstep(1.045 - p.y, 0, 0.012),
    smoothing: 5,
    tile: 0.12,
  });
  // by the cuffs some long triangles of skin run far up the sleeve, and would show through it
  for (const corners of body.triangles) {
    const deep = corners.map((i) => clothed(body, i, new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i)));
    if (corners.every((i) => Math.abs(mesh.geometry.attributes.position.getX(i)) > 0.3) && Math.min(...deep) > -1e-5 && Math.max(...deep) > 0.012) hidden.add(corners);
  }
  shoe(body);
  buckle(body, belt(body, [trousers.geometry, sweater.geometry]));

  // the painted hair on top, redone to match what hangs from it
  const isHair = paintedHair(mesh);
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const crown = put({
    material: createHairMaterial({ map: strands(random, '#8f8f8f'), color: HAIR }),
    // and the whole of the top, over the middle parting painted there
    field: (b, i, p) => {
      if (p.z > 0.02 && p.y > 1.56 && Math.abs(p.x) < 0.085) return THREE.MathUtils.clamp(hairline(b, i, p) * 300, -1, 1);
      return isHair(i, p) || (p.y > 1.63 && p.z <= 0.02) ? 1 : -1;
    },
    gap: 0.0025,
    smoothing: 1,
    // flowing from the parting down round the head
    tile: (p) => [p.z * 9, (Math.abs(p.x - PART) + (1.69 - p.y)) * 3],
  });
  flowFromParting(crown.geometry, PART);
  collar(body, sweater.hems);
  cuffs(body, sweater.hems, ribbed());
  const shoulders = measureShoulders(sweater.geometry);
  const locks = hair(mesh, [mesh.geometry, crown.geometry], shoulders);
  const bone = (name: string) => mesh.skeleton.bones.findIndex((one) => one.name === name);
  const front = createHairline([mesh.geometry, crown.geometry], shoulders, SKULL.centre, PART, bone('Head'), bone('Spine'));
  const frontPiece = dress(mesh, front, lockMaterial(random));
  parting(body, [mesh.geometry, crown.geometry, locks.geometry, front]);
  dye(body);

  // and the feet are inside shoes and socks, the waist under top, jeans and belt
  const height = mesh.geometry.attributes.position;
  const waist = (i: number) => Math.abs(height.getY(i) - 1.028) < 0.04 && body.share(i, /Arm|Hand/) < 0.1;
  const index = body.triangles.filter((corners) => !hidden.has(corners) && !corners.every((i) => height.getY(i) < 0.17) && !corners.every(waist)).flat();
  mesh.geometry.setIndex(index);

  // skin is soft and smooth, never glossy
  const skin = mesh.material as THREE.MeshStandardMaterial;
  skin.metalness = 0;
  skin.metalnessMap = null;
  skin.roughness = 0.8;
  skin.roughnessMap = null;
  skin.normalMap = null;
  skin.envMapIntensity = 0.5;
  return { skin: mesh, hair: [locks, frontPiece] };
}
