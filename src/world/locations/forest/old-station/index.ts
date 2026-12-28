import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { attendantVoice, say } from '../../../../audio/voice';
import type { Interactable } from '../../../../core/interaction';
import { createIdleClip } from '../../../../player/carol-animation';
import { type MouthPlace, OtherMouth } from '../../../../player/other-mouth';
import type { Builder, Vec3 } from '../../../shared/builder';
import { createRandom } from '../../../shared/random';
import type { Customer } from '../../outside/gas-station';
import { paint } from '../../outside/paint';
import { GREY, Kit } from './kit';
import { createLettering } from './lettering';
import { createMaterials, type Materials } from './materials';
import { BULB } from './canopy';
import { furnishModels } from './models';
import { buildShell } from './shell';
import { buildRoadside, createTufts } from './roadside';
import { BACK, COUNTER_AT, DEEP, DOOR, FRONT, INSIDE, POLES, POSTS, PUMPS_AT, TALL, WIDE } from './size';
import { buildStore } from './store';
import { buildLitter, buildYard, CABINET, PUMP_LAMP, PUMPS } from './yard';

/** On the face of the man, as in his file. */
const HIS_MOUTH: MouthPlace = { lips: 0.7535, front: 0.1175, half: 0.03, chin: 0.702 };

export interface OldStation {
  /** Where one stands to talk across the counter. */
  readonly till: THREE.Vector3;
  readonly isPaid: boolean;
  /** The petrol has been paid for. */
  settle(): void;
  isCarAtPump(): boolean;
  pumpActions(car: Customer): Interactable[];
  update(dt: number, viewer: THREE.Vector3): void;
}

/**
 * The last station before the woods close in: a house of weathered boards under ragged shingles, a canopy
 * over two glass-headed pumps and next to nothing left for sale.
 */
export function buildOldStation(builder: Builder, parent: THREE.Object3D, middle: number, z: number): OldStation {
  const group = new THREE.Group();
  parent.add(group);
  /** Everything still, placed from the middle of the station. */
  const still = builder.group([middle, 0, z], 0, group);

  const look = createMaterials();
  const random = createRandom(173);
  const kit = new Kit(random);
  const letter = createLettering(random);
  buildShell(kit, look, letter);
  buildStore(kit, look, letter);
  buildYard(kit, look, letter);
  buildLitter(kit, look);
  buildRoadside(kit, look, letter);
  kit.build(still);
  builder.loading.push(furnishModels(still));
  buildGround(builder, still, middle, z, random);
  // in the forest's own places, so that the far ones can be thinned out
  parent.add(createTufts(random, middle, z));
  buildCollisions(builder, middle, z);

  const pumpSpots = PUMPS.map((dx) => new THREE.Vector3(middle + dx, 1.2, z + PUMPS_AT));

  // the bulb under the canopy and an oil lamp on the counter; the third is the one by the pump
  const porch = builder.lights.add(0xffa94a, 16, 14, [middle + BULB[0], BULB[1] - 0.09, z + BULB[2] + 0.1]);
  porch.fade = 8;
  const oil = builder.lights.add(0xffae5c, 9, 9.5, [middle - 1.05, 1.75, z + COUNTER_AT + 0.12]);
  oil.fade = 6;
  builder.lights.add(0xd8c890, 9, 11, [middle + PUMP_LAMP.x, PUMP_LAMP.y, z + PUMPS_AT]).fade = 8;

  const chair = buildChair(builder, group, look, random, middle, z);

  // the man behind the counter
  const clerk = builder.group([middle, 0, z + COUNTER_AT - 0.85], 0, group);
  clerk.userData.isDynamic = true;
  let standing: THREE.AnimationMixer | undefined;
  let mouth: OtherMouth | undefined;
  builder.loading.push(
    new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync('models/man/man.glb')
      .then((gltf) => {
        const skins: THREE.SkinnedMesh[] = [];
        gltf.scene.traverse((node) => {
          node.frustumCulled = false;
          if (node instanceof THREE.SkinnedMesh) skins.push(node);
        });
        standing = new THREE.AnimationMixer(gltf.scene);
        standing.clipAction(createIdleClip(gltf.scene)).play();
        mouth = new OtherMouth(gltf.scene, skins[0], HIS_MOUTH);
        clerk.add(gltf.scene);
      }),
  );

  let isPaid = false;
  let car: Customer | undefined;
  let time = 0;

  return {
    till: new THREE.Vector3(middle, 1.2, z + COUNTER_AT + 0.65),
    get isPaid() {
      return isPaid;
    },
    settle() {
      isPaid = true;
    },
    isCarAtPump: () => !!car && pumpSpots.some((spot) => car!.reaches(spot)),
    pumpActions(customer) {
      car = customer;
      return pumpSpots.map((position) => {
        // both faces, just outside what stops her walking through
        const faces = [-0.35, 0.35].map((side) => new THREE.Vector3(position.x, 1.2, position.z + side));
        return {
          position,
          points: () => faces,
          prompt: () => {
            if (!customer.reaches(position)) return 'Pare o carro ao lado da bomba';
            return customer.fuelling === 'wanted' ? 'Abastecer o carro' : customer.fuelling === 'full' ? 'Tanque cheio' : null;
          },
          use: () => {
            if (!customer.reaches(position) || customer.fuelling !== 'wanted') return;
            if (isPaid) customer.refuel();
            else say('payFirst');
          },
        };
      });
    },
    update(dt, viewer) {
      time += dt;
      if (car?.fuelling === 'full') isPaid = false;
      chair.rotation.x = Math.sin(time * 1.7) * 0.11;
      // the porch bulb is dying, and the flame on the counter is never still
      porch.intensity = Math.sin(time * 23) + Math.sin(time * 7.3) > 1.5 ? 3 : 16;
      look.bulb.emissiveIntensity = porch.intensity / 6.5;
      oil.intensity = 9 + Math.sin(time * 11) * 0.5 + Math.sin(time * 4.7) * 0.6;
      // he is heavy to draw, and nobody can make him out from far off
      clerk.visible = Math.abs(viewer.x - middle) < 80;
      if (!clerk.visible) return;
      standing?.update(dt);
      mouth?.update(dt, attendantVoice());
    },
  };
}

/** An empty rocking chair under the canopy, which has not stopped. */
function buildChair(builder: Builder, parent: THREE.Object3D, look: Materials, random: () => number, middle: number, z: number) {
  const chair = builder.group([middle - 3.1, 0.06, z + FRONT + 1.5], 0.25, parent);
  chair.userData.isDynamic = true;
  const kit = new Kit(random);
  const piece = (size: Vec3, [x, y, at]: Vec3, tilt = 0) => kit.board(look.wall, GREY, size, x, y, at, [tilt, 0, 0]);
  for (const x of [-0.17, 0, 0.17]) piece([0.16, 0.03, 0.48], [x, 0.45, 0]);
  for (const x of [-0.19, -0.065, 0.065, 0.19]) piece([0.08, 0.72, 0.022], [x, 0.84, -0.27], -0.08);
  piece([0.56, 0.08, 0.035], [0, 1.2, -0.3], -0.08);
  for (const x of [-0.26, 0.26]) {
    piece([0.05, 0.68, 0.05], [x, 0.35, 0.2]);
    piece([0.05, 0.86, 0.05], [x, 0.45, -0.24], -0.05);
    piece([0.07, 0.035, 0.54], [x, 0.69, -0.01]);
    // the rocker, in three lengths round a curve
    for (const [at, y, tilt] of [[-0.34, 0.06, 0.24], [0, 0.028, 0], [0.34, 0.06, -0.24]]) piece([0.05, 0.045, 0.36], [x, y, at], tilt);
  }
  kit.build(chair);
  return chair;
}

/** Trodden earth under it all. */
function buildGround(builder: Builder, still: THREE.Object3D, middle: number, z: number, random: () => number) {
  const picture = paint(256, 256, (draw) => {
    draw.fillStyle = '#342a1f';
    draw.fillRect(0, 0, 256, 256);
    for (const [colour, count, size] of [['#15100b', 500, 7], ['#5a4b35', 260, 4]] as const) {
      draw.fillStyle = colour;
      for (let i = 0; i < count; i++) {
        draw.globalAlpha = 0.1 + random() * 0.45;
        draw.beginPath();
        draw.ellipse(random() * 256, random() * 256, random() * size, random() * size * 0.6, random() * 3, 0, 7);
        draw.fill();
      }
    }
  });
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.repeat.set(10, 6);
  builder.box([44, 0.04, 23], new THREE.MeshStandardMaterial({ map: picture, roughness: 1 }), [0, -0.012, -18.5], still).castShadow = false;
  builder.solid([44, 0.2, 23], [middle, -0.11, z - 18.5]);
}

/** What she and the car cannot pass. */
function buildCollisions(builder: Builder, middle: number, z: number) {
  const block = (size: Vec3, x: number, at: number) => builder.walls.add(builder.solid(size, [middle + x, size[1] / 2, z + at]).handle);
  block([WIDE * 2, TALL, 0.2], 0, BACK);
  for (const side of [-WIDE, WIDE]) block([0.2, TALL, DEEP], side, INSIDE);
  for (const side of [-1, 1]) block([WIDE - DOOR, TALL, 0.2], side * (DOOR + (WIDE - DOOR) / 2), FRONT);
  for (const [x, at] of POSTS) block([0.42, 2.9, 0.42], x, at);
  for (const [x, at] of POLES) block([0.3, 3, 0.3], x, at);
  block([0.5, 0.9, 0.42], ...CABINET);
  block([4.3, 1.05, 0.9], 0, COUNTER_AT);
  // the shelves down the right wall
  block([0.5, 2.3, 3.2], WIDE - 0.3, INSIDE);
  // the stove and sacks, the bookshelf and the barrel
  block([1.8, 1, 1.3], -4.1, BACK + 0.75);
  block([1.4, 2.1, 0.6], 3.3, BACK + 0.4);
  block([0.6, 0.9, 0.6], WIDE - 0.55, FRONT - 0.6);
  for (const dx of PUMPS) block([0.55, 2.4, 0.45], dx, PUMPS_AT);
  block([3.2, 2, 4.6], 13, -20);
  for (const [x, at] of [[-6.4, -19.8], [-7.2, -20.4], [-6.6, -21.2], [6.5, -24]]) block([0.7, 0.95, 0.7], x, at);
  block([0.5, 3, 0.5], -12, -18);
}
