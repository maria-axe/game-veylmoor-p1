import * as THREE from 'three';
import { cloudPicture, cloudsPars } from '../../shared/clouds';
import { windTime } from '../../shared/sway';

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
  ${cloudsPars}

  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

  /** One field of stars: at most one in each little cube round the dome, a pixel wide; few are bright. */
  vec3 stars(vec3 dir, float fine, float rare) {
    vec3 p = dir * fine;
    vec3 cell = floor(p);
    float chance = hash(cell);
    if (chance < rare) return vec3(0.0);
    vec3 spot = vec3(hash(cell + 3.1), hash(cell + 7.7), hash(cell + 9.2)) * 0.5 + 0.25;
    float size = pow(hash(cell + 5.5), 9.0);
    float wide = max(length(fwidth(p)), 0.004) * (0.62 + 0.5 * size);
    float away = length(fract(p) - spot) / wide;
    float point = exp(-away * away * 1.6);
    // they tremble more low down, through more air
    float tremble = mix(0.45, 0.12, smoothstep(0.1, 0.7, dir.y));
    float twinkle = 1.0 - tremble + tremble * sin(windTime * (1.5 + 4.0 * hash(cell + 1.3)) + chance * 60.0);
    vec3 tint = mix(vec3(1.0, 0.78, 0.58), vec3(0.66, 0.8, 1.0), smoothstep(0.15, 0.6, hash(cell + 2.2)));
    return tint * point * twinkle * (0.07 + 2.2 * size);
  }

  void main() {
    vec3 dir = normalize(ray);
    float up = max(dir.y, 0.0);
    vec3 color = mix(vec3(0.03, 0.045, 0.075), vec3(0.004, 0.008, 0.022), smoothstep(0.0, 0.7, up));

    // the milky way: a faint band across the dome, with lanes of dust down its middle
    float across = dot(dir, normalize(vec3(0.45, 0.35, 0.82)));
    float round_ = atan(dot(dir, vec3(0.0132, -0.9201, 0.3855)), dot(dir, vec3(0.8787, -0.1689, -0.4465))) / 6.28318;
    float knots = texture2D(billows, vec2(round_ * 2.0, across * 0.5)).r;
    float dust = smoothstep(0.42, 0.72, texture2D(billows, vec2(round_ * 3.0, across * 0.9) + 0.37).g + 0.22 * exp(-across * across * 220.0));
    float band = exp(-across * across * 22.0) * smoothstep(0.15, 0.85, knots) * (1.0 - 0.75 * dust);
    color += mix(vec3(0.05, 0.06, 0.1), vec3(0.1, 0.085, 0.08), knots) * band * 0.55;
    vec3 light = (stars(dir, 70.0, 0.86) + stars(dir, 130.0, 0.82) * 0.6 + stars(dir, 210.0, 0.7) * (0.1 + 1.4 * band)) * starlight;

    // moon, with the NASA map, and its glow
    vec3 right = normalize(cross(moonDirection, vec3(0.0, 1.0, 0.0)));
    vec2 m = vec2(dot(dir, right), dot(dir, cross(right, moonDirection))) / 0.035;
    float r = length(m);
    float facing = max(dot(dir, moonDirection), 0.0);
    vec3 glow = vec3(0.16, 0.18, 0.23) * pow(facing, 420.0) + vec3(0.05, 0.062, 0.09) * pow(facing, 40.0) + vec3(0.018, 0.024, 0.04) * pow(facing, 5.0);
    color += glow;
    if (facing > 0.9 && r < 1.03) {
      vec3 n = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
      vec2 uv = vec2(0.5 + atan(n.x, n.z) / 6.28318, 0.5 + asin(clamp(n.y, -1.0, 1.0)) / 3.14159);
      light = mix(light, texture2D(moon, uv).rgb * (0.4 + 1.1 * n.z) * mix(0.15, 1.0, starlight), smoothstep(1.03, 0.97, r));
    }

    // heavy clouds, sliding by without hurry: silver where the moon comes through, dark below
    vec2 sheet = clouds(dir, moonDirection, windTime, 0.7);
    vec3 belly = mix(vec3(0.017, 0.022, 0.034), vec3(0.007, 0.009, 0.015), sheet.x);
    vec3 cloud = belly + vec3(0.075, 0.09, 0.125) * sheet.y * (0.3 + 0.5 * facing * facing + 3.2 * pow(facing, 30.0));
    color += light * exp(-sheet.x * 6.0);
    color = mix(color, cloud, smoothstep(0.0, 0.7, sheet.x) * 0.97);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // down among the trees it is the same mist everything else sinks into
    gl_FragColor.rgb = mix(linearToOutputTexel(vec4(haze, 1.0)).rgb, gl_FragColor.rgb, smoothstep(0.0, 0.26, dir.y)) + dither(gl_FragCoord.xy);
  }
`;

/** The night over the woods: stars, the moon and slow, heavy clouds. */
export function createForestSky() {
  const haze = new THREE.Color(0x2a352c);
  const moon = new THREE.TextureLoader().load('textures/moon.jpg');
  moon.colorSpace = THREE.SRGBColorSpace;
  // turned down while the lake draws its reflection: stars on ripples turn to white
  // scratches, and the moon's path is worked out by the water itself
  const starlight = { value: 1 };
  const material = new THREE.ShaderMaterial({
    uniforms: { windTime, starlight, billows: { value: cloudPicture() }, haze: { value: haze }, moon: { value: moon }, moonDirection: { value: new THREE.Vector3(-1, 0.55, -0.22).normalize() } },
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
