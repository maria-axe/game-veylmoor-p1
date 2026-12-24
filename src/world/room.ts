import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildApartment } from './apartment';
import { carpet, painting, sketch } from './art';
import { photo } from './assets';
import { createBuilder, mat } from './builder';
import { buildDesk, DESK_TOP } from './desk';
import { buildSky } from './sky';

export interface Interactable {
  readonly position: THREE.Vector3;
  /** Texto do botão; null quando não há o que fazer. */
  prompt(): string | null;
  use(): void;
}

export function buildRoom(scene: THREE.Scene, world: RAPIER.World) {
  const b = createBuilder(scene, world);
  const { random, trim, brass, mesh, box, solid, wall, walls, place, loading, bookRow, bookMaterials, shelfHeights } = b;
  const floor = photo('floor', 3, 3, 0xb8a594);
  floor.roughness = 0.6;
  const paper = mat({ color: 0xbfb6a0, roughness: 1 });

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
  const computer = buildDesk(b);
  place('desk_lamp_arm_01', { x: 2.33, z: 1.68, y: DESK_TOP, turn: Math.PI, scale: 0.7 });
  place('book_encyclopedia_set_01', { x: 2.4, z: 0.85, y: DESK_TOP, turn: -Math.PI / 2, scale: 0.85 });
  place('Camera_01', { x: 2.1, z: 0.75, y: DESK_TOP, turn: 0.6 });
  for (let i = 0; i < 7; i++) {
    box([0.21, 0.002, 0.29], paper, [2.05 + random() * 0.2, DESK_TOP + 0.002 * (i + 1), 1.15 + random() * 0.3]).rotation.y = random() * 1.4;
  }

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
  place('potted_plant_02', { x: 0.1, z: 2.55, solid: true });
  for (const [x, z, count] of [[-1.1, 2.5, 7], [-0.82, 2.55, 4], [-2.35, -1.45, 9], [1.25, -2.25, 5]]) {
    let y = 0;
    for (let i = 0; i < count; i++) {
      const height = 0.03 + random() * 0.03;
      const book = mesh(new RoundedBoxGeometry(0.2 + random() * 0.07, height, 0.15 + random() * 0.05, 2, 0.005), bookMaterials[Math.floor(random() * 8)], [x, y + height / 2, z]);
      book.rotation.y = (random() - 0.5) * 0.8;
      y += height;
    }
    solid([0.28, y, 0.2], [x, y / 2, z]);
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
  buildSky(scene, { x: 2.595, y: 1.6, z: 1.2 });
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

  const home = buildApartment(b);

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
        // a folha aberta fica no corredor e também não se atravessa
        walls.add(solid([0.08, 2.2, 1.2], [-0.02, 1.1, -3.2]).handle);
      },
    },
    computer,
    ...home.interactables,
  ];

  return {
    interactables,
    walls,
    /** Resolve quando todos os móveis chegaram. */
    ready: Promise.all(loading),
    /** Desenha cada espelho uma vez antes do jogo, para o reflexo não demorar na primeira vez. */
    warmUp(renderer: THREE.WebGLRenderer) {
      const eye = new THREE.PerspectiveCamera(80, 1, 0.1, 200);
      // um quadro sem descartar nada envia todas as texturas e formas para a placa de vídeo
      const culled: THREE.Object3D[] = [];
      scene.traverse((object) => {
        if (object.frustumCulled) culled.push(object);
        object.frustumCulled = false;
      });
      eye.position.set(0, 2, 1);
      renderer.render(scene, eye);
      culled.forEach((object) => (object.frustumCulled = true));
      for (const mirror of [glass, home.mirror]) {
        mirror.visible = true;
        eye.position.set(0, 0, 1.2).applyQuaternion(mirror.quaternion).add(mirror.position);
        eye.lookAt(mirror.position);
        renderer.render(scene, eye);
      }
    },
    update(dt: number, carol: THREE.Vector3) {
      const shift = home.update(dt, carol);
      glass.visible = glass.position.distanceToSquared(carol) < 14;
      if (doorOpen) pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, 1.6, 2, dt);
      return shift;
    },
  };
}
