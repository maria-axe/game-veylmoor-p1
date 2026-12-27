import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPhotoMaterial } from './materials';
import { VALUE_NOISE } from './value-noise';

/** The picture of old planks shows five of them side by side, their grain along v; and the metres to one copy of it. */
const [BOARDS, SPAN] = [5, 1.35];
/** Where across the picture a board begins, clear of the gap beside it, and how wide it is. */
const boardAt = (board: number) => (board + 0.075) / BOARDS;
const BOARD_WIDTH = 0.85 / BOARDS;

/** A beam cut from one of those boards, its grain along the longest side. slide: where along the picture it begins. */
export function createBeam(size: [number, number, number], board = 1, slide = 0) {
  const beam = new THREE.BoxGeometry(...size);
  const { position, uv } = beam.attributes;
  const long = size.indexOf(Math.max(...size));
  const [a, b] = [0, 1, 2].filter((axis) => axis !== long);
  for (let i = 0; i < position.count; i++) {
    const across = (position.getComponent(i, a) / size[a] + position.getComponent(i, b) / size[b]) / 2 + 0.5;
    uv.setXY(i, boardAt(board) + across * BOARD_WIDTH, slide + position.getComponent(i, long) / SPAN);
  }
  return beam;
}

/**
 * One old plank lying along z, its top about y 0: edges worn round, cupped and a little warped, its ends uneven.
 * Its colours hold the dirt and moss of the gaps. tone: how light it is beside the others.
 */
export function createPlank(random: () => number, width: number, thick: number, length: number, tone: number) {
  const [rings, half, worn] = [8, width / 2, 0.012 + random() * 0.008];
  const [board, slide, way] = [Math.floor(random() * BOARDS), random(), random() < 0.5 ? 1 : -1];
  // across the plank: where, how high and how clean
  const profile = [[-half, -thick, 0.2], [-half, -worn, 0.3], [worn - half, 0, 0.72], [-half * 0.4, -0.003, 1], [half * 0.4, -0.003, 1], [half - worn, 0, 0.72], [half, -worn, 0.3], [half, -thick, 0.2]];
  const [position, uv, color, index]: number[][] = [[], [], [], []];
  const [bow, twist, phase] = [(random() - 0.5) * 0.012, (random() - 0.5) * 0.03, random() * 6];
  for (let ring = 0; ring <= rings; ring++) {
    const along = ring / rings - 0.5;
    const light = tone * (0.86 + random() * 0.24);
    for (const [x, y, clean] of profile) {
      const isEnd = ring === 0 || ring === rings;
      const z = along * length + (isEnd ? (random() - 0.5) * 0.02 : 0);
      position.push(x + Math.sin(along * 7 + phase) * 0.003, y + bow * (1 - 4 * along * along) + x * twist * along, z);
      uv.push(boardAt(board) + (x / width + 0.5) * BOARD_WIDTH, slide + (way * z) / SPAN);
      const shade = light * clean * (isEnd ? 0.7 : 1);
      // moss where the wet stays
      const moss = (1 - clean) * (0.35 + random() * 0.4);
      color.push(shade * (1 - moss * 0.35), shade * (1 + moss * 0.25), shade * (1 - moss * 0.6));
    }
  }
  const points = profile.length;
  for (let ring = 0; ring < rings; ring++) {
    for (let i = 0; i < points - 1; i++) {
      const a = ring * points + i;
      index.push(a, a + points, a + 1, a + 1, a + points, a + points + 1);
    }
  }
  // the sawn ends
  for (let i = 1; i < points - 1; i++) {
    const last = rings * points;
    index.push(0, i, i + 1, last, last + i + 1, last + i);
  }
  const plank = new THREE.BufferGeometry();
  plank.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  plank.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  plank.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  plank.setIndex(index);
  plank.computeVertexNormals();
  return plank;
}

/** Gives a piece one shade all over, for it to be merged with others that have theirs. */
export function shadeWood(piece: THREE.BufferGeometry, tone: number) {
  return piece.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(piece.attributes.position.count * 3).fill(tone), 3));
}

/** All the pieces as one mesh: a single draw. */
export function joinWood(pieces: THREE.BufferGeometry[], material: THREE.Material) {
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Boards left out in the weather, lying level: damp in patches, which are darker and gleam. */
export function createWeatheredWood(color: number) {
  const material = createPhotoMaterial('oldwood', 1, 1, color);
  material.vertexColors = true;
  material.normalScale.setScalar(1.8);
  material.map!.anisotropy = material.normalMap!.anisotropy = 16;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 lies;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nlies = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 lies;\n${VALUE_NOISE}`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        // the grain brought out: at night there is little else to see it by
        float grain = dot(diffuseColor.rgb, vec3(0.3333));
        diffuseColor.rgb *= clamp(0.45 + grain * 7.0, 0.45, 1.9);
        float damp = smoothstep(0.48, 0.72, valueNoise(lies / 1.4) * 0.5 + valueNoise(lies / 0.31 + 7.0) * 0.25 + valueNoise(vMapUv * vec2(90.0, 9.0)) * 0.25);
        // it runs along the grain, and dries first where the wood stands proud
        damp *= 1.0 - 0.6 * smoothstep(0.1, 0.22, grain);
        diffuseColor.rgb *= 1.0 - 0.4 * damp;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.55, damp);');
  };
  material.customProgramCacheKey = () => 'weathered wood';
  return material;
}
