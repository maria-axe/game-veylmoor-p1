import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { hearOwnCar, playCarDoor, playIgnition } from '../../../../audio/street-sounds';
import { hearRadio, prepareRadio, turnRadioOff, turnRadioOn } from '../../../../audio/radio';
import { say, whenQuiet } from '../../../../audio/voice';
import type { Controls, Interactable, Seat } from '../../../../core/interaction';
import type { Grip } from '../../../../player/carol-hands';
import { showSubtitle } from '../../../../ui/hud';
import type { Builder } from '../../../shared/builder';
import { AVENUE } from '../../outside/layout';
import { keepOutOfTrunk, weather } from './car-paint';
import { Tank } from './fuel';
import { FLOOR, INSIDE, Trunk } from './trunk';
import { isFootOnly } from '../../forest/cabin';
import { groundHeight, isDirt } from '../../../shared/ground';
import { CEILING, HALF } from './size';
import { createShadowMaterial } from './vehicles';
import { drawInTurn, throwShadows } from '../../../shared/shadows';
import { isTouchDevice } from '../../../../core/settings';

/** Under this much she means to fill up before going anywhere. */
const WANTS_GAS = 0.5;

/** How far the driver's door swings, as the model says. */
const OPEN = THREE.MathUtils.degToRad(-62);
/** Metres a second, and a second each second: slower on the dirt road, and slower still indoors. */
const FASTEST = 21;
const FASTEST_ON_DIRT = 17.5;
const FASTEST_INSIDE = 6;
const FASTEST_BACK = 4;
/** All she gets out of an empty tank, so that she is never left stranded. */
const FASTEST_DRY = 2.5;
const PULL = 5.8;
const PULL_INSIDE = 4.5;
const BRAKES = 16;
const ROLLING = 1.6;
/** The furthest it goes between two looks for something in its way. */
const STRIDE = 0.35;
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

/** What the road and the rain leave their marks on, by the names in the model. */
const WEATHERED = new Set(['Paint_Sunset', 'Chrome', 'Plastic', 'Canvas_Black', 'Tyre', 'Tyre_Block', 'Sidewall']);

/** How dirty it is to begin with, after the hours that are skipped, and with every metre she drives. */
const CLEAN = 0.05;
const HOURS_OF_DIRT = 0.2;
const DIRT_IN_TOWN = 1 / 4000;
const DIRT_IN_WOODS = 1 / 1900;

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
  /** Seconds until the door shuts, and until she gets up; 0 when neither is coming. */
  private shutting = 0;
  private standing = 0;
  private isLeaving = false;
  private isRunning = false;
  private cabinLight;
  private tank = new Tank();
  readonly trunk: Trunk;
  /** Held still while the story moves her elsewhere. */
  isHeld = false;
  private isOnDarkRoad = false;
  /** Seconds until she says she needs petrol; 0 when she is not about to. */
  private reminder = 0;
  private hasSeenStation = false;
  /** The long drive out of town, with the radio on: said once. */
  private hasSetOut = false;
  /** One lamp for both headlights, lent to her flashlight while she is out of the car. Always in the scene, dark while she is away: adding it later would stall. */
  private beam = new THREE.SpotLight(0xfff0d4, 0);
  private collider: RAPIER.Collider;

  private place: THREE.Vector3; // the middle of the car, on the floor
  private offset = new THREE.Vector3(); // of the model's origin from that middle
  private heading = 0;
  private speed = 0;
  private steering = 0; // -1 to 1
  private rolled = 0;
  /** From 0, just washed, to 1: it gathers as she drives. */
  private readonly dirt = { value: CLEAN };
  private readonly toCar = { value: new THREE.Matrix4() };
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
      isShut: () => !this.isOpen,
      confine: (wanted: THREE.Vector3) => this.confineCamera(wanted),
      drive: (dt: number, controls: Controls) => this.drive(dt, controls),
    };
    this.seat = { position: new THREE.Vector3(), turn: 0, pose: 'drive', car, isLocked: () => true, isLeaving: () => this.isLeaving };

    // in and out on one key; the door opens and shuts by itself
    const way: Interactable = {
      position: this.handle,
      isVehicle: true,
      prompt: () => {
        if (this.speed !== 0) return null;
        return this.isBlocked() ? 'Sem espaço para abrir a porta' : 'Entrar no carro';
      },
      seat: this.seat,
      use: () => this.board(),
    };
    this.seat.door = {
      position: this.handle,
      isVehicle: true,
      prompt: () => {
        if (this.speed !== 0 || this.isOpen) return null;
        return this.isBlocked() ? 'Sem espaço para sair' : 'Sair do carro';
      },
      use: () => this.leave(),
    };
    this.trunk = new Trunk(builder);
    this.interactables = [way, this.trunk];
    this.cabinLight = builder.lights.add(0xffe2bc, 1.6, 2.4, [x, 1.75, z - 0.3]);
    this.cabinLight.throwsShadows = false;
    this.cabinLight.isOn = false;
    if (!isTouchDevice()) throwShadows(this.beam, 2048, { bias: -0.0006, near: 0.1 });
    builder.scene.add(this.beam, this.beam.target);

    builder.place('vehicles/carol-4x4.glb', { x, z }).then((model) => this.arrive(model));
  }

  /** Whether she has stopped close enough to this pump for the hose to reach. */
  reaches(pump: THREE.Vector3) {
    return this.speed === 0 && Math.hypot(this.place.x - pump.x, this.place.z - pump.z) < 6;
  }

  /** What the pump beside her offers; null while it is at work. */
  get fuelling(): 'wanted' | 'full' | null {
    if (this.tank.isFilling) return null;
    return this.tank.level > 0.97 ? 'full' : 'wanted';
  }

  /** The middle of the car, on the floor. */
  get position(): Readonly<THREE.Vector3> {
    return this.place;
  }

  /** The story takes her and the car somewhere else: the forest road, with its long headlights. */
  moveTo(x: number, z: number, heading: number, rolling = 8) {
    this.place.set(x, 0, z);
    this.heading = heading;
    // still rolling when the light comes back
    this.speed = rolling && Math.max(rolling, this.speed);
    this.steering = 0;
    this.isOnDarkRoad = true;
    // the hours behind the wheel, and as much of this road as she has already done
    this.dirt.value = Math.max(this.dirt.value, CLEAN + HOURS_OF_DIRT);
    this.gatherDirt(Math.abs(x));
    // hours have gone by: enough to reach the next station, and not much more
    this.tank.level = 0.55;
    this.follow();
  }

  private gatherDirt(metres: number) {
    this.dirt.value = Math.min(1, this.dirt.value + metres * (this.isOnDarkRoad ? DIRT_IN_WOODS : DIRT_IN_TOWN));
  }

  /** Puts the car back where a saved game left it, in the city. */
  park(x: number, z: number, heading: number, level: number) {
    this.place.set(x, 0, z);
    this.heading = heading;
    this.speed = 0;
    this.tank.level = level;
    this.follow();
  }

  /** True under it, or close by its sides. */
  isOver(at: THREE.Vector3) {
    const { x, z } = this.model!.worldToLocal(at.clone());
    return Math.abs(x) < 1.25 && Math.abs(z) < 2.6;
  }

  get seatOfDriver() {
    return this.seat;
  }

  /** How things stand with her and the car. */
  state(viewer: THREE.Vector3) {
    const { from, to, back } = AVENUE.station;
    const at = this.place.z - this.garageZ;
    return {
      isInCar: viewer.distanceTo(this.seat.position) < 0.8,
      fuelMissing: this.fuelMissing,
      isFilling: this.fuelling === null,
      isCarAtStation: this.place.x > from && this.place.x < to && at < -AVENUE.road + 4 && at > -back,
    };
  }

  get fuelMissing() {
    return 1 - this.tank.level;
  }

  refuel() {
    this.tank.fill();
  }

  update(dt: number, viewer: THREE.Vector3) {
    if (!this.hinge) return;
    this.swingDoor(dt);
    this.tank.update(dt);
    this.hinge.rotation.y = THREE.MathUtils.damp(this.hinge.rotation.y, this.isOpen ? OPEN : 0, 7, dt);
    // the lamp inside lights up with the door, and stays while she is in there
    // moved by the story she is still in it, though her place follows a moment later
    const isIn = this.isHeld || viewer.distanceTo(this.seat.position) < 0.8;
    this.cabinLight.isOn = this.isOpen || isIn || this.trunk.isOpen;
    // with the back open it is the one over the trunk, bright enough to find a black flashlight by
    const isAtTrunk = this.trunk.isOpen && !this.isOpen && !isIn;
    this.cabinLight.intensity = isAtTrunk ? 5 : 1.6;
    this.model!.localToWorld(this.cabinLight.position.set(0, isAtTrunk ? 1.68 : 1.75, isAtTrunk ? -2 : -0.3));
    this.trunk.update(dt);
    // the headlights come on with the door shut behind her
    this.shine(isIn);
    // and so does the engine
    const isRunning = isIn && !this.isOpen;
    const isStarting = isRunning && !this.isRunning;
    if (isStarting) playIgnition();
    this.isRunning = isRunning;
    // every time she sets off from home short of petrol, after the keys have been explained
    if (isStarting && this.isInGarage() && this.tank.level < WANTS_GAS) this.reminder = 6.5;
    this.guide(dt, isRunning);
    // nobody pumps with the engine going
    if (isRunning) this.tank.isFilling = false;
    hearOwnCar(isRunning, this.speed);
    // she gets out in the woods, and it is over
    if (this.isOnDarkRoad && this.isOpen) turnRadioOff();
    hearRadio(isRunning);
  }

  /** The lamp is the car's while she is in it, and the flashlight's when she has it in hand. */
  private shine(isIn: boolean) {
    this.aimBeam(isIn);
    if (this.beam.intensity > 0) drawInTurn(this.beam);
  }

  private aimBeam(isIn: boolean) {
    const { beam, trunk } = this;
    const isFlashlightOn = !isIn && !trunk.hasFlashlight && trunk.flashlight.isHeld;
    trunk.flashlight.isOn = isFlashlightOn;
    if (isFlashlightOn) return trunk.flashlight.light(beam);
    beam.color.set(0xfff0d4);
    beam.distance = this.isOnDarkRoad ? 65 : 32;
    beam.angle = 0.62;
    beam.penumbra = 0.55;
    beam.decay = 1.1;
    beam.intensity = isIn && !this.isOpen ? (this.isOnDarkRoad ? 150 : 55) : 0;
    this.model!.localToWorld(beam.position.set(0, 1.05, 2.5));
    this.model!.localToWorld(beam.target.position.set(0, 0.35, 11));
  }

  /** What she says to show the way. */
  private guide(dt: number, isRunning: boolean) {
    if (!isRunning) return void (this.reminder = 0);
    if (this.reminder > 0 && (this.reminder -= dt) <= 0) say('needGas');
    const { from, to } = AVENUE.station;
    if (this.tank.level >= WANTS_GAS) {
      this.hasSeenStation = false;
      if (!this.hasSetOut && !this.isOnDarkRoad && this.place.x < from - 12) this.setOut();
      return;
    }
    const isAtStation = Math.abs(this.place.x - (from + to) / 2) < (to - from) / 2 && this.place.z - this.garageZ < -AVENUE.road + 4 && this.place.z - this.garageZ > -AVENUE.station.back;
    if (isAtStation && !this.hasSeenStation) {
      this.hasSeenStation = true;
      say('station');
    }
  }

  /** Out of the city, with nothing ahead but the road: she turns the radio on. */
  private setOut() {
    this.hasSetOut = true;
    prepareRadio();
    say('longDrive');
    whenQuiet(turnRadioOn);
  }

  /** As it is drawn; nothing until it has arrived. */
  get drawn() {
    return this.model;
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
    // the fuel screen sits over the dials, turned to the driver's eyes
    const { panel } = this.tank;
    panel.position.set(0.36, 1.275, 0.48);
    panel.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(0.427, 1.586, -0.154), panel.position, UP));
    model.add(panel);
    // chrome and black paint show nothing without something to mirror
    model.traverse((node) => {
      const material = (node as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!material?.isMeshStandardMaterial) return;
      material.envMap = this.builder.scene.environment;
      material.envMapIntensity = material.metalness > 0.9 ? 0.6 : 0.35;
      if (material.name === 'Chrome') material.color.setScalar(0.42);
      if (WEATHERED.has(material.name)) weather(material, this.dirt);
    });
    for (const { node, steers } of this.tyres) if (!steers) keepOutOfTrunk(node, this.toCar, FLOOR - 0.03, INSIDE);
    // after the shine is put on the car, which is not for the things in it
    this.trunk.arrive(model);
    this.follow();
  }

  private setDoor(isOpen: boolean) {
    if (this.isOpen === isOpen) return;
    this.isOpen = isOpen;
    playCarDoor(isOpen);
  }

  private board() {
    if (this.speed !== 0 || this.isBlocked()) return;
    this.isLeaving = false;
    this.trunk.setOpen(false);
    this.setDoor(true);
    // long enough to get in
    this.shutting = 1;
  }

  private leave() {
    if (this.speed !== 0 || this.isOpen || this.isBlocked()) return;
    this.setDoor(true);
    this.standing = 0.35;
  }

  /** The door's own timing: she gets up once it is open, and it shuts behind her. */
  private swingDoor(dt: number) {
    if (this.standing > 0 && (this.standing -= dt) <= 0) {
      this.isLeaving = true;
      this.shutting = 1.1;
    }
    if (this.shutting <= 0 || (this.shutting -= dt) > 0) return;
    this.setDoor(false);
    if (this.isLeaving || this.hasExplained) return;
    this.hasExplained = true;
    const keys = matchMedia('(pointer: coarse)').matches ? 'Analógico esquerdo: dirigir · botão Frear' : 'W/S: acelerar e ré · A/D: virar · Espaço: frear · F: sair';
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
    // up at the cabin the porch and the deck are left to her feet
    if (isFootOnly(place.x, place.z)) return true;
    // above the floor and the low stops of the spaces
    const shape = new RAPIER.Cuboid(1.05, 0.7, 2.38);
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, heading);
    const at = { x: place.x, y: 1.05 + groundHeight(place.x, place.z), z: place.z };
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
    if (this.isHeld) return 0;
    const slow = (by: number) => (this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - by * dt));
    // pushing against the way it goes is braking; from a stop it is setting off
    if (brake || throttle * this.speed < 0) slow(BRAKES);
    else if (Math.abs(throttle) > 0.1) {
      const inside = this.isInGarage();
      const fastest = this.tank.isEmpty ? FASTEST_DRY : inside ? FASTEST_INSIDE : isDirt(this.place.z) ? FASTEST_ON_DIRT : FASTEST;
      // coming off the asphalt faster than the new ground allows, it loses speed and does not drop at once
      const most = inside ? fastest : Math.max(fastest, Math.abs(this.speed) - BRAKES * 0.4 * dt);
      this.speed = THREE.MathUtils.clamp(this.speed + throttle * (inside ? PULL_INSIDE : PULL) * dt, -Math.min(FASTEST_BACK, most), most);
    }
    else slow(ROLLING);
    const pace = Math.abs(this.speed);
    // back to straight quicker than it turns, the more so the faster she goes
    const isEasing = Math.abs(steer) < Math.abs(this.steering) || steer * this.steering < 0;
    const rate = isEasing ? 2.2 + Math.max(0, pace - 3) * 0.08 : 2.2 / (1 + Math.max(0, pace - 14) * 0.05);
    this.steering += THREE.MathUtils.clamp(steer - this.steering, -rate * dt, rate * dt);

    let turned = 0;
    // in strides short enough that nothing is passed through between one and the next
    const strides = Math.ceil((pace * dt) / STRIDE);
    for (let i = 0; i < strides && this.speed !== 0; i++) turned += this.roll(dt / strides);
    this.follow();
    return turned;
  }

  /** Rolls on for a moment, or stops at what is in the way. Returns by how much the car turned. */
  private roll(dt: number) {
    const pace = Math.abs(this.speed);
    // the car turns about its rear axle
    // the faster she goes, the less the same turn of the wheel does, or it would spin; past town speed less yet
    const lock = LOCK / (1 + Math.max(0, pace - 3) * 0.16) / (1 + Math.max(0, pace - 14) * 0.05);
    const turned = (-this.speed / AXLES) * Math.tan(this.steering * lock) * dt;
    const heading = this.heading + turned;
    const ahead = (angle: number) => new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const axle = this.place.clone().addScaledVector(ahead(this.heading), REAR_AXLE + this.offset.z);
    axle.addScaledVector(ahead(this.heading + turned / 2), this.speed * dt);
    const place = axle.addScaledVector(ahead(heading), -(REAR_AXLE + this.offset.z));
    const move = this.freeMove(place, heading);
    if (!move) {
      this.speed = 0;
      return 0;
    }
    // grazing something takes a little speed off
    if (move.heading !== heading || move.place !== place) this.speed *= Math.exp(-2 * dt);
    const by = move.heading - this.heading;
    this.place.copy(move.place);
    this.heading = move.heading;
    this.rolled += (this.speed * dt) / TYRE;
    this.gatherDirt(Math.abs(this.speed) * dt);
    this.tank.burn(Math.abs(this.speed) * dt);
    return by;
  }

  /** Puts the model, its moving parts and every spot where the car now is. */
  private follow() {
    const model = this.model!;
    // up the hill the nose comes up with the ground
    const [dx, dz] = [Math.sin(this.heading) * 1.6, Math.cos(this.heading) * 1.6];
    const [front, rear] = [groundHeight(this.place.x + dx, this.place.z + dz), groundHeight(this.place.x - dx, this.place.z - dz)];
    const rise = front - rear;
    // carried by its two axles: up a curb one goes first and then the other
    this.place.y = (front + rear) / 2;
    model.rotation.set(-Math.atan(rise / 3.2), this.heading, 0, 'YXZ');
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
    this.toCar.value.copy(model.matrixWorld).invert();

    const at = (point: THREE.Vector3, lx: number, ly: number, lz: number) => model.localToWorld(point.set(lx, ly, lz));
    // both just outside the car's solid box, or it would hide them
    at(this.handle, 1.2, 1.1, 0.1);
    at(this.edge, 1.7, 1.1, 0.45);
    at(this.doorway, 1.2, 1, 0.1);
    at(this.exit, 1.75, 0.75 - this.offset.y, 0.1);
    at(this.seat.position, 0.42, 0.91, -0.14);
    at(this.center, 0, 1.3, 0);
    this.trunk.follow(model, this.heading);
    this.seat.turn = this.heading;
    this.collider.setTranslation({ x: this.place.x, y: 1.05 + this.place.y, z: this.place.z });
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
