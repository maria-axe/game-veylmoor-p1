import type * as THREE from 'three';

/**
 * What she carries: places put it here and take it back, and Carol holds it. Each thing has its
 * origin where she takes hold of it.
 */
export const burden: {
  /** In both arms: it lies across her, about half a metre wide. */
  load: THREE.Object3D | null;
  /** Hanging by its handle from the left hand and from the right one, its front to -z. */
  left: THREE.Object3D | null;
  right: THREE.Object3D | null;
} = { load: null, left: null, right: null };
