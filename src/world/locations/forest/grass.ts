import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadCutOut } from '../../shared/cut-out';
import { sway } from '../../shared/sway';
import { thins } from '../../shared/undergrowth';
import { foliageLook } from './pines';

type Random = () => number;

/** Tufts side by side in the picture, one to a plant by where it stands. */
const VARIANTS = 4;

/**
 * A tuft one high: cards leaning out their own ways, bent where they have more than two rows, and cut as the
 * picture is, narrow at the foot. Lit from above as the ground is, so that no card shows as a flat board.
 */
function createTuft(turns: number[], rows: number[]) {
  const cards = turns.map((turn, n) => {
    const card = new THREE.PlaneGeometry(1, 1, 1, rows.length - 1);
    const { position, normal, uv } = card.attributes;
    for (let i = 0; i < position.count; i++) {
      // rows come from the top down
      const y = rows[rows.length - 1 - Math.floor(i / 2)];
      const x = Math.sign(position.getX(i)) * (0.2 + 0.3 * y);
      position.setXYZ(i, x, y, -0.05 + 0.28 * y * y);
      // every other one is shown mirrored
      uv.setXY(i, 0.5 + (n % 2 ? -x : x), y);
      normal.setXYZ(i, 0, 0.96, 0.29);
    }
    return card.rotateY(turn);
  });
  return mergeGeometries(cards);
}

let tuft: THREE.BufferGeometry | undefined;
let farTuft: THREE.BufferGeometry | undefined;
let blades: THREE.MeshLambertMaterial | undefined;

/** Tufts of dry wild grass, one at each of the spots [x, y, z, height]. */
export function createWeeds(random: Random, spots: [number, number, number, number][]) {
  blades ??= foliageLook(
    { map: loadCutOut('grass-tufts'), color: new THREE.Color().setScalar(0.75), alphaTest: 0.35 },
    (plain) => sway(plain, 0.14, 'position.y * position.y', { kind: 'blade' }),
    VARIANTS,
  );
  // 24 triangles near her, 6 further off
  tuft ??= createTuft([0, 1.65, 3.2, 4.85], [0, 0.34, 0.68, 1]);
  farTuft ??= createTuft([0, 2.1, 4.2], [0, 1]);
  const mesh = new THREE.InstancedMesh(tuft, blades, spots.length);
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(([x, y, z, height], i) => {
    item.position.set(x, y, z);
    item.rotation.y = random() * Math.PI * 2;
    item.scale.set(height * (1 + random() * 0.5), height, height * (1 + random() * 0.5));
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    mesh.setColorAt(i, tint.setScalar(0.3 + random() * 0.3));
  });
  return thins(mesh, { least: 0.35, coarse: farTuft });
}
