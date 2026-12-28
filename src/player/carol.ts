import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { carolMood, carolVoice } from '../audio/voice';
import type { Input } from '../input/input';
import type { Seat } from '../core/interaction';
import { letPageIn } from '../core/let-page-in';
import { prepareBody, type Pieces } from './carol-body';
import { Pyjamas } from './pyjamas';
import { burden } from './burden';
import { CarolAnimation, type Pose } from './carol-animation';
import { CarolFace } from './carol-face';
import type { Expression } from './expressions';
import { AROUND, KNUCKLES, ROUND, type Grip } from './carol-hands';
import { OwnEyes } from './own-eyes';
import { Carrying } from './carrying';
import { FollowCamera } from './follow-camera';
import { STOPS_HER } from '../world/shared/builder';
import { floorHeight, groundHeight } from '../world/shared/ground';
import { measureAsOne, thinShadow } from '../world/shared/shadows';

const WALK_SPEED = 1.25;
const RUN_SPEED = 4.2;
const JUMP_SPEED = 3; // about half a metre up
const GRAVITY = 9.81;
/** How far down the view starts in the car: at the road through her eyes, and from outside. */
const INSIDE_PITCH = -0.38;
const OUTSIDE_PITCH = -0.3;
const HALF = 0.5;
const RADIUS = 0.23; // narrow enough to pass between the furniture
/** Height of the body centre when she stands on the floor. */
const REST = HALF + RADIUS + 0.02;

/** How far forward that takes her, past where she stops when walking. */
const LEANING = 0.15;

/** She gives up walking to where something is done from after so many seconds, and does it all the same. */
const PATIENCE = 1.6;

/** How she is in one frame of a film, where nobody plays her. */
export interface Stance {
  /** Where her feet are or, seated, her hips on the cushion. */
  position: THREE.Vector3;
  heading: number;
  /** How far her whole body leans forward (x) and to her left (y). */
  tilt: THREE.Vector2;
  pose: Pose;
  isSeated: boolean;
  /** Metres a second she is walking at. */
  speed: number;
  /** What she turns her head to. */
  gaze: THREE.Vector3 | null;
  /** What her right hand holds, and how far it has got hold of it. */
  hand: Grip | null;
  share: number;
}

/** Carol: her body, movement and camera. */
export class Carol {
  readonly model = new THREE.Group();
  readonly ready: Promise<void>;
  private camera = new FollowCamera();
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private animation?: CarolAnimation;
  private ownEyes: OwnEyes | null = null;
  private face?: CarolFace;
  private fall = 0; // vertical speed
  private velocity = new THREE.Vector3();
  private frame = 1 / 60;
  private isAirborne = false;
  private lookAt: number | null = null;
  private seat: Seat | null = null;
  /** How the player last chose to be in the car. */
  private isFirstPerson = true;
  private head?: THREE.Object3D;
  private hair: THREE.Object3D[] = [];
  private pyjamas?: Pyjamas;
  private pieces?: Pieces;
  /** Seconds since the player last moved the view. */
  private unlooked = 0;
  /** How far the drawn body still is from the capsule after getting up. */
  private settle = new THREE.Vector3();

  /** Told each time a foot of hers comes down. */
  onStep?: (isRunning: boolean) => void;
  private tread: number | null = null;

  private carrying = new Carrying(this.model);
  /** Where she is going by herself, what for, and for how long already. */
  private errand: { to: THREE.Vector3; then: () => void; seconds: number } | null = null;

  constructor(scene: THREE.Scene, private world: RAPIER.World) {
    // she goes everywhere: no part of her may be left out with the place where she was loaded
    this.model.userData.isRoaming = true;
    scene.add(this.model);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0.3, REST, 1.2));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), this.body);
    this.controller = world.createCharacterController(0.02);
    this.ready = this.loadModel();
  }

  private async loadModel() {
    const gltf = await new GLTFLoader().loadAsync('models/carol/carol.glb');
    const body = gltf.scene;
    body.traverse((node) => {
      node.castShadow = node.receiveShadow = true;
      node.frustumCulled = false;
    });
    const pieces = (this.pieces = prepareBody(body));
    this.hair = [pieces.hair, pieces.scalp];
    thinShadow(pieces.hair, 0.25);
    await letPageIn();
    this.animation = new CarolAnimation(gltf, WALK_SPEED, RUN_SPEED);
    this.face = new CarolFace(body, pieces);
    this.ownEyes = new OwnEyes(body);
    this.head = body.getObjectByName('Head');
    body.rotation.y = Math.PI; // the file faces +z; the game walks towards -z
    body.position.y = -(HALF + RADIUS);
    this.model.add(body);
    measureAsOne(this.model, this.model.position, 2);
  }

  /** Puts her in what she sleeps in, fetched only for this. */
  async wearPyjamas() {
    await this.ready;
    this.pyjamas ??= await Pyjamas.load(this.pieces!);
  }

  /** In her pyjamas or in her clothes, while the film has both at hand. */
  change(isInPyjamas: boolean) {
    this.pyjamas?.wear(isInPyjamas);
  }

  /** Back in her own clothes, for good. */
  dress() {
    this.pyjamas?.takeOff();
    this.pyjamas = undefined;
  }

  get position() {
    return this.model.position;
  }

  /** Turns to what she is using, over the next frames. */
  faceTowards(point: THREE.Vector3) {
    this.lookAt = Math.atan2(this.model.position.x - point.x, this.model.position.z - point.z);
  }

  /** Walks a few steps to a spot by herself, then does something there. */
  walkTo(to: THREE.Vector3, then: () => void) {
    this.errand = { to: to.clone(), then, seconds: 0 };
  }

  /** True while she does what she was told and cannot be told anything else. */
  get isBusy() {
    return this.errand !== null || this.carrying.isReaching;
  }

  get isSitting() {
    return this.seat !== null;
  }

  /** The door of where she sits, if it has one. */
  get door() {
    return this.seat?.door;
  }

  /** The capsule stays where she stood: only the drawn body goes to the seat. */
  sit(seat: Seat) {
    this.seat = seat;
    this.carrying.isVisible = false; // laid down beside her
    // under the roof of the car her shadow is lost in that of the car
    if (seat.car) this.throwShadow(false);
    this.lookAt = null;
    this.velocity.set(0, 0, 0);
    this.animation?.setPose(seat.pose);
    // looking where the car looks
    if (seat.car) {
      this.camera.start(seat.turn + Math.PI, this.isFirstPerson ? INSIDE_PITCH : OUTSIDE_PITCH);
    }
  }

  private throwShadow(isThrown: boolean) {
    this.model.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return;
      node.userData.throwsShadow ??= node.castShadow;
      node.castShadow = isThrown && node.userData.throwsShadow;
    });
  }

  /** The other way of seeing her in the car, or null when there is none. */
  get viewHint() {
    if (!this.seat?.car) return null;
    return this.isFirstPerson ? 'Ver de fora' : 'Primeira pessoa';
  }

  stand() {
    if (!this.seat) return;
    this.seat = null;
    this.throwShadow(true);
    this.carrying.isVisible = true;
    this.hideHead(false);
    const p = this.body.translation();
    this.settle.set(this.model.position.x - p.x, this.model.position.y - p.y, this.model.position.z - p.z);
    this.animation?.setPose('idle');
  }

  /** Puts her on her feet somewhere else, facing a way. */
  teleport(x: number, z: number, heading: number) {
    const next = { x, y: REST + groundHeight(x, z), z };
    this.body.setTranslation(next, true);
    this.body.setNextKinematicTranslation(next);
    this.model.position.set(x, next.y, z);
    this.model.rotation.y = heading;
    this.camera.yaw = heading;
  }

  /** The elevator takes her to another area, along z. */
  shift(dz: number) {
    const p = this.body.translation();
    const next = { x: p.x, y: p.y, z: p.z + dz };
    this.body.setTranslation(next, true);
    this.body.setNextKinematicTranslation(next);
    this.model.position.z = next.z;
  }

  update(dt: number, input: Input) {
    this.frame = dt;
    this.face?.update(dt, carolVoice(), carolMood());
    const look = input.takeLook(dt);
    this.camera.look(look.x, look.y);
    this.unlooked = look.x || look.y ? 0 : this.unlooked + dt;
    // through her eyes she turns her head, not all the way round
    if (this.seat?.car && this.isFirstPerson) this.camera.keepNear(this.seat.turn + Math.PI, 1.15);

    const move = this.isBusy ? { x: 0, y: 0 } : input.move();
    if (input.takeView() && this.seat?.car) {
      this.isFirstPerson = !this.isFirstPerson;
      // each view starts looking straight ahead
      this.camera.start(this.seat.turn + Math.PI, this.isFirstPerson ? INSIDE_PITCH : OUTSIDE_PITCH);
    }
    if (this.seat) {
      const jumps = input.takeJump();
      const stays = this.seat.isLocked?.() || (!jumps && Math.hypot(move.x, move.y) < 0.3);
      if (!this.seat.isLeaving?.() && stays) return this.rest(this.seat, dt, input);
      this.stand();
    }
    const isRunning = input.running();
    const speed = isRunning ? RUN_SPEED : WALK_SPEED;
    const step = new THREE.Vector3(move.x, 0, -move.y).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.camera.yaw).multiplyScalar(speed);
    if (this.errand) this.approach(this.errand, step, dt);
    // starts, stops and turns gradually
    this.velocity.lerp(step, 1 - Math.exp(-18 * dt));
    // going back she keeps looking ahead and steps backwards
    const isBacking = move.y < -0.3;
    const facing = isBacking ? -1 : 1;
    if (step.lengthSq() > 0) {
      this.lookAt = null;
      this.turnTowards(Math.atan2(-step.x * facing, -step.z * facing), dt);
    } else if (this.lookAt !== null) this.turnTowards(this.lookAt, dt);
    step.copy(this.velocity).multiplyScalar(dt);
    this.holdBack(step, isRunning);

    if (input.takeJump() && !this.isAirborne && !this.isBusy) {
      this.isAirborne = true;
      this.fall = JUMP_SPEED;
    }
    const moved = this.moveBody(step, dt);
    // bending down for something she leans her thighs against what is before her
    this.model.position.addScaledVector(this.model.getWorldDirection(new THREE.Vector3()), -LEANING * this.carrying.stoop);
    const isMoving = Math.hypot(moved.x, moved.z) > 0.25 * dt; // over 25 cm/s
    this.animation?.setPose(this.isAirborne ? 'jump' : !isMoving ? 'idle' : isRunning ? 'run' : 'walk');
    this.animation?.setBackwards(isBacking && !this.isAirborne);
    this.carrying.update(dt, Math.hypot(moved.x, moved.z) / Math.max(dt, 1e-4), this.camera.yaw, this.camera.pitch);
    this.animation?.update(dt, this.carrying.worldGrips ?? undefined, this.carrying.shares, this.carrying.stoop);
    this.carrying.hang(dt);
    const tread = this.animation?.tread ?? null;
    if (tread !== null && this.tread !== null && tread !== this.tread) this.onStep?.(isRunning);
    this.tread = tread;
  }

  /** One step of an errand, or its end. */
  private approach(errand: NonNullable<Carol['errand']>, step: THREE.Vector3, dt: number) {
    step.subVectors(errand.to, this.position).setY(0);
    const far = step.length();
    if (far < 0.1 || (errand.seconds += dt) > PATIENCE) {
      step.set(0, 0, 0);
      this.errand = null;
      return errand.then();
    }
    step.setLength(Math.min(WALK_SPEED, far * 6));
  }

  /** Drives the car she is in, and goes along with it. */
  private ride(seat: Seat, car: NonNullable<Seat['car']>, dt: number, input: Input) {
    const before = seat.position.clone();
    const move = input.move();
    // with the door open the pedals do nothing
    const isShut = car.isShut();
    const turned = car.drive(dt, isShut ? { throttle: move.y, steer: move.x, brake: input.braking() } : { throttle: 0, steer: 0, brake: true });
    this.model.position.add(before.subVectors(seat.position, before));
    this.model.rotation.y += turned;
    this.camera.yaw += turned;
    // the view stays where the player left it, and turns with the car; all but straight ahead, it settles in the middle
    if (this.unlooked > 0.35) this.camera.settle(seat.turn + Math.PI, 1 - Math.exp(-3 * dt));
    this.body.setTranslation(car.exit, true);
    this.body.setNextKinematicTranslation(car.exit);
  }

  /** Moves her as the film says, through no walls and under no gravity: the film knows its way. */
  perform(dt: number, { position, heading, tilt, pose, isSeated, speed, gaze, hand, share }: Stance) {
    this.model.position.copy(position);
    this.model.position.y = isSeated ? this.seatedHeight(position.y) : position.y + HALF + RADIUS;
    this.model.rotation.set(tilt.x, heading, tilt.y, 'YXZ');
    this.pyjamas?.setInBed(pose === 'lie' || pose === 'wake');
    this.animation?.setPose(pose);
    this.animation?.setPace(speed);
    this.animation?.update(dt, hand ? { Left: hand, Right: hand } : undefined, hand ? { Left: 0, Right: share } : undefined);
    this.animation?.lookAt(dt, gaze, heading);
    this.face?.update(dt, carolVoice(), carolMood(), pose === 'lie');
  }

  /** How frightened she looks and how far she screams, from 0 to 1. */
  showFear(fear: number, scream = 0, isAtOnce = false) {
    this.face?.show(fear, scream, isAtOnce);
    this.animation?.feel(fear, scream, isAtOnce);
  }

  /** What else her face says; null for nothing. */
  express(expression: Expression | null) {
    this.face?.express(expression);
  }

  /** Where her right arm begins. */
  rightShoulder(into: THREE.Vector3) {
    this.model.getObjectByName('RightArm')?.getWorldPosition(into);
    return into;
  }

  /** Where her right hand really holds something, which may be short of where it was told to go. */
  rightPalm(into: THREE.Vector3, grip: Grip) {
    this.model.getObjectByName('RightHand')?.getWorldPosition(into);
    const [ahead, middle] = grip.isCup ? [AROUND.ahead, AROUND.middle] : [KNUCKLES, ROUND];
    return into.addScaledVector(grip.ahead, ahead).addScaledVector(grip.inward, middle);
  }

  /** Gives her back to the player after a film. */
  release() {
    this.seeAsHer(false);
    this.model.rotation.set(0, this.model.rotation.y, 0);
    this.showFear(0, 0, true);
    this.face?.update(0);
    this.animation?.setPace(WALK_SPEED, RUN_SPEED);
  }

  /** Under the middle of her hips there are 16 cm down to the seat, pressed a little into the cushion; the model hangs below the body centre. */
  private seatedHeight(cushion: number) {
    return cushion + 0.14 - (this.animation?.hipHeight ?? 0.9) + HALF + RADIUS;
  }

  /** Eases onto the seat and stays there. */
  private rest(seat: Seat, dt: number, input: Input) {
    if (seat.car) this.ride(seat, seat.car, dt, input);
    const at = seat.position.clone().setY(this.seatedHeight(seat.position.y));
    this.model.position.lerp(at, 1 - Math.exp(-9 * dt));
    this.turnTowards(seat.turn + Math.PI, dt);
    this.animation?.update(dt, seat.car?.grips);
  }

  placeCamera(camera: THREE.PerspectiveCamera, walls: Set<number>) {
    const car = this.seat?.car;
    if (car) {
      this.hideHead(this.isFirstPerson);
      if (!this.isFirstPerson || !this.head) return this.camera.placeAround(camera, this.world, car.center, walls, car.body, car.confine, this.frame);
      return this.camera.placeInside(camera, this.eyes(this.seat!.turn + Math.PI));
    }
    // seated, the drawn body is away from the capsule and lower: look at her head
    const target = this.seat ? this.position.clone().setY(this.position.y + 0.15) : this.position;
    this.camera.place(camera, this.world, target, walls, this.frame);
  }

  /** Through her eyes the head itself is not drawn, or her hair would fill the view. */
  hideHead(isHidden: boolean) {
    this.head?.scale.setScalar(isHidden ? 0.001 : 1);
    for (const piece of this.hair) piece.visible = !isHidden;
  }

  /** The film sees through her eyes, or stops doing so. */
  seeAsHer(isHers: boolean) {
    this.hideHead(isHers);
    this.ownEyes?.show(isHers);
    this.pyjamas?.setSeen(!isHers);
  }

  /** Which foot she has put down last. */
  get foot() {
    return this.animation?.foot ?? 0;
  }

  /** Where her eyes are, facing this way. */
  eyes(heading: number, into = new THREE.Vector3()) {
    if (!this.head) return into.copy(this.position);
    this.head.getWorldPosition(into);
    return into.set(into.x - Math.sin(heading) * 0.08, into.y + 0.06, into.z - Math.cos(heading) * 0.08);
  }

  private turnTowards(heading: number, dt: number) {
    const turn = Math.atan2(Math.sin(heading - this.model.rotation.y), Math.cos(heading - this.model.rotation.y));
    this.model.rotation.y += turn * (1 - Math.exp(-12 * dt));
  }

  private moveBody(step: THREE.Vector3, dt: number) {
    // on the floor there is no vertical movement: pushing down made the controller stick
    if (this.isAirborne) this.fall -= GRAVITY * dt;
    this.controller.computeColliderMovement(this.collider, { x: step.x, y: this.isAirborne ? this.fall * dt : 0, z: step.z }, undefined, STOPS_HER);
    const moved = this.controller.computedMovement();
    const p = this.body.translation();
    const next = { x: p.x + moved.x, y: p.y + moved.y, z: p.z + moved.z };
    const floor = REST + floorHeight(next.x, next.z, p.y - REST);
    if (!this.isAirborne) next.y = floor;
    else if (this.fall < 0 && next.y <= floor) {
      next.y = floor;
      this.fall = 0;
      this.isAirborne = false;
    }
    this.body.setNextKinematicTranslation(next);
    this.settle.multiplyScalar(Math.exp(-9 * dt));
    this.model.position.set(next.x, next.y, next.z).add(this.settle);
    return moved;
  }

  /**
   * The drawn body reaches beyond the capsule, mostly when running. Before moving, look
   * ahead and stop earlier when facing an obstacle, without getting wider at the sides.
   */
  private holdBack(step: THREE.Vector3, isRunning: boolean) {
    const length = Math.hypot(step.x, step.z);
    if (length < 1e-5) return;
    const direction = { x: step.x / length, y: 0, z: step.z / length };
    const thin = 0.12;
    const front = isRunning || burden.load ? 0.56 : 0.38; // from the centre to where feet and head reach
    // three probes side by side: only a wide obstacle head-on counts. A door frame, a
    // chair leg or a wall at an angle are left to the capsule, which slides past.
    const centre = this.body.translation();
    const probe = (side: number) =>
      this.world.castShape(
        { x: centre.x - direction.z * side, y: centre.y, z: centre.z + direction.x * side },
        { x: 0, y: 0, z: 0, w: 1 }, direction, new RAPIER.Capsule(0.5, thin),
        0, front - thin + length, true, undefined, STOPS_HER, this.collider,
      );
    const hit = probe(0);
    if (!hit || !probe(-0.2) || !probe(0.2)) return;
    const normal = new THREE.Vector3(hit.normal1.x, 0, hit.normal1.z).normalize();
    let facing = normal.x * direction.x + normal.z * direction.z;
    if (facing > 0) {
      normal.negate();
      facing = -facing;
    }
    if (facing > -0.8) return;
    // only removes the part of the step going into the obstacle: she still slides sideways
    const into = -(step.x * normal.x + step.z * normal.z);
    const allowed = Math.max(0, hit.time_of_impact - (front - thin)) * -facing;
    if (into > allowed) step.addScaledVector(normal, into - allowed);
  }
}
