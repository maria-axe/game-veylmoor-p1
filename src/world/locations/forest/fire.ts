import * as THREE from 'three';
import type { createRandom } from '../../shared/random';
import { paint } from '../outside/paint';
import { windTime } from '../../shared/sway';

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1) * 0.3 + noise(p * 4.3) * 0.15; }
`;

/** A wood fire facing +x, its foot at the origin: moving flames, glowing logs and sparks. */
export function createFire(random: ReturnType<typeof createRandom>) {
  const fire = new THREE.Group();
  fire.userData.isDynamic = true;

  const flames = (seed: number, width: number, height: number) =>
    new THREE.ShaderMaterial({
      uniforms: { windTime, seed: { value: seed }, shape: { value: new THREE.Vector2(width, height) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 at;
        void main() {
          at = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float windTime, seed;
        varying vec2 at;
        ${NOISE}
        void main() {
          float t = windTime;
          // the noise climbs, and bends what it climbs through
          vec2 p = vec2(at.x * 4.0 + seed, at.y * 2.6 - t * 2.3);
          float x = at.x + (fbm(p * 0.8 + 3.0) - 0.5) * 0.34 * at.y;
          float heat = fbm(p + fbm(p * 1.7) * 0.8);
          // wide at the foot, torn into tongues above
          float edge = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.78, x);
          float body = edge * (1.25 - at.y * 1.55) + (heat - 0.5) * 1.5;
          float flame = smoothstep(0.08, 0.75, body) * smoothstep(0.0, 0.07, at.y);
          vec3 colour = mix(vec3(0.55, 0.04, 0.0), vec3(1.0, 0.36, 0.02), smoothstep(0.15, 0.6, flame));
          colour = mix(colour, vec3(1.0, 0.82, 0.42), smoothstep(0.65, 1.0, flame * (1.1 - at.y)));
          gl_FragColor = vec4(colour * flame * 0.95, flame);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  for (const [seed, x, at, width, height, turn] of [[0, -0.06, 0, 1.05, 0.85, 0], [5.3, 0.04, -0.18, 0.6, 0.62, 0.4], [9.1, 0.04, 0.2, 0.55, 0.55, -0.45], [13.7, 0.12, 0.02, 0.7, 0.4, 0.1]]) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0), flames(seed, width, height));
    sheet.position.set(x, 0, at);
    sheet.rotation.y = Math.PI / 2 + turn;
    fire.add(sheet);
  }

  // split logs, cracked and glowing where they burn
  const cracks = paint(256, 128, (draw) => {
    draw.fillStyle = '#000';
    draw.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 260; i++) {
      draw.fillStyle = `hsl(${8 + random() * 30}, 100%, ${18 + random() * 40}%)`;
      draw.fillRect(random() * 256, random() * 128, 1 + random() * 4, 3 + random() * 14);
    }
  });
  const char = new THREE.MeshStandardMaterial({ color: 0x1a100a, roughness: 1, emissive: 0xffffff, emissiveMap: cracks, emissiveIntensity: 1.4 });
  for (const [x, y, at, turn, tilt] of [[0, 0.07, -0.05, 0.25, 0], [0.14, 0.06, 0.12, -0.5, 0], [-0.04, 0.17, 0.06, -0.2, 0.18], [0.1, 0.14, -0.22, 0.7, -0.15]]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.68, 9), char);
    log.position.set(x, y, at);
    log.rotation.set(Math.PI / 2 + tilt, 0, turn, 'YXZ');
    fire.add(log);
  }

  // sparks going up the flue
  const count = 46;
  const spark = new THREE.BufferGeometry();
  spark.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count * 3 }, () => random()), 3));
  const sparks = new THREE.Points(
    spark,
    new THREE.ShaderMaterial({
      uniforms: { windTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float windTime;
        varying float life;
        void main() {
          life = fract(windTime * (0.3 + position.y * 0.5) + position.x);
          vec3 p = vec3((position.z - 0.5) * 0.25, 0.15 + life * 1.05, (position.x - 0.5) * 0.7);
          p.z += sin(windTime * 3.0 + position.y * 20.0) * 0.08 * life;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = (1.0 - life) * 14.0 / -view.z;
        }`,
      fragmentShader: `
        varying float life;
        void main() {
          float dot_ = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vec3(1.0, 0.5, 0.12) * (1.0 - life) * dot_, 1.0);
        }`,
    }),
  );
  sparks.frustumCulled = false;
  fire.add(sparks);
  return fire;
}
