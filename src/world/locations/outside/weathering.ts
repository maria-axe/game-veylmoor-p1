import type * as THREE from 'three';

/**
 * Makes a wall look its age: broad stains that break up the repeating picture, streaks where the
 * rain runs down, and soot rising from the pavement. Worked out from where each spot is, so no
 * two houses match.
 */
export function weather<T extends THREE.MeshStandardMaterial>(material: T, strength = 1): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 wallAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nwallAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 wallAt;
        float wallHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wallNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wallHash(i), wallHash(i + vec2(1, 0)), f.x), mix(wallHash(i + vec2(0, 1)), wallHash(i + vec2(1, 1)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        {
          float along = wallAt.x + wallAt.z;
          float stain = wallNoise(vec2(along * 0.23, wallAt.y * 0.31)) * 0.6 + wallNoise(vec2(along * 0.9, wallAt.y * 0.7) + 7.0) * 0.4;
          // under the sills and ledges, long thin runs
          float run = smoothstep(0.55, 0.95, wallNoise(vec2(along * 3.1, wallAt.y * 0.16)) * 0.65 + wallNoise(vec2(along * 9.0, wallAt.y * 0.3) + 3.0) * 0.35);
          float soot = exp(-max(wallAt.y, 0.0) * 0.55) * (0.6 + 0.8 * stain);
          float worn = mix(0.95, 1.75, stain) * (1.0 - 0.4 * run) * (1.0 - 0.5 * clamp(soot, 0.0, 1.0));
          diffuseColor.rgb *= mix(1.0, worn, ${strength.toFixed(2)});
        }`,
      );
  };
  material.customProgramCacheKey = () => `weather ${strength}`;
  return material;
}
