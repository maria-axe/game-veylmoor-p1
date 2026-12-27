import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadCutOut } from './cut-out';

/** How much of a light a thread takes whichever side it comes from, and how much more face on: they shine against the light too. */
const [ANY_SIDE, FACE_ON] = [0.45, 0.4];

let silk: THREE.MeshLambertMaterial | undefined;

/** Old threads grey with dust, seen only where a light falls on them. */
export function cobwebLook() {
  if (silk) return silk;
  silk = new THREE.MeshLambertMaterial({ map: loadCutOut('cobweb'), transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
  silk.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_lambert_pars_fragment>',
      THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
        'saturate( dot( geometryNormal, directLight.direction ) )',
        `( ${ANY_SIDE} + ${FACE_ON} * abs( dot( geometryNormal, directLight.direction ) ) )`,
      ),
    );
  };
  silk.customProgramCacheKey = () => 'cobweb';
  return silk;
}

/**
 * A tangle web in an upper corner, its middle at the origin: one sheet of threads across the corner and a lesser
 * one before it, for depth. isRight: the corner is the right one as seen from the front. kind: which of the two pictures.
 */
export function createCobweb(size: number, isRight: boolean, kind: 0 | 1 = 0) {
  const sheet = (side: number, picture: number, swing: number) => {
    const plane = new THREE.PlaneGeometry(side, side);
    const { uv, position } = plane.attributes;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (picture + (isRight ? 1 - uv.getX(i) : uv.getX(i))) / 2);
    plane.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(position.count * 3).fill(1), 3));
    // turned about the corner it hangs from, then all of it moved to the middle
    const way = isRight ? -1 : 1;
    return plane.translate((way * side) / 2, -side / 2, 0).rotateY(-way * swing).translate((-way * size) / 2, size / 2, 0);
  };
  return mergeGeometries([sheet(size, kind, 0), sheet(size * 0.72, 1 - kind, 0.6)]);
}
