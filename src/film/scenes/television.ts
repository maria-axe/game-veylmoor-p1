import * as THREE from 'three';
import { playSound, type Heard } from '../../audio/film-sounds';
import { playSwitch } from '../../audio/sound-effects';
import { say } from '../../audio/voice';
import { KNUCKLES, PINCH, ROUND } from '../../player/carol-hands';
import { cutToBlack } from '../../ui/film-screen';
import { along, glide, through, watch } from '../camera';
import type { Crew } from '../crew';
import type { Scene } from '../film';
import { BOOK } from '../props/things';

const { smoothstep, smootherstep, lerp } = THREE.MathUtils;
/** Where the book lies, and its place on the shelf: beyond the last of the row, with room for her thumb. */
const FLOOR = new THREE.Vector3(-2.06, BOOK.thick / 2 + 0.004, -9.14);
const SHELF = new THREE.Vector3(-2.7, 1.28 + BOOK.high / 2, -9.066);
const STAND: [number, number] = [-2.08, -8.91];
const SCREEN = new THREE.Vector3(0.7, 1.12, -12.12);
/** When her hand is on the book, when it is back in its place, and when the set turns on. */
const [TAKEN, PLACED, ON] = [6, 13.1, 13.65];
/** When the film goes over to her own eyes. */
const EYES = 1.9;
/** When the voice calls her, when the set dies, when she looks round her in the dark, and when somebody is there. */
const [CALLED, DIES, LOOKS, SCARE] = [26.2, 30.2, 33.4, 38.6];
/** Seconds that she sees her, and then of black. */
const [SEEN, BLACK] = [0.66, 2.2];
/** How high the grandmother's eyes are above her feet. */
const EYE_HEIGHT = 1.5;
const UPWARDS = new THREE.Vector3(0, 1, 0);

/** Where the wrist is as she holds the book by its spine: the thumb on the cover before her, the fingers hidden behind the other. */
const WRIST = new THREE.Vector3(PINCH.middle, 0, BOOK.deep / 2 + PINCH.edge);
/** The edge of its pages that lies on the floor. */
const HINGE = new THREE.Vector3(BOOK.thick / 2, 0, -BOOK.deep / 2);
/** How far she tips it up from the floor, her fingers going in under it. */
const TIPPED = 0.72;
/** How far her fingers reach under it, and how thick they are. */
const [UNDER, FINGER] = [0.1, 0.012];

/** The book on the floor; the set that turns itself on, calls her and dies; and who stands before her in the dark. */
export function createTelevisionScene({ stage, actor, props, light, dread }: Crew): Scene {
  const { book, grandmother } = props;
  const { television } = stage;
  const turned = (x: THREE.Vector3, z: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z));
  // on its side, the spine towards her
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.35, -Math.PI / 2, 'YXZ'));
  const tipped = flat.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0).applyQuaternion(flat), -TIPPED));
  /** Turned about the edge of its pages, which stays on the floor. */
  const hinge = HINGE.clone().applyQuaternion(flat).add(FLOOR);
/** The lower edge of its spine, where her fingers go in. */
  const brim = new THREE.Vector3(BOOK.thick / 2, 0, BOOK.deep / 2);
  const [turn, grip] = [new THREE.Quaternion(), new THREE.Vector3()];
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  const before = SHELF.clone().add(new THREE.Vector3(0.37, 0.014, 0));
  const [seenAt, seenTurn] = [new THREE.Vector3(), new THREE.Quaternion()];
  const [point, ahead, inward] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let hiss: Heard | null = null;
  let heart: Heard | null = null;
  const seen = new THREE.Vector3();
  const [eyes, brow] = [new THREE.Vector3(), new THREE.Vector3()];
  const tilt = new THREE.Quaternion();
  /** The way she faces before she looks round her. */
  let towards: number | null = null;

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
    const tip = smootherstep(t, TAKEN - 0.95, TAKEN + 0.1);
    const up = smootherstep(t, TAKEN + 0.15, TAKEN + 2);
    // in front of its place first, clear of the shelves, and only then in
    const over = smootherstep(t, 10.4, 11.9);
    // turned over in her hand and back: she cannot tell what it is doing there
    const wonder = Math.sin(smootherstep(t, TAKEN + 2.1, 10.4) * Math.PI);
    const back = smootherstep(t, 11.8, PLACED);
    turn.slerpQuaternions(flat, tipped, tip);
    // the edge of its pages stays where it is while she tips it
    grip.copy(HINGE).applyQuaternion(turn);
    book.position.copy(hinge).sub(grip).lerp(seenAt, up).lerp(before, over).lerp(SHELF, back);
    book.quaternion.slerpQuaternions(turn, seenTurn, up);
    book.quaternion.premultiply(tilt.setFromAxisAngle(UPWARDS, -0.5 * wonder)).slerp(upright, over);
    // no further than her arm goes: what she holds never leaves her hand
    if (t > TAKEN && t < 11.8) book.position.add(actor.within(point.copy(WRIST).applyQuaternion(book.quaternion).add(book.position)));
    if (t < TAKEN - 2 || t >= PLACED + 0.5) return;
    // the hand comes to it as it will hold it, and slides on; and off again once it stands
    const isDown = t < TAKEN + 0.12;
    const held = isDown ? tipped : book.quaternion;
    // her fingertips tip it up by the brim, and go in under it only as far as there is room for them
    const room = (BOOK.deep * Math.sin(TIPPED * tip) - FINGER) / Math.sin(TIPPED);
    const under = isDown ? THREE.MathUtils.clamp(room, 0, UNDER) : UNDER;
    const away = UNDER - under + 0.14 * (1 - smootherstep(t, TAKEN - 1.65, TAKEN - 0.85)) + 0.18 * smootherstep(t, PLACED + 0.05, PLACED + 0.6);
    const pinch = 1.45 - 0.45 * smoothstep(t, TAKEN - 0.25, TAKEN + 0.12) * (1 - smoothstep(t, PLACED - 0.05, PLACED + 0.15));
    ahead.set(0, 0, -1).applyQuaternion(held);
    inward.set(-1, 0, 0).applyQuaternion(held);
    point.copy(WRIST).sub(brim).applyQuaternion(held).add(grip.copy(brim).applyQuaternion(book.quaternion)).add(book.position);
    point.addScaledVector(ahead, KNUCKLES - away).addScaledVector(inward, ROUND);
    actor.grasp(point, ahead, inward, pinch);
  };

  /** Her own look round the dark room, over her shoulder and back to the set: t is from the start of the scene. */
  const lookRound = (t: number) => {
    towards ??= actor.heading;
    const back = smootherstep(t, SCARE - 0.75, SCARE - 0.02);
    // slowly round, listening half way, and quickly back
    const away = 1.15 * smootherstep(t, LOOKS + 0.3, LOOKS + 1.7) + 1.35 * smootherstep(t, LOOKS + 2.3, LOOKS + 3.8);
    const turn = towards - away * (1 - back);
    // her body goes most of the way with her head
    actor.heading = towards - 0.75 * away * (1 - back);
    actor.eyes(eyes);
    // the eyes let go of the room before they are back
    const far = lerp(2.4, 0.5, back);
    return seen.set(eyes.x - Math.sin(turn) * far, eyes.y - 0.12 * (1 - back) * far, eyes.z - Math.cos(turn) * far);
  };

  /** Her grandmother, nowhere and then a hand's breadth from her face, still coming. */
  const appear = (t: number) => {
    const since = t - SCARE;
    grandmother.group.visible = since >= 0 && since < SEEN;
    if (!grandmother.group.visible) return;
    const near = lerp(0.62, 0.33, 1 - (1 - Math.min(1, since / 0.3)) ** 3);
    actor.eyes(eyes);
    const [sin, cos] = [Math.sin(actor.heading), Math.cos(actor.heading)];
    // her eyes as high as Carol's, whatever their heights
    brow.set(eyes.x - sin * near, eyes.y - EYE_HEIGHT + 0.015, eyes.z - cos * near);
    grandmother.group.position.copy(brow);
    grandmother.group.rotation.y = actor.heading;
    grandmother.face(smoothstep(since, 0.02, 0.26));
    grandmother.reach(smoothstep(since, 0, 0.34));
    grandmother.tilt(0.16 + 0.05 * Math.sin(since * 55));
  };

  return {
    name: 'television',
    seconds: SCARE + SEEN + BLACK,
    start() {
      stage.setGloom(0.55);
      actor.tread = 0.4;
      towards = null;
      actor.stand(-0.1, -8.0, 1);
      actor.look(FLOOR);
      actor.walk([[-0.7, -8.25], [-1.55, -8.72]], 0.72, () => actor.face(FLOOR.x - 0.05, FLOOR.z + 0.08));
      book.visible = true;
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
        actor.feel(0.5);
        actor.express('worry', 0.8);
      }],
      [ON + 0.55, () => actor.look(SCREEN)],
      [ON + 1.1, () => actor.face(SCREEN.x, SCREEN.z)],
      [16.8, () => actor.walk([[-1.0, -9.75], [-0.62, -10.7]], 0.6, () => actor.face(SCREEN.x, SCREEN.z))],
      [20, () => hiss?.to(0.35, 5)],
      [23.2, () => actor.express('worry', 0.9)],
      [23.2, () => actor.feel(0.6)],
      [CALLED, () => say('callTv')],
      [CALLED + 0.8, () => (heart = playSound('heart', { volume: 0.55, isLoop: true, rise: 2 }))],
      [CALLED + 0.9, () => actor.feel(0.75)],
      [CALLED + 1.6, () => dread(1, 2.2)],
      // all at once the set is dead, and with it everything that was heard
      [DIES, () => {
        television.setOn(false);
        hiss?.stop(0.02);
        heart?.to(0.22, 0.1);
        dread(0, 0.12);
        playSwitch(false);
        stage.setGloom(1);
        light(1, [0.7, 1.9, -7.9], 0x7f98c8, 0.9, 5);
        actor.look(null);
      }],
      [DIES + 1.3, () => playSound('breath', { volume: 0.5, side: 0.75 })],
      [DIES + 1.5, () => actor.feel(0.85)],
      [LOOKS + 0.4, () => heart?.to(0.5, 3.5)],
      [SCARE - 0.8, () => heart?.stop(0.05)],
      [SCARE, () => {
        playSound('scare');
        television.setOn(true);
        television.clarity = 0;
      }],
      [SCARE + 0.14, () => playSound('scream', { volume: 0.45 })],
      [SCARE + SEEN, () => {
        cutToBlack(true);
        television.setOn(false);
      }],
    ].sort(([a], [b]) => (a as number) - (b as number)) as Scene['cues'],
    update(t) {
      if (t > ON && t < DIES) light(0, [0.6, 1.25, -11.7], 0xa9c2ff, 0.95 + Math.sin(t * 31) * 0.22 + Math.sin(t * 13) * 0.18, 6);
      // hardly enough to tell her face from the dark
      else if (t >= DIES && t < SCARE) light(0, [0.5, 1.7, -10.2], 0x7f98c8, 0.3, 3);
      // from under both their faces, beating
      else if (t >= SCARE) light(0, [actor.position.x + 0.14, 1.1, actor.position.z - 0.02], 0xb9ccff, 0.95 + 0.5 * Math.sin(t * 61), 3);
      if (t > ON && t < DIES) television.clarity = t < 18 ? 0 : lerp(0.02, 1, smoothstep(t, 18, 25.8)) * (1 - 0.7 * smoothstep(t, DIES - 0.5, DIES));
    },
    settle(t) {
      if (t < PLACED + 1) handle(t);
      appear(t);
    },
    end() {
      heart?.stop(0.1);
      hiss?.stop(0.1);
      hiss = heart = null;
      television.setOn(false);
      television.clarity = 0;
      grandmother.group.visible = false;
      actor.look(null);
      actor.feel(0, 0, true);
      actor.express(null);
    },
    shots: [
      // the book in front, her coming in behind it
      [0, glide({ from: [-2.4, 0.2, -9.75], to: [-2.3, 0.26, -9.6], look: [-1.3, 0.62, -8.3], lookTo: [-1.5, 0.66, -8.6], lens: 60, shake: 0.4 })],
      // through her eyes from here on: up to the book, picked up, looked at, and back into the free place in the row
      [EYES, through(actor, (t) => seen.lerpVectors(book.position, SHELF, smoothstep(t + EYES, 10.6, 12.6)), {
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
      // the set, dying before her
      [29.3, along(actor, { from: [0.42, 1.58, -0.62], to: [0.38, 1.56, -0.52], look: [0.1, 1.24, 3], lens: 40, lensTo: 37, shake: 1 })],
      // only her face, and the dark behind her
      [DIES + 0.7, along(actor, { from: [-0.16, 1.49, 0.72], to: [-0.08, 1.49, 0.6], look: [0, 1.48, 0], lens: 32, lensTo: 28, shake: 1 })],
      // through her eyes: round the room, nobody, and back
      [LOOKS, through(actor, (t) => lookRound(t + LOOKS), { lens: 56, shake: 1.7, quickness: 16 })],
      // nothing else to look at: sharp on her face, wherever it is
      [SCARE, through(actor, () => seen.set(brow.x, brow.y + EYE_HEIGHT - 0.045, brow.z), { lens: 50, shake: 2.6, quickness: 60 })],
    ],
  };
}
