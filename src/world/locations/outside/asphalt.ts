import * as THREE from 'three';
import { VALUE_NOISE } from '../../shared/value-noise';
import { loadPicture } from '../../shared/pictures';

const textures = new Map<string, THREE.Texture>();
function load(file: string, isColor: boolean) {
  let texture = textures.get(file);
  if (!texture) {
    texture = loadPicture(`textures/${file}.jpg`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 16;
    if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
    textures.set(file, texture);
  }
  return texture;
}

/** Metres to one copy of the picture, how bright it is on the whole, and how much deeper its pores are made. */
const [SPAN, MEAN, RELIEF] = [2.1, 0.0236, 3.5];

/** Lays the pictures by where each spot is in the world, so that pieces of road meet without a seam. */
const layByPlace = (vertexShader: string) =>
  vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 roadAt;').replace(
    '#include <uv_vertex>',
    `#include <uv_vertex>
      vec3 roadPlace = (modelMatrix * vec4(position, 1.0)).xyz;
      roadAt = vec2(roadPlace.x, -roadPlace.z);
      vMapUv = roadAt / ${SPAN};
      #ifdef USE_NORMALMAP
        vNormalMapUv = vMapUv;
      #endif`,
  );

/** The grain of the asphalt, 1 where it is as bright as it is on the whole: pores below, stones above. */
const grain = /* glsl */ `
  float grainOf(vec3 tar) { return dot(tar, vec3(0.3333)) / ${MEAN}; }
`;

/**
 * Asphalt laid a few days ago: dark and even, open in its pores, with pale stones
 * strewn in it, without a crack, a patch or a stain.
 * The same picture lies twice, turned and at another size, so that it is never seen to repeat, and
 * once more much larger further off, where the pores themselves are too small to be seen.
 */
export function createAsphalt() {
  const material = new THREE.MeshStandardMaterial({ map: load('tarmac_diff', true), normalMap: load('tarmac_nor', false), roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = layByPlace(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 roadAt;\n${VALUE_NOISE}${grain}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = roadAt;
        vec2 turned = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
        float share = smoothstep(0.3, 0.7, valueNoise(p / 5.3));
        float far = smoothstep(3.0, 16.0, length(vViewPosition));
        float close = mix(grainOf(texture2D(map, p / ${SPAN}).rgb), grainOf(texture2D(map, turned / 1.7).rgb), share);
        float broad = grainOf(texture2D(map, turned / 6.0).rgb);
        // the pale stones strewn in it shine out, and still show as specks further off
        float stone = clamp(1.0 + (close - 1.0) * 1.25 + min(broad - 1.0, 2.0) * 0.9 * far, 0.1, 13.0);
        diffuseColor.rgb = vec3(0.027, 0.0276, 0.029) * stone * (0.94 + 0.12 * valueNoise(p / vec2(19.0, 7.0)));`,
      )
      // the sheen of fresh bitumen on the stones, none in the pores
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.82 - 0.08 * (stone - 1.0), 0.45, 0.95);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec2 lean = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
          // the second picture lies turned: so must what it says of the slopes
          lean = mix(lean, mat2(0.8, -0.6, 0.6, 0.8) * (texture2D(normalMap, turned / 1.7).xy * 2.0 - 1.0), share);
          // far off only the slow swell of the picture is left of its slopes, and a new road has none
          normal = normalize(tbn * normalize(vec3(lean * ${RELIEF.toFixed(1)} * (1.0 - 0.9 * far), 1.0)));
        #endif`,
      );
  };
  material.customProgramCacheKey = () => 'asphalt';
  return material;
}

/** Road paint: whole, with the grain of the asphalt showing under it. */
export function createRoadPaint(color: number) {
  const material = new THREE.MeshStandardMaterial({ map: load('tarmac_diff', true), color: 0xffffff, roughness: 0.6 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paint = { value: new THREE.Color(color) };
    shader.vertexShader = layByPlace(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 roadAt;\nuniform vec3 paint;\n${VALUE_NOISE}${grain}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = roadAt;
        diffuseColor.rgb = paint * (0.88 + 0.12 * valueNoise(p * 1.3)) * (0.72 + 0.16 * min(grainOf(texture2D(map, p / ${SPAN}).rgb), 2.0));`,
      );
  };
  material.customProgramCacheKey = () => 'road paint';
  return material;
}
