import * as THREE from 'three';
import { cloudPicture, cloudsPars } from './clouds';

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
    // a dome that goes about with her is as far off as can be: whatever stands anywhere is in front
    #ifdef DOME
      gl_Position.z = gl_Position.w;
    #endif
  }
`;

// The sky is infinitely far: each pixel shows what lies in its direction from the eye.
const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float drop; // how far below eye level the horizon sits: she is high up
  uniform float distant; // above 1 the city looks further away, and more of it fits
  uniform vec3 moonDirection;
  uniform sampler2D city;
  uniform sampler2D moon;
  uniform vec3 haze; // what far things fade into
  uniform float hazy;
  varying vec3 vWorld;

  // the photo spans half a turn; it is repeated to go all the way round, never mirrored,
  // which would write the signs backwards
  const float SPAN = 3.14159;
  const float FRONT = 0.4; // the towers across the harbour, seen towards +x
  const float HORIZON = 0.57; // height of the horizon in the photo, from 0 to 1
  const float UP = 1.303; // photo heights per radian
  const float MOON_RADIUS = 0.028;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  ${cloudsPars}

  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    float u = FRONT + atan(ray.z, ray.x) / SPAN * distant;
    float elevation = (asin(clamp(ray.y, -1.0, 1.0)) + drop) * distant;
    float v = HORIZON + elevation * UP;

    // behind the eye the angle jumps from one end to the other: keep it from blurring there
    vec2 uv = vec2(u, v);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    if (abs(dx.x) > 0.5) dx.x = 0.0;
    if (abs(dy.x) > 0.5) dy.x = 0.0;
    float height = clamp(v, 0.001, 0.995);
    vec3 color = textureGrad(city, vec2(u, height), dx, dy).rgb;
    // where one copy meets the next, fade into the middle of the photo
    float edge = 1.0 - smoothstep(0.0, 0.06, min(fract(u), 1.0 - fract(u)));
    color = mix(color, textureGrad(city, vec2(u + 0.5, height), dx, dy).rgb, edge);

    // above the photo its own last row of sky goes on, getting darker
    float above = smoothstep(0.93, 1.0, v);
    vec3 sky = textureLod(city, vec2(u, 0.99), 7.0).rgb * mix(1.0, 0.25, smoothstep(0.2, 0.9, elevation));
    color = mix(color, sky, above);

    // the far lamps shimmer a little
    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float seed = hash(floor(vec2(u * 1400.0, v * 400.0)));
    color *= 1.0 + smoothstep(0.25, 0.6, light) * step(v, HORIZON) * 0.15 * sin(time * (1.0 + 3.0 * seed) + seed * 60.0);
    // where the photo ends, far below, it sinks into the dark instead of being smeared
    color = mix(vec3(0.0025, 0.0025, 0.004), color, smoothstep(0.01, 0.2, v));

    // only over open sky: clear of the towers in the photo
    float open = smoothstep(0.06, 0.2, ray.y + drop) * (1.0 - smoothstep(0.05, 0.16, dot(color, vec3(0.2126, 0.7152, 0.0722))));

    // stars, one in some of the little cubes round the dome, a pixel wide: the city drowns most
    vec3 p = ray * 85.0;
    vec3 cube = floor(p);
    float chance = hash(cube.xy + cube.z * 17.3);
    vec3 spot = vec3(hash(cube.xy + 3.1 - cube.z), hash(cube.yz + 7.7 + cube.x), hash(cube.zx + 9.2 - cube.y)) * 0.5 + 0.25;
    float size = pow(hash(cube.yz + cube.x * 5.5), 8.0);
    float away = length(fract(p) - spot) / (max(length(fwidth(ray)) * 85.0, 0.004) * (0.62 + 0.5 * size));
    float twinkle = 0.75 + 0.25 * sin(time * (1.0 + 3.0 * hash(cube.zx + 1.3)) + chance * 40.0);
    float star = step(0.8, chance) * exp(-away * away * 1.6) * twinkle * (0.1 + 1.5 * size);

    // broken clouds drifting slowly, lit from below by the city and from above by the moon
    vec2 sheet = clouds(ray, moonDirection, time, 0.6);
    float facing = max(dot(ray, moonDirection), 0.0);
    color += vec3(0.8, 0.85, 1.0) * star * open * exp(-sheet.x * 6.0);
    vec3 cloud = mix(vec3(0.085, 0.062, 0.066), vec3(0.03, 0.031, 0.046), smoothstep(0.05, 0.55, ray.y));
    cloud += vec3(0.1, 0.115, 0.15) * sheet.y * (0.25 + 1.6 * pow(facing, 24.0));
    color = mix(color, cloud, smoothstep(0.0, 0.8, sheet.x) * open * 0.85);

    // Moon: sphere with the NASA map, lit slightly from the side
    vec3 right = normalize(cross(moonDirection, vec3(0.0, 1.0, 0.0)));
    vec2 m = vec2(dot(ray, right), dot(ray, cross(right, moonDirection))) / MOON_RADIUS;
    float r = length(m);
    if (dot(ray, moonDirection) > 0.0) {
      color += vec3(0.1, 0.12, 0.18) * exp(-max(r - 1.0, 0.0) * 1.2) * step(1.0, r);
      if (r < 1.03) {
        vec3 n = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
        vec2 uv = vec2(0.5 + atan(n.x, n.z) / 6.28318, 0.5 + asin(clamp(n.y, -1.0, 1.0)) / 3.14159);
        float side = 0.3 + 0.95 * clamp(dot(n, normalize(vec3(-0.35, 0.25, 0.9))), 0.0, 1.0);
        color = mix(color, texture2D(moon, uv).rgb * side * 1.5, smoothstep(1.03, 0.97, r));
      }
    }

    // low down the sky is the same mist the far houses sink into, so they come out of it unnoticed
    vec3 mist = haze;
    #ifdef TONE_MAPPING
      mist = toneMapping(mist);
    #endif
    color = mix(color, mist, hazy * (1.0 - smoothstep(0.03, 0.38, ray.y)));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += dither(gl_FragCoord.xy);
  }
`;

const textures = new Map<string, THREE.Texture>();

function load(file: string) {
  let texture = textures.get(file);
  if (!texture) {
    texture = new THREE.TextureLoader().load(file);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    textures.set(file, texture);
  }
  return texture;
}

/** The night city, to draw on whatever surface looks outside. */
export function createCitySky(drop: number, moonDirection: THREE.Vector3, distant = 1, side: THREE.Side = THREE.FrontSide) {
  const uniforms = {
    time: { value: 0 },
    drop: { value: drop },
    distant: { value: distant },
    moonDirection: { value: moonDirection.normalize() },
    haze: { value: new THREE.Color() },
    hazy: { value: 0 },
    billows: { value: cloudPicture() },
    city: { value: load('textures/city.jpg') },
    moon: { value: load('textures/moon.jpg') },
  };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, side });
  material.onBeforeRender = () => (uniforms.time.value = performance.now() / 1000);
  return material;
}
