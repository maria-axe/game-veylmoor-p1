import * as THREE from 'three';
import { cloudPicture, cloudsPars } from './clouds';
import { createRandom } from './random';

const vertexShader = /* glsl */ `
  attribute vec3 tint;
  attribute vec3 look; // how bright, how fast it trembles and where in its trembling it is
  uniform float clock, starlight, cover, horizon, radius, screen;
  uniform vec3 moonDirection;
  varying vec3 light;
  varying float wide, across;
  ${cloudsPars}

  void main() {
    vec3 dir = position;
    // never under a pixel and a bit, or they crawl and flash as the view turns
    wide = max(1.1, screen * 0.0011) * (0.85 + 0.3 * look.x);
    across = ceil(wide * 4.0) + 1.0;
    // where a pixel covers more of the sky the faint ones would fill it: they give way
    float fine = smoothstep(150.0, 900.0, screen);
    float bright = max(0.0, 0.06 + 1.1 * look.x - 0.04 * (1.0 - fine)) * mix(0.7, 1.0, fine);
    // they tremble more low down, through more air
    float tremble = mix(0.4, 0.1, smoothstep(0.1, 0.7, dir.y));
    bright *= 1.0 - tremble + tremble * sin(clock * look.y + look.z);
    float cloud = clouds(dir, moonDirection, clock, cover).x;
    bright *= exp(-cloud * 9.0) * (1.0 - smoothstep(0.0, 0.45, cloud));
    // lost in the mist low down, and behind the moon
    bright *= smoothstep(horizon * 0.45, horizon, dir.y) * smoothstep(0.034, 0.05, length(dir - moonDirection));
    light = tint * bright * starlight;
    if (bright < 0.004) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      return;
    }
    gl_PointSize = across;
    #ifdef DOME
      gl_Position = projectionMatrix * modelViewMatrix * vec4(dir * DOME, 1.0);
      gl_Position.z = gl_Position.w;
    #else
      gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * dir * max(radius, 1.0), 1.0);
      if (radius == 0.0) gl_Position.z = gl_Position.w;
    #endif
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 light;
  varying float wide, across;
  void main() {
    float away = length(gl_PointCoord - 0.5) * across / wide;
    gl_FragColor = vec4(light * exp(-away * away * 1.6), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface Night {
  count: number;
  /** How many of them crowd along the milky way, from 0 to 1. */
  crowded?: number;
  /** Which way the pole of the milky way points. */
  pole?: THREE.Vector3;
  moonDirection: THREE.Vector3;
  /** Seconds, the same as the clouds of this sky go by. */
  clock: { value: number };
  starlight?: { value: number };
  /** As given to its clouds. */
  cover: number;
  /** How high, from 0 to 1, a star must be to show whole. */
  horizon: number;
  /** Set where the dome of the sky is solid: just inside it. Otherwise they are as far off as can be. */
  radius?: number;
  /** How wide the dome is where the sky is painted on it, not worked out from the eye: they go on it too, as its child, or they would slide over its clouds. */
  dome?: number;
}

/**
 * The stars, each a small round light. Worked out pixel by pixel in the sky itself they came out
 * as torn little squares on a phone, whose pixels cover more of it, and cost far more.
 */
export function createStars({ count, crowded = 0, pole = new THREE.Vector3(0, 1, 0), moonDirection, clock, starlight = { value: 1 }, cover, horizon, radius = 0, dome }: Night) {
  const random = createRandom(90210);
  const places: number[] = [];
  const tints: number[] = [];
  const looks: number[] = [];
  const dir = new THREE.Vector3();
  const warm = new THREE.Color(1, 0.78, 0.58);
  const cold = new THREE.Color(0.66, 0.8, 1);
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const isCrowded = random() < crowded;
    do {
      const turn = random() * Math.PI * 2;
      const height = random() * 2 - 1;
      dir.set(Math.cos(turn) * Math.sqrt(1 - height * height), height, Math.sin(turn) * Math.sqrt(1 - height * height));
      // pressed towards the band, thickest along its middle
      if (isCrowded) dir.addScaledVector(pole, -dir.dot(pole)).normalize().addScaledVector(pole, (random() + random() + random() - 1.5) * 0.4).normalize();
    } while (dir.y < 0.02);
    places.push(dir.x, dir.y, dir.z);
    tint.lerpColors(warm, cold, THREE.MathUtils.smoothstep(random(), 0.1, 0.6)).toArray(tints, i * 3);
    // few are bright, and those of the band are faint and many
    looks.push(random() ** (isCrowded ? 18 : 7), 1.5 + random() * 4, random() * 60);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.setAttribute('tint', new THREE.Float32BufferAttribute(tints, 3));
  shape.setAttribute('look', new THREE.Float32BufferAttribute(looks, 3));
  const screen = { value: 900 };
  const material = new THREE.ShaderMaterial({
    uniforms: { clock, starlight, screen, cover: { value: cover }, horizon: { value: horizon }, radius: { value: radius }, moonDirection: { value: moonDirection }, billows: { value: cloudPicture() } },
    defines: dome ? { DOME: dome.toFixed(1) } : {},
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stars = new THREE.Points(shape, material);
  // right after the sky, before anything see-through
  stars.renderOrder = 11;
  stars.userData.isDynamic = true;
  if (radius) shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
  else stars.frustumCulled = false;
  const view = new THREE.Vector4();
  stars.onBeforeRender = (renderer) => {
    screen.value = renderer.getCurrentViewport(view).w;
    material.uniformsNeedUpdate = true;
  };
  return stars;
}
