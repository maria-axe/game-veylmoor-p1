import * as THREE from 'three';
import { CHAINS, LINKS, moveHair } from './hair-physics';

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

function readBody(mesh: THREE.SkinnedMesh): Body {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map((bone) => bone.name);
  const places = new Map<string, number>();
  const weld = new Int32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 2000)).join();
    if (!places.has(key)) places.set(key, i);
    weld[i] = places.get(key)!;
  }
  const index = mesh.geometry.index!;
  const triangles = Array.from({ length: index.count / 3 }, (_, t) => [0, 1, 2].map((k) => index.getX(t * 3 + k)));
  const share = (i: number, wanted: RegExp) => {
    let sum = 0;
    for (let k = 0; k < 4; k++) if (wanted.test(names[skinIndex.getComponent(i, k)])) sum += skinWeight.getComponent(i, k);
    return sum;
  };
  return { mesh, share, weld, triangles };
}

/**
 * Cuts the skin along the line where field turns from negative to positive, adding points there,
 * so that a garment can end in a clean hem instead of following the triangles.
 */
function cut(mesh: THREE.SkinnedMesh, field: (body: Body, i: number, at: THREE.Vector3) => number) {
  const body = readBody(mesh);
  const source = mesh.geometry.attributes;
  const names = Object.keys(source);
  const data = names.map((name) => Array.from({ length: source[name].count }, (_, i) => Array.from({ length: source[name].itemSize }, (_, k) => source[name].getComponent(i, k))));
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
  const index: number[] = [];
  for (const corners of body.triangles) {
    const inside = corners.map((i) => values[i] > 0);
    const count = inside.filter(Boolean).length;
    if (count === 0 || count === 3) {
      index.push(...corners);
      continue;
    }
    // turn the triangle round until the lone corner comes first
    const lone = inside.indexOf(count === 1);
    const [a, b, c] = [0, 1, 2].map((k) => corners[(lone + k) % 3]);
    const [ab, ac] = [between(a, b), between(a, c)];
    index.push(a, ab, ac, ab, b, c, ab, c, ac);
  }
  const geometry = new THREE.BufferGeometry();
  names.forEach((name, n) => {
    const flat = data[n].flat();
    const array = name === 'skinIndex' ? new Uint16Array(flat) : new Float32Array(flat);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, source[name].itemSize));
  });
  geometry.setIndex(index);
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

/** A sneaker built round each foot: canvas over a rubber sole, with a rubber toe cap and laces. */
function shoe(body: Body) {
  const { mesh } = body;
  const position = mesh.geometry.attributes.position;
  const { bones, boneInverses } = mesh.skeleton;
  const bone = (name: string) => bones.findIndex((one) => one.name === name);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.85, normalMap: grain(128, 0.9, 6) });
  const rubber = new THREE.MeshStandardMaterial({ color: 0xc9c6bb, roughness: 0.6 });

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
      return { middle: THREE.MathUtils.lerp(a.middle, b.middle, k), half: THREE.MathUtils.lerp(a.half, b.half, k) * Math.max(0.002, round) };
    };

    const [ankle, ball] = [bone(`${name}Foot`), bone(`${name}ToeBase`)];
    const bend = THREE.MathUtils.lerp(heel, toe, 0.68);
    /** A tube of rings from heel to toe, between two heights of the cross section. */
    const part = (material: THREE.Material, from: number, to: number, floor: (top: number) => number, roof: (top: number) => number, wider: number) => {
      const rings = 28;
      const around = 24;
      const data = { position: [] as number[], uv: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
      const index: number[] = [];
      for (let i = 0; i <= rings; i++) {
        const t = from + ((to - from) * i) / rings;
        const z = THREE.MathUtils.lerp(heel, toe, t);
        const { middle, half } = sizeAt(t);
        const top = heightAt(t);
        const [y0, y1] = [floor(top), roof(top)];
        for (let k = 0; k <= around; k++) {
          const angle = (k / around) * Math.PI * 2;
          const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6;
          data.position.push(middle + square(Math.cos(angle)) * half * wider, (y0 + y1) / 2 + (square(Math.sin(angle)) * (y1 - y0)) / 2, z);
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
    part(cloth, 0.01, 0.99, () => SOLE - 0.006, (top) => Math.max(top, SOLE), 1);
    part(rubber, 0, 1, () => 0, () => SOLE, 1.07);
    part(rubber, 0.78, 1, () => SOLE - 0.006, (top) => top + 0.002, 1.02);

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
  const paint = canvas.getContext('2d', { willReadFrequently: true })!;
  paint.drawImage(map, 0, 0);
  const pixels = paint.getImageData(0, 0, map.width, map.height).data;
  const { uv } = mesh.geometry.attributes;
  return (i: number, at: THREE.Vector3) => {
    // not the brows, eyes and lashes
    if (at.y < 1.5 || (at.z > 0.05 && at.y < 1.625)) return false;
    const x = Math.min(map.width - 1, Math.max(0, Math.floor(uv.getX(i) * map.width)));
    const y = Math.min(map.height - 1, Math.max(0, Math.floor(uv.getY(i) * map.height)));
    const k = (y * map.width + x) * 4;
    return pixels[k] * 0.3 + pixels[k + 1] * 0.6 + pixels[k + 2] * 0.1 < 75;
  };
}

/** One colour for all her hair, on top and hanging. */
const HAIR = 0x4a2b1d;

/** The skull under her hair, as the file was made. */
const SKULL = { centre: new THREE.Vector3(0.004, 1.565, 0), x: 0.09, y: 0.114, z: 0.112 };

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
  const paint = canvas.getContext('2d')!;
  if (ground) {
    paint.fillStyle = ground;
    paint.fillRect(0, 0, 128, 512);
  }
  for (let i = 0; i < 170; i++) {
    const x = 8 + random() * 112;
    const light = 90 + random() * 165;
    paint.strokeStyle = `rgb(${light}, ${light}, ${light})`;
    paint.lineWidth = 0.8 + random() * 1.6;
    paint.beginPath();
    paint.moveTo(x, 0);
    paint.bezierCurveTo(x + random() * 14 - 7, 170, x + random() * 14 - 7, 340, x + random() * 20 - 10, 300 + random() * 212);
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

/** Loose hair, in thin locks from the crown to the middle of her back. */
function hair(mesh: THREE.SkinnedMesh, model: THREE.Object3D) {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { bones } = mesh.skeleton;
  const head = bones.findIndex((one) => one.name === 'Head');
  const chest = bones.findIndex((one) => one.name === 'Spine');
  const data = { position: [] as number[], uv: [] as number[], color: [] as number[], strand: [] as number[], skinIndex: [] as number[], skinWeight: [] as number[] };
  const index: number[] = [];
  const locks = 300;
  const steps = 22;
  const { centre } = SKULL;
  const { smoothstep, lerp } = THREE.MathUtils;
  const sums = Array.from({ length: CHAINS * LINKS }, () => ({ at: new THREE.Vector3(), count: 0 }));

  for (let lock = 0; lock < locks; lock++) {
    // round the head from one temple to the other, the face left clear
    const side = lock % 2 ? 1 : -1;
    const around = lerp(1.42, Math.PI, random());
    const layer = random();
    const out = 1.015 + layer * 0.08;
    const start = 0.08 + random() * 0.5;
    const end = 1.2 + random() * 0.17;
    // some locks catch more light than others
    const tone = 0.7 + random() ** 2 * 0.7;
    const width = 0.012 + random() * 0.016;
    const wave = random() * Math.PI * 2;
    const first = data.position.length / 3;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      let x: number;
      let y: number;
      let z: number;
      let angle = around;
      if (t < 0.4) {
        // lying on the skull, from the parting down to its widest
        const down = lerp(start, Math.PI / 2, t / 0.4);
        x = Math.sin(angle) * Math.sin(down) * SKULL.x * out * side + centre.x;
        y = Math.cos(down) * SKULL.y * out + centre.y;
        z = Math.cos(angle) * Math.sin(down) * SKULL.z * out + centre.z;
      } else {
        // then hanging, swept behind the shoulders
        const fall = (t - 0.4) / 0.6;
        y = lerp(centre.y, end, fall);
        angle = lerp(around, Math.PI - (Math.PI - around) * 0.7, smoothstep(fall, 0.05, 0.6));
        const spread = out * (1 - 0.16 * smoothstep(fall, 0.3, 1));
        x = Math.sin(angle) * SKULL.x * spread * side + centre.x + Math.sin(wave + fall * 7) * 0.007 * fall;
        z = Math.cos(angle) * SKULL.z * out + centre.z;
        const next = Math.max(1, BACK.findIndex(([at]) => at >= y));
        const [[a, near], [b, far]] = [BACK[next - 1], BACK[next]];
        const skin = lerp(near, far, THREE.MathUtils.clamp((y - a) / (b - a), 0, 1));
        z = lerp(z, Math.min(z, skin - 0.01 - layer * 0.02), smoothstep(fall, 0.1, 0.45));
      }
      const half = (width / 2) * (1 - 0.85 * smoothstep(t, 0.65, 1));
      // a soft band of shine across the crown, and another lower down
      const shine = tone * (1 + 0.25 * Math.exp(-(((t - 0.72) / 0.12) ** 2)));
      const low = 1 - smoothstep(y, 1.36, 1.5);
      for (const edge of [-1, 1]) {
        data.position.push(x + Math.cos(angle) * side * edge * half, y, z - Math.sin(angle) * edge * half);
        data.uv.push((edge + 1) / 2, t);
        data.color.push(shine, shine, shine);
        // which chains and which of their points carry it
        const chain = ((side * (Math.PI - around)) / 1.72 / 2 + 0.5) * (CHAINS - 1);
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
    for (let step = 0; step < steps; step++) {
      const a = first + step * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.color, 3));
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
  // without gloss: seen edge on, it turned the outer locks into a grey veil
  const material = new THREE.MeshLambertMaterial({ map: strands(random), color: HAIR, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection;');
  };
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
  const paint = canvas.getContext('2d')!;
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

/** The chrome buckle of her belt. */
function buckle(body: Body, gap: number) {
  const position = body.mesh.geometry.attributes.position;
  const front = new THREE.Vector3(0, WAIST, 0);
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getY(i) - WAIST) < 0.02 && Math.abs(position.getX(i)) < 0.03) front.z = Math.max(front.z, position.getZ(i));
  }
  front.z += gap;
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

/** Returns her hair, for the view through her eyes to leave out. */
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
      // and from the hips to the foot of the neck
      Math.min(p.y - 1.02, (0.3 - share(i, /Head|Hand|Leg/)) * 0.2),
    );
  };
  undoBun(mesh);
  const strap: Garment['field'] = ({ share }, i, p) => Math.min(p.y - (WAIST - 0.014), WAIST + 0.014 - p.y, (0.1 - share(i, /Arm|Hand/)) * 0.2);
  cinch(readBody(mesh));
  for (const field of [jeans, top, strap]) cut(mesh, field);

  const body = readBody(mesh);
  const hidden = new Set<number[]>();
  const put = (garment: Garment) => {
    const made = wear(body, garment);
    made.hidden.forEach((corners) => hidden.add(corners));
    return made.hems;
  };

  put({
    material: new THREE.MeshStandardMaterial({ map: load('denim_diff', true), normalMap: load('denim_nor'), color: 0x737b8c, roughness: 0.85 }),
    field: jeans,
    // close on the hips, straight and loose from the knee down
    gap: (p) => 0.006 + 0.014 * THREE.MathUtils.smoothstep(0.7 - p.y, 0, 0.35),
    smoothing: 5,
    tile: 0.22,
  });
  const neckline = put({
    material: new THREE.MeshStandardMaterial({ color: 0x5a1620, roughness: 0.92, normalMap: grain(128, 0.7, 1) }),
    field: top,
    gap: (p) => 0.015 - 0.009 * THREE.MathUtils.smoothstep(1.11 - p.y, 0, 0.08),
    smoothing: 5,
    tile: 0.12,
  });
  shoe(body);
  put({
    material: new THREE.MeshStandardMaterial({ color: 0x0e0d0e, roughness: 0.45, normalMap: grain(128, 0.4, 1) }),
    field: strap,
    gap: 0.0095,
    smoothing: 0,
    tile: 0.05,
  });
  buckle(body, 0.0095);

  // the painted hair on top, redone to match what hangs from it
  const isHair = paintedHair(mesh);
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  put({
    material: new THREE.MeshLambertMaterial({ map: strands(random, '#8c8c8c'), color: HAIR }),
    field: (_, i, p) => (isHair(i, p) ? 1 : -1),
    gap: 0.004,
    smoothing: 1,
    // flowing from the parting down round the head
    tile: (p) => [(Math.abs(p.x) + p.z * 0.35) * 9, (1.69 - p.y) * 3],
  });
  collar(body, neckline);
  cuffs(body, neckline, ribbed());
  const locks = hair(mesh, model);

  // and the feet are inside the shoes, the waist under top, jeans and belt
  const height = mesh.geometry.attributes.position;
  const waist = (i: number) => Math.abs(height.getY(i) - 1.028) < 0.04 && body.share(i, /Arm|Hand/) < 0.1;
  const index = body.triangles.filter((corners) => !hidden.has(corners) && !corners.every((i) => height.getY(i) < 0.092) && !corners.every(waist)).flat();
  mesh.geometry.setIndex(index);

  // skin is soft and a little uneven, never glossy
  const skin = mesh.material as THREE.MeshStandardMaterial;
  skin.metalness = 0;
  skin.metalnessMap = null;
  skin.roughness = 1;
  skin.normalMap = grain(256, 0.16, 3);
  skin.envMapIntensity = 0.5;
  return locks;
}
