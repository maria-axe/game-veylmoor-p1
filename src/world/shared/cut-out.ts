import * as THREE from 'three';
import { loadPicture } from './pictures';

/** Cut-out leaves are lit alike from both sides, by the way the whole plant faces and not each card. */
export function litAsOne<T extends THREE.Material>(material: T): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
    );
  };
  material.customProgramCacheKey = () => `${key} as one`;
  return material;
}

/** A picture of leaves or flowers on nothing, from textures/. */
export function loadCutOut(name: string) {
  const texture = loadPicture(`textures/${name}.webp`);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
