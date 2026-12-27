import * as THREE from 'three';
import { HAIRLINE } from './hairline';
import { nailPainter } from './nails';

/*
 * Her eyes and lips, painted sharp over the skin by its shader. The skin is moved by the shapes of
 * the face, but the eyeball is drawn where it is after they have moved it: so the lids open, close
 * and blink over an eye that stays round, and that can look about.
 */

/** Of each eye, in the file: the inner and outer corner, and where its iris rests. */
const EYES = [
  { inner: [-0.0127, 1.5315], outer: [-0.0428, 1.5354], iris: [-0.0279, 1.537] },
  { inner: [0.0223, 1.5315], outer: [0.0527, 1.5357], iris: [0.0372, 1.5364] },
];

const vec2 = ([x, y]: number[]) => `vec2(${x.toFixed(5)}, ${y.toFixed(5)})`;

const shared = /* glsl */ `
  varying vec3 vRest;
  varying vec3 vRestNormal;
  varying vec3 vMoved;
  varying vec3 vAside;
  varying vec3 vUpward;
`;

const functions = /* glsl */ `
  ${shared}
  uniform vec2 gaze;
  uniform float pupil;
  uniform float shock; // how far the brows are up: lines come across the forehead
  uniform vec2 lips; // the height of their line, and half their width
  float eyeball; // how much of this point is eye, not skin
  float lipstick; // and how much is lip
  vec2 bulge;
  float faceNoise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float strandNoise(float x) { float i = floor(x); return mix(faceNoise(vec2(i, 1.0)), faceNoise(vec2(i + 1.0, 1.0)), smoothstep(0.0, 1.0, x - i)); }
  // the opening between the lids: how far inside it, in metres; and how far along it, from the inner corner
  vec3 opening(vec2 p, vec2 inner, vec2 outer) {
    float along = (p.x - inner.x) / (outer.x - inner.x);
    float bow = max(0.0, 4.0 * along * (1.0 - along));
    float line = mix(inner.y, outer.y, along);
    float up = line + 0.0089 * pow(bow, 0.62) * (1.08 - 0.16 * along) - p.y;
    float down = p.y - line + 0.0036 * pow(bow, 0.8) * (0.8 + 0.4 * along);
    return vec3(up, down, along);
  }
  void paintEye(vec2 inner, vec2 outer, vec2 rest, inout vec3 colour) {
    vec3 o = opening(vRest.xy, inner, outer);
    if (o.z < -0.06 || o.z > 1.08 || o.x < -0.004 || o.y < -0.004) return;
    float soft = max(fwidth(vRest.y) * 0.8, 0.00022);
    float inside = smoothstep(-soft, soft, min(o.x, o.y)) * step(0.0, o.z) * step(o.z, 1.0);
    // the lashes: a dark line along the upper lid, heavier outwards, and hardly one below
    float ends = smoothstep(-0.04, 0.1, o.z) * (1.0 - smoothstep(0.98, 1.07, o.z));
    float thick = mix(0.0005, 0.0013, smoothstep(0.1, 0.8, o.z));
    float lash = smoothstep(-thick - soft, -thick * 0.4, o.x) * step(o.x, soft) * smoothstep(-0.0005, 0.0005, o.y + 0.0004) * ends;
    float under = smoothstep(-0.0009 - soft, -0.0002, o.y) * step(o.y, soft) * step(0.0, o.x) * ends;
    colour = mix(colour, vec3(0.030, 0.014, 0.010), lash * 0.9);
    colour = mix(colour, colour * vec3(0.62, 0.45, 0.42), under * 0.6);
    // the eye itself
    vec2 at = vMoved.xy - rest;
    vec2 look = at - gaze;
    float far = length(look);
    float edge = max(fwidth(far), 0.00025);
    float turn = atan(look.y, look.x);
    vec3 white = mix(vec3(0.60, 0.545, 0.52), vec3(0.50, 0.33, 0.30), smoothstep(0.25, 0.52, abs(o.z - 0.5)));
    float ring = far / 0.0064;
    vec3 iris = mix(vec3(0.115, 0.050, 0.022), vec3(0.042, 0.018, 0.010), smoothstep(0.45, 0.85, ring));
    iris *= 0.75 + 0.5 * strandNoise(turn * 14.0 + 50.0);
    iris *= 1.0 - 0.8 * smoothstep(0.82, 1.0, ring);
    // lit from above, the light gathers at the lower side
    iris *= 1.0 + 0.7 * smoothstep(0.1, -0.9, look.y / 0.006);
    iris = mix(vec3(0.004), iris, smoothstep(pupil - edge, pupil + edge, far));
    vec3 ball = mix(iris, white, smoothstep(0.0064 - edge, 0.0064 + edge * 1.6, far));
    // a small window reflected in it
    ball = mix(ball, vec3(0.95), 0.8 * (1.0 - smoothstep(0.0006, 0.0011, length(at - gaze * 0.6 - vec2(-0.0021, 0.0024)))));
    ball = mix(ball, vec3(0.42, 0.17, 0.14), 1.0 - smoothstep(0.05, 0.11, o.z)); // the inner corner
    // in the shade of the upper lid
    ball *= 0.42 + 0.58 * smoothstep(0.0, 0.0034, o.x);
    ball *= 0.8 + 0.2 * smoothstep(0.0, 0.0012, o.y);
    colour = mix(colour, ball, inside);
    eyeball = max(eyeball, inside);
    bulge = mix(bulge, at / 0.0165, inside);
  }
  // how much of this point is lip: above their line, and below it
  float lipShare(vec2 p) {
    float x = (p.x - 0.003) / lips.y;
    float round = max(0.0, 1.0 - x * x);
    float line = lips.x - 1.6 * (p.x - 0.003) * (p.x - 0.003);
    float bow = 0.0070 * pow(round, 0.85) * (1.0 - 0.2 * exp(-x * x * 60.0)) + 0.0004;
    float full = 0.0098 * pow(max(0.0, 1.0 - x * x * 1.12), 0.75) + 0.0003;
    float soft = 0.0007 + fwidth(p.y);
    float height = p.y - line;
    float share = height > 0.0 ? 1.0 - smoothstep(bow - soft, bow + soft * 0.4, height) : 1.0 - smoothstep(full - soft * 1.3, full + soft * 0.5, -height);
    share *= smoothstep(1.05, 0.96, abs(x));
    // stretched round an open mouth they go all the way about it
    float ring = (length(vec2(p.x - 0.003 + lips.y, height)) + length(vec2(p.x - 0.003 - lips.y, height))) / (2.0 * lips.y);
    return max(share, (1.0 - smoothstep(1.035, 1.055, ring)) * smoothstep(0.45, 0.9, shock));
  }
  void paintFace(inout vec3 colour) {
    eyeball = 0.0;
    lipstick = 0.0;
    // one even, warm skin: only what is dark of its own, as the brows and nostrils, keeps its colour
    float pale = smoothstep(0.24, 0.42, dot(colour, vec3(0.3, 0.6, 0.1)));
    vec3 even = vec3(0.80, 0.44, 0.31);
    vec2 cheek = (vec2(abs(vRest.x - 0.003), vRest.y) - vec2(0.043, 1.497)) / vec2(0.026, 0.020);
    even *= mix(vec3(1.0), vec3(1.0, 0.92, 0.91), exp(-dot(cheek, cheek)) * step(0.0, vRest.z));
    colour = mix(colour, even, 0.75 * pale);
    bulge = vec2(0.0);
    // the skin darkens softly where the first fine hairs grow
    float bare = ${HAIRLINE.top} - ${HAIRLINE.bend.toFixed(1)} * pow(vRest.x - ${HAIRLINE.middle}, 2.0) - vRest.y;
    if (vRest.z > 0.0 && vRest.y > 1.53 && bare < 0.011) {
      float roots = 0.7 + 0.6 * strandNoise(vRest.x * 1700.0 + vRest.y * 400.0);
      colour = mix(colour, vec3(0.055, 0.022, 0.011), clamp(pow(1.0 - clamp(bare / 0.011, 0.0, 1.0), 2.2) * roots * 1.5, 0.0, 1.0));
    }
    if (shock > 0.0 && vRest.z > 0.03 && vRest.y > 1.564 && vRest.y < 1.6) {
      float x = vRest.x - 0.003;
      float wave = vRest.y + 0.0011 * sin(abs(x) * 190.0) + 0.0006 * sin(x * 330.0 + 1.0);
      float row = (wave - 1.5705) / 0.0072;
      float deep = exp(-pow((fract(row) - 0.5) * 6.0, 2.0)) - 0.45 * exp(-pow((fract(row + 0.22) - 0.5) * 6.0, 2.0));
      deep *= smoothstep(-0.1, 0.2, row) * (1.0 - smoothstep(2.6, 3.0, row)) * (1.0 - smoothstep(0.014, 0.037, abs(x))) * smoothstep(0.2, 1.0, shock);
      colour *= 1.0 - vec3(0.20, 0.27, 0.29) * deep * shock;
    }
    if (vRest.z < 0.05 || vRest.y < 1.44 || vRest.y > 1.56) return;
    // round the mouth the skin is one tone: pieces of the texture meet there, and it would show as she speaks
    float near = (1.0 - smoothstep(0.8, 1.2, length((vRest.xy - vec2(0.003, 1.458)) / vec2(0.042, 0.030)))) * (1.0 - smoothstep(1.482, 1.489, vRest.y));
    colour = mix(colour, even, near);
    // the fold from the nose to the corner of the mouth, deeper as it opens
    vec2 fold = vec2(abs(vRest.x - 0.003), vRest.y);
    float down = clamp((1.494 - fold.y) / 0.03, 0.0, 1.0);
    float crease = (fold.x - mix(0.0185, 0.0335, pow(down, 0.8))) / 0.0034;
    colour *= 1.0 - vec3(0.08, 0.12, 0.13) * exp(-crease * crease) * smoothstep(0.0, 0.2, down) * (1.0 - smoothstep(0.7, 1.0, down)) * smoothstep(0.4, 1.0, shock);
    float lip = lipShare(vRest.xy);
    if (lip > 0.0) {
      float height = vRest.y - lips.x + 1.6 * (vRest.x - 0.003) * (vRest.x - 0.003);
      vec3 red = height > 0.0 ? vec3(0.42, 0.095, 0.078) : vec3(0.54, 0.140, 0.110);
      red *= 0.95 + 0.1 * strandNoise(vRest.x * 1500.0);
      // darker where they meet
      red *= 0.66 + 0.34 * smoothstep(0.0, 0.0017, abs(height));
      colour = mix(colour, red, lip * 0.74);
      lipstick = lip;
    }
    ${EYES.map(({ inner, outer, iris }) => `paintEye(${vec2(inner)}, ${vec2(outer)}, ${vec2(iris)}, colour);`).join('\n    ')}
  }
`;

export interface FacePaint {
  /** How far her brows are up in shock, from 0 to 1. */
  shock: { value: number };
  /** How far each iris is from the middle of its eye, in metres, to her left and up. */
  gaze: { value: THREE.Vector2 };
  /** The radius of the pupils, in metres. */
  pupil: { value: number };
}

/** Paints the face on the skin. line, half: the height of the line of her lips and half its width. */
export function paintFace(skin: THREE.MeshStandardMaterial, line: number, half: number): FacePaint {
  const paint: FacePaint = { shock: { value: 0 }, gaze: { value: new THREE.Vector2() }, pupil: { value: 0.0023 } };
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paint, { lips: { value: new THREE.Vector2(line, half) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${shared}`)
      .replace('#include <skinning_vertex>', /* glsl */ `
        vRest = position;
        vRestNormal = normal;
        vMoved = transformed;
        #include <skinning_vertex>
        vAside = normalMatrix * (skinMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;
        vUpward = normalMatrix * (skinMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${functions}\n${nailPainter}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n  paintFace(diffuseColor.rgb);\n  paintNails(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(mix(mix(roughnessFactor, 0.42, lipstick), 0.36, nailed), 0.13, eyeball);')
      // the wet round of the eye
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (eyeball > 0.0) normal = normalize(normal + (normalize(vAside) * bulge.x + normalize(vUpward) * bulge.y) * eyeball * 1.1);');
  };
  skin.needsUpdate = true;
  return paint;
}
