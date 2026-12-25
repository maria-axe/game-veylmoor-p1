import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { hearOwnCar, playCarDoor, playIgnition } from '../../../../audio/street-sounds';
import type { Controls, Interactable, Seat } from '../../../../core/interaction';
import type { Grip } from '../../../../player/carol-hands';
import { showSubtitle } from '../../../../ui/hud';
import type { Builder } from '../../../shared/builder';
import { CEILING, HALF } from './size';
import { createShadowMaterial } from './vehicles';

/** How far the driver's door swings, as the model says. */
const OPEN = THREE.MathUtils.degToRad(-62);
/** Metres a second, and a second each second: slower indoors than out in the street. */
const FASTEST = 14;
const FASTEST_INSIDE = 6;
const FASTEST_BACK = 4;
const PULL = 4.5;
const BRAKES = 11;
const ROLLING = 1.1;
/** The front wheels at full lock, and the steering wheel as far as her hands follow it. */
const LOCK = 0.66;
const WHEEL_TURN = 0.75;
/** Where the model's axles are, and the size of its tyres. */
const REAR_AXLE = -1.42;
const AXLES = 2.86;
const TYRE = 0.42;
/** The rim of the steering wheel, and how far above its middle she holds it. */
const RIM = 0.195;
const HOLD = THREE.MathUtils.degToRad(42);

/** Past this the car cannot be in the garage any more. */
const EAST_WALL = 11;

const UP = new THREE.Vector3(0, 1, 0);
const RIGHT_AXLE = new THREE.Vector3(1, 0, 0);

/**
 * Carol's black 4x4, nose to +z, the driver's door towards +x. Spots are given in the
 * model's own measures and follow the car wherever she drives it.
 */
export class CarolCar {
  readonly interactables: Interactable[];
  private model?: THREE.Object3D;
  private hinge?: THREE.Object3D;
  private wheel?: THREE.Object3D;
  private wheelRest = new THREE.Quaternion();
  private tyres: { node: THREE.Object3D; rest: THREE.Quaternion; steers: boolean }[] = [];
  private isOpen = false;
  private isRunning = false;
  /** Asks the street whether there is water under a spot; set once the street is built. */
  isWet: (at: THREE.Vector3) => boolean = () => false;
  private cabinLight;
  /** One lamp for both headlights. Always in the scene, dark while she is away: adding it later would stall. */
  private beam = new THREE.SpotLight(0xfff0d4, 0, 32, 0.62, 0.55, 1.1);
  private collider: RAPIER.Collider;

  private place: THREE.Vector3; // the middle of the car, on the floor
  private offset = new THREE.Vector3(); // of the model's origin from that middle
  private heading = 0;
  private speed = 0;
  private steering = 0; // -1 to 1
  private rolled = 0;
  private hasExplained = false;

  private handle = new THREE.Vector3();
  private edge = new THREE.Vector3(); // of the open door
  private doorway = new THREE.Vector3();
  private exit = new THREE.Vector3();
  private center = new THREE.Vector3();
  private grips = {
    Left: { point: new THREE.Vector3(), inward: new THREE.Vector3(), ahead: new THREE.Vector3() },
    Right: { point: new THREE.Vector3(), inward: new THREE.Vector3(), ahead: new THREE.Vector3() },
  };
  private seat: Seat;

  private garageZ: number;

  constructor(private builder: Builder, x: number, z: number) {
    this.garageZ = z - HALF + 2.55;
    this.place = new THREE.Vector3(x, 0, z);
    // solid for walking and for the camera; built here to move it and to know which one it is
    this.collider = builder.solid([2.3, 2.1, 4.9], [x, 1.05, z]);
    const car = {
      center: this.center,
      body: this.collider.handle,
      grips: this.grips,
      exit: this.exit,
      confine: (wanted: THREE.Vector3) => this.confineCamera(wanted),
      drive: (dt: number, controls: Controls) => this.drive(dt, controls),
    };
    this.seat = { position: new THREE.Vector3(), turn: 0, pose: 'drive', car, isLocked: () => !this.isOpen };

    const door: Interactable = {
      position: this.handle,
      points: () => [this.isOpen ? this.edge : this.handle],
      prompt: () => {
        if (this.speed !== 0) return null;
        if (this.isOpen) return 'Fechar a porta';
        return this.isBlocked() ? 'Sem espaço para abrir a porta' : 'Abrir a porta';
      },
      use: () => this.useDoor(),
    };
    const driver: Interactable = { position: this.doorway, seat: this.seat, prompt: () => (this.isOpen ? 'Entrar no carro' : null), use: () => {} };
    this.seat.door = door;
    this.interactables = [door, driver];
    this.cabinLight = builder.lights.add(0xffe2bc, 1.6, 2.4, [x, 1.75, z - 0.3]);
    this.cabinLight.isOn = false;
    builder.scene.add(this.beam, this.beam.target);

    builder.place('vehicles/carol-4x4.glb', { x, z }).then((model) => this.arrive(model));
  }

  update(dt: number, viewer: THREE.Vector3) {
    if (!this.hinge) return;
    this.hinge.rotation.y = THREE.MathUtils.damp(this.hinge.rotation.y, this.isOpen ? OPEN : 0, 7, dt);
    // the lamp inside lights up with the door, and stays while she is in there
    const isIn = viewer.distanceTo(this.seat.position) < 0.8;
    this.cabinLight.isOn = this.isOpen || isIn;
    // the headlights come on with the door shut behind her
    this.beam.intensity = isIn && !this.isOpen ? 55 : 0;
    // and so does the engine
    const isRunning = isIn && !this.isOpen;
    if (isRunning && !this.isRunning) playIgnition();
    this.isRunning = isRunning;
    hearOwnCar(isRunning, this.speed, this.isWet(this.place));
  }

  private arrive(model: THREE.Object3D) {
    this.model = model;
    this.offset.set(model.position.x - this.place.x, model.position.y, model.position.z - this.place.z);
    this.hinge = model.getObjectByName('Door_FL');
    // the wheel comes towards her, as far as her arms reach
    this.wheel = model.getObjectByName('Steering_Wheel')!;
    this.wheel.position.y += 0.1;
    this.wheel.position.z -= 0.2;
    this.wheelRest.copy(this.wheel.quaternion);
    for (const name of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
      const node = model.getObjectByName(name)!;
      this.tyres.push({ node, rest: node.quaternion.clone(), steers: name.startsWith('Wheel_F') });
    }
    const patch = new THREE.PlaneGeometry(2.5, 5.4).rotateX(-Math.PI / 2);
    this.builder.mesh(patch, createShadowMaterial(), [0, 0.009 - model.position.y, 0], model).castShadow = false;
    // chrome and black paint show nothing without something to mirror
    model.traverse((node) => {
      const material = (node as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!material?.isMeshStandardMaterial) return;
      material.envMap = this.builder.scene.environment;
      material.envMapIntensity = material.metalness > 0.9 ? 1 : 0.35;
    });
    this.follow();
  }

  private useDoor() {
    if (this.speed !== 0 || (!this.isOpen && this.isBlocked())) return;
    this.isOpen = !this.isOpen;
    playCarDoor(this.isOpen);
    if (this.isOpen || this.hasExplained) return;
    this.hasExplained = true;
    const keys = matchMedia('(pointer: coarse)').matches ? 'Arraste para dirigir · botão Frear' : 'W/S: acelerar e ré · A/D: virar · Espaço: frear';
    showSubtitle(keys, 6);
  }

  /**
   * With the car in the garage the camera stays inside its walls, or it goes through the lift's
   * doorway. Returns how high it may be: under the beams in the garage, free in the street, and
   * low by the way out, so that it looks under the door and not at the top of it.
   */
  private confineCamera(wanted: THREE.Vector3) {
    if (this.isInGarage()) {
      wanted.x = Math.min(wanted.x, 9.6);
      wanted.z = THREE.MathUtils.clamp(wanted.z, this.garageZ - HALF + 0.4, this.garageZ + HALF - 0.4);
    }
    if (Math.abs(wanted.z - this.garageZ) > HALF + 0.5) return 8;
    // out on the road, clear of the garage, nothing is overhead
    if (this.place.x < -11 && wanted.x < -9.5) return 8;
    // nor on the far side of her building
    if (this.place.x > EAST_WALL + 4) return 8;
    const low = 2.5 + Math.max(0, Math.abs(wanted.x + 8.1) - 7) * 0.6;
    return Math.min(low, wanted.x > -9.5 ? CEILING - 0.8 : 8);
  }

  /** Between its four walls: the streets go round the building, on the east side too. */
  private isInGarage() {
    return this.place.x > -8.2 && this.place.x < EAST_WALL && Math.abs(this.place.z - this.garageZ) < HALF;
  }

  /** True when something stands where she would step out. */
  private isBlocked() {
    const inCar = this.exit.distanceTo(this.seat.position) < 0.1;
    // clear of the floor, which is solid too
    const at = { x: this.exit.x, y: 0.95, z: this.exit.z };
    return !inCar && this.builder.world.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(0.4, 0.25), undefined, undefined, undefined, undefined, (other) => other.parent() === null) !== null;
  }

  /** True when the car, so placed, would be inside a wall, a pillar or another car. */
  private collides(place: THREE.Vector3, heading: number) {
    // above the floor and the low stops of the spaces
    const shape = new RAPIER.Cuboid(1.05, 0.7, 2.38);
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, heading);
    const at = { x: place.x, y: 1.05, z: place.z };
    return this.builder.world.intersectionWithShape(at, turn, shape, undefined, undefined, this.collider, undefined, (other) => other.parent() === null) !== null;
  }

  /** Where the car can go: as asked, or else sliding along what it touches. Null: nowhere. */
  private freeMove(place: THREE.Vector3, heading: number) {
    // already inside something: any way out will do
    if (this.collides(this.place, this.heading)) return { place, heading };
    const ways = [
      { place, heading },
      { place, heading: this.heading },
      { place: new THREE.Vector3(place.x, 0, this.place.z), heading: this.heading },
      { place: new THREE.Vector3(this.place.x, 0, place.z), heading: this.heading },
    ];
    // a way that barely moves is no way
    const asked = place.distanceTo(this.place);
    return ways.find((way) => way.place.distanceTo(this.place) > asked * 0.25 && !this.collides(way.place, way.heading));
  }

  private drive(dt: number, { throttle, steer, brake }: Controls) {
    if (!this.model) return 0;
    const slow = (by: number) => (this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - by * dt));
    // pushing against the way it goes is braking; from a stop it is setting off
    if (brake || throttle * this.speed < 0) slow(BRAKES);
    else if (Math.abs(throttle) > 0.1) {
      const inside = this.isInGarage();
      this.speed = THREE.MathUtils.clamp(this.speed + throttle * PULL * dt, -FASTEST_BACK, inside ? FASTEST_INSIDE : FASTEST);
    }
    else slow(ROLLING);
    this.steering += THREE.MathUtils.clamp(steer - this.steering, -2.2 * dt, 2.2 * dt);

    let turned = 0;
    if (this.speed !== 0) {
      // the car turns about its rear axle
      // the faster she goes, the less the same turn of the wheel does, or it would spin
      const lock = LOCK / (1 + Math.max(0, Math.abs(this.speed) - 3) * 0.16);
      turned = (-this.speed / AXLES) * Math.tan(this.steering * lock) * dt;
      const heading = this.heading + turned;
      const ahead = (angle: number) => new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const axle = this.place.clone().addScaledVector(ahead(this.heading), REAR_AXLE + this.offset.z);
      axle.addScaledVector(ahead(this.heading + turned / 2), this.speed * dt);
      const place = axle.addScaledVector(ahead(heading), -(REAR_AXLE + this.offset.z));
      const move = this.freeMove(place, heading);
      if (!move) {
        this.speed = 0;
        turned = 0;
      } else {
        // grazing something takes a little speed off
        if (move.heading !== heading || move.place !== place) this.speed *= Math.exp(-2 * dt);
        turned = move.heading - this.heading;
        this.place.copy(move.place);
        this.heading = move.heading;
        this.rolled += (this.speed * dt) / TYRE;
      }
    }
    this.follow();
    return turned;
  }

  /** Puts the model, its moving parts and every spot where the car now is. */
  private follow() {
    const model = this.model!;
    model.rotation.y = this.heading;
    model.position.copy(this.offset).applyAxisAngle(UP, this.heading).add(this.place);

    const turn = new THREE.Quaternion();
    const spin = new THREE.Quaternion();
    for (const tyre of this.tyres) {
      turn.setFromAxisAngle(UP, tyre.steers ? -this.steering * LOCK : 0);
      spin.setFromAxisAngle(RIGHT_AXLE, this.rolled);
      tyre.node.quaternion.copy(turn).multiply(spin).multiply(tyre.rest);
    }
    const wheel = this.wheel!;
    wheel.quaternion.copy(this.wheelRest).multiply(turn.setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.steering * WHEEL_TURN));
    model.updateMatrixWorld(true);

    const at = (point: THREE.Vector3, lx: number, ly: number, lz: number) => model.localToWorld(point.set(lx, ly, lz));
    // both just outside the car's solid box, or it would hide them
    at(this.handle, 1.2, 1.1, 0.1);
    at(this.edge, 1.7, 1.1, 0.45);
    at(this.doorway, 1.2, 1, 0.1);
    at(this.exit, 1.75, 0.75 - this.offset.y, 0.1);
    at(this.seat.position, 0.42, 0.91, -0.14);
    at(this.center, 0, 1.3, 0);
    at(this.beam.position, 0, 1.05, 2.5);
    at(this.beam.target.position, 0, 0.35, 11);
    this.seat.turn = this.heading;
    this.cabinLight.position.copy(at(new THREE.Vector3(), 0, 1.75, -0.3));
    this.collider.setTranslation({ x: this.place.x, y: 1.05, z: this.place.z });
    this.collider.setRotation(new THREE.Quaternion().setFromAxisAngle(UP, this.heading));

    // her hands turn with the wheel
    const hub = wheel.getWorldPosition(new THREE.Vector3());
    const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(wheel.getWorldQuaternion(new THREE.Quaternion()));
    for (const [side, x] of [['Left', 1], ['Right', -1]] as const) {
      const grip: Grip = this.grips[side];
      wheel.localToWorld(grip.point.set(x * RIM * Math.cos(HOLD), RIM * Math.sin(HOLD), 0));
      grip.inward.copy(hub).sub(grip.point).normalize();
      grip.ahead.copy(facing);
    }
  }
}
