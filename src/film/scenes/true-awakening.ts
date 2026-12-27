import * as THREE from 'three';
import { cutToBlack } from '../../ui/film-screen';
import { along, glide } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';
import { lieInBed, startAwake } from './bed';

/** When she sits up. */
const WAKES = 1.22;

/** She wakes again, and this time it is real: the same room, quiet and still. */
export function createTrueAwakening(crew: Crew): Scene {
  const { actor } = crew;
  const door = new THREE.Vector3(0.6, 1.2, -2.6);
  return {
    name: 'awake',
    seconds: 12.6,
    start() {
      cutToBlack(true);
      lieInBed(crew);
      crew.stage.setGloom(0.1);
    },
    cues: [
      [1.2, () => cutToBlack(false)],
      [WAKES, () => startAwake(crew)],
      [2.6, () => actor.feel(0.75)],
      [4.2, () => actor.look(door)],
      [7, () => actor.express('worry', 0.8)],
      [8, () => actor.look(null)],
      [8, () => actor.feel(0.3)],
      [10.6, () => cutToBlack(true, 1.8)],
    ],
    update(t, dt) {
      if (t > WAKES) crew.props.blanket.slide(dt);
    },
    shots: [
      [0, glide({ from: [-1.95, 1.75, 1.75], to: [-1.75, 1.6, 1.85], look: [-1.9, 0.75, 0.95], lookTo: [-1.7, 1.05, 0.95], lens: 46, shake: 2.4 })],
      [2.9, along(actor, { from: [-0.5, 0.9, 1.05], to: [-0.4, 0.88, 0.9], look: [0, 0.72, 0.02], lens: 32, shake: 0.9 })],
      [7, glide({ from: [0.4, 1.35, 0.7], to: [1.5, 1.55, 0.35], look: [-1.6, 0.95, 0.9], lens: 42, shake: 0.35 })],
    ],
  };
}
