import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const textures = new THREE.TextureLoader();
const models = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();

/** Material fotográfico: cor e relevo. */
export function photo(name: string, u: number, v: number, color = 0xffffff) {
  const load = (kind: string) => {
    const texture = textures.load(`textures/${name}_${kind}.jpg`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(u, v);
    texture.anisotropy = 8;
    if (kind === 'diff') texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return new THREE.MeshStandardMaterial({ map: load('diff'), normalMap: load('nor'), color, roughness: 0.85 });
}

/** Cópia de um modelo do Poly Haven; cada arquivo é baixado uma vez só. */
export async function model(name: string) {
  let original = cache.get(name);
  if (!original) {
    original = models.loadAsync(`models/${name}/${name}.gltf`).then((gltf) => {
      gltf.scene.traverse((node) => (node.castShadow = node.receiveShadow = true));
      return gltf.scene;
    });
    cache.set(name, original);
  }
  return (await original).clone();
}
