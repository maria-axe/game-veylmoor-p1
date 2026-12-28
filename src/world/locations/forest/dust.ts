import * as THREE from 'three';

/** Years of dust: thick on whatever faces up, patchy everywhere else. */
export function dusty<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec3 dustAt;\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n  dustAt = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    shader.fragmentShader = `varying vec3 dustAt;
      float dustHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float dustSoft(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(dustHash(i), dustHash(i + vec2(1, 0)), f.x), mix(dustHash(i + vec2(0, 1)), dustHash(i + 1.0), f.x), f.y);
      }
      ${shader.fragmentShader}`.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float facing = max(0.0, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
      vec2 spread = dustAt.xz + dustAt.y * 0.7;
      float thick = dustSoft(spread * 1.3) * 0.5 + dustSoft(spread * 4.1) * 0.3 + dustSoft(spread * 17.0) * 0.2;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.15), clamp(facing * (0.08 + thick * 0.45) + thick * 0.06, 0.0, 0.5));
      // where the dust lies thin the old boards still gleam
      roughnessFactor = mix(roughnessFactor, 1.0, clamp(facing * (0.25 + thick * 1.2), 0.0, 1.0));`,
    );
  };
  material.customProgramCacheKey = () => 'dusty';
  return material;
}
