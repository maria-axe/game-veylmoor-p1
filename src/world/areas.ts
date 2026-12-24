import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawn } from './art';
import { photo } from './assets';
import { mat, type Builder, type Vec3 } from './builder';

type Light = (color: number, intensity: number, distance: number, pos: Vec3) => unknown;

function tools(b: Builder) {
  const soft = (size: Vec3, material: THREE.Material, pos: Vec3, radius = 0.04, parent?: THREE.Object3D) =>
    b.mesh(new RoundedBoxGeometry(...size, 3, radius), material, pos, parent);
  const cylinder = (top: number, bottom: number, height: number, material: THREE.Material, pos: Vec3, parent?: THREE.Object3D) =>
    b.mesh(new THREE.CylinderGeometry(top, bottom, height, 20), material, pos, parent);
  /** Chão de um andar, do canto (x0, z0) ao (x1, z1). */
  const ground = (x0: number, x1: number, z0: number, z1: number, material: THREE.Material) => {
    const size: Vec3 = [x1 - x0, 0.2, z1 - z0];
    const centre: Vec3 = [(x0 + x1) / 2, -0.1, (z0 + z1) / 2];
    b.box(size, material, centre);
    b.solid(size, centre);
  };
  return { soft, cylinder, ground };
}

/** Céu do terraço: estrelas, lua e as luzes da cidade no horizonte. */
function nightSky() {
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return drawn(2048, 1024, (ctx) => {
    const night = ctx.createLinearGradient(0, 0, 0, 560);
    night.addColorStop(0, '#02050e');
    night.addColorStop(0.75, '#101c38');
    night.addColorStop(1, '#4a3038');
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(225,232,255,${0.2 + random() * 0.8})`;
      const size = random() ** 4 * 2.4 + 0.7;
      ctx.fillRect(random() * 2048, random() * 440, size, size);
    }
    for (let x = 0; x < 2048; ) {
      const width = 24 + random() * 60;
      const top = 470 + random() * 75;
      ctx.fillStyle = '#05080f';
      ctx.fillRect(x, top, width, 1024 - top);
      for (let wy = top + 6; wy < 600; wy += 9) {
        for (let wx = x + 4; wx < x + width - 5; wx += 8) {
          if (random() > 0.86) {
            ctx.fillStyle = random() > 0.4 ? '#ffc56a' : '#b9cdf5';
            ctx.fillRect(wx, wy, 3, 4);
          }
        }
      }
      x += width;
    }
  });
}

/** Terraço de lazer. A porta do elevador fica em x = 10, z = cz. */
export function buildLeisure(b: Builder, cz: number, light: Light) {
  const { scene, mesh, box, solid, place, random } = b;
  const { soft, cylinder, ground } = tools(b);
  const wood = photo('floor', 4, 4, 0xc09a78);
  const stone = mat({ color: 0xb9b2a4, roughness: 0.7 });
  const white = mat({ color: 0xe2ded5, roughness: 0.6 });
  const cushion = mat({ color: 0x2f5f66, roughness: 0.9 });
  const metal = mat({ color: 0x2a2c30, metalness: 0.7, roughness: 0.4 });
  const leaves = mat({ color: 0x2f5a2c, roughness: 0.9 });

  const sky = new THREE.Mesh(new THREE.SphereGeometry(24, 48, 24), new THREE.MeshBasicMaterial({ map: nightSky(), side: THREE.BackSide, fog: false, toneMapped: false }));
  sky.position.set(2, -1, cz);
  scene.add(sky);
  const surface = new THREE.TextureLoader().load('textures/moon.jpg');
  surface.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 24), new THREE.MeshBasicMaterial({ map: surface, fog: false, toneMapped: false }));
  moon.position.set(-14, 9, cz - 14);
  moon.rotation.y = Math.PI / 4;
  scene.add(moon);

  ground(-6, 10, cz - 7, cz + 7, wood);

  // guarda-corpo de vidro em volta
  const glass = mat({ color: 0x9fc4cc, transparent: true, opacity: 0.22, roughness: 0.05 });
  for (const [size, pos] of [
    [[16, 1.05, 0.04], [2, 0.55, cz - 6.95]],
    [[16, 1.05, 0.04], [2, 0.55, cz + 6.95]],
    [[0.04, 1.05, 14], [-5.95, 0.55, cz]],
  ] as [Vec3, Vec3][]) {
    box(size, glass, pos).castShadow = false;
    box([size[0] + 0.04, 0.05, size[2] + 0.04], metal, [pos[0], 1.1, pos[2]]);
    solid([size[0], 1.5, size[2]], [pos[0], 0.75, pos[2]]);
  }
  // fachada em volta do elevador
  for (const side of [-1, 1]) b.wall([0.2, 2.7, 5.6], [10.1, 1.35, cz + side * 4.2], white);

  // ---------- Piscina ----------
  const px = -1.2;
  const pz = cz - 2.6;
  for (const [size, pos] of [
    [[6.4, 0.3, 0.3], [px, 0.15, pz - 1.75]],
    [[6.4, 0.3, 0.3], [px, 0.15, pz + 1.75]],
    [[0.3, 0.3, 3.2], [px - 3.05, 0.15, pz]],
    [[0.3, 0.3, 3.2], [px + 3.05, 0.15, pz]],
  ] as [Vec3, Vec3][]) soft(size, stone, pos, 0.05);
  const water = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 p;
      void main() {
        float a = sin(p.x * 5.0 + time * 1.3 + sin(p.y * 3.0 + time)) * sin(p.y * 6.0 - time * 1.1 + sin(p.x * 2.0));
        float b = sin((p.x + p.y) * 8.0 + time * 1.9 + sin(p.x * 4.0 - time));
        float shine = pow(max(0.0, a * 0.6 + b * 0.4), 3.0);
        float glow = exp(-dot(p, p) * 0.12);
        gl_FragColor = vec4(vec3(0.02, 0.2, 0.27) + vec3(0.04, 0.24, 0.28) * glow + vec3(0.35, 0.6, 0.65) * shine, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  mesh(new THREE.PlaneGeometry(5.8, 3.2), water, [px, 0.2, pz]).rotation.x = -Math.PI / 2;
  solid([6.4, 0.9, 3.8], [px, 0.45, pz]); // ela ainda não nada
  for (const x of [-0.25, 0.25]) {
    mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 24, Math.PI), metal, [px + 2.9 + 0.02, 0.45, pz + x]);
  }

  // ---------- Lugares para sentar ----------
  const lounger = (x: number, z: number, turn: number) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = turn;
    scene.add(group);
    soft([0.68, 0.08, 1.75], white, [0, 0.28, 0], 0.03, group);
    soft([0.6, 0.08, 1.15], cushion, [0, 0.36, 0.27], 0.035, group);
    soft([0.6, 0.08, 0.66], cushion, [0, 0.55, -0.58], 0.035, group).rotation.x = 0.65;
    for (const lx of [-0.29, 0.29]) for (const lz of [-0.75, 0.75]) box([0.05, 0.26, 0.05], metal, [lx, 0.13, lz], group);
  };
  for (const x of [-3.4, -1.6, 0.2]) {
    lounger(x, cz + 0.55, Math.PI);
    solid([0.7, 0.6, 1.75], [x, 0.3, cz + 0.55]);
  }

  const table = (x: number, z: number) => {
    cylinder(0.45, 0.45, 0.04, white, [x, 0.72, z]);
    cylinder(0.035, 0.035, 0.72, metal, [x, 0.36, z]);
    cylinder(0.25, 0.28, 0.03, metal, [x, 0.015, z]);
    solid([0.8, 0.75, 0.8], [x, 0.37, z]);
    for (const side of [-1, 1]) {
      const cx = x + side * 0.72;
      soft([0.45, 0.07, 0.45], cushion, [cx, 0.45, z], 0.025);
      soft([0.07, 0.5, 0.45], cushion, [cx + side * 0.22, 0.72, z], 0.025);
      for (const lx of [-0.18, 0.18]) for (const lz of [-0.18, 0.18]) box([0.035, 0.42, 0.035], metal, [cx + lx, 0.21, z + lz]);
      solid([0.5, 0.95, 0.5], [cx, 0.48, z]);
    }
    cylinder(0.02, 0.02, 1.6, metal, [x, 1.5, z]);
    mesh(new THREE.ConeGeometry(0.95, 0.35, 8, 1, true), mat({ color: 0x8a2f2f, side: THREE.DoubleSide }), [x, 2.32, z]);
  };
  table(-3, cz + 4.3);
  table(1.2, cz + 4.3);

  // sofá de canto perto do elevador
  soft([2.4, 0.36, 0.8], white, [5.6, 0.22, cz + 5.9], 0.08);
  soft([2.4, 0.5, 0.2], white, [5.6, 0.62, cz + 6.25], 0.08);
  for (const x of [4.8, 5.6, 6.4]) soft([0.74, 0.14, 0.62], cushion, [x, 0.47, cz + 5.8], 0.06);
  solid([2.4, 0.9, 0.85], [5.6, 0.45, cz + 5.95]);
  place('gothic_coffee_table', { x: 5.6, z: cz + 4.5, scale: 0.4, solid: true });

  // ---------- Flores ----------
  const colors = [0xe0526e, 0xf2c14e, 0xf4efe6, 0xa05fc8, 0xe8743b];
  const petals: THREE.BufferGeometry[][] = colors.map(() => []);
  const foliage: THREE.BufferGeometry[] = [];
  const planter = (x: number, z: number, width: number, depth: number) => {
    soft([width, 0.42, depth], stone, [x, 0.21, z], 0.03);
    solid([width, 0.85, depth], [x, 0.42, z]);
    const count = Math.round(width * depth * 110);
    for (let i = 0; i < count; i++) {
      const fx = x + (random() - 0.5) * (width - 0.12);
      const fz = z + (random() - 0.5) * (depth - 0.12);
      const height = 0.48 + random() * 0.22;
      foliage.push(new THREE.IcosahedronGeometry(0.055 + random() * 0.04, 0).translate(fx, 0.44 + random() * 0.06, fz));
      if (random() < 0.6) {
        const color = Math.floor(random() * colors.length);
        petals[color].push(new THREE.IcosahedronGeometry(0.028 + random() * 0.018, 0).scale(1, 0.6, 1).translate(fx, height, fz));
        foliage.push(new THREE.CylinderGeometry(0.005, 0.005, height - 0.44, 4).translate(fx, (height + 0.44) / 2, fz).toNonIndexed());
      }
    }
  };
  for (const x of [-4.5, -1.5, 1.5, 4.5, 7.5]) planter(x, cz - 6.55, 2.2, 0.5);
  for (const z of [cz - 4, cz - 0.8, cz + 2.4]) planter(-5.55, z, 0.5, 2.2);
  planter(5.6, cz - 2.6, 1.6, 1.6);
  planter(9.6, cz - 2.4, 0.5, 1.6);
  planter(9.6, cz + 2.4, 0.5, 1.6);
  mesh(mergeGeometries(foliage), leaves, [0, 0, 0]);
  petals.forEach((list, i) => mesh(mergeGeometries(list), mat({ color: colors[i], emissive: colors[i], emissiveIntensity: 0.18 }), [0, 0, 0]));
  place('potted_plant_02', { x: 8.9, z: cz + 6.3, solid: true });
  place('potted_plant_02', { x: 8.9, z: cz - 5.6, solid: true });

  // ---------- Varal de luzes ----------
  const bulb = mat({ color: 0xffe0a8, emissive: 0xffb860, emissiveIntensity: 1.4 });
  for (const z of [cz - 5.5, cz + 2.4]) {
    for (const x of [-5.8, 8.6]) cylinder(0.035, 0.04, 2.7, metal, [x, 1.35, z]);
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      mesh(new THREE.SphereGeometry(0.035, 8, 6), bulb, [-5.8 + t * 14.4, 2.68 - Math.sin(t * Math.PI) * 0.4, z]).castShadow = false;
    }
  }
  light(0x58d8e8, 3, 6, [px, 1, pz]);
  light(0xffc27a, 3.5, 8, [-2, 2.4, cz + 2.4]);
  light(0xffc27a, 3.5, 8, [5, 2.4, cz + 2.4]);
  light(0xffc27a, 3, 8, [5, 2.4, cz - 5]);
  light(0xbcc8ff, 2, 9, [-3, 2.5, cz - 5]);

  return {
    update(time: number) {
      water.uniforms.time.value = time;
    },
  };
}

/** Garagem. A porta do elevador fica em x = 10, z = cz. */
export function buildGarage(b: Builder, cz: number, light: Light) {
  const { scene, mesh, box, solid, wall } = b;
  const { soft, cylinder, ground } = tools(b);
  const concrete = mat({ color: 0x6d6b67, roughness: 0.95 });
  const dark = mat({ color: 0x141518, roughness: 0.6 });
  const paint = mat({ color: 0xc9c4ae, roughness: 0.8 });
  const yellow = mat({ color: 0xb8901c, roughness: 0.7 });

  ground(-8, 10, cz - 7, cz + 7, mat({ color: 0x3a3a3c, roughness: 0.75 }));
  box([18, 0.1, 14], concrete, [1, 2.75, cz]).castShadow = false;
  wall([18, 2.7, 0.2], [1, 1.35, cz - 7.1], concrete);
  wall([18, 2.7, 0.2], [1, 1.35, cz + 7.1], concrete);
  wall([0.2, 2.7, 14], [-8.1, 1.35, cz], concrete);
  for (const side of [-1, 1]) wall([0.2, 2.7, 5.6], [10.1, 1.35, cz + side * 4.2], concrete);
  // portão da rampa, fechado
  for (let y = 0.1; y < 2.4; y += 0.16) box([0.04, 0.14, 3.6], mat({ color: 0x4a4f55, metalness: 0.6, roughness: 0.5 }), [-7.97, y, cz]);
  // pilares com faixa amarela
  for (const x of [-4.6, 1, 5.4]) {
    for (const z of [cz - 2, cz + 2]) {
      wall([0.35, 2.7, 0.35], [x, 1.35, z], concrete);
      box([0.37, 0.5, 0.37], yellow, [x, 0.8, z]);
    }
  }
  // vagas
  for (const side of [-1, 1]) {
    for (let x = -7.4; x <= 4; x += 2.8) box([0.09, 0.006, 4.4], paint, [x, 0.004, cz + side * 4.7]);
  }

  const glass = mat({ color: 0x0b1016, metalness: 0.8, roughness: 0.08 });
  const tyre = mat({ color: 0x0d0d0e, roughness: 0.9 });
  const rim = mat({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 });
  const head = mat({ color: 0xeef2ff, emissive: 0x555a66 });
  const tail = mat({ color: 0x8a0f0f, emissive: 0x3a0202 });
  const profile = (points: [number, number][], width: number, material: THREE.Material, parent: THREE.Object3D) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 });
    return mesh(geometry.translate(0, 0, -width / 2), material, [0, 0, 0], parent);
  };

  /** Carro visto de lado no eixo x, com a frente em +x; "turn" o estaciona. */
  const car = (x: number, z: number, turn: number, color: number) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = turn;
    scene.add(group);
    const body = mat({ color, metalness: 0.65, roughness: 0.28 });
    profile([[-2, 0.34], [2, 0.34], [2.05, 0.62], [1.85, 0.78], [0.85, 0.9], [-1.45, 0.92], [-2.02, 0.84]], 1.52, body, group);
    profile([[0.82, 0.93], [0.2, 1.38], [-0.9, 1.4], [-1.45, 0.95]], 1.34, glass, group);
    soft([1.12, 0.07, 1.48], body, [-0.37, 1.43, 0], 0.03, group);
    for (const side of [-0.73, 0.73]) box([0.09, 0.5, 0.04], body, [-0.33, 1.17, side], group);
    for (const wx of [-1.3, 1.32]) {
      for (const wz of [-0.77, 0.77]) {
        cylinder(0.33, 0.33, 0.24, tyre, [wx, 0.33, wz], group).rotation.x = Math.PI / 2;
        cylinder(0.19, 0.19, 0.25, rim, [wx, 0.33, wz], group).rotation.x = Math.PI / 2;
      }
    }
    for (const wz of [-0.55, 0.55]) {
      soft([0.06, 0.12, 0.34], head, [2.08, 0.63, wz], 0.02, group);
      soft([0.06, 0.12, 0.3], tail, [-2.08, 0.72, wz], 0.02, group);
      soft([0.12, 0.09, 0.14], body, [0.7, 0.98, wz * 1.62], 0.03, group); // retrovisor
    }
    soft([0.05, 0.14, 0.6], dark, [2.09, 0.46, 0], 0.02, group);
    for (const end of [-2.1, 2.11]) box([0.02, 0.11, 0.36], paint, [end, end > 0 ? 0.34 : 0.55, 0], group); // placas
    solid([1.9, 1.5, 4.4], [x, 0.75, z]);
  };
  // fundo: quatro vagas ocupadas
  [0x7a1016, 0x1c2f55, 0xb9bcc0, 0x18191c].forEach((color, i) => car(-6 + i * 2.8, cz - 4.7, -Math.PI / 2, color));
  // frente: a segunda vaga fica livre para a moto da Carol
  car(-6, cz + 4.7, Math.PI / 2, 0x2f4a38);
  car(-0.4, cz + 4.7, Math.PI / 2, 0xd8d5cc);
  car(2.4, cz + 4.7, Math.PI / 2, 0x4a4d55);

  const tube = mat({ color: 0xe8f0ff, emissive: 0xc8d8ff, emissiveIntensity: 1 });
  for (const [x, z] of [[-5.5, 0], [-1.5, 0], [3, 0], [7.5, 0], [-3, -4.5], [1, 4.5]]) {
    box([1.2, 0.05, 0.14], tube, [x, 2.68, cz + z]).castShadow = false;
    light(0xc4d4ff, 3, 7.5, [x, 2.4, cz + z]);
  }
}
