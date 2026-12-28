import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPhotoMaterial } from '../../../shared/materials';
import type { Builder } from '../../../shared/builder';
import { litAsOne, loadCutOut } from '../../../shared/cut-out';
import { sway } from '../../../shared/sway';

/** Where the middle of the crown is, for the light to fall on it as on one round thing. */
const CROWN = new THREE.Vector3(0, 4.9, 0);

/** A bough that tapers and bends through the points given. */
function tube(points: THREE.Vector3[], thick: number, thin: number, sides: number) {
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, 1, sides);
  const { position, normal, uv } = geometry.attributes;
  const rings = points.length * 2;
  let long = 0;
  for (let i = 1; i < points.length; i++) long += points[i].distanceTo(points[i - 1]);
  for (let i = 0; i < position.count; i++) {
    const along = Math.floor(i / (sides + 1)) / rings;
    const radius = thick + (thin - thick) * along;
    // each vertex was laid one metre out from the middle line
    for (const axis of ['X', 'Y', 'Z'] as const) position[`set${axis}`](i, position[`get${axis}`](i) - normal[`get${axis}`](i) * (1 - radius));
    uv.setXY(i, uv.getY(i) * Math.max(1, Math.round(thick * 10)), (along * long) / 1.2);
  }
  return geometry;
}

/** One tree: a trunk, boughs that fork twice and sprays of leaves at the ends of them. */
function grow(seed: number) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wood: THREE.BufferGeometry[] = [];
  const cards: THREE.BufferGeometry[] = [];
  const tint = new THREE.Color();

  const spray = (at: THREE.Vector3, way: THREE.Vector3) => {
    const size = 0.95 + random() * 0.55;
    const card = new THREE.PlaneGeometry(size, size, 1, 1).translate(0, size * 0.42, 0);
    const turn = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, way.clone().normalize());
    card.rotateY(random() * Math.PI * 2).applyQuaternion(turn).translate(at.x, at.y, at.z);
    const { position, normal } = card.attributes;
    const color = new Float32Array(position.count * 3);
    const out = new THREE.Vector3();
    const [hue, light] = [0.22 + random() * 0.05, 0.8 + random() * 0.35];
    for (let i = 0; i < position.count; i++) {
      out.fromBufferAttribute(position, i).sub(CROWN);
      // dark deep in the crown and underneath, where no light gets to
      const open = THREE.MathUtils.clamp(out.length() / 2.6, 0, 1) * 0.65 + THREE.MathUtils.clamp(out.y / 4 + 0.5, 0, 1) * 0.35;
      tint.setHSL(hue, 0.25, 0.86).multiplyScalar(light * (0.3 + 0.7 * open));
      tint.toArray(color, i * 3);
      out.normalize();
      normal.setXYZ(i, out.x, out.y + 0.25, out.z);
    }
    card.setAttribute('color', new THREE.BufferAttribute(color, 3));
    cards.push(card);
  };

  const bough = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, depth: number) => {
    const points = [from.clone()];
    const heading = way.clone().normalize();
    for (let i = 0; i < 3; i++) {
      heading.add(new THREE.Vector3((random() - 0.5) * 0.45, 0.1 + (random() - 0.5) * 0.25, (random() - 0.5) * 0.45)).normalize();
      points.push(points[i].clone().addScaledVector(heading, long / 3));
    }
    wood.push(tube(points, thick, thick * 0.45, depth ? 4 : 6));
    const curve = new THREE.CatmullRomCurve3(points);
    const aside = () => heading.clone().multiplyScalar(0.7).add(new THREE.Vector3(random() - 0.5, (random() - 0.35) * 0.9, random() - 0.5).multiplyScalar(1.7)).normalize();
    if (depth < 1) for (let i = 0; i < 4; i++) bough(curve.getPoint(0.42 + i * 0.18), aside(), long * (0.5 + random() * 0.2), thick * 0.45, depth + 1);
    const sprays = depth ? 7 : 5;
    for (let i = 0; i < sprays; i++) spray(curve.getPoint(0.4 + (0.6 * (i + 1)) / sprays), aside());
  };

  const lean = [(random() - 0.5) * 0.3, (random() - 0.5) * 0.3];
  const trunk = [[0, -0.1], [0.3, 0.9], [0.6, 1.9], [0.9, 2.9], [1.2, 4]].map(([share, y]) => new THREE.Vector3(lean[0] * share + Math.sin(y * 1.7 + seed) * 0.04, y, lean[1] * share));
  wood.push(tube(trunk, 0.19, 0.1, 9), tube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0.01, 0.45, 0)], 0.3, 0.17, 9));
  const count = 6;
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * Math.PI * 2 + random() * 0.6;
    const rise = i % 2 ? 0.55 : 1.05;
    bough(trunk[i % 2 ? 3 : 4].clone().setY(2.55 + i * 0.26), new THREE.Vector3(Math.cos(turn), rise, Math.sin(turn)), 1.7 + random() * 0.5, 0.075, 0);
  }
  bough(trunk[4], new THREE.Vector3(0, 1, 0), 1.9, 0.085, 0);
  return { wood: mergeGeometries(wood), leaves: mergeGeometries(cards) };
}

/** Plants street trees at the spots given as [x, at], from the ground up. */
export function createTrees(builder: Builder, z: number) {
  const kinds = [31, 577, 9203].map(grow);
  const bark = createPhotoMaterial('bark', 1, 1, 0x8f8478);
  const leaves = litAsOne(sway(new THREE.MeshLambertMaterial({ map: loadCutOut('leaves'), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true }), 0.07, 'smoothstep(2.5, 7.0, position.y)', { kind: 'tree' }));
  const { random } = builder;
  const item = new THREE.Object3D();
  let next = 0;
  return (trees: [number, number][]) => {
    const kind = kinds[next++ % kinds.length];
    const [wood, crowns] = [new THREE.InstancedMesh(kind.wood, bark, trees.length), new THREE.InstancedMesh(kind.leaves, leaves, trees.length)];
    trees.forEach(([x, at], i) => {
      const size = 0.88 + random() * 0.26;
      item.position.set(x, 0.1, z + at);
      item.rotation.y = random() * Math.PI * 2;
      item.scale.set(size, size * (0.95 + random() * 0.14), size);
      item.updateMatrix();
      for (const mesh of [wood, crowns]) mesh.setMatrixAt(i, item.matrix);
    });
    wood.castShadow = wood.receiveShadow = true;
    builder.scene.add(wood, crowns);
  };
}
