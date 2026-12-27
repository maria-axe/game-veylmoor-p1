import type * as THREE from 'three';
import type { Television } from '../world/locations/apartment/living-room/television';
import type { Builder } from '../world/shared/builder';

/** The parts of the world that the film moves by itself. */
export interface Stage {
  builder: Builder;
  television: Television;
  setBedroomDoor(isOpen: boolean): void;
  /** Holds the leaf of that door so many radians open, without its sound. */
  poseBedroomDoor(angle: number): void;
  /** The cabin of the dream, its door open so far; null when it is over. Returns where its threshold is. */
  dream(door: number | null): THREE.Vector3;
  /** Darker than the night already is, from 0 to 1. */
  setGloom(share: number): void;
}
