import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { say } from '../../../audio/voice';
import type { Interactable } from '../../../core/interaction';
import { CarolAnimation } from '../../../player/carol-animation';
import type { Builder, Vec3 } from '../../shared/builder';
import { createMaterial } from '../../shared/materials';
import { mergeStatic } from '../../shared/merge-static';
import type { Customer } from '../outside/gas-station';
import { paint } from '../outside/paint';

/** Half the shack's width, how deep it is, its height, and half the doorway. */
const WIDE = 5;
const DEEP = 7;
const TALL = 3.2;
const DOOR = 0.9;
/** Metres from the middle of the road: the pumps and the front wall. */
const PUMPS_AT = -11;
const FRONT = -19;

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
 * The last station before the woods close in: a leaning shack of grey boards under rusty tin,
 * two round-topped pumps, and far too many things hung up to dry.
 */
export function buildOldStation(builder: Builder, parent: THREE.Object3D, middle: number, z: number): OldStation {
  const { random } = builder;
  const group = new THREE.Group();
  parent.add(group);

  const textured = (texture: THREE.Texture, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ map: texture, roughness, metalness });
  /** Smears and speckles over whatever was painted before. */
  const grime = (draw: CanvasRenderingContext2D, w: number, h: number, colour: string, count: number, size: number) => {
    draw.fillStyle = colour;
    for (let i = 0; i < count; i++) {
      draw.globalAlpha = 0.1 + random() * 0.45;
      draw.beginPath();
      draw.ellipse(random() * w, random() * h, random() * size, random() * size * 0.6, random() * 3, 0, 7);
      draw.fill();
    }
    draw.globalAlpha = 1;
  };
  const planks = textured(
    paint(256, 256, (draw) => {
      for (let x = 0; x < 256; x += 32) {
        const tone = 52 + random() * 34;
        draw.fillStyle = `rgb(${tone + 8}, ${tone}, ${tone - 10})`;
        draw.fillRect(x, 0, 32, 256);
        draw.fillStyle = '#100c09';
        draw.fillRect(x, 0, 3, 256);
        draw.fillRect(x, random() * 250, 32, 2);
      }
      grime(draw, 256, 256, '#14100b', 420, 6);
    }),
  );
  const tin = textured(
    paint(256, 256, (draw) => {
      for (let x = 0; x < 256; x += 16) {
        draw.fillStyle = x % 32 ? '#57544e' : '#3c3a36';
        draw.fillRect(x, 0, 16, 256);
      }
      grime(draw, 256, 256, '#7a3512', 220, 26);
    }),
    0.55,
    0.5,
  );
  const dirt = textured(
    paint(256, 256, (draw) => {
      draw.fillStyle = '#342a1f';
      draw.fillRect(0, 0, 256, 256);
      grime(draw, 256, 256, '#15100b', 500, 7);
      grime(draw, 256, 256, '#5a4b35', 260, 4);
    }),
    1,
  );
  const rust = createMaterial({ color: 0x5c2c14, roughness: 0.7, metalness: 0.5 });
  const iron = createMaterial({ color: 0x1c1a19, roughness: 0.5, metalness: 0.7 });
  const bone = createMaterial({ color: 0xc9bd9c, roughness: 0.75 });
  const meat = createMaterial({ color: 0x4a0d0a, roughness: 0.35 });
  const old = createMaterial({ color: 0x8c2418, roughness: 0.6, metalness: 0.3 });
  const cream = createMaterial({ color: 0xb6a97f, roughness: 0.65, metalness: 0.2 });
  const rubber = createMaterial({ color: 0x0c0c0c, roughness: 0.95 });
  const bulb = createMaterial({ color: 0x201a10, emissive: 0xffb257, emissiveIntensity: 2.4 });

  const box = (size: Vec3, material: THREE.Material, x: number, y: number, at: number, host: THREE.Object3D = group) => {
    const mesh = builder.box(size, material, [x, y, z + at], host);
    mesh.castShadow = false;
    return mesh;
  };
  const rod = (radius: number, length: number, material: THREE.Material, x: number, y: number, at: number, host: THREE.Object3D = group) => {
    const mesh = builder.mesh(new THREE.CylinderGeometry(radius, radius, length, 8), material, [x, y, z + at], host);
    mesh.castShadow = false;
    return mesh;
  };
  const block = (size: Vec3, x: number, at: number) => builder.walls.add(builder.solid(size, [x, size[1] / 2, z + at]).handle);
  /** Words daubed by hand, the paint running. */
  const daub = (text: string, w: number, h: number, x: number, y: number, at: number, ground: string | null, ink = '#8d130c', turn = 0) => {
    const texture = paint(Math.round(w * 160), Math.round(h * 160), (draw) => {
      const [width, height] = [draw.canvas.width, draw.canvas.height];
      if (ground) {
        draw.fillStyle = ground;
        draw.fillRect(0, 0, width, height);
        grime(draw, width, height, '#5b2a10', 60, 18);
      }
      const rows = text.split('\n');
      draw.fillStyle = ink;
      draw.textAlign = 'center';
      draw.textBaseline = 'middle';
      rows.forEach((row, i) => {
        const size = (height / rows.length) * 0.78;
        draw.font = `bold ${size}px Impact, "Arial Narrow", sans-serif`;
        const y0 = (height / rows.length) * (i + 0.5);
        draw.fillText(row, width / 2, y0, width * 0.92);
        // drips under the letters
        for (let k = 0; k < 7; k++) draw.fillRect(width * (0.1 + random() * 0.8), y0 + size * 0.25, 2 + random() * 3, random() * size * 0.55);
      });
    });
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85, transparent: !ground, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.16 });
    const mesh = builder.mesh(new THREE.PlaneGeometry(w, h), material, [x, y, z + at], group);
    mesh.castShadow = false;
    mesh.rotation.y = turn;
    return mesh;
  };
  /** A dark stain, on the floor or a wall. */
  const stainTexture = paint(128, 128, (draw) => {
    draw.fillStyle = '#3a0503';
    for (let i = 0; i < 90; i++) {
      const far = random() * random() * 58;
      const angle = random() * 7;
      draw.globalAlpha = 0.35 + random() * 0.5;
      draw.beginPath();
      draw.arc(64 + Math.cos(angle) * far, 64 + Math.sin(angle) * far, 2 + random() * (16 - far / 5), 0, 7);
      draw.fill();
    }
  });
  const stainMaterial = new THREE.MeshStandardMaterial({ map: stainTexture, transparent: true, depthWrite: false, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
  const stain = (size: number, x: number, y: number, at: number, flat = true) => {
    const mesh = builder.mesh(new THREE.PlaneGeometry(size, size), stainMaterial, [x, y, z + at], group);
    mesh.castShadow = false;
    if (flat) mesh.rotation.x = -Math.PI / 2;
  };
  /** A cow's skull, horns out. */
  const skull = (x: number, y: number, at: number) => {
    const head = builder.mesh(new THREE.SphereGeometry(0.15, 12, 10), bone, [x, y, z + at], group);
    head.scale.set(1, 1.1, 0.7);
    box([0.13, 0.26, 0.1], bone, x, y - 0.19, at);
    for (const side of [-1, 1]) {
      const horn = builder.mesh(new THREE.ConeGeometry(0.05, 0.42, 8), bone, [x + side * 0.29, y + 0.11, z + at], group);
      horn.rotation.z = -side * 1.15;
      builder.mesh(new THREE.SphereGeometry(0.04, 8, 6), iron, [x + side * 0.065, y + 0.01, z + at + 0.095], group);
    }
  };
  /** A chain from above, with a hook and sometimes something on it. */
  const hook = (x: number, top: number, at: number, length: number, isLoaded: boolean) => {
    const link = new THREE.TorusGeometry(0.035, 0.009, 5, 10);
    for (let i = 0; i * 0.06 < length; i++) {
      const ring = builder.mesh(link, iron, [x, top - i * 0.06, z + at], group);
      ring.rotation.y = i % 2 ? Math.PI / 2 : 0;
      ring.castShadow = false;
    }
    const curl = builder.mesh(new THREE.TorusGeometry(0.07, 0.013, 6, 14, Math.PI * 1.4), iron, [x, top - length - 0.08, z + at], group);
    curl.rotation.z = Math.PI * 0.8;
    if (!isLoaded) return;
    const joint = builder.mesh(new THREE.SphereGeometry(0.13, 9, 7), meat, [x, top - length - 0.34, z + at], group);
    joint.scale.set(0.8, 1.7, 0.6);
    joint.rotation.z = random() - 0.5;
    rod(0.025, 0.2, bone, x, top - length - 0.6, at);
  };

  // trodden earth under it all
  dirt.map!.wrapS = dirt.map!.wrapT = THREE.RepeatWrapping;
  dirt.map!.repeat.set(10, 6);
  box([44, 0.04, 23], dirt, middle, -0.012, -18.5);
  builder.solid([44, 0.2, 23], [middle, -0.11, z - 18.5]);

  // the shack: boards all round, the doorway in the middle of the front
  const inside = FRONT - DEEP / 2;
  const back = FRONT - DEEP;
  box([WIDE * 2, 0.05, DEEP], planks, middle, 0.02, inside);
  box([WIDE * 2, TALL, 0.16], planks, middle, TALL / 2, back);
  block([WIDE * 2, TALL, 0.2], middle, back);
  for (const side of [-WIDE, WIDE]) {
    box([0.16, TALL, DEEP], planks, middle + side, TALL / 2, inside);
    block([0.2, TALL, DEEP], middle + side, inside);
  }
  for (const side of [-1, 1]) {
    const length = WIDE - DOOR;
    const x = middle + side * (DOOR + length / 2);
    box([length, 1.1, 0.16], planks, x, 0.55, FRONT);
    box([length, 0.9, 0.16], planks, x, TALL - 0.45, FRONT);
    // a window of dirty glass with boards nailed across it
    for (const end of [-length / 2 + 0.2, length / 2 - 0.2]) box([0.4, 1.2, 0.16], planks, x + end, 1.7, FRONT);
    for (const [y, tilt] of [[1.4, 0.07], [1.95, -0.11]]) box([length - 0.3, 0.16, 0.05], planks, x, y, FRONT + 0.11).rotation.z = tilt * side;
    block([length, TALL, 0.2], x, FRONT);
  }
  box([DOOR * 2, TALL - 2.3, 0.16], planks, middle, (TALL + 2.3) / 2, FRONT);
  // the door hangs open on one hinge
  const door = box([1.5, 2.2, 0.07], planks, middle - DOOR - 0.7, 1.1, FRONT + 0.3);
  door.rotation.set(0, -0.35, 0.04);
  // tin roof, a porch leaning out over the step, and a ceiling of dark boards
  box([WIDE * 2 + 0.8, 0.1, DEEP + 0.6], tin, middle, TALL + 0.3, inside).rotation.x = 0.05;
  box([WIDE * 2, 0.08, DEEP], planks, middle, TALL, inside);
  box([WIDE * 2 + 1.2, 0.07, 3.2], tin, middle, 2.82, FRONT + 1.6).rotation.x = 0.16;
  for (const x of [-WIDE - 0.3, -1.9, 1.9, WIDE + 0.3]) {
    box([0.14, 2.6, 0.14], planks, middle + x, 1.3, FRONT + 3).rotation.z = (random() - 0.5) * 0.08;
    block([0.2, 2.6, 0.2], middle + x, FRONT + 3);
  }

  // what is written
  box([7.4, 1.5, 0.12], planks, middle, TALL + 1.1, FRONT + 0.1);
  daub('LAST STOP', 7.2, 0.9, middle, TALL + 1.36, FRONT + 0.17, '#8f8466', '#5e0d07');
  daub('GAS  •  BAR-B-Q  •  FRESH MEAT', 7.2, 0.45, middle, TALL + 0.65, FRONT + 0.17, '#8f8466', '#1b1410');
  daub("DON'T STOP\nAT NIGHT", 1.7, 0.8, middle + 3, 0.62, FRONT + 0.1, null);
  daub('WE KNOW\nYOUR NAME', 2.6, 1.1, middle - 2.8, 2.1, back + 0.1, null);
  daub('WE SMOKE OUR OWN', 3, 0.4, middle + 1.6, 2.7, back + 0.1, null, '#b9a983');

  // skulls, bones strung like chimes, and chains along the porch
  skull(middle, 2.55, FRONT + 0.2);
  for (const x of [-3.4, 3.4]) skull(middle + x, TALL + 0.05, FRONT + 3.15);
  for (const [x, length] of [[-4.6, 0.3], [-4.3, 0.55], [-3.95, 0.4], [4.1, 0.5], [4.45, 0.28]]) {
    rod(0.006, length, iron, middle + x, 2.6 - length / 2, FRONT + 2.9);
    rod(0.028, 0.24, bone, middle + x, 2.48 - length, FRONT + 2.9).rotation.z = random() - 0.5;
  }
  for (const x of [-2.7, 2.6, 2.95]) hook(middle + x, 2.65, FRONT + 2.8, 0.5 + random() * 0.4, false);

  // inside: the counter, what hangs behind it and the tools on the wall
  const counterAt = back + 2.3;
  box([4.2, 1, 0.8], planks, middle, 0.5, counterAt);
  box([4.4, 0.07, 0.95], rust, middle, 1.04, counterAt);
  block([4.3, 1.05, 0.9], middle, counterAt);
  stain(0.8, middle - 1.2, 1.08, counterAt);
  stain(1.1, middle + 1.5, 0.5, counterAt + 0.41, false);
  for (const [x, at, size] of [[-2, FRONT - 1.6, 2], [2.8, back + 2, 2.6], [-3.6, back + 1.2, 1.4], [0.4, FRONT + 0.9, 1.1]]) stain(size, middle + x, 0.05 + random() * 0.004, at);
  stain(1.3, middle - WIDE + 0.09, 1.3, inside, false);
  // a cleaver stuck in the counter, a till, a jar
  box([0.3, 0.18, 0.02], iron, middle - 1.1, 1.17, counterAt + 0.1).rotation.z = 0.35;
  box([0.05, 0.22, 0.04], planks, middle - 1.3, 1.29, counterAt + 0.1).rotation.z = 1.2;
  box([0.45, 0.32, 0.4], iron, middle + 1.4, 1.24, counterAt);
  rod(0.13, 0.34, createMaterial({ color: 0x6d6a35, roughness: 0.15, metalness: 0.4 }), middle + 0.75, 1.25, counterAt - 0.1);
  // the chainsaw, over his shoulder
  const saw = back + 0.16;
  box([0.55, 0.34, 0.2], old, middle + 3.2, 1.95, saw + 0.05);
  box([1.05, 0.16, 0.04], iron, middle + 2.45, 1.91, saw + 0.04);
  for (let x = 1.95; x < 2.95; x += 0.08) for (const y of [1.83, 1.99]) box([0.035, 0.035, 0.03], cream, middle + x, y, saw + 0.04).rotation.z = 0.7;
  builder.mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 16, Math.PI), iron, [middle + 3.2, 2.12, z + saw + 0.05], group);
  // saws, knives and a mallet on nails
  for (let i = 0; i < 6; i++) {
    const x = middle - 4.5 + i * 0.28;
    box([0.06, 0.26 + random() * 0.2, 0.02], iron, x, 1.6, back + 0.11).rotation.z = (random() - 0.5) * 0.3;
    box([0.05, 0.14, 0.04], planks, x, 1.87, back + 0.11);
  }
  // the meat room in the corner: hooks from the beam
  box([3.4, 0.1, 0.1], iron, middle - 3.2, 2.95, back + 0.8);
  for (let x = -4.5; x <= -1.9; x += 0.65) hook(middle + x, 2.9, back + 0.8, 0.25 + random() * 0.45, random() < 0.75);
  // shelves of jars with things in them
  const jar = createMaterial({ color: 0x67662f, roughness: 0.15, metalness: 0.35 });
  for (const y of [0.7, 1.35, 2]) {
    box([0.4, 0.06, 3.2], planks, middle + WIDE - 0.3, y, inside);
    for (let at = -1.4; at <= 1.4; at += 0.4) {
      if (random() < 0.25) continue;
      rod(0.11, 0.3, jar, middle + WIDE - 0.3, y + 0.18, inside + at);
      builder.mesh(new THREE.SphereGeometry(0.06, 7, 5), meat, [middle + WIDE - 0.42, y + 0.14, z + inside + at], group);
    }
  }
  block([0.5, 2.3, 3.2], middle + WIDE - 0.3, inside);

  // out in the yard: the pumps of another age, with round heads
  const pumpSpots = [-4, 4].map((dx) => new THREE.Vector3(middle + dx, 1.2, z + PUMPS_AT));
  for (const spot of pumpSpots) {
    const at = PUMPS_AT;
    box([0.9, 0.18, 0.7], rust, spot.x, 0.09, at);
    box([0.5, 1.3, 0.34], old, spot.x, 0.83, at);
    box([0.36, 0.4, 0.36], cream, spot.x, 1.1, at);
    const head = rod(0.26, 0.18, cream, spot.x, 1.78, at);
    head.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) daub('GAS', 0.34, 0.22, spot.x, 1.78, at + side * 0.1, '#b6a97f', '#7a120b', side < 0 ? Math.PI : 0);
    builder.mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 18, Math.PI * 1.4), rubber, [spot.x + 0.3, 0.85, z + at], group);
    block([0.6, 1.9, 0.45], spot.x, at);
  }
  // a pickup that will not leave again, drums, tyres and a dead tree
  const wreck = builder.group([middle + 13, 0, z - 20], 0.5, group);
  const part = (size: Vec3, material: THREE.Material, position: Vec3) => (builder.box(size, material, position, wreck).castShadow = false);
  part([1.9, 0.6, 4.4], rust, [0, 0.75, 0]);
  part([1.8, 0.85, 1.5], rust, [0, 1.45, 0.1]);
  part([1.6, 0.5, 0.06], iron, [0, 1.55, 0.86]);
  part([1.7, 0.45, 1.2], old, [0, 1.2, 1.6]);
  for (const [x, along] of [[-1, 1.5], [1, 1.5], [-1, -1.5]]) {
    const wheel = builder.mesh(new THREE.TorusGeometry(0.34, 0.14, 8, 16), rubber, [x, 0.46, along], wreck);
    wheel.rotation.y = Math.PI / 2;
  }
  builder.walls.add(builder.solid([3.2, 2, 4.6], [middle + 13, 1, z - 20]).handle);
  for (const [x, at] of [[-6.4, -19.8], [-7.2, -20.4], [-6.6, -21.2], [6.5, -24]]) {
    rod(0.34, 0.95, rust, middle + x, 0.48, at);
    block([0.7, 0.95, 0.7], middle + x, at);
  }
  for (let i = 0; i < 4; i++) {
    const tyre = builder.mesh(new THREE.TorusGeometry(0.36, 0.13, 8, 16), rubber, [middle + 6.6 + random() * 0.15, 0.13 + i * 0.25, z - 19.6], group);
    tyre.rotation.x = Math.PI / 2;
  }
  rod(0.2, 5, planks, middle - 12, 2.5, -18);
  for (const [y, tilt, turn, length] of [[3.4, 0.9, 0, 2.4], [4.1, -1.1, 1, 2], [4.8, 0.6, 2.4, 1.6], [2.6, -1.3, 4, 1.4]]) {
    const branch = rod(0.07, length, planks, middle - 12 + Math.sin(tilt) * length * 0.45, y, -18);
    branch.rotation.set(0, turn, -tilt);
  }
  block([0.5, 3, 0.5], middle - 12, -18);

  // lamps: a bare bulb on the porch, another inside, and something red by the meat
  for (const [x, y, at] of [[0.8, 2.45, FRONT + 2.2], [0, 2.7, inside + 0.6]]) {
    rod(0.008, TALL - y - 0.1, iron, middle + x, (TALL + y - 0.1) / 2, at);
    builder.mesh(new THREE.SphereGeometry(0.07, 10, 8), bulb, [middle + x, y - 0.06, z + at], group);
  }
  const porch = builder.lights.add(0xffa94a, 16, 14, [middle + 0.8, 2.25, z + FRONT + 2.3]);
  porch.fade = 8;
  builder.lights.add(0xffc27a, 9, 9, [middle, 2.4, z + inside + 0.8]).fade = 6;
  builder.lights.add(0xff2a14, 5, 6, [middle - 3.4, 2.2, z + back + 1.6]).fade = 4;
  builder.lights.add(0xd8c890, 9, 11, [middle, 2.6, z + PUMPS_AT]).fade = 8;

  // an empty rocking chair on the porch, which has not stopped
  const chair = builder.group([middle - 3.1, 0.06, z + FRONT + 1.5], 0.25, group);
  chair.userData.isDynamic = true;
  const piece = (size: Vec3, position: Vec3) => (builder.box(size, planks, position, chair).castShadow = false);
  piece([0.55, 0.05, 0.5], [0, 0.45, 0]);
  piece([0.55, 0.75, 0.05], [0, 0.85, -0.26]);
  for (const x of [-0.26, 0.26]) {
    piece([0.05, 0.45, 0.05], [x, 0.23, 0.2]);
    piece([0.05, 0.45, 0.05], [x, 0.23, -0.22]);
    piece([0.05, 0.05, 0.85], [x, 0.03, 0]);
    piece([0.07, 0.04, 0.5], [x, 0.68, 0]);
  }

  // the man behind the counter; he stays out of the joined meshes, for he moves
  const clerk = builder.group([middle, 0, z + counterAt - 0.85], 0, group);
  clerk.userData.isDynamic = true;
  let animation: CarolAnimation | undefined;
  builder.loading.push(
    new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync('models/man/man.glb')
      .then((gltf) => {
        gltf.scene.traverse((node) => (node.frustumCulled = false));
        animation = new CarolAnimation(gltf, 1.3, 3.5);
        clerk.add(gltf.scene);
      }),
  );

  // everything that stays still is drawn in as few goes as there are materials
  mergeStatic(group);

  let isPaid = false;
  let car: Customer | undefined;
  let time = 0;

  return {
    till: new THREE.Vector3(middle, 1.2, z + counterAt + 0.65),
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
      // the porch bulb is dying
      porch.intensity = Math.sin(time * 23) + Math.sin(time * 7.3) > 1.5 ? 3 : 16;
      bulb.emissiveIntensity = porch.intensity / 6.5;
      // he is heavy to draw, and nobody can make him out from far off
      clerk.visible = Math.abs(viewer.x - middle) < 80;
      if (clerk.visible) animation?.update(dt);
    },
  };
}
