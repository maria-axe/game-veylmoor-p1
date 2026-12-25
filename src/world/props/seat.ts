import * as THREE from 'three';
import type { Interactable, Seat } from '../../core/interaction';

/**
 * A place to sit: (x, z) is where her hips go, height is the top of the cushion and turn is
 * the way she faces, like the turn of the furniture (0 looks towards +z).
 */
export function createSeat(x: number, height: number, z: number, turn: number, isLounging = false): Interactable {
  const seat: Seat = { position: new THREE.Vector3(x, height, z), turn, pose: isLounging ? 'lounge' : 'sit' };
  return { position: new THREE.Vector3(x, height + 0.15, z), seat, prompt: () => 'Sentar', use: () => {} };
}
