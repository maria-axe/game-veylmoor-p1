import * as THREE from 'three';
import { playSound } from '../../audio/film-sounds';
import { playSwitch } from '../../audio/sound-effects';
import { GLASS_SPOT } from '../../world/locations/apartment/kitchen/dish-rack';
import type { Reach } from '../actor';
import { along, through, watch } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';

const { smoothstep, lerp } = THREE.MathUtils;
/** Where the water falls from the tap, and the bottom of the sink. */
const TAP = new THREE.Vector3(5.06, 1.165, -5.19);
const SINK = 0.71;
/** Where the glass is left, and how far above its middle she takes hold of it. */
const COUNTER = new THREE.Vector3(4.98, 0.965, -5.66);
const GRIP_UP = new THREE.Vector3(0, 0.005, 0);
/** Where she stands to take it, and to fill it. */
const [AT_RACK, AT_TAP] = [new THREE.Vector3(4.66, 0, -4.97), new THREE.Vector3(4.72, 0, -5.13)];
/** When her hand goes out, has the glass, the water runs and stops, and she raises it. */
const [REACHES, TAKES, WATER, FULL, LIPS] = [5.4, 7, 8.9, 11.2, 12.8];
/** When something falls in the living room, after a silence; when the glass is put down, and she goes. */
const FALLS = 17.5;
const [PUT_DOWN, GOES] = [FALLS + 2.3, FALLS + 3.2];
/** The way of the glass in her hand: [when, where its middle is]: up out of the rack, along, then in under the spout. */
const CARRY: [number, THREE.Vector3][] = [
  [TAKES, GLASS_SPOT],
  [TAKES + 0.55, new THREE.Vector3(GLASS_SPOT.x, 1.1, GLASS_SPOT.z)],
  [TAKES + 1.35, new THREE.Vector3(4.94, 1.055, -5.17)],
  [WATER - 0.1, new THREE.Vector3(5.055, 1.04, -5.19)],
  [FULL + 0.15, new THREE.Vector3(5.055, 1.04, -5.19)],
  [FULL + 0.6, new THREE.Vector3(4.94, 1.07, -5.17)],
];
/** Her palm against its side, from the right, the fingers round the far side. */
const AHEAD = new THREE.Vector3(0.96, 0, -0.28).normalize();
const INWARD = new THREE.Vector3(-0.28, 0, -0.96).normalize();
const CARRIED: Reach = { at: [0.14, 0.33, 0.33], fingers: [-0.45, 0.1, 0.9], palm: [-0.9, 0, -0.42], isCup: true };
const AT_LIPS: Reach = { at: [0.02, 0.655, 0.19], fingers: [-0.72, 0.2, 0.62], palm: [-0.66, 0, -0.72], isCup: true };

/** The glass of water, and then the noise in the other room. */
export function createKitchen({ stage, actor, props, light, dread }: Crew): Scene {
  const { glass, stream } = props;
  const towardsLiving = new THREE.Vector3(1.2, 1.3, -8.5);
  const [seen, hand, held, off] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let tilt = 0;
  /** How she holds it: not yet, led to the tap, or carried. */
  let holds = 0;

  /** Leads her hand to the glass and then, with it, to the tap. */
  const lead = (t: number) => {
    let i = 0;
    while (i < CARRY.length - 1 && t > CARRY[i + 1][0]) i++;
    const [from, at] = CARRY[i];
    const [until, next] = CARRY[Math.min(i + 1, CARRY.length - 1)];
    hand.lerpVectors(at, next, smoothstep(t, from, Math.max(until, from + 0.01))).add(GRIP_UP);
    // on its way to the glass it comes in from her own side, open
    const near = smoothstep(t, REACHES, TAKES - 0.45);
    hand.addScaledVector(INWARD, -0.06 * (1 - near));
    hand.x -= 0.05 * (1 - near);
    hand.y += 0.02 * (1 - near);
    const closed = smoothstep(t, TAKES - 0.55, TAKES - 0.05);
    actor.grasp(hand, AHEAD, INWARD, 0, closed);
  };

  return {
    name: 'kitchen',
    seconds: FALLS + 10.7,
    start() {
      stage.setGloom(0.4);
      actor.tread = 0.7;
      actor.stand(0.75, -4.2, 0.4);
      actor.walk([[1.3, -4.62], [2.4, -4.8], [3.7, -4.98], [AT_RACK.x, AT_RACK.z]], 1.0, () => actor.face(5.6, AT_RACK.z));
      light(0, [5.0, 1.85, -6.2], 0xffdfb0, 1.0, 5);
      light(1, [2.4, 1.9, -3.4], 0x8fa6dc, 1.25, 5);
      glass.fill(0);
      glass.group.rotation.set(0, 0, 0);
      glass.group.position.copy(GLASS_SPOT);
      glass.group.visible = true;
      tilt = 0;
      holds = 0;
    },
    cues: [
      // what was low under the dark hall sinks away in the light
      [3, () => dread(0.08, 4)],
      [REACHES - 0.5, () => actor.look(GLASS_SPOT)],
      [TAKES + 0.5, () => actor.look(TAP)],
      [WATER, () => playSound('water', { volume: 0.8 })],
      [WATER + 0.05, () => (stream.visible = true)],
      [FULL, () => (stream.visible = false)],
      [FULL + 0.05, () => playSwitch(false)],
      [FULL + 0.65, () => actor.reach(CARRIED)],
      [LIPS - 0.3, () => actor.look(null)],
      [LIPS, () => actor.reach(AT_LIPS)],
      [LIPS + 0.6, () => actor.look(new THREE.Vector3(7, 2.5, AT_TAP.z))],
      [LIPS + 1.1, () => playSound('gulp', { volume: 0.55 })],
      [LIPS + 2, () => playSound('gulp', { volume: 0.6, pace: 0.94 })],
      [LIPS + 2.9, () => playSound('gulp', { volume: 0.5, pace: 1.05 })],
      // nothing at all, and then the noise, away in the living room
      [FALLS, () => playSound('book-fall', { volume: 1, side: 0.35 })],
      [FALLS + 0.05, () => dread(0.5, 3)],
      [FALLS + 0.2, () => actor.feel(0.4)],
      [FALLS + 0.25, () => actor.reach(CARRIED)],
      [FALLS + 0.4, () => actor.express('doubt', 1)],
      [FALLS + 0.45, () => actor.look(towardsLiving)],
      [FALLS + 2.1, () => actor.express('worry', 0.7)],
      // put down while her face is all that shows
      [PUT_DOWN, () => actor.let()],
      [PUT_DOWN + 0.2, () => actor.face(1.5, -7)],
      [PUT_DOWN + 0.8, () => actor.look(null)],
      [GOES, () => actor.walk([[3.4, -5.0], [1.95, -4.75], [1.0, -5.3], [0.7, -6.4], [0.65, -7.9]], 0.82)],
      [GOES + 4.3, () => light(0, [0.7, 1.9, -5.4], 0xffc58a, 1.7, 5)],
      [GOES + 4.3, () => light(1, [0.6, 1.7, -9.6], 0x7f98c8, 2.1, 6)],
    ],
    update(t, dt) {
      if (t > REACHES && t < FULL + 0.65) lead(t);
      // a step along the counter to the tap, seen only by the hand
      if (t > TAKES + 0.3 && t < PUT_DOWN) {
        const share = 1 - Math.exp(-4 * dt);
        actor.position.x = lerp(actor.position.x, AT_TAP.x, share);
        actor.position.z = lerp(actor.position.z, AT_TAP.z, share);
      }
    },
    settle(t, dt) {
      const { point } = actor.holding;
      if (t >= TAKES && t < PUT_DOWN) {
        // led to the tap it sits by her palm as she took it; then in her carrying hand, as it will
        const now = t < FULL + 0.65 ? 1 : 2;
        held.copy(point);
        if (now === 1) held.sub(GRIP_UP);
        // whatever the change, it starts from just where it was and settles
        if (now !== holds) off.subVectors(glass.group.position, held);
        holds = now;
        off.multiplyScalar(Math.exp(-2.5 * dt));
        glass.group.position.copy(held).add(off);
      } else glass.group.position.copy(t < TAKES ? GLASS_SPOT : COUNTER);
      glass.fill(0.86 * smoothstep(t, WATER + 0.3, FULL - 0.1) - 0.62 * smoothstep(t, LIPS + 1, LIPS + 3.4));
      tilt = THREE.MathUtils.damp(tilt, t > LIPS + 0.7 && t < FALLS - 0.2 ? 0.75 + 0.35 * smoothstep(t, LIPS + 1.1, LIPS + 3.3) : 0, 5, dt);
      // tipped towards her
      glass.group.rotation.set(0, 0, 0);
      glass.group.rotateOnWorldAxis(seen.set(Math.cos(actor.heading), 0, -Math.sin(actor.heading)), tilt);
      const surface = Math.min(TAP.y, glass.group.position.y + 0.02);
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
      // through her eyes: the glass in the rack, under the tap, up to her lips, and the ceiling as she drinks
      [5.1, through(actor, (t) => {
        const now = t + 5.1;
        const ahead = actor.toWorld(seen.set(0, 1.56 + 0.06 * smoothstep(now, LIPS + 0.6, LIPS + 2.8), 0.62));
        // the glass where it waits, then in her hand: under the tap, and over its rim while she drinks
        const drinks = smoothstep(now, LIPS - 0.6, LIPS + 0.4);
        return ahead.lerp(glass.group.position, lerp(0.92, 0.38, drinks));
      }, { quickness: 4 })],
      // the drink stops half way, and she turns to the dark of the hall
      [FALLS + 0.15, along(actor, { from: [-0.95, 1.52, 0.22], to: [-0.74, 1.5, 0.18], look: [0, 1.48, 0.02], lens: 32, lensTo: 28, shake: 0.9 })],
      // from the hall: she comes out of the light of the kitchen
      [GOES - 0.2, watch(actor, { from: [0.1, 1.3, -4.25], to: [-0.05, 1.42, -4.45], look: [0, 1.32, 0], lens: 40, lensTo: 44, shake: 1.1 })],
      [GOES + 4.3, watch(actor, { from: [-1.35, 0.4, -9.35], to: [-1.2, 0.5, -9.2], look: [0, 1.15, 0], lens: 44, shake: 0.6 })],
    ],
  };
}
