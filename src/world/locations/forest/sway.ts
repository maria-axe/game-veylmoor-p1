import type * as THREE from 'three';

/** The clock of the wind, shared by everything it moves. */
export const windTime = { value: 0 };

/**
 * Makes instanced foliage move in the wind, on the graphics card. reach is how far, in metres
 * of the model, and weight a GLSL expression of position: 0 held fast, 1 free.
 */
export function sway<T extends THREE.Material>(material: T, reach: number, weight = '1.0'): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = `uniform float windTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        // each plant its own moment, and a slow gust passing over them all
        float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9;
        float gust = 0.6 + 0.4 * sin(windTime * 0.37 + phase * 0.11);
        float free = (${weight}) * ${reach.toFixed(3)} * gust;
        transformed.x += sin(windTime * 1.5 + phase + position.y * 0.6) * free;
        transformed.z += cos(windTime * 1.1 + phase * 1.3) * free * 0.7;
        // the quick flutter of the leaves themselves
        transformed.y += sin(windTime * 4.3 + position.x * 5.0 + position.z * 3.0 + phase) * free * 0.35;
      #endif`,
    );
  };
  material.customProgramCacheKey = () => `sway ${reach} ${weight}`;
  return material;
}
