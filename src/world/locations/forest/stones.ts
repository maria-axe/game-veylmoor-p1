import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPhotoMaterial } from '../../shared/materials';
import { createRandom } from '../../shared/random';
import { VALUE_NOISE } from '../../shared/value-noise';

/** A few stones of different shapes, rounded by the water: lumps pushed in and out of a ball. Each for close by and, plainer, for far off. */
export function createStones(random: () => number) {
  return Array.from({ length: 4 }, () => {
    const cuts = Array.from({ length: 9 }, () => ({ way: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), at: 0.62 + random() * 0.3 }));
    const carve = (detail: number) => {
      const stone = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'));
      const { position } = stone.attributes;
      const point = new THREE.Vector3();
      const uv = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i);
        // worn faces, each a plane the ball is cut back towards
        for (const { way, at } of cuts) point.addScaledVector(way, -Math.max(0, point.dot(way) - at) * 0.85);
        position.setXYZ(i, point.x, point.y, point.z);
        uv.set([point.x * 0.5 + point.y * 0.3, point.z * 0.5 + point.y * 0.4], i * 2);
      }
      stone.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      stone.computeVertexNormals();
      return stone;
    };
    return { shape: carve(2), coarse: carve(0) };
  });
}

let mossy: THREE.MeshStandardMaterial | undefined;

/** The rock of the shore as it is under the trees: darker, earth about its foot and moss creeping up from it. */
function createMossyRock() {
  if (mossy) return mossy;
  const material = createPhotoMaterial('rock', 1, 1, 0x66695f);
  material.roughness = 0.95;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 stoneAt;')
      // the picture keeps its own size on stones of every size, a metre and a half across
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      float grown = length(instanceMatrix[2].xyz) * 1.33;
      vMapUv *= grown;
      vNormalMapUv *= grown;`,
      )
      // where each spot is, and how high above the middle of its stone, which lies just over the ground
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      vec4 inWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      stoneAt = vec4(inWorld.xyz, (inWorld.y - (modelMatrix * instanceMatrix[3]).y) / length(instanceMatrix[2].xyz));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 stoneAt;${VALUE_NOISE}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      {
        float broken = valueNoise(stoneAt.xz * 7.0 + stoneAt.y * 5.0) * 0.6 + valueNoise(stoneAt.xz * 23.0 - stoneAt.y * 17.0) * 0.4;
        float earth = 1.0 - smoothstep(0.0, 0.3, stoneAt.w + (broken - 0.5) * 0.3);
        float moss = smoothstep(0.5, 0.68, broken) * (1.0 - smoothstep(0.15, 0.6, stoneAt.w));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.032, 0.009) * (0.5 + broken), moss * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.014, 0.007), earth * 0.85);
      }`,
      );
  };
  material.customProgramCacheKey = () => 'mossy rock';
  return (mossy = material);
}

/**
 * Stones lying in the woods, one for each of the items: all of one of the shapes of the shore, drawn at once,
 * turned and stretched so that none looks like the next. place sets the item for the i-th.
 */
export function createForestStones(seed: number, count: number, place: (item: THREE.Object3D, i: number) => void) {
  const [{ shape, coarse }] = createStones(createRandom(seed));
  const mesh = new THREE.InstancedMesh(shape, createMossyRock(), count);
  const item = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    place(item, i);
    item.updateMatrix();
    mesh.setMatrixAt(i, item.matrix);
  }
  mesh.receiveShadow = true;
  return { mesh, coarse };
}
