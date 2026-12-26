import * as THREE from 'three';
import { playSound, type Heard } from '../../audio/film-sounds';
import { playSwitch } from '../../audio/sound-effects';
import { say } from '../../audio/voice';
import { KNUCKLES, ROUND } from '../../player/carol-hands';
import { cutToBlack } from '../../ui/film-screen';
import { along, glide, through, watch } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';
import { BOOK } from '../props/things';

const { smoothstep, smootherstep, lerp } = THREE.MathUtils;
/** Where the book lies, and its place on the shelf: at the free end of the row. */
const FLOOR = new THREE.Vector3(-2.06, BOOK.thick / 2 + 0.004, -9.14);
const SHELF = new THREE.Vector3(-2.7, 1.28 + BOOK.high / 2, -9.0);
const STAND: [number, number] = [-2.22, -8.92];
const SCREEN = new THREE.Vector3(0.7, 1.12, -12.12);
/** When her hand is on the book, when it is back in its place, and when the set turns on. */
const [TAKEN, PLACED, ON] = [6, 13.1, 13.65];
/** When the film goes over to her own eyes. */
const EYES = 1.9;
/** When her grandmother speaks, and the scream. */
const [SPEAKS, SCREAM] = [34, 39.4];
/** She is only ever glimpsed, nearer each time: when, for how long, how tall she is in the picture and where her head is. */
const GLIMPSES: { at: number; lasts: number; tall: number; top: number; isNear?: boolean }[] = [
  { at: 29.9, lasts: 0.42, tall: 0.3, top: 0.46 },
  { at: 32.3, lasts: 0.32, tall: 0.86, top: 0.74 },
  { at: 37.3, lasts: 0.2, tall: 1.6, top: 0.86 },
  { at: SCREAM - 0.6, lasts: 0.44, tall: 1.05, top: 0.92, isNear: true },
];
const UPWARDS = new THREE.Vector3(0, 1, 0);

/** Where the wrist is on the book as she holds it: the palm on its side, the fingers over the edge of the pages. */
const WRIST = new THREE.Vector3(BOOK.thick / 2 + 0.017, 0, BOOK.deep / 2 + 0.035);

/** The book on the floor; the set that turns itself on; and who comes towards her in the picture. */
export function createTelevisionScene({ stage, actor, props, light, dread }: Crew): Scene {
  const { book } = props;
  const { television } = stage;
  const turned = (x: THREE.Vector3, z: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
  // on its side, the spine towards her
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.0, Math.PI / 2, 'YXZ'));
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  const before = SHELF.clone().add(new THREE.Vector3(0.14, 0.012, 0));
  const [seenAt, seenTurn] = [new THREE.Vector3(), new THREE.Quaternion()];
  const [point, ahead, inward] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let hiss: Heard | null = null;
  let heart: Heard | null = null;
  const seen = new THREE.Vector3();
  const tilt = new THREE.Quaternion();

  /** Before her eyes, its cover to her. */
  const lookedAt = () => {
    actor.toWorld(seenAt.set(0.03, 1.27, 0.37));
    const facing = new THREE.Vector3(-Math.sin(actor.heading), 0, -Math.cos(actor.heading));
    const right = new THREE.Vector3(-facing.z, 0, facing.x);
    const away = facing.clone().addScaledVector(right, 0.5).add(new THREE.Vector3(0, -0.35, 0)).normalize();
    seenTurn.copy(turned(away, right.addScaledVector(away, -right.dot(away)).normalize()));
  };

  /** The book goes its way from the floor to the shelf, and the hand goes with it. */
  const handle = (t: number) => {
    lookedAt();
    const up = smootherstep(t, TAKEN + 0.25, TAKEN + 1.9);
    const over = smootherstep(t, 10.9, 12.2);
    // turned over in her hand and back: she cannot tell what it is doing there
    const wonder = Math.sin(smootherstep(t, TAKEN + 2.1, 10.5) * Math.PI);
    const back = smoothstep(t, 12.2, PLACED);
    book.position.lerpVectors(FLOOR, seenAt, up).lerp(before, over).lerp(SHELF, back);
    book.quaternion.slerpQuaternions(flat, seenTurn, up);
    book.quaternion.premultiply(tilt.setFromAxisAngle(UPWARDS, -0.62 * wonder)).slerp(upright, over);
    // no further than her arm goes: what she holds never leaves her hand
    if (t > TAKEN && t < 12.2) book.position.add(actor.within(point.copy(WRIST).applyQuaternion(book.quaternion).add(book.position)));
    if (t < TAKEN - 1.6 || t > PLACED + 0.5) return;
    // down onto it, and out along the side of it once it stands
    const above = 0.2 * (1 - smootherstep(t, TAKEN - 1.2, TAKEN - 0.15));
    const out = smootherstep(t, PLACED + 0.1, PLACED + 0.7);
    const closed = 0.06 + 0.24 * smoothstep(t, TAKEN - 0.25, TAKEN + 0.15) * (1 - smoothstep(t, PLACED - 0.05, PLACED + 0.2));
    ahead.set(0, 0, -1).applyQuaternion(book.quaternion);
    inward.set(-1, 0, 0).applyQuaternion(book.quaternion);
    point.copy(WRIST).applyQuaternion(book.quaternion).add(book.position);
    point.addScaledVector(ahead, KNUCKLES - 0.16 * out).addScaledVector(inward, ROUND - above - 0.035 * out);
    actor.grasp(point, ahead, inward, closed);
  };

  return {
    name: 'television',
    seconds: SCREAM + 2.1,
    start() {
      stage.setGloom(0.55);
      actor.tread = 0.4;
      actor.stand(-0.1, -8.0, 1);
      actor.look(FLOOR);
      actor.walk([[-0.7, -8.25], [-1.55, -8.72]], 0.72, () => actor.face(FLOOR.x - 0.05, FLOOR.z + 0.08));
      book.visible = true;
      television.showFigure(0);
      light(0, [-1.0, 2.2, -9.7], 0x9fb2dc, 3.2, 5);
      light(1, [1.6, 1.9, -8.0], 0xffc58a, 1.5, 6);
    },
    cues: [
      [TAKEN - 2, () => actor.act('crouch')],
      [TAKEN, () => playSound('cloth', { volume: 0.4 })],
      [TAKEN + 0.35, () => actor.act('idle')],
      [9.5, () => actor.look(SHELF)],
      [9.6, () => actor.walk([STAND], 0.6, () => actor.face(-3, STAND[1]))],
      [PLACED - 0.55, () => playSound('book-place', { volume: 0.8 })],
      [PLACED + 0.5, () => actor.let()],
      [ON, () => {
        television.setOn(true);
        playSwitch(true);
        hiss = playSound('static', { volume: 0.7, isLoop: true, side: -0.3 });
        playSound('burst', { volume: 0.7, side: -0.3 });
        light(1, [1.6, 1.9, -8.0], 0xffc58a, 0, 6);
        stage.setGloom(0.85);
        dread(0.8, 1);
        actor.feel(0.3);
        actor.express('doubt', 1);
      }],
      [ON + 0.55, () => actor.look(SCREEN)],
      [ON + 1.1, () => actor.face(SCREEN.x, SCREEN.z)],
      [16.8, () => actor.walk([[-1.0, -9.75], [-0.62, -10.7]], 0.6, () => actor.face(SCREEN.x, SCREEN.z))],
      [20, () => hiss?.to(0.35, 5)],
      [23.2, () => actor.express('worry', 0.9)],
      [23.2, () => actor.feel(0.45)],
      [26.2, () => say('callTv')],
      [27, () => (heart = playSound('heart', { volume: 0.55, isLoop: true, rise: 2 }))],
      [27.1, () => actor.feel(0.75)],
      [GLIMPSES[0].at, () => dread(1, 3)],
      [SPEAKS, () => say('sorry')],
      [SCREAM - 3.2, () => playSound('swell', { volume: 0.9 })],
      ...GLIMPSES.map(({ at }): [number, () => void] => [at - 0.03, () => playSound('burst', { volume: 0.95 })]),
      [SCREAM - 0.6, () => actor.feel(1)],
      [SCREAM, () => playSound('scream', { volume: 1 })],
      [SCREAM, () => actor.feel(1, 1)],
      [SCREAM + 1.2, () => cutToBlack(true)],
      [SCREAM + 1.21, () => heart?.stop(0.1)],
      [SCREAM + 1.22, () => hiss?.stop(0.08)],
      [SCREAM + 1.23, () => dread(0, 0.15)],
    ].sort(([a], [b]) => (a as number) - (b as number)) as Scene['cues'],
    update(t) {
      if (t > ON) {
        // the only light there is; at the end it beats on her face from below
        const wild = t > SCREAM - 0.6 ? 1 : 0;
        const beat = wild ? 0.18 + 1.1 * Math.max(0, Math.sin(t * 41) * Math.sin(t * 17 + 1)) : 0.95 + Math.sin(t * 31) * 0.22 + Math.sin(t * 13) * 0.18;
        light(0, [wild ? 0.2 : 0.6, 1.25 - 0.45 * wild, -11.7], 0xa9c2ff, beat, 6);
      }
      // the picture breaks up as she comes and as she goes
      const broken = Math.max(0, ...GLIMPSES.flatMap(({ at, lasts }) => [at, at + lasts]).map((at) => 1 - Math.abs(t - at) / 0.13));
      television.clarity = t < 18 ? 0 : lerp(0.02, 1, smoothstep(t, 18, 25.8)) * (1 - 0.6 * broken);
      const glimpse = GLIMPSES.find(({ at, lasts }) => t >= at && t < at + lasts);
      if (glimpse) television.showFigure(1, glimpse.tall * (1 + 0.16 * (t - glimpse.at)), glimpse.top, glimpse.isNear);
      else television.showFigure(0);
    },
    settle(t) {
      if (t < PLACED + 1) handle(t);
    },
    end() {
      heart?.stop(0.1);
      hiss?.stop(0.1);
      hiss = heart = null;
      television.setOn(false);
      television.clarity = 0;
      television.showFigure(0);
      actor.look(null);
      actor.feel(0, 0, true);
      actor.express(null);
    },
    shots: [
      // the book in front, her coming in behind it
      [0, glide({ from: [-2.4, 0.2, -9.75], to: [-2.3, 0.26, -9.6], look: [-1.3, 0.62, -8.3], lookTo: [-1.5, 0.66, -8.6], lens: 60, shake: 0.4 })],
      // through her eyes from here on: up to the book, picked up, looked at, and back into the free place in the row
      [EYES, through(actor, (t) => seen.lerpVectors(book.position, SHELF, smoothstep(t + EYES, 10.4, 11.6)), {
        back: (t) => 0.06 * smootherstep(t + EYES, TAKEN - 1.75, TAKEN - 1.2) * (1 - smootherstep(t + EYES, TAKEN + 0.2, TAKEN + 1.2)),
        // her head on one side as she wonders at it
        roll: (t) => 0.11 * Math.sin(smootherstep(t + EYES, TAKEN + 1.9, 10.6) * Math.PI),
      })],
      // blue light over her back; she turns her head
      [ON - 0.1, along(actor, { from: [0.75, 1.52, 0.42], to: [0.62, 1.5, 0.3], look: [-0.02, 1.47, 0], lens: 34, shake: 0.8 })],
      [16.6, glide({ from: [-2.15, 1.66, -8.15], to: [-1.7, 1.6, -8.75], look: [0.4, 1.12, -11.9], lens: 44, shake: 1.1 })],
      [20.4, watch(actor, { from: [0.5, 1.25, -11.75], to: [0.25, 1.35, -11.6], look: [0, 1.46, 0], lens: 32, lensTo: 26, shake: 0.7 })],
      // into the picture
      [23.4, glide({ from: [0.35, 1.3, -10.5], to: [0.66, 1.13, -11.42], look: [0.7, 1.13, -12.12], lens: 44, shake: 0.7 })],
      [27.0, watch(actor, { from: [0.0, 1.42, -11.4], to: [-0.08, 1.43, -11.3], look: [0, 1.46, 0], lens: 28, lensTo: 24, shake: 1.2 })],
      // somebody is there, and each time nearer
      [28.8, glide({ from: [0.62, 1.14, -11.25], to: [0.68, 1.12, -11.5], look: [0.7, 1.09, -12.12], lookTo: [0.7, 1.12, -12.12], lens: 40, shake: 0.6 })],
      [32.75, watch(actor, { from: [-0.05, 1.4, -11.42], to: [-0.12, 1.42, -11.34], look: [0, 1.47, 0], lens: 25, lensTo: 22, shake: 1.5 })],
      [SPEAKS - 0.55, glide({ from: [0.5, 1.2, -11.2], to: [0.66, 1.14, -11.42], look: [0.7, 1.13, -12.12], lens: 44, lensTo: 40, shake: 0.7 })],
      // over her shoulder: she and the one in the picture
      [36.1, along(actor, { from: [0.42, 1.58, -0.62], to: [0.36, 1.56, -0.46], look: [0.1, 1.24, 3], lens: 40, lensTo: 34, shake: 1 })],
      [SCREAM - 0.7, glide({ from: [0.67, 1.13, -11.5], to: [0.7, 1.13, -11.66], look: [0.7, 1.13, -12.12], lens: 46, shake: 2 })],
      // rushing in on her face
      [SCREAM - 0.04, watch(actor, { from: [0.0, 1.42, -11.45], to: [-0.22, 1.44, -11.12], look: [0, 1.45, 0], lens: 30, lensTo: 27, shake: 4 })],
    ],
  };
}
