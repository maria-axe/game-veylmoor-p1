import * as THREE from 'three';
import { burden } from '../../player/burden';
import { loadModel } from '../shared/assets';
import type { Builder } from '../shared/builder';

/** How many suitcases she has brought with her. */
export const SUITCASES = 2;
const SCALE = 0.85;

/** Carol's two suitcases, carried one at a time by the handle. */
export class Luggage {
  /** Each hangs from its own origin, the middle of the handle, its length along z. */
  readonly cases = Array.from({ length: SUITCASES }, () => new THREE.Group());
  /** From the handle down to the feet; known once the model is here. */
  height = 0.5;
  readonly ready: Promise<void>;
  private taken = 0;
  /** How many are in the house. */
  brought = 0;

  constructor(builder: Builder) {
    for (const suitcase of this.cases) suitcase.userData.isDynamic = true;
    this.ready = loadModel('vintage_suitcase').then((model) => {
      this.cases.forEach((suitcase, i) => {
        const parts = model.children.filter((part) => part.name.startsWith(`vintage_suitcase_0${i + 1}`));
        const one = new THREE.Group();
        one.add(...parts);
        one.scale.setScalar(SCALE);
        one.rotation.y = Math.PI / 2;
        one.traverse((node) => (node.castShadow = false));
        const bounds = new THREE.Box3().setFromObject(one);
        const handle = new THREE.Box3().setFromObject(parts.find((part) => part.name.endsWith('handle'))!);
        this.height = handle.max.y - 0.015 - bounds.min.y;
        one.position.set(-(handle.min.x + handle.max.x) / 2, -handle.max.y + 0.015, -(handle.min.z + handle.max.z) / 2);
        suitcase.add(one);
      });
    });
    builder.loading.push(this.ready);
  }

  get isCarrying() {
    return burden.left !== null && this.cases.includes(burden.left as THREE.Group);
  }

  get isAllTaken() {
    return this.taken === SUITCASES;
  }

  get state() {
    return { brought: this.brought, isCarrying: this.isCarrying, needed: SUITCASES };
  }

  take() {
    burden.left = this.cases[this.taken++];
  }

  /** Stands the one in her hand on the floor of host; at is the middle of its foot. */
  leave(host: THREE.Object3D, at: THREE.Vector3, turn: number) {
    const suitcase = burden.left!;
    burden.left = null;
    this.brought++;
    host.add(suitcase);
    suitcase.position.copy(at).setY(at.y + this.height);
    suitcase.rotation.set(0, turn, 0);
  }
}
