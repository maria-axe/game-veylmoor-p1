import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hearForest } from '../../../audio/forest-sounds';
import { say } from '../../../audio/voice';
import { talkAtStation } from '../../../story/conversation';
import { saveCheckpoint } from '../../../core/save';
import { fade } from '../../../ui/hud';
import type { Builder } from '../../shared/builder';
import { Location } from '../../shared/location';
import { groundHeight, HILL, setForest } from '../../shared/ground';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { CarolCar } from '../building/garage/carol-car';
import { CITY_END } from '../outside/avenue-bend';
import { buildCabin, CABIN_AT, inClearing, ROAD_END } from './cabin';
import { buildOldStation, type OldStation } from './old-station';
import { createForestSky } from './forest-sky';
import { sway, windTime } from './sway';
import { buildTrack } from './track';
import { board, paint } from '../outside/paint';
import { barrier, beside, ribbon, samplePath } from '../outside/road';

/** How far north of the city the forest is laid out, well out of its sight. */
const AWAY = 1500;
/** The road through it, as [x, at]: about a minute of driving. */
const PATH = samplePath([[0, 0], [-80, 0], [-170, -30], [-260, 10], [-350, 45], [-440, 0], [-530, -35], [-620, -10], [-710, 30], [-800, 5], [-880, 0], [-940, 0], [-1000, -12], [-1060, 22], [-1120, 8], [ROAD_END, 0], [-1240, 0], [-1320, -14], [-1420, 4]]);
/** The old gas station, on the north side near the end. */
const LOT = { from: -874, to: -830, near: -7, far: -30 };
/** The dirt road off to the left at the crossroads, up to the cabin. */
const TRACK = samplePath([[-1181, 3], [-1181, 24], [-1187, 35], [-1198, CABIN_AT], [-1225, CABIN_AT], [-1252, CABIN_AT]], 2);
const onTrack = (x: number, at: number) => TRACK.some((other) => Math.hypot(other.x - x, other.at - at) < 12);
const onRoad = (x: number, at: number) => PATH.some((other) => Math.hypot(other.x - x, other.at - at) < 8.4);
const inLot = (x: number, at: number) => x > LOT.from && x < LOT.to && at < -4 && at > LOT.far;


/** The dark road to nowhere: fog, pines on both sides and a lone gas station at the end. */
export class Forest extends Location {
  private group = new THREE.Group();
  private z: number;
  private stage: 'city' | 'leaving' | 'arriving' | 'road' = 'city';
  private timer = 0;
  private hasSeenStation = false;
  private station: OldStation;
  private cabin: ReturnType<typeof buildCabin>;
  /** True once the two have had their talk. */
  hasTalked = false;
  private hasStartedTalk = false;

  /** How the pumps out here stand. */
  get pumps() {
    return { isFuelPaid: this.station.isPaid, isCarAtPump: this.station.isCarAtPump() };
  }
  private hasCommented = false;

  constructor(builder: Builder, private streetZ: number, private car: CarolCar) {
    super(builder);
    this.z = streetZ - AWAY;
    setForest(this.z);
    builder.scene.add(this.group);
    this.buildRoad();
    this.plantTrees();
    this.station = this.buildStation();
    this.cabin = buildCabin(builder, this.group, this.z);
    this.interactables.push(this.cabin.door);
    this.group.add(this.sky.mesh);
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
    this.car.moveTo(ROAD_END + 12, this.z, -Math.PI / 2, 0);
  }

  /** True while she is out on the forest road. */
  private readonly sky = createForestSky();

  /** The colour of the fog, which the foot of the sky must match. */
  mist(color: THREE.Color) {
    this.sky.haze.copy(color);
  }

  isAt(viewer: THREE.Vector3) {
    return viewer.z < this.z + 400;
  }

  isAtStation(viewer: THREE.Vector3) {
    return this.isAt(viewer) && viewer.x < LOT.to + 25;
  }

  override update(dt: number, viewer: THREE.Vector3) {
    this.group.visible = this.isAt(viewer);
    // the woods: muffled by the car or the cabin walls, silent as the story goes black
    hearForest(!this.group.visible ? 0 : this.cabin.isInside ? 0.35 : this.car.state(viewer).isInCar ? 0.4 : 1);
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
    windTime.value += dt;
    this.sky.mesh.position.set(viewer.x, 0, viewer.z);
    this.station.update(dt, viewer);
    this.cabin.update(dt, viewer, this.car.state(viewer).isInCar);
    // back by the car, what has just happened sinks in
    if (this.hasTalked && !this.hasCommented && Math.hypot(viewer.x - this.car.position.x, viewer.z - this.car.position.z) < 5) {
      this.hasCommented = true;
      say('weird');
    }
    if (!this.hasSeenStation && viewer.x < LOT.to + 60) {
      this.hasSeenStation = true;
      say('oldStation');
    }
  }

  private buildRoad() {
    const { builder, group, z } = this;
    const earth = createMaterial({ color: 0x14170f, roughness: 1 });
    const dirt = createMaterial({ color: 0x2a241b, roughness: 1 });
    const asphalt = createPhotoMaterial('road', 1, 1, 0x4a4d52);
    asphalt.roughness = 0.85;
    const yellow = createMaterial({ color: 0xa8861c, roughness: 0.7 });
    const white = createMaterial({ color: 0x9a9b96, roughness: 0.7 });
    const flat = 40 - HILL.foot;
    builder.box([flat, 0.2, 260], earth, [40 - flat / 2, -0.14, z], group).castShadow = false;
    builder.solid([1320, 0.2, 260], [-620, -0.11, z]);
    // the hill: her feet and the wheels follow groundHeight, so it needs no collider
    const west = -1480;
    const hill = new THREE.PlaneGeometry(HILL.foot - west, 260, (HILL.foot - west) / 2, 130).rotateX(-Math.PI / 2).translate((HILL.foot + west) / 2, -0.04, z);
    const points = hill.attributes.position;
    for (let i = 0; i < points.count; i++) points.setY(i, points.getY(i) + groundHeight(points.getX(i), points.getZ(i)));
    hill.computeVertexNormals();
    builder.mesh(hill, earth, [0, 0, 0], group).castShadow = false;
    ribbon(PATH, -5, 5, -0.01, z, asphalt, group);
    ribbon(PATH, -7.5, -5, -0.02, z, dirt, group);
    ribbon(PATH, 5, 7.5, -0.02, z, dirt, group);
    ribbon(PATH, -0.07, 0.07, -0.003, z, yellow, group, 0.25, true);
    for (const side of [-1, 1]) ribbon(PATH, side * 4.6 - 0.06, side * 4.6 + 0.06, -0.003, z, white, group);
    barrier(builder, PATH, -8, 1.4, z, (point) => inLot(point.x, point.y));
    // open on the left where the dirt road leaves
    barrier(builder, PATH, 8, 1.4, z, (point) => point.x < -1175.5 && point.x > -1186.5);
    // far on in the fog the asphalt is closed
    builder.walls.delete(builder.solid([0.4, 1.4, 18], [-1418, 0.7, z + 4]).handle);
    this.buildCrossroads();
    builder.solid([1, 1.4, 18], [3, 0.7, z]);
    // little reflectors on posts show the way through the fog
    const posts = [
      ...PATH.filter((_, i) => i % 5 === 0).flatMap((sample) => [-6.4, 6.4].map((offset) => beside(sample, offset))),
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
    buildTrack(group, TRACK, z, builder.random, (x, at) => at > 14 && !inClearing(x, at) && !onRoad(x, at));
    for (const offset of [-5, 5]) barrier(builder, TRACK, offset, 1.4, z, (point) => point.y < 8, (x, at) => groundHeight(x, z + at));
    const pole = createMaterial({ color: 0x1d160f, roughness: 1 });
    builder.box([0.12, 2.9, 0.12], pole, [ROAD_END - 6.3, 1.45, z + 11], group);
    builder.box([0.22, 0.3, 0.22], createMaterial({ color: 0x201a10, emissive: 0xffb060, emissiveIntensity: 2.2 }), [ROAD_END - 6.3, 3, z + 11], group);
    builder.lights.add(0xffb060, 14, 16, [ROAD_END - 4.8, 2.9, z + 9.8]).fade = 10;
    // the sign at the mouth of the dirt road, turned to whoever comes along the asphalt
    const sign = builder.group([ROAD_END - 5.9, 0, z + 9.3], Math.PI / 2 - 0.25, group);
    builder.walls.delete(builder.solid([0.3, 1.4, 2.4], [ROAD_END - 5.9, 0.7, z + 9.3]).handle);
    for (const side of [-1.05, 1.05]) builder.box([0.14, 2.3, 0.14], pole, [side, 1.15, -0.12], sign);
    builder.box([2.5, 0.95, 0.08], pole, [0, 1.85, 0], sign);
    const words = board('VEYLMOOR CABIN\n\u2190  PRIVATE ROAD', 512, 192, '#5a3d22', '#f1e3c2');
    builder.mesh(new THREE.PlaneGeometry(2.38, 0.86), new THREE.MeshStandardMaterial({ map: words, emissive: 0xffffff, emissiveMap: words, emissiveIntensity: 0.18, roughness: 0.9 }), [0, 1.85, 0.05], sign);
  }

  /** Pines thick on both sides, and brush at their feet, in pieces along the road. */
  private plantTrees() {
    const { group, z } = this;
    const { random } = this.builder;
    const material = sway(new THREE.MeshLambertMaterial({ map: this.pine(), alphaTest: 0.5, side: THREE.DoubleSide }), 0.13, 'position.y / 9.0');
    // three boards crossed, standing on the ground
    const shape = mergeGeometries([0, 1, 2].map((i) => new THREE.PlaneGeometry(4.6, 9).translate(0, 4.5, 0).rotateY((i * Math.PI) / 3)));
    const item = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let start = 0; start < PATH.length - 1; start += 15) {
      const spots: [number, number, number][] = [];
      for (const sample of PATH.slice(start, start + 15)) {
        for (const side of [-1, 1]) {
          for (let k = 0; k < 8; k++) {
            const isBrush = k > 5;
            const offset = side * (isBrush ? 8.6 + random() * 5 : 10 + random() ** 1.3 * 34);
            const spot = beside(sample, offset);
            const [x, at] = [spot.x + (random() - 0.5) * 4, spot.y + (random() - 0.5) * 2];
            // never on the road, where it winds back, nor in the station's lot
            if (inLot(x, at) || inClearing(x, at) || onTrack(x, at) || onRoad(x, at)) continue;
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
      if (inClearing(x, at) || onTrack(x, at) || onRoad(x, at)) continue;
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

  private pine() {
    const { random } = this.builder;
    return paint(256, 512, (draw) => {
      draw.fillStyle = '#2a1e14';
      draw.fillRect(121, 60, 14, 452);
      for (let i = 0; i < 900; i++) {
        // boughs droop from the trunk, wider the lower they are
        const y = 14 + (random() ** 0.8) * 450;
        const reach = 8 + (y / 470) * 112 * (0.55 + random() * 0.45);
        const side = random() < 0.5 ? -1 : 1;
        draw.strokeStyle = `hsl(${105 + random() * 45}, ${22 + random() * 20}%, ${11 + random() * 17}%)`;
        draw.lineWidth = 3 + random() * 6;
        draw.beginPath();
        draw.moveTo(128, y - 12);
        draw.quadraticCurveTo(128 + side * reach * 0.5, y - 8, 128 + side * reach * random(), y + 8 + random() * 14);
        draw.stroke();
      }
    });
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
