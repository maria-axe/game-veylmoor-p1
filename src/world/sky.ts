import * as THREE from 'three';

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// O vidro é uma "janela" para um céu que fica atrás da parede: cada pixel segue o olhar
// até um plano distante, então a vista muda quando a câmera se mexe.
const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float shift; // quanto esta janela está deslocada da do quarto
  uniform sampler2D surface;
  varying vec3 vWorld;

  const vec2 MOON = vec2(1.46, 1.96); // posição no plano do céu (z, y)
  const float MOON_RADIUS = 0.15;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < 5; i++) {
      sum += weight * noise(p);
      p = p * 2.03 + vec2(11.3, 7.9);
      weight *= 0.5;
    }
    return sum;
  }

  /** Ponto do olhar num plano que fica a "depth" metros atrás do vidro. */
  vec2 look(float depth) {
    vec3 ray = vWorld - cameraPosition;
    float t = (vWorld.x + depth - cameraPosition.x) / ray.x;
    return (cameraPosition + ray * t).zy - vec2(shift, 0.0);
  }

  /** Uma camada de estrelas: uma por célula, cada uma piscando no seu ritmo. */
  vec3 stars(vec2 p, float scale, float amount) {
    vec2 cell = floor(p * scale);
    float seed = hash(cell);
    if (seed > amount) return vec3(0.0);
    vec2 centre = vec2(hash(cell + 3.1), hash(cell + 8.7)) * 0.6 + 0.2;
    float d = length(fract(p * scale) - centre);
    float bright = pow(hash(cell + 5.5), 5.0);
    float twinkle = 0.72 + 0.28 * sin(time * (1.5 + 4.0 * hash(cell + 1.7)) + seed * 90.0);
    vec3 tint = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.88, 0.75), hash(cell + 9.2));
    return tint * twinkle * (smoothstep(0.09 + bright * 0.16, 0.0, d) * (0.35 + bright) + bright * smoothstep(0.45, 0.0, d) * 0.18);
  }

  /** Uma fileira de prédios: alturas sorteadas, janelas acesas e antenas com luz vermelha. */
  vec3 city(vec3 behind, vec2 p, float base, float height, float spacing, vec3 wall, float glow) {
    float id = floor(p.x / spacing);
    float inside = fract(p.x / spacing);           // 0 a 1 ao longo do prédio
    float width = 0.72 + 0.24 * hash(vec2(id, spacing + 1.0));
    float top = base + height * hash(vec2(id, spacing));
    vec3 color = behind;

    // antena no alto de alguns prédios, piscando
    if (hash(vec2(id, 6.0)) > 0.65) {
      float mast = abs(inside - width * 0.5) * spacing;
      if (p.y > top && p.y < top + 0.09 && mast < 0.002) color = wall;
      float tip = length(vec2(mast, p.y - top - 0.09));
      color += vec3(1.0, 0.08, 0.05) * smoothstep(0.009, 0.0, tip) * step(0.0, sin(time * 2.2 + id * 2.0));
    }
    if (p.y > top || inside > width) return color;

    color = wall * (0.8 + 0.4 * hash(vec2(id, 9.0)));
    vec2 size = vec2(0.032, 0.042);                // um andar e uma coluna
    vec2 local = vec2(inside * spacing, top - p.y);
    vec2 cell = floor(local / size);
    vec2 f = fract(local / size);
    float pane = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.75)
      * step(1.0, cell.y) * step((cell.x + 1.0) * size.x, width * spacing);
    float seed = hash(cell + vec2(id * 13.0, spacing * 91.0));
    // poucas acesas; de vez em quando alguém apaga ou acende
    float lit = step(0.83, hash(vec2(seed, floor(time / 14.0 + seed * 7.0) * step(0.93, fract(seed * 17.0)))));
    vec3 lamp = seed > 0.5 ? vec3(1.0, 0.66, 0.28) : vec3(0.75, 0.83, 1.0) * 0.7;
    // televisão tremendo em algumas janelas
    if (fract(seed * 31.0) > 0.92) lamp = vec3(0.25, 0.42, 0.85) * (0.7 + 0.5 * noise(vec2(time * 6.0, seed * 50.0)));
    return mix(color, lamp * glow, pane * lit);
  }

  void main() {
    vec2 p = look(1.3);
    vec3 color = mix(vec3(0.028, 0.05, 0.095), vec3(0.004, 0.008, 0.024), smoothstep(1.0, 2.2, p.y));

    // Via Láctea
    vec2 band = mat2(0.82, 0.57, -0.57, 0.82) * (p - vec2(1.2, 1.55));
    float dust = fbm(band * vec2(3.0, 9.0));
    float milky = exp(-band.y * band.y * 16.0);
    color += vec3(0.07, 0.08, 0.12) * milky * smoothstep(0.3, 0.8, dust);
    color += stars(p, 38.0, 0.22) + stars(p + 4.0, 85.0, 0.12 + milky * 0.35) * 0.55;

    // Estrela cadente a cada poucos segundos
    float cycle = floor(time / 9.0), age = fract(time / 9.0) * 9.0;
    if (age < 0.9) {
      vec2 from = vec2(0.5 + hash(vec2(cycle, 1.0)) * 1.2, 2.0 + hash(vec2(cycle, 2.0)) * 0.2);
      vec2 dir = normalize(vec2(1.0, -0.45));
      vec2 rel = p - (from + dir * age * 1.1);
      float along = dot(rel, -dir);
      float across = abs(dot(rel, vec2(-dir.y, dir.x)));
      color += vec3(0.8, 0.88, 1.0) * smoothstep(0.004, 0.0, across) * smoothstep(0.3, 0.0, along) * step(0.0, along) * sin(age / 0.9 * 3.14159);
    }

    // Lua: esfera com o mapa da NASA, iluminada um pouco de lado
    vec2 m = (p - MOON) / MOON_RADIUS;
    float r = length(m);
    color += vec3(0.32, 0.38, 0.55) * exp(-max(r - 1.0, 0.0) * 1.7) * 0.45 * step(1.0, r);
    if (r < 1.02) {
      vec3 n = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
      vec2 uv = vec2(0.5 + atan(n.x, n.z) / 6.28318, 0.5 + asin(clamp(n.y, -1.0, 1.0)) / 3.14159);
      vec3 rock = texture2D(surface, uv).rgb;
      float light = 0.3 + 0.95 * clamp(dot(n, normalize(vec3(-0.35, 0.25, 0.9))), 0.0, 1.0);
      color = mix(color, pow(rock, vec3(1.15)) * light * 1.7, smoothstep(1.02, 0.98, r));
    }

    // Nuvens que passam, clareadas perto da lua
    float cloud = fbm(p * vec2(1.7, 4.2) + vec2(-time * 0.055, time * 0.006));
    cloud = fbm(p * vec2(1.5, 3.4) + cloud * 1.4 + vec2(-time * 0.04, 0.0));
    float cover = smoothstep(0.47, 0.72, cloud);
    float near = exp(-length(p - MOON) * 3.2);
    vec3 cloudColor = vec3(0.016, 0.024, 0.045) + vec3(0.3, 0.34, 0.45) * near * (1.0 - cover * 0.55);
    color = mix(color, cloudColor, cover * 0.88);

    // Cidade vista do 7º andar: claridade alaranjada das ruas e duas fileiras de prédios
    color += vec3(0.16, 0.075, 0.025) * exp(-max(p.y - 1.05, 0.0) * 4.5);
    color = city(color, look(0.9), 1.02, 0.34, 0.17, vec3(0.012, 0.018, 0.034), 0.55);
    color = city(color, look(0.45) + vec2(0.07, 0.0), 0.93, 0.36, 0.29, vec3(0.003, 0.005, 0.011), 0.95);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Vista animada da janela. */
export function buildSky(scene: THREE.Scene, at: { x: number; y: number; z: number }) {
  const surface = new THREE.TextureLoader().load('textures/moon.jpg');
  surface.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { time: { value: 0 }, surface: { value: surface }, shift: { value: at.z - 1.2 } } });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), material);
  sky.position.set(at.x, at.y, at.z);
  sky.rotation.y = -Math.PI / 2;
  sky.onBeforeRender = () => (material.uniforms.time.value = performance.now() / 1000);
  scene.add(sky);
}
