import * as THREE from 'three';
import type { Reflector } from 'three/addons/objects/Reflector.js';

interface Thrift {
  /** Drawn again once in this many frames; in between, the picture stays true to where things are. */
  every?: number;
  /** Called about the drawing of the reflection. */
  before?: () => void;
  after?: () => void;
}

/**
 * A reflection costs a second drawing of all there is. This spares what does not show: most
 * frames, any frame in which the glass itself is out of the view, and working out again where everything stands.
 */
export function spareReflection(glass: Reflector, { every = 2, before, after }: Thrift = {}) {
  const reflect = glass.onBeforeRender;
  const shape = new THREE.Box3();
  const view = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  let last = 0;
  let since = 0;
  glass.onBeforeRender = (...args) => {
    const [, scene, camera] = args;
    glass.geometry.boundingBox ?? glass.geometry.computeBoundingBox();
    shape.copy(glass.geometry.boundingBox!).applyMatrix4(glass.matrixWorld);
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!view.intersectsBox(shape)) return;
    const now = performance.now();
    // never skip the first frame after being out of sight: it would show an old picture
    if (now - last < 150 && ++since < every) return void (last = now);
    last = now;
    since = 0;
    before?.();
    // the drawing under way has just done it
    const isAuto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    reflect.apply(glass, args);
    scene.matrixWorldAutoUpdate = isAuto;
    after?.();
  };
}
