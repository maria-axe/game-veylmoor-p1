import * as THREE from 'three';
import type { Grips } from '../player/carol-hands';

/** The pedals and the wheel: each from -1 to 1. */
export interface Controls {
  throttle: number;
  /** Positive to the right. */
  steer: number;
  brake: boolean;
}

/** Where and how she sits. */
export interface Seat {
  position: THREE.Vector3;
  turn: number;
  pose: 'sit' | 'lounge' | 'drive';
  /**
   * Set inside a car, seen through her eyes or from outside: center is what the outside view
   * circles, body is the car's collider, which that view must not stop at.
   */
  car?: {
    center: THREE.Vector3;
    body: number;
    grips: Grips;
    /** True with the door shut behind her: only then do the pedals work. */
    isShut(): boolean;
    /** Keeps the camera outside in the room the car is in; returns how high it may be there. */
    confine(wanted: THREE.Vector3): number;
    /** Where she is once out of it. */
    exit: THREE.Vector3;
    /** Moves the car for one frame; returns how much it turned. */
    drive(dt: number, controls: Controls): number;
  };
  /** The way out of it, on the F key, wherever the camera looks. */
  door?: Interactable;
  /** True while something keeps her from getting up by walking off. */
  isLocked?(): boolean;
  /** True once the way out is open and she is to get up. */
  isLeaving?(): boolean;
}

/** Anything Carol can act on with the E key (or the hand button on touch). */
export interface Interactable {
  readonly position: THREE.Vector3;
  /** Set on the car: it answers to F and not to E, from any side of the door and unaimed. */
  readonly isVehicle?: boolean;
  /** Set on places to sit: acting on them sits her down. */
  readonly seat?: Seat;
  /** Spots to look at, for things wider than one spot; position is used when absent. */
  points?(): THREE.Vector3[];
  /** Where she must stand to do it: she walks there first. Null when she is well where she is. */
  standAt?(): THREE.Vector3 | null;
  /** Set on what is only done when nothing else is meant: what it weighs against a distance and an angle, wherever it is. */
  readonly weight?: number;
  /** Told each frame where the player looks, for things that depend on it. from: the middle of her body. */
  aim?(camera: THREE.Camera, from: THREE.Vector3): void;
  /** Label of the action; null when there is nothing to do. */
  prompt(): string | null;
  use(): void;
}

/** Something she has with her that answers to a key of its own, wherever she is and whatever she looks at. */
export interface Gadget {
  /** Label of the action; null when there is nothing to do. */
  prompt(): string | null;
  use(): void;
}

/** True when nothing solid stands between her and the spot. */
export type Sees = (from: THREE.Vector3, to: THREE.Vector3) => boolean;

const REACH = 1.2;
/** What is further than this above or below the middle of her body is on another floor. */
const STOREY = 2;
/** How far from the middle of the view a thing can be: 55 degrees to each side. */
const VIEW = THREE.MathUtils.degToRad(55);
/** Closer than this she is on top of it, and the direction to it means nothing. */
const ON_TOP = 0.15;
/** How much a metre of distance weighs against a radian off the middle of the view. */
const DISTANCE_WEIGHT = 0.8;
/** The chosen thing keeps an edge, so the text does not flicker between two. */
const KEEP = 0.2;

/**
 * What the player is looking at, within her reach: view is the flat direction of the
 * camera, not of her body, and nothing behind a wall counts.
 */
export function pickTarget(items: Interactable[], from: THREE.Vector3, view: THREE.Vector3, current: Interactable | undefined, sees: Sees) {
  let best: Interactable | undefined;
  let bestScore = Infinity;
  for (const item of items) {
    if (item.prompt() === null) continue;
    const isCurrent = item === current;
    if (item.weight !== undefined) {
      if (item.weight >= bestScore) continue;
      best = item;
      bestScore = item.weight;
      continue;
    }
    for (const point of item.points?.() ?? [item.position]) {
      const x = point.x - from.x;
      const z = point.z - from.z;
      const distance = Math.hypot(x, z);
      if (distance > REACH + (isCurrent ? 0.1 : 0) || Math.abs(point.y - from.y) > STOREY) continue;
      const angle = distance < ON_TOP ? 0 : Math.acos(THREE.MathUtils.clamp((x * view.x + z * view.z) / distance, -1, 1));
      if (angle > VIEW + (isCurrent ? 0.15 : 0)) continue;
      const score = angle + DISTANCE_WEIGHT * distance - (isCurrent ? KEEP : 0);
      // the wall test costs the most, so it comes last
      if (score >= bestScore || !sees(from, point)) continue;
      best = item;
      bestScore = score;
    }
  }
  return best;
}
