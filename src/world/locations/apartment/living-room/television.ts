import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import type { Builder } from '../../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import type { LightSource } from '../../../shared/light-pool';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// static with bands; now and then the outline of the cabin shows up
const fragmentShader = /* glsl */ `
  uniform float time;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    float grain = hash(floor(vUv * vec2(260.0, 146.0)) + fract(time) * 91.0);
    float bars = 0.75 + 0.25 * sin(vUv.y * 30.0 - time * 9.0);
    float value = grain * bars * 0.75;
    if (mod(time, 11.0) > 10.55) {
      vec2 p = (vUv - 0.5) * vec2(1.78, 1.0);
      float roof = step(abs(p.x), (0.14 - p.y) * 1.1) * step(0.0, p.y) * step(p.y, 0.14);
      float walls = step(abs(p.x), 0.14) * step(-0.18, p.y) * step(p.y, 0.0);
      value *= 1.0 - 0.85 * max(roof, walls);
    }
    float edge = smoothstep(0.75, 0.25, length(vUv - 0.5));
    gl_FragColor = vec4(vec3(value * 0.85, value * 0.95, value) * edge, 1.0);
  }
`;

/** Width and height of the screen: 65 inches. */
const WIDE = 1.44;
const HIGH = 0.81;

/** A big flat plasma TV over a low dark cabinet. */
export class Television implements Interactable {
  readonly position = new THREE.Vector3(0.7, 1, -11.7);
  private material = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader, fragmentShader });
  private screen: THREE.Mesh;
  private glow: LightSource;
  private isOn = false;
  private time = 0;

  constructor(builder: Builder) {
    const wood = createPhotoMaterial('floor', 1.5, 0.4, 0x3a2c24);
    const black = createMaterial({ color: 0x08090b, roughness: 0.25, metalness: 0.6 });
    const glass = createMaterial({ color: 0x030405, roughness: 0.06, metalness: 0.7 });

    // the cabinet, on short legs, with three fronts and their handles
    builder.roundedBox([2, 0.4, 0.45], wood, [0.7, 0.33, -11.94], 0.012);
    for (const x of [-0.22, 1.62]) builder.box([0.05, 0.13, 0.36], black, [x, 0.065, -11.94]);
    for (const x of [0.06, 0.7, 1.34]) {
      builder.roundedBox([0.62, 0.34, 0.015], wood, [x, 0.33, -11.71], 0.006);
      builder.box([0.16, 0.012, 0.015], builder.brass, [x, 0.45, -11.695]);
    }
    builder.solid([2, 0.55, 0.45], [0.7, 0.275, -11.94]);
    builder.roundedBox([0.9, 0.07, 0.11], black, [0.7, 0.565, -11.82], 0.02); // sound bar

    // the set itself, barely 4 cm deep, hung on the wall
    builder.roundedBox([WIDE + 0.03, HIGH + 0.035, 0.04], black, [0.7, 1.12, -12.15], 0.008);
    builder.mesh(new THREE.PlaneGeometry(WIDE, HIGH), glass, [0.7, 1.122, -12.128]);
    builder.box([0.03, 0.008, 0.004], createMaterial({ color: 0x220000, emissive: 0xff2a1a }), [0.7, 0.7, -12.128]);
    this.screen = builder.mesh(new THREE.PlaneGeometry(WIDE, HIGH), this.material, [0.7, 1.122, -12.126]);
    this.screen.visible = false;
    this.glow = builder.lights.add(0x9fb8ff, 0, 5, [0.7, 1.15, -11.4]);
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
    this.glow.intensity = this.isOn ? 2.6 + Math.sin(this.time * 31) * 0.5 + Math.sin(this.time * 13) * 0.3 : 0;
  }
}
