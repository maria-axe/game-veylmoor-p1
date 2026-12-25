import * as THREE from 'three';
import type { Builder, Vec3 } from '../../../shared/builder';
import type { RooftopMaterials } from './rooftop-materials';
import { STRINGS } from './string-lights';

const HALF_WIDTH = 2.9;
const HALF_LENGTH = 1.6;
const DEPTH = 1.3;

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// The pool is flat: what is under the water is worked out by following the bent ray of the
// eye into a tiled box, and the surface mirrors the night and the bulbs.
const fragmentShader = /* glsl */ `
  uniform float time;
  uniform vec3 centre;
  uniform vec2 strings; // world z of the two strings of bulbs
  varying vec3 vWorld;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float waves(vec2 p) {
    return noise(p * 2.3 + vec2(time * 0.35, time * 0.21)) * 0.55
      + noise(p * 5.1 - vec2(time * 0.52, -time * 0.3)) * 0.3
      + noise(p * 11.0 + vec2(-time * 0.7, time * 0.64)) * 0.15;
  }

  /** The net of light the waves throw on the tiles. */
  float caustics(vec2 p) {
    float a = noise(p * 2.6 + vec2(time * 0.45, time * 0.3));
    float b = noise(p * 2.9 - vec2(time * 0.38, time * 0.5) + 7.3);
    return pow(1.0 - abs(a - b), 9.0);
  }

  /** Small blue mosaic with pale grout, lit from two lamps in the side walls. */
  vec3 tiles(vec3 hit, vec2 face) {
    vec2 cell = floor(face / 0.11);
    vec2 f = fract(face / 0.11);
    float grout = 1.0 - step(0.06, f.x) * step(0.06, f.y);
    vec3 tile = mix(vec3(0.015, 0.16, 0.25), vec3(0.05, 0.33, 0.42), hash(cell));
    vec3 color = mix(tile, vec3(0.22, 0.42, 0.45), grout);
    float lamps = 0.0;
    for (float side = -1.0; side <= 1.0; side += 2.0) {
      vec3 lamp = vec3(side * ${HALF_WIDTH.toFixed(1)}, -0.45, 0.0);
      lamps += 1.0 / (1.0 + 0.55 * dot(hit - lamp, hit - lamp));
    }
    color *= 0.35 + 1.9 * lamps;
    color += vec3(0.18, 0.5, 0.55) * caustics(face) * (0.25 + lamps);
    for (float side = -1.0; side <= 1.0; side += 2.0) {
      vec3 lamp = vec3(side * ${HALF_WIDTH.toFixed(1)}, -0.45, 0.0);
      color += vec3(0.7, 1.0, 1.0) * smoothstep(0.13, 0.05, length(hit - lamp));
    }
    return color;
  }

  void main() {
    vec2 p = vWorld.xz - centre.xz;
    float e = 0.02;
    float h = waves(p);
    vec3 normal = normalize(vec3((h - waves(p + vec2(e, 0.0))) / e * 0.055, 1.0, (h - waves(p + vec2(0.0, e))) / e * 0.055));
    vec3 view = normalize(vWorld - cameraPosition);

    // down through the water, to the floor or a wall of the box
    vec3 ray = refract(view, normal, 0.75);
    vec3 from = vec3(p.x, 0.0, p.y);
    vec3 inv = 1.0 / ray;
    float tx = (sign(ray.x) * ${HALF_WIDTH.toFixed(1)} - from.x) * inv.x;
    float tz = (sign(ray.z) * ${HALF_LENGTH.toFixed(1)} - from.z) * inv.z;
    float ty = -${DEPTH.toFixed(1)} * inv.y;
    float t = min(ty, min(tx, tz));
    vec3 hit = from + ray * t;
    vec2 face = t == ty ? hit.xz : (t == tx ? hit.zy : hit.xy);
    vec3 under = tiles(hit, face);
    under = mix(vec3(0.0, 0.09, 0.14), under, exp(-t * 0.22)); // the water swallows the red first

    // the mirror on top: night sky, the glow of town and the bulbs
    vec3 bounce = reflect(view, normal);
    vec3 sky = mix(vec3(0.07, 0.045, 0.05), vec3(0.008, 0.012, 0.03), clamp(bounce.y * 2.5, 0.0, 1.0));
    for (int i = 0; i < 2; i++) {
      float z = i == 0 ? strings.x : strings.y;
      float along = (z - vWorld.z) / bounce.z;
      if (along <= 0.0) continue;
      vec3 at = vWorld + bounce * along;
      float s = (at.x - (${STRINGS.from.toFixed(1)})) / ${(STRINGS.to - STRINGS.from).toFixed(1)};
      if (s < 0.0 || s > 1.0) continue;
      float wire = ${STRINGS.top.toFixed(2)} - sin(s * 3.14159) * ${STRINGS.sag.toFixed(2)} - 0.12;
      float nearest = (fract(s * 22.0 + 0.5) - 0.5) * ${((STRINGS.to - STRINGS.from) / 22).toFixed(4)};
      float d = length(vec2(nearest, at.y - wire));
      sky += vec3(1.0, 0.68, 0.32) * (smoothstep(0.11, 0.04, d) * 3.0 + exp(-d * 9.0) * 0.35);
    }
    float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(-view, normal), 0.0), 5.0);
    vec3 color = mix(under, sky, fresnel) + sky * 0.12;

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The pool, centred at (x, z). Carol does not swim yet. */
export class Pool {
  private water: THREE.ShaderMaterial;
  private time = 0;

  constructor(builder: Builder, x: number, z: number, terrace: number, { stone, metal }: RooftopMaterials) {
    const uniforms = {
      time: { value: 0 },
      centre: { value: new THREE.Vector3(x, 0.2, z) },
      strings: { value: new THREE.Vector2(terrace + STRINGS.at[0], terrace + STRINGS.at[1]) },
    };
    this.water = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
    for (const [size, position] of [
      [[6.4, 0.3, 0.3], [x, 0.15, z - 1.75]],
      [[6.4, 0.3, 0.3], [x, 0.15, z + 1.75]],
      [[0.3, 0.3, 3.2], [x - 3.05, 0.15, z]],
      [[0.3, 0.3, 3.2], [x + 3.05, 0.15, z]],
    ] as [Vec3, Vec3][]) builder.roundedBox(size, stone, position, 0.05);
    builder.mesh(new THREE.PlaneGeometry(HALF_WIDTH * 2, HALF_LENGTH * 2), this.water, [x, 0.2, z]).rotation.x = -Math.PI / 2;
    builder.solid([6.4, 0.9, 3.8], [x, 0.45, z]);
    for (const offset of [-0.25, 0.25]) {
      builder.mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 24, Math.PI), metal, [x + 2.92, 0.45, z + offset]);
    }
    builder.lights.add(0x58d8e8, 3, 6, [x, 1, z]);
  }

  update(dt: number) {
    this.time += dt;
    this.water.uniforms.time.value = this.time;
  }
}
