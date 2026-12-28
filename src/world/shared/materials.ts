import * as THREE from 'three';
import { isTouchDevice } from '../../core/settings';
import { createBrushedSteel } from './art';

export const createMaterial = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...params });

const textures = new THREE.TextureLoader();

/** Those with a third picture, made from the other two: how smooth each spot is, and how shut in its crevices are. */
const FINISHED = new Set(['floor', 'oldfloor', 'oldwood', 'doorwood', 'kitchentile', 'kitchenfloor', 'bathfloor', 'stone', 'garagefloor', 'concrete', 'sidewalk', 'panels', 'darkbrick', 'oldtin', 'shutter', 'rustyshutter', 'rock', 'plaster', 'wall']);

/** Photographic material: colour, relief and, but for phones, its own shine: worn boards gleam and the cracks between them do not. */
export function createPhotoMaterial(name: string, repeatX: number, repeatY: number, color = 0xffffff) {
  const load = (kind: string) => {
    const texture = textures.load(`textures/${name}_${kind}.jpg`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = 8;
    if (kind === 'diff') texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const material = new THREE.MeshStandardMaterial({ map: load('diff'), normalMap: load('nor'), color, roughness: 0.85 });
  if (FINISHED.has(name) && !isTouchDevice()) {
    material.roughnessMap = material.aoMap = load('fin');
    material.roughness = 1;
  }
  return material;
}

/** Brushed steel: the scratches break up the shine. */
export function createSteel(color = 0xb4b8ba) {
  const scratches = createBrushedSteel();
  scratches.wrapS = scratches.wrapT = THREE.RepeatWrapping;
  return createMaterial({ color, map: scratches, roughnessMap: scratches, bumpMap: scratches, bumpScale: 0.3, metalness: 0.75, roughness: 0.55 });
}
