import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attendantVoice } from '../../../../audio/voice';
import { speak } from '../../../../player/mouth';
import type { Builder, Vec3 } from '../../../shared/builder';
import { paint } from '../paint';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const RED = '#8e1610';
/** The apron, in metres of the woman as the file was made: its foot, the top of the bib and half its width. */
const [HEM, BIB, HALF] = [0.6, 1.3, 0.19];
const WAIST = 1.03;

/** A point of her skin or hair, and the bones that carry it. */
interface Vertex {
  at: THREE.Vector3;
  bones: number[];
  weights: number[];
}

/**
 * The triangles of some of her meshes, read while she stands as the file was made; only those nearer to her middle
 * than `within`, so as to leave out the arms, held away from the body.
 */
function surface(meshes: THREE.SkinnedMesh[], within = Infinity) {
  const vertices: Vertex[] = [];
  const triangles: THREE.Triangle[] = [];
  for (const { geometry } of meshes) {
    const { position, skinIndex, skinWeight } = geometry.attributes;
    const first = vertices.length;
    for (let i = 0; i < position.count; i++)
      vertices.push({
        at: new THREE.Vector3().fromBufferAttribute(position, i),
        bones: [0, 1, 2, 3].map((c) => skinIndex.getComponent(i, c)),
        weights: [0, 1, 2, 3].map((c) => skinWeight.getComponent(i, c)),
      });
    const index = geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => vertices[first + index.getX(i + k)].at);
      if ([a, b, c].every((point) => Math.abs(point.x) < within)) triangles.push(new THREE.Triangle(a, b, c));
    }
  }
  const nearest = (point: THREE.Vector3) => vertices.reduce((best, one) => (one.at.distanceToSquared(point) < best.at.distanceToSquared(point) ? one : best));
  /** How far a ray goes before it is clear of her: 0 if it meets nothing. */
  const reach = (ray: THREE.Ray) => {
    const hit = new THREE.Vector3();
    let far = 0;
    for (const { a, b, c } of triangles) if (ray.intersectTriangle(a, b, c, false, hit)) far = Math.max(far, ray.origin.distanceTo(hit));
    return far;
  };
  return { triangles, nearest, reach };
}

/** Takes for a piece of cloth the bones of what lies under it; between the legs, of both of them. */
function follow(geometry: THREE.BufferGeometry, body: ReturnType<typeof surface>) {
  const position = geometry.attributes.position;
  const bones = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const isSkirt = point.y < 0.92 && Math.abs(point.x) < 0.09;
    const share = isSkirt ? point.x / 0.18 + 0.5 : 0;
    const under = isSkirt
      ? ([-0.09, 0.09].map((x, side) => [body.nearest(point.clone().setX(x)), side ? share : 1 - share]) as [Vertex, number][])
      : ([[body.nearest(point), 1]] as [Vertex, number][]);
    const sum = new Map<number, number>();
    for (const [vertex, part] of under) vertex.bones.forEach((bone, k) => sum.set(bone, (sum.get(bone) ?? 0) + vertex.weights[k] * part));
    const kept = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = kept.reduce((all, [, weight]) => all + weight, 0);
    kept.forEach(([bone, weight], k) => {
      bones[i * 4 + k] = bone;
      weights[i * 4 + k] = weight / total;
    });
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
}

/** A sheet through rows of points, each row as long as the others. */
function sheet(rows: THREE.Vector3[][], uv: (point: THREE.Vector3) => [number, number]) {
  const wide = rows[0].length;
  const points = rows.flat();
  const index: number[] = [];
  for (let r = 0; r < rows.length - 1; r++)
    for (let c = 0; c < wide - 1; c++) {
      const a = r * wide + c;
      index.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
    }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap(uv), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Red cloth with a stitched edge, a pocket in front and the name of the shop on the bib. */
function cloth(name: string) {
  return paint(256, 512, (draw) => {
    const y = (height: number) => ((BIB - height) / (BIB - HEM)) * 512;
    draw.fillStyle = RED;
    draw.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 3000; i++) {
      draw.fillStyle = i % 2 ? '#0000000c' : '#ffffff05';
      draw.fillRect((i * 97) % 256, (i * 57) % 512, 1, 3);
    }
    draw.strokeStyle = '#00000055';
    draw.lineWidth = 3;
    draw.setLineDash([7, 4]);
    draw.strokeRect(46, y(0.9), 164, y(0.76) - y(0.9));
    draw.strokeRect(128, y(0.9), 0, y(0.76) - y(0.9));
    draw.strokeRect(6, y(HEM + 0.025), 244, 0);
    draw.fillStyle = '#efe6d2';
    draw.textAlign = 'center';
    draw.font = 'bold 22px sans-serif';
    draw.fillText(name, 128, y(1.215));
  });
}

/** Bib and skirt, the strap round the neck and the tie round the waist, all one piece that moves with her. */
function apron(body: ReturnType<typeof surface>, neck: THREE.Vector3, material: THREE.Material) {
  /** The front of her at a place, or nothing where she is not. */
  const front = (x: number, y: number) => {
    const far = body.reach(new THREE.Ray(new THREE.Vector3(x, y, -0.6), new THREE.Vector3(0, 0, 1)));
    return far ? far - 0.6 : -Infinity;
  };
  const [columns, lines] = [17, 29];
  const half = (y: number) => (y < WAIST ? HALF - Math.max(0, y - 0.9) * 0.3 : THREE.MathUtils.mapLinear(y, WAIST, BIB, 0.125, 0.092));
  const heights = Array.from({ length: lines }, (_, r) => THREE.MathUtils.lerp(HEM, BIB, r / (lines - 1)));
  const depth = heights.map((y) => Array.from({ length: columns }, (_, c) => front(((c / (columns - 1)) * 2 - 1) * half(y), y)));
  // cloth bridges the hollows: each point as far out as its neighbours, and below the hips it falls straight
  const out = depth.map((row, r) => row.map((_, c) => Math.max(...[-2, -1, 0, 1, 2].map((d) => depth[r][c + d] ?? -Infinity), depth[r - 1]?.[c] ?? -Infinity, depth[r + 1]?.[c] ?? -Infinity)));
  for (let r = lines - 2; r >= 0; r--) if (heights[r] < 0.95) out[r] = out[r].map((z, c) => Math.max(z, out[r + 1][c] - 0.004));
  const rows = heights.map((y, r) => out[r].map((z, c) => new THREE.Vector3(((c / (columns - 1)) * 2 - 1) * half(y), y, z + 0.014)));
  const plain = (): [number, number] => [0.02, 0.5];
  const pieces = [sheet(rows, ({ x, y }) => [x / (HALF * 2) + 0.5, (y - HEM) / (BIB - HEM)])];

  // the strap, up from the corners of the bib and round behind the neck
  const ahead = (x: number, y: number) => new THREE.Vector3(x, y, front(x, y) + 0.012);
  const half1 = [new THREE.Vector3(rows[lines - 1][columns - 2].x, BIB, rows[lines - 1][columns - 2].z), ahead(0.079, 1.35), ahead(0.07, 1.4), ahead(0.058, 1.44)];
  // under the collar and the tail of her hair
  const nape = new THREE.Vector3(0, 1.47, neck.z - 0.05);
  const beside = new THREE.Vector3(0.062, 1.468, (half1[3].z + nape.z) / 2);
  const path = [...half1, beside, nape, beside.clone().setX(-beside.x), ...half1.map((p) => p.clone().setX(-p.x)).reverse()];
  const strap = new THREE.CatmullRomCurve3(path).getPoints(48);
  pieces.push(sheet([strap.map((p) => p.clone().setX(p.x - 0.011)), strap.map((p) => p.clone().setX(p.x + 0.011))], plain));

  // the tie, all round her at the waist
  const middle = new THREE.Vector3(0, WAIST, -0.02);
  const round = Array.from({ length: 40 }, (_, i) => {
    const way = new THREE.Vector3(Math.sin((i / 40) * Math.PI * 2), 0, Math.cos((i / 40) * Math.PI * 2));
    return { way, far: body.reach(new THREE.Ray(middle, way)) };
  });
  const ring = (y: number) => Array.from({ length: 41 }, (_, i) => {
    const { way, far } = round[i % 40];
    const widest = Math.max(far, round[(i + 39) % 40].far, round[(i + 1) % 40].far);
    return way.clone().multiplyScalar(widest + 0.012).add(middle).setY(y);
  });
  pieces.push(sheet([ring(WAIST - 0.022), ring(WAIST + 0.022)], plain));
  // its knot behind
  const knot = new THREE.SphereGeometry(0.022, 8, 6).scale(1.5, 1, 0.8).translate(0, WAIST, ring(WAIST)[20].z - 0.008);
  const bare = knot.attributes.uv;
  for (let i = 0; i < bare.count; i++) bare.setXY(i, ...plain());
  pieces.push(knot);

  const geometry = mergeGeometries(pieces)!;
  follow(geometry, body);
  return new THREE.SkinnedMesh(geometry, material);
}

/** A baseball cap, level, shaped over the head and the hair as they are so that neither comes through. */
function cap(head: ReturnType<typeof surface>, eyes: THREE.Vector3) {
  const middle = new THREE.Vector3(0, eyes.y + 0.052, eyes.z - 0.085);
  const [round, up] = [32, 8];
  const way = (i: number, k: number) => {
    const [turn, rise] = [(i / round) * Math.PI * 2, (k / up) * (Math.PI / 2)];
    return new THREE.Vector3(Math.sin(turn) * Math.cos(rise), Math.sin(rise), Math.cos(turn) * Math.cos(rise));
  };
  const reach = Array.from({ length: up + 1 }, (_, k) => Array.from({ length: round }, (_, i) => head.reach(new THREE.Ray(middle, way(i, k)))));
  const size = (i: number, k: number) => Math.max(...[-1, 0, 1].flatMap((d) => [-1, 0, 1].map((e) => reach[THREE.MathUtils.clamp(k + e, 0, up)][(i + d + round) % round])));
  // behind, it does not follow the hair out to where it is tied: the tail comes through, as through any cap
  const around = (i: number, k: number) => {
    const isBehind = i > round / 4 && i < (round * 3) / 4;
    return isBehind ? Math.min(size(i, k), ((size(round / 4, k) + size((round * 3) / 4, k)) / 2) * 1.18) : size(i, k);
  };
  const crown = Array.from({ length: up + 1 }, (_, k) =>
    Array.from({ length: round + 1 }, (_, i) => way(i % round, k).multiplyScalar(around(i % round, k) + 0.006).add(middle)),
  );
  const flat = (): [number, number] => [0, 0];
  const pieces = [sheet(crown, flat)];
  // the peak: from the front of the band, curved across and dipping a little
  const span = 5;
  const edge = Array.from({ length: span * 2 + 1 }, (_, n) => crown[0][(n - span + round) % round]);
  const peak = [0, 0.35, 0.7, 1].map((along) =>
    edge.map((point, n) => {
      const side = (n - span) / span;
      const long = 0.078 * along * Math.sqrt(Math.max(0, 1 - side * side * 0.92));
      return point.clone().add(new THREE.Vector3(side * along * 0.012, 0.008 - along * 0.012 - side * side * along * 0.02, long));
    }),
  );
  pieces.push(sheet(peak, flat));
  const button = new THREE.SphereGeometry(0.011, 8, 6).scale(1, 0.6, 1).translate(...crown[up][0].toArray());
  pieces.push(button);
  return new THREE.Mesh(mergeGeometries(pieces)!, new THREE.MeshStandardMaterial({ color: RED, roughness: 0.75, side: THREE.DoubleSide }));
}

/** Puts on her the apron and the cap of the shop. */
function dress(model: THREE.Object3D, name: string) {
  const meshes: Record<string, THREE.SkinnedMesh> = {};
  model.traverse((node) => {
    node.frustumCulled = false;
    if (node instanceof THREE.SkinnedMesh) meshes[(node.material as THREE.Material).name] = node;
  });
  model.updateMatrixWorld(true);
  const { body, head, hair } = meshes;

  const bone = (end: string) => model.getObjectByName(`Bip01_${end}`)!;
  const at = (end: string) => bone(end).getWorldPosition(new THREE.Vector3());
  const tied = apron(surface([body, head], 0.21), at('Neck'), new THREE.MeshStandardMaterial({ map: cloth(name), roughness: 0.85, side: THREE.DoubleSide }));
  tied.frustumCulled = false;
  body.parent!.add(tied);
  tied.bind(body.skeleton, body.bindMatrix);

  const eyes = at('LEye').add(at('REye')).multiplyScalar(0.5);
  const hat = cap(surface([head, hair]), eyes);
  model.add(hat);
  hat.updateMatrixWorld();
  bone('Head').attach(hat);
}

const [AXIS, UP] = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)];
/** How far her jaw drops at the loudest of what she says, in radians, and how much narrower her mouth gets for an "o", in shares of itself. */
const [JAW, NARROW] = [0.1, 0.16];

/** Moves her mouth with her voice, by the bones of her face. */
function createSpeech(model: THREE.Object3D) {
  const bone = (name: string) => model.getObjectByName(`Bip01_${name}`)!;
  const jaw = bone('MJaw');
  const sides = ['LMouthCorner', 'RMouthCorner', 'LUpperlip', 'RUpperlip', 'LMouthBottom', 'RMouthBottom'].map(bone);
  // always from how they were: the clip does not put them back in every frame, and what was added to them would add up
  const shut = jaw.quaternion.clone();
  const apart = sides.map((side) => side.position.z);

  // it is dark in there, whatever light falls on her face
  const throat = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(0.021, 0.014, 0.012), new THREE.MeshBasicMaterial({ color: 0x1e0908 }));
  model.updateMatrixWorld(true);
  const [left, right] = ['LMouthCorner', 'RMouthCorner'].map((name) => bone(name).getWorldPosition(new THREE.Vector3()));
  throat.position.addVectors(left, right).multiplyScalar(0.5);
  const across = left.sub(right).normalize();
  throat.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), across);
  throat.position.addScaledVector(across.cross(UP).normalize(), -0.021).addScaledVector(UP, -0.006);
  throat.updateMatrixWorld();
  bone('Head').attach(throat);

  const now = { talk: 0, round: 0 };
  const drop = new THREE.Quaternion();
  let time = 0;
  /** Call after the clip has set her bones. */
  return (dt: number) => {
    time += dt;
    speak(now, attendantVoice(), time, dt);
    jaw.quaternion.copy(shut).multiply(drop.setFromAxisAngle(AXIS, JAW * now.talk * (1 - 0.35 * now.round)));
    sides.forEach((side, i) => (side.position.z = apart[i] * (1 - NARROW * now.round)));
  };
}

/**
 * The woman at the till: an avatar of Microsoft's Rocketbox library (see public/models/attendant), in the shop's
 * apron and cap, standing and waiting.
 */
export function buildAttendant(builder: Builder, position: Vec3, turn: number, name: string) {
  const group = builder.group(position, turn);
  let mixer: THREE.AnimationMixer | undefined;
  let speech: ReturnType<typeof createSpeech> | undefined;
  builder.loading.push(
    loader.loadAsync('models/attendant/woman.glb').then(({ scene, animations }) => {
      // while she still stands as the file was made
      dress(scene, name);
      mixer = new THREE.AnimationMixer(scene);
      mixer.clipAction(animations[0]).play();
      mixer.update(0);
      speech = createSpeech(scene);
      group.add(scene);
    }),
  );
  return {
    group,
    update(dt: number) {
      mixer?.update(dt);
      speech?.(dt);
    },
  };
}
