import * as THREE from 'three';
import { groundIt } from '../../../shared/contact';
import { loadModel } from '../../../shared/assets';
import { mergeStatic } from '../../../shared/merge-static';
import { BACK, COUNTER_AT, COUNTER_TOP } from './size';

interface Spot {
  x: number;
  at: number;
  y?: number;
  turn?: number;
  /** Lain flat on its back. */
  isFlat?: boolean;
  /** Darkens its picture: the thing as it is after years of dust in here. */
  tint?: number;
}

/** The photographed things, from the middle of the station. */
const THINGS: [string, Spot[]][] = [
  ['vintage_oil_lamp', [{ x: -1.05, at: COUNTER_AT + 0.05, y: COUNTER_TOP }]],
  ['russian_food_cans_01', [{ x: -0.55, at: COUNTER_AT - 0.18, y: COUNTER_TOP, turn: 0.4 }, { x: 0.9, at: BACK + 0.2, y: 1.43, turn: -0.8 }]],
  ['wooden_bookshelf_worn', [{ x: 3.3, at: BACK + 0.4, tint: 0x4e4034 }]],
  ['old_tyre', [0, 1, 2].map((i) => ({ x: 6.6 + (i % 2) * 0.1, at: -19.6, y: i * 0.17, turn: i * 2, isFlat: true }))],
];

/** Sets them down and joins those of a kind, so that each is drawn once. */
export async function furnishModels(parent: THREE.Object3D) {
  const still = new THREE.Group();
  await Promise.all(
    THINGS.flatMap(([name, spots]) =>
      spots.map(async ({ x, at, y = 0, turn = 0, isFlat, tint }) => {
        const object = await loadModel(name);
        object.rotation.set(isFlat ? -Math.PI / 2 : 0, 0, 0);
        if (!isFlat) object.rotation.y = turn;
        else object.rotation.z = turn;
        const bounds = new THREE.Box3().setFromObject(object);
        const centre = bounds.getCenter(new THREE.Vector3());
        object.position.set(x - centre.x, y - bounds.min.y, at - centre.z);
        object.traverse((node) => {
          if (tint === undefined || !(node instanceof THREE.Mesh)) return;
          // a copy of its own: the picture is shared with the other rooms that have one
          const old = (node.material as THREE.MeshStandardMaterial).clone();
          old.color.set(tint);
          old.roughness = 1;
          old.roughnessMap = old.metalnessMap = null;
          old.metalness = 0;
          node.material = old;
        });
        still.add(object);
        if (y === 0) groundIt(object);
      }),
    ),
  );
  parent.add(still);
  mergeStatic(still);
}
