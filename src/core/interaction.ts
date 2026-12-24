import * as THREE from 'three';

/** Anything Carol can act on with the E key (or the hand button on touch). */
export interface Interactable {
  readonly position: THREE.Vector3;
  /** Label for the touch button; null when there is nothing to do. */
  prompt(): string | null;
  use(): void;
}

const REACH = 1.3;

/** The closest usable thing in front of her. */
export function pickTarget(items: Interactable[], position: THREE.Vector3, facing: THREE.Vector3) {
  const flat = (item: Interactable) => item.position.clone().sub(position).setY(0);
  return items
    .filter((item) => item.prompt() !== null && flat(item).length() < REACH && facing.dot(flat(item).normalize()) > 0.4)
    .sort((a, b) => flat(a).length() - flat(b).length())[0];
}
