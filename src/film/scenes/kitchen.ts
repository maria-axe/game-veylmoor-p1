import * as THREE from 'three';
import { playSound } from '../../audio/film-sounds';
import { playSwitch } from '../../audio/sound-effects';
import type { Reach } from '../actor';
import { along, through, watch } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';

const { smoothstep } = THREE.MathUtils;
/** Where the water falls from the tap, and the bottom of the sink. */
const TAP = new THREE.Vector3(5.06, 1.165, -5.19);
const SINK = 0.71;
/** Where the glass is left, and when. */
const COUNTER = new THREE.Vector3(4.98, 0.965, -5.66);
const PUT_DOWN = 16.2;
const UNDER: Reach = { at: [0, 0.29, 0.53], fingers: [-0.55, 0, 0.85], palm: [-0.85, 0, -0.5] };
const CARRIED: Reach = { at: [0.14, 0.33, 0.33], fingers: [-0.45, 0.1, 0.9], palm: [-0.9, 0, -0.42] };
const AT_LIPS: Reach = { at: [0.02, 0.655, 0.19], fingers: [-0.72, 0.2, 0.62], palm: [-0.66, 0, -0.72] };

/** The glass of water, and then the noise in the other room. */
export function createKitchen({ stage, actor, props, light, dread }: Crew): Scene {
  const { glass, stream } = props;
  const towardsLiving = new THREE.Vector3(1.2, 1.3, -8.5);
  const seen = new THREE.Vector3();
  let tilt = 0;
  return {
    name: 'kitchen',
    seconds: 24.6,
    start() {
      stage.setGloom(0.25);
      actor.tread = 0.5;
      actor.stand(0.75, -4.2, 0.4);
      actor.walk([[1.3, -4.62], [2.4, -4.8], [3.7, -5.15], [4.66, -5.2]], 1.0, () => actor.face(5.2, -5.2));
      light(0, [5.0, 1.85, -6.2], 0xffdfb0, 1.15, 5);
      light(1, [2.4, 1.9, -3.4], 0x8fa6dc, 1.6, 5);
      glass.fill(0);
      tilt = 0;
    },
    cues: [
      [5.2, () => (glass.group.visible = true)],
      [5.2, () => actor.reach(UNDER)],
      [5.2, () => actor.look(TAP)],
      [6, () => playSound('water', { volume: 0.8 })],
      [6.05, () => (stream.visible = true)],
      [8.35, () => (stream.visible = false)],
      [8.4, () => playSwitch(false)],
      [8.7, () => actor.reach(CARRIED)],
      [9.4, () => actor.look(null)],
      [9.7, () => actor.reach(AT_LIPS)],
      [10.3, () => actor.look(new THREE.Vector3(7, 2.5, -5.2))],
      [10.9, () => playSound('gulp', { volume: 0.55 })],
      [11.8, () => playSound('gulp', { volume: 0.6, pace: 0.94 })],
      [12.7, () => playSound('gulp', { volume: 0.5, pace: 1.05 })],
      // the noise, away in the living room
      [13.9, () => playSound('book-fall', { volume: 0.85, side: 0.35 })],
      [13.95, () => dread(0.5, 2.5)],
      [14.1, () => actor.feel(0.4)],
      [14.3, () => actor.express('doubt', 1)],
      [16, () => actor.express('worry', 0.7)],
      [14.15, () => actor.reach(CARRIED)],
      [14.35, () => actor.look(towardsLiving)],
      // put down while her face is all that shows
      [PUT_DOWN, () => actor.let()],
      [16.4, () => actor.face(1.5, -7)],
      [17, () => actor.look(null)],
      [17.1, () => actor.walk([[3.4, -5.0], [1.95, -4.75], [1.0, -5.3], [0.7, -6.4], [0.65, -7.9]], 0.92)],
      [21.4, () => light(0, [0.7, 1.9, -5.4], 0xffc58a, 2, 5)],
      [21.4, () => light(1, [0.6, 1.7, -9.6], 0x7f98c8, 2.4, 6)],
    ],
    settle(t, dt) {
      const { point, share } = actor.holding;
      // it stands on the counter until her hand is round it
      if (t < PUT_DOWN) glass.group.position.copy(point);
      else glass.group.position.copy(COUNTER);
      glass.group.visible = t > PUT_DOWN || (t > 5.2 && share > 0.55);
      glass.fill(0.86 * smoothstep(t, 6.3, 8.3) - 0.62 * smoothstep(t, 10.8, 13.2));
      tilt = THREE.MathUtils.damp(tilt, t > 10.4 && t < 13.8 ? 0.75 + 0.35 * smoothstep(t, 10.8, 13) : 0, 5, dt);
      // tipped towards her
      glass.group.rotation.set(0, 0, 0);
      glass.group.rotateOnWorldAxis(new THREE.Vector3(Math.cos(actor.heading), 0, -Math.sin(actor.heading)), tilt);
      const surface = Math.min(TAP.y, point.y + 0.02);
      stream.position.copy(TAP);
      stream.scale.set(1, TAP.y - Math.max(SINK, surface - 0.05), 1);
    },
    end() {
      stream.visible = glass.group.visible = false;
      actor.let();
      actor.express(null);
    },
    shots: [
      [0, watch(actor, { from: [4.5, 1.62, -3.25], to: [4.25, 1.55, -3.5], look: [0, 1.25, 0], lens: 48, lensTo: 42, shake: 0.7 })],
      // through her eyes: the glass under the tap, then up to her lips, and the ceiling as she drinks
      [5.1, through(actor, (t) => {
        const { point, share } = actor.holding;
        // the tap at first, then the glass, seen over its rim while she drinks
        const ahead = actor.toWorld(seen.set(0, 1.56 + 0.06 * smoothstep(t, 5.8, 8), 0.62));
        return ahead.lerp(point, 1 - 0.62 * smoothstep(t, 4.7, 5.7)).lerp(TAP, share > 0.55 ? 0 : 1);
      }, { quickness: 4 })],
      // the drink stops half way, and she turns to the dark of the hall
      [14.05, along(actor, { from: [-0.95, 1.52, 0.22], to: [-0.74, 1.5, 0.18], look: [0, 1.48, 0.02], lens: 32, lensTo: 28, shake: 0.9 })],
      // from the hall: she comes out of the light of the kitchen
      [16.9, watch(actor, { from: [0.1, 1.3, -4.25], to: [-0.05, 1.42, -4.45], look: [0, 1.32, 0], lens: 40, lensTo: 44, shake: 1.1 })],
      [21.4, watch(actor, { from: [-1.35, 0.4, -9.35], to: [-1.2, 0.5, -9.2], look: [0, 1.15, 0], lens: 44, shake: 0.6 })],
    ],
  };
}
