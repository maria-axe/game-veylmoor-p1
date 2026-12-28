import * as THREE from 'three';
import { throwByMoon } from '../../shared/shadows';
import { createRandom } from '../../shared/random';
import { createBark, createNeedles, createTrunkShape, crown } from './pines';

/** A pine standing by the house: its place, x and across from the middle, and its size. */
export interface TallPine {
  x: number;
  at: number;
  height: number;
  width: number;
  lean: number;
}

/** The height, foot radius and top radius of the trunk that all are scaled from. */
const TRUNK = { height: 9.4, radius: 0.24, top: 0.05 };
/** Air left between a needle and the house, the sway of the wind within it. */
const CLEAR = 0.35;
/** How narrow a crown may be drawn in to stand by the house, before the whole tree is left out. */
const NARROWEST = 0.5;

/**
 * The tall pines round the house, all drawn at once. house: what no bough may reach, x and across.
 * A tree near it is turned, and drawn in, until its crown clears it. Returns those that stand.
 */
export function plantTallPines(parent: THREE.Object3D, pines: TallPine[], z: number, lift: number, house: THREE.Box2) {
  const random = createRandom(59);
  const trunks = new THREE.InstancedMesh(createTrunkShape(7, TRUNK.height, TRUNK.radius, TRUNK.top), createBark(), pines.length);
  trunks.castShadow = trunks.receiveShadow = true;
  const needles = createNeedles();
  const crowns = [crown(61, 2.2), crown(73, 2.2)].map((shape) => new THREE.InstancedMesh(shape, needles, pines.length));
  trunks.count = 0;
  crowns.forEach((mesh) => (mesh.count = 0));
  throwByMoon(...crowns);

  const forbidden = house.clone().expandByScalar(CLEAR);
  const foot = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const spot = new THREE.Vector2();
  const turn = new THREE.Quaternion();
  const tint = new THREE.Color();

  /** Stands a tree of the given turn and breadth, leaning about its middle. */
  const stand = ({ x, at, height, lean }: TallPine, yaw: number, breadth: number, out: THREE.Matrix4) => {
    turn.setFromEuler(new THREE.Euler(0, yaw, lean, 'ZYX'));
    out.compose(place.set(x, lift + height / 2, z + at), turn, new THREE.Vector3(1, 1, 1));
    return out.multiply(foot.makeTranslation(0, -height / 2, 0)).multiply(foot.makeScale(breadth, height / TRUNK.height, breadth));
  };
  const isClear = (shape: THREE.BufferGeometry, world: THREE.Matrix4) => {
    const points = shape.attributes.position;
    for (let i = 0; i < points.count; i++) {
      place.fromBufferAttribute(points, i).applyMatrix4(world);
      if (forbidden.containsPoint(spot.set(place.x, place.z - z))) return false;
    }
    return true;
  };

  const standing = pines.filter((pine, i) => {
    const shape = crowns[i % 2];
    const start = random() * Math.PI * 2;
    // as broad as it can be: several turns at each breadth before it is drawn in any further
    for (let breadth = 1; breadth >= NARROWEST; breadth -= 0.1) {
      for (let k = 0; k < 8; k++) {
        const yaw = start + (k * Math.PI) / 4;
        if (!isClear(shape.geometry, stand(pine, yaw, breadth, matrix))) continue;
        shape.setMatrixAt(shape.count, matrix);
        shape.setColorAt(shape.count++, tint.setScalar(0.45 + random() * 0.35));
        // the trunk keeps its own girth, however narrow the crown
        trunks.setMatrixAt(trunks.count++, stand(pine, yaw, pine.width / TRUNK.radius, matrix));
        return true;
      }
    }
    return false;
  });
  parent.add(trunks, ...crowns);
  return standing;
}
