import * as THREE from 'three';
import { playSound } from '../../audio/film-sounds';
import { say } from '../../audio/voice';
import { cutToBlack } from '../../ui/film-screen';
import { along, glide, watch } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';
import { RISE_SECONDS } from '../../player/rise';
import { BEDSIDE, lieInBed, startAwake } from './bed';

/** When she sits up. */
const WAKES = 0.92;

/** She wakes with a start, tells herself it was only a nightmare and gets up for a glass of water. */
export function createFalseAwakening(crew: Crew): Scene {
  const { stage, actor, props, light, dread } = crew;
  const window = new THREE.Vector3(2.5, 1.5, 1.2);
  const hands = new THREE.Vector3(-0.9, 0.55, 0.9);
  return {
    name: 'bedroom',
    seconds: 24.5,
    start() {
      cutToBlack(true);
      lieInBed(crew);
      actor.tread = 0.5;
    },
    cues: [
      [0.9, () => cutToBlack(false)],
      [WAKES, () => startAwake(crew)],
      [2.2, () => actor.feel(0.65)],
      [2.4, () => actor.look(window)],
      [3.4, () => say('nightmare')],
      [5, () => actor.look(hands)],
      [7.6, () => actor.look(null)],
      [7.6, () => actor.feel(0.15)],
      [9.6, () => say('silly')],
      [10.4, () => actor.look(hands)],
      [12, () => actor.feel(0)],
      [13, () => actor.look(null)],
      [14.1, () => playSound('cloth', { volume: 0.7 })],
      // the film cuts to her on the edge of the bed, the blanket thrown back; she gathers herself and gets up
      [14.6, () => props.blanket.lie('aside')],
      [14.6, () => actor.stand(...BEDSIDE, 0, 'rise')],
      [14.6 + RISE_SECONDS - 1.9, () => playSound('cloth', { volume: 0.5 })],
      [14.6 + RISE_SECONDS + 0.1, () => actor.walk([[-0.7, -0.75], [0.3, -1.5], [0.6, -2.2], [0.62, -3.6]], 1.05)],
      [20, () => stage.setBedroomDoor(true)],
      [19.1, () => light(0, [1.1, 2.1, -1.3], 0x8fa6dc, 2.4, 5)],
      [19.1, () => light(1, [0.7, 1.9, -4.4], 0xffc58a, 0.5, 5)],
      [20.1, () => dread(0.16, 4)],
    ],
    end() {
      props.blanket.lie(null);
    },
    update(t, dt) {
      if (t > WAKES) crew.props.blanket.slide(dt);
    },
    shots: [
      [0, glide({ from: [0.1, 1.35, 1.8], to: [-0.35, 1.25, 1.5], look: [-1.75, 0.72, 0.95], lookTo: [-1.65, 1.12, 0.95], lens: 38, shake: 3 })],
      [2.7, along(actor, { from: [0.62, 1.02 - 0.1, 1.35], to: [0.42, 0.98 - 0.1, 1.08], look: [0, 0.72, 0.02], lens: 34, shake: 1 })],
      [9.2, glide({ from: [-1.15, 1.2, -0.55], to: [-1.0, 1.12, -0.2], look: [-1.6, 1.12, 0.95], lens: 34, shake: 0.7 })],
      [14.6, glide({ from: [-0.2, 0.95, -1.35], to: [-0.42, 1.2, -1.4], look: [-1.2, 0.82, 0.2], lookTo: [-1.18, 1.22, 0], lens: 40, shake: 0.6 })],
      [18.25, along(actor, { from: [0.9, 1.45, -1.5], to: [0.5, 1.6, -1.6], look: [0, 1.35, 1.2], lens: 46, shake: 1.2 })],
      [21.3, watch(actor, { from: [0.95, 1.25, -5.9], to: [0.85, 1.35, -5.3], look: [0, 1.35, 0], lens: 34, shake: 0.7 })],
    ],
  };
}
