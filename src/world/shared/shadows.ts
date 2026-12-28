import * as THREE from 'three';
import { isTouchDevice } from '../../core/settings';

/** What of a shadow is its light's own. */
interface Look {
  bias: number;
  /** Nothing nearer to the light than this throws a shadow: its own bulb and shade. */
  near: number;
  /** How soft its edge is. */
  radius?: number;
}

/**
 * Lets a light throw shadows. They are drawn once, so that the graphics card has all it needs from the start,
 * and from then on only when asked for: shadow.needsUpdate.
 */
export function throwShadows(light: THREE.PointLight | THREE.SpotLight, size: number, { bias, near, radius = 2.5 }: Look) {
  const { shadow } = light;
  light.castShadow = true;
  shadow.mapSize.set(size, size);
  shadow.bias = bias;
  shadow.normalBias = 0.02;
  shadow.radius = radius;
  shadow.camera.near = near;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
}

type Lamp = THREE.PointLight | THREE.SpotLight;

let frame = 0;
/** In which frame each lamp was last drawn, and who has asked for it since. */
const drawn = new Map<Lamp, number>();
const asking = new Set<Lamp>();

/** Has the shadows drawn of whoever has waited longest. Call once in each frame. */
export function nextShadowFrame() {
  frame++;
  let next: Lamp | undefined;
  for (const light of asking) if (!next || (drawn.get(light) ?? 0) < (drawn.get(next) ?? 0)) next = light;
  // alone, a lamp is drawn in every other frame
  if (!next || frame - (drawn.get(next) ?? 0) < 2) return;
  next.shadow.needsUpdate = true;
  drawn.set(next, frame);
  asking.clear();
}

/**
 * The lamps, what she carries or drives and the moon take turns with their shadows, one in a frame: hers is a slow
 * world, and no frame has to draw them all. Each stays true to where its light was when it was drawn.
 */
export function drawInTurn(light: Lamp) {
  if (light.castShadow) asking.add(light);
}

const { count: ALL } = new THREE.BufferGeometry().drawRange;

/** Draws only the first part of a thing for its shadow: of hair in no order, a part throws the same one as the whole. */
export function thinShadow(mesh: THREE.Mesh, share: number) {
  const { geometry } = mesh;
  // whole triangles
  const part = Math.floor((geometry.index!.count * share) / 3) * 3;
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, part);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, ALL);
}

let moonView: THREE.Camera | null = null;

/** Tells that a light is the moon over the woods, or no longer is. */
export function castsForMoon(light: THREE.SpotLight, isMoon: boolean) {
  moonView = isMoon ? light.shadow.camera : null;
}

/** Leaves throw shadows by the moon alone: they are too many for every lamp. */
export function throwByMoon(...meshes: THREE.Mesh[]) {
  if (isTouchDevice()) return;
  for (const mesh of meshes) {
    const { geometry } = mesh;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.onBeforeShadow = (_renderer, _object, _camera, view) => geometry.setDrawRange(0, view === moonView ? ALL : 0);
    mesh.onAfterShadow = () => geometry.setDrawRange(0, ALL);
  }
}

/**
 * Tells where a figure on a skeleton is, whatever it does, so that it is left out of the views it is not in: a lamp
 * looks six ways for its shadows. Call while it stands with its middle at centre; reach is as far as any of it ever gets.
 */
export function measureAsOne(figure: THREE.Object3D, centre: THREE.Vector3, reach: number) {
  figure.updateWorldMatrix(true, true);
  figure.traverse((node) => {
    if (!(node instanceof THREE.SkinnedMesh)) return;
    const middle = centre.clone().applyMatrix4(node.matrixWorld.clone().invert());
    node.boundingSphere = new THREE.Sphere(middle, reach / node.matrixWorld.getMaxScaleOnAxis());
    node.frustumCulled = true;
  });
}
