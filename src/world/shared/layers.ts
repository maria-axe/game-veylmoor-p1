import type * as THREE from 'three';

/** Left out of the drawing altogether: no camera draws this layer. */
const LEFT_OUT = 1;
/** Seen by her and not in the water or a mirror, whose own cameras draw the first layer alone. */
const UNMIRRORED = 2;

/** What is too small, or too well hidden, to be missed in a reflection: it is then drawn only once. */
export function keepOutOfMirrors(root: THREE.Object3D) {
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) object.layers.set(UNMIRRORED);
  });
}

/** The layers things were on before they were left out. */
const before = new WeakMap<THREE.Object3D, number>();

/** Takes a thing out of the drawing. More than one place may do so to the same thing. */
export function leaveOut(object: THREE.Object3D) {
  if (!before.has(object)) before.set(object, object.layers.mask);
  object.layers.set(LEFT_OUT);
}

/** Draws it again, as it was, whoever else had left it out. */
export function bringBack(object: THREE.Object3D) {
  object.layers.mask = before.get(object) ?? object.layers.mask;
  before.delete(object);
}

/** Lets a camera see all there is. */
export function seeEverything<T extends THREE.Camera>(camera: T) {
  camera.layers.enable(UNMIRRORED);
  return camera;
}
