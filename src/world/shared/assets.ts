import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// the model files are compressed with Meshopt
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();

/** A copy of a Poly Haven model; each file is downloaded once. */
export async function loadModel(name: string) {
  let original = cache.get(name);
  if (!original) {
    original = loader.loadAsync(`models/${name}/${name}.gltf`).then((gltf) => {
      gltf.scene.traverse((node) => (node.castShadow = node.receiveShadow = true));
      return gltf.scene;
    });
    cache.set(name, original);
  }
  return (await original).clone();
}
