import * as THREE from 'three';
import { playDing, playMotor, playSwitch } from '../audio/click';
import { buildGarage, buildLeisure } from './areas';
import { drawn } from './art';
import { photo } from './assets';
import { mat, type Builder, type Vec3 } from './builder';
import type { Interactable } from './room';

const HOME = 7;
/** De baixo para cima: garagem, sete andares e o terraço de lazer. */
const FLOOR_NAMES = ['G', '1', '2', '3', '4', '5', '6', '7', 'L'];
/** Deslocamento em z de cada área: corredor, lazer e garagem. */
const AREA_DZ = [0, -40, -80];

/**
 * Corredor do prédio (z de -14.4 a -12.4), portas dos vizinhos, escada e elevador.
 * Os sete andares usam o mesmo corredor: ao trocar de andar mudam os números e a
 * porta da Carol, que só abre no 7º.
 */
export function buildBuilding(
  b: Builder,
  shell: (x0: number, x1: number, z0: number, z1: number, floor: THREE.Material) => void,
  light: (color: number, intensity: number, distance: number, pos: Vec3) => unknown,
) {
  const { scene, trim, brass, mesh, box, solid, wall, walls } = b;
  const steel = mat({ color: 0x8d9296, metalness: 0.85, roughness: 0.38 });
  const upper = mat({ color: 0x8c8168, roughness: 0.95 });
  const lower = mat({ color: 0x2f4238, roughness: 0.8 });
  const doorWood = photo('floor', 0.5, 1, 0x7a5a44);
  const neighbourWood = photo('floor', 0.5, 1, 0x55453a);

  /** Placa com texto, desenhada na hora (e redesenhada quando o andar muda). */
  const sign = (width: number, height: number, pos: Vec3, turn: number) => {
    const texture = drawn(width * 800, height * 800, () => {});
    const canvas = texture.image as HTMLCanvasElement;
    const plate = mesh(new THREE.PlaneGeometry(width, height), mat({ map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.25 }), pos);
    plate.rotation.y = turn;
    return (text: string, color = '#e6c983') => {
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#17120e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      ctx.font = `${canvas.height * 0.68}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, canvas.width / 2, canvas.height * 0.53);
      texture.needsUpdate = true;
    };
  };

  /** Acabamento do corredor num trecho de parede: barrado verde, friso e parede clara. */
  const finish = (x0: number, x1: number, z: number) => {
    const size = x1 - x0;
    const x = (x0 + x1) / 2;
    box([size, 1, 0.02], lower, [x, 0.5, z]);
    box([size, 0.06, 0.04], trim, [x, 1.03, z]);
    box([size, 1.64, 0.02], upper, [x, 1.88, z]);
  };

  // ---------- Piso, teto e paredes ----------
  shell(-8, 10, -14.4, -12.4, photo('kitchenfloor', 9, 1, 0x9a8f80));
  // parede do fundo, com a escada numa ponta
  wall([18.4, 2.7, 0.2], [1, 1.35, -14.5]);
  finish(-8, 10, -14.39);
  // parede do lado dos apartamentos: o trecho x -3.2..5.6 é a própria parede da sala
  wall([4.8, 2.7, 0.2], [-5.6, 1.35, -12.3]);
  wall([4.4, 2.7, 0.2], [7.8, 1.35, -12.3]);
  finish(-8, 2.7, -12.41);
  finish(3.7, 10, -12.41);
  box([1, 0.5, 0.02], upper, [3.2, 2.45, -12.41]);
  wall([0.2, 2.7, 2.2], [-8.1, 1.35, -13.4]);

  // portas dos vizinhos e da escada (todas trancadas)
  const plates: ((floor: number) => void)[] = [];
  const closedDoor = (x: number, z: number, turn: number, number?: number) => {
    const door = new THREE.Group();
    door.position.set(x, 0, z);
    door.rotation.y = turn; // a frente da porta é +z do grupo
    scene.add(door);
    box([0.95, 2.15, 0.05], neighbourWood, [0, 1.075, 0], door);
    for (const side of [-0.52, 0.52]) box([0.09, 2.24, 0.08], trim, [side, 1.12, 0], door);
    box([1.13, 0.09, 0.08], trim, [0, 2.2, 0], door);
    for (const y of [0.55, 1.5]) box([0.66, 0.68, 0.012], neighbourWood, [0, y, 0.03], door);
    mesh(new THREE.SphereGeometry(0.04, 12, 8), brass, [0.34, 1.02, 0.06], door);
    mesh(new THREE.SphereGeometry(0.014, 8, 6), brass, [0, 1.55, 0.042], door);
    if (number === undefined) return;
    const write = sign(0.2, 0.09, [0, 0, 0], 0);
    const plate = scene.children[scene.children.length - 1];
    door.add(plate);
    plate.position.set(0, 1.72, 0.04);
    plates.push((floor) => write(String(floor * 100 + number)));
  };
  closedDoor(-5.6, -12.45, Math.PI, 1);
  closedDoor(-1, -12.45, Math.PI, 2);
  closedDoor(7.6, -12.45, Math.PI, 3);
  closedDoor(-3.4, -14.36, 0, 5);
  closedDoor(1, -14.36, 0, 6);
  closedDoor(5.4, -14.36, 0, 7);
  closedDoor(-7.96, -13.4, Math.PI / 2);
  sign(0.5, 0.12, [-7.9, 2.4, -13.4], Math.PI / 2)('ESCADA', '#9fd0a0');

  // ---------- Porta da Carol ----------
  // soleira e batentes atravessam a parede
  box([1, 0.2, 0.2], doorWood, [3.2, -0.1, -12.3]);
  solid([1, 0.2, 0.2], [3.2, -0.1, -12.3]);
  for (const x of [2.69, 3.71]) box([0.07, 2.22, 0.28], trim, [x, 1.11, -12.3]);
  box([1.09, 0.07, 0.28], trim, [3.2, 2.2, -12.3]);
  const hinge = new THREE.Group();
  hinge.position.set(3.67, 0, -12.22);
  scene.add(hinge);
  box([0.95, 2.15, 0.05], doorWood, [-0.47, 1.075, 0], hinge);
  for (const z of [-0.03, 0.03]) {
    for (const y of [0.55, 1.5]) box([0.66, 0.68, 0.012], doorWood, [-0.47, y, z], hinge);
    mesh(new THREE.SphereGeometry(0.04, 12, 8), brass, [-0.83, 1.02, z * 2.4], hinge);
  }
  const homeDoor = solid([0.95, 2.2, 0.06], [3.2, 1.1, -12.22]);
  walls.add(homeDoor.handle);
  const writeHome = sign(0.2, 0.09, [3.2, 1.75, -12.425], Math.PI);
  // a placa vai presa na folha da porta
  const homePlate = scene.children[scene.children.length - 1];
  hinge.add(homePlate);
  homePlate.position.set(-0.47, 1.75, -0.035);
  plates.push((floor) => writeHome(String(floor * 100 + 4)));
  box([0.8, 0.02, 0.45], mat({ color: 0x3b2c1c, roughness: 1 }), [3.2, 0.012, -12.75]);

  // ---------- Elevador ----------
  // Uma cabine igual em cada área. Com as portas fechadas, a Carol é levada de uma para a
  // outra sem perceber: corredor (andares 1 a 7), terraço (L) e garagem (G).
  const cabinWall = mat({ color: 0x5c4a38, roughness: 0.55, metalness: 0.2 });
  const lit = mat({ color: 0xffd27a, emissive: 0xffb030, emissiveIntensity: 0.7 });
  const indicators: ((text: string) => void)[] = [];
  const cabin = (dz: number) => {
    const z = -13.4 + dz;
    shell(10.2, 12.2, z - 1, z + 1, photo('bathfloor', 1, 1, 0x6a605a));
    box([0.2, 0.2, 1.4], steel, [10.1, -0.1, z]);
    solid([0.2, 0.2, 1.4], [10.1, -0.1, z]);
    wall([0.2, 2.7, 0.3], [10.1, 1.35, z - 0.85], upper);
    wall([0.2, 2.7, 0.3], [10.1, 1.35, z + 0.85], upper);
    wall([0.2, 0.45, 1.4], [10.1, 2.475, z], upper);
    wall([0.2, 2.7, 2.2], [12.3, 1.35, z], cabinWall);
    wall([2, 2.7, 0.2], [11.2, 1.35, z - 1.1], cabinWall);
    wall([2, 2.7, 0.2], [11.2, 1.35, z + 1.1], cabinWall);
    for (const side of [-0.97, 0.97]) box([1.9, 0.05, 0.05], brass, [11.2, 0.95, z + side]);
    for (const side of [-0.73, 0.73]) box([0.24, 2.27, 0.06], steel, [10.1, 1.13, z + side]);
    // as duas folhas correm para dentro da parede
    const leaves = [-1, 1].map((side) => ({ side, mesh: box([0.05, 2.25, 0.7], steel, [10.1, 1.125, z + side * 0.35]) }));
    const shaft = solid([0.12, 2.3, 1.4], [10.1, 1.15, z]);
    walls.add(shaft.handle);
    indicators.push(sign(0.3, 0.16, [9.99, 2.45, z], -Math.PI / 2), sign(0.3, 0.16, [10.215, 2.45, z], Math.PI / 2));
    // botão de chamada do lado de fora e painel dentro
    box([0.015, 0.22, 0.1], brass, [9.99, 1.15, z + 0.84]);
    mesh(new THREE.SphereGeometry(0.022, 12, 8), lit, [9.975, 1.15, z + 0.84]);
    box([0.3, 0.68, 0.015], brass, [10.75, 1.31, z + 0.99]);
    // G embaixo, depois os andares aos pares, L no alto (quem olha o painel vê +x à esquerda)
    FLOOR_NAMES.forEach((name, i) => {
      const x = 10.815 - (i % 2) * 0.13;
      sign(0.095, 0.095, [x, 1.055 + Math.floor(i / 2) * 0.125, z + 0.981], Math.PI)(name, '#ffd27a');
    });
    light(0xdfe8ff, 2.2, 3.5, [11.2, 2.4, z]);
    return { z, leaves, shaft };
  };
  const cabins = AREA_DZ.map(cabin);
  const leisure = buildLeisure(b, cabins[1].z, light);
  buildGarage(b, cabins[2].z, light);

  // ---------- Luzes e detalhes do corredor ----------
  const glass = mat({ color: 0xcfc8b8, emissive: 0xffe2b8, emissiveIntensity: 0.8 });
  for (const x of [-5.5, -1.3, 3.2, 7.7]) {
    mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.06, 20), glass, [x, 2.66, -13.4]).castShadow = false;
    light(0xffd9a8, 2, 5.5, [x, 2.4, -13.4]);
  }
  const red = mat({ color: 0x8a1c1c, roughness: 0.4 });
  mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 16), red, [8.9, 0.75, -14.29]); // extintor
  mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.08, 10), steel, [8.9, 1, -14.29]);
  const writeFloor = sign(0.4, 0.3, [8.3, 1.75, -14.375], 0);

  // ---------- Funcionamento ----------
  const panel = document.querySelector<HTMLDivElement>('#floors')!;
  const buttons = panel.querySelector<HTMLDivElement>('#floor-buttons')!;
  const areaOf = (name: string) => (name === 'L' ? 1 : name === 'G' ? 2 : 0);
  let floor = String(HOME);
  let doorOpen = false;
  let liftOpen = false;
  let travel: { to: string; time: number; duration: number } | null = null;
  let here = new THREE.Vector3();
  let time = 0;
  const inCabin = () => here.x > 10.35;

  const showFloor = (name: string) => indicators.forEach((write) => write(name));
  const setFloor = (name: string) => {
    floor = name;
    showFloor(name);
    if (areaOf(name) === 0) {
      plates.forEach((write) => write(Number(name)));
      writeFloor(`${name}º`);
    }
    if (name !== String(HOME)) {
      doorOpen = false;
      hinge.rotation.y = 0;
      homeDoor.setEnabled(true);
    }
  };
  setFloor(floor);

  const setLift = (open: boolean) => {
    liftOpen = open;
    cabins.forEach((lift, i) => lift.shaft.setEnabled(!(open && i === areaOf(floor))));
  };
  const choose = (to: string) => {
    panel.hidden = true;
    if (travel || !inCabin() || to === floor) return;
    playSwitch(true);
    setLift(false);
    const steps = Math.abs(FLOOR_NAMES.indexOf(to) - FLOOR_NAMES.indexOf(floor));
    travel = { to, time: 0, duration: 2 + steps * 0.6 };
    playMotor(travel.duration);
  };
  for (const name of [...FLOOR_NAMES].reverse()) {
    const button = document.createElement('button');
    button.textContent = name === 'L' ? 'L · Lazer' : name === 'G' ? 'G · Garagem' : name;
    if (name === 'L' || name === 'G') button.className = 'wide';
    button.addEventListener('click', () => choose(name));
    buttons.append(button);
  }
  panel.querySelector('#close-floors')!.addEventListener('click', () => (panel.hidden = true));
  addEventListener('keydown', (event) => {
    if (panel.hidden) return;
    const name = event.key.toUpperCase();
    if (FLOOR_NAMES.includes(name)) choose(name);
    if (event.key === 'Escape') panel.hidden = true;
  });

  const interactables: Interactable[] = [
    {
      position: new THREE.Vector3(3.2, 1.1, -12.3),
      prompt: () => (floor !== String(HOME) ? null : doorOpen ? 'Fechar a porta' : 'Abrir a porta'),
      use() {
        // não fecha em cima dela
        if (doorOpen && Math.abs(here.z + 12.3) < 0.75 && Math.abs(here.x - 3.2) < 0.8) return;
        doorOpen = !doorOpen;
        homeDoor.setEnabled(!doorOpen);
      },
    },
    ...cabins.flatMap((lift): Interactable[] => [
      {
        position: new THREE.Vector3(9.98, 1.15, lift.z + 0.6),
        prompt: () => (liftOpen || travel || inCabin() ? null : 'Chamar o elevador'),
        use() {
          playDing();
          setLift(true);
        },
      },
      {
        position: new THREE.Vector3(10.75, 1.2, lift.z + 0.98),
        prompt: () => (travel || !inCabin() ? null : 'Escolher o andar'),
        use() {
          document.exitPointerLock();
          panel.hidden = false;
        },
      },
    ]),
  ];

  return {
    interactables,
    /** Devolve quanto a Carol deve ser deslocada em z quando o elevador troca de área. */
    update(dt: number, carol: THREE.Vector3) {
      here = carol;
      time += dt;
      leisure.update(time);
      // ao ar livre a névoa começa mais longe, para dar para ver o terraço e o céu
      const fog = scene.fog as THREE.Fog;
      const outdoors = areaOf(floor) === 1;
      fog.near = outdoors ? 12 : 6;
      fog.far = outdoors ? 40 : 18;
      if (!inCabin()) panel.hidden = true;
      let shift = 0;
      if (travel) {
        travel.time += dt;
        const done = Math.min(travel.time / travel.duration, 1);
        const from = FLOOR_NAMES.indexOf(floor);
        showFloor(FLOOR_NAMES[Math.round(THREE.MathUtils.lerp(from, FLOOR_NAMES.indexOf(travel.to), done))]);
        if (done === 1) {
          shift = AREA_DZ[areaOf(travel.to)] - AREA_DZ[areaOf(floor)];
          setFloor(travel.to);
          travel = null;
          playDing();
          setLift(true);
        }
      }
      hinge.rotation.y = THREE.MathUtils.damp(hinge.rotation.y, doorOpen ? -1.65 : 0, 4, dt);
      cabins.forEach((lift, i) => {
        const open = liftOpen && i === areaOf(floor);
        for (const leaf of lift.leaves) {
          leaf.mesh.position.z = THREE.MathUtils.damp(leaf.mesh.position.z, lift.z + leaf.side * (open ? 1.05 : 0.35), 5, dt);
        }
      });
      return shift;
    },
  };
}
