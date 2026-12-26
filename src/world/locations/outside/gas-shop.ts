import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { say } from '../../../audio/voice';
import { hold } from '../../../core/hold';
import { talkInTown } from '../../../story/conversation';
import type { Interactable } from '../../../core/interaction';
import { CarolAnimation } from '../../../player/carol-animation';
import { dressCarol } from '../../../player/carol-outfit';
import { showSubtitle } from '../../../ui/hud';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder } from '../../shared/builder';
import { lit, neon, tools, type Customer, type Site, type Station } from './gas-station';
import { AVENUE } from './layout';
import { board, paint } from './paint';

/** Dollars a whole tank costs. */
const FULL_TANK = 51;
/** Half the shop's width, its height, and half the doorway. */
const WIDE = 11;
const TALL = 3.8;
const DOOR = 1.2;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** The same body as Carol's, in a green top and with black hair. */
function dressUniform(model: THREE.Object3D) {
  const { hair } = dressCarol(model);
  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as THREE.MeshStandardMaterial;
    const worn = material.color.getHex();
    if (worn === 0x5a1620 || worn === 0x4a111a) material.color.set(0x1d5a3c);
  });
  hair.traverse((node) => {
    if (node instanceof THREE.Mesh) (node.material as THREE.MeshStandardMaterial).color.multiplyScalar(0.3);
  });
}

const money = (value: number) => `US$ ${value.toFixed(2).replace('.', ',')}`;

/** The shop at the back of the lot: shelves, fridges, snacks by the door and the till. */
export function buildShop(builder: Builder, z: number, site: Site): Station {
  const { from, to, back, name } = site;
  const middle = (from + to) / 2;
  const front = -back + 9;
  const inside = -back + 4.5;
  const { random } = builder;
  const { box, face, block } = tools(builder, z);
  const wall = createMaterial({ color: 0xd9d3c4, roughness: 0.85 });
  const red = createMaterial({ color: 0xc4241c, roughness: 0.4, metalness: 0.2 });
  const dark = createMaterial({ color: 0x22262b, roughness: 0.5, metalness: 0.5 });
  const steel = createMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.8 });
  const wood = createPhotoMaterial('floor', 2, 0.5, 0x8a6040);
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfe0f0, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.14, depthWrite: false });

  // floor, ceiling and the walls
  box([WIDE * 2, 0.02, 9], createPhotoMaterial('kitchenfloor', 11, 4.5, 0xd8d4ca), middle, 0.03, inside);
  box([WIDE * 2 + 0.3, 0.2, 9.2], wall, middle, TALL + 0.1, inside);
  box([WIDE * 2, TALL, 0.1], wall, middle, TALL / 2, -back + 0.2);
  for (const side of [-WIDE, WIDE]) {
    box([0.2, TALL, 9], wall, middle + side, TALL / 2, inside);
    block([0.2, TALL, 9], middle + side, inside);
  }
  // the front: a low plinth, glass to the ceiling beam, and the doorway in the middle
  for (const side of [-1, 1]) {
    const length = WIDE - DOOR;
    const x = middle + side * (DOOR + length / 2);
    box([length, 0.5, 0.2], red, x, 0.25, front);
    box([length, 2.5, 0.04], glass, x, 1.75, front);
    for (let at = 0; at <= length + 0.01; at += length / 4) box([0.09, 2.5, 0.1], dark, middle + side * (DOOR + at), 1.75, front);
    block([length, TALL, 0.2], x, front);
  }
  box([WIDE * 2, 0.8, 0.22], red, middle, 3.4, front);
  box([WIDE * 2 + 0.3, 0.8, 0.3], dark, middle, TALL + 0.6, front);
  for (const [y, tube] of [[3.02, neon(0xffb414)], [3.8, neon(0xff2418)], [TALL + 1.02, neon(0xffb414)]] as const) {
    box([WIDE * 2, 0.06, 0.05], tube, middle, y, front + 0.14);
  }
  face(9, 0.75, lit(board(`${name}  MART`, 960, 80, '#101418', '#ffe9a0'), 1.2), middle, TALL + 0.6, front + 0.17);
  face(2.4, 0.5, lit(board('OPEN 24H', 384, 80, '#101418', '#3dffd0'), 1.4), middle, 3.4, front + 0.13);
  // posters in the windows
  const posters: [string, string, number][] = [
    ['HOT\nCOFFEE\n$2.50', '#4a2410', -8.4],
    ['ICE COLD\nDRINKS', '#10406a', -4.4],
    ['SNACKS\n2 FOR 1', '#6a1010', 4.4],
    ['ATM\nINSIDE', '#12351f', 8.4],
  ];
  for (const [text, ground, x] of posters) face(1.3, 1.6, lit(board(text, 208, 256, ground, '#fff2d8'), 0.7), middle + x, 1.7, front + 0.05);

  for (const x of [-6, -0.5, 5.5]) {
    box([2.4, 0.04, 0.5], neon(0xfff8ea, 2.4), middle + x, TALL - 0.02, inside);
  }
  for (const x of [-5.5, 5]) builder.lights.add(0xfff2dc, 14, 12, [middle + x, 3.3, z + inside]).fade = 6;

  // three rows of shelves, packed on both sides
  const packets = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), createMaterial({ roughness: 0.55 }), 900);
  const cans = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 10), createMaterial({ roughness: 0.3, metalness: 0.4 }), 700);
  const item = new THREE.Object3D();
  const color = new THREE.Color();
  let boxes = 0;
  let tins = 0;
  const stock = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, at: number, w: number, h: number, d: number) => {
    item.position.set(x, y + h / 2, z + at);
    item.scale.set(w, h, d);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    mesh.setColorAt(i, color);
  };
  for (const x of [-8.6, -6, -3.4]) {
    box([0.12, 1.55, 5], steel, middle + x, 0.78, inside);
    for (const y of [0.12, 0.62, 1.12]) box([0.8, 0.04, 5], steel, middle + x, y, inside);
    face(0.7, 0.3, lit(board('SNACKS', 192, 80, '#c4241c', '#ffffff'), 0.6), middle + x, 1.72, inside + 2.52);
    block([0.85, 1.6, 5], middle + x, inside);
    for (const side of [-0.24, 0.24]) {
      for (const y of [0.14, 0.64, 1.14]) {
        const isTins = random() < 0.35;
        // a shelf holds runs of the same thing
        for (let at = inside - 2.4, run = 0; at < inside + 2.35; at += 0.19, run--) {
          if (run <= 0) {
            color.setHSL(random(), 0.65, 0.3 + random() * 0.3);
            run = 3 + Math.floor(random() * 4);
          }
          if (isTins && tins < 700) stock(cans, tins++, middle + x + side, y, at, 0.14, 0.24, 0.14);
          else if (boxes < 900) stock(packets, boxes++, middle + x + side, y, at, 0.2, 0.22 + (run % 2) * 0.08, 0.15);
        }
      }
    }
  }
  packets.count = boxes;
  cans.count = tins;
  builder.scene.add(packets, cans);

  // the fridges along the back, lit, full of bottles
  const bottles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.055, 0.3, 10), createMaterial({ roughness: 0.15, metalness: 0.5, emissive: 0x151515 }), 400);
  let bottle = 0;
  for (const x of [-1.6, 0, 1.6, 3.2]) {
    const at = -back + 0.6;
    box([1.5, 2.5, 0.1], neon(0xcfe8ff, 0.8), middle + x, 1.3, at - 0.3);
    for (const side of [-0.75, 0.75]) box([0.08, 2.6, 0.6], dark, middle + x + side, 1.3, at);
    box([1.58, 0.3, 0.64], dark, middle + x, 2.72, at);
    face(1.3, 0.22, lit(board('COLD DRINKS', 384, 64, '#10406a', '#ffffff'), 0.9), middle + x, 2.72, at + 0.33);
    for (let row = 0; row < 4; row++) {
      box([1.45, 0.03, 0.5], steel, middle + x, 0.25 + row * 0.55, at);
      color.setHSL(random(), 0.7, 0.4);
      for (let i = 0; i < 9 && bottle < 400; i++, bottle++) {
        item.position.set(middle + x - 0.6 + i * 0.15, 0.42 + row * 0.55, z + at + 0.08);
        item.scale.setScalar(1);
        item.updateMatrix();
        bottles.setMatrixAt(bottle, item.matrix);
        bottles.setColorAt(bottle, color);
      }
    }
    box([1.42, 2.4, 0.03], glass, middle + x, 1.3, at + 0.3);
    box([0.04, 0.7, 0.05], steel, middle + x + 0.6, 1.3, at + 0.34);
  }
  bottles.count = bottle;
  builder.scene.add(bottles);
  block([6.4, 2.8, 0.8], middle + 0.8, -back + 0.6);

  // the till, to the right of the door, with the attendant behind it
  const tillX = middle + 6.5;
  const tillAt = inside - 0.2;
  box([0.9, 1.0, 3.6], wood, tillX, 0.5, tillAt);
  box([1.0, 0.06, 3.7], dark, tillX, 1.03, tillAt);
  box([0.04, 0.5, 3.6], red, tillX - 0.47, 0.6, tillAt);
  block([1, 1.05, 3.7], tillX, tillAt);
  box([0.3, 0.14, 0.4], dark, tillX + 0.1, 1.13, tillAt + 0.85);
  box([0.06, 0.34, 0.5], dark, tillX + 0.2, 1.3, tillAt + 0.85);
  box([0.16, 0.05, 0.11], steel, tillX - 0.25, 1.09, tillAt - 0.5); // card reader

  const screen = document.createElement('canvas');
  screen.width = 256;
  screen.height = 160;
  const screenTexture = new THREE.CanvasTexture(screen);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const write = (top: string, bottom: string) => {
    const draw = screen.getContext('2d')!;
    draw.fillStyle = '#06120c';
    draw.fillRect(0, 0, 256, 160);
    draw.fillStyle = '#7dffb0';
    draw.textAlign = 'center';
    draw.font = 'bold 26px monospace';
    draw.fillText(top, 128, 60);
    draw.font = 'bold 32px monospace';
    draw.fillText(bottom, 128, 115);
    screenTexture.needsUpdate = true;
  };
  write(`${name} MART`, 'WELCOME');
  face(0.46, 0.29, lit(screenTexture, 0.9), tillX + 0.16, 1.31, tillAt + 0.85, -Math.PI / 2);
  face(2.2, 0.5, lit(board('PAY HERE', 352, 80, '#c4241c', '#ffffff'), 0.9), middle + WIDE - 0.13, 2.9, tillAt, -Math.PI / 2);
  // goods on the wall behind the attendant
  const behind = paint(512, 256, (draw) => {
    draw.fillStyle = '#2a2622';
    draw.fillRect(0, 0, 512, 256);
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 20; i++) {
        draw.fillStyle = `hsl(${random() * 360}, 55%, ${30 + random() * 30}%)`;
        draw.fillRect(8 + i * 25, 12 + row * 62, 19, 44);
      }
    }
  });
  face(4.2, 1.9, lit(behind, 0.35), middle + WIDE - 0.12, 1.55, tillAt, -Math.PI / 2);

  // what she can take with her, on a table by the door
  const tableX = middle + 3.2;
  const tableAt = front - 1.9;
  box([2.2, 0.06, 0.7], wood, tableX, 0.9, tableAt);
  for (const dx of [-1, 1]) box([0.07, 0.9, 0.6], dark, tableX + dx, 0.45, tableAt);
  block([2.2, 0.93, 0.7], tableX, tableAt);
  face(1.4, 0.24, lit(board('GRAB & GO', 384, 64, '#f0b414', '#1a1205'), 0.5), tableX, 0.72, tableAt + 0.36);

  const group = (x: number, parts: [THREE.BufferGeometry, THREE.Material, number][]) => {
    const made = builder.group([x, 0.93, z + tableAt]);
    for (const [geometry, material, y] of parts) builder.mesh(geometry, material, [0, y, 0], made).castShadow = false;
    return made;
  };
  const paper = createMaterial({ color: 0xe8ded0, roughness: 0.9 });
  const goods = [
    { name: 'a água', price: 1.5, x: -0.75, parts: [[new THREE.CylinderGeometry(0.045, 0.05, 0.24, 14), createMaterial({ color: 0x8fd0ff, roughness: 0.1, metalness: 0.4 }), 0.12], [new THREE.CylinderGeometry(0.022, 0.022, 0.04, 10), red, 0.26]] },
    { name: 'o salgadinho', price: 2.25, x: -0.25, parts: [[new THREE.BoxGeometry(0.2, 0.27, 0.08), lit(board('CRISPS', 160, 208, '#e8a80c', '#7a1410'), 0.2), 0.135]] },
    { name: 'o chocolate', price: 1.25, x: 0.25, parts: [[new THREE.BoxGeometry(0.2, 0.035, 0.1), createMaterial({ color: 0x4a2012, roughness: 0.4 }), 0.02]] },
    { name: 'o café', price: 2.5, x: 0.75, parts: [[new THREE.CylinderGeometry(0.052, 0.038, 0.14, 16), paper, 0.07], [new THREE.CylinderGeometry(0.056, 0.056, 0.02, 16), dark, 0.15]] },
  ] as const;

  // behind the counter: in town a woman in the station's green and cap, far out a man
  const clerk = builder.group([tillX + 1.25, 0, z + tillAt], -Math.PI / 2);
  let animation: CarolAnimation | undefined;
  builder.loading.push(
    loader.loadAsync('models/carol/carol.glb').then((gltf) => {
      // while she still stands as the file was made
      dressUniform(gltf.scene);
      gltf.scene.traverse((node) => (node.frustumCulled = false));
      animation = new CarolAnimation(gltf, 1.3, 3.5);
      clerk.add(gltf.scene);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), red);
      crown.position.set(0, 1.632, 0);
      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.012, 0.11), red);
      peak.position.set(0, 1.637, 0.12);
      clerk.add(crown, peak);
    }),
  );

  const shelf = goods.map(({ x, parts }) => group(tableX + x, parts as unknown as [THREE.BufferGeometry, THREE.Material, number][]));

  const basket: { price: number }[] = [];
  let isPaid = false;
  let hasTalked = false;
  let car: Customer | undefined;

  const actions = (customer: Customer): Interactable[] => {
    car = customer;
    const snacks: Interactable[] = goods.map(({ name, price, x }, i) => {
      const mesh = shelf[i];
      let isTaken = false;
      return {
        position: new THREE.Vector3(tableX + x, 1.1, z + tableAt),
        prompt: () => (isTaken ? null : `Pegar ${name} (${money(price)})`),
        use: () => {
          isTaken = true;
          mesh.visible = false;
          basket.push({ price });
          write('TOTAL', money(basket.reduce((sum, one) => sum + one.price, 0)));
        },
      };
    });
    const petrol = () => (!isPaid && customer.fuelling === 'wanted' ? customer.fuelMissing * FULL_TANK : 0);
    const total = () => petrol() + basket.reduce((sum, one) => sum + one.price, 0);
    const pay = () => {
      const paid = total();
      const isForPetrol = petrol() > 0;
      basket.length = 0;
      write('APPROVED', money(paid));
      if (isForPetrol) isPaid = true;
      else showSubtitle(`Pago no cartão: ${money(paid)}`, 4);
    };
    const till: Interactable = {
      position: new THREE.Vector3(tillX - 0.6, 1.2, z + tillAt),
      prompt: () => (!hold.isTalking && total() > 0 ? `Pagar ${money(total())}` : null),
      use: () => {
        // the first time she pays for petrol, the two of them talk before the card goes through
        if (petrol() > 0 && !hasTalked) {
          hasTalked = true;
          return talkInTown(pay);
        }
        const isForPetrol = petrol() > 0;
        pay();
        if (!isForPetrol) return;
        say('askPump');
        say('clerkPaid');
      },
    };
    const pumps: Interactable[] = pumpSpots.map((position) => {
      // the faces of both pumps, just outside what stops her walking through them
      const faces = [-0.45, 0.45].flatMap((side) => [-1.1, 1.1].map((along) => new THREE.Vector3(position.x + along, 1.2, position.z + side)));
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
    return [...snacks, till, ...pumps];
  };

  const pumpSpots = [-6, 6].map((dx) => new THREE.Vector3(middle + dx, 1.2, z - AVENUE.half - 4));

  return {
    actions,
    till: new THREE.Vector3(tillX - 0.6, 1.2, z + tillAt),
    get isPaid() {
      return isPaid;
    },
    isCarAtPump: () => !!car && pumpSpots.some((spot) => car!.reaches(spot)),
    update(dt, viewer) {
      if (car?.fuelling === 'full') isPaid = false;
      clerk.visible = Math.abs(viewer.x - middle) < 70 && viewer.z - z < 0;
      if (clerk.visible) animation?.update(dt);
    },
  };
}
