import * as THREE from 'three';
import { isTouchDevice } from '../../core/settings';

/** How a thing scattered over the ground may be simplified with distance. */
export interface Thinning {
  /** The share of them left far off, the largest; none at all beyond gone metres. */
  least: number;
  gone?: number;
  /** Where the sparing begins and ends, for what is too low to be missed sooner. */
  span?: [near: number, far: number];
  /** Side of its squares of ground, where those of CELL are too wide to tell near from far. */
  cell?: number;
  /** A simpler shape for all but the nearest. */
  coarse?: THREE.BufferGeometry;
}

/** Side of the squares of ground that are thinned, and left out behind her, as one. */
const CELL = 40;
/** Metres within which nothing is spared, and where the sparing has gone as far as it goes. */
const [NEAR, FAR] = isTouchDevice() ? [16, 70] : [28, 110];
/** She must have moved this far before it is worked out again. */
const STEP = 1.5;

interface Cell {
  mesh: THREE.InstancedMesh;
  area: THREE.Box3;
  total: number;
  fine: THREE.BufferGeometry;
  thinning: Thinning;
}

/** Marks what an Undergrowth is to take care of. */
export function thins(mesh: THREE.InstancedMesh, thinning: Thinning) {
  mesh.userData.thinning = thinning;
  return mesh;
}

/**
 * Grass and stones by the thousand: whole at her feet, and the further off the fewer and the plainer. The small
 * ones go first, one by one, so that nothing is seen to go.
 */
export class Undergrowth {
  private cells: Cell[] = [];
  private last = new THREE.Vector3(Infinity, 0, 0);

  /** Takes over all that is marked under root, cut into squares of ground. */
  constructor(root: THREE.Object3D) {
    const marked: THREE.InstancedMesh[] = [];
    root.updateMatrixWorld(true);
    root.traverse((object) => object.userData.thinning && marked.push(object as THREE.InstancedMesh));
    for (const mesh of marked) this.cut(mesh);
  }

  private cut(whole: THREE.InstancedMesh) {
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const place = new THREE.Vector3();
    const { cell = CELL } = whole.userData.thinning as Thinning;
    const squares = new Map<string, { index: number; size: number }[]>();
    for (let index = 0; index < whole.count; index++) {
      whole.getMatrixAt(index, matrix);
      const size = matrix.getMaxScaleOnAxis();
      place.setFromMatrixPosition(matrix).applyMatrix4(whole.matrixWorld);
      const key = `${Math.floor(place.x / cell)} ${Math.floor(place.z / cell)}`;
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key)!.push({ index, size });
    }
    for (const members of squares.values()) {
      members.sort((a, b) => b.size - a.size);
      const mesh = new THREE.InstancedMesh(whole.geometry, whole.material, members.length);
      members.forEach(({ index }, i) => {
        whole.getMatrixAt(index, matrix);
        mesh.setMatrixAt(i, matrix);
        if (!whole.instanceColor) return;
        whole.getColorAt(index, color);
        mesh.setColorAt(i, color);
      });
      mesh.position.copy(whole.position);
      mesh.quaternion.copy(whole.quaternion);
      mesh.scale.copy(whole.scale);
      mesh.castShadow = whole.castShadow;
      mesh.receiveShadow = whole.receiveShadow;
      mesh.layers.mask = whole.layers.mask;
      whole.parent!.add(mesh);
      mesh.updateMatrixWorld(true);
      // measured with all of them there
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      const area = mesh.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
      this.cells.push({ mesh, area, total: members.length, fine: whole.geometry, thinning: whole.userData.thinning });
    }
    whole.removeFromParent();
    whole.dispose();
  }

  update(viewer: THREE.Vector3) {
    if (this.last.distanceTo(viewer) < STEP) return;
    this.last.copy(viewer);
    for (const { mesh, area, total, fine, thinning } of this.cells) {
      const [near, far] = thinning.span ?? [NEAR, FAR];
      const away = area.distanceToPoint(viewer);
      mesh.visible = away < (thinning.gone ?? Infinity);
      mesh.count = Math.ceil(total * THREE.MathUtils.lerp(1, thinning.least, THREE.MathUtils.smoothstep(away, near, far)));
      if (thinning.coarse) mesh.geometry = away < near ? fine : thinning.coarse;
    }
  }
}
