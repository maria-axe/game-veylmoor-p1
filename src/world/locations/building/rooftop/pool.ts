import * as THREE from 'three';
import type { Builder, Vec3 } from '../../../shared/builder';
import type { RooftopMaterials } from './rooftop-materials';

const vertexShader = 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const fragmentShader = /* glsl */ `
  uniform float time;
  varying vec2 p;
  void main() {
    float a = sin(p.x * 5.0 + time * 1.3 + sin(p.y * 3.0 + time)) * sin(p.y * 6.0 - time * 1.1 + sin(p.x * 2.0));
    float b = sin((p.x + p.y) * 8.0 + time * 1.9 + sin(p.x * 4.0 - time));
    float shine = pow(max(0.0, a * 0.6 + b * 0.4), 3.0);
    float glow = exp(-dot(p, p) * 0.12);
    gl_FragColor = vec4(vec3(0.02, 0.2, 0.27) + vec3(0.04, 0.24, 0.28) * glow + vec3(0.35, 0.6, 0.65) * shine, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The pool, centred at (x, z). Carol does not swim yet. */
export class Pool {
  private water = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader, fragmentShader });
  private time = 0;

  constructor(builder: Builder, x: number, z: number, { stone, metal }: RooftopMaterials) {
    for (const [size, position] of [
      [[6.4, 0.3, 0.3], [x, 0.15, z - 1.75]],
      [[6.4, 0.3, 0.3], [x, 0.15, z + 1.75]],
      [[0.3, 0.3, 3.2], [x - 3.05, 0.15, z]],
      [[0.3, 0.3, 3.2], [x + 3.05, 0.15, z]],
    ] as [Vec3, Vec3][]) builder.roundedBox(size, stone, position, 0.05);
    builder.mesh(new THREE.PlaneGeometry(5.8, 3.2), this.water, [x, 0.2, z]).rotation.x = -Math.PI / 2;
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
