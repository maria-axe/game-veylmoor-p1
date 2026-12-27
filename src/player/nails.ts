/*
 * Her nails: short ovals, bare, a little paler at the edge. The hands of the file have none; they are
 * painted by the shader of the skin, where the tip of each finger is.
 */

type Three = [number, number, number];
interface HandFrame {
  /** The wrist, and the ways along the fingers, across towards the thumb and out of the palm, in the file. */
  wrist: Three;
  along: Three;
  across: Three;
  palm: Three;
  /** How far the hand is longer than the right one. */
  longer: number;
}
const HANDS: HandFrame[] = [
  { wrist: [-0.39143, 0.90885, 0.03256], along: [-0.14065, -0.97912, 0.14678], across: [0, 0.14825, 0.98895], palm: [0.99006, -0.1391, 0.02085], longer: 0 },
  { wrist: [0.38056, 0.9161, 0.02379], along: [0.18535, -0.96478, 0.18669], across: [0, 0.18998, 0.98179], palm: [-0.98267, -0.18198, 0.03521], longer: 0.0115 },
];
/** The middle of each nail along and across the hand, half its length and width, and which side of the finger it is on. */
const NAILS: [along: number, across: number, long: number, wide: number, side: 1 | -1][] = [
  [0.1335, 0.0425, 0.0072, 0.0049, 1],
  [0.1685, 0.018, 0.0062, 0.0042, -1],
  [0.171, -0.0085, 0.0064, 0.0043, -1],
  [0.159, -0.0225, 0.006, 0.0041, -1],
  [0.139, -0.0345, 0.0052, 0.0034, -1],
];
const vec3 = (v: Three) => `vec3(${v.map((n) => n.toFixed(5)).join(', ')})`;

export const nailPainter = /* glsl */ `
  float nailed; // how much of this point is nail
  void paintNail(vec3 at, float facing, vec4 nail, inout vec3 colour) {
    vec2 p = (at.xy - nail.xy) / nail.zw;
    // fuller at the root than at the tip
    p.y /= 1.0 - 0.16 * smoothstep(0.0, 1.0, p.x);
    float far = length(p);
    if (far > 1.4 || facing < 0.1) return;
    float soft = max(fwidth(far), 0.05);
    float inside = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, far);
    float rim = exp(-pow((far - 1.03) / 0.10, 2.0)) * (1.0 - 0.6 * smoothstep(0.2, 0.9, p.x));
    colour *= 1.0 - 0.26 * rim;
    vec3 bare = colour * vec3(1.03, 0.94, 0.99) + vec3(0.03, 0.022, 0.022);
    bare = mix(bare, bare * vec3(1.04, 1.12, 1.16), 0.6 * (1.0 - smoothstep(0.25, 0.5, length(p + vec2(0.95, 0.0))))); // the pale half moon at its root
    bare = mix(bare, vec3(0.80, 0.66, 0.57), 0.55 * smoothstep(0.62, 0.78, p.x)); // its free edge
    colour = mix(colour, bare, inside);
    nailed = max(nailed, inside);
  }
  void paintNails(inout vec3 colour) {
    nailed = 0.0;
    if (vRest.y > 0.85 || abs(vRest.x) < 0.3) return;
${HANDS.map(({ wrist, along, across, palm, longer }, i) => `    if (vRest.x ${i ? '>' : '<'} 0.0) {
      vec3 from = vRest - ${vec3(wrist)};
      vec3 at = vec3(dot(from, ${vec3(along)}), dot(from, ${vec3(across)}), dot(from, ${vec3(palm)}));
      float facing = dot(normalize(vRestNormal), ${vec3(palm)});
${NAILS.map(([a, b, long, wide, side]) => `      paintNail(at, ${side.toFixed(1)} * facing, vec4(${[a + longer, b, long, wide].map((n) => n.toFixed(5)).join(', ')}), colour);`).join('\n')}
    }`).join('\n')}
  }
`;
