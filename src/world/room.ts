import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fabric, wallpaper, wood } from './textures';

export interface Interactable {
  readonly position: THREE.Vector3;
  /** Texto do botão; null quando não há o que fazer. */
  prompt(): string | null;
  use(): void;
}

type Vec3 = [number, number, number];

const mat = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...params });

export function buildRoom(scene: THREE.Scene, world: RAPIER.World, onDoorOpen: () => void) {
  const floor = mat({ map: wood([2, 2]), roughness: 0.6 });
  const darkWood = mat({ map: wood([1, 1], 16), roughness: 0.55 });
  const brass = mat({ color: 0xb08d4a, metalness: 0.8, roughness: 0.35 });
  const sheet = mat({ map: fabric('#b9b4a8') });
  const blanket = mat({ map: fabric('#4b1f27') });

  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, pos: Vec3, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (size: Vec3, material: THREE.Material, pos: Vec3, parent?: THREE.Object3D) => mesh(new THREE.BoxGeometry(...size), material, pos, parent);
  const soft = (size: Vec3, material: THREE.Material, pos: Vec3, radius = 0.08) => mesh(new RoundedBoxGeometry(...size, 3, radius), material, pos);
  const solid = (size: Vec3, pos: Vec3) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos));
  const wall = (size: Vec3, pos: Vec3) => {
    const length = Math.max(size[0], size[2]);
    box(size, mat({ map: wallpaper([length / 2, size[1] / 2]) }), pos).castShadow = false;
    solid(size, pos);
  };

  // Casca do quarto: x de -2.6 a 2.6, z de -2.5 a 2.8. A porta fica em x = 0.6.
  box([5.2, 0.2, 5.3], floor, [0, -0.1, 0.15]);
  solid([5.2, 0.2, 5.3], [0, -0.1, 0.15]);
  box([5.2, 0.1, 5.3], mat({ color: 0x3b3a37 }), [0, 2.75, 0.15]).castShadow = false;
  wall([5.2, 2.7, 0.2], [0, 1.35, 2.9]);
  wall([0.2, 2.7, 5.3], [-2.7, 1.35, 0.15]);
  wall([0.2, 2.7, 5.3], [2.7, 1.35, 0.15]);
  wall([2.6, 2.7, 0.2], [-1.3, 1.35, -2.6]);
  wall([1.4, 2.7, 0.2], [1.9, 1.35, -2.6]);
  wall([1.2, 0.5, 0.2], [0.6, 2.45, -2.6]);
  for (const [x, z, w, d] of [[0, 2.78, 5.2, 0.04], [-2.58, 0.15, 0.04, 5.3], [2.58, 0.15, 0.04, 5.3]]) box([w, 0.12, d], darkWood, [x, 0.06, z]);

  // Corredor atrás da porta
  box([1.6, 0.2, 3.6], floor, [0.6, -0.1, -4.3]);
  solid([1.6, 0.2, 3.6], [0.6, -0.1, -4.3]);
  wall([0.2, 2.7, 3.4], [-0.2, 1.35, -4.4]);
  wall([0.2, 2.7, 3.4], [1.4, 1.35, -4.4]);
  wall([1.6, 2.7, 0.2], [0.6, 1.35, -6.1]);

  // Cama, com a cabeceira na parede esquerda
  box([2.1, 0.25, 1.4], darkWood, [-1.52, 0.28, 0.9]);
  box([0.1, 1.2, 1.5], darkWood, [-2.54, 0.6, 0.9]);
  box([0.1, 0.65, 1.5], darkWood, [-0.45, 0.33, 0.9]);
  for (const z of [0.17, 1.63]) {
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.35, 10), darkWood, [-2.52, 0.68, z]);
    mesh(new THREE.SphereGeometry(0.075, 12, 8), darkWood, [-2.52, 1.4, z]);
  }
  soft([1.98, 0.2, 1.32], sheet, [-1.51, 0.5, 0.9]);
  soft([0.42, 0.14, 0.9], sheet, [-2.23, 0.66, 0.9], 0.07);
  soft([1.35, 0.12, 1.42], blanket, [-1.15, 0.62, 0.9], 0.05).rotation.y = 0.04;
  soft([0.3, 0.09, 1.38], sheet, [-1.8, 0.67, 0.9], 0.04).rotation.y = -0.06; // lençol dobrado
  solid([2.2, 0.8, 1.5], [-1.5, 0.4, 0.9]);

  // Mesa de cabeceira
  box([0.5, 0.05, 0.5], darkWood, [-2.3, 0.6, -0.2]);
  box([0.44, 0.2, 0.44], darkWood, [-2.3, 0.48, -0.2]);
  for (const x of [-2.49, -2.11]) for (const z of [-0.39, -0.01]) box([0.04, 0.4, 0.04], darkWood, [x, 0.2, z]);
  mesh(new THREE.SphereGeometry(0.025, 8, 6), brass, [-2.06, 0.48, -0.2]);
  solid([0.5, 0.62, 0.5], [-2.3, 0.31, -0.2]);

  // Abajur
  mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 16), brass, [-2.3, 0.645, -0.2]);
  mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 8), brass, [-2.3, 0.8, -0.2]);
  const shadeMaterial = mat({ color: 0x8a7a5a, side: THREE.DoubleSide, emissive: 0xffa548, emissiveIntensity: 0 });
  const shade = mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.22, 20, 1, true), shadeMaterial, [-2.3, 1.0, -0.2]);
  shade.castShadow = false;
  const lampLight = new THREE.PointLight(0xffa548, 0, 8);
  lampLight.position.set(-2.25, 1.02, -0.2);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(512, 512);
  lampLight.shadow.bias = -0.005;
  scene.add(lampLight);

  // Guarda-roupa na parede direita
  box([0.6, 2.1, 1.3], darkWood, [2.29, 1.05, -1.3]);
  box([0.68, 0.1, 1.4], darkWood, [2.27, 2.15, -1.3]);
  for (const z of [-1.62, -0.98]) box([0.03, 1.85, 0.58], darkWood, [1.975, 1.05, z]);
  for (const z of [-1.38, -1.22]) mesh(new THREE.SphereGeometry(0.03, 8, 6), brass, [1.93, 1.05, z]);
  solid([0.68, 2.2, 1.4], [2.27, 1.1, -1.3]);

  // Janela com luar, cortinas e moldura
  const sky = mesh(new THREE.PlaneGeometry(1.1, 1.2), new THREE.MeshBasicMaterial({ color: 0x1c2b4a, fog: false }), [2.59, 1.55, 1.2]);
  sky.rotation.y = -Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshBasicMaterial({ color: 0xcfd8e8, fog: false }), [2.585, 1.85, 1.4]).rotation.y = -Math.PI / 2;
  for (const y of [0.93, 1.55, 2.17]) box([0.08, 0.06, 1.2], darkWood, [2.57, y, 1.2]);
  for (const z of [0.62, 1.2, 1.78]) box([0.08, 1.3, 0.05], darkWood, [2.57, 1.55, z]);
  for (const z of [0.45, 1.95]) for (let fold = 0; fold < 3; fold++) {
    mesh(new THREE.CylinderGeometry(0.05, 0.075, 1.75, 8), blanket, [2.52, 1.45, z + (fold - 1) * 0.1]);
  }
  const moon = new THREE.SpotLight(0x8aa4e0, 14, 9, 0.6, 0.6);
  moon.position.set(2.5, 2.1, 1.2);
  moon.target.position.set(0, 0, 0.2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(512, 512);
  scene.add(moon, moon.target);

  // Tapete e quadro
  box([1.8, 0.015, 1.3], mat({ map: fabric('#3a2b2b') }), [0.1, 0.008, 0.4]).castShadow = false;
  box([0.7, 0.9, 0.05], darkWood, [-1.3, 1.6, -2.48]);
  box([0.56, 0.76, 0.02], mat({ color: 0x14181a }), [-1.3, 1.6, -2.45]);

  // Porta com batente e maçaneta
  for (const x of [-0.04, 1.24]) box([0.08, 2.24, 0.26], darkWood, [x, 1.12, -2.6]);
  box([1.36, 0.08, 0.26], darkWood, [0.6, 2.22, -2.6]);
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, -2.6);
  scene.add(pivot);
  box([1.2, 2.18, 0.07], darkWood, [0.6, 1.09, 0], pivot);
  for (const y of [0.55, 1.55]) box([0.85, 0.75, 0.02], darkWood, [0.6, y, 0.045], pivot);
  mesh(new THREE.SphereGeometry(0.045, 12, 8), brass, [1.07, 1.05, 0.09], pivot);
  const doorCollider = solid([1.2, 2.2, 0.08], [0.6, 1.1, -2.6]);

  scene.add(new THREE.HemisphereLight(0x6677a0, 0x1a1410, 0.55));
  const corridorLight = new THREE.PointLight(0x7f90c0, 2.5, 5);
  corridorLight.position.set(0.6, 2.4, -5.2);
  scene.add(corridorLight);

  let lampOn = false;
  let doorOpen = false;

  const interactables: Interactable[] = [
    {
      position: new THREE.Vector3(-2.3, 0.9, -0.2),
      prompt: () => (lampOn ? 'Apagar abajur' : 'Acender abajur'),
      use() {
        lampOn = !lampOn;
        lampLight.intensity = lampOn ? 6 : 0;
        shadeMaterial.emissiveIntensity = lampOn ? 0.7 : 0;
      },
    },
    {
      position: new THREE.Vector3(0.6, 1.1, -2.6),
      prompt: () => (doorOpen ? null : 'Abrir porta'),
      use() {
        doorOpen = true;
        world.removeCollider(doorCollider, false);
        onDoorOpen();
      },
    },
  ];

  return {
    interactables,
    update(dt: number) {
      if (doorOpen) pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, 1.6, 2, dt);
    },
  };
}
