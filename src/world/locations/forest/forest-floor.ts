import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { keepOutOfMirrors } from '../../shared/layers';
import { createPhotoMaterial } from '../../shared/materials';
import { createRandom } from '../../shared/random';
import { thins } from '../../shared/undergrowth';
import { VALUE_NOISE } from '../../shared/value-noise';

/**
 * Metres to one copy of the picture, its true size; how much its relief is deepened; and the tint that keeps it
 * about as dark as the night had the ground, a little warm so that a lamp shows brown and rust.
 */
const [SPAN, RELIEF] = [1.5, 1.3];
const TINT = new THREE.Color(0.251, 0.233, 0.213);
/** The picture turned and at another size, and both read a little sharper than by rule, or they go flat ahead. */
const [OTHER, SHARPEN] = [SPAN * 1.31, -0.5];

let floor: THREE.MeshStandardMaterial | undefined;

/** The grass over it: metres to one copy of its picture, and how light it is beside the litter. */
const [LAWN, LAWN_LIGHT] = [2.3, 1.5];

/**
 * The floor of these woods: green grass, worn by the asphalt to needles, small dead leaves, damp earth and a
 * little moss. One for all of the ground, laid by where it is in the world, so that pieces meet without a seam. The
 * picture lies twice, turned and at another size, so that it is never seen to repeat.
 *
 * A geometry may be marked bare, 0 where it is not: how far it is worn to earth, for the verge and the ruts of wheels.
 */
export function createForestFloor() {
  if (floor) return floor;
  const material = createPhotoMaterial('litter', 1, 1);
  material.color.copy(TINT);
  material.map!.anisotropy = material.normalMap!.anisotropy = 16;
  material.roughness = 1;
  const lawn = createPhotoMaterial('grass', 1, 1);
  lawn.map!.anisotropy = 16;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lawnMap = { value: lawn.map };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float bare;\nvarying vec2 groundAt;\nvarying float worn;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vec3 groundPlace = (modelMatrix * vec4(position, 1.0)).xyz;
        groundAt = vec2(groundPlace.x, -groundPlace.z);
        worn = bare;
        vMapUv = groundAt / ${SPAN.toFixed(2)};
        #ifdef USE_NORMALMAP
          vNormalMapUv = vMapUv;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 groundAt;\nvarying float worn;\nuniform sampler2D lawnMap;\n${VALUE_NOISE}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = groundAt;
        vec2 turned = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
        vec3 one = texture2D(map, p / ${SPAN.toFixed(2)}, ${SHARPEN.toFixed(1)}).rgb;
        vec3 two = texture2D(map, turned / ${OTHER.toFixed(3)}, ${SHARPEN.toFixed(1)}).rgb;
        // where they change over, the leaf of either lies on top: an even mixture would grey them both
        float share = clamp((valueNoise(p / 3.1) - 0.5) * 6.0 + dot(two - one, vec3(1.3333)) + 0.5, 0.0, 1.0);
        vec3 litter = mix(one, two, share);
        float light = dot(litter, vec3(0.3333));
        // small patches of black earth, the paler needles still lying across them
        float patches = valueNoise(p / 1.1) * 0.65 + valueNoise(p / 0.4 + 17.0) * 0.35;
        float earth = max(smoothstep(0.635, 0.715, patches), worn * smoothstep(0.1, 0.7, worn + patches - 0.5));
        earth *= 1.0 - smoothstep(0.2, 0.4, light);
        litter = mix(litter, light * mix(vec3(0.35, 0.27, 0.2), vec3(1.25, 0.92, 0.62), worn), earth);
        // a little dull moss, down in the gaps between the leaves
        float moss = smoothstep(0.75, 0.85, valueNoise(p / 0.9 + 31.0) * 0.7 + valueNoise(p * 7.0) * 0.3);
        moss *= (1.0 - smoothstep(0.05, 0.17, light)) * (1.0 - earth);
        litter = mix(litter, (light + 0.02) * vec3(0.9, 1.0, 0.35), 0.6 * moss);
        // grass over all of it, but for the verge of the asphalt and where wheels pass
        float lawn = 1.0 - smoothstep(0.35, 0.75, worn + (valueNoise(p / 0.75 + 9.0) - 0.5) * 0.5);
        vec3 blades = mix(texture2D(lawnMap, turned / ${LAWN.toFixed(2)}, ${SHARPEN.toFixed(1)}).rgb, texture2D(lawnMap, p / ${(LAWN * 1.37).toFixed(3)}, ${SHARPEN.toFixed(1)}).rgb, smoothstep(0.35, 0.65, valueNoise(p / 3.7 + 3.0)));
        // its picture has dead leaves in it: only its light and shade are kept
        float sheen = dot(blades, vec3(0.3333));
        sheen *= smoothstep(0.02, 0.32, sheen) * mix(0.8, 1.15, valueNoise(p / 1.7 + 13.0));
        litter = mix(litter, sheen * vec3(0.5, 1.0, 0.08) * ${LAWN_LIGHT.toFixed(2)}, lawn);
        earth *= 1.0 - lawn;
        // darker still out by the road, where there was only black earth
        float open = mix(0.3, 1.0, smoothstep(1150.0, 1240.0, -p.x));
        diffuseColor.rgb *= litter * open * (0.8 + 0.4 * valueNoise(p / 13.0));`,
      )
      // grass throws nothing of the sky back, which would grey it
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n      material.specularColor *= 1.0 - max(lawn, worn) * 0.95;\n      material.specularColorBlended *= 1.0 - max(lawn, worn) * 0.95;\n      material.specularF90 *= 1.0 - max(lawn, worn) * 0.95;')
      // damp earth gleams a little under a lamp
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.68, earth);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec2 lean = texture2D(normalMap, vNormalMapUv, ${SHARPEN.toFixed(1)}).xy * 2.0 - 1.0;
          // the second picture lies turned: so must what it says of the slopes
          lean = mix(lean, mat2(0.8, -0.6, 0.6, 0.8) * (texture2D(normalMap, turned / ${OTHER.toFixed(3)}, ${SHARPEN.toFixed(1)}).xy * 2.0 - 1.0), share);
          float deep = ${RELIEF.toFixed(1)} * (1.0 - 0.7 * earth) * (1.0 - 0.7 * smoothstep(10.0, 35.0, length(vViewPosition)));
          normal = normalize(tbn * normalize(vec3(lean * deep, 1.0)));
        #endif`,
      );
  };
  material.customProgramCacheKey = () => 'forest floor';
  return (floor = material);
}

/** Marks how worn a geometry of the floor is, the same all over or vertex by vertex. */
export function wear(geometry: THREE.BufferGeometry, value: number | ((i: number) => number)) {
  const values = Float32Array.from({ length: geometry.attributes.position.count }, (_, i) => (typeof value === 'number' ? value : value(i)));
  geometry.setAttribute('bare', new THREE.BufferAttribute(values, 1));
  return geometry;
}

/**
 * The height of a flat grid of ground at a spot, between its points, as it is drawn: on a slope that is not
 * quite groundHeight, and what lies on it must not be buried. The plane already laid flat and put in its place.
 */
export function heightOn(plane: THREE.PlaneGeometry) {
  const points = plane.attributes.position;
  const [across, down] = [Math.floor(plane.parameters.widthSegments), Math.floor(plane.parameters.heightSegments)];
  const [west, north] = [points.getX(0), points.getZ(0)];
  const [dx, dz] = [points.getX(1) - west, points.getZ(across + 1) - north];
  const heights = Float32Array.from({ length: points.count }, (_, i) => points.getY(i));
  return (x: number, z: number) => {
    const [u, v] = [THREE.MathUtils.clamp((x - west) / dx, 0, across - 1e-6), THREE.MathUtils.clamp((z - north) / dz, 0, down - 1e-6)];
    const [column, row] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - column, v - row];
    const at = (i: number, k: number) => heights[(row + k) * (across + 1) + column + i];
    // the two triangles of a square, as PlaneGeometry cuts it
    if (s + t <= 1) return at(0, 0) + s * (at(1, 0) - at(0, 0)) + t * (at(0, 1) - at(0, 0));
    return at(1, 1) + (1 - s) * (at(0, 1) - at(1, 1)) + (1 - t) * (at(1, 0) - at(1, 1));
  };
}

/** The colours of dead leaves, as those in the picture of the ground: dull brown to grey brown, the last rust. */
const DEAD = [
  [0.1, 0.062, 0.034],
  [0.07, 0.044, 0.025],
  [0.088, 0.068, 0.05],
  [0.13, 0.055, 0.022],
];

/**
 * One dead leaf, its stem at the origin and its tip along x: pointed, lopsided, folded along the middle rib,
 * curled up at the tip and darker round the edge. Six triangles.
 */
function createLeaf(length: number, color: number[]) {
  // how far along, across and up, each in lengths of the leaf; and how light
  const points = [
    [0, 0, 0, 0.8],
    [0.3, -0.3, 0.1, 0.62],
    [0.42, 0.32, 0.13, 0.62],
    [0.72, -0.19, 0.12, 0.66],
    [0.75, 0.18, 0.09, 0.66],
    [0.5, 0, 0, 1.2],
    [1, 0.03, 0.22, 0.75],
  ];
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([along, across, up]) => [along * length, up * length, across * length]), 3));
  leaf.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length * 2), 2));
  leaf.setAttribute('color', new THREE.Float32BufferAttribute(points.flatMap(([, , , light]) => color.map((channel) => channel * light)), 3));
  leaf.setIndex([0, 5, 1, 0, 2, 5, 1, 5, 3, 2, 4, 5, 3, 5, 6, 5, 4, 6]);
  leaf.computeVertexNormals();
  return leaf;
}

/** A handful of what falls from pines: long twigs, some forked, a cone and a low heap of dead leaves. */
function createClump(random: () => number) {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (part: THREE.BufferGeometry, r: number, g: number, b: number) => {
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(part);
  };
  const about = (far: number) => (random() - 0.5) * 2 * far;
  /** A stick lying from one point, turned so far round, resting on the ground all its length. */
  const stick = (length: number, radius: number, turn: number, x: number, y: number, z: number) => {
    const part = new THREE.CylinderGeometry(radius * 0.7, radius, length, 3, 1, true)
      .rotateZ(-Math.PI / 2)
      .translate(length / 2, 0, 0)
      .rotateZ(random() * 0.04)
      .rotateY(turn)
      .translate(x, y, z);
    const tone = 0.75 + random() * 0.5;
    paint(part, 0.14 * tone, 0.1 * tone, 0.066 * tone);
  };
  for (let i = 0; i < 3; i++) {
    const [length, radius, turn] = [0.4 + random() * 0.45, 0.006 + random() * 0.0065, random() * Math.PI * 2];
    const [x, z] = [about(0.2) - (Math.cos(turn) * length) / 2, about(0.2) + (Math.sin(turn) * length) / 2];
    const y = radius + 0.012 + i * 0.008;
    stick(length, radius, turn, x, y, z);
    if (i === 2) continue;
    // a fork part of the way along
    const along = length * (0.35 + random() * 0.3);
    stick(length * 0.4, radius * 0.6, turn + (random() < 0.5 ? -0.7 : 0.7), x + Math.cos(turn) * along, y, z - Math.sin(turn) * along);
  }
  const outline = [[0, 0], [0.034, 0.025], [0.028, 0.075], [0, 0.125]].map(([r, y]) => new THREE.Vector2(r, y));
  const cone = new THREE.LatheGeometry(outline, 4).rotateZ(Math.PI / 2 - 0.15).rotateY(random() * 6).translate(about(0.2), 0.045, about(0.2));
  paint(cone, 0.11, 0.058, 0.028);
  for (let i = 0; i < 8; i++) {
    // thickest and highest at its middle; a rust one now and then
    const [x, z] = [about(0.24) * random(), about(0.24) * random()];
    const tone = 0.8 + random() * 0.4;
    const color = DEAD[i === 4 ? 3 : i % 3].map((channel) => channel * tone);
    const leaf = createLeaf(0.04 + random() * 0.04, color)
      .rotateX(about(0.35))
      .rotateZ(about(0.2))
      .rotateY(random() * 6)
      .translate(x, 0.02 + Math.max(0, 0.06 - Math.hypot(x, z) * 0.25) * random(), z);
    parts.push(leaf);
  }
  return mergeGeometries(parts);
}

/** Where a clump lies: [x, y, z], and how many times higher its leaves are drifted, as against a trunk. */
export type Fallen = [x: number, y: number, z: number, heap?: number];

let debris: { shape: THREE.BufferGeometry; look: THREE.Material } | undefined;

/**
 * Twigs, cones and leaves lying on the floor at those spots [x, y, z]. A long stretch of them is thinned with
 * distance, at a draw for each square of ground near her; a small patch is cheaper left whole, in one draw.
 */
export function createDebris(spots: Fallen[], seed: number, isLong = false) {
  const random = createRandom(seed);
  debris ??= {
    shape: createClump(createRandom(97)),
    look: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  };
  const mesh = new THREE.InstancedMesh(debris.shape, debris.look, spots.length);
  const item = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(([x, y, z, heap = 1], i) => {
    item.position.set(x, y, z);
    item.rotation.y = random() * Math.PI * 2;
    const size = 0.8 + random() * 0.4;
    item.scale.set(size, size * heap, size);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
    mesh.setColorAt(i, tint.setScalar(0.75 + random() * 0.35));
  });
  keepOutOfMirrors(mesh);
  return isLong ? thins(mesh, { least: 0.3, gone: 40 }) : mesh;
}
