import type * as THREE from 'three';

/** Something on a cord, which goes round her wrist. */
export interface Corded extends THREE.Object3D {
  /** From the middle of it, where she holds it, to the end the cord is tied to, and how long the cord is. */
  readonly tail: number;
  readonly cord: number;
  /** Draws the cord to a wrist, along: the way the arm goes there. Both as the world sees them. */
  tie(wrist: THREE.Vector3, along: THREE.Vector3): void;
}

/**
 * What she carries: places put it here and take it back, and Carol holds it. Each thing has its
 * origin where she takes hold of it.
 */
export const burden: {
  /** In both arms: it lies across her, about half a metre wide. */
  load: THREE.Object3D | null;
  /** Hanging by its handle from either hand, its front to -z. */
  left: THREE.Object3D | null;
  right: THREE.Object3D | null;
  /** In her right hand, or from that wrist by its cord while the hand is wanted for something else. */
  corded: Corded | null;
} = { load: null, left: null, right: null, corded: null };
