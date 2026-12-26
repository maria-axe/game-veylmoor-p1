import type * as THREE from 'three';

/**
 * What she carries in both arms: places put it here and take it back, and Carol holds it.
 * It lies across her, its middle at its own origin, about half a metre wide.
 */
export const burden: { load: THREE.Object3D | null } = { load: null };
