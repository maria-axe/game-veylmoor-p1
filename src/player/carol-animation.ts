import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { aim, CarolHands, type Grips, type Side } from './carol-hands';
import { createRiseClip, STRAIGHTENS } from './rise';
import { createSeizedClip } from './seized';
import { createFilmClip, type FilmPose } from './film-poses';
import { Flinch } from './flinch';
import { Gaze } from './gaze';
import { bendLimb } from './limb';
import { onThigh, readPalm, turnPalm } from './palm';
import { relax } from './posture';
import { bodyBones } from './skeleton';
import { tip } from './tip';

export type Pose = 'idle' | 'walk' | 'run' | 'jump' | 'sit' | 'lounge' | 'drive' | FilmPose;

/** Metres a second at which the feet of the walk and of the run stay where they are put down. */
const [WALKED, RAN] = [1.6, 5.8];
/** How much of the long stride of the run she takes: an easy run has shorter steps, but hardly slower ones. */
const RUN_STRIDE = 0.78;

const IDLE_SECONDS = 12;

/**
 * The file has no idle animation: lower the arms of the bind pose, the elbows a little bent and never alike, and
 * breathe. She does not stand like a post: the trunk drifts, and the head goes against it. isAtEase: her weight is on one
 * leg, that hip higher and the shoulder over it lower, the other knee loose; it goes a little from foot to foot.
 */
export function createIdleClip(model: THREE.Object3D, isAtEase = false) {
  const bone = (name: string) => model.getObjectByName(name)!;
  const place = (name: string) => bone(name).getWorldPosition(new THREE.Vector3());
  model.updateMatrixWorld(true);
  for (const [side, x] of [['Left', 1], ['Right', -1]] as const) {
    aim(bone(`${side}Arm`), bone(`${side}ForeArm`), new THREE.Vector3(x * 0.15, -1, x > 0 ? -0.1 : -0.04));
    aim(bone(`${side}ForeArm`), bone(`${side}Hand`), new THREE.Vector3(x * (isAtEase ? -0.06 : 0.02), -1, (x > 0 ? 0.2 : 0.27) + (isAtEase ? 0.12 : 0)));
  }
  const bones = bodyBones(model);
  const rest = bones.map((node) => node.quaternion.clone());
  const hips = bone('Hips');
  const [home, middle] = [hips.position.clone(), place('Hips')];
  // the loose foot is a little ahead and turned out
  const feet = (['Left', 'Right'] as const).map((side) => ({
    side,
    ankle: place(`${side}Foot`).add(side === 'Left' ? new THREE.Vector3(0.025, 0, 0.055) : new THREE.Vector3()),
    toes: place(`${side}ToeBase`).sub(place(`${side}Foot`)).applyAxisAngle(new THREE.Vector3(0, 1, 0), side === 'Left' ? 0.22 : -0.1),
  }));
  const times = Array.from({ length: IDLE_SECONDS * 4 + 1 }, (_, i) => i / 4);
  const turns = bones.map(() => [] as number[]);
  const places: number[] = [];
  for (const t of times) {
    const round = (count: number, late = 0) => Math.sin((t / IDLE_SECONDS) * Math.PI * 2 * count - late);
    bones.forEach((node, i) => node.quaternion.copy(rest[i]));
    hips.position.copy(home);
    const breath = (1 - Math.cos((t / 4) * Math.PI * 2)) / 2;
    const [aside, turn] = [0.014 * round(1) + 0.006 * round(2, 1), 0.03 * round(1, 0.8)];
    // how much of her weight is on her right leg
    const weight = isAtEase ? 0.86 + 0.14 * round(1, 0.4) : 0;
    if (isAtEase) {
      hips.position.copy(hips.parent!.worldToLocal(middle.clone().add(new THREE.Vector3(-0.036 * weight, -0.012, -0.006))));
      tip(hips, 0, 0, 1, -0.095 * weight);
      tip(hips, 0, 1, 0, 0.07 * weight);
      for (const [part, back] of [['Spine02', 0.065], ['Spine01', 0.055], ['Spine', 0.03]] as const) tip(bone(part), 0, 0, 1, back * weight);
      tip(bone('Spine01'), 0, 1, 0, -0.05 * weight);
      tip(bone('Head'), 0, 0, 1, -0.045 * weight);
    }
    tip(bone('Spine02'), 0, 0, 1, aside);
    tip(bone('Spine02'), 0, 1, 0, turn);
    tip(bone('Spine01'), 1, 0, 0, -0.022 * breath);
    tip(bone('neck'), 0, 0, 1, -aside * 0.8);
    tip(bone('neck'), 1, 0, 0, 0.014 * breath + 0.012 * round(2, 2));
    tip(bone('Head'), 0, 1, 0, -turn * 0.9 + 0.035 * round(1, 2.5));
    for (const [side, late] of [['Left', 0.6], ['Right', 1.5]] as const) tip(bone(`${side}Arm`), 1, 0, 0, 0.018 * round(3, late));
    if (isAtEase) {
      // the shoulders rise a little with each breath and sink again
      for (const [side, x] of [['Left', 1], ['Right', -1]] as const) tip(bone(`${side}Shoulder`), 0, 0, 1, x * 0.02 * breath);
      for (const { side, ankle, toes } of feet) {
        bendLimb(bone(`${side}UpLeg`), bone(`${side}Leg`), bone(`${side}Foot`), ankle, new THREE.Vector3(side === 'Left' ? 0.14 : -0.06, 0, 1));
        aim(bone(`${side}Foot`), bone(`${side}ToeBase`), toes.clone());
      }
    }
    bones.forEach((node, i) => turns[i].push(...node.quaternion.toArray()));
    places.push(...hips.position.toArray());
  }
  bones.forEach((node, i) => node.quaternion.copy(rest[i]));
  hips.position.copy(home);
  model.updateMatrixWorld(true);
  return new THREE.AnimationClip('idle', IDLE_SECONDS, [
    ...bones.map((node, i) => new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, turns[i])),
    ...bones.map((node) => (node === hips ? new THREE.VectorKeyframeTrack('Hips.position', times, places) : new THREE.VectorKeyframeTrack(`${node.name}.position`, [0], node.position.toArray()))),
  ]);
}

const SIT_SECONDS = 12;

/**
 * Sitting is not in the file either: bend the bones, keep the result and put them back. The two
 * sides are not alike and she breathes and looks around, or she would sit like a doll.
 */
function createSitClip(model: THREE.Object3D, name: 'sit' | 'lounge' | 'drive') {
  const bone = (part: string) => model.getObjectByName(part)!;
  const bones = bodyBones(model);
  const rest = bones.map((node) => node.quaternion.clone());
  const lounging = name === 'lounge';
  const driving = name === 'drive';
  const point = (part: string, child: string, x: number, y: number, z: number) => aim(bone(part), bone(child), new THREE.Vector3(x, y, z));

  // the whole trunk leans back from the pelvis, against the backrest
  tip(bone('Hips'), 1, 0, 0, lounging ? -0.64 : -0.2);
  // a soft back, a little turned; reclining, the spine takes part of the lean
  tip(bone('Spine02'), 1, 0, 0, lounging ? -0.12 : 0);
  tip(bone('Spine01'), 1, 0, 0, lounging ? -0.04 : 0.05);
  tip(bone('Spine'), 0, 1, 0, 0.05);
  point('neck', 'Head', 0.03, 1, lounging ? 0.08 : 0.04);

  const palms = { Left: readPalm(model, 'Left'), Right: readPalm(model, 'Right') };

  // legs: knees (thigh), shins and feet of each side
  const legs: Record<'Left' | 'Right', number[][]> = driving
    ? { Left: [[0.16, -0.14, 1], [0.02, -0.8, 0.6], [0.06, -0.45, 1]], Right: [[-0.1, -0.18, 1], [0.02, -0.72, 0.7], [-0.04, -0.4, 1]] }
    : lounging
    ? { Left: [[0.07, 0.02, 1], [0.01, -0.09, 1], [0.22, 0.45, 0.85]], Right: [[-0.05, 0.6, 0.8], [0.01, -0.68, 0.73], [-0.05, -0.3, 1]] }
    : { Left: [[0.11, -0.09, 1], [0.04, -1, 0.2], [0.12, -0.35, 1]], Right: [[-0.02, -0.08, 1], [0.05, -1, 0.04], [-0.02, -0.35, 1]] };
  // arms: elbow and hand of each side; one hand rests in the lap, the other further out
  // at the wheel both hands reach forward
  const arms: Record<'Left' | 'Right', number[][]> = driving
    ? { Left: [[0.2, -0.6, 0.75], [-0.1, 0.1, 1]], Right: [[-0.18, -0.6, 0.75], [0.1, 0.1, 1]] }
    : lounging
    ? { Left: [[0.3, -1, -0.12], [-0.75, -0.25, 0.6]], Right: [[-0.24, -1, -0.05], [-0.05, -0.45, 0.9]] }
    : { Left: [[0.24, -1, 0.16], [-0.5, -0.45, 0.75]], Right: [[-0.12, -1, 0.2], [0.1, -0.7, 0.7]] };
  for (const side of ['Left', 'Right'] as const) {
    const [thigh, shin, foot] = legs[side];
    const [upper, fore] = arms[side];
    point(`${side}UpLeg`, `${side}Leg`, thigh[0], thigh[1], thigh[2]);
    point(`${side}Leg`, `${side}Foot`, shin[0], shin[1], shin[2]);
    point(`${side}Foot`, `${side}ToeBase`, foot[0], foot[1], foot[2]);
    point(`${side}Arm`, `${side}ForeArm`, upper[0], upper[1], upper[2]);
    point(`${side}ForeArm`, `${side}Hand`, fore[0], fore[1], fore[2]);
    if (driving || lounging) continue;
    // her hands lie on her thighs, one further out than the other
    const out = side === 'Left' ? 1 : -1;
    const { wrist, fingers, palm } = onThigh(model, side, side === 'Left' ? 0.42 : 0.52);
    bendLimb(bone(`${side}Arm`), bone(`${side}ForeArm`), bone(`${side}Hand`), wrist, new THREE.Vector3(out * 0.7, -0.3, -1));
    bone(`${side}Hand`).quaternion.copy(turnPalm(bone(`${side}Hand`), palms[side], fingers, palm));
  }

  // what moves while she sits: breathing every 4 s, the head wandering over 12 s
  const times = Array.from({ length: SIT_SECONDS * 2 + 1 }, (_, i) => i / 2);
  const pose = new Map(bones.map((node) => [node, node.quaternion.clone()]));
  const moving = new Map<THREE.Object3D, number[]>([bone('Spine01'), bone('neck'), bone('Head')].map((node) => [node, []]));
  for (const t of times) {
    const breath = (1 - Math.cos((t / 4) * Math.PI * 2)) / 2;
    const wander = (t / SIT_SECONDS) * Math.PI * 2;
    for (const [node] of moving) node.quaternion.copy(pose.get(node)!);
    tip(bone('Spine01'), 1, 0, 0, -0.03 * breath);
    tip(bone('neck'), 0, 1, 0, 0.16 * Math.sin(wander));
    tip(bone('Head'), 0, 1, 0, 0.2 * Math.sin(wander));
    tip(bone('Head'), 1, 0, 0, 0.05 * Math.sin(wander * 2));
    for (const [node, values] of moving) values.push(...node.quaternion.toArray());
  }
  const tracks = bones.flatMap((node) => [
    new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, moving.has(node) ? times : [0], moving.get(node) ?? pose.get(node)!.toArray()),
    new THREE.VectorKeyframeTrack(`${node.name}.position`, [0], node.position.toArray()),
  ]);
  bones.forEach((node, i) => node.quaternion.copy(rest[i]));
  return new THREE.AnimationClip(name, SIT_SECONDS, tracks);
}

/** The last frame of the walk does not match the first: ease the ends together. */
function closeLoop(clip: THREE.AnimationClip) {
  for (const track of clip.tracks) {
    const size = track.getValueSize();
    const keys = track.times.length;
    const blend = Math.min(6, keys - 1);
    const gap = Array.from({ length: size }, (_, k) => {
      let first = track.values[k];
      // a quaternion and its negative are the same rotation
      if (size === 4) {
        let dot = 0;
        for (let i = 0; i < 4; i++) dot += track.values[i] * track.values[(keys - 1) * 4 + i];
        if (dot < 0) first = -first;
      }
      return first - track.values[(keys - 1) * size + k];
    });
    for (let step = 1; step <= blend; step++) {
      const key = keys - 1 - blend + step;
      for (let k = 0; k < size; k++) track.values[key * size + k] += gap[k] * (step / blend);
    }
  }
}

/** Bending forward for something low: how far each part of her back does, her head staying up to look at it. */
const STOOP: [string, number][] = [['Hips', 0.46], ['Spine02', 0.33], ['Spine01', 0.28], ['Spine', 0.16], ['neck', -0.25], ['Head', -0.25]];

/** Idle, walk, run, jump and sitting, with soft transitions. */
export class CarolAnimation {
  private mixer: THREE.AnimationMixer;
  private actions: Record<Pose, THREE.AnimationAction>;
  private pose: Pose = 'idle';
  private hands: CarolHands;
  private from: Pose = 'idle';
  /** Standing, mixed into the walk and the run to shorten their steps. */
  private still: THREE.AnimationAction;
  private stride = 1;
  private gaze: Gaze;
  private flinch = new Flinch();
  /** The bones she bent or started with, as the clips left them. */
  private bent: [THREE.Object3D, THREE.Quaternion][] = [];
  /** How high the hips are above the feet when standing. */
  readonly hipHeight: number;

  constructor(private gltf: GLTF, walkSpeed: number, runSpeed: number) {
    const home = gltf.scene.getObjectByName('Hips')!.position.toArray();
    const clip = (name: string) => {
      const found = THREE.AnimationClip.findByName(gltf.animations, name)!;
      // the hips must not drag the body away: the game does the moving
      for (const track of found.tracks) {
        if (track.name !== 'Hips.position') continue;
        const keys = track.values.length / 3;
        for (const k of [0, 2]) {
          const middle = track.values.reduce((sum, value, i) => (i % 3 === k ? sum + value / keys : sum), 0);
          // walking, her weight goes from one foot over the other and back
          for (let i = k; i < track.values.length; i += 3) track.values[i] = home[k] + (name === 'walk' ? track.values[i] - middle : 0);
        }
      }
      closeLoop(found);
      return found;
    };
    const walk = clip('walk');
    const run = clip('run');
    this.hands = new CarolHands(gltf.scene);
    relax(gltf.scene, [walk, run]);
    const still = createIdleClip(gltf.scene);
    const idle = createIdleClip(gltf.scene, true);
    gltf.scene.updateMatrixWorld(true);
    this.hipHeight = gltf.scene.getObjectByName('Hips')!.getWorldPosition(new THREE.Vector3()).y;
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.actions = {
      idle: this.mixer.clipAction(idle),
      walk: this.mixer.clipAction(walk).setEffectiveTimeScale(walkSpeed / WALKED),
      run: this.mixer.clipAction(run).setEffectiveTimeScale(runSpeed / RAN),
      // there is no jump clip: freeze the open stride of the run
      jump: this.mixer.clipAction(run.clone()),
      sit: this.mixer.clipAction(createSitClip(gltf.scene, 'sit')),
      lounge: this.mixer.clipAction(createSitClip(gltf.scene, 'lounge')),
      drive: this.mixer.clipAction(createSitClip(gltf.scene, 'drive')),
      lie: this.mixer.clipAction(createFilmClip(gltf.scene, 'lie')),
      wake: this.mixer.clipAction(createFilmClip(gltf.scene, 'wake')),
      crouch: this.mixer.clipAction(createFilmClip(gltf.scene, 'crouch')),
      rise: this.mixer.clipAction(createRiseClip(gltf.scene)).setLoop(THREE.LoopOnce, 1),
      seized: this.mixer.clipAction(createSeizedClip(gltf.scene)).setLoop(THREE.LoopOnce, 1),
    };
    this.actions.rise.clampWhenFinished = this.actions.seized.clampWhenFinished = true;
    this.gaze = new Gaze(gltf.scene);
    this.actions.idle.play();
    this.still = this.mixer.clipAction(still).setEffectiveWeight(0).play();
    this.setPace(walkSpeed, runSpeed);
  }

  setPose(pose: Pose) {
    if (pose === this.pose) return;
    this.from = this.pose;
    const from = this.actions[this.pose];
    const to = this.actions[pose];
    this.pose = pose;
    to.reset().play();
    if (pose === 'jump') {
      to.time = 0.16;
      to.paused = true;
    }
    // sitting down and getting up take longer than changing step
    const isSeat = [pose, this.from].some((p) => p === 'sit' || p === 'lounge' || p === 'drive');
    const isSlow = pose === 'crouch' || this.from === 'crouch';
    // out of a nightmare she sits up with a start
    const isStart = this.from === 'lie';
    // the film cuts to her already sitting there
    if (pose === 'rise') return void from.stop();
    from.crossFadeTo(to, pose === 'jump' || pose === 'seized' ? 0.1 : isStart ? 0.32 : isSlow ? 0.8 : isSeat ? 0.55 : 0.25, false);
  }

  /** Walks and runs at another speed, in metres a second, without the feet sliding. */
  setPace(walking: number, running = walking) {
    // who walks slowly takes shorter steps as well as fewer: the clip merely slowed down looked like a machine
    this.stride = THREE.MathUtils.clamp(Math.sqrt(walking / WALKED), 0.45, 1);
    this.actions.walk.timeScale = walking / WALKED / this.stride;
    this.actions.run.timeScale = running / RAN / RUN_STRIDE;
  }

  /** Leaves a clip only so much of its stride; returns how much of standing has to make up for it. */
  private shorten(action: THREE.AnimationAction, stride: number) {
    const share = action.weight ? action.getEffectiveWeight() / action.weight : 0;
    action.weight = stride;
    return action.isRunning() || action.paused ? share * (1 - stride) : 0;
  }

  /** Which foot she has put down last while walking: 0 or 1. */
  get foot() {
    const { time } = this.actions.walk;
    return time > 0.3 && time < 0.8 ? 0 : 1;
  }

  /** The foot she stands on while walking or running, 0 or 1: another one than before is a step. Null in any other pose. */
  get tread() {
    if (this.pose === 'walk') return this.foot;
    if (this.pose !== 'run') return null;
    const { time } = this.actions.run;
    return time > 0.19 && time < 0.5 ? 0 : 1;
  }

  /** How frightened she is and how far she screams, from 0 to 1: she starts, unless she is so at once. */
  feel(fear: number, scream: number, isAtOnce: boolean) {
    this.flinch.feel(fear, scream, isAtOnce);
  }

  /** Call after update: turns her head to a spot in the world; null looks ahead again. */
  lookAt(dt: number, spot: THREE.Vector3 | null, heading: number) {
    this.gaze.update(dt, spot, heading);
  }

  /** Walking and running played in reverse are steps backwards. */
  setBackwards(isBackwards: boolean) {
    for (const action of [this.actions.walk, this.actions.run]) {
      action.timeScale = Math.abs(action.timeScale) * (isBackwards ? -1 : 1);
    }
  }

  /** Bends her forward from the hips, share from 0 to 1, her legs and her free arm still hanging straight. */
  private stoop(share: number) {
    if (share < 0.001) return;
    const { scene } = this.gltf;
    const across = new THREE.Vector3(1, 0, 0).applyQuaternion(scene.getWorldQuaternion(new THREE.Quaternion()));
    const bend = (name: string, angle: number) => {
      const bone = scene.getObjectByName(name)!;
      this.bent.push([bone, bone.quaternion.clone()]);
      tip(bone, across.x, across.y, across.z, angle * share);
    };
    let all = 0;
    for (const [name, angle] of STOOP) {
      bend(name, angle);
      if (angle > 0) all += angle;
      if (name === 'Hips') for (const side of ['Left', 'Right']) bend(`${side}UpLeg`, -angle);
    }
    bend('LeftArm', -all * 0.9);
  }

  /**
   * grips: where each hand holds a wheel, or what she carries when carrying (from 0 to 1 for each) is given;
   * stoop: how far she bends down for something, from 0 to 1.
   */
  update(dt: number, grips?: Grips, carrying?: Record<Side, number>, stoop = 0) {
    this.hands.lower();
    this.gaze.release();
    for (const [bone, turn] of this.bent.splice(0).reverse()) bone.quaternion.copy(turn);
    this.still.weight = this.shorten(this.actions.walk, this.stride) + this.shorten(this.actions.run, RUN_STRIDE);
    this.mixer.update(dt);
    this.stoop(stoop);
    const isStanding = this.pose === 'idle' || this.pose === 'walk' || this.pose === 'run';
    this.flinch.update(dt, this.gltf.scene, isStanding, (bone) => this.bent.push([bone, bone.quaternion.clone()]));
    const isOnLap = this.pose === 'sit' || (this.pose === 'rise' && this.actions.rise.time < STRAIGHTENS);
    this.hands.settle(dt, isOnLap);
    if (grips && carrying) this.hands.carry(grips, carrying);
    else if (grips) this.hands.hold(grips, 1 - Math.exp(-7 * dt));
    else this.hands.letGo(dt);
  }
}
