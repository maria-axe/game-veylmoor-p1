import * as THREE from 'three';
import { playSound, type Heard } from '../../audio/film-sounds';
import { say } from '../../audio/voice';
import { cutToBlack } from '../../ui/film-screen';
import { along, glide, watch, type Spot } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';

const { smoothstep, lerp } = THREE.MathUtils;
const WEST = Math.PI / 2;
/** When the door starts to open by itself, how long it takes, and when the hands come. */
const [CREAK, OPENING, SEIZED] = [13.4, 7.5, 37.1];

/** The cabin by the lake: the door opens, something calls her twice, and dark hands pull her in. */
export function createDream({ stage, actor, props, light, dread }: Crew): Scene {
  const door = stage.dream(null).clone();
  /** Told from the threshold: out along the deck, up, and to the right of who walks in. */
  const from = (out: number, up: number, right: number): Spot => [door.x + out, door.y + up, door.z - right];
  const wrists = [new THREE.Vector3(), new THREE.Vector3()];
  const tips = [new THREE.Vector3(), new THREE.Vector3()];
  const palms = [new THREE.Vector3(), new THREE.Vector3()];
  const face = new THREE.Vector3(...from(0, 1.35, 0));
  let heart: Heard | null = null;
  let pulled = 0;
  /** The night in the woods: wind, and crickets until the door moves. */
  let [wind, crickets]: (Heard | null)[] = [null, null];

  /** i: 0 is their left hand, on her right as she looks at them. */
  const claws = (t: number) => {
    if (t < 30.5) return void (props.claws.group.visible = false);
    // first the fingers alone come round the frame of the door, slowly, one hand and then the other
    const creep = [smoothstep(t, 30.9, 33.5), smoothstep(t, 32.5, 34.9)];
    const strike = smoothstep(t, SEIZED - 0.32, SEIZED);
    [0, 1].forEach((i) => {
      const side = i ? -1 : 1;
      const [high, low] = [i ? 1.52 : 1.28, i ? 0 : 0];
      // hanging on the frame
      wrists[i].set(...from(lerp(-0.62, -0.2, creep[i]), high + low, side * 0.5));
      tips[i].set(...from(lerp(-0.4, 0.3, creep[i]), high + 0.06, side * lerp(0.5, 0.78, creep[i])));
      palms[i].set(...from(-1, 0, side * 0.35)).sub(new THREE.Vector3(...from(0, 0, 0)));
      if (!strike) return;
      // and then both leap at her
      const { position } = actor;
      // at the camera while it sees through her eyes, then on her shoulders
      const isSeen = t < SEIZED + 0.06;
      const shoulder = new THREE.Vector3(position.x - (isSeen ? 0.34 : 0), position.y + (isSeen ? 1.45 : 1.36), position.z - side * (isSeen ? 0.11 : 0.2));
      wrists[i].lerp(shoulder.clone().add(new THREE.Vector3(-0.27, 0.05, -side * 0.06)), strike);
      tips[i].lerp(shoulder.clone().add(new THREE.Vector3(0.05, 0.03, 0)), strike);
      palms[i].lerp(new THREE.Vector3(-0.1, -0.5, side * 0.8), strike);
    });
    props.claws.reach(wrists, tips, palms, strike ? 0.15 + 0.75 * smoothstep(t, SEIZED - 0.06, SEIZED + 0.12) : 0.32 + 0.12 * Math.sin(t * 2.3));
  };

  return {
    name: 'dream',
    seconds: SEIZED + 1.55,
    exposure: 1.9,
    start() {
      cutToBlack(true);
      stage.dream(0);
      stage.setGloom(0.6);
      pulled = 0;
      actor.tread = 0.42;
      actor.stand(door.x + 13.4, door.z, WEST);
      actor.walk([[door.x + 8, door.z + 0.1], [door.x + 3.1, door.z]], 0.86);
      actor.feel(0.25, 0, true);
      actor.look(face);
      props.darkness.position.set(door.x - 0.16, door.y + 1.3, door.z);
      props.darkness.rotation.set(0, WEST, 0);
      props.darkness.visible = true;
      props.mist.group.position.copy(door);
      props.mist.group.visible = true;
      // the moon behind the house catches her edges; a colder light finds the boards
      light(0, from(4.6, 3.6, 3.4), 0x7f98c8, 9, 13);
      light(1, from(-0.6, 5.2, -7.5), 0x9db4e6, 9, 20);
    },
    cues: [
      [0.1, () => cutToBlack(false, 2)],
      [0.1, () => dread(0.4, 5)],
      [0.1, () => (wind = playSound('wind', { volume: 1, isLoop: true, rise: 1.5 }))],
      [0.1, () => (crickets = playSound('crickets', { volume: 0.75, isLoop: true, rise: 1 }))],
      [0.1, () => actor.express('worry', 0.6)],
      [3.4, () => playSound('owl', { volume: 0.6, side: -0.7 })],
      [9.2, () => playSound('owl', { volume: 0.4, side: 0.6, pace: 0.93 })],
      // all at once nothing sings any more
      [CREAK - 1.5, () => crickets?.stop(0.25)],
      [CREAK - 1.4, () => wind?.to(0.45, 1.2)],
      [CREAK - 1.3, () => dread(0.15, 1)],
      [CREAK - 0.25, () => playSound('creak', { volume: 0.95 })],
      [CREAK + 0.2, () => dread(0.75, 4)],
      [CREAK + 0.6, () => actor.feel(0.5)],
      [22.5, () => say('call')],
      // who would know her name out here?
      [23.2, () => actor.express('doubt', 0.7)],
      [23.9, () => (heart = playSound('heart', { volume: 0.5, isLoop: true, rise: 3 }))],
      [25.5, () => say('whoIsIt')],
      [30, () => say('call')],
      // cold light on what comes round the frame
      [30.4, () => light(1, from(1.1, 2.0, 0.2), 0x9db4e6, 2.6, 3.2)],
      [30.5, () => actor.walk([[door.x + 1.12, door.z]], 0.42)],
      [30.8, () => actor.feel(0.8)],
      [30.8, () => actor.express('worry')],
      [30.9, () => heart?.to(0.95, 5)],
      [SEIZED - 3.15, () => playSound('swell', { volume: 0.75 })],
      [SEIZED - 0.3, () => actor.feel(1, 0.8)],
      [SEIZED - 0.1, () => playSound('grab', { volume: 1 })],
      [SEIZED + 0.62, () => cutToBlack(true)],
      [SEIZED + 0.6, () => heart?.stop(0.2)],
      [SEIZED + 0.6, () => wind?.stop(0.3)],
      [SEIZED + 0.6, () => dread(0, 0.4)],
    ],
    update(t, dt) {
      props.mist.drift(t);
      const open = smoothstep(t, CREAK, CREAK + OPENING);
      // it sticks and gives, like an old hinge
      stage.dream(THREE.MathUtils.clamp(open + Math.sin(t * 5) * 0.012 * Math.sin(open * Math.PI), 0, 1));
      const pull = Math.max(0, t - SEIZED - 0.1);
      if (pull) {
        pulled += pull * 26 * dt;
        actor.position.x = door.x + 1.12 - pulled;
        actor.position.y = door.y + Math.min(0.12, pulled * 0.12);
      }
      claws(t);
    },
    end() {
      props.claws.group.visible = props.darkness.visible = props.mist.group.visible = false;
      stage.dream(null);
      actor.look(null);
      heart = wind = crickets = null;
      actor.feel(0, 0, true);
      actor.express(null);
    },
    shots: [
      // low behind her: the house stands over her, black against the moon
      [0, along(actor, { from: [0.95, 0.5, -2.3], to: [0.6, 0.85, -1.7], look: [-0.25, 2.5, 6], lens: 54, lensTo: 50, shake: 0.8 })],
      // her face, the camera backing away before her
      [5.2, along(actor, { from: [-0.42, 1.5, 1.5], to: [-0.22, 1.5, 1.05], look: [0, 1.5, 0], lens: 30, shake: 1.1 })],
      // from the dark by the door, she comes up out of the mist
      [8.9, glide({ from: from(0.45, 1.2, 1.35), to: from(0.6, 1.3, 1.05), look: from(6, 1.15, 0), lookTo: from(4, 1.35, 0), lens: 40, lensTo: 34, shake: 0.6 })],
      // the door gives way
      [CREAK - 0.4, glide({ from: from(2.9, 0.55, -1.15), to: from(1.75, 0.95, -0.55), look: from(0, 1.35, 0.1), lens: 47, shake: 0.5 })],
      // over her shoulder: it goes on opening, onto nothing
      [18.1, along(actor, { from: [0.5, 1.66, -1.15], to: [0.36, 1.62, -0.72], look: [-0.12, 1.36, 4], lens: 38, shake: 0.9 })],
      // what is inside looks out at her
      [22.1, glide({ from: from(-2.4, 1.25, -0.15), to: from(-1.7, 1.3, -0.05), look: from(4, 1.35, 0), lens: 40, shake: 0.7 })],
      [25.1, along(actor, { from: [0.34, 1.52, 1.05], to: [0.22, 1.51, 0.86], look: [0, 1.49, 0], lens: 29, shake: 0.8 })],
      [29.3, along(actor, { from: [0, 1.52, 0.18], to: [0, 1.5, 0.3], look: [0, 1.36, 4], lens: 52, lensTo: 40, shake: 1.6 })],
      // the fingers on the frame, and her coming nearer
      [31.7, glide({ from: from(0.95, 1.42, -0.55), to: from(0.8, 1.44, -0.35), look: from(0.1, 1.42, 0.62), lens: 34, shake: 0.7 })],
      [33.4, watch(actor, { from: from(0.5, 1.72, 1.7), to: from(0.32, 1.62, 1.42), look: [-0.55, 1.42, 0.75], lookTo: [-0.3, 1.42, 0.5], lens: 42, shake: 0.6 })],
      [34.8, along(actor, { from: [0.06, 1.5, 0.2], to: [0, 1.48, 0.26], look: [0, 1.38, 3], lens: 48, lensTo: 58, shake: 2 })],
      // seen from the side as they take her
      [SEIZED + 0.06, glide({ from: from(1.7, 1.35, -1.9), to: from(1.2, 1.35, -1.6), look: from(0.7, 1.25, 0), lookTo: from(-0.6, 1.15, 0), lens: 44, shake: 5 })],
    ],
  };
}
