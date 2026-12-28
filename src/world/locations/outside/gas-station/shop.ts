import { penOf } from '../../../../core/pen';
import * as THREE from 'three';
import { say } from '../../../../audio/voice';
import { talking } from '../../../../core/talking';
import type { Interactable } from '../../../../core/interaction';
import { talkInTown } from '../../../../story/conversation';
import { showSubtitle } from '../../../../ui/hud';
import type { Builder, Vec3 } from '../../../shared/builder';
import { Kit } from '../../../shared/kit';
import { AVENUE, FRIDGES, SHOP } from '../layout';
import { show } from './atlas';
import { buildAttendant } from './attendant';
import { buildChestFreezer, buildFridges } from './fridges';
import { buildBackWall, buildCoffee, buildGondolas, buildMagazineRack } from './fittings';
import { bag, bottle, can, carton } from './goods';
import type { Materials } from './materials';
import { buildShell, TALL } from './shell';
import type { Customer, Site, Station } from '.';

/** Dollars a whole tank costs. */
const FULL_TANK = 51;

const money = (value: number) => `US$ ${value.toFixed(2).replace('.', ',')}`;

/** The shop at the back of the lot: shelves, fridges, snacks by the door and the till. */
export function buildShop(builder: Builder, z: number, site: Site, look: Materials, random: () => number): Station {
  const { from, to, back, name } = site;
  const middle = (from + to) / 2;
  const front = -back + SHOP.deep;
  const inside = -back + SHOP.deep / 2;
  const block = (size: Vec3, x: number, at: number) => builder.walls.add(builder.solid(size, [middle + x, size[1] / 2, z + at]).handle);
  /** The shop's own place: from its middle along x, and from the garage's along z. */
  const room = builder.group([middle, 0, z]);
  const kit = new Kit(random);

  buildShell(kit, look, -back);
  for (const side of [-1, 1]) {
    block([0.2, TALL, SHOP.deep], side * SHOP.half, inside);
    block([SHOP.half - SHOP.door, TALL, 0.2], side * (SHOP.door + (SHOP.half - SHOP.door) / 2), front);
  }
  for (const x of [-5.5, 5]) builder.lights.add(0xf4f6ff, 14, 12, [middle + x, 3.3, z + inside]).fade = 6;

  const gondolas = [-8.6, -6, -3.4];
  buildGondolas(kit, look, gondolas, inside);
  for (const x of gondolas) block([0.85, 1.6, 5], x, inside);
  buildFridges(kit, look, -back + FRIDGES.middle);
  block([6.4, 2.8, 0.8], 0.8, -back + 0.6);
  buildChestFreezer(kit, look, -4.6, -back + 0.66);
  block([1.84, 0.92, 0.76], -4.6, -back + 0.66);
  buildCoffee(kit, look, -SHOP.half + 0.45, inside - 1.6);
  block([0.7, 1.1, 2.26], -SHOP.half + 0.45, inside - 1.6);
  buildMagazineRack(kit, look, 8.6, front - 0.4);
  block([2.15, 1.55, 0.5], 8.6, front - 0.4);

  // the till, to the right of the door, with the attendant behind it
  const tillX = 6.5;
  const tillAt = inside - 0.2;
  const [dark, steel, wood, red] = [0x22262b, 0xaab0b6, 0x8a6a48, 0xa8140e];
  kit.box(look.plain, [0.86, 0.98, 3.56], tillX, 0.5, tillAt, wood);
  kit.box(look.metal, [1.0, 0.05, 3.7], tillX, 1.03, tillAt, 0x55595e);
  kit.box(look.plain, [0.03, 0.56, 3.6], tillX - 0.445, 0.62, tillAt, red);
  kit.box(look.glow, [0.02, 0.025, 3.56], tillX - 0.455, 0.93, tillAt, 0xfff2dc);
  kit.box(look.metal, [0.04, 0.14, 3.6], tillX - 0.44, 0.08, tillAt, steel);
  block([1, 1.05, 3.7], tillX, tillAt);
  kit.box(look.plain, [0.3, 0.12, 0.4], tillX + 0.1, 1.115, tillAt + 0.85, dark);
  kit.box(look.plain, [0.05, 0.34, 0.5], tillX + 0.2, 1.3, tillAt + 0.85, dark);
  kit.box(look.plain, [0.24, 0.02, 0.36], tillX - 0.02, 1.185, tillAt + 0.85, 0x44484e);
  // card reader, a box of sweets and a little stand of gum by it
  kit.box(look.plain, [0.11, 0.05, 0.16], tillX - 0.28, 1.085, tillAt - 0.5, dark, [0, 0, 0.18]);
  kit.box(look.glow, [0.06, 0.004, 0.06], tillX - 0.29, 1.116, tillAt - 0.5, 0x2a6a58, [0, 0, 0.18]);
  for (let i = 0; i < 5; i++) {
    carton(kit, look, [tillX - 0.2, 1.055, tillAt - 1.55 + i * 0.13, -Math.PI / 2], i % 2 ? 14 : 5, 0.11, 0.07, 0.1);
    can(kit, look, [tillX - 0.25, 1.055, tillAt + 1.25 + i * 0.09, -Math.PI / 2], look.labels.drinks[(i + 4) % 8], 0.033, 0.12);
  }
  kit.add(look.signs.material, show(new THREE.PlaneGeometry(2.2, 0.5), look.signs.pay), SHOP.half - 0.13, 3.3, tillAt, [0, -Math.PI / 2, 0]);
  buildBackWall(kit, look, 9.25, tillAt);
  block([1.9, 2.5, 4.2], 9.95, tillAt);

  // what she can take with her, on a table by the door
  const tableX = 3.2;
  const tableAt = front - 1.9;
  kit.box(look.plain, [2.2, 0.05, 0.7], tableX, 0.903, tableAt, wood);
  kit.box(look.metal, [2.22, 0.015, 0.72], tableX, 0.87, tableAt, steel);
  for (const dx of [-1.02, 1.02]) for (const dz of [-0.28, 0.28]) kit.rod(look.metal, 0.025, 0.025, 0.87, tableX + dx, 0.435, tableAt + dz, steel);
  kit.box(look.metal, [2.1, 0.02, 0.6], tableX, 0.25, tableAt, steel);
  for (let i = 0; i < 9; i++) carton(kit, look, [tableX - 0.84 + i * 0.21, 0.26, tableAt + 0.12, 0], [13, 13, 13, 8, 8, 8, 12, 12, 12][i]);
  kit.add(look.signs.material, show(new THREE.PlaneGeometry(1.4, 0.23), look.signs.grab), tableX, 0.72, tableAt + 0.37);
  block([2.2, 0.93, 0.7], tableX, tableAt);
  kit.build(room);

  const screen = document.createElement('canvas');
  screen.width = 256;
  screen.height = 160;
  const screenTexture = new THREE.CanvasTexture(screen);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const write = (top: string, bottom: string) => {
    const draw = penOf(screen);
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
  const display = builder.mesh(new THREE.PlaneGeometry(0.46, 0.29), new THREE.MeshBasicMaterial({ map: screenTexture }), [tillX + 0.173, 1.31, tillAt + 0.85], room);
  display.rotation.y = -Math.PI / 2;

  /** One of the things to take: gathered apart, so that it can go from the table. */
  const take = (x: number, make: (own: Kit) => void) => {
    const made = builder.group([tableX + x, 0.928, tableAt], 0, room);
    const own = new Kit(random);
    make(own);
    own.build(made);
    return made;
  };
  const goods = [
    { name: 'a água', price: 1.5, x: -0.75, make: (own: Kit) => bottle(own, look, [0, 0, 0, 0], 0, 1.1) },
    { name: 'o salgadinho', price: 2.25, x: -0.25, make: (own: Kit) => bag(own, look, [0, 0, 0, 0], 0, 0.2, 0.27, 0.1) },
    { name: 'o chocolate', price: 1.25, x: 0.25, make: (own: Kit) => own.add(look.labels.material, show(new THREE.BoxGeometry(0.2, 0.025, 0.1), look.labels.packets[5]), 0, 0.013, 0, [0, 0.12, 0]) },
    {
      name: 'o café',
      price: 2.5,
      x: 0.75,
      make: (own: Kit) => {
        own.rod(look.plain, 0.052, 0.038, 0.14, 0, 0.07, 0, 0xe8ded0, undefined, 16);
        own.rod(look.plain, 0.047, 0.043, 0.05, 0, 0.075, 0, 0x6a4424, undefined, 16);
        own.rod(look.plain, 0.05, 0.056, 0.022, 0, 0.151, 0, dark, undefined, 16);
      },
    },
  ];

  // behind the counter: in town a woman in the shop's apron and cap, far out a man
  const clerk = buildAttendant(builder, [middle + tillX + 1.25, 0, z + tillAt], -Math.PI / 2, `${name} MART`);

  const shelf = goods.map(({ x, make }) => take(x, make));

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
        position: new THREE.Vector3(middle + tableX + x, 1.1, z + tableAt),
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
      position: new THREE.Vector3(middle + tillX - 0.6, 1.2, z + tillAt),
      prompt: () => (!talking.isOn && total() > 0 ? `Pagar ${money(total())}` : null),
      use: () => {
        // the first time she pays for petrol, the two of them talk before the card goes through
        if (petrol() > 0 && !hasTalked) {
          return talkInTown(till.position, () => {
            hasTalked = true;
            pay();
          });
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
    till: new THREE.Vector3(middle + tillX - 0.6, 1.2, z + tillAt),
    get isPaid() {
      return isPaid;
    },
    isCarAtPump: () => !!car && pumpSpots.some((spot) => car!.reaches(spot)),
    update(dt, viewer) {
      if (car?.fuelling === 'full') isPaid = false;
      clerk.group.visible = Math.abs(viewer.x - middle) < 70 && viewer.z - z < 0;
      if (clerk.group.visible) clerk.update(dt);
    },
  };
}
