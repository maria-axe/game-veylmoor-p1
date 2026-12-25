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
    // a name ending in .glb is one file; the others are a folder with a .gltf of the same name
    const file = name.endsWith('.glb') ? name : `${name}/${name}.gltf`;
    original = loader.loadAsync(`models/${file}`).then((gltf) => {
      gltf.scene.traverse((node) => (node.castShadow = node.receiveShadow = true));
      return gltf.scene;
    });
    cache.set(name, original);
  }
  return (await original).clone();
}
