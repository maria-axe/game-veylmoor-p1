import * as THREE from 'three';
import { windTime } from './sway';

const vertexShader = `
  varying vec3 ray;
  void main() {
    ray = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    // as far off as can be, so that whatever stands anywhere is in front of it
    gl_Position.z = gl_Position.w;
  }
`;

const fragmentShader = `
  uniform float windTime, starlight;
  uniform vec3 haze, moonDirection;
  uniform sampler2D moon;
  varying vec3 ray;

  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(vec3(i, 0.0)), hash(vec3(i + vec2(1, 0), 0.0)), f.x), mix(hash(vec3(i + vec2(0, 1), 0.0)), hash(vec3(i + 1.0, 0.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, size = 0.5;
    for (int i = 0; i < 5; i++) {
      sum += size * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      size *= 0.5;
    }
    return sum;
  }

  /** One field of stars: at most one in each little cube round the dome, about a pixel wide. */
  float stars(vec3 dir, float fine, float rare) {
    vec3 p = dir * fine;
    vec3 cell = floor(p);
    float chance = hash(cell);
    if (chance < rare) return 0.0;
    vec3 spot = vec3(hash(cell + 3.1), hash(cell + 7.7), hash(cell + 9.2)) * 0.5 + 0.25;
    float wide = max(length(fwidth(p)), 0.02);
    float point = 1.0 - smoothstep(0.0, wide * 1.3 + 0.05, length(fract(p) - spot));
    float twinkle = 0.75 + 0.25 * sin(windTime * (0.8 + 2.0 * hash(cell + 1.3)) + chance * 60.0);
    return point * twinkle * pow(hash(cell + 5.5), 2.0) * 1.6 + point * 0.12;
  }

  void main() {
    vec3 dir = normalize(ray);
    float up = max(dir.y, 0.0);
    vec3 color = mix(vec3(0.03, 0.045, 0.075), vec3(0.004, 0.008, 0.022), smoothstep(0.0, 0.7, up));

    // the milky way: a faint, grainy band across the dome
    float across = dot(dir, normalize(vec3(0.45, 0.35, 0.82)));
    float band = exp(-across * across * 16.0) * fbm(dir.xz * 5.0 + dir.y * 3.0);
    color += vec3(0.05, 0.055, 0.085) * band;
    vec3 light = vec3(0.85, 0.9, 1.0) * (stars(dir, 90.0, 0.90) + stars(dir, 190.0, 0.93) * 0.55 + stars(dir, 260.0, 0.9) * band) * starlight;

    // moon, with the NASA map, and its glow
    vec3 right = normalize(cross(moonDirection, vec3(0.0, 1.0, 0.0)));
    vec2 m = vec2(dot(dir, right), dot(dir, cross(right, moonDirection))) / 0.035;
    float r = length(m);
    float facing = max(dot(dir, moonDirection), 0.0);
    color += vec3(0.1, 0.13, 0.2) * pow(facing, 60.0) + vec3(0.03, 0.04, 0.065) * pow(facing, 6.0);
    if (facing > 0.9 && r < 1.03) {
      vec3 n = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
      vec2 uv = vec2(0.5 + atan(n.x, n.z) / 6.28318, 0.5 + asin(clamp(n.y, -1.0, 1.0)) / 3.14159);
      light = mix(light, texture2D(moon, uv).rgb * (0.4 + 1.1 * n.z), smoothstep(1.03, 0.97, r));
    }

    // two decks of heavy cloud, sliding over each other without hurry
    vec2 over = dir.xz / (up + 0.18);
    vec2 wind = vec2(windTime * 0.011, windTime * 0.004);
    vec2 bend = vec2(fbm(over * 1.1 + wind * 0.7), fbm(over * 1.1 + 4.7 - wind * 0.4));
    float low = smoothstep(0.4, 0.72, fbm(over * 1.25 + bend * 1.3 + wind));
    float high = smoothstep(0.45, 0.8, fbm(over * vec2(2.2, 3.4) + bend + wind * 1.8 + 11.0));
    float cover = clamp(low + high * 0.55, 0.0, 1.0);
    // the moon catches their thin edges and leaves their bellies dark
    float edge = cover * (1.0 - low);
    vec3 cloud = mix(vec3(0.034, 0.042, 0.062), vec3(0.01, 0.013, 0.023), low) + vec3(0.16, 0.19, 0.27) * edge * (0.12 + pow(facing, 8.0));
    color += light * (1.0 - smoothstep(0.05, 0.75, cover));
    color = mix(color, cloud, cover * 0.93);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // down among the trees it is the same mist everything else sinks into
    gl_FragColor.rgb = mix(linearToOutputTexel(vec4(haze, 1.0)).rgb, gl_FragColor.rgb, smoothstep(0.02, 0.34, dir.y));
  }
`;

/** The night over the woods: stars, the moon and slow, heavy clouds. */
export function createForestSky() {
  const haze = new THREE.Color(0x2a352c);
  const moon = new THREE.TextureLoader().load('textures/moon.jpg');
  moon.colorSpace = THREE.SRGBColorSpace;
  // turned down while the lake draws its reflection: stars on ripples turn to white scratches
  const starlight = { value: 1 };
  const material = new THREE.ShaderMaterial({
    uniforms: { windTime, starlight, haze: { value: haze }, moon: { value: moon }, moonDirection: { value: new THREE.Vector3(-1, 0.55, -0.22).normalize() } },
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), material);
  // after everything solid: the sky is then worked out only where it shows
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  mesh.userData.isDynamic = true;
  return { mesh, haze, starlight };
}
