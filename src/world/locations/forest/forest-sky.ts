import * as THREE from 'three';
import { WOODS_MOON } from '../../shared/moonlight';
import { cloudPicture, cloudsPars } from '../../shared/clouds';
import { createStars } from '../../shared/stars';
import { windTime } from '../../shared/sway';
import { loadPicture } from '../../shared/pictures';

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
  uniform float windTime, starlight, gloom;
  uniform vec3 haze, moonDirection;
  uniform sampler2D moon;
  varying vec3 ray;
  ${cloudsPars}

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

    // moon, with the NASA map, and its glow
    vec3 right = normalize(cross(moonDirection, vec3(0.0, 1.0, 0.0)));
    vec2 m = vec2(dot(dir, right), dot(dir, cross(right, moonDirection))) / 0.035;
    float r = length(m);
    float facing = max(dot(dir, moonDirection), 0.0);
    vec3 glow = vec3(0.16, 0.18, 0.23) * pow(facing, 420.0) + vec3(0.05, 0.062, 0.09) * pow(facing, 40.0) + vec3(0.018, 0.024, 0.04) * pow(facing, 5.0);
    color += glow;
    vec3 light = vec3(0.0);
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

    // in the dream there is no light in it but about the moon
    color *= mix(1.0, 0.16 + 0.75 * pow(facing, 9.0), gloom);

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // down among the trees it is the same mist everything else sinks into
    // (in the lake it is kept as light: see reflection.ts)
    vec3 low = toneMappingExposure >= 0.0 ? linearToOutputTexel(vec4(haze, 1.0)).rgb : haze;
    gl_FragColor.rgb = mix(low, gl_FragColor.rgb, smoothstep(0.0, 0.26, dir.y)) + dither(gl_FragCoord.xy);
  }
`;

const DOME = 120;

/** The night over the woods: stars, the moon and slow, heavy clouds. */
export function createForestSky() {
  const haze = new THREE.Color(0x2a352c);
  const moon = loadPicture('textures/moon.jpg');
  moon.colorSpace = THREE.SRGBColorSpace;
  // turned down while the lake draws its reflection: stars on ripples turn to white
  // scratches, and the moon's path is worked out by the water itself
  const starlight = { value: 1 };
  const gloom = { value: 0 };
  const moonDirection = WOODS_MOON;
  const material = new THREE.ShaderMaterial({
    uniforms: { windTime, starlight, gloom, billows: { value: cloudPicture() }, haze: { value: haze }, moon: { value: moon }, moonDirection: { value: moonDirection } },
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(DOME, 48, 24), material);
  // after everything solid: the sky is then worked out only where it shows
  mesh.renderOrder = 10;
  mesh.frustumCulled = false;
  mesh.userData.isDynamic = true;
  const pole = new THREE.Vector3(0.45, 0.35, 0.82).normalize();
  const stars = createStars({ count: 11000, crowded: 0.45, pole, moonDirection, clock: windTime, starlight, cover: 0.7, horizon: 0.24, dome: DOME });
  mesh.add(stars);
  return {
    mesh,
    haze,
    starlight,
    /** The sky of the dream: black, and without a star. */
    set isGloomy(isGloomy: boolean) {
      gloom.value = isGloomy ? 1 : 0;
      stars.visible = !isGloomy;
    },
  };
}
