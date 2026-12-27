import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { litAsOne, loadCutOut } from '../../shared/cut-out';
import { createPhotoMaterial } from '../../shared/materials';
import { createRandom } from '../../shared/random';
import { sway } from '../../shared/sway';

/** Metres of trunk to one picture of bark, upwards and round. */
const BARK = { along: 1.2, around: 1.1 };

/** How far round a needle card light reaches past the side it falls on, and how much comes through from behind. */
const [WRAP, THROUGH] = [0.6, 0.45];
/** Holds the round shading of the crowns to the darkness the night had without it. */
const SHADE = { near: 0.85, far: 0.95 };

let bark: THREE.MeshStandardMaterial | undefined;

/** The bark of the woods, one for every trunk, log and stump. */
export function createBark() {
  if (!bark) {
    bark = createPhotoMaterial('bark', 1, 1, 0x8c7a66);
    bark.normalScale.setScalar(1.6);
  }
  return bark;
}

/** Lays the bark at its true size on a cylinder of that radius and length. */
export function barked<T extends THREE.BufferGeometry>(shape: T, radius: number, length: number) {
  const uv = shape.attributes.uv;
  const around = Math.max(1, Math.round((2 * Math.PI * radius) / BARK.around));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * (length / BARK.along));
  return shape;
}

/** A standing trunk, its foot at the origin: spread at the root and never quite round. */
export function createTrunkShape(sides = 8, height = 9.4, radius = 0.24, top = 0.05) {
  const shape = new THREE.CylinderGeometry(radius, radius, height, sides, 4, true).translate(0, height / 2, 0);
  const points = shape.attributes.position;
  const uv = shape.attributes.uv;
  for (let i = 0; i < points.count; i++) {
    const [x, z] = [points.getX(i), points.getZ(i)];
    // the rings gathered towards the foot, where the shape changes and is seen
    const share = Math.max(0, points.getY(i) / height) ** 1.7;
    const y = share * height;
    const turn = Math.atan2(x, z);
    const root = 1 + 0.4 * Math.max(0, 1 - y / 0.7);
    const knot = 1 + Math.sin(turn * 3 + y * 1.3) * 0.08 + Math.sin(turn * 5 - y * 2.9) * 0.05;
    const wide = (THREE.MathUtils.lerp(radius, top, share) / radius) * root * knot;
    points.setXYZ(i, x * wide, y, z * wide);
    uv.setY(i, share);
  }
  shape.computeVertexNormals();
  return barked(shape, radius * 0.7, height);
}

/**
 * For cut-out foliage: its thin parts fade in the small copies of a picture, so the further off
 * the more of what is left is kept, and no tree wears away with distance. Right before the camera
 * it clears away. Call after sway.
 */
function keepsCover<T extends THREE.Material>(material: T, variants = 1): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `vec2 texels = vMapUv * vec2(textureSize(map, 0));
      vec2 across = dFdx(texels), down = dFdy(texels);
      float long2 = max(dot(across, across), dot(down, down));
      // by the copy that is really read: seen edge on, a card must not fill up into a line
      float read2 = max(min(dot(across, across), dot(down, down)), long2 / 64.0);
      diffuseColor.a *= 1.0 + 0.25 * max(0.0, 0.5 * log2(read2));
      #include <alphatest_fragment>
      // grain by grain it clears away right before the camera, or one bough would hide the whole picture
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (length(vViewPosition) < mix(0.5, 1.3, grain)) discard;`,
    );
    if (variants < 2) return;
    // the pictures lie side by side: each tree takes one by where it stands
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
        float which = floor(${variants.toFixed(1)} * fract(instanceMatrix[3].x * 0.371 + instanceMatrix[3].z * 0.593));
        vMapUv.x = (uv.x + which) / ${variants.toFixed(1)};
      #endif`,
    );
  };
  material.customProgramCacheKey = () => `${key} cover ${variants}`;
  return material;
}

/**
 * A lamp close by lights needles from whichever side it is: its light reaches part of the way round
 * them, so that no card goes black beside its lit neighbours.
 */
function shinesThrough<T extends THREE.Material>(material: T): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_lambert_pars_fragment>',
      THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
        'saturate( dot( geometryNormal, directLight.direction ) )',
        `saturate( ( dot( geometryNormal, directLight.direction ) + ${WRAP.toFixed(2)} ) / ${(1 + WRAP).toFixed(2)} )
          + ${THROUGH.toFixed(2)} * saturate( - dot( geometryNormal, directLight.direction ) )`,
      ),
    );
  };
  material.customProgramCacheKey = () => `${key} through`;
  return material;
}

/** Cut-out needles and leaves: moved by the wind, lit softly from both sides and kept whole far off. */
export function foliageLook(params: THREE.MeshLambertMaterialParameters, wind: (material: THREE.MeshLambertMaterial) => THREE.MeshLambertMaterial, variants = 1) {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...params });
  return keepsCover(shinesThrough(litAsOne(wind(material))), variants);
}

let needles: THREE.MeshLambertMaterial | undefined;

/** The boughs of the near pines: a picture of fir twigs, trunk at its left and tip at its right. */
export function createNeedles() {
  return (needles ??= foliageLook({ map: loadCutOut('pine-bough'), alphaTest: 0.35, vertexColors: true, color: new THREE.Color().setScalar(SHADE.near) }, (material) =>
    sway(material, 0.11, 'clamp(length(position.xz) * 0.5, 0.0, 1.0)', { kind: 'bough' }),
  ));
}

/**
 * Gives a card of a bough the shading of a round crown in place of its own flat one: facing out
 * from the trunk and up, and darker at the heart than at the tips.
 */
function round(card: THREE.BufferGeometry, turn: number) {
  const points = card.attributes.position;
  const normals = card.attributes.normal;
  const uv = card.attributes.uv;
  const shades: number[] = [];
  const normal = new THREE.Vector3();
  for (let i = 0; i < points.count; i++) {
    const along = uv.getX(i);
    // at the trunk itself there is no outwards of its own: the way the bough runs serves
    normal.set(points.getX(i) + 0.3 * Math.cos(turn), 0, points.getZ(i) - 0.3 * Math.sin(turn)).normalize();
    normal.multiplyScalar(0.45 + 0.55 * along).setY(0.45).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
    const shade = 0.55 + 0.45 * along;
    shades.push(shade, shade, shade);
  }
  card.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
}

/** A card of a bough from the trunk (uv.x 0) to the tip (uv.x 1), in two segments so that the wind can bend it. */
function bough(length: number, width: number, lay: number, droop: number) {
  const card = new THREE.PlaneGeometry(length, width, 2, 1).rotateX(lay).translate(length / 2, 0, 0);
  const points = card.attributes.position;
  const uv = card.attributes.uv;
  for (let k = 0; k < points.count; k++) if (uv.getX(k) === 0.5) points.setY(k, points.getY(k) + length * 0.09);
  return card.rotateZ(-droop);
}

/**
 * The boughs of one pine, full from low down to the tip: long ones below, shorter and shorter
 * towards the top, none quite like the next. from is how high the lowest needle hangs, in metres
 * of a full-sized tree: higher for those she walks by.
 */
export function crown(seed: number, from: number) {
  const random = createRandom(seed);
  const boughs: THREE.BufferGeometry[] = [];
  // line: the way from the trunk to the tip, for the bough to be bent as one when she pushes it
  const add = (cards: THREE.BufferGeometry[], turn: number, height: number, line = new THREE.Vector3()) => {
    for (const card of cards) card.rotateY(turn).translate(0, height, 0);
    // the whole bough raised, if any of it would hang too low
    const low = Math.min(...cards.map((card) => (card.computeBoundingBox(), card.boundingBox!.min.y)));
    for (const card of cards) {
      card.translate(0, Math.max(0, from - low), 0);
      const held = [line.x, line.y, line.z, height + Math.max(0, from - low)];
      card.setAttribute('boughLine', new THREE.Float32BufferAttribute(Array.from({ length: card.attributes.position.count }, () => held).flat(), 4));
      round(card, turn);
      boughs.push(card);
    }
  };
  const [tiers, top] = [44, 9.15];
  for (let i = 0; i < tiers; i++) {
    const share = i / (tiers - 1);
    const height = THREE.MathUtils.lerp(from + 0.3, top, share) + (random() - 0.5) * 0.24 * (1 - share);
    const length = ((1 - share) ** 0.8 * 2.3 + 0.55) * (0.75 + random() * 0.45);
    const [turn, droop] = [i * 2.4 + random(), 0.12 + random() * 0.36];
    // one flat and one upright, so it has body from any side
    const line = new THREE.Vector3(length, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -droop).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    add([bough(length, length * 0.72, -Math.PI / 2, droop), bough(length, Math.min(length * 0.55, 1.2), -0.35, droop)], turn, height, line);
  }
  // the leader: young growth standing up over the end of the trunk
  for (let k = 0; k < 3; k++) add([new THREE.PlaneGeometry(1, 0.55).translate(0.5, 0, 0).rotateZ(Math.PI / 2)], (k * Math.PI) / 3, 8.85);
  return mergeGeometries(boughs);
}

/**
 * Whole pines for the woods seen from further off: three boards crossed, standing on the ground,
 * with two pictures of pines made from the same boughs.
 */
export function createFarPine() {
  const boards = [0, 1, 2].map((i) => {
    const board = new THREE.PlaneGeometry(4.6, 9).translate(0, 4.5, 0);
    // shaded as a round tree and not as a board: each edge faces its own way out
    const [points, normals] = [board.attributes.position, board.attributes.normal];
    const normal = new THREE.Vector3();
    for (let k = 0; k < points.count; k++) {
      normal.set(Math.sign(points.getX(k)), 0.45, 0).normalize();
      normals.setXYZ(k, normal.x, normal.y, normal.z);
    }
    return board.rotateY((i * Math.PI) / 3);
  });
  const shape = mergeGeometries(boards);
  const material = foliageLook(
    { map: loadCutOut('pine-far'), alphaTest: 0.4, color: new THREE.Color().setScalar(SHADE.far) },
    (plain) => sway(plain, 0.13, 'position.y / 9.0', { kind: 'pine' }),
    2,
  );
  return { shape, material };
}
