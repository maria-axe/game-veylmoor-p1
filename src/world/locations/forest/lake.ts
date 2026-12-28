import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Builder } from '../../shared/builder';
import { addFloor, HILL } from '../../shared/ground';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import { createRandom } from '../../shared/random';
import { createBeam, createPlank, createWeatheredWood, joinWood, shadeWood } from '../../shared/timber';
import { barrier, beside, ribbon, samplePath } from '../outside/road';
import { CABIN_AT, FRONT } from './cabin';
import { isTouchDevice } from '../../../core/settings';
import { keepOutOfMirrors } from '../../shared/layers';
import { spareReflection } from '../../shared/reflection';
import { thins } from '../../shared/undergrowth';
import { createWeeds } from './grass';
import { createStones } from './stones';
import { createSand } from './track';
import { windTime } from '../../shared/sway';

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

/** How deep a strip of the map is, in metres, of those the shore is kept in: only what lies in the strip of a spot need be looked at. */
const STRIP = 4;
const strip = (at: number) => Math.floor(at / STRIP);

function inStrips<T>(things: T[], reachOf: (thing: T) => [from: number, to: number]) {
  const strips = new Map<number, T[]>();
  for (const thing of things) {
    const [from, to] = reachOf(thing);
    for (let i = strip(from); i <= strip(to); i++) {
      if (strips.has(i)) strips.get(i)!.push(thing);
      else strips.set(i, [thing]);
    }
  }
  return strips;
}
const COAST_STRIPS = inStrips(COAST, ({ at }) => [at, at]);
/** The sides of the water: x and at of both ends. */
const SIDE_STRIPS = inStrips(
  WATER.map(([x1, a1], i) => [x1, a1, ...WATER.at(i - 1)!]),
  ([, a1, , a2]) => [Math.min(a1, a2), Math.max(a1, a2)],
);

/** True in the water, or within margin metres of it. Asked hundreds of thousands of times while the woods grow. */
export function isLake(x: number, at: number, margin = 0) {
  if (margin > 0) {
    for (let i = strip(at - margin); i <= strip(at + margin); i++) {
      for (const sample of COAST_STRIPS.get(i) ?? []) {
        if (Math.abs(sample.x - x) < margin && Math.hypot(sample.x - x, sample.at - at) < margin) return true;
      }
    }
  }
  let inside = false;
  for (const [x1, a1, x2, a2] of SIDE_STRIPS.get(strip(at)) ?? []) {
    if (a1 > at !== a2 > at && x < ((x2 - x1) * (at - a1)) / (a2 - a1) + x1) inside = !inside;
  }
  return inside;
}

/** A spot on the land, that far back from the water. along: share of the way along the shore. */
export function ashore(along: number, out: number): [number, number] {
  const spot = beside(COAST[Math.min(COAST.length - 1, Math.floor(along * COAST.length))], -out);
  return [spot.x, spot.y];
}

/**
 * Slopes of crossing waves, seamless, for the ripples: across in red, along in green. Short waves
 * are the steeper, as on real water, and most run with the wind.
 */
function createRipples(random: () => number) {
  const size = 256;
  const waves = Array.from({ length: 90 }, () => {
    const [turn, count] = [(random() + random() + random() - 1.5) * 1.5, 2 + random() ** 1.6 * 34];
    const [kx, ky] = [Math.round(Math.sin(turn) * count), Math.round(Math.cos(turn) * count)];
    const long = Math.hypot(kx, ky) || 1;
    return { kx, ky, slope: 1 / long ** 0.55 / long, phase: random() * Math.PI * 2 };
  });
  const slopes = new Float32Array(size * size * 2);
  let total = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let [dx, dy] = [0, 0];
      for (const { kx, ky, slope, phase } of waves) {
        const lean = Math.cos(((kx * x + ky * y) / size) * Math.PI * 2 + phase) * slope;
        dx += lean * kx;
        dy += lean * ky;
      }
      slopes.set([dx, dy], (y * size + x) * 2);
      total += dx * dx + dy * dy;
    }
  }
  // so that the usual slope is a quarter of the range, whatever the waves came to
  const scale = 32 / Math.sqrt(total / slopes.length);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const [dx, dy] = [slopes[i * 2], slopes[i * 2 + 1]].map((lean) => Math.round(THREE.MathUtils.clamp(127.5 + lean * scale, 0, 255)));
    data.set([dx, dy, 255, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  // far off the ripples average out to still water instead of glittering
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** The part of the lake whose shore can be walked up to: from x and at, and how far each way. */
const SHALLOWS = { x: -1500, at: 80, wide: 270, long: 260 };
/** As far from the shore, either way, as anything of it could ever show, in metres. */
const REACH = 16;

/** How many metres each spot is out from the nearest shore; below nothing on land. */
function createShallows() {
  const [columns, rows] = [180, 174];
  const near = COAST.filter(({ x, at }) => x < SHALLOWS.x + SHALLOWS.wide + REACH && at < SHALLOWS.at + SHALLOWS.long + REACH);
  const data = new Uint16Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = SHALLOWS.x + ((column + 0.5) / columns) * SHALLOWS.wide;
      const at = SHALLOWS.at + ((row + 0.5) / rows) * SHALLOWS.long;
      let least = REACH;
      for (let i = 1; i < near.length; i++) {
        const [a, b] = [near[i - 1], near[i]];
        const [dx, dz] = [b.x - a.x, b.at - a.at];
        const share = THREE.MathUtils.clamp(((x - a.x) * dx + (at - a.at) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        least = Math.min(least, Math.hypot(a.x + dx * share - x, a.at + dz * share - at));
      }
      data[row * columns + column] = THREE.DataUtils.toHalfFloat(isLake(x, at) ? least : -least);
    }
  }
  const texture = new THREE.DataTexture(data, columns, rows, THREE.RedFormat, THREE.HalfFloatType);
  texture.unpackAlignment = 2;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// The water gives back what stands round it: the scene seen from below, drawn small, bent by the
// waves. Looked straight down into, it is dark and lets the bottom show by the shore; looked
// across, it is all mirror.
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
    uniform vec4 shallows; // where the picture of the shore lies: from x and z, and how far
    uniform sampler2D ripples, shore;
    varying vec4 vMirror;
    varying vec3 vWorld;

    const vec3 MOON = vec3(-0.8603, 0.4732, -0.1893);

    vec2 lean(vec2 p) { return texture2D(ripples, p).rg * 8.0 - 4.0; }

    void main() {
      vec2 p = vWorld.xz;
      float away = distance(vWorld, cameraPosition);
      vec3 view = (cameraPosition - vWorld) / away;

      vec2 onShore = (p - shallows.xy) / shallows.zw;
      vec2 inside = step(vec2(0.0), onShore) * step(onShore, vec2(1.0));
      float out_ = mix(${REACH.toFixed(1)}, max(texture2D(shore, onShore).r, 0.0), inside.x * inside.y);

      // four sheets of waves at odd angles to one another, from a slow swell to the finest shiver
      vec2 turned = vec2(p.x * 0.83 - p.y * 0.56, p.x * 0.56 + p.y * 0.83);
      vec2 crossed = vec2(p.x * 0.36 + p.y * 0.93, p.y * 0.36 - p.x * 0.93);
      vec2 slope = lean(p / 61.0 + windTime * vec2(0.004, 0.013)) * 0.005
        + lean(turned / 23.0 + windTime * vec2(-0.006, 0.027)) * 0.007
        + lean(crossed / 7.3 + windTime * vec2(0.012, 0.055)) * 0.010
        + lean(turned.yx / 2.1 - windTime * vec2(0.05, 0.09)) * 0.012;
      // patches the wind touches and patches lying like glass, and calm in the shelter of the shore
      float wind = 0.25 + 0.9 * smoothstep(-0.5, 0.7, lean(p / 310.0 + windTime * 0.0012).x + lean(crossed / 137.0).y * 0.5);
      wind *= mix(0.35, 1.0, smoothstep(0.0, 9.0, out_));
      slope *= wind;

      vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
      // the lower she looks, the more it gives back; more than real water does from above, for the
      // night to show in it
      float facing = max(dot(view, normal), 0.0);
      float fresnel = 0.2 + 0.75 * pow(1.0 - facing, 3.5);

      // what stands across the water, drawn out downwards by the waves
      vec2 side = normalize(vec2(view.z, -view.x) + 0.00001);
      vec2 bend = vec2(dot(slope, side), dot(slope, normalize(view.xz + 0.00001)));
      vec2 uv = vMirror.xy / vMirror.w + bend * vec2(0.55, 1.6) * (0.25 + 0.75 / (1.0 + away * 0.05));
      float smear = (0.0015 + 0.007 * wind) / (1.0 + away * 0.02);
      vec3 mirrored = texture2D(tDiffuse, uv).rgb * 0.34
        + (texture2D(tDiffuse, uv + vec2(0.0, smear)).rgb + texture2D(tDiffuse, uv - vec2(0.0, smear)).rgb) * 0.22
        + (texture2D(tDiffuse, uv + vec2(0.0, smear * 2.2)).rgb + texture2D(tDiffuse, uv - vec2(0.0, smear * 2.2)).rgb) * 0.11;

      // down through it: black peaty water, a little moonlight in it, and mud and stones at the edge
      float depth = out_ * 0.16 / max(view.y, 0.25);
      float grain = 0.6 + 0.4 * lean((p + slope * out_ * 0.6) / 1.7).x * 0.5 + 0.12 * lean(turned / 5.1).y;
      vec3 bottom = vec3(0.034, 0.03, 0.022) * max(grain, 0.15);
      vec3 deep = vec3(0.0035, 0.0085, 0.0095) * (1.0 + 6.0 * max(dot(slope, view.xz), 0.0));
      vec3 under = mix(deep, bottom, exp(-depth * vec3(2.6, 2.0, 2.3)));
      vec3 color = mix(under, mirrored, fresnel);

      // the moon: every wave that happens to lean the right way gives a flash of it. Far off the
      // waves are too small to see one by one and their flashes run together into a path
      vec3 halfway = normalize(view + MOON);
      vec2 wanted = -halfway.xz / max(halfway.y, 0.05);
      float rough = 0.00035 + 0.0016 * wind * wind * smoothstep(8.0, 160.0, away);
      // and it is drawn out towards her
      vec2 off = wanted - slope * 2.6;
      vec2 ahead = normalize(view.xz + 0.00001);
      off -= ahead * dot(off, ahead) * 0.72;
      float flash = exp(-dot(off, off) / (2.0 * rough)) / (rough * 900.0);
      float moonFresnel = 0.02 + 0.98 * pow(1.0 - max(dot(view, halfway), 0.0), 5.0);
      color += vec3(0.8, 0.9, 1.1) * min(flash * moonFresnel * 1.1, 0.35);

      // a thin wet line that comes and goes where it laps at the mud
      float lap = 0.22 + 0.14 * sin(windTime * 0.9 + lean(p / 19.0).x * 2.5);
      color += vec3(0.03, 0.035, 0.036) * smoothstep(0.16, 0.0, abs(out_ - lap)) * (0.5 + 0.5 * lean(p / 2.7).y * 0.6);

      // mist lying low on the water in slow banks
      float bank = 0.55 + 0.45 * smoothstep(-0.8, 0.8, lean(p / 420.0 + windTime * vec2(0.0011, 0.0004)).y);
      color = mix(color, haze, smoothstep(40.0, 330.0, away) * 0.55 * bank);
      gl_FragColor = vec4(max(color, 0.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
};

const shallowsAt = (z: number) => new THREE.Vector4(SHALLOWS.x, z + SHALLOWS.at, SHALLOWS.wide, SHALLOWS.long);

/** The mud of the shore: black and shining where the water has just been, drying out into the ground. */
function createMud(sand: THREE.MeshStandardMaterial, shore: THREE.Texture, z: number) {
  const mud = sand.clone();
  mud.color.setHex(0x5a5044);
  mud.transparent = true;
  mud.depthWrite = false;
  mud.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { shore: { value: shore }, shallows: { value: shallowsAt(z) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 mudAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nmudAt = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 mudAt;\nuniform sampler2D shore;\nuniform vec4 shallows;\nfloat wet;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        vec2 onShore = (mudAt - shallows.xy) / shallows.zw;
        bool isClose = all(greaterThan(onShore, vec2(0.0))) && all(lessThan(onShore, vec2(1.0)));
        float wave = sin(mudAt.x * 1.7 + sin(mudAt.y * 1.1) * 1.4) * 0.22 + sin(mudAt.y * 2.9 + mudAt.x * 0.8) * 0.13;
        float back = isClose ? -texture2D(shore, onShore).r + wave : 0.0;
        wet = 1.0 - smoothstep(0.1, 1.3, back);
        diffuseColor.rgb *= mix(1.0, 0.32, wet);
        diffuseColor.a = 1.0 - smoothstep(1.1, 2.3, back + (diffuseColor.r - 0.2) * 1.2);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.68, wet);');
  };
  return mud;
}

/** The sheet of water, a mirror of the night. */
function createWater(z: number, haze: THREE.Color, ripples: THREE.Texture, shore: THREE.Texture, starlight: { value: number }) {
  const isTouch = isTouchDevice();
  // drawn flat in its own plane, about the middle of the lake, then laid down
  const outline = WATER.map(([x, at]) => new THREE.Vector2(x - LAKE.x, LAKE.at - at));
  const water = new Reflector(new THREE.ShapeGeometry(new THREE.Shape(outline)), {
    textureWidth: isTouch ? 480 : 960,
    textureHeight: isTouch ? 270 : 540,
    multisample: 0,
    clipBias: 0.02,
    shader,
  });
  const material = water.material as THREE.ShaderMaterial;
  Object.assign(material.uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.fog), {
    windTime, haze: { value: haze }, ripples: { value: ripples },
    shore: { value: shore },
    shallows: { value: shallowsAt(z) },
  });
  material.fog = true;
  material.needsUpdate = true;
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, HILL.height + 0.06, z + LAKE.at);
  spareReflection(water, {
    every: isTouch ? 3 : 2,
    before: () => (starlight.value = 0.1),
    after: () => (starlight.value = 1),
  });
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
  // what is worn about each piece, by numbers of its own
  const chance = createRandom(307);

  const planks: [number, number, number][] = [];
  for (let x = from; x < END; x += 0.3) planks.push([x + 0.15, (random() - 0.5) * 0.06, (x < WIDENS ? WALK : WIDE) * 2 + random() * 0.1]);
  const nails: THREE.Vector3[] = [];
  const boards = planks.map(([x, at, length]) => {
    const [width, y] = [0.272 + chance() * 0.014, top + (chance() - 0.5) * 0.007];
    // two nails over each beam, not all of them left
    for (const beam of [-1, 0, 1]) for (const side of [-1, 1]) if (chance() < 0.92) nails.push(new THREE.Vector3(x + side * 0.075 + (chance() - 0.5) * 0.02, y + 0.003, middle + beam * (length / 2 - 0.15) + (chance() - 0.5) * 0.03));
    return createPlank(chance, width, 0.06, length, 0.65 + random() * 0.4).rotateZ((chance() - 0.5) * 0.014).translate(x, y, middle + at);
  });
  group.add(joinWood(boards, createWeatheredWood(0xb8a994)));
  const heads = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0085, 6).rotateX(-Math.PI / 2), createMaterial({ color: 0x1c1512, roughness: 0.6, metalness: 0.4 }), nails.length);
  nails.forEach(({ x, y, z: at }, i) => heads.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, at)));
  group.add(heads);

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
  const beams = frame.map(([x, y, at, w, h, d]) => shadeWood(createBeam([w, h, d], Math.floor(chance() * 5), chance()).translate(x, y, at), 0.5 + random() * 0.35));
  group.add(joinWood(beams, createWeatheredWood(0x9a8b78)));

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
  const shore = createShallows();
  const water = createWater(z, haze, createRipples(random), shore, starlight);
  group.add(water);

  ribbon(COAST, -2.6, 0.2, HILL.height + 0.055, z, createMud(createSand(random), shore, z), group);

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
  const rock = createPhotoMaterial('rock', 1, 1, 0x7f8c98);
  const item = new THREE.Object3D();
  createStones(random).forEach(({ shape, coarse }, kind, { length }) => {
    const these = stones.filter((_, i) => i % length === kind);
    const rocks = new THREE.InstancedMesh(shape, rock, these.length);
    these.forEach(([x, at, size], i) => {
      item.position.set(x, HILL.height + size * 0.15, z + at);
      item.rotation.set(random() * 0.6, random() * 6, random() * 0.6);
      item.scale.set(size * (1 + random() * 0.6), size * 0.7, size);
      item.updateMatrix();
      rocks.setMatrixAt(i, item.matrix);
    });
    rocks.receiveShadow = true;
    keepOutOfMirrors(thins(rocks, { least: 0.3, gone: 120, coarse }));
    group.add(rocks);
  });

  barrier(builder, COAST, -0.6, 1.4, z, (point) => point.x < -1400 && Math.abs(point.y - CABIN_AT) < WALK, () => HILL.height);
  buildDeck(builder, group, z);
  return water;
}
