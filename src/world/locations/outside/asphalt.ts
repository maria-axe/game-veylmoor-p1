import * as THREE from 'three';
import { puddlePicture, PUDDLE_SPAN } from './ground';

const textures = new Map<string, THREE.Texture>();
function load(file: string, isColor: boolean) {
  let texture = textures.get(file);
  if (!texture) {
    texture = new THREE.TextureLoader().load(`textures/${file}.jpg`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 16;
    if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
    textures.set(file, texture);
  }
  return texture;
}

/** Where the lanes are, measured from the middle of the road: the first, how far apart, and the last. */
export interface Lanes {
  first: number;
  apart: number;
  last: number;
  /** The middle of a straight road along z; without it, the road is a ribbon and knows its own middle. */
  middle?: number;
}

const noise = /* glsl */ `
  float roadHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float roadNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(roadHash(i), roadHash(i + vec2(1, 0)), f.x), mix(roadHash(i + vec2(0, 1)), roadHash(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Lays the pictures by where each spot is in the world, so that pieces of road meet without a seam. */
const layByPlace = (vertexShader: string, isRibbon: boolean) =>
  vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec2 roadAt;\n${isRibbon ? 'attribute float across;\nvarying float roadAcross;' : ''}`)
    .replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vec3 roadPlace = (modelMatrix * vec4(position, 1.0)).xyz;
      roadAt = vec2(roadPlace.x, -roadPlace.z);
      vMapUv = roadAt / 2.3;
      #ifdef USE_NORMALMAP
        vNormalMapUv = vMapUv;
      #endif
      ${isRibbon ? 'roadAcross = across;' : ''}`,
    );

/**
 * Old asphalt after rain: two pictures of it over one another so that neither is seen to repeat,
 * cracked stretches, squares dug up and filled again, the lanes polished by wheels and stained with
 * oil down their middles, and water lying in the hollows. wet: how much of that water there is.
 */
export function createAsphalt({ lanes, wet = 1, tint = 0xffffff }: { lanes?: Lanes; wet?: number; tint?: number } = {}) {
  const isRibbon = !!lanes && lanes.middle === undefined;
  const material = new THREE.MeshStandardMaterial({ map: load('tarmac_diff', true), normalMap: load('tarmac_nor', false), color: tint, roughness: 1 });
  material.normalScale.setScalar(1.2);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      cracked: { value: load('asphalt_diff', true) },
      crackedNormal: { value: load('asphalt_nor', false) },
      puddles: { value: puddlePicture() },
      lanes: { value: new THREE.Vector4(lanes?.first ?? 0, lanes?.apart ?? 1, lanes?.last ?? 0, lanes?.middle ?? 0) },
      wet: { value: wet },
    });
    shader.vertexShader = layByPlace(shader.vertexShader, isRibbon);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 roadAt;
        ${isRibbon ? 'varying float roadAcross;' : ''}
        uniform sampler2D cracked, crackedNormal, puddles;
        uniform vec4 lanes;
        uniform float wet;
        float roadWater, roadCracks, roadFilled, roadPolish;
        ${noise}`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = roadAt;
        float near = 1.0 - smoothstep(25.0, 90.0, length(vViewPosition));
        // the same grain turned and at another size, by patches
        vec2 turned = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
        float broad = roadNoise(p / 7.3) * 0.65 + roadNoise(turned / 2.9) * 0.35;
        vec3 tar = mix(texture2D(map, p / 2.3).rgb, texture2D(map, turned / 3.7).rgb, smoothstep(0.35, 0.65, broad));

        // where it has given way
        vec3 worn = texture2D(cracked, turned / 3.0).rgb;
        roadCracks = smoothstep(0.56, 0.68, roadNoise(p / 11.0 + 5.0) * 0.7 + roadNoise(turned / 4.1) * 0.3);
        tar = mix(tar, worn * 0.62, roadCracks);

        // dug up and filled in: a square of darker, smoother tar with a poured seam round it
        vec2 cell = floor(p / vec2(13.0, 9.0));
        vec2 spot = p - (cell + 0.5) * vec2(13.0, 9.0) - (vec2(roadHash(cell + 1.7), roadHash(cell + 4.1)) - 0.5) * vec2(5.0, 3.0);
        vec2 size = vec2(0.9 + 2.4 * roadHash(cell + 8.3), 0.6 + 1.1 * roadHash(cell + 2.9));
        float rim = max(abs(spot.x) - size.x, abs(spot.y) - size.y) + (roadNoise(p * 3.0) - 0.5) * 0.05;
        float isDug = step(0.62, roadHash(cell));
        roadFilled = isDug * smoothstep(0.02, -0.02, rim);
        tar = mix(tar, texture2D(map, p.yx / 1.6).rgb * 0.62, roadFilled);
        float seam = isDug * smoothstep(0.06, 0.025, abs(rim)) * near;
        // long joints sealed with a wandering line of tar
        float joint = abs(mod(p.y + 0.35 * sin(p.x * 0.21) + 0.12 * roadNoise(p * 0.9), 8.4) - 4.2);
        seam = max(seam, smoothstep(0.055, 0.02, joint) * step(0.42, roadNoise(vec2(p.x / 9.0, floor(p.y / 8.4) * 3.7))) * near);
        tar *= 1.0 - 0.72 * seam;

        roadPolish = 0.0;
        ${
          lanes
            ? /* glsl */ `
        float side = abs(${isRibbon ? 'roadAcross' : '-roadAt.y - lanes.w'});
        float inLane = mod(side - lanes.x + lanes.y * 0.5, lanes.y) - lanes.y * 0.5;
        float isLane = step(lanes.x - lanes.y * 0.5, side) * step(side, lanes.z + lanes.y * 0.5);
        // two tracks where the wheels go, and what engines have dripped between them
        roadPolish = isLane * exp(-pow((abs(inLane) - 0.82) / 0.3, 2.0)) * (0.5 + 0.5 * roadNoise(p / vec2(6.0, 1.3)));
        float oil = isLane * exp(-pow(inLane / 0.34, 2.0)) * smoothstep(0.35, 0.8, roadNoise(p * vec2(0.35, 1.6)) * 0.6 + roadNoise(p * vec2(2.3, 3.1)) * 0.4);
        tar *= 1.0 - 0.24 * roadPolish - 0.5 * oil;`
            : ''
        }
        // dust and stains, from one stretch to the next
        tar *= 0.72 + 0.6 * roadNoise(p / 17.0 + 3.0) * (0.75 + 0.5 * roadNoise(turned / 1.7));

        // the edge wanders and breaks up against the stones
        vec2 stray = vec2(roadNoise(p * 0.9 + 9.0), roadNoise(p * 0.9 + 31.0)) - 0.5;
        float hollow = texture2D(puddles, (p + stray * 1.6) / ${PUDDLE_SPAN.toFixed(1)}).r;
        hollow += (roadNoise(p * 1.7) - 0.5) * 0.17 + ((roadNoise(p * 6.0) - 0.5) * 0.09 + (roadNoise(p * 23.0) - 0.5) * 0.06) * near;
        roadWater = smoothstep(0.47, 0.4, hollow) * wet * (1.0 - 0.6 * roadFilled);
        float damp = smoothstep(0.68, 0.46, hollow) * wet;
        tar *= 1.0 - 0.45 * damp;
        diffuseColor.rgb *= tar;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        float roughnessFactor = 0.9 - 0.12 * dot(tar, vec3(2.0)) - 0.2 * roadPolish - 0.14 * roadFilled - 0.22 * seam - 0.2 * damp;
        roughnessFactor = mix(roughnessFactor, 0.07, roadWater);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
          mapN.xy *= normalScale;
          vec3 brokenN = texture2D(crackedNormal, turned / 3.0).xyz * 2.0 - 1.0;
          // the second picture lies turned: so must what it says of the slopes
          brokenN.xy = vec2(brokenN.x * 0.8 + brokenN.y * 0.6, -brokenN.x * 0.6 + brokenN.y * 0.8) * 1.6;
          mapN = mix(mapN, brokenN, roadCracks * (1.0 - roadFilled));
          normal = normalize(tbn * normalize(mapN));
          // still water is level, whatever lies under it
          normal = normalize(mix(normal, nonPerturbedNormal, roadWater * 0.97));
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      // the water mirrors a night sky, not the room the other things borrow their gloss from; lamps still show in it
      `#include <lights_fragment_end>
      reflectedLight.indirectSpecular *= mix(vec3(1.0), vec3(0.34, 0.3, 0.32), roadWater);`,
    );
  };
  material.customProgramCacheKey = () => `asphalt ${lanes ? (isRibbon ? 'ribbon' : 'straight') : 'plain'}`;
  return material;
}

/** Road paint: whole, with the grain of the asphalt showing under it. */
export function createRoadPaint(color: number) {
  const material = new THREE.MeshStandardMaterial({ map: load('tarmac_diff', true), color: 0xffffff, roughness: 0.6 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paint = { value: new THREE.Color(color) };
    shader.vertexShader = layByPlace(shader.vertexShader, false);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 roadAt;\nuniform vec3 paint;\n${noise}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = roadAt;
        vec3 tar = texture2D(map, p / 2.3).rgb;
        diffuseColor.rgb = paint * (0.88 + 0.12 * roadNoise(p * 1.3)) * (0.8 + 1.1 * dot(tar, vec3(0.8)));`,
      );
  };
  material.customProgramCacheKey = () => 'road paint';
  return material;
}
