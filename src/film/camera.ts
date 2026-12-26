import * as THREE from 'three';
import type { Actor } from './actor';

/** Where the camera of the film is, what it looks at and how: all a shot may set. */
export interface Eye {
  at: THREE.Vector3;
  to: THREE.Vector3;
  /** Angle of view: about 20 is a close-up, 60 takes in a room. */
  lens: number;
  /** Tilt to one side. */
  roll: number;
  /** How much the hand that holds it moves. */
  shake: number;
  /** Whether these are her own eyes. */
  isHers: boolean;
}

/** t: seconds since the cut; share: how much of the shot is over, from 0 to 1. */
export type Shot = (t: number, share: number, eye: Eye) => void;
export type Spot = [x: number, y: number, z: number];

export const createEye = (): Eye => ({ at: new THREE.Vector3(), to: new THREE.Vector3(0, 0, -1), lens: 40, roll: 0, shake: 0.3, isHers: false });

const { lerp, smootherstep } = THREE.MathUtils;
const between = (into: THREE.Vector3, a: Spot, b: Spot, share: number) => into.set(lerp(a[0], b[0], share), lerp(a[1], b[1], share), lerp(a[2], b[2], share));

interface Move {
  from: Spot;
  to?: Spot;
  look: Spot;
  lookTo?: Spot;
  lens?: number;
  lensTo?: number;
  shake?: number;
  roll?: number;
  /** Moving already at the cut and still at the next one, which keeps the film flowing. */
  isSteady?: boolean;
}

function aim({ from, to = from, look, lookTo = look, lens = 40, lensTo = lens, shake = 0.3, roll = 0, isSteady = true }: Move, share: number, eye: Eye) {
  const done = isSteady ? share : smootherstep(share, 0, 1);
  between(eye.at, from, to, done);
  between(eye.to, look, lookTo, done);
  eye.lens = lerp(lens, lensTo, done);
  eye.shake = shake;
  eye.roll = roll;
}

/** A camera on rails, in the places of the world. */
export const glide = (move: Move): Shot => (_, share, eye) => aim(move, share, eye);

/** The same, but told from the actor's feet: to the right, up and ahead. It goes where the actor goes. */
export const along = (actor: Actor, move: Move): Shot => (_, share, eye) => {
  aim(move, share, eye);
  actor.toWorld(eye.at);
  actor.toWorld(eye.to);
};

/** Stands still in the world and turns after the actor; look is told from the feet, as above. */
export const watch = (actor: Actor, move: Move): Shot => (_, share, eye) => {
  aim(move, share, eye);
  actor.toWorld(eye.to);
};

/**
 * Through her eyes, which follow what look tells, a little late. back: how far behind them
 * the camera stays, for when she bends right over something.
 */
export const through = (actor: Actor, look: (t: number) => THREE.Vector3, { lens = 58, shake = 0.8, quickness = 5, back = (() => 0) as (t: number) => number, roll = (() => 0) as (t: number) => number } = {}): Shot => {
  const seen = new THREE.Vector3();
  let last = Infinity;
  return (t, _, eye) => {
    // the first moment of the shot: already looking at it
    const share = t < last ? 1 : 1 - Math.exp(-quickness * (t - last));
    last = t;
    seen.lerp(look(t), share);
    actor.eyes(eye.at);
    eye.at.x += Math.sin(actor.heading) * back(t);
    eye.at.z += Math.cos(actor.heading) * back(t);
    eye.to.copy(seen);
    Object.assign(eye, { lens, shake, roll: roll(t), isHers: true });
  };
};

/** Never quite still, as when someone holds it: slow swells and small tremors out of step. */
export function sway(eye: Eye, time: number, camera: THREE.PerspectiveCamera) {
  const wave = (a: number, b: number, c: number) => Math.sin(time * a) * 0.5 + Math.sin(time * b + 1.7) * 0.3 + Math.sin(time * c + 4) * 0.2;
  camera.position.copy(eye.at);
  camera.position.x += wave(1.1, 2.3, 5.9) * 0.018 * eye.shake;
  camera.position.y += wave(1.4, 2.9, 7.3) * 0.02 * eye.shake;
  camera.lookAt(eye.to);
  // a long lens shows the same tremble larger
  const reach = eye.shake * 0.014 * Math.min(1, eye.lens / 40);
  camera.rotateX(wave(1.7, 3.1, 8.3) * reach);
  camera.rotateY(wave(1.3, 2.7, 6.7) * reach);
  camera.rotateZ(eye.roll + wave(0.9, 2.1, 5.3) * reach * 0.7);
  if (camera.fov === eye.lens) return;
  camera.fov = eye.lens;
  camera.updateProjectionMatrix();
}
