import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { say } from '../../../audio/voice';
import { talkAtStation } from '../../../story/conversation';
import { fade } from '../../../ui/hud';
import type { Builder } from '../../shared/builder';
import { Location } from '../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { CarolCar } from '../building/garage/carol-car';
import { CITY_END } from '../outside/avenue-bend';
import { buildOldStation, type OldStation } from './old-station';
import { paint } from '../outside/paint';
import { barrier, beside, ribbon, samplePath } from '../outside/road';

/** How far north of the city the forest is laid out, well out of its sight. */
const AWAY = 1500;
/** The road through it, as [x, at]: about a minute of driving. */
const PATH = samplePath([[0, 0], [-80, 0], [-170, -30], [-260, 10], [-350, 45], [-440, 0], [-530, -35], [-620, -10], [-710, 30], [-800, 5], [-880, 0], [-940, 0]]);
/** The old gas station, on the north side near the end. */
const LOT = { from: -874, to: -830, near: -7, far: -30 };
const inLot = (x: number, at: number) => x > LOT.from && x < LOT.to && at < -4 && at > LOT.far;


/** The dark road to nowhere: fog, pines on both sides and a lone gas station at the end. */
export class Forest extends Location {
  private group = new THREE.Group();
  private z: number;
  private stage: 'city' | 'leaving' | 'arriving' | 'road' = 'city';
  private timer = 0;
  private hasSeenStation = false;
  private station: OldStation;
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
    builder.scene.add(this.group);
    this.buildRoad();
    this.plantTrees();
    this.station = this.buildStation();
  }

  /** True while she is out on the forest road. */
  isAt(viewer: THREE.Vector3) {
    return viewer.z < this.z + 400;
  }

  isAtStation(viewer: THREE.Vector3) {
    return this.isAt(viewer) && viewer.x < LOT.to + 25;
  }

  override update(dt: number, viewer: THREE.Vector3) {
    this.group.visible = this.isAt(viewer);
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
    }
    if (!this.group.visible) return;
    this.station.update(dt, viewer);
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
    builder.box([1020, 0.2, 260], earth, [-470, -0.14, z], group).castShadow = false;
    builder.solid([1020, 0.2, 260], [-470, -0.11, z]);
    ribbon(PATH, -5, 5, -0.01, z, asphalt, group);
    ribbon(PATH, -7.5, -5, -0.02, z, dirt, group);
    ribbon(PATH, 5, 7.5, -0.02, z, dirt, group);
    ribbon(PATH, -0.07, 0.07, -0.003, z, yellow, group, 0.25, true);
    for (const side of [-1, 1]) ribbon(PATH, side * 4.6 - 0.06, side * 4.6 + 0.06, -0.003, z, white, group);
    barrier(builder, PATH, -8, 1.4, z, (point) => inLot(point.x, point.y));
    barrier(builder, PATH, 8, 1.4, z);
    builder.solid([1, 1.4, 18], [3, 0.7, z]);
    builder.solid([1, 1.4, 18], [-941, 0.7, z]);
    // little reflectors on posts show the way through the fog
    const posts = PATH.filter((_, i) => i % 5 === 0).flatMap((sample) => [-6.4, 6.4].map((offset) => beside(sample, offset)));
    const stake = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.8, 0.09), createMaterial({ color: 0x6b6b66 }), posts.length);
    const eye = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), createMaterial({ color: 0x331a05, emissive: 0xff8a1a, emissiveIntensity: 1.6 }), posts.length);
    const item = new THREE.Object3D();
    posts.forEach((spot, i) => {
      for (const [mesh, y] of [[stake, 0.4], [eye, 0.72]] as const) {
        item.position.set(spot.x, y, z + spot.y);
        item.updateMatrix();
        mesh.setMatrixAt(i, item.matrix);
      }
    });
    group.add(stake, eye);
  }

  /** Pines thick on both sides, and brush at their feet, in pieces along the road. */
  private plantTrees() {
    const { group, z } = this;
    const { random } = this.builder;
    const material = new THREE.MeshLambertMaterial({ map: this.pine(), alphaTest: 0.5, side: THREE.DoubleSide });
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
            if (inLot(x, at) || PATH.some((other) => Math.hypot(other.x - x, other.at - at) < 8.4)) continue;
            spots.push([x, at, isBrush ? 0.16 + random() * 0.12 : 0.7 + random() * 0.8]);
          }
        }
      }
      const trees = new THREE.InstancedMesh(shape, material, spots.length);
      spots.forEach(([x, at, size], i) => {
        item.position.set(x, -0.1, z + at);
        item.rotation.y = random() * Math.PI;
        item.scale.set(size * (size < 0.4 ? 2 : 1), size, size * (size < 0.4 ? 2 : 1));
        item.updateMatrix();
        trees.setMatrixAt(i, item.matrix);
        trees.setColorAt(i, tint.setScalar(0.55 + random() * 0.45));
      });
      group.add(trees);
    }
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
        });
      },
    });
    this.interactables.push(...station.pumpActions(this.car));
    return station;
  }
}
