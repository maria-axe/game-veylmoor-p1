import * as THREE from 'three';

/* The pieces of her model: how each takes the light, and which of them are what. */

const PIECES = ['head', 'skin', 'mouth', 'eyes', 'brows', 'scalp', 'hair', 'shirt', 'pants', 'shoes'] as const;
export type Pieces = Record<(typeof PIECES)[number], THREE.SkinnedMesh>;

/** The further in, the less light comes into a mouth. */
function darkenInwards(geometry: THREE.BufferGeometry) {
  const { position } = geometry.attributes;
  const shades = Array.from({ length: position.count }, (_, i) => 0.06 + 0.74 * THREE.MathUtils.smoothstep(position.getZ(i), 0.038, 0.072));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades.flatMap((shade) => [shade, shade, shade]), 3));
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
  Object.assign(look('mouth'), { vertexColors: true, roughness: 0.5, envMapIntensity: 0.15 });
  darkenInwards(pieces.mouth.geometry);
  // these throw no shadow that would be seen, and the lids would shade the eyes with hard edges
  for (const name of ['mouth', 'eyes', 'brows', 'scalp'] as const) pieces[name].castShadow = false;
  return pieces;
}
