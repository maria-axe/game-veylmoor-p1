import * as THREE from 'three';
import { hearFoliage, indexFoliage } from '../../../audio/foliage-sounds';
import { hearForest } from '../../../audio/forest-sounds';
import { hearCreaks } from '../../../audio/indoor-sounds';
import { muffle, WALLS, within, type Room } from '../../../audio/indoors';
import { say } from '../../../audio/voice';
import { talkAtStation } from '../../../story/conversation';
import { saveCheckpoint } from '../../../core/save';
import { fade } from '../../../ui/hud';
import type { Builder } from '../../shared/builder';
import { Location } from '../../shared/location';
import { Undergrowth } from '../../shared/undergrowth';
import { floorHeight, groundHeight, HILL, setForest } from '../../shared/ground';
import { Surfaces } from '../../shared/surfaces';
import { createMaterial } from '../../shared/materials';
import type { CarolCar } from '../building/garage/carol-car';
import { CITY_END } from '../outside/avenue-bend';
import { buildCabin, cabinRoom, CABIN_AT, FRONT, inClearing, ROAD_END } from './cabin';
import { ashore, buildLake, isLake, shore } from './lake';
import { buildOldStation, type OldStation } from './old-station';
import * as SHACK from './old-station/size';
import { createForestSky } from './forest-sky';
import { windTime } from '../../shared/sway';
import { passage } from '../../shared/passage';
import { buildTrack } from './track';
import { createForestFloor, heightOn, mark, withSpill } from './forest-floor';
import { createFarPine } from './pines';
import { dressTrail } from './trail';
import { createAsphalt, createRoadPaint } from '../outside/asphalt';
import { board } from '../outside/paint';
import { barrier, beside, ribbon, samplePath } from '../outside/road';

/** How far north of the city the forest is laid out, well out of its sight. */
const AWAY = 1500;
/** The road through it, as [x, at]: about a minute of driving. */
const PATH = samplePath([[0, 0], [-80, 0], [-170, -30], [-260, 10], [-350, 45], [-440, 0], [-530, -35], [-620, -10], [-710, 30], [-800, 5], [-880, 0], [-940, 0], [-1000, -12], [-1060, 22], [-1120, 8], [ROAD_END, 0], [-1240, 0], [-1320, -14], [-1420, 4]]);
/** Half the width of its asphalt. */
const EDGE = 6.5;
/** The old gas station, on the north side near the end. */
const LOT = { from: -874, to: -830, near: -7, far: -30 };
/** The dirt road off to the left at the crossroads, up to the cabin. */
const TRACK = samplePath([
  [-1181, 3], [-1181, 24], [-1187, 35], [-1198, 40], [-1225, 40],
  // winding down through the old woods
  [-1256, 42], [-1284, 52], [-1298, 72], [-1304, 94],
  // then round the north shore of the lake, keeping the water on the left
  ...[-68, -82, -96, -110, -124, -138, -150].map((degrees) => shore(THREE.MathUtils.degToRad(degrees), 11)),
  // and in beside the house
  [FRONT + 5, CABIN_AT - 20], [FRONT + 1, CABIN_AT - 9],
], 2);
const onTrack = (x: number, at: number, within = 12) => TRACK.some((other) => Math.hypot(other.x - x, other.at - at) < within);
const onRoad = (x: number, at: number) => PATH.some((other) => Math.hypot(other.x - x, other.at - at) < EDGE + 3.4);
const inLot = (x: number, at: number) => x > LOT.from && x < LOT.to && at < -4 && at > LOT.far;


/** The dark road to nowhere: fog, pines on both sides and a lone gas station at the end. */
export class Forest extends Location {
  private group = new THREE.Group();
  /** All of it but the cabin and what she leaves about: nothing of it shows from behind a shut door. */
  private outdoors = new THREE.Group();
  private undergrowth?: Undergrowth;
  private z: number;
  private stage: 'city' | 'leaving' | 'arriving' | 'road' = 'city';
  private timer = 0;
  private hasSeenStation = false;
  private station: OldStation;
  /** The buildings the woods are heard from inside, and what of them comes in. */
  private rooms: Room[];
  private heard = { level: 1, cutoff: 20000 };
  private cabin: ReturnType<typeof buildCabin>;
  /** True once the two have had their talk. */
  hasTalked = false;
  private hasStartedTalk = false;

  /** How the pumps out here stand. */
  get pumps() {
    return { isFuelPaid: this.station.isPaid, isCarAtPump: this.station.isCarAtPump() };
  }
  private hasCommented = false;
  private pineShape!: THREE.BufferGeometry;
  private pineLook!: THREE.Material;
  private water!: THREE.Object3D;
  /** How high the ground of the woods is drawn at a spot of the world. */
  private surface!: (x: number, z: number) => number;

  constructor(builder: Builder, private streetZ: number, private car: CarolCar) {
    super(builder);
    this.z = streetZ - AWAY;
    setForest(this.z);
    builder.scene.add(this.group);
    this.buildRoad();
    this.plantTrees();
    this.plantShores();
    dressTrail(builder, this.group, TRACK, this.z, (x, at) => at > 14 && !isLake(x, at, 3) && !inClearing(x, at) && !onRoad(x, at) && !onTrack(x, at, 3.7), this.surface);
    this.water = buildLake(builder, this.group, this.z, this.sky.haze, this.sky.starlight);
    this.station = this.buildStation();
    const middle = (LOT.from + LOT.to) / 2;
    const shack: Room = { x: [middle - SHACK.WIDE, middle + SHACK.WIDE], z: [this.z + SHACK.BACK, this.z + SHACK.FRONT], walls: WALLS.boards, door: [middle, this.z + SHACK.FRONT] };
    this.rooms = [cabinRoom(this.z), shack];
    this.cabin = buildCabin(builder, this.group, this.z, car.trunk.luggage, (x, at) => isLake(x, at, 4) || TRACK.some((other) => Math.hypot(other.x - x, other.at - at) < 6.5));
    this.interactables.push(...this.cabin.interactables);
    this.group.add(this.sky.mesh);
  }

  /** Once all of it has arrived: learns the shapes about the cabin, so that her suitcases can stand on them. */
  settle() {
    const surfaces = new Surfaces(
      (x, z, from) => floorHeight(x, z, from - 0.4),
      // from the bank out there is only the deck to stand on
      (x, z) => floorHeight(x, z, HILL.height) > groundHeight(x, z) || !isLake(x, z - this.z),
    );
    const middle = new THREE.Vector3(FRONT + 12, HILL.height + 4, this.z + CABIN_AT);
    this.water.removeFromParent();
    surfaces.learn(this.group, new THREE.Box3().setFromCenterAndSize(middle, new THREE.Vector3(60, 12, 44)));
    this.group.add(this.water);
    const { luggage } = this.car.trunk;
    luggage.isInTheWay = (at) => this.cabin.isInTheWay(at) || this.car.isOver(at);
    luggage.settleIn(surfaces, this.group);
    this.cabin.settle();
    // while every tuft is still in one piece
    indexFoliage(this.group);
    this.undergrowth = new Undergrowth(this.group);
    // added in one go, before the suitcases can be put down here
    this.outdoors.add(...this.group.children.filter((child) => child !== this.cabin.group && !child.userData.isRoaming));
    this.group.add(this.outdoors);
  }

  /** Leaves out what the walls of the cabin hide. Call once the camera is in place. */
  cull(camera: THREE.PerspectiveCamera) {
    if (this.group.visible) this.outdoors.visible = this.cabin.look(camera).isOutsideSeen;
  }

  /** True while the woods are only dreamt of: nothing of the story happens in them. */
  isDream = false;

  /** The cabin as she dreams of it, its door open so far (0 to 1); null when she wakes. */
  dream(door: number | null) {
    this.isDream = this.sky.isGloomy = door !== null;
    this.cabin.dream = door;
    return this.cabin.doorstep;
  }

  /** How far she is with the fire in the cabin. */
  get firewood() {
    return this.cabin.firewood;
  }

  /** How much of the light of the night is kept from her, from 0 to 1: under the trees by the cabin, and more inside. */
  gloom(viewer: THREE.Vector3) {
    if (!this.isAt(viewer)) return 0;
    if (this.cabin.isInside) return 1;
    return 0.45 * THREE.MathUtils.smoothstep(-viewer.x, -FRONT - 60, -FRONT - 12);
  }

  /** What there is for her in the back of the car. */
  get things() {
    const { hasFlashlight, luggage } = this.car.trunk;
    return { isFlashlightLeft: hasFlashlight, suitcases: luggage.state };
  }

  isAtCabin(viewer: THREE.Vector3) {
    return this.isAt(viewer) && this.cabin.isAt(viewer);
  }

  /** Takes the story up on this road, at its start, at the station or where it ends. */
  resume(from: 'road' | 'station' | 'cabin') {
    this.stage = 'road';
    if (from === 'road') return this.car.moveTo(-8, this.z, -Math.PI / 2, 0);
    // both of these are saved after the talk: it is not had again, and she keeps the key
    this.hasSeenStation = this.hasTalked = this.hasStartedTalk = this.hasCommented = true;
    if (from === 'station') {
      this.station.settle();
      return this.car.moveTo(-850, this.z - 9, -Math.PI / 2, 0);
    }
    // while developing, ?start=cabin&parked skips the drive to the door
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('parked')) return this.car.moveTo(-1464, -1440, -Math.PI / 2, 0);
    this.car.moveTo(ROAD_END + 12, this.z, -Math.PI / 2, 0);
  }

  private readonly sky = createForestSky();

  /** The colour of the fog, which the foot of the sky must match. */
  mist(color: THREE.Color) {
    this.sky.haze.copy(color);
  }

  isAt(viewer: THREE.Vector3) {
    return viewer.z < this.z + 400;
  }

  /** Round the lake and in the yard before the house. */
  isByCabin(viewer: THREE.Vector3) {
    return this.isAt(viewer) && viewer.x < FRONT + 34 && Math.abs(viewer.z - this.z - CABIN_AT) < 24;
  }

  isAtStation(viewer: THREE.Vector3) {
    return this.isAt(viewer) && viewer.x < LOT.to + 25;
  }

  override update(dt: number, viewer: THREE.Vector3) {
    this.group.visible = this.isAt(viewer);
    // the woods: muffled by the car or by walls; in the cabin, with the gramophone playing, only it and the
    // fire are heard
    const { isInside, isMusicOn } = this.cabin;
    // the film brings the night of the dream itself
    const isSilent = !this.group.visible || this.isDream || (isInside && isMusicOn);
    hearForest(isSilent ? 0 : this.car.state(viewer).isInCar ? 0.4 : 1, muffle(this.rooms, viewer, this.heard));
    // the second of the rooms is the shack of the old station
    hearCreaks(dt, this.group.visible && !this.isDream && within(this.rooms[1], viewer) > 0.9);
    this.timer += dt;
    if (this.stage === 'city') {
      const place = this.car.position;
      if (place.x < CITY_END && Math.abs(place.z - this.streetZ) < 120 && this.car.state(viewer).isInCar) {
        this.stage = 'leaving';
        this.timer = 0;
        fade(true);
      }
    } else if (this.stage === 'leaving' && this.timer > 1.8) {
      this.car.moveTo(-8, this.z, -Math.PI / 2);
      this.car.isHeld = true;
      this.stage = 'arriving';
      this.timer = 0;
    } else if (this.stage === 'arriving' && this.timer > 2) {
      this.stage = 'road';
      this.car.isHeld = false;
      fade(false);
      say('fog');
      saveCheckpoint('road');
    }
    if (!this.group.visible) return;
    // from the asphalt it is lost behind the woods, and need not mirror them
    this.water.visible = viewer.x < HILL.foot || viewer.z > this.z + 30;
    windTime.value += dt;
    const { isInCar } = this.car.state(viewer);
    passage.update(dt, viewer, isInCar);
    hearFoliage(dt, viewer, !isInCar && !isInside);
    this.undergrowth?.update(viewer);
    this.sky.mesh.position.set(viewer.x, 0, viewer.z);
    this.station.update(dt, viewer);
    this.cabin.update(dt, viewer);
    this.car.trunk.luggage.update(dt, viewer);
    this.car.trunk.isOffered = this.isAtCabin(this.car.position as THREE.Vector3);
    const { firewood } = this.cabin;
    this.car.trunk.isTimeForLuggage = firewood.isLit;
    this.car.trunk.flashlight.canBePutAway = firewood.laid >= firewood.needed;
    // back by the car, what has just happened sinks in
    if (this.hasTalked && !this.hasCommented && Math.hypot(viewer.x - this.car.position.x, viewer.z - this.car.position.z) < 5) {
      this.hasCommented = true;
      say('weird');
    }
    if (!this.isDream && !this.hasSeenStation && viewer.x < LOT.to + 60) {
      this.hasSeenStation = true;
      say('oldStation');
    }
  }

  private buildRoad() {
    const { builder, group, z } = this;
    const ground = createForestFloor();
    const asphalt = createAsphalt();
    const yellow = createRoadPaint(0xa8861c);
    const white = createRoadPaint(0x9a9b96);
    const flat = 40 - HILL.foot;
    builder.box([flat, 0.2, 260], ground, [40 - flat / 2, -0.14, z], group).castShadow = false;
    builder.solid([1660, 0.2, 690], [-790, -0.11, z + 215]);
    // the hill: her feet and the wheels follow groundHeight, so it needs no collider
    // far enough west and south to hold the lake and the woods round it
    const west = -1610;
    const hill = new THREE.PlaneGeometry(HILL.foot - west, 690, (HILL.foot - west) / 4, 230).rotateX(-Math.PI / 2).translate((HILL.foot + west) / 2, -0.04, z + 215);
    const points = hill.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setY(i, points.getY(i) + groundHeight(points.getX(i), points.getZ(i)));
    }
    hill.computeVertexNormals();
    // what she sees underfoot: the hill, or round the cabin the finer floor laid over it
    const onHill = heightOn(hill);
    this.surface = (x, at) => (x < FRONT + 24 && Math.abs(at - z - CABIN_AT) < 29 ? Math.max(onHill(x, at), groundHeight(x, at) + 0.004) : onHill(x, at));
    // litter spilt over both edges of the dirt road, as far as the clearing
    const spill = [-1, 1].map((side) =>
      TRACK.filter((sample) => sample.at >= 14 && !inClearing(sample.x, sample.at)).map((sample): [THREE.Vector2, THREE.Vector2] => [beside(sample, side * 3.5), beside(sample, side * 4.45)]),
    );
    builder.mesh(withSpill(hill, spill, z), ground, [0, 0, 0], group).castShadow = false;
    ribbon(PATH, -EDGE, EDGE, -0.01, z, asphalt, group);
    // the verges: worn to earth by the asphalt, the litter creeping back over them
    for (const [from, to, atRoad] of [[-EDGE - 2.5, -EDGE, 1], [EDGE, EDGE + 2.5, 0]] as const) {
      const before = group.children.length;
      ribbon(PATH, from, to, -0.02, z, ground, group);
      // the points of a ribbon come in pairs: one at from, one at to
      for (const piece of group.children.slice(before)) mark((piece as THREE.Mesh).geometry, 'bare', (i) => (i % 2 === atRoad ? 1 : 0));
    }
    ribbon(PATH, -0.07, 0.07, -0.003, z, yellow, group, 0.25, true);
    for (const side of [-1, 1]) ribbon(PATH, side * (EDGE - 0.4) - 0.06, side * (EDGE - 0.4) + 0.06, -0.003, z, white, group);
    barrier(builder, PATH, -EDGE - 3, 1.4, z, (point) => inLot(point.x, point.y));
    // open on the left where the dirt road leaves
    barrier(builder, PATH, EDGE + 3, 1.4, z, (point) => point.x < -1175.5 && point.x > -1186.5);
    // far on in the fog the asphalt is closed
    builder.walls.delete(builder.solid([0.4, 1.4, 21], [-1418, 0.7, z + 4]).handle);
    this.buildCrossroads();
    builder.solid([1, 1.4, 21], [3, 0.7, z]);
    // little reflectors on posts show the way through the fog
    const posts = [
      ...PATH.filter((_, i) => i % 5 === 0).flatMap((sample) => [-EDGE - 1.4, EDGE + 1.4].map((offset) => beside(sample, offset))),
    ];
    const stake = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.8, 0.09), createMaterial({ color: 0x6b6b66 }), posts.length);
    const eye = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), createMaterial({ color: 0x331a05, emissive: 0xff8a1a, emissiveIntensity: 1.6 }), posts.length);
    const item = new THREE.Object3D();
    posts.forEach((spot, i) => {
      for (const [mesh, y] of [[stake, 0.4], [eye, 0.72]] as const) {
        item.position.set(spot.x, y + groundHeight(spot.x, z + spot.y), z + spot.y);
        item.updateMatrix();
        mesh.setMatrixAt(i, item.matrix);
      }
    });
    group.add(stake, eye);
  }

  /** The road carries on into the fog; a dirt one climbs away to the left, lit at its corner. */
  private buildCrossroads() {
    const { builder, group, z } = this;
    buildTrack(group, TRACK, z, builder.random, (x, at) => at > 14 && !inClearing(x, at) && !onRoad(x, at) && !isLake(x, at, 5) && !onTrack(x, at, 7), inClearing);
    for (const offset of [-5, 5]) barrier(builder, TRACK, offset, 1.4, z, (point) => point.y < EDGE + 3 || inClearing(point.x, point.y), (x, at) => groundHeight(x, z + at));
    const pole = createMaterial({ color: 0x1d160f, roughness: 1 });
    builder.box([0.12, 2.9, 0.12], pole, [ROAD_END - 6.3, 1.45, z + 12.2], group);
    builder.box([0.22, 0.3, 0.22], createMaterial({ color: 0x201a10, emissive: 0xffb060, emissiveIntensity: 2.2 }), [ROAD_END - 6.3, 3, z + 12.2], group);
    builder.lights.add(0xffb060, 14, 16, [ROAD_END - 4.8, 2.9, z + 11]).fade = 10;
    // the sign at the mouth of the dirt road, turned to whoever comes along the asphalt
    const sign = builder.group([ROAD_END - 5.9, 0, z + 10.6], Math.PI / 2 - 0.25, group);
    builder.walls.delete(builder.solid([0.3, 1.4, 2.4], [ROAD_END - 5.9, 0.7, z + 10.6]).handle);
    for (const side of [-1.05, 1.05]) builder.box([0.14, 2.3, 0.14], pole, [side, 1.15, -0.12], sign);
    builder.box([2.5, 0.95, 0.08], pole, [0, 1.85, 0], sign);
    const words = board('VEYLMOOR CABIN\n\u2190  PRIVATE ROAD', 512, 192, '#5a3d22', '#f1e3c2');
    builder.mesh(new THREE.PlaneGeometry(2.38, 0.86), new THREE.MeshStandardMaterial({ map: words, emissive: 0xffffff, emissiveMap: words, emissiveIntensity: 0.18, roughness: 0.9 }), [0, 1.85, 0.05], sign);
  }

  /** Pines thick on both sides, and brush at their feet, in pieces along the road. */
  private plantTrees() {
    const { group, z } = this;
    const { random } = this.builder;
    const { shape, material } = createFarPine();
    [this.pineShape, this.pineLook] = [shape, material];
    const item = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let start = 0; start < PATH.length - 1; start += 15) {
      const spots: [number, number, number][] = [];
      for (const sample of PATH.slice(start, start + 15)) {
        for (const side of [-1, 1]) {
          for (let k = 0; k < 8; k++) {
            const isBrush = k > 5;
            const offset = side * (isBrush ? EDGE + 3.6 + random() * 5 : EDGE + 5 + random() ** 1.3 * 34);
            const spot = beside(sample, offset);
            const [x, at] = [spot.x + (random() - 0.5) * 4, spot.y + (random() - 0.5) * 2];
            // never on the road, where it winds back, nor in the station's lot
            if (inLot(x, at) || inClearing(x, at) || onTrack(x, at) || onRoad(x, at) || isLake(x, at, 6)) continue;
            spots.push([x, at, isBrush ? 0.16 + random() * 0.12 : 0.7 + random() * 0.8]);
          }
        }
      }
      const trees = new THREE.InstancedMesh(shape, material, spots.length);
      spots.forEach(([x, at, size], i) => {
        item.position.set(x, groundHeight(x, z + at) - 0.1, z + at);
        item.rotation.y = random() * Math.PI;
        item.scale.set(size * (size < 0.4 ? 2 : 1), size, size * (size < 0.4 ? 2 : 1));
        item.updateMatrix();
        trees.setMatrixAt(i, item.matrix);
        trees.setColorAt(i, tint.setScalar(0.55 + random() * 0.45));
      });
      group.add(trees);
    }
    const beyond: [number, number, number][] = [];
    for (let i = 0; i < 1100; i++) {
      const [x, at] = [ROAD_END + 6 - random() * 140, -40 + random() * 125];
      if (inClearing(x, at) || onTrack(x, at) || onRoad(x, at) || isLake(x, at, 6)) continue;
      beyond.push([x, at, 0.6 + random() * 0.8]);
    }
    const woods = new THREE.InstancedMesh(shape, material, beyond.length);
    beyond.forEach(([x, at, size], i) => {
      item.position.set(x, groundHeight(x, z + at) - 0.1, z + at);
      item.rotation.y = random() * Math.PI;
      item.scale.setScalar(size);
      item.updateMatrix();
      woods.setMatrixAt(i, item.matrix);
      woods.setColorAt(i, tint.setScalar(0.5 + random() * 0.4));
    });
    group.add(woods);
  }

  /**
   * The woods that close the lake all round, thickest at the water so that they stand against
   * the sky across it. In eight pieces, so that those behind her are left out.
   */
  private plantShores() {
    const { group, z } = this;
    const { random } = this.builder;
    const item = new THREE.Object3D();
    const tint = new THREE.Color();
    const plant = (candidates: [number, number][]) => {
      const spots = candidates
        .filter(([x, at]) => !(at < 14 || inClearing(x, at) || onTrack(x, at, 9) || onRoad(x, at) || isLake(x, at, 4)))
        .map(([x, at]) => [x, at, 0.65 + random() * 0.85] as const);
      const trees = new THREE.InstancedMesh(this.pineShape, this.pineLook, spots.length);
      spots.forEach(([x, at, size], i) => {
        // far to the north-east the ground drops away under the water: those stand at its height
        item.position.set(x, (at > 100 ? HILL.height : groundHeight(x, z + at)) - 0.1, z + at);
        item.rotation.y = random() * Math.PI;
        item.scale.setScalar(size);
        item.updateMatrix();
        trees.setMatrixAt(i, item.matrix);
        trees.setColorAt(i, tint.setScalar(0.5 + random() * 0.45));
      });
      group.add(trees);
    };
    for (let piece = 0; piece < 8; piece++) {
      plant(Array.from({ length: 420 }, () => ashore((piece + random()) / 8, 5 + random() ** 1.5 * 45)));
    }
    // and deep on both sides of the trail, so that no bare ground shows from it
    for (let start = 0; start < TRACK.length; start += 24) {
      plant(
        TRACK.slice(start, start + 24).flatMap((sample) =>
          [-1, 1].flatMap((side) =>
            Array.from({ length: 4 }, (): [number, number] => {
              const spot = beside(sample, side * (12 + random() * 34));
              return [spot.x + (random() - 0.5) * 3, spot.y + (random() - 0.5) * 3];
            }),
          ),
        ),
      );
    }
  }

  /** A shack of a station, alone among the pines, with the man who knows her name. */
  private buildStation() {
    const station = buildOldStation(this.builder, this.group, (LOT.from + LOT.to) / 2, this.z);
    this.interactables.push({
      position: station.till,
      prompt: () => (this.hasStartedTalk ? null : 'Falar com o atendente'),
      use: () => {
        this.hasStartedTalk = true;
        talkAtStation(() => {
          this.hasTalked = true;
          station.settle();
          saveCheckpoint('station');
        });
      },
    });
    this.interactables.push(...station.pumpActions(this.car));
    return station;
  }
}
