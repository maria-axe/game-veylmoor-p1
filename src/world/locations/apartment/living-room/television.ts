import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import type { Builder } from '../../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import type { LightSource } from '../../../shared/light-pool';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// static with bands; now and then the outline of the cabin shows up. In the dream the picture itself
// comes through, ever sharper
const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float clarity;
  uniform sampler2D picture;
  uniform sampler2D figure;
  // how much of her there is, how tall in the picture, and where the top of her head is
  uniform vec3 stands;
  // from the shoulders up, or the whole of her
  uniform bool isNear;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // out of focus until it clears
  vec3 seen(vec2 at) {
    float blur = (1.0 - clarity) * 0.03;
    vec3 sum = vec3(0.0);
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) sum += texture2D(picture, at + vec2(float(i), float(j)) * blur * 0.5).rgb;
    return sum / 25.0;
  }
  // someone in the picture, for a moment: her colour, and how much of her is there
  vec4 someone(vec2 at) {
    if (stands.x == 0.0) return vec4(0.0);
    vec2 p = vec2((at.x - 0.507) * 1.78 / (stands.y * 0.75) + 0.5, 1.0 - (stands.z - at.y) / stands.y);
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return vec4(0.0);
    return texture2D(figure, vec2((p.x + (isNear ? 1.0 : 0.0)) * 0.5, p.y)) * vec4(1.0, 1.0, 1.0, stands.x);
  }
  void main() {
    float grain = hash(floor(vUv * vec2(260.0, 146.0)) + fract(time) * 91.0);
    float bars = 0.75 + 0.25 * sin(vUv.y * 30.0 - time * 9.0);
    float value = grain * bars * 0.75;
    if (clarity == 0.0 && mod(time, 11.0) > 10.55) {
      vec2 p = (vUv - 0.5) * vec2(1.78, 1.0);
      float roof = step(abs(p.x), (0.14 - p.y) * 1.1) * step(0.0, p.y) * step(p.y, 0.14);
      float walls = step(abs(p.x), 0.14) * step(-0.18, p.y) * step(p.y, 0.0);
      value *= 1.0 - 0.85 * max(roof, walls);
    }
    vec3 color = vec3(value * 0.85, value * 0.95, value);
    if (clarity > 0.0) {
      // whole lines slip sideways while the signal is weak
      float line = floor(vUv.y * 146.0);
      float slip = (hash(vec2(line, floor(time * 14.0))) - 0.5) * 0.09 * (1.0 - clarity);
      float roll = smoothstep(0.985, 1.0, sin(vUv.y * 3.0 + time * 1.3)) * 0.02;
      vec3 image = seen(vUv + vec2(slip + roll, 0.0));
      image = mix(vec3(dot(image, vec3(0.3, 0.6, 0.1))), image, 0.35) * vec3(0.9, 1.0, 1.08) * 1.5;
      // a pale mist behind her, for her to stand out from the dark house
      vec2 off = (vUv - vec2(0.507, stands.z - stands.y * 0.25)) * vec2(1.78, 1.0) / (0.12 + stands.y * 0.45);
      image += vec3(0.2, 0.25, 0.29) * exp(-dot(off, off) * 1.6) * stands.x;
      vec4 her = someone(vUv + vec2(slip + roll, 0.0));
      vec3 pale = mix(vec3(dot(her.rgb, vec3(0.3, 0.6, 0.1))), her.rgb, 0.4) * vec3(0.92, 1.0, 1.06);
      image = mix(image, pale * 1.5, her.a);
      image *= 0.88 + 0.12 * sin(vUv.y * 460.0);
      color = mix(color, image + (grain - 0.5) * 0.16, smoothstep(0.0, 0.85, clarity));
    }
    float edge = smoothstep(0.75, 0.25, length(vUv - 0.5));
    gl_FragColor = vec4(color * mix(edge, 1.0, clarity * 0.5), 1.0);
  }
`;

/** Width and height of the screen: 65 inches. */
const WIDE = 1.44;
const HIGH = 0.81;

/** A big flat plasma TV over a low dark cabinet. */
export class Television implements Interactable {
  readonly position = new THREE.Vector3(0.7, 1, -11.7);
  private material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      clarity: { value: 0 },
      picture: { value: new THREE.TextureLoader().load('textures/tv-cabin.jpg') },
      figure: { value: new THREE.TextureLoader().load('textures/tv-grandmother.webp') },
      isNear: { value: false },
      stands: { value: new THREE.Vector3() },
    },
    vertexShader,
    fragmentShader,
  });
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

  /** Turns on or off by itself. */
  setOn(isOn: boolean) {
    if (this.isOn !== isOn) this.use();
  }

  /** How well the cabin shows through the static, from 0, not at all, to 1. */
  set clarity(clarity: number) {
    this.material.uniforms.clarity.value = clarity;
  }

  /** Her grandmother in the picture, from 0 to 1: how tall, and how high her head is, as shares of the screen; near, only from the shoulders up. */
  showFigure(share: number, tall = 0.13, top = 0.35, isNear = false) {
    this.material.uniforms.isNear.value = isNear;
    this.material.uniforms.stands.value.set(share, tall, top);
  }

  update(dt: number) {
    this.time += dt;
    this.material.uniforms.time.value = this.time;
    this.glow.intensity = this.isOn ? 2.6 + Math.sin(this.time * 31) * 0.5 + Math.sin(this.time * 13) * 0.3 : 0;
  }
}
