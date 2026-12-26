import * as THREE from 'three';

/** Value noise in the measures of the car, so that it runs on over doors and panels. */
const noise = /* glsl */ `
float carHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float carNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(carHash(i), carHash(i + vec3(1, 0, 0)), f.x), mix(carHash(i + vec3(0, 1, 0)), carHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(carHash(i + vec3(0, 0, 1)), carHash(i + vec3(1, 0, 1)), f.x), mix(carHash(i + vec3(0, 1, 1)), carHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}`;

/**
 * A car that is driven: road dirt thrown up low on its sides, dust lying on top, runs left by the
 * rain and, in the paint, the grain of metal under a lacquer that is never quite flat.
 * dirt: how much of all that there is, from 0, just washed, to 1.
 */
export function weather(material: THREE.MeshStandardMaterial, dirt: THREE.IUniform<number>) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dirt = dirt;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 carAt;\nvarying vec3 carFacing;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncarAt = position;\ncarFacing = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 carAt;\nvarying vec3 carFacing;\nuniform float dirt;\nfloat carDirt, carNear;\n${noise}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        carNear = 1.0 - smoothstep(3.0, 11.0, length(vViewPosition));
        float blotch = carNoise(carAt * 5.0) * 0.6 + carNoise(carAt * 17.0) * 0.4;
        float specks = carNoise(carAt * 95.0) * 0.55 + carNoise(carAt.zxy * 233.0) * 0.45;
        // most at the sills and behind the wheels
        float behind = max(1.0 - length((carAt.yz - vec2(0.45, 1.0)) * vec2(1.0, 0.8)) / 0.62, 1.0 - length((carAt.yz - vec2(0.45, -1.95)) * vec2(1.0, 0.8)) / 0.62);
        float low = 1.0 - smoothstep(0.42, 1.0, carAt.y + (blotch - 0.5) * 0.5);
        float thrown = max(low, max(behind, 0.0) * 1.1);
        float splash = thrown * smoothstep(0.75 - 0.5 * dirt, 1.1 - 0.35 * dirt, blotch * 0.55 + specks * 0.45 + thrown * 0.2);
        // runs down the sides
        float isSide = 1.0 - smoothstep(0.3, 0.7, abs(carFacing.y));
        float runs = isSide * smoothstep(0.6, 0.85, carNoise(vec3(carAt.x * 38.0, carAt.y * 2.2, carAt.z * 38.0))) * 0.1;
        float film = smoothstep(0.4, 0.95, carFacing.y) * (0.02 + 0.09 * blotch) + 0.03 * blotch;
        carDirt = clamp((splash * 0.6 + runs + film) * smoothstep(0.0, 0.7, dirt), 0.0, 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.068, 0.05), vec3(0.15, 0.125, 0.095), specks), carDirt);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + 0.07 * blotch, 0.95, min(1.0, carDirt * 1.3));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - carDirt;')
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          vec3 grain = floor(carAt * 900.0);
          vec3 flake = vec3(carHash(grain), carHash(grain + 7.0), carHash(grain + 13.0)) - 0.5;
          normal = normalize(normal + flake * 0.055 * carNear);
          vec3 peel = vec3(carNoise(carAt * 130.0), carNoise(carAt * 130.0 + 19.0), carNoise(carAt * 130.0 + 41.0)) - 0.5;
          clearcoatNormal = normalize(clearcoatNormal + peel * 0.035 * carNear);
        #endif`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= 1.0 - min(1.0, carDirt * 1.25);
          material.clearcoatRoughness = min(1.0, material.clearcoatRoughness + 0.1 * blotch);
        #endif`,
      );
  };
}

/**
 * The back wheels stand partly where the trunk is. What of them would show inside, above the floor
 * and within its walls, is not drawn; from outside it is out of sight. toCar: from the world to the car.
 */
export function keepOutOfTrunk(wheel: THREE.Object3D, toCar: THREE.IUniform<THREE.Matrix4>, floor: number, inside: number) {
  wheel.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const whole = mesh.material as THREE.MeshStandardMaterial;
    const before = whole.onBeforeCompile;
    const material = (mesh.material = whole.clone());
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.uniforms.toCar = toCar;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 toCar;\nvarying vec3 inCar;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ninCar = (toCar * modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 inCar;')
        .replace('#include <clipping_planes_fragment>', `if (inCar.y > ${floor.toFixed(3)} && abs(inCar.x) < ${inside.toFixed(3)}) discard;\n#include <clipping_planes_fragment>`);
    };
    material.customProgramCacheKey = () => `trunk-${before}`;
  });
}
