import * as THREE from 'three';
import type { Interactable } from '../../core/interaction';
import type { Builder } from './builder';

/** One place of the game. It builds itself in the constructor. */
export abstract class Location {
  readonly interactables: Interactable[] = [];

  constructor(protected readonly builder: Builder) {}

  /** Animations of the place; viewer is where Carol is. */
  update(_dt: number, _viewer: THREE.Vector3) {}
}
