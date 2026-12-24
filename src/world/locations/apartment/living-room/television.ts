import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import type { Builder } from '../../../shared/builder';
import type { LightSource } from '../../../shared/light-pool';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// static with bands; now and then the outline of the cabin shows up
const fragmentShader = /* glsl */ `
  uniform float time;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    float grain = hash(floor(vUv * vec2(110.0, 80.0)) + fract(time) * 91.0);
    float bars = 0.75 + 0.25 * sin(vUv.y * 30.0 - time * 9.0);
    float value = grain * bars * 0.75;
    if (mod(time, 11.0) > 10.55) {
      vec2 p = vUv - 0.5;
      float roof = step(abs(p.x), (0.14 - p.y) * 1.1) * step(0.0, p.y) * step(p.y, 0.14);
      float walls = step(abs(p.x), 0.14) * step(-0.18, p.y) * step(p.y, 0.0);
      value *= 1.0 - 0.85 * max(roof, walls);
    }
    float edge = smoothstep(0.75, 0.25, length(vUv - 0.5));
    gl_FragColor = vec4(vec3(value * 0.85, value * 0.95, value) * edge, 1.0);
  }
`;

/** Old tube TV on its cabinet. */
export class Television implements Interactable {
  readonly position = new THREE.Vector3(0.7, 1, -11.55);
  private material = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader, fragmentShader });
  private screen: THREE.Mesh;
  private glow: LightSource;
  private isOn = false;
  private time = 0;

  constructor(builder: Builder) {
    this.screen = builder.mesh(new THREE.PlaneGeometry(0.42, 0.33), this.material, [0.63, 0.95, -11.55]);
    this.screen.visible = false;
    this.glow = builder.lights.add(0x9fb8ff, 0, 5, [0.7, 1.1, -11.2]);
    builder.placeOn(builder.place('painted_wooden_cabinet', { x: 0.7, z: -11.85, scale: 0.6, solid: true }), (top) => {
      builder.place('Television_01', { x: 0.7, z: -11.83, y: top, scale: 1.15 });
      this.screen.position.y = top + 0.29;
      this.glow.position.y = top + 0.35;
    });
  }

  prompt() {
    return this.isOn ? 'Desligar TV' : 'Ligar TV';
  }

  use() {
    this.isOn = !this.isOn;
    this.screen.visible = this.isOn;
  }

  update(dt: number) {
    this.time += dt;
    this.material.uniforms.time.value = this.time;
    this.glow.intensity = this.isOn ? 2 + Math.sin(this.time * 31) * 0.5 + Math.sin(this.time * 13) * 0.3 : 0;
  }
}
