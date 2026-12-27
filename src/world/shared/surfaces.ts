import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export interface Hit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

/** How far below what holds it up a corner may hang: a mattress is not flat. */
const SAG = 0.05;
/** How far out from its middle it must be held up, as a share of its size: the rest may stick out. */
const HELD = 0.32;
const DOWN = new THREE.Vector3(0, -1, 0);
const TURN = new THREE.Quaternion();

/**
 * The true shape of a place: every table top, step and cushion, where what stops her walking is only
 * boxes. It lives in a world of its own that never moves, and is only asked where a thing can stand.
 */
export class Surfaces {
  private world = new RAPIER.World({ x: 0, y: 0, z: 0 });

  /** ground: how high the ground or floor is at a spot, none above from; isFirm: whether it holds anything up there. */
  constructor(private ground: (x: number, z: number, from: number) => number, private isFirm: (x: number, z: number) => boolean) {}

  /** Takes in all that is solid under root within region. */
  learn(root: THREE.Object3D, region: THREE.Box3) {
    const corners: number[] = [];
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const triangle = new THREE.Box3();
    const bounds = new THREE.Box3();
    const add = (geometry: THREE.BufferGeometry, matrix: THREE.Matrix4) => {
      geometry.boundingBox ?? geometry.computeBoundingBox();
      if (!bounds.copy(geometry.boundingBox!).applyMatrix4(matrix).intersectsBox(region)) return;
      const { index, attributes: { position } } = geometry;
      const at = (into: THREE.Vector3, i: number) => into.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
      for (let i = 0; i + 2 < (index ?? position).count; i += 3) {
        triangle.makeEmpty().expandByPoint(at(a, i)).expandByPoint(at(b, i + 1)).expandByPoint(at(c, i + 2));
        if (triangle.intersectsBox(region)) corners.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      }
    };
    const instance = new THREE.Matrix4();
    const visit = (object: THREE.Object3D) => {
      const isStack = object instanceof THREE.InstancedMesh;
      // what swings, burns or is carried about is not there to stay
      if (object.userData.isDynamic && !isStack) return;
      if (object instanceof THREE.Mesh && isSolid(object.material)) {
        if (!isStack) add(object.geometry, object.matrixWorld);
        else {
          for (let i = 0; i < object.count; i++) {
            object.getMatrixAt(i, instance);
            add(object.geometry, instance.premultiply(object.matrixWorld));
          }
        }
      }
      object.children.forEach(visit);
    };
    root.updateWorldMatrix(true, true);
    visit(root);
    if (!corners.length) return;
    const points = new Float32Array(corners);
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(points, Uint32Array.from({ length: points.length / 3 }, (_, i) => i)));
    this.world.step();
  }

  /** Another thing that has been put there, which nothing may stand on or in. */
  addBox(size: THREE.Vector3) {
    const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2));
    const move = (at: THREE.Vector3 | null, turn = 0) => {
      collider.setTranslation(at ?? { x: 0, y: -1000, z: 0 });
      collider.setRotation(TURN.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn));
      this.world.step();
    };
    move(null);
    return { move, handle: collider.handle };
  }

  /** The first thing along a ray, the ground included. */
  look(from: THREE.Vector3, direction: THREE.Vector3, far: number): Hit | null {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, direction), far, false);
    const reach = hit?.timeOfImpact ?? far;
    const point = new THREE.Vector3();
    // the ground is not in the world of shapes: it is met a hand at a time, or at once straight down
    const stride = direction.y < -0.999 ? reach : 0.08;
    for (let step = direction.y < 0 ? stride : Infinity; step < reach + stride; step += stride) {
      point.copy(from).addScaledVector(direction, Math.min(step, reach));
      const ground = this.ground(point.x, point.z, stride === reach ? from.y : point.y);
      if (point.y > ground) continue;
      return this.isFirm(point.x, point.z) ? { point: point.setY(ground), normal: new THREE.Vector3(0, 1, 0) } : null;
    }
    if (!hit) return null;
    return { point: point.copy(from).addScaledVector(direction, reach), normal: new THREE.Vector3().copy(hit.normal as THREE.Vector3) };
  }

  /**
   * Where a box let down from a height comes to stand, by the middle of its foot; null when there is
   * no room for it, it would tip over, or it would stand on one of the given boxes.
   */
  settle(size: THREE.Vector3, x: number, top: number, z: number, turn: number, refused: number[]) {
    const under = this.look(new THREE.Vector3(x, top, z), DOWN, 3);
    if (!under || under.normal.y < 0.7) return null;
    const shape = new RAPIER.Cuboid(size.x / 2, size.y / 2, size.z / 2);
    const rotation = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
    const lift = 0.06;
    const middle = { x, y: under.point.y + lift + size.y / 2, z };
    const hit = this.world.castShape(middle, rotation, DOWN, shape, 0, lift + SAG, true);
    if (hit && (hit.time_of_impact <= 0 || refused.includes(hit.collider.handle))) return null;
    const foot = new THREE.Vector3(x, Math.max(hit ? under.point.y + lift - hit.time_of_impact : -Infinity, this.ground(x, z, under.point.y)), z);
    const corner = new THREE.Vector3();
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      corner.set(dx * size.x * HELD, 0.03, dz * size.z * HELD).applyQuaternion(rotation).add(foot);
      const held = this.look(corner, DOWN, 0.03 + SAG);
      if (!held) return null;
    }
    return foot;
  }
}

/** Leaves, webs and glass hold nothing up. */
function isSolid(material: THREE.Material | THREE.Material[]) {
  const all = Array.isArray(material) ? material : [material];
  return all.every((one) => one.visible && !one.transparent && !one.alphaTest);
}
