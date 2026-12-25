import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Builder } from '../../shared/builder';
import { addFloor, HILL } from '../../shared/ground';
import { createPhotoMaterial } from '../../shared/materials';
import { barrier, beside, ribbon, samplePath } from '../outside/road';
import { CABIN_AT, FRONT } from './cabin';
import { createSand, createWeeds } from './track';
import { windTime } from './sway';

/** The great lake up the hill, as x and at: its middle and how far it reaches each way. */
const LAKE = { x: -1380, at: 175, rx: 88, rz: 62 };

/** How far out the shore stands that way round, as a share of the plain oval: bays and points. */
const reach = (turn: number) => 1 + 0.07 * Math.sin(3 * turn + 1.3) + 0.045 * Math.sin(5 * turn + 0.4) + 0.025 * Math.sin(9 * turn + 2);

/** A spot on the shore, or that many metres out from it. turn: round from the east, towards south. */
export function shore(turn: number, out = 0): [number, number] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [nx, nz] = [c / LAKE.rx, s / LAKE.rz];
  const length = Math.hypot(nx, nz);
  return [LAKE.x + c * LAKE.rx * reach(turn) + (nx / length) * out, LAKE.at + s * LAKE.rz * reach(turn) + (nz / length) * out];
}

/**
 * The only shore there is: from far in the east along the north, round the head of the lake where
 * the cabin stands, and away south. Beyond it the water runs to the horizon.
 */
const COAST = samplePath(
  [
    [-500, 150], [-900, 130], [-1200, 126], [-1295, 119],
    ...Array.from({ length: 18 }, (_, i) => shore(THREE.MathUtils.degToRad(-68 - i * 10))),
    [-1430, 300], [-1402, 420], [-1442, 590], [-1425, 800],
  ],
  3,
);
const WATER: [number, number][] = [...COAST.map((sample): [number, number] => [sample.x, sample.at]), [-500, 800]];

/** True in the water, or within margin metres of it. */
export function isLake(x: number, at: number, margin = 0) {
  if (margin > 0 && COAST.some((sample) => Math.abs(sample.x - x) < margin && Math.hypot(sample.x - x, sample.at - at) < margin)) return true;
  let inside = false;
  for (let i = 0, j = WATER.length - 1; i < WATER.length; j = i++) {
    const [[x1, a1], [x2, a2]] = [WATER[i], WATER[j]];
    if (a1 > at !== a2 > at && x < ((x2 - x1) * (at - a1)) / (a2 - a1) + x1) inside = !inside;
  }
  return inside;
}

/** A spot on the land, that far back from the water. along: share of the way along the shore. */
export function ashore(along: number, out: number): [number, number] {
  const spot = beside(COAST[Math.min(COAST.length - 1, Math.floor(along * COAST.length))], -out);
  return [spot.x, spot.y];
}

/** Slopes of crossing waves, seamless, for the ripples: across in red, along in green. */
function createRipples(random: () => number) {
  const size = 256;
  const waves = Array.from({ length: 48 }, () => {
    const [kx, ky] = [Math.round((random() - 0.5) * 22), Math.round((random() - 0.3) * 30)];
    return { kx, ky, height: 1 / (Math.hypot(kx, ky) ** 1.5 + 2), phase: random() * Math.PI * 2 };
  });
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let [dx, dy] = [0, 0];
      for (const { kx, ky, height, phase } of waves) {
        const slope = Math.cos(((kx * x + ky * y) / size) * Math.PI * 2 + phase) * height;
        dx += slope * kx;
        dy += slope * ky;
      }
      data.set([128 + Math.max(-127, Math.min(127, dx * 52)), 128 + Math.max(-127, Math.min(127, dy * 52)), 255, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  // far off the ripples average out to still water instead of glittering
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// The water gives back what stands round it: the scene seen from below, drawn small, bent by
// slow ripples and mixed with the black of the deep.
const shader = {
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: /* glsl */ `
    #include <fog_pars_vertex>
    uniform mat4 textureMatrix;
    varying vec4 vMirror;
    varying vec3 vWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = world.xyz;
      vMirror = textureMatrix * vec4(position, 1.0);
      vec4 mvPosition = viewMatrix * world;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    #include <fog_pars_fragment>
    uniform sampler2D tDiffuse;
    uniform float windTime;
    uniform vec3 haze;
    varying vec4 vMirror;
    varying vec3 vWorld;

    uniform sampler2D ripples;

    void main() {
      vec2 p = vWorld.xz;
      float away = distance(vWorld, cameraPosition);
      // three sheets of waves crossing: a long slow swell, ripples and the finest shiver
      vec2 slope = texture2D(ripples, p / 37.0 + windTime * vec2(0.010, 0.004)).rg
        + texture2D(ripples, p.yx / 11.0 - windTime * vec2(0.016, 0.023)).rg * 0.7
        + texture2D(ripples, p / 3.7 + windTime * vec2(-0.028, 0.045)).rg * 0.35
        - 1.025;
      // patches the wind touches and patches lying like glass
      float wind = 0.35 + 0.65 * smoothstep(0.38, 0.62, texture2D(ripples, p / 173.0 + windTime * 0.002).r);
      slope *= wind;
      vec2 uv = vMirror.xy / vMirror.w + slope * vec2(0.022, 0.06) / (1.0 + away * 0.012);
      // lights on water are drawn out downwards
      float smear = 0.0015 + length(slope) * 0.004;
      vec3 mirrored = texture2D(tDiffuse, uv).rgb * 0.4
        + texture2D(tDiffuse, uv + vec2(0.0, smear)).rgb * 0.3
        + texture2D(tDiffuse, uv - vec2(0.0, smear)).rgb * 0.3;
      vec3 view = normalize(cameraPosition - vWorld);
      vec3 normal = normalize(vec3(-slope.x * 0.22, 1.0, -slope.y * 0.22));
      // the lower she looks, the more it gives back: the two faces of a wave differ
      float fresnel = 0.32 + 0.6 * pow(1.0 - max(dot(view, normal), 0.0), 4.0);
      vec3 color = mix(vec3(0.002, 0.007, 0.01), mirrored, fresnel);
      // the sheen of the sky on the faces turned towards her
      color += vec3(0.006, 0.011, 0.018) * clamp(dot(slope, normalize(view.xz + 0.0001)) * 2.0 + 0.3, 0.0, 1.4) / (1.0 + away * 0.02);
      // the moon broken into a path across the waves
      float glint = max(dot(reflect(-view, normal), normalize(vec3(-1.0, 0.55, -0.22))), 0.0);
      color += vec3(0.16, 0.2, 0.28) * pow(glint, 420.0);
      // a little of the mist lying on the water
      color = mix(color, haze * 0.8, smoothstep(90.0, 380.0, away) * 0.4);
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
};

/** The sheet of water, a mirror of the night. */
function createWater(z: number, haze: THREE.Color, ripples: THREE.Texture, starlight: { value: number }) {
  // drawn flat in its own plane, about the middle of the lake, then laid down
  const outline = WATER.map(([x, at]) => new THREE.Vector2(x - LAKE.x, LAKE.at - at));
  const water = new Reflector(new THREE.ShapeGeometry(new THREE.Shape(outline)), {
    textureWidth: 960,
    textureHeight: 540,
    multisample: 0,
    clipBias: 0.02,
    shader,
  });
  const material = water.material as THREE.ShaderMaterial;
  Object.assign(material.uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { windTime, haze: { value: haze }, ripples: { value: ripples } });
  material.fog = true;
  material.needsUpdate = true;
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, HILL.height + 0.06, z + LAKE.at);
  // drawn again every other frame: the picture stays true to where things are in between
  const reflect = water.onBeforeRender;
  let skip = false;
  water.onBeforeRender = (...args) => {
    skip = !skip;
    if (!skip) return;
    starlight.value = 0.12;
    reflect.apply(water, args);
    starlight.value = 1;
  };
  return water;
}

/** The deck before the house: half its width, where it widens, where it ends, and half the width there. */
const WALK = 1.5;
const [WIDENS, END, WIDE] = [FRONT + 33, FRONT + 39, 3.2];
/** Where the bank ends and the water begins under the deck. */
const BANK = FRONT + 19;
const atDeck = (x: number, at: number) => x < LAKE.x && Math.abs(at - CABIN_AT) < WALK + 0.9;

/** Old planks from the porch out over the water, on posts, with a rail where there is water below. */
function buildDeck(builder: Builder, group: THREE.Group, z: number) {
  const { random } = builder;
  const middle = z + CABIN_AT;
  const top = HILL.height + 0.14;
  const from = FRONT + 2.7;
  const wood = createPhotoMaterial('floor', 1, 1, 0x7a6e5c);
  const dark = createPhotoMaterial('floor', 1, 1, 0x3e372c);
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const lay = (material: THREE.Material, pieces: [number, number, number, number, number, number][]) => {
    const mesh = new THREE.InstancedMesh(box, material, pieces.length);
    pieces.forEach(([x, y, at, w, h, d], i) => {
      item.position.set(x, y, at);
      item.scale.set(w, h, d);
      item.updateMatrix();
      mesh.setMatrixAt(i, item.matrix);
      mesh.setColorAt(i, tint.setScalar(0.65 + random() * 0.35));
    });
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const planks: [number, number, number, number, number, number][] = [];
  for (let x = from; x < END; x += 0.3) {
    const half = x < WIDENS ? WALK : WIDE;
    planks.push([x + 0.15, top - 0.035, middle + (random() - 0.5) * 0.06, 0.27, 0.07, half * 2 + random() * 0.1]);
  }
  lay(wood, planks);

  const frame: [number, number, number, number, number, number][] = [];
  const rail = (x0: number, at0: number, x1: number, at1: number) => {
    const [w, d] = [Math.abs(x1 - x0), Math.abs(at1 - at0)];
    const count = Math.max(1, Math.round((w + d) / 2.2));
    for (let i = 0; i <= count; i++) {
      frame.push([x0 + ((x1 - x0) * i) / count, top + 0.1, middle + at0 + ((at1 - at0) * i) / count, 0.13, 1.7, 0.13]);
    }
    frame.push([(x0 + x1) / 2, top + 0.88, middle + (at0 + at1) / 2, w + 0.1, 0.08, d + 0.1]);
  };
  // the rail begins where the bank ends: over the grass the deck is open at both sides
  for (const side of [-1, 1]) {
    rail(BANK, side * WALK, WIDENS, side * WALK);
    rail(WIDENS, side * WALK, WIDENS, side * WIDE);
    rail(WIDENS, side * WIDE, END, side * WIDE);
    // the beam along each edge
    frame.push([(from + WIDENS) / 2, top - 0.13, middle + side * (WALK - 0.1), WIDENS - from, 0.14, 0.14]);
    frame.push([(WIDENS + END) / 2, top - 0.13, middle + side * (WIDE - 0.1), END - WIDENS, 0.14, 0.14]);
  }
  rail(END, -WIDE, END, WIDE);
  lay(dark, frame);

  addFloor((x, atZ) => {
    const at = Math.abs(atZ - middle);
    return x > from && x < END && at < (x < WIDENS ? WALK : WIDE) ? top : null;
  });
  const solid = (w: number, d: number, x: number, at: number) => builder.walls.delete(builder.solid([w, 1.4, d], [x, HILL.height + 0.7, middle + at]).handle);
  // from the shore outwards, so that she cannot step off the side into the lake
  const land = BANK - 1.2;
  for (const side of [-1, 1]) {
    solid(WIDENS - land, 0.2, (land + WIDENS) / 2, side * (WALK + 0.1));
    solid(0.2, WIDE - WALK, WIDENS, side * (WALK + WIDE) / 2);
    solid(END - WIDENS, 0.2, (WIDENS + END) / 2, side * (WIDE + 0.1));
  }
  solid(0.2, WIDE * 2, END + 0.1, 0);
}

/** The water, its muddy edge with reeds and stones, and what keeps her and the car out of it. */
export function buildLake(builder: Builder, group: THREE.Group, z: number, haze: THREE.Color, starlight: { value: number }) {
  const { random } = builder;
  const water = createWater(z, haze, createRipples(random), starlight);
  group.add(water);

  const mud = createSand(random).clone();
  mud.color.setHex(0x2b2721);
  ribbon(COAST, -2.6, 0.2, HILL.height + 0.055, z, mud, group);

  // only where feet and eyes come close
  const near = COAST.filter((sample) => sample.x < -1240 && sample.at < 330);
  const edge = (out: number) => beside(near[Math.floor(random() * near.length)], -out);
  const reeds: [number, number, number, number][] = [];
  const stones: [number, number, number][] = [];
  for (let i = 0; i < 3400; i++) {
    const spot = edge(random() * 2.4 - 0.9);
    const [x, at] = [spot.x + random() - 0.5, spot.y + random() - 0.5];
    // in clumps, with open water between
    if (atDeck(x, at) || Math.sin(x * 0.35 + at * 0.21) + Math.sin(at * 0.57) < 0.1) continue;
    reeds.push([x, HILL.height, z + at, 0.35 + random() ** 2 * 0.9]);
  }
  group.add(createWeeds(random, reeds));
  for (let i = 0; i < 700; i++) {
    const spot = edge(random() * 2.2 - 0.2);
    if (!atDeck(spot.x, spot.y)) stones.push([spot.x, spot.y, 0.07 + random() ** 3 * 0.5]);
  }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x4d5048, roughness: 1, flatShading: true }), stones.length);
  const item = new THREE.Object3D();
  stones.forEach(([x, at, size], i) => {
    item.position.set(x, HILL.height + size * 0.2, z + at);
    item.rotation.set(random(), random() * 6, random());
    item.scale.set(size * (1 + random() * 0.6), size * 0.6, size);
    item.updateMatrix();
    rocks.setMatrixAt(i, item.matrix);
  });
  group.add(rocks);

  barrier(builder, COAST, -0.6, 1.4, z, (point) => point.x < -1400 && Math.abs(point.y - CABIN_AT) < WALK, () => HILL.height);
  buildDeck(builder, group, z);
  return water;
}
