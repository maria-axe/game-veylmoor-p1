import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { model, photo } from './assets';
import { buildSky } from './sky';

export interface Interactable {
  readonly position: THREE.Vector3;
  /** Texto do botão; null quando não há o que fazer. */
  prompt(): string | null;
  use(): void;
}

type Vec3 = [number, number, number];

interface Placement {
  x: number;
  z: number;
  /** Altura da base. */
  y?: number;
  turn?: number;
  scale?: number;
  solid?: boolean;
}

const mat = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...params });

/** Sorteio com semente: os livros ficam sempre no mesmo lugar. */
let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Imagem desenhada por código: quadros, desenhos e tapete. */
function drawn(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Desenho a lápis da cabana do pesadelo, sempre um pouco diferente. */
const sketch = (index: number) =>
  drawn(150, 200, (ctx) => {
    ctx.fillStyle = '#b3a88e';
    ctx.fillRect(0, 0, 150, 200);
    ctx.strokeStyle = 'rgba(25,18,12,0.75)';
    const line = (x1: number, y1: number, x2: number, y2: number) => {
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        ctx.moveTo(x1 + random() * 3, y1 + random() * 3);
        ctx.lineTo(x2 + random() * 3, y2 + random() * 3);
        ctx.stroke();
      }
    };
    for (let i = 0; i < 9 + index; i++) {
      const x = random() * 150;
      line(x, 30 + random() * 40, x, 160);
      line(x, 70, x - 12, 55);
      line(x, 95, x + 13, 80);
    }
    ctx.fillStyle = '#b3a88e';
    ctx.fillRect(40, 95, 70, 65);
    line(45, 160, 45, 120);
    line(105, 160, 105, 120);
    line(38, 122, 75, 95);
    line(75, 95, 112, 122);
    line(45, 160, 105, 160);
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(67, 132, 16, 28);
    // rabiscos nervosos, cada vez mais fortes
    for (let i = 0; i < index * 5; i++) line(random() * 150, random() * 200, random() * 150, random() * 200);
  });

/** Pintura escura para as molduras: paisagem de floresta com lua. */
const painting = (width: number, height: number) =>
  drawn(width, height, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#22303a');
    sky.addColorStop(0.65, '#8a7a58');
    sky.addColorStop(1, '#14100a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#d8cfa8';
    ctx.beginPath();
    ctx.arc(width * 0.7, height * 0.22, height * 0.06, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 70; i++) {
      const x = random() * width;
      const base = height * (0.66 + random() * 0.3);
      const tall = height * (0.15 + random() * 0.35);
      ctx.fillStyle = `rgba(${10 + random() * 20},${18 + random() * 20},14,0.92)`;
      ctx.beginPath();
      ctx.moveTo(x, base - tall);
      ctx.lineTo(x + tall * 0.2, base);
      ctx.lineTo(x - tall * 0.2, base);
      ctx.fill();
    }
  });

/** Tapete com bordas e losangos. */
const carpet = () =>
  drawn(512, 384, (ctx) => {
    ctx.fillStyle = '#4a1516';
    ctx.fillRect(0, 0, 512, 384);
    for (const [inset, color, width] of [[14, '#b39a68', 6], [30, '#1b1420', 16], [50, '#8a6a42', 4]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, 512 - inset * 2, 384 - inset * 2);
    }
    for (let x = 90; x < 440; x += 55) {
      for (let y = 90; y < 310; y += 50) {
        const centre = Math.hypot(x - 256, y - 192) < 90;
        ctx.fillStyle = centre ? '#6e4a30' : '#2a1622';
        ctx.beginPath();
        ctx.moveTo(x, y - 18);
        ctx.lineTo(x + 20, y);
        ctx.lineTo(x, y + 18);
        ctx.lineTo(x - 20, y);
        ctx.fill();
      }
    }
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = random() < 0.6 ? 'rgba(0,0,0,0.25)' : 'rgba(255,230,200,0.12)';
      ctx.fillRect(random() * 512, random() * 384, 2, 2);
    }
  });

export function buildRoom(scene: THREE.Scene, world: RAPIER.World, onDoorOpen: () => void) {
  const floor = photo('floor', 3, 3, 0xb8a594);
  floor.roughness = 0.6;
  const trim = mat({ color: 0x1f130c, roughness: 0.5 });
  const brass = mat({ color: 0xb08d4a, metalness: 0.8, roughness: 0.35 });
  const paper = mat({ color: 0xbfb6a0, roughness: 1 });

  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, pos: Vec3, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (size: Vec3, material: THREE.Material, pos: Vec3, parent?: THREE.Object3D) => mesh(new THREE.BoxGeometry(...size), material, pos, parent);
  const solid = (size: Vec3, pos: Vec3) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos));
  /** Só as paredes e a porta empurram a câmera; móveis não. */
  const walls = new Set<number>();
  const wall = (size: Vec3, pos: Vec3) => {
    const length = Math.max(size[0], size[2]);
    box(size, photo('wall', length / 2, size[1] / 2, 0x9a948a), pos).castShadow = false;
    walls.add(solid(size, pos).handle);
  };

  // Casca do quarto: x de -2.6 a 2.6, z de -2.5 a 2.8. A porta fica em x = 0.6.
  box([5.2, 0.2, 5.3], floor, [0, -0.1, 0.15]);
  solid([5.2, 0.2, 5.3], [0, -0.1, 0.15]);
  box([5.2, 0.1, 5.3], mat({ color: 0x55504a }), [0, 2.75, 0.15]).castShadow = false;
  wall([5.2, 2.7, 0.2], [0, 1.35, 2.9]);
  wall([0.2, 2.7, 5.3], [-2.7, 1.35, 0.15]);
  wall([0.2, 2.7, 5.3], [2.7, 1.35, 0.15]);
  wall([2.6, 2.7, 0.2], [-1.3, 1.35, -2.6]);
  wall([1.4, 2.7, 0.2], [1.9, 1.35, -2.6]);
  wall([1.2, 0.5, 0.2], [0.6, 2.45, -2.6]);
  // Rodapés e sanca
  for (const [x, z, w, d] of [[0, 2.78, 5.2, 0.04], [-2.58, 0.15, 0.04, 5.3], [2.58, 0.15, 0.04, 5.3], [-1.3, -2.48, 2.6, 0.04], [1.9, -2.48, 1.4, 0.04]]) {
    box([w, 0.14, d], trim, [x, 0.07, z]);
    box([w, 0.08, d], trim, [x, 2.66, z]);
  }

  // Corredor atrás da porta
  box([1.6, 0.2, 3.6], floor, [0.6, -0.1, -4.3]);
  solid([1.6, 0.2, 3.6], [0.6, -0.1, -4.3]);
  wall([0.2, 2.7, 3.4], [-0.2, 1.35, -4.4]);
  wall([0.2, 2.7, 3.4], [1.4, 1.35, -4.4]);
  wall([1.6, 2.7, 0.2], [0.6, 1.35, -6.1]);

  // ---------- Móveis e objetos ----------
  const loading: Promise<unknown>[] = [];

  /** Coloca o modelo pelo centro e pela base, sem depender da origem do arquivo. */
  const place = (name: string, { x, z, y = 0, turn = 0, scale = 1, solid: isSolid = false }: Placement) => {
    const promise = model(name).then((object) => {
      object.rotation.y = turn;
      object.scale.setScalar(scale);
      const bounds = new THREE.Box3().setFromObject(object);
      const center = bounds.getCenter(new THREE.Vector3());
      object.position.set(x - center.x, y - bounds.min.y, z - center.z);
      scene.add(object);
      object.updateMatrixWorld(true);
      if (isSolid) {
        const size = bounds.getSize(new THREE.Vector3());
        solid([size.x, size.y, size.z], [x, y + size.y / 2, z]);
      }
      return object;
    });
    loading.push(promise);
    return promise;
  };

  const bookColors = [0x5a1f1a, 0x1f3040, 0x2f3b24, 0x6b4a22, 0x2a1d2e, 0x7a6a50, 0x161616, 0x8a3a20];
  const bookMaterials = bookColors.map((color) => mat({ color, roughness: 0.65 }));

  /** Uma fileira de livros de tamanhos diferentes, alguns tombados. Junta tudo numa malha por cor. */
  const bookRow = (x: number, y: number, z: number, width: number, maxHeight: number) => {
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const add = (material: THREE.Material, geometry: THREE.BufferGeometry) => parts.set(material, [...(parts.get(material) ?? []), geometry]);
    let at = -width / 2;
    while (at < width / 2 - 0.05) {
      if (random() < 0.08) at += 0.08 + random() * 0.1; // vão
      const thick = 0.022 + random() * 0.035;
      const height = maxHeight * (0.6 + random() * 0.38);
      const depth = 0.13 + random() * 0.05;
      const lean = random() < 0.07 ? 0.25 : 0;
      if (lean) at += height * 0.12;
      const settle = (geometry: THREE.BufferGeometry) => geometry.rotateZ(lean).translate(x + at + thick / 2, y + height / 2, z + (random() - 0.5) * 0.02);
      add(bookMaterials[Math.floor(random() * bookMaterials.length)], settle(new THREE.BoxGeometry(thick, height, depth)));
      add(brass, settle(new THREE.BoxGeometry(thick + 0.001, 0.012, 0.002).translate(0, -height * 0.22, depth / 2))); // faixa na lombada
      at += thick + 0.003;
    }
    for (const [material, geometries] of parts) mesh(mergeGeometries(geometries), material, [0, 0, 0]);
  };

  /** Procura as prateleiras do modelo com um raio de cima para baixo. */
  const shelfHeights = (object: THREE.Object3D, x: number, z: number) => {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
    const normal = new THREE.Vector3();
    const heights: number[] = [];
    for (const hit of ray.intersectObject(object, true)) {
      normal.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld);
      const y = hit.point.y;
      if (normal.y > 0.8 && y > 0.05 && y < 1.9 && heights.every((other) => Math.abs(other - y) > 0.2)) heights.push(y);
    }
    return heights.sort((a, b) => a - b);
  };

  // Cama, com mesa de cabeceira, despertador e porta-retrato
  place('GothicBed_01', { x: -1.55, z: 0.95, turn: Math.PI / 2, solid: true });
  place('painted_wooden_nightstand', { x: -2.3, z: -0.35, turn: Math.PI / 2, solid: true });
  place('vintage_oil_lamp', { x: -2.38, z: -0.46, y: 0.62, scale: 0.62 });
  place('alarm_clock_01', { x: -2.2, z: -0.22, y: 0.62, turn: Math.PI / 2 });
  place('standing_picture_frame_01', { x: -2.42, z: -0.18, y: 0.62, turn: Math.PI / 2 });
  place('hanging_picture_frame_01', { x: -2.58, z: 0.95, y: 1.45, turn: Math.PI / 2 });
  mesh(new THREE.PlaneGeometry(0.46, 0.7), mat({ map: painting(330, 500) }), [-2.562, 1.87, 0.95]).rotation.y = Math.PI / 2;

  // Estantes cheias de livros
  place('wooden_bookshelf_worn', { x: -1.75, z: -2.2, solid: true }).then((shelf) => {
    for (const [i, y] of shelfHeights(shelf, -1.75, -2.15).entries()) {
      bookRow(-1.75 + (i % 2 ? 0.12 : -0.08), y, -2.17, i % 2 ? 0.8 : 1, 0.3);
    }
  });
  place('Shelf_01', { x: 1.95, z: -2.35, solid: true }).then((shelf) => {
    for (const [i, y] of shelfHeights(shelf, 1.95, -2.35).entries()) {
      if (i === 2) {
        place('book_encyclopedia_set_01', { x: 1.95, z: -2.36, y });
      } else bookRow(1.95 + (i % 2 ? -0.15 : 0.12), y, -2.36, 0.6, 0.27);
    }
  });

  // Instrumento: ukulele pendurado na parede
  place('Ukulele_01', { x: -0.55, z: -2.44, y: 1.15, scale: 1.25 });
  box([0.06, 0.04, 0.09], brass, [-0.55, 1.83, -2.46]);
  place('hanging_picture_frame_02', { x: -0.55, z: -2.48, y: 1.95, scale: 0.7 });
  mesh(new THREE.PlaneGeometry(0.43, 0.26), mat({ map: painting(430, 260) }), [-0.55, 2.125, -2.462]);

  // Escrivaninha sob a janela
  place('WoodenTable_03', { x: 2.25, z: 1.2, turn: -Math.PI / 2, solid: true }).then((desk) => {
    const top = new THREE.Box3().setFromObject(desk).max.y;
    place('desk_lamp_arm_01', { x: 2.33, z: 1.68, y: top, turn: Math.PI, scale: 0.7 });
    place('book_encyclopedia_set_01', { x: 2.4, z: 0.85, y: top, turn: -Math.PI / 2, scale: 0.85 });
    place('Camera_01', { x: 2.1, z: 0.75, y: top, turn: 0.6 });
    for (let i = 0; i < 7; i++) {
      box([0.21, 0.002, 0.29], paper, [2.05 + random() * 0.2, top + 0.002 * (i + 1), 1.15 + random() * 0.3]).rotation.y = random() * 1.4;
    }
  });
  place('painted_wooden_chair_01', { x: 1.65, z: 1.15, turn: Math.PI / 2 + 0.25, solid: true });

  // Cômoda com espelho, vaso e castiçais
  place('GothicCommode_01', { x: 2.28, z: -1.2, turn: -Math.PI / 2, solid: true }).then((commode) => {
    const top = new THREE.Box3().setFromObject(commode).max.y;
    place('ceramic_vase_01', { x: 2.3, z: -1.65, y: top, scale: 0.8 });
    place('brass_candleholders', { x: 2.33, z: -0.98, y: top, turn: -Math.PI / 2, scale: 0.42 });
  });
  // Espelho de corpo inteiro, entre a cômoda e a escrivaninha
  const glass = new Reflector(new THREE.PlaneGeometry(0.72, 1.8), {
    color: 0x8a8f94,
    // no celular, reflexo com menos resolução
    textureWidth: matchMedia('(pointer: coarse)').matches ? 256 : 640,
    textureHeight: matchMedia('(pointer: coarse)').matches ? 640 : 1600,
  });
  glass.position.set(2.555, 1.02, -0.16);
  glass.rotation.y = -Math.PI / 2;
  scene.add(glass);
  for (const z of [-0.55, 0.23]) box([0.07, 1.92, 0.07], trim, [2.56, 1.02, z]);
  for (const y of [0.09, 1.95]) box([0.07, 0.08, 0.85], trim, [2.56, y, -0.16]);

  // Canto de leitura, planta e livros empilhados no chão
  place('ArmChair_01', { x: -1.95, z: 2.25, turn: Math.PI * 0.75, solid: true });
  place('potted_plant_02', { x: 2.15, z: 2.35, solid: true });
  for (const [x, z, count] of [[-1.1, 2.5, 7], [-0.82, 2.55, 4], [-2.35, -1.45, 9], [1.25, -2.25, 5]]) {
    let y = 0;
    for (let i = 0; i < count; i++) {
      const height = 0.03 + random() * 0.03;
      const book = mesh(new RoundedBoxGeometry(0.2 + random() * 0.07, height, 0.15 + random() * 0.05, 2, 0.005), bookMaterials[Math.floor(random() * 8)], [x, y + height / 2, z]);
      book.rotation.y = (random() - 0.5) * 0.8;
      y += height;
    }
  }
  // Desenhos que a Carol fez da cabana, pregados na parede
  for (let i = 0; i < 9; i++) {
    const z = -1.9 + i * 0.17;
    const y = 1.3 + random() * 0.75;
    const sheet = mesh(new THREE.PlaneGeometry(0.15, 0.2), mat({ map: sketch(i), roughness: 1 }), [-2.592, y, z]);
    sheet.rotation.set(0, Math.PI / 2, (random() - 0.5) * 0.3, 'YXZ');
    mesh(new THREE.SphereGeometry(0.008, 8, 6), mat({ color: 0x8a1a1a }), [-2.585, y + 0.085, z]);
  }

  // Tapete
  const rug = mesh(new RoundedBoxGeometry(2.1, 0.02, 1.6, 2, 0.008), mat({ map: carpet(), roughness: 1 }), [0.15, 0.008, 0.3]);
  rug.castShadow = false;

  // ---------- Janela com luar e cortinas ----------
  buildSky(scene);
  for (const y of [0.98, 1.6, 2.22]) box([0.08, 0.06, 1.2], trim, [2.57, y, 1.2]);
  for (const z of [0.62, 1.2, 1.78]) box([0.08, 1.3, 0.05], trim, [2.57, 1.6, z]);
  const curtain = photo('wool', 2, 3, 0x6a2a32);
  curtain.side = THREE.DoubleSide;
  for (const z of [0.42, 1.98]) {
    // tecido em pregas
    const cloth = new THREE.PlaneGeometry(0.42, 1.95, 30, 1);
    const points = cloth.attributes.position;
    for (let i = 0; i < points.count; i++) points.setZ(i, Math.sin(points.getX(i) * 62) * 0.035);
    cloth.computeVertexNormals();
    mesh(cloth, curtain, [2.47, 1.42, z]).rotation.y = -Math.PI / 2;
  }
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 8), brass, [2.47, 2.42, 1.2]).rotation.x = Math.PI / 2;
  const moon = new THREE.SpotLight(0x8aa4e0, 22, 9, 0.65, 0.6);
  moon.position.set(2.45, 2.2, 1.2);
  moon.target.position.set(0, 0, 0.2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(512, 512);
  moon.shadow.bias = -0.002;
  scene.add(moon, moon.target);

  // ---------- Porta ----------
  for (const x of [-0.04, 1.24]) box([0.08, 2.24, 0.26], trim, [x, 1.12, -2.6]);
  box([1.36, 0.08, 0.26], trim, [0.6, 2.22, -2.6]);
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, -2.6);
  scene.add(pivot);
  const doorWood = photo('floor', 0.5, 1, 0x6a5040);
  box([1.2, 2.18, 0.07], doorWood, [0.6, 1.09, 0], pivot);
  for (const y of [0.55, 1.55]) box([0.85, 0.75, 0.02], doorWood, [0.6, y, 0.045], pivot);
  mesh(new THREE.SphereGeometry(0.045, 16, 12), brass, [1.07, 1.05, 0.09], pivot);
  const doorCollider = solid([1.2, 2.2, 0.08], [0.6, 1.1, -2.6]);
  walls.add(doorCollider.handle);

  // ---------- Luzes ----------
  scene.add(new THREE.HemisphereLight(0x8090bc, 0x2a2018, 1.4));
  const corridorLight = new THREE.PointLight(0x7f90c0, 2.5, 5);
  corridorLight.position.set(0.6, 2.4, -5.2);
  scene.add(corridorLight);
  const deskLight = new THREE.PointLight(0xffc880, 1.2, 3);
  deskLight.position.set(2.1, 1.25, 1.45);
  scene.add(deskLight);
  const lampLight = new THREE.PointLight(0xffa548, 0, 9);
  lampLight.position.set(-2.15, 1.25, -0.4);
  // no celular, sem a sombra do abajur: ela redesenha o quarto seis vezes por quadro
  lampLight.castShadow = !matchMedia('(pointer: coarse)').matches;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.004;
  scene.add(lampLight);
  const flame = mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc060 }), [-2.38, 0.9, -0.46]);
  flame.scale.y = 1.8;
  flame.visible = false;

  let lampOn = false;
  let doorOpen = false;

  const interactables: Interactable[] = [
    {
      position: new THREE.Vector3(-2.3, 0.9, -0.35),
      prompt: () => (lampOn ? 'Apagar lamparina' : 'Acender lamparina'),
      use() {
        lampOn = !lampOn;
        lampLight.intensity = lampOn ? 8 : 0;
        flame.visible = lampOn;
      },
    },
    {
      position: new THREE.Vector3(0.6, 1.1, -2.6),
      prompt: () => (doorOpen ? null : 'Abrir porta'),
      use() {
        doorOpen = true;
        world.removeCollider(doorCollider, false);
        onDoorOpen();
      },
    },
  ];

  return {
    interactables,
    walls,
    /** Resolve quando todos os móveis chegaram. */
    ready: Promise.all(loading),
    update(dt: number) {
      if (doorOpen) pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, 1.6, 2, dt);
    },
  };
}
