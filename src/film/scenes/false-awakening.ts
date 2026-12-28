import * as THREE from 'three';
import { playSound } from '../../audio/film-sounds';
import { playSwitch } from '../../audio/sound-effects';
import { say } from '../../audio/voice';
import { bedroomKnob } from '../../world/locations/apartment/bedroom/bedroom-door';
import { cutToBlack } from '../../ui/film-screen';
import { along, glide, watch } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';
import { RISE_SECONDS } from '../../player/rise';
import { BEDSIDE, lieInBed, startAwake } from './bed';

const { smoothstep } = THREE.MathUtils;
/** When she sits up, and sets off for the door. */
const WAKES = 0.92;
const SETS_OFF = 14.6 + RISE_SECONDS + 0.1;
/** When her hand comes up to the knob, turns it, and she pushes; and when she is seen from the hall. */
const [REACHES, TURNS, PUSHES, FROM_HALL] = [SETS_OFF + 3.3, SETS_OFF + 4.7, SETS_OFF + 5.2, SETS_OFF + 8];
/** Where she stops before the door, and the way on through it, by the free side. */
const BEFORE_DOOR: [number, number] = [0.78, -2.05];
const THROUGH: [number, number][] = [[0.72, -2.45], [0.65, -2.85], [0.62, -3.6]];
/** How far open the leaf is when her hand leaves it, and in the end. */
const [LET_GO, WIDE] = [0.62, 1.6];

/** She wakes with a start, tells herself it was only a nightmare and gets up for a glass of water. */
export function createFalseAwakening(crew: Crew): Scene {
  const { stage, actor, props, light, dread } = crew;
  const window = new THREE.Vector3(2.5, 1.5, 1.2);
  const hands = new THREE.Vector3(-0.9, 0.55, 0.9);
  const [knob, point, ahead, inward] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const UP = new THREE.Vector3(0, 1, 0);
  let swung = 0;
  let isOff = false;
  return {
    name: 'bedroom',
    seconds: SETS_OFF + 10.5,
    start() {
      cutToBlack(true);
      lieInBed(crew);
      actor.tread = 0.7;
      swung = 0;
      isOff = false;
    },
    cues: [
      // drawn once behind the black, so that the graphics card has her ready when she must be there at once
      [0.1, () => (props.grandmother.group.visible = true)],
      [0.6, () => (props.grandmother.group.visible = false)],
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
      [SETS_OFF, () => actor.walk([[-0.5, -0.7], [0.45, -1.35], [0.8, -1.75], BEFORE_DOOR], 0.95, () => actor.face(BEFORE_DOOR[0], -4))],
      [SETS_OFF + 1, () => light(0, [1.1, 2.1, -1.3], 0x8fa6dc, 2.1, 5)],
      [SETS_OFF + 1, () => light(1, [0.7, 1.9, -4.4], 0xffc58a, 0.4, 5)],
      [SETS_OFF + 1, () => stage.setGloom(0.5)],
      // the latch, a long complaint of the hinges, and the dark of the hall with something low under it
      [TURNS + 0.2, () => playSwitch(false)],
      [PUSHES - 0.15, () => playSound('creak', { volume: 0.45, pace: 1.1 })],
      [PUSHES, () => dread(0.34, 6)],
      [PUSHES, () => actor.walk(THROUGH, 0.48)],
    ],
    end() {
      props.blanket.lie(null);
    },
    update(t, dt) {
      if (t > WAKES) crew.props.blanket.slide(dt);
      if (t < REACHES) return;
      if (isOff) {
        // the leaf goes on by itself
        swung = THREE.MathUtils.damp(swung, WIDE, 1.6, dt);
        return;
      }
      // the leaf goes before her as far as she has come, her hand on its knob
      if (t > PUSHES) swung = Math.asin(THREE.MathUtils.clamp((BEFORE_DOOR[1] - actor.position.z) / 1.07, swung ? Math.sin(swung) : 0, 1));
      const near = smoothstep(t, REACHES, REACHES + 0.9);
      const turn = 0.75 + 0.45 * smoothstep(t, TURNS, TURNS + 0.4);
      ahead.set(0.12, -0.2, -1).normalize().applyAxisAngle(UP, swung * 0.6);
      inward.set(-Math.cos(turn), -Math.sin(turn), 0).applyAxisAngle(UP, swung * 0.6);
      // her palm round it, coming from a little above and behind
      point.copy(bedroomKnob(swung, knob));
      point.y += 0.05 * (1 - near);
      point.z += 0.08 * (1 - near);
      // the elbow low and by her side, as anyone's at a door
      actor.grasp(point, ahead, inward, 0, near, 0.3);
      if (swung < LET_GO) return;
      isOff = true;
      actor.let();
    },
    // after the world, which would swing the leaf its own way
    settle(t) {
      if (t >= REACHES) stage.poseBedroomDoor(swung);
    },
    shots: [
      [0, glide({ from: [0.1, 1.35, 1.8], to: [-0.35, 1.25, 1.5], look: [-1.75, 0.72, 0.95], lookTo: [-1.65, 1.12, 0.95], lens: 38, shake: 3 })],
      [2.7, along(actor, { from: [0.62, 1.02 - 0.1, 1.35], to: [0.42, 0.98 - 0.1, 1.08], look: [0, 0.72, 0.02], lens: 34, shake: 1 })],
      [9.2, glide({ from: [-1.15, 1.2, -0.55], to: [-1.0, 1.12, -0.2], look: [-1.6, 1.12, 0.95], lens: 34, shake: 0.7 })],
      [14.6, glide({ from: [-0.2, 0.95, -1.35], to: [-0.42, 1.2, -1.4], look: [-1.2, 0.82, 0.2], lookTo: [-1.18, 1.22, 0], lens: 40, shake: 0.6 })],
      [18.25, along(actor, { from: [0.9, 1.45, -1.5], to: [0.5, 1.6, -1.6], look: [0, 1.35, 1.2], lens: 46, shake: 1.2 })],
      // from her side, or her arm would look short and bent, and once her hand is there: it turns the knob
      [REACHES + 0.85, glide({ from: [1.78, 1.38, -1.5], to: [1.7, 1.33, -1.6], look: [1.0, 1.13, -2.35], lens: 38, shake: 0.6 })],
      // over her other shoulder: the leaf goes, and the dark opens past her
      [PUSHES + 0.1, glide({ from: [0.35, 1.62, -1.3], to: [0.42, 1.56, -1.6], look: [1.0, 1.12, -2.55], lookTo: [0.92, 1.15, -3.05], lens: 38, shake: 0.7 })],
      [FROM_HALL, watch(actor, { from: [0.95, 1.25, -5.9], to: [0.85, 1.35, -5.3], look: [0, 1.35, 0], lens: 34, shake: 0.7 })],
    ],
  };
}
