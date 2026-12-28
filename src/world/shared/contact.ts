import * as THREE from 'three';
import { drawTexture } from './art';

/** How far the dark reaches from a corner, in metres, and how dark it is there. */
const [WIDTH, DEEP] = [0.6, 0.42];
/** Just over a floor, clear of a rug on it. */
const OVER = 0.024;

const dark = new THREE.MeshBasicMaterial({ color: 0, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let patch: THREE.MeshBasicMaterial | undefined;

/** Dark in the middle and gone at the edge. */
function createPatch() {
  const map = drawTexture(64, 64, (draw) => {
    const picture = draw.createImageData(64, 64);
    for (let i = 0; i < 64 * 64; i++) {
      const [x, y] = [Math.abs((i % 64) / 31.5 - 1), Math.abs(Math.floor(i / 64) / 31.5 - 1)];
      const edge = (at: number) => 1 - THREE.MathUtils.smoothstep(at, 0.55, 1);
      picture.data[i * 4 + 3] = 150 * edge(x) * edge(y);
    }
    draw.putImageData(picture, 0, 0);
  });
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

/**
 * The dark there is under a thing that stands on a floor, whatever lights the room: without it the thing seems to
 * float. It goes along with the thing. Call once it is in its place.
 */
export function groundIt(object: THREE.Object3D) {
  object.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(object);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.y < 0.2 || Math.max(size.x, size.z) < 0.15) return;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), (patch ??= createPatch()));
  const middle = bounds.getCenter(new THREE.Vector3()).setY(bounds.min.y + OVER);
  const place = new THREE.Matrix4().compose(middle, new THREE.Quaternion(), new THREE.Vector3(size.x * 1.12 + 0.16, 1, size.z * 1.12 + 0.16));
  place.premultiply(object.matrixWorld.clone().invert()).decompose(shade.position, shade.quaternion, shade.scale);
  object.add(shade);
}

/** Darkens a room towards its corners, where less light finds its way: along the edges of floor and ceiling, and up the corners of the walls. */
export function shadeCorners(parent: THREE.Object3D, [x0, x1]: [number, number], [y0, y1]: [number, number], [z0, z1]: [number, number]) {
  const points: number[] = [];
  const shades: number[] = [];
  const at = new THREE.Vector3();
  /** A strip along an edge, from a to b, going off it the way of out. */
  const strip = (a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, towards: THREE.Vector3) => {
    const isTurned = b.clone().sub(a).cross(out).dot(towards) < 0;
    for (let i = 0; i < 4; i++) {
      const corner = (end: THREE.Vector3, share: number) => ({ place: at.copy(end).addScaledVector(out, WIDTH * share).toArray(), shade: DEEP * (1 - share) ** 2 });
      const [p, q, r, s] = [corner(a, i / 4), corner(b, i / 4), corner(b, (i + 1) / 4), corner(a, (i + 1) / 4)];
      for (const { place, shade } of isTurned ? [p, r, q, p, s, r] : [p, q, r, p, r, s]) {
        points.push(...place);
        shades.push(1, 1, 1, shade);
      }
    }
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const [y, up] of [[y0 + OVER * 0.4, 1], [y1 - 0.004, -1]] as const) {
    strip(v(x0, y, z0), v(x1, y, z0), v(0, 0, 1), v(0, up, 0));
    strip(v(x0, y, z1), v(x1, y, z1), v(0, 0, -1), v(0, up, 0));
    strip(v(x0, y, z0), v(x0, y, z1), v(1, 0, 0), v(0, up, 0));
    strip(v(x1, y, z0), v(x1, y, z1), v(-1, 0, 0), v(0, up, 0));
  }
  const flat = 0.004;
  for (const [x, inX] of [[x0, 1], [x1, -1]] as const) for (const [z, inZ] of [[z0, 1], [z1, -1]] as const) {
    strip(v(x, y0, z + flat * inZ), v(x, y1, z + flat * inZ), v(inX, 0, 0), v(0, 0, inZ));
    strip(v(x + flat * inX, y0, z), v(x + flat * inX, y1, z), v(0, 0, inZ), v(inX, 0, 0));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 4));
  const mesh = new THREE.Mesh(geometry, dark);
  parent.add(mesh);
  return mesh;
}
