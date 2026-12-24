import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

/** Caixa visível com colisor do mesmo tamanho. */
function box(scene: THREE.Object3D, world: RAPIER.World, size: [number, number, number], pos: [number, number, number], color: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(...pos);
  scene.add(mesh);
  world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos));
  return mesh;
}

export class Door {
  readonly position = new THREE.Vector3(0, 1.1, -4);
  opened = false;
  private pivot = new THREE.Group();
  private collider: RAPIER.Collider;

  constructor(scene: THREE.Scene, private world: RAPIER.World) {
    this.pivot.position.set(-0.6, 0, -4);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.08), new THREE.MeshStandardMaterial({ color: 0x4a2f20 }));
    leaf.position.set(0.6, 1.1, 0);
    this.pivot.add(leaf);
    scene.add(this.pivot);
    this.collider = world.createCollider(RAPIER.ColliderDesc.cuboid(0.6, 1.1, 0.04).setTranslation(0, 1.1, -4));
  }

  open() {
    if (this.opened) return;
    this.opened = true;
    this.world.removeCollider(this.collider, false);
  }

  update(dt: number) {
    if (this.opened) this.pivot.rotation.y = THREE.MathUtils.damp(this.pivot.rotation.y, 1.6, 2, dt);
  }
}

export function buildRoom(scene: THREE.Scene, world: RAPIER.World) {
  box(scene, world, [6, 0.2, 14], [0, -0.1, -3], 0x2b2119); // piso
  box(scene, world, [6, 3, 0.2], [0, 1.5, 4], 0x56504a);
  box(scene, world, [0.2, 3, 14], [-3, 1.5, -3], 0x56504a);
  box(scene, world, [0.2, 3, 14], [3, 1.5, -3], 0x56504a);
  box(scene, world, [2.4, 3, 0.2], [-1.8, 1.5, -4], 0x615a53); // parede da porta
  box(scene, world, [2.4, 3, 0.2], [1.8, 1.5, -4], 0x615a53);
  box(scene, world, [1.2, 0.8, 0.2], [0, 2.6, -4], 0x615a53);
  box(scene, world, [1.4, 0.5, 2.2], [-2.1, 0.25, 2.4], 0x3a2a33); // cama

  scene.add(new THREE.HemisphereLight(0x8090b0, 0x201810, 0.5));
  const lamp = new THREE.PointLight(0xffb060, 12, 12);
  lamp.position.set(-2.3, 1.4, 1);
  scene.add(lamp);
  const doorLight = new THREE.PointLight(0x8090c0, 4, 7);
  doorLight.position.set(1, 2.6, -2.6);
  scene.add(doorLight);

  return new Door(scene, world);
}
