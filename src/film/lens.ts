import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = /* glsl */ `
  varying vec2 at;
  void main() {
    at = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D picture;
  uniform highp sampler2D depth;
  uniform vec2 size;
  uniform float near;
  uniform float far;
  uniform float focus;
  uniform float opening;
  varying vec2 at;

  const float WIDEST = 0.016;
  const int TAPS = 32;

  float distanceAt(vec2 p) {
    float z = texture2D(depth, p).x * 2.0 - 1.0;
    return 2.0 * near * far / (far + near - z * (far - near));
  }

  // how far a point spreads, as a share of the height of the picture; a little either side of the focus stays sharp
  float spread(float away) {
    return clamp(abs(1.0 - focus / away) * opening - opening * 0.13, 0.0, WIDEST);
  }

  void main() {
    float away = distanceAt(at);
    float mine = spread(away);
    vec3 color = texture2D(picture, at).rgb;
    float total = 1.0;
    float aspect = size.x / size.y;
    for (int i = 1; i <= TAPS; i++) {
      float reach = sqrt(float(i) / float(TAPS)) * WIDEST;
      float angle = float(i) * 2.39996;
      vec2 p = at + vec2(cos(angle) / aspect, sin(angle)) * reach;
      float there = distanceAt(p);
      float theirs = spread(there);
      // what is behind does not spill over what is sharp in front of it
      if (there > away) theirs = min(theirs, mine * 1.5);
      float share = smoothstep(reach - 0.0012, reach + 0.0012, theirs);
      vec3 tap = texture2D(picture, p).rgb;
      color += mix(color / total, tap, share);
      total += 1.0;
    }
    color /= total;

    // the lamps glow a little into the air round them
    vec3 glow = textureLod(picture, at, 4.0).rgb * 0.5 + textureLod(picture, at, 5.5).rgb * 0.5;
    color += max(glow - 0.42, 0.0) * vec3(0.42, 0.36, 0.3);

    // graded as film: cold shadows, warm lights, a softer colour and a firmer black
    color *= 1.14;
    float light = dot(color, vec3(0.3, 0.59, 0.11));
    color = mix(vec3(light), color, 0.86);
    color *= mix(vec3(0.9, 1.0, 1.06), vec3(1.05, 1.0, 0.92), smoothstep(0.05, 0.55, light));
    color = mix(color, color * color * (3.0 - 2.0 * color), 0.22);
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** The lens and the film stock of the opening: what is not in focus goes soft, and the colours are graded. */
export class Lens {
  private target?: THREE.WebGLRenderTarget;
  private size = new THREE.Vector2();
  private material = new THREE.ShaderMaterial({
    uniforms: {
      picture: { value: null },
      depth: { value: null },
      size: { value: this.size },
      near: { value: 0.05 },
      far: { value: 50 },
      focus: { value: 2 },
      opening: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private quad = new FullScreenQuad(this.material);

  constructor(private renderer: THREE.WebGLRenderer) {}

  /** Draws the scene sharp at so many metres from the camera. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number) {
    const { renderer } = this;
    const { uniforms } = this.material;
    const target = this.fit();
    uniforms.picture.value = target.texture;
    uniforms.depth.value = target.depthTexture;
    uniforms.near.value = camera.near;
    uniforms.far.value = camera.far;
    uniforms.focus.value = focus;
    // a real one: focal length on a 24 mm frame, open at f/2.8
    const length = 0.012 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    uniforms.opening.value = length ** 2 / 2.8 / Math.max(0.1, focus - length) / 0.024 / 2;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
  }

  dispose() {
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.target = undefined;
  }

  /** The picture the scene is drawn to, as large as the screen's. */
  private fit() {
    this.renderer.getDrawingBufferSize(this.size);
    if (this.target?.width === this.size.x && this.target.height === this.size.y) return this.target;
    this.dispose();
    const target = new THREE.WebGLRenderTarget(this.size.x, this.size.y, {
      samples: 4,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      depthTexture: new THREE.DepthTexture(this.size.x, this.size.y, THREE.FloatType),
    });
    // drawn just as for the screen, tone and all, so that no shader has to be compiled twice
    Object.assign(target, { isXRRenderTarget: true });
    // and kept as it comes, without the card turning the colours back
    target.texture.internalFormat = 'RGBA8';
    return (this.target = target);
  }
}
