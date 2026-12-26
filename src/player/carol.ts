import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Input } from '../input/input';
import type { Seat } from '../core/interaction';
import { dressCarol } from './carol-outfit';
import { burden } from './burden';
import { CarolAnimation } from './carol-animation';
import type { Grips } from './carol-hands';
import { FollowCamera } from './follow-camera';
import { floorHeight, groundHeight } from '../world/shared/ground';

const WALK_SPEED = 1.25;
const RUN_SPEED = 3;
const JUMP_SPEED = 3; // about half a metre up
const GRAVITY = 9.81;
/** How far down the view starts in the car: at the road through her eyes, and from outside. */
const INSIDE_PITCH = -0.38;
const OUTSIDE_PITCH = -0.3;
const HALF = 0.5;
const RADIUS = 0.23; // narrow enough to pass between the furniture
/** Height of the body centre when she stands on the floor. */
const REST = HALF + RADIUS + 0.02;

/** Where what she carries lies, from the middle of her body, and how far apart her hands are under it. */
const LOAD = new THREE.Vector3(0, 0.27, -0.33);
const GRASP = 0.17;

/** Carol: her body, movement and camera. */
export class Carol {
  readonly model = new THREE.Group();
  readonly ready: Promise<void>;
  private camera = new FollowCamera();
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private animation?: CarolAnimation;
  private fall = 0; // vertical speed
  private velocity = new THREE.Vector3();
  private frame = 1 / 60;
  private isAirborne = false;
  private lookAt: number | null = null;
  private seat: Seat | null = null;
  /** How the player last chose to be in the car. */
  private isFirstPerson = true;
  private head?: THREE.Object3D;
  private hair?: THREE.Object3D;
  /** Seconds since the player last moved the view. */
  private unlooked = 0;
  /** How far the drawn body still is from the capsule after getting up. */
  private settle = new THREE.Vector3();

  private load: THREE.Object3D | null = null;
  /** How far her arms are up to hold it, from 0 to 1. */
  private lift = 0;
  private grips: Grips = {
    Left: { point: new THREE.Vector3(), inward: new THREE.Vector3(0, 1, 0), ahead: new THREE.Vector3() },
    Right: { point: new THREE.Vector3(), inward: new THREE.Vector3(0, 1, 0), ahead: new THREE.Vector3() },
  };

  constructor(scene: THREE.Scene, private world: RAPIER.World) {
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
    // while she still stands as the file was made
    this.hair = dressCarol(body);
    this.animation = new CarolAnimation(gltf, WALK_SPEED, RUN_SPEED);
    this.head = body.getObjectByName('Head');
    body.rotation.y = Math.PI; // the file faces +z; the game walks towards -z
    body.position.y = -(HALF + RADIUS);
    this.model.add(body);
  }

  get position() {
    return this.model.position;
  }

  /** Turns to what she is using, over the next frames. */
  faceTowards(point: THREE.Vector3) {
    this.lookAt = Math.atan2(this.model.position.x - point.x, this.model.position.z - point.z);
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
    if (this.load) this.load.visible = false; // laid down beside her
    this.lookAt = null;
    this.velocity.set(0, 0, 0);
    this.animation?.setPose(seat.pose);
    // looking where the car looks
    if (seat.car) {
      this.camera.yaw = seat.turn + Math.PI;
      this.camera.pitch = this.isFirstPerson ? INSIDE_PITCH : OUTSIDE_PITCH;
    }
  }

  /** The other way of seeing her in the car, or null when there is none. */
  get viewHint() {
    if (!this.seat?.car) return null;
    return this.isFirstPerson ? 'Ver de fora' : 'Primeira pessoa';
  }

  stand() {
    if (!this.seat) return;
    this.seat = null;
    if (this.load) this.load.visible = true;
    this.head?.scale.setScalar(1);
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
    const look = input.takeLook(dt);
    this.camera.look(look.x, look.y);
    this.unlooked = look.x || look.y ? 0 : this.unlooked + dt;
    // through her eyes she turns her head, not all the way round
    if (this.seat?.car && this.isFirstPerson) this.camera.keepNear(this.seat.turn + Math.PI, 1.15);

    const move = input.move();
    if (input.takeView() && this.seat?.car) {
      this.isFirstPerson = !this.isFirstPerson;
      // each view starts looking straight ahead
      this.camera.yaw = this.seat.turn + Math.PI;
      this.camera.pitch = this.isFirstPerson ? INSIDE_PITCH : OUTSIDE_PITCH;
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

    if (input.takeJump() && !this.isAirborne) {
      this.isAirborne = true;
      this.fall = JUMP_SPEED;
    }
    const moved = this.moveBody(step, dt);
    const isMoving = Math.hypot(moved.x, moved.z) > 0.25 * dt; // over 25 cm/s
    this.animation?.setPose(this.isAirborne ? 'jump' : !isMoving ? 'idle' : isRunning ? 'run' : 'walk');
    this.animation?.setBackwards(isBacking && !this.isAirborne);
    this.carry(dt);
  }

  /** Moves her with her arms under what she carries, or by her sides. */
  private carry(dt: number) {
    const { load } = burden;
    if (load !== this.load) {
      this.load?.removeFromParent();
      this.load = load;
      if (load) this.model.add(load);
    }
    this.load?.position.copy(LOAD);
    this.lift = THREE.MathUtils.damp(this.lift, load ? 1 : 0, 9, dt);
    if (this.lift < 0.01) return this.animation?.update(dt);
    this.model.updateMatrixWorld();
    for (const [side, x] of [['Left', -GRASP], ['Right', GRASP]] as const) {
      const grip = this.grips[side];
      // her palms up under the two lower logs, the fingers forward
      this.model.localToWorld(grip.point.set(x, LOAD.y - 0.045, LOAD.z));
      grip.ahead.set(0, 0, -1).applyQuaternion(this.model.quaternion);
    }
    this.animation?.update(dt, this.grips, this.lift);
  }

  /** Drives the car she is in, and goes along with it. */
  private ride(seat: Seat, car: NonNullable<Seat['car']>, dt: number, input: Input) {
    const start = seat.position.clone();
    const before = seat.position.clone();
    const move = input.move();
    // with the door open the pedals do nothing
    const isShut = car.isShut();
    const turned = car.drive(dt, isShut ? { throttle: move.y, steer: move.x, brake: input.braking() } : { throttle: 0, steer: 0, brake: true });
    this.model.position.add(before.subVectors(seat.position, before));
    this.model.rotation.y += turned;
    this.camera.yaw += turned;
    // while the car rolls the view goes back behind it, soon after the mouse is left alone
    const isRolling = seat.position.distanceTo(start) > 0.3 * dt;
    if (isRolling || Math.hypot(move.x, move.y) > 0.1) {
      const rate = this.unlooked > 0.35 ? 5 : 1.2;
      this.camera.ease(seat.turn + Math.PI, this.isFirstPerson ? INSIDE_PITCH : OUTSIDE_PITCH, 1 - Math.exp(-rate * dt));
    }
    this.body.setTranslation(car.exit, true);
    this.body.setNextKinematicTranslation(car.exit);
  }

  /** Eases onto the seat and stays there. */
  private rest(seat: Seat, dt: number, input: Input) {
    if (seat.car) this.ride(seat, seat.car, dt, input);
    const hips = this.animation?.hipHeight ?? 0.9;
    const { x, y, z } = seat.position;
    // the flesh under the hip joints is 21 cm deep, pressed a little into the cushion;
    // the model hangs below the body centre
    const at = new THREE.Vector3(x, y + 0.19 - hips + HALF + RADIUS, z);
    this.model.position.lerp(at, 1 - Math.exp(-9 * dt));
    this.turnTowards(seat.turn + Math.PI, dt);
    this.animation?.update(dt, seat.car?.grips);
  }

  placeCamera(camera: THREE.PerspectiveCamera, walls: Set<number>) {
    const car = this.seat?.car;
    if (car) {
      // through her eyes the head itself is not drawn, or her hair would fill the view
      this.head?.scale.setScalar(this.isFirstPerson ? 0.001 : 1);
      if (this.hair) this.hair.visible = !this.isFirstPerson;
      if (!this.isFirstPerson || !this.head) return this.camera.placeAround(camera, this.world, car.center, walls, car.body, car.confine, this.frame);
      const ahead = new THREE.Vector3(Math.sin(this.seat!.turn), 0, Math.cos(this.seat!.turn));
      const eye = this.head.getWorldPosition(new THREE.Vector3()).addScaledVector(ahead, 0.09);
      eye.y += 0.01;
      return this.camera.placeInside(camera, eye);
    }
    // seated, the drawn body is away from the capsule and lower: look at her head
    const target = this.seat ? this.position.clone().setY(this.position.y + 0.15) : this.position;
    this.camera.place(camera, this.world, target, walls, this.frame);
  }

  private turnTowards(heading: number, dt: number) {
    const turn = Math.atan2(Math.sin(heading - this.model.rotation.y), Math.cos(heading - this.model.rotation.y));
    this.model.rotation.y += turn * (1 - Math.exp(-12 * dt));
  }

  private moveBody(step: THREE.Vector3, dt: number) {
    // on the floor there is no vertical movement: pushing down made the controller stick
    if (this.isAirborne) this.fall -= GRAVITY * dt;
    this.controller.computeColliderMovement(this.collider, { x: step.x, y: this.isAirborne ? this.fall * dt : 0, z: step.z });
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
        0, front - thin + length, true, undefined, undefined, this.collider,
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
