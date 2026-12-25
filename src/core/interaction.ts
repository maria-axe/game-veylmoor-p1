import * as THREE from 'three';

/** Where and how she sits. */
export interface Seat {
  position: THREE.Vector3;
  turn: number;
  isLounging: boolean;
}

/** Anything Carol can act on with the E key (or the hand button on touch). */
export interface Interactable {
  readonly position: THREE.Vector3;
  /** Set on places to sit: acting on them sits her down. */
  readonly seat?: Seat;
  /** Spots to look at, for things wider than one spot; position is used when absent. */
  points?(): THREE.Vector3[];
  /** Label of the action; null when there is nothing to do. */
  prompt(): string | null;
  use(): void;
}

/** True when nothing solid stands between her and the spot. */
export type Sees = (from: THREE.Vector3, to: THREE.Vector3) => boolean;

const REACH = 1.2;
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
    for (const point of item.points?.() ?? [item.position]) {
      const x = point.x - from.x;
      const z = point.z - from.z;
      const distance = Math.hypot(x, z);
      if (distance > REACH + (isCurrent ? 0.1 : 0)) continue;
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
