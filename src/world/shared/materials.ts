import * as THREE from 'three';

export const createMaterial = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...params });

const textures = new THREE.TextureLoader();

/** Photographic material: colour and relief. */
export function createPhotoMaterial(name: string, repeatX: number, repeatY: number, color = 0xffffff) {
  const load = (kind: string) => {
    const texture = textures.load(`textures/${name}_${kind}.jpg`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = 8;
    if (kind === 'diff') texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return new THREE.MeshStandardMaterial({ map: load('diff'), normalMap: load('nor'), color, roughness: 0.85 });
}
