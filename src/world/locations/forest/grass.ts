import * as THREE from 'three';
import { isTouchDevice } from '../../../core/settings';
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

type Spot = [x: number, y: number, z: number, height: number];

/** One of the shape at each of the spots: its breadth from its height, its tint from a chance of 0 to 1. */
function strew(random: Random, shape: THREE.BufferGeometry, look: THREE.Material, spots: Spot[], breadth: (height: number) => number, tone: (tint: THREE.Color, chance: number) => void) {
  const mesh = new THREE.InstancedMesh(shape, look, spots.length);
  mesh.receiveShadow = !isTouchDevice();
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(([x, y, z, height], i) => {
    item.position.set(x, y, z);
    item.rotation.y = random() * Math.PI * 2;
    item.scale.set(breadth(height) * (1 + random() * 0.5), height, breadth(height) * (1 + random() * 0.5));
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    tone(tint, random());
    mesh.setColorAt(i, tint);
  });
  return mesh;
}

/** Tufts of wild grass, one at each of the spots. */
export function createWeeds(random: Random, spots: Spot[]) {
  blades ??= foliageLook(
    { map: loadCutOut('grass-tufts'), color: new THREE.Color().setScalar(0.75), alphaTest: 0.35 },
    (plain) => sway(plain, 0.14, 'position.y * position.y', { kind: 'blade' }),
    VARIANTS,
  );
  // 24 triangles near her, 6 further off
  tuft ??= createTuft([0, 1.65, 3.2, 4.85], [0, 0.34, 0.68, 1]);
  farTuft ??= createTuft([0, 2.1, 4.2], [0, 1]);
  const tone = (tint: THREE.Color, chance: number) => {
    const light = 0.44 + chance * 0.3;
    tint.setRGB(light * 0.5, light * 1.15, light * 0.16);
  };
  return thins(strew(random, tuft, blades, spots, (height) => height, tone), { least: 0.35, coarse: farTuft });
}

let lawn: { shape: THREE.BufferGeometry; far: THREE.BufferGeometry; look: THREE.MeshLambertMaterial } | undefined;

/** Cards of dense upright blades, crossed, one broad and one high, lit from above as the ground is. */
function createSward(count: number) {
  const cards = Array.from({ length: count }, (_, n) => {
    const card = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const { position, normal } = card.attributes;
    for (let i = 0; i < position.count; i++) {
      position.setZ(i, (n - (count - 1) / 2) * 0.22 + position.getY(i) * 0.12);
      normal.setXYZ(i, 0, 0.96, 0.29);
    }
    return card.rotateY((n * Math.PI) / count);
  });
  return mergeGeometries(cards);
}

/** A closed lawn of green blades: thousands of small swards, so many that no ground shows between them. Further off the ground is as green, and few are drawn. */
export function createLawn(random: Random, spots: Spot[]) {
  lawn ??= {
    shape: createSward(3),
    far: createSward(2),
    look: foliageLook({ map: loadCutOut('lawn'), alphaTest: 0.35 }, (plain) => sway(plain, 0.1, 'position.y * position.y', { kind: 'blade' }), VARIANTS),
  };
  const tone = (tint: THREE.Color, chance: number) => tint.setRGB(1.3, 0.92, 1.5).multiplyScalar(0.6 + chance * 0.36);
  return thins(strew(random, lawn.shape, lawn.look, spots, () => 0.42, tone), { least: 0.2, gone: 45, cell: 12, span: [5, 36], coarse: lawn.far });
}
