import * as THREE from 'three';
import { FACE } from './expressions';

/* The pieces of her model: how each takes the light, and which of them are what. */

const PIECES = ['head', 'skin', 'mouth', 'eyes', 'brows', 'scalp', 'hair', 'shirt', 'pants', 'shoes'] as const;
export type Pieces = Record<(typeof PIECES)[number], THREE.SkinnedMesh>;

const { smoothstep } = THREE.MathUtils;

/** Shades a piece by the vertex: what of each of its three colours stays there. */
function shade(geometry: THREE.BufferGeometry, at: (i: number) => [number, number, number]) {
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, (_, i) => at(i)).flat(), 3));
}

/** The further in, the less light comes into a mouth. */
function darkenInwards(geometry: THREE.BufferGeometry) {
  const { position } = geometry.attributes;
  shade(geometry, (i) => {
    const light = 0.08 + 0.72 * smoothstep(position.getZ(i), 0.014, 0.068);
    return [light, light, light];
  });
}

/** Where her head ends and her body begins, by how far ahead (z): how high. */
const COLLAR = [[-0.104, 1.393], [-0.081, 1.415], [-0.064, 1.415], [-0.026, 1.401], [-0.006, 1.384], [0.025, 1.365]];
/** How much lighter the picture of her body is than that of her neck. */
const LIGHTER = [1.17, 1.22, 1.27];

function collarAt(z: number) {
  const next = Math.max(1, COLLAR.findIndex(([ahead]) => ahead >= z));
  const [[from, low], [to, high]] = z > 0.025 ? COLLAR.slice(-2) : COLLAR.slice(next - 1, next + 1);
  return THREE.MathUtils.clamp(THREE.MathUtils.mapLinear(z, from, to, low, high), 1.363, 1.415);
}

/**
 * Two things about the skin of her head. The insides of her cheeks and lips are a part of it, as pale as the
 * rest: they are made dark and red. And its neck, darker than her shoulders, grows as light as they are on its way down.
 */
function tintHead(geometry: THREE.BufferGeometry) {
  const { position, normal, uv } = geometry.attributes;
  shade(geometry, (i) => {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    // they have a place of their own in the picture, at the top and off its middle
    const isInside = Math.abs(x) < 0.036 && Math.abs(y - FACE.lips) < 0.026 && z > -0.01 && uv.getY(i) < 0.142 && Math.abs(uv.getX(i) - 0.5) > 0.28;
    if (!isInside) {
      const share = 1 - smoothstep(y - collarAt(z), 0, 0.07);
      return LIGHTER.map((more) => 1 + (more - 1) * share) as [number, number, number];
    }
    // turned from every light, or they would glint
    normal.setXYZ(i, 0, 0, -1);
    const light = 0.05 + 0.5 * smoothstep(z, 0.05, 0.078);
    return [light, light * 0.5, light * 0.46];
  });
}

/** Gives her materials what the file cannot tell. */
export function prepareBody(model: THREE.Object3D): Pieces {
  const pieces = Object.fromEntries(PIECES.map((name) => [name, model.getObjectByName(name)])) as Pieces;
  const look = (name: keyof Pieces) => pieces[name].material as THREE.MeshStandardMaterial;
  for (const piece of Object.values(pieces)) {
    const { map, normalMap } = piece.material as THREE.MeshStandardMaterial;
    for (const picture of [map, normalMap]) if (picture) picture.anisotropy = 8;
  }
  // skin is soft, never glossy
  for (const name of ['head', 'skin'] as const) look(name).envMapIntensity = 0.5;
  // the edges of fine hair are smoothed by the samples of each pixel, in no need of being sorted; how much they cover
  // stays out of the picture itself, or the page would show through it
  Object.assign(look('hair'), {
    alphaToCoverage: true,
    alphaTest: 0.12,
    roughness: 0.68,
    envMapIntensity: 0.4,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  // what lies on her skin fades into it, and is drawn before any glass
  for (const name of ['scalp', 'brows'] as const) {
    Object.assign(look(name), { transparent: true, depthWrite: false, alphaTest: 0.01, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    pieces[name].renderOrder = -1;
  }
  // deep in a mouth nothing glints: a shine there would show as a grey patch
  pieces.mouth.material = new THREE.MeshLambertMaterial({ map: look('mouth').map, vertexColors: true });
  darkenInwards(pieces.mouth.geometry);
  look('head').vertexColors = true;
  tintHead(pieces.head.geometry);
  // these throw no shadow that would be seen, and the lids would shade the eyes with hard edges
  for (const name of ['mouth', 'eyes', 'brows', 'scalp'] as const) pieces[name].castShadow = false;
  return pieces;
}
