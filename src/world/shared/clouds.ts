import * as THREE from 'three';

let picture: THREE.DataTexture | undefined;

/**
 * Billows for the clouds, seamless: broad ones in red, finer and wispier ones in green. Kept as a
 * picture, since working them out for every pixel of the sky costs far more.
 */
export function cloudPicture() {
  if (picture) return picture;
  const size = 512;
  const data = new Uint16Array(size * size * 2);
  let seed = 4711;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  [[3, 7], [8, 6]].forEach(([first, octaves], channel) => {
    const sum = new Float32Array(size * size);
    for (let octave = 0, cells = first, height = 1; octave < octaves; octave++, cells *= 2, height *= 0.52) {
      // a slope at every corner of the grid, which wraps round
      const slopes = new Float32Array(cells * cells * 2);
      for (let i = 0; i < slopes.length; i += 2) {
        const turn = random() * Math.PI * 2;
        slopes[i] = Math.cos(turn);
        slopes[i + 1] = Math.sin(turn);
      }
      const ease = (f: number) => f * f * f * (f * (f * 6 - 15) + 10);
      for (let y = 0; y < size; y++) {
        const v = ((y + 0.5) / size) * cells;
        const row = Math.floor(v);
        const fy = v - row;
        const sy = ease(fy);
        const [above, below] = [row * cells, ((row + 1) % cells) * cells];
        for (let x = 0; x < size; x++) {
          const u = ((x + 0.5) / size) * cells;
          const column = Math.floor(u);
          const fx = u - column;
          const sx = ease(fx);
          const right = (column + 1) % cells;
          const a = (above + column) * 2;
          const b = (above + right) * 2;
          const c = (below + column) * 2;
          const d = (below + right) * 2;
          const top = (slopes[a] * fx + slopes[a + 1] * fy) * (1 - sx) + (slopes[b] * (fx - 1) + slopes[b + 1] * fy) * sx;
          const bottom = (slopes[c] * fx + slopes[c + 1] * (fy - 1)) * (1 - sx) + (slopes[d] * (fx - 1) + slopes[d + 1] * (fy - 1)) * sx;
          sum[y * size + x] += (top * (1 - sy) + bottom * sy) * height;
        }
      }
    }
    // spread evenly about a half, whatever the slopes came to
    const spread = Math.sqrt(sum.reduce((total, value) => total + value * value, 0) / sum.length);
    for (let i = 0; i < sum.length; i++) data[i * 2 + channel] = THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(0.5 + (sum[i] / spread) * 0.17, 0, 1));
  });
  picture = new THREE.DataTexture(data, size, size, THREE.RGFormat, THREE.HalfFloatType);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

/**
 * GLSL. clouds() gives in x how thick the cloud is that way, from 0 to 1, and in y how much of
 * the moon gets through to it. drift: how far the wind has taken them. cover: 0 clear, 1 shut.
 */
export const cloudsPars = /* glsl */ `
  uniform sampler2D billows;

  float cloudDepth(vec2 p, vec2 drift, float cover) {
    float broad = texture2D(billows, p * 0.085 + drift).r;
    float fine = texture2D(billows, p * 0.17 + drift * 1.7 + broad * 0.12).g;
    float wisps = texture2D(billows, p * vec2(0.55, 0.41) + drift * 2.9 - fine * 0.05).g;
    return smoothstep(0.0, 0.34, broad * 0.62 + fine * 0.27 + wisps * 0.11 - 0.68 + cover * 0.36);
  }
  vec2 clouds(vec3 dir, vec3 moonDirection, float time, float cover) {
    // a ceiling that bends down towards the horizon
    vec2 over = dir.xz / (max(dir.y, 0.0) + 0.16);
    vec2 toMoon = moonDirection.xz / (moonDirection.y + 0.16) - over;
    vec2 drift = time * vec2(0.00085, 0.0003);
    float here = cloudDepth(over, drift, cover);
    // what stands between it and the moon puts it in the shade
    vec2 step_ = toMoon / max(length(toMoon), 0.001) * 0.4;
    float between = cloudDepth(over + step_, drift, cover) * 0.6 + cloudDepth(over + step_ * 2.4, drift, cover) * 0.4;
    return vec2(here, exp(-between * 2.1) * (0.35 + 0.65 * exp(-here * 1.6)));
  }
  /** Breaks up the steps between dark shades that a screen cannot show. */
  vec3 dither(vec2 p) { return vec3((fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0); }
`;
