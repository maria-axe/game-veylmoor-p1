import * as THREE from 'three';
import { createPhotoMaterial } from '../../../shared/materials';
import { createRandom } from '../../../shared/random';
import { VALUE_NOISE } from '../../../shared/value-noise';
import { paint } from '../../outside/paint';

export type Materials = ReturnType<typeof createMaterials>;

/** Everything the station is made of. Colours vary by the vertex, so that one material serves many things. */
export function createMaterials() {
  const photo = (name: string, colour: number, roughness: number) => {
    const material = createPhotoMaterial(name, 1, 1, colour);
    material.vertexColors = true;
    material.roughness = roughness;
    return material;
  };
  const plain = (parameters: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...parameters });
  const tin = photo('oldtin', 0x9a8d86, 0.62);
  tin.metalness = 0.35;
  tin.side = THREE.DoubleSide;
  return {
    wall: photo('oldwood', 0xd6cec0, 0.93),
    floor: photo('oldfloor', 0x9c8c7c, 0.86),
    tin,
    boards: createFlakingPaint(),
    // the lamp inside, seen between the planks over the windows
    glow: new THREE.MeshBasicMaterial({ map: createGlow() }),
    // the glass of the pumps
    globe: plain({ roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.42, depthWrite: false }),
    paint: createPeelingPaint(0xc8c0b8, 0.66, 0.3),
    // the drum indoors: dull, dark, rusted through
    drum: createPeelingPaint(0x6e625a, 0.96, 0.05),
    dull: plain({ roughness: 0.93, side: THREE.DoubleSide }),
    iron: plain({ roughness: 0.55, metalness: 0.65 }),
    glass: plain({ roughness: 0.18, metalness: 0.35 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0x201a10, emissive: 0xffb257, emissiveIntensity: 2.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x201a10, emissive: 0xffc27a, emissiveIntensity: 1.6 }),
  };
}

/**
 * Lap boards once painted white: a dirty grey film the grain shows through, half worn in places and gone to
 * silvery wood in fine flakes along each board, most at its lower edge and ends. Reads the picture's place as
 * siding.ts lays it: eight times the length in tenths of a metre, a shift of its own, then the way along.
 * A place below nothing is the back of a board, seen from indoors.
 */
function createFlakingPaint() {
  const material = createPhotoMaterial('oldwood', 1, 1);
  material.vertexColors = true;
  material.roughness = 0.92;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 peelAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npeelAt = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 peelAt;${VALUE_NOISE}`).replace(
      '#include <color_fragment>',
      /* glsl */ `{
        float tone = vColor.r;
        // the grain of the photograph, about one
        float grain = clamp(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) / 0.061, 0.35, 2.0);
        vec3 wood = vec3(0.088, 0.07, 0.052) * grain;
        if (vMapUv.y < 0.0) diffuseColor.rgb = wood * 0.3;
        else {
          float across = clamp((fract(vMapUv.x * 5.0) - 0.075) / 0.75, 0.0, 1.0);
          float span = floor(vMapUv.y / 8.0) * 0.1;
          float along = (fract(vMapUv.y / 8.0) * 8.0 - fract(tone * 17.0) * 4.0) * 1.5;
          float toEnd = min(along, span - along);
          float board = fract(tone * 43.7) * 40.0;
          float fine = valueNoise(vec2(along * 11.0 + board, across * 11.0 + board * 0.37));
          // long upright runs, over several boards
          float run = valueNoise(vec2((peelAt.x + peelAt.z) * 5.5, peelAt.y * 0.9 + fine * 0.25));
          float y = peelAt.y;
          float under = (1.0 - smoothstep(0.7, 1.7, abs(abs(peelAt.x) - 2.95))) * (1.0 - smoothstep(0.8, 1.35, y)) * step(-19.4, peelAt.z);
          float wear = (fine - 0.5) * 0.75 + (1.0 - grain) * 0.2 + (run - 0.5) * 0.25 + (1.0 - smoothstep(0.0, 0.4, across)) * 0.2
            + (1.0 - smoothstep(0.02, 0.3, toEnd)) * 0.2 + (1.0 - smoothstep(0.05, 1.2, y)) * 0.13 + under * 0.05 + fract(tone * 7.3) * 0.16 - 0.2;
          vec3 paint = vec3(0.2, 0.2, 0.182) * (0.55 + 0.45 * grain);
          vec3 worn = vec3(0.125, 0.115, 0.1) * (0.3 + 0.7 * grain);
          vec3 colour = mix(mix(paint, worn, smoothstep(-0.04, 0.13, wear)), wood, smoothstep(0.16, 0.22, wear)) * (0.25 + 0.75 * tone);
          // dirt run down from the eaves and the sills, the damp at the foot, the shadow of the board above
          float streak = smoothstep(0.5, 0.85, run) * max(smoothstep(1.9, 3.2, y), 1.0 - smoothstep(0.3, 1.15, y));
          colour *= (1.0 - 0.35 * streak) * (1.0 - 0.5 * (1.0 - smoothstep(0.02, 0.55, y + (run - 0.5) * 0.4)));
          colour *= (1.0 - 0.65 * smoothstep(0.68, 0.86, across)) * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.012, toEnd)));
          diffuseColor.rgb = colour;
        }
      }`,
    );
  };
  material.customProgramCacheKey = () => 'flaking paint';
  return material;
}

/** A lit window from outside: dirty glass, brighter to the right, the shapes of shelves dim behind it. */
function createGlow() {
  const random = createRandom(29);
  return paint(256, 128, (draw) => {
    draw.fillStyle = '#100904';
    draw.fillRect(0, 0, 256, 128);
    const light = draw.createRadialGradient(215, 82, 4, 200, 76, 215);
    light.addColorStop(0, '#5a3610');
    light.addColorStop(0.45, '#33200c');
    light.addColorStop(1, '#100904');
    draw.fillStyle = light;
    draw.fillRect(0, 0, 256, 128);
    // what stands inside, dark against it
    draw.fillStyle = 'rgba(8, 4, 2, 0.5)';
    for (const y of [50, 92]) {
      draw.fillRect(20, y, 190, 4);
      for (let x = 24; x < 200; x += 9 + random() * 20) {
        const tall = 8 + random() * 18;
        draw.fillRect(x, y - tall, 4 + random() * 9, tall);
      }
    }
    // grime on the pane: smears, runs, and thick in the corners
    for (let i = 0; i < 420; i++) {
      draw.fillStyle = `rgba(${random() < 0.2 ? '96, 76, 48' : '6, 4, 2'}, ${0.05 + random() * 0.16})`;
      draw.beginPath();
      draw.ellipse(random() * 256, random() * 128, 1 + random() * 11, 1 + random() * 6, random() * 3, 0, 7);
      draw.fill();
    }
    for (let i = 0; i < 24; i++) {
      draw.fillStyle = 'rgba(6, 4, 2, 0.2)';
      draw.fillRect(random() * 256, 0, 1 + random() * 3, 30 + random() * 90);
    }
    for (const [x, y] of [[0, 0], [256, 0], [0, 128], [256, 128]]) {
      const corner = draw.createRadialGradient(x, y, 0, x, y, 80);
      corner.addColorStop(0, 'rgba(5, 3, 2, 0.9)');
      corner.addColorStop(1, 'rgba(5, 3, 2, 0)');
      draw.fillStyle = corner;
      draw.fillRect(0, 0, 256, 128);
    }
  });
}

/** Old paint, the colour of the vertex, flaking off rusted metal in patches. */
function createPeelingPaint(rust: number, roughness: number, metalness: number) {
  const material = createPhotoMaterial('oldtin', 1, 1, rust);
  material.vertexColors = true;
  material.roughness = roughness;
  material.metalness = metalness;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 peelAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npeelAt = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 peelAt;${VALUE_NOISE}`).replace(
      '#include <color_fragment>',
      /* glsl */ `{
        vec2 on = vec2(peelAt.x + peelAt.z, peelAt.y);
        float flake = valueNoise(on * 5.0) * 0.6 + valueNoise(on * 19.0 + 4.0) * 0.4;
        float kept = 1.0 - smoothstep(0.5, 0.58, flake);
        float grain = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * (0.7 + 2.0 * grain), kept);
      }`,
    );
  };
  material.customProgramCacheKey = () => 'peeling paint';
  return material;
}
