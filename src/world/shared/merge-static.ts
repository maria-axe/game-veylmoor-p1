import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Plain floating point copy, without indices: compressed models store whole numbers. */
function plain(geometry: THREE.BufferGeometry) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const copy = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const values = new Float32Array(attribute.count * attribute.itemSize);
    for (let i = 0; i < attribute.count; i++) {
      for (let j = 0; j < attribute.itemSize; j++) values[i * attribute.itemSize + j] = attribute.getComponent(i, j);
    }
    copy.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
  }
  return copy;
}

/**
 * Joins the still meshes of a group that share a material into one, so they are drawn at
 * once. Anything that moves, hides or changes material must have userData.isDynamic.
 */
export function mergeStatic(root: THREE.Group) {
  const batches = new Map<string, THREE.Mesh[]>();
  const collect = (object: THREE.Object3D) => {
    if (object.userData.isDynamic || !object.visible) return;
    const mesh = object as THREE.Mesh;
    const material = mesh.material as THREE.Material;
    if (mesh.isMesh && !mesh.children.length && !Array.isArray(material) && !material.transparent && !Object.keys(mesh.geometry.morphAttributes).length) {
      const attributes = Object.keys(mesh.geometry.attributes).sort().join();
      const key = `${material.uuid} ${mesh.castShadow} ${mesh.receiveShadow} ${attributes}`;
      batches.set(key, [...(batches.get(key) ?? []), mesh]);
    }
    object.children.forEach(collect);
  };
  root.updateMatrixWorld(true);
  collect(root);

  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    // a mirrored part would be turned inside out
    if (meshes.some((mesh) => mesh.matrixWorld.determinant() < 0)) continue;
    const merged = mergeGeometries(meshes.map((mesh) => plain(mesh.geometry).applyMatrix4(mesh.matrixWorld)));
    const one = new THREE.Mesh(merged, meshes[0].material);
    one.castShadow = meshes[0].castShadow;
    one.receiveShadow = meshes[0].receiveShadow;
    root.add(one);
    meshes.forEach((mesh) => mesh.removeFromParent());
  }
}
