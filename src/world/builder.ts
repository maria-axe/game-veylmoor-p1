import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { model, photo } from './assets';

export type Vec3 = [number, number, number];

export interface Placement {
  x: number;
  z: number;
  /** Altura da base. */
  y?: number;
  turn?: number;
  scale?: number;
  solid?: boolean;
}

export const mat = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...params });

/** Ferramentas para montar um cômodo: caixas, paredes, móveis prontos e livros. */
export function createBuilder(scene: THREE.Scene, world: RAPIER.World) {
  /** Sorteio com semente: os livros ficam sempre no mesmo lugar. */
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const trim = mat({ color: 0x1f130c, roughness: 0.5 });
  const brass = mat({ color: 0xb08d4a, metalness: 0.8, roughness: 0.35 });

  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, pos: Vec3, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (size: Vec3, material: THREE.Material, pos: Vec3, parent?: THREE.Object3D) => mesh(new THREE.BoxGeometry(...size), material, pos, parent);
  const solid = (size: Vec3, pos: Vec3) => {
    const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos));
    if (pos[1] + size[1] / 2 > 1.6) walls.add(collider.handle); // móvel alto segura a câmera
    return collider;
  };

  /** Paredes, portas e móveis altos empurram a câmera; os baixos não. */
  const walls = new Set<number>();
  const wall = (size: Vec3, pos: Vec3, material?: THREE.Material) => {
    const length = Math.max(size[0], size[2]);
    box(size, material ?? photo('wall', length / 2, size[1] / 2, 0x9a948a), pos).castShadow = false;
    walls.add(solid(size, pos).handle);
  };

  const loading: Promise<unknown>[] = [];

  /** Coloca o modelo pelo centro e pela base, sem depender da origem do arquivo. */
  const place = (name: string, { x, z, y = 0, turn = 0, scale = 1, solid: isSolid = false }: Placement) => {
    const promise = model(name).then((object) => {
      object.rotation.y = turn;
      object.scale.setScalar(scale);
      const bounds = new THREE.Box3().setFromObject(object);
      const center = bounds.getCenter(new THREE.Vector3());
      object.position.set(x - center.x, y - bounds.min.y, z - center.z);
      scene.add(object);
      object.updateMatrixWorld(true);
      if (isSolid) {
        const size = bounds.getSize(new THREE.Vector3());
        solid([size.x, size.y, size.z], [x, y + size.y / 2, z]);
      }
      return object;
    });
    loading.push(promise);
    return promise;
  };

  const bookColors = [0x5a1f1a, 0x1f3040, 0x2f3b24, 0x6b4a22, 0x2a1d2e, 0x7a6a50, 0x161616, 0x8a3a20];
  const bookMaterials = bookColors.map((color) => mat({ color, roughness: 0.65 }));

  /** Uma fileira de livros de tamanhos diferentes, alguns tombados. Junta tudo numa malha por cor. */
  const bookRow = (x: number, y: number, z: number, width: number, maxHeight: number, turn = 0) => {
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const add = (material: THREE.Material, geometry: THREE.BufferGeometry) => parts.set(material, [...(parts.get(material) ?? []), geometry]);
    let at = -width / 2;
    while (at < width / 2 - 0.05) {
      if (random() < 0.08) at += 0.08 + random() * 0.1; // vão
      const thick = 0.022 + random() * 0.035;
      const height = maxHeight * (0.6 + random() * 0.38);
      const depth = 0.13 + random() * 0.05;
      const lean = random() < 0.07 ? 0.25 : 0;
      if (lean) at += height * 0.12;
      const settle = (geometry: THREE.BufferGeometry) => geometry.rotateZ(lean).translate(at + thick / 2, y + height / 2, (random() - 0.5) * 0.02).rotateY(turn).translate(x, 0, z);
      add(bookMaterials[Math.floor(random() * bookMaterials.length)], settle(new THREE.BoxGeometry(thick, height, depth)));
      add(brass, settle(new THREE.BoxGeometry(thick + 0.001, 0.012, 0.002).translate(0, -height * 0.22, depth / 2))); // faixa na lombada
      at += thick + 0.003;
    }
    for (const [material, geometries] of parts) mesh(mergeGeometries(geometries), material, [0, 0, 0]);
  };

  /** Procura as prateleiras do modelo com um raio de cima para baixo. */
  const shelfHeights = (object: THREE.Object3D, x: number, z: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    const normal = new THREE.Vector3();
    const heights: number[] = [];
    for (const hit of ray.intersectObject(object, true)) {
      normal.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld);
      const y = hit.point.y;
      if (normal.y > 0.8 && y > 0.05 && y < 1.9 && heights.every((other) => Math.abs(other - y) > 0.2)) heights.push(y);
    }
    return heights.sort((a, b) => a - b);
  };

  return { shelfHeights, scene, world, random, trim, brass, mesh, box, solid, wall, walls, place, loading, bookRow, bookMaterials };
}

export type Builder = ReturnType<typeof createBuilder>;
