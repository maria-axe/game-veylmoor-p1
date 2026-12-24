import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { playSwitch } from '../audio/click';
import { carpet, painting } from './art';
import { photo } from './assets';
import { buildBuilding } from './building';
import { mat, type Builder, type Vec3 } from './builder';
import type { Interactable } from './room';
import { buildSky } from './sky';

const touch = () => matchMedia('(pointer: coarse)').matches;

/**
 * Corredor, banheiro, cozinha e sala.
 * Planta (x, z): corredor de -0.4 a 1.8; banheiro à esquerda, cozinha à direita, sala no fim.
 */
export function buildApartment(b: Builder) {
  const { scene, trim, brass, mesh, box, solid, wall, place, random } = b;
  const white = mat({ color: 0xd9d6cf, roughness: 0.25 });
  const steel = mat({ color: 0x9aa0a4, metalness: 0.9, roughness: 0.3 });
  const dark = mat({ color: 0x17120f, roughness: 0.6 });
  const soft = (size: Vec3, material: THREE.Material, pos: Vec3, radius = 0.04) => mesh(new RoundedBoxGeometry(...size, 3, radius), material, pos);
  const cylinder = (top: number, bottom: number, height: number, material: THREE.Material, pos: Vec3) =>
    mesh(new THREE.CylinderGeometry(top, bottom, height, 24), material, pos);

  /** Piso e teto de um cômodo, do canto (x0, z0) ao canto (x1, z1). */
  const shell = (x0: number, x1: number, z0: number, z1: number, floor: THREE.Material) => {
    const size: Vec3 = [x1 - x0, 0.2, z1 - z0];
    const centre: Vec3 = [(x0 + x1) / 2, -0.1, (z0 + z1) / 2];
    box(size, floor, centre);
    solid(size, centre);
    box([size[0], 0.1, size[2]], mat({ color: 0x55504a }), [centre[0], 2.75, centre[2]]).castShadow = false;
  };
  /** Rodapé e sanca ao longo de um trecho de parede. */
  const skirting = (x0: number, x1: number, z0: number, z1: number) => {
    const size: Vec3 = [Math.max(x1 - x0, 0.03), 0.12, Math.max(z1 - z0, 0.03)];
    for (const y of [0.06, 2.66]) box(size, trim, [(x0 + x1) / 2, y, (z0 + z1) / 2]);
  };
  const frame = (x: number, y: number, z: number, turn: number, width: number, height: number) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = turn;
    scene.add(group);
    box([width + 0.08, height + 0.08, 0.035], trim, [0, 0, 0], group);
    box([width + 0.02, height + 0.02, 0.008], brass, [0, 0, 0.018], group);
    mesh(new THREE.PlaneGeometry(width, height), mat({ map: painting(Math.round(width * 500), Math.round(height * 500)) }), [0, 0, 0.024], group);
  };
  // Cada luz a mais pesa em todos os pixels. Os cômodos só descrevem as suas luzes, e
  // quatro luzes de verdade vão para as mais próximas da Carol (a quantidade não muda,
  // então o three não precisa recompilar os materiais).
  type Room = 'quarto' | 'corredor' | 'banheiro' | 'cozinha' | 'sala';
  // o quarto começa só com o abajur e a lamparina
  const on: Record<Room, boolean> = { quarto: false, corredor: true, banheiro: false, cozinha: true, sala: true };
  const lights: { position: THREE.Vector3; color: number; intensity: number; distance: number; room?: Room }[] = [];
  /** Sem "room", a luz não tem interruptor (luar, TV). */
  const light = (color: number, intensity: number, distance: number, pos: Vec3, room?: Room) => {
    const source = { position: new THREE.Vector3(...pos), color, intensity, distance, room };
    lights.push(source);
    return source;
  };
  const pool = Array.from({ length: 5 }, () => {
    const lamp = new THREE.PointLight(0xffffff, 0, 5, 1.6);
    scene.add(lamp);
    return lamp;
  });

  // soleiras: o chão continua por baixo de cada porta
  const boards = photo('floor', 0.5, 0.5, 0xa89080);
  for (const [size, pos] of [
    [[0.2, 0.2, 1], [-0.5, -0.1, -4.1]],
    [[0.2, 0.2, 1.4], [1.9, -0.1, -4.7]],
    [[2.2, 0.2, 0.2], [0.7, -0.1, -7.3]],
  ] as [Vec3, Vec3][]) {
    box(size, boards, pos);
    solid(size, pos);
  }

  // ---------- Corredor ----------
  shell(-0.4, 1.8, -7.2, -2.7, photo('floor', 1.2, 2.4, 0xb8a594));
  wall([0.2, 2.7, 2.6], [-0.5, 1.35, -5.9]);
  wall([0.2, 2.7, 0.9], [-0.5, 1.35, -3.15]);
  wall([0.2, 0.5, 1], [-0.5, 2.45, -4.1]); // verga da porta do banheiro
  wall([0.2, 2.7, 1.8], [1.9, 1.35, -6.3]);
  wall([0.2, 2.7, 1.3], [1.9, 1.35, -3.35]);
  wall([0.2, 0.4, 1.4], [1.9, 2.5, -4.7]);
  skirting(-0.4, -0.37, -7.2, -4.6);
  skirting(1.77, 1.8, -7.2, -5.4);
  skirting(1.77, 1.8, -4, -2.7);
  for (const z of [-4.62, -3.58]) box([0.26, 2.24, 0.08], trim, [-0.5, 1.12, z]);
  for (const z of [-5.42, -3.98]) box([0.26, 2.34, 0.08], trim, [1.9, 1.17, z]);
  soft([0.9, 0.015, 3.4], mat({ map: carpet(), roughness: 1 }), [0.7, 0.008, -5], 0.005).castShadow = false;
  place('ClassicConsole_01', { x: 1.6, z: -6.4, turn: -Math.PI / 2, scale: 0.85, solid: true }).then((table) => {
    const top = new THREE.Box3().setFromObject(table).max.y;
    place('potted_plant_04', { x: 1.6, z: -6.7, y: top });
    place('wooden_bowl_01', { x: 1.58, z: -6.15, y: top, scale: 0.8 });
  });
  place('rubber_boots', { x: -0.2, z: -6.6, turn: Math.PI / 2, scale: 0.75, solid: true });
  place('wall_clock', { x: -0.37, z: -5.6, y: 1.75, turn: Math.PI / 2 });
  frame(-0.385, 1.55, -6.5, Math.PI / 2, 0.4, 0.55);
  frame(1.785, 1.55, -3.3, -Math.PI / 2, 0.5, 0.36);
  frame(1.785, 1.6, -6.4, -Math.PI / 2, 0.7, 0.5);
  place('modern_ceiling_lamp_01', { x: 0.7, z: -5.2, y: 2.05, scale: 0.7 });
  light(0xffc58a, 2.2, 5, [0.7, 1.95, -5.2], 'corredor');

  // ---------- Banheiro ----------
  shell(-3.4, -0.6, -5.6, -2.9, photo('bathfloor', 2, 2));
  const bathTile = (u: number) => photo('kitchentile', u * 1.5, 2.5, 0x93b0ab);
  wall([0.2, 2.7, 3], [-3.5, 1.35, -4.25], bathTile(2));
  wall([2.9, 2.7, 0.2], [-2.05, 1.35, -5.7], bathTile(2));
  wall([2.9, 2.7, 0.2], [-2.05, 1.35, -2.8], bathTile(2));
  // azulejo por dentro da parede do corredor
  box([0.02, 2.7, 1], bathTile(0.7), [-0.61, 1.35, -5.1]);
  box([0.02, 2.7, 0.7], bathTile(0.5), [-0.61, 1.35, -3.25]);

  // banheira com cortina
  soft([1.7, 0.1, 0.75], white, [-2.45, 0.08, -5.18]);
  soft([1.7, 0.55, 0.09], white, [-2.45, 0.32, -4.85]);
  soft([1.7, 0.55, 0.09], white, [-2.45, 0.32, -5.52]);
  for (const x of [-3.33, -1.57]) soft([0.09, 0.55, 0.75], white, [x, 0.32, -5.18]);
  const water = mat({ color: 0x1b2a26, roughness: 0.05, metalness: 0.4 });
  box([1.6, 0.01, 0.6], water, [-2.45, 0.34, -5.18]);
  cylinder(0.015, 0.015, 0.5, steel, [-3.3, 0.85, -5.18]);
  solid([1.8, 0.6, 0.8], [-2.45, 0.3, -5.2]);
  cylinder(0.012, 0.012, 2.9, steel, [-2.05, 2.05, -4.8]).rotation.z = Math.PI / 2;
  const curtain = mat({ color: 0x8c9a92, side: THREE.DoubleSide, roughness: 0.6, transparent: true, opacity: 0.92 });
  const cloth = new THREE.PlaneGeometry(0.8, 1.75, 50, 1);
  const folds = cloth.attributes.position;
  for (let i = 0; i < folds.count; i++) folds.setZ(i, Math.sin(folds.getX(i) * 40) * 0.05);
  cloth.computeVertexNormals();
  mesh(cloth, curtain, [-1.95, 1.16, -4.8]);

  // vaso: bacia torneada, assento, tampa levantada e caixa acoplada
  const profile = [[0.001, 0], [0.11, 0], [0.12, 0.03], [0.085, 0.1], [0.09, 0.18], [0.15, 0.27], [0.19, 0.36], [0.195, 0.4], [0.155, 0.4], [0.13, 0.33], [0.07, 0.27], [0.001, 0.26]];
  const bowl = mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 40), white, [-1.35, 0, -3.36]);
  bowl.scale.z = 1.25; // oval
  const bowlWater = mat({ color: 0x4f8f9e, emissive: 0x0d2a30, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.85 });
  const surface = mesh(new THREE.CircleGeometry(0.128, 40), bowlWater, [-1.35, 0.335, -3.36]);
  surface.rotation.x = -Math.PI / 2;
  surface.scale.y = 1.25;
  const seat = mesh(new THREE.TorusGeometry(0.17, 0.028, 12, 48), white, [-1.35, 0.41, -3.36]);
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1, 1.25, 0.6);
  const lid = cylinder(0.185, 0.185, 0.025, white, [-1.35, 0.63, -3.13]);
  lid.rotation.x = Math.PI / 2 - 0.08;
  lid.scale.z = 1.2;
  soft([0.22, 0.38, 0.22], white, [-1.35, 0.2, -3.09]); // pé até a parede
  soft([0.46, 0.36, 0.18], white, [-1.35, 0.6, -2.995], 0.03);
  soft([0.49, 0.045, 0.2], white, [-1.35, 0.8, -2.995], 0.015);
  cylinder(0.022, 0.022, 0.02, steel, [-1.35, 0.83, -2.995]);
  // papel higiênico
  cylinder(0.06, 0.06, 0.11, mat({ color: 0xe8e4da, roughness: 1 }), [-0.93, 0.7, -2.98]).rotation.z = Math.PI / 2;
  solid([0.48, 0.6, 0.72], [-1.35, 0.3, -3.25]);

  // pia com armário e espelho, de frente para a porta
  soft([0.46, 0.72, 0.8], dark, [-3.16, 0.4, -4.1], 0.02);
  for (const z of [-4.3, -3.9]) mesh(new THREE.SphereGeometry(0.018, 10, 8), brass, [-2.91, 0.55, z]);
  soft([0.52, 0.09, 0.86], white, [-3.14, 0.81, -4.1]);
  cylinder(0.2, 0.15, 0.03, mat({ color: 0xaeb4b2, roughness: 0.15 }), [-3.1, 0.855, -4.1]);
  cylinder(0.015, 0.02, 0.2, steel, [-3.33, 0.95, -4.1]);
  box([0.16, 0.025, 0.025], steel, [-3.26, 1.05, -4.1]);
  const mirror = new Reflector(new THREE.PlaneGeometry(0.66, 0.8), {
    color: 0x7f8a86,
    textureWidth: touch() ? 256 : 512,
    textureHeight: touch() ? 320 : 640,
  });
  mirror.position.set(-3.385, 1.55, -4.1);
  mirror.rotation.y = Math.PI / 2;
  scene.add(mirror);
  for (const z of [-4.46, -3.74]) box([0.05, 0.86, 0.05], trim, [-3.37, 1.55, z]);
  for (const y of [1.12, 1.98]) box([0.05, 0.05, 0.77], trim, [-3.37, y, -4.1]);
  solid([0.55, 0.9, 0.86], [-3.14, 0.45, -4.1]);
  // escova, frascos, toalha e cesto
  for (const [z, color, height] of [[-3.8, 0x3d6f7a, 0.17], [-3.74, 0x9a4a42, 0.12], [-4.44, 0xc9b58a, 0.14]]) {
    cylinder(0.028, 0.028, height, mat({ color, roughness: 0.3 }), [-3.2, 0.86 + height / 2, z]);
  }
  cylinder(0.01, 0.01, 0.5, steel, [-0.66, 1.3, -3.25]).rotation.x = Math.PI / 2;
  soft([0.03, 0.55, 0.36], mat({ color: 0x6b1f24, roughness: 1 }), [-0.67, 1.04, -3.25], 0.01);
  place('wicker_basket_01', { x: -0.85, z: -5.35, scale: 1.2, solid: true });
  soft([0.7, 0.02, 0.45], mat({ color: 0x3f4a47, roughness: 1 }), [-2.6, 0.012, -4.1], 0.008);
  light(0xbfe0d8, 1.8, 4, [-2, 2.4, -4], 'banheiro');

  // ---------- Cozinha ----------
  shell(2, 5.4, -7.2, -2.9, photo('kitchenfloor', 2, 2.5));
  const kitchenTile = () => photo('kitchentile', 2, 1.4, 0xc4bda8);
  wall([0.2, 2.7, 4.5], [5.5, 1.35, -5.05]);
  wall([3.5, 2.7, 0.2], [3.75, 1.35, -2.8]);
  box([0.02, 1.1, 4.3], kitchenTile(), [5.39, 1.45, -5.05]);

  // bancada com pia, ao longo da parede direita
  const cabinet = mat({ color: 0x46574e, roughness: 0.5 });
  const counter = mat({ color: 0x3b332c, roughness: 0.25 });
  box([0.6, 0.84, 2.1], cabinet, [5.1, 0.42, -4.9]);
  box([0.66, 0.05, 2.15], counter, [5.08, 0.87, -4.9]);
  for (let z = -5.7; z < -4; z += 0.52) {
    box([0.02, 0.7, 0.48], cabinet, [4.79, 0.44, z]);
    box([0.02, 0.02, 0.16], brass, [4.77, 0.72, z]);
  }
  box([0.4, 0.01, 0.5], steel, [5.08, 0.9, -5.2]);
  cylinder(0.015, 0.02, 0.28, steel, [5.3, 1.04, -5.2]);
  box([0.2, 0.025, 0.025], steel, [5.21, 1.18, -5.2]);
  solid([0.66, 0.9, 2.15], [5.1, 0.45, -4.9]);
  // armários altos
  box([0.36, 0.7, 2.1], cabinet, [5.23, 2.05, -4.9]);
  for (let z = -5.7; z < -4; z += 0.52) box([0.02, 0.1, 0.02], brass, [5.04, 1.8, z + 0.18]);

  place('electric_stove', { x: 5.05, z: -3.45, turn: -Math.PI / 2, solid: true }).then((stove) => {
    place('pot_enamel_01', { x: 5.05, z: -3.5, y: new THREE.Box3().setFromObject(stove).max.y - 0.02 });
  });
  place('vintage_microwave', { x: 5.1, z: -4.2, y: 0.9, turn: -Math.PI / 2, scale: 0.55 });
  place('vintage_electric_kettle', { x: 5.15, z: -5.75, y: 0.9 });

  // geladeira antiga
  const fridge = mat({ color: 0xc8cfc4, roughness: 0.25, metalness: 0.2 });
  soft([0.7, 1.75, 0.7], fridge, [5.03, 0.875, -6.7], 0.1);
  box([0.01, 0.012, 0.66], dark, [4.675, 1.2, -6.7]);
  for (const y of [0.95, 1.42]) box([0.04, 0.28, 0.035], steel, [4.66, y, -6.45]);
  solid([0.7, 1.75, 0.7], [5.03, 0.875, -6.7]);
  for (let i = 0; i < 5; i++) {
    box([0.005, 0.09, 0.07], mat({ color: [0xd9c46a, 0xc46a5a, 0x6a9ac4][i % 3] }), [4.672, 1.35 + random() * 0.3, -6.95 + random() * 0.4]);
  }

  // mesa encostada na parede do fundo, deixando o meio da cozinha livre
  place('dining_table', { x: 3.15, z: -6.74, scale: 0.6, solid: true }).then((table) => {
    const top = new THREE.Box3().setFromObject(table).max.y;
    place('wooden_bowl_01', { x: 3.05, z: -6.8, y: top });
    place('food_apple_01', { x: 3.03, z: -6.8, y: top + 0.04 });
    place('wine_bottles_01', { x: 3.25, z: -7.02, y: top, scale: 0.8 });
    place('russian_food_cans_01', { x: 2.7, z: -6.85, y: top });
    cylinder(0.035, 0.03, 0.12, mat({ color: 0xaecbd0, transparent: true, opacity: 0.45, roughness: 0.05 }), [3.5, top + 0.06, -6.65]); // copo
  });
  place('dining_chair_02', { x: 2.3, z: -6.74, turn: Math.PI / 2, solid: true });
  place('dining_chair_02', { x: 4.02, z: -6.74, turn: -Math.PI / 2, solid: true });

  frame(4.35, 1.6, -2.915, Math.PI, 0.45, 0.34);
  light(0xffd9a0, 2.6, 5.5, [3.5, 2.35, -5], 'cozinha');
  place('modern_ceiling_lamp_01', { x: 3.4, z: -5, y: 2.2, scale: 0.55 });

  // ---------- Sala ----------
  shell(-3, 5.4, -12.2, -7.4, photo('floor', 4, 2.4, 0xa89080));
  wall([2.7, 2.7, 0.2], [-1.75, 1.35, -7.3]);
  wall([3.7, 2.7, 0.2], [3.65, 1.35, -7.3]);
  wall([2.2, 0.35, 0.2], [0.7, 2.52, -7.3]);
  wall([0.2, 2.7, 5.1], [-3.1, 1.35, -9.8]);
  wall([0.2, 2.7, 5.1], [5.5, 1.35, -9.8]);
  // parede do fundo, com o vão da porta de entrada
  wall([5.9, 2.7, 0.2], [-0.25, 1.35, -12.3]);
  wall([1.9, 2.7, 0.2], [4.65, 1.35, -12.3]);
  wall([1, 0.45, 0.2], [3.2, 2.475, -12.3]);
  skirting(-3, -2.97, -12.2, -7.4);
  skirting(5.37, 5.4, -12.2, -7.4);
  skirting(-3, 2.65, -12.2, -12.17);
  skirting(3.75, 5.4, -12.2, -12.17);

  soft([3, 0.02, 2.4], mat({ map: carpet(), roughness: 1 }), [0.7, 0.01, -10.6], 0.008).castShadow = false;
  place('sofa_03', { x: 0.7, z: -9.2, turn: Math.PI, solid: true });
  place('throw_pillows_01', { x: 0.2, z: -9.15, y: 0.5, turn: Math.PI, scale: 0.8 });
  place('gothic_coffee_table', { x: 0.7, z: -10.62, scale: 0.48, solid: true }).then((table) => {
    const top = new THREE.Box3().setFromObject(table).max.y;
    place('wooden_bowl_01', { x: 0.5, z: -10.6, y: top, scale: 0.7 });
    place('book_encyclopedia_set_01', { x: 0.95, z: -10.5, y: top, turn: 0.5, scale: 0.6 });
  });
  place('ArmChair_01', { x: -1.7, z: -10.6, turn: Math.PI / 2 + 0.3, solid: true });

  // TV de tubo sobre o armário
  place('painted_wooden_cabinet', { x: 0.7, z: -11.85, scale: 0.6, solid: true }).then((stand) => {
    const top = new THREE.Box3().setFromObject(stand).max.y;
    place('Television_01', { x: 0.7, z: -11.83, y: top, scale: 1.15 });
    screen.position.y = top + 0.29;
    glow.position.y = top + 0.35;
  });
  const screenMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // chiado com faixas; às vezes aparece a silhueta da cabana
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        float grain = hash(floor(vUv * vec2(110.0, 80.0)) + fract(time) * 91.0);
        float bars = 0.75 + 0.25 * sin(vUv.y * 30.0 - time * 9.0);
        float value = grain * bars * 0.75;
        if (mod(time, 11.0) > 10.55) {
          vec2 p = vUv - 0.5;
          float roof = step(abs(p.x), (0.14 - p.y) * 1.1) * step(0.0, p.y) * step(p.y, 0.14);
          float walls = step(abs(p.x), 0.14) * step(-0.18, p.y) * step(p.y, 0.0);
          value *= 1.0 - 0.85 * max(roof, walls);
        }
        float edge = smoothstep(0.75, 0.25, length(vUv - 0.5));
        gl_FragColor = vec4(vec3(value * 0.85, value * 0.95, value) * edge, 1.0);
      }
    `,
  });
  const screen = mesh(new THREE.PlaneGeometry(0.42, 0.33), screenMaterial, [0.63, 0.95, -11.55]);
  screen.visible = false;
  const glow = light(0x9fb8ff, 0, 5, [0.7, 1.1, -11.2]);

  place('vintage_grandfather_clock_01', { x: -2.7, z: -11.6, turn: Math.PI / 4, solid: true });
  place('potted_plant_02', { x: 4.9, z: -11.7, solid: true });
  place('wooden_bookshelf_worn', { x: -2.75, z: -8.6, turn: Math.PI / 2, solid: true }).then((shelf) => {
    for (const y of b.shelfHeights(shelf, -2.7, -8.6)) b.bookRow(-2.73, y, -8.6, 0.8, 0.28, Math.PI / 2);
  });
  place('ClassicConsole_01', { x: 5.1, z: -8.2, turn: -Math.PI / 2, solid: true }).then((table) => {
    const top = new THREE.Box3().setFromObject(table).max.y;
    place('standing_picture_frame_01', { x: 5.15, z: -7.8, y: top, turn: -Math.PI / 2 });
    place('brass_candleholders', { x: 5.1, z: -8.5, y: top, turn: Math.PI / 2, scale: 0.4 });
  });
  frame(-1.1, 1.65, -12.185, 0, 0.7, 0.5);
  frame(2.0, 1.55, -12.185, 0, 0.45, 0.65);
  frame(-2.985, 1.6, -10.4, Math.PI / 2, 0.9, 0.6);
  frame(4.5, 1.65, -7.415, Math.PI, 0.6, 0.45);
  frame(-1.7, 1.55, -7.415, Math.PI, 0.45, 0.6);

  // janela da sala, com a mesma cidade
  buildSky(scene, { x: 5.395, y: 1.6, z: -10 });
  for (const y of [0.98, 1.6, 2.22]) box([0.08, 0.06, 1.2], trim, [5.37, y, -10]);
  for (const z of [-10.58, -10, -9.42]) box([0.08, 1.3, 0.05], trim, [5.37, 1.6, z]);
  const drape = photo('wool', 2, 3, 0x2f4a4a);
  drape.side = THREE.DoubleSide;
  for (const z of [-10.8, -9.2]) {
    const panel = new THREE.PlaneGeometry(0.45, 2, 30, 1);
    const points = panel.attributes.position;
    for (let i = 0; i < points.count; i++) points.setZ(i, Math.sin(points.getX(i) * 60) * 0.035);
    panel.computeVertexNormals();
    mesh(panel, drape, [5.27, 1.42, z]).rotation.y = -Math.PI / 2;
  }
  cylinder(0.015, 0.015, 2.2, brass, [5.27, 2.45, -10]).rotation.x = Math.PI / 2;

  // abajur de chão ao lado do sofá
  cylinder(0.16, 0.18, 0.03, brass, [2.5, 0.015, -9.2]);
  cylinder(0.015, 0.015, 1.45, brass, [2.5, 0.74, -9.2]);
  solid([0.36, 1.4, 0.36], [2.5, 0.7, -9.2]);
  const shade = mat({ color: 0x8a6a48, emissive: 0xffb060, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.3, 24, 1, true), shade, [2.5, 1.55, -9.2]).castShadow = false;
  light(0xffb060, 3, 6, [2.5, 1.5, -9.3], 'sala');
  light(0xffe0b0, 4, 6, [-0.2, 2.4, 0], 'quarto');
  light(0x6f86b8, 1.6, 5, [4.8, 1.8, -10]);

  // plafons: acendem junto com o interruptor do cômodo
  const plafon = (x: number, z: number) => {
    const glass = mat({ color: 0xcfc8b8, emissive: 0xffe2b8 });
    cylinder(0.17, 0.2, 0.07, glass, [x, 2.66, z]).castShadow = false;
    return glass;
  };
  const glowing: [Room, THREE.MeshStandardMaterial, number][] = [
    ['quarto', plafon(-0.2, 0), 0.9],
    ['banheiro', plafon(-2, -4), 0.9],
    ['sala', shade, 0.6],
  ];
  const showGlow = () => glowing.forEach(([room, material, strength]) => (material.emissiveIntensity = on[room] ? strength : 0));
  showGlow();

  /** Interruptor na parede, perto da porta de cada cômodo. */
  const ivory = mat({ color: 0xd8d0bc, roughness: 0.4, emissive: 0x2a2820 }); // dá para achar no escuro
  const switchAt = (room: Room, x: number, z: number, turn: number): Interactable => {
    const plate = new THREE.Group();
    plate.position.set(x, 1.2, z);
    plate.rotation.y = turn;
    scene.add(plate);
    box([0.09, 0.13, 0.014], ivory, [0, 0, 0], plate);
    const key = box([0.035, 0.055, 0.014], ivory, [0, 0, 0.012], plate);
    const tilt = () => (key.rotation.x = on[room] ? -0.22 : 0.22);
    tilt();
    return {
      position: new THREE.Vector3(x, 1.2, z),
      prompt: () => (on[room] ? 'Apagar a luz' : 'Acender a luz'),
      use() {
        on[room] = !on[room];
        playSwitch(on[room]);
        tilt();
        showGlow();
      },
    };
  };
  const switches = [
    switchAt('quarto', 1.32, -2.49, 0),
    switchAt('corredor', 1.792, -3.4, -Math.PI / 2),
    switchAt('banheiro', -0.627, -4.8, -Math.PI / 2),
    switchAt('cozinha', 2.008, -5.65, Math.PI / 2),
    switchAt('sala', 2.3, -7.408, Math.PI),
  ];

  const building = buildBuilding(b, shell, light);

  let tvOn = false;
  let time = 0;
  const interactables: Interactable[] = [
    ...switches,
    ...building.interactables,
    {
      position: new THREE.Vector3(0.7, 1, -11.55),
      prompt: () => (tvOn ? 'Desligar TV' : 'Ligar TV'),
      use() {
        tvOn = !tvOn;
        screen.visible = tvOn;
      },
    },
  ];

  return {
    interactables,
    mirror,
    update(dt: number, carol: THREE.Vector3) {
      time += dt;
      const shift = building.update(dt, carol);
      screenMaterial.uniforms.time.value = time;
      glow.intensity = tvOn ? 2 + Math.sin(time * 31) * 0.5 + Math.sin(time * 13) * 0.3 : 0;
      // Só as luzes mais próximas ficam ligadas. Cada uma vai apagando conforme chega perto
      // de ficar de fora, então a troca acontece com ela já apagada e nada pisca.
      const near = lights
        .filter((source) => (source !== glow || tvOn) && (!source.room || on[source.room]))
        .map((source) => ({ source, far: source.position.distanceTo(carol) }))
        .sort((a, z) => a.far - z.far);
      const limit = near[pool.length]?.far ?? Infinity;
      pool.forEach((lamp, i) => {
        const entry = near[i];
        if (!entry) return void (lamp.intensity = 0);
        lamp.position.copy(entry.source.position);
        lamp.color.set(entry.source.color);
        lamp.distance = entry.source.distance;
        lamp.intensity = entry.source.intensity * THREE.MathUtils.clamp((limit - entry.far) / 1.5, 0, 1);
      });
      // o espelho desenha a casa de novo: só quando ela está perto
      mirror.visible = carol.x < 0.2 && carol.z > -5.7 && carol.z < -2.8;
      return shift;
    },
  };
}
