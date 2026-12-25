import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// the model files are compressed with Meshopt
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();

/**
 * Glass that bends light has the whole scene drawn a second time, everything in it. Plain
 * see-through glass looks all but the same in these dim rooms. A lens is simply dark.
 */
function plainGlass(material: THREE.MeshPhysicalMaterial) {
  if (!(material.transmission > 0)) return;
  material.transmission = 0;
  if (material.name.includes('lens')) return;
  material.transparent = true;
  // bottles keep their colour; the pane over a clock face is hardly there
  material.opacity = material.name.startsWith('wine') ? 0.55 : 0.18;
}

/** Small things made with far more triangles than can ever be seen. */
const OVERMADE = new Set(['book_encyclopedia_set_01', 'potted_plant_02']);
/** How far the surface may move, as a share of the size of the piece. */
const TOLERANCE = 0.003;

/** Draws the same shape with fewer triangles, keeping its picture and shading where they were. */
function thin(geometry: THREE.BufferGeometry) {
  const { index, attributes } = geometry;
  const { position, normal, uv } = attributes;
  if (!index || !normal || !uv) return;
  // plain numbers: compressed models store whole ones
  const places = new Float32Array(position.count * 3);
  const looks = new Float32Array(position.count * 5);
  for (let i = 0; i < position.count; i++) {
    places.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    looks.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)], i * 5);
  }
  const [fewer] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index.array), places, 3, looks, 5, [0.5, 0.5, 0.5, 1, 1], null, 0, TOLERANCE, ['LockBorder']);
  geometry.setIndex(new THREE.BufferAttribute(fewer, 1));
}

/** A copy of a Poly Haven model; each file is downloaded once. */
export async function loadModel(name: string) {
  let original = cache.get(name);
  if (!original) {
    // a name ending in .glb is one file; the others are a folder with a .gltf of the same name
    const file = name.endsWith('.glb') ? name : `${name}/${name}.gltf`;
    original = Promise.all([loader.loadAsync(`models/${file}`), MeshoptSimplifier.ready]).then(([gltf]) => {
      gltf.scene.traverse((node) => {
        node.castShadow = node.receiveShadow = true;
        if (!(node instanceof THREE.Mesh)) return;
        plainGlass(node.material as THREE.MeshPhysicalMaterial);
        if (OVERMADE.has(name)) thin(node.geometry);
      });
      return gltf.scene;
    });
    cache.set(name, original);
  }
  return (await original).clone();
}
