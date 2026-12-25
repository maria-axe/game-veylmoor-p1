import * as THREE from 'three';
import { isTouchDevice } from '../../../../core/settings';
import { loadModel } from '../../../shared/assets';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';
import type { RooftopMaterials } from './rooftop-materials';

/** Scanned plants, how tall the tallest of each gets and how often it is picked. */
const SPECIES = [
  { model: 'periwinkle_plant', height: 0.42, share: 0.3 },
  { model: 'flower_gazania', height: 0.46, share: 0.34 },
  { model: 'flower_ursinia', height: 0.42, share: 0.22 },
  { model: 'flower_empodium', height: 0.3, share: 0.14 },
];
const SOIL = 0.42;

/** Each file holds a few plants side by side: every one is centred and stood on the ground. */
async function loadPlants(model: string, height: number) {
  const scene = await loadModel(model);
  scene.updateMatrixWorld(true);
  const plants: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
    const material = (mesh.material as THREE.MeshStandardMaterial).clone();
    material.transparent = false; // the leaves are real shapes, not cut-outs
    // at night they would vanish: their own colours shine a little
    material.emissiveMap = material.map;
    material.emissive.set(0xffffff);
    material.emissiveIntensity = 0.22;
    plants.push({ geometry, material });
  });
  const tallest = Math.max(...plants.map(({ geometry }) => geometry.boundingBox!.max.y - geometry.boundingBox!.min.y));
  for (const { geometry } of plants) geometry.scale(height / tallest, height / tallest, height / tallest);
  return plants;
}

/** Flower planters around the terrace; all the copies of a plant are drawn at once. */
export function createFlowers(builder: Builder, z: number, { stone }: RooftopMaterials) {
  const { random } = builder;
  const soil = createMaterial({ color: 0x1c130d, roughness: 1 });
  const spots: THREE.Matrix4[][] = SPECIES.map(() => []);
  const dense = isTouchDevice() ? 9 : 24; // plants per square metre
  const up = new THREE.Vector3(0, 1, 0);

  const planter = (x: number, pz: number, width: number, depth: number) => {
    builder.roundedBox([width, 0.42, depth], stone, [x, 0.21, pz], 0.03);
    builder.box([width - 0.08, 0.02, depth - 0.08], soil, [x, SOIL, pz]);
    builder.solid([width, 0.85, depth], [x, 0.42, pz]);
    for (let i = Math.round(width * depth * dense); i > 0; i--) {
      let pick = random();
      const species = SPECIES.findIndex(({ share }) => (pick -= share) <= 0);
      const at = new THREE.Vector3(x + (random() - 0.5) * (width - 0.2), SOIL, pz + (random() - 0.5) * (depth - 0.2));
      const size = 0.75 + random() * 0.45;
      spots[Math.max(0, species)].push(
        new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(up, random() * Math.PI * 2), new THREE.Vector3(size, size, size)),
      );
    }
  };
  for (const x of [-4.5, -1.5, 1.5, 4.5, 7.5]) planter(x, z - 6.55, 2.2, 0.5);
  for (const pz of [z - 4, z - 0.8, z + 2.4]) planter(-5.55, pz, 0.5, 2.2);
  planter(5.6, z - 2.6, 1.6, 1.6);
  planter(9.6, z - 2.4, 0.5, 1.6);
  planter(9.6, z + 2.4, 0.5, 1.6);

  SPECIES.forEach(({ model, height }, kind) => {
    builder.loading.push(
      loadPlants(model, height).then((plants) => {
        plants.forEach(({ geometry, material }, variant) => {
          const own = spots[kind].filter((_, i) => i % plants.length === variant);
          const copies = new THREE.InstancedMesh(geometry, material, own.length);
          own.forEach((spot, i) => copies.setMatrixAt(i, spot));
          copies.receiveShadow = true;
          builder.scene.add(copies);
        });
      }),
    );
  });
  builder.place('potted_plant_02', { x: 8.9, z: z + 6.3, solid: true });
  builder.place('potted_plant_02', { x: 8.9, z: z - 5.6, solid: true });
}
