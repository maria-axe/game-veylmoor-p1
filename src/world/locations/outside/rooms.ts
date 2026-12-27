import * as THREE from 'three';

/** The clock of the rooms: only the televisions need it. */
export const roomTime = { value: 0 };

/** What is behind a pane of glass. */
export const HOME = 0;
export const STORE = 1;
export const EATERY = 2;
export const LOBBY = 3;

const vertexPars = /* glsl */ `
  #include <common>
  varying vec2 pane; // metres from the middle of the glass
  varying vec3 paneRay; // from the eye, along the glass, up it and out of it
  flat varying vec2 paneSize;
  flat varying vec3 paneSeed;
`;

const vertexMain = /* glsl */ `
  #include <project_vertex>
  #ifdef USE_INSTANCING
    mat4 placed = modelMatrix * instanceMatrix;
    paneSize = vec2(length(placed[0].xyz), length(placed[1].xyz));
    pane = position.xy * paneSize;
    vec3 fromEye = (placed * vec4(position, 1.0)).xyz - cameraPosition;
    paneRay = vec3(dot(fromEye, placed[0].xyz) / paneSize.x, dot(fromEye, placed[1].xyz) / paneSize.y, dot(fromEye, normalize(placed[2].xyz)));
    vec3 at = floor(placed[3].xyz * 8.0 + 0.5);
    paneSeed = fract(sin(vec3(dot(at, vec3(12.99, 78.23, 37.72)), dot(at, vec3(39.35, 11.14, 83.16)), dot(at, vec3(73.16, 52.24, 9.15)))) * 4375.85);
  #endif
`;

// Nothing is built behind the glass: the ray of the eye is followed into a room worked out for
// each window, so that its walls, lamp and furniture shift as she walks by, as real ones do.
const fragmentPars = /* glsl */ `
  #include <common>
  varying vec2 pane;
  varying vec3 paneRay;
  flat varying vec2 paneSize;
  flat varying vec3 paneSeed;
  uniform int kind;
  uniform float roomTime;

  // where the eye's ray meets the glass, which lies back from the face of the opening
  vec2 glass;

  float roomHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float within(vec2 p, vec2 middle, vec2 half_) {
    vec2 d = abs(p - middle) - half_;
    return 1.0 - smoothstep(-0.012, 0.012, max(d.x, d.y));
  }

  /** Boards with things standing on them. across and up in metres; sharp fades it far off. */
  vec3 shelves(vec2 p, float seed, vec3 wall, float sharp) {
    float level = floor(p.y / 0.42);
    float up = fract(p.y / 0.42) * 0.42;
    float wide = 0.1 + 0.12 * roomHash(vec2(level, seed));
    float cell = floor(p.x / wide);
    float in_ = fract(p.x / wide);
    vec3 pick = vec3(roomHash(vec2(cell, level) + seed), roomHash(vec2(level, cell) + seed * 3.0), roomHash(vec2(cell + 9.0, level) - seed));
    vec3 thing = mix(vec3(0.34, 0.24, 0.15), vec3(0.42, 0.40, 0.34), pick.x);
    thing = mix(thing, vec3(0.32, 0.09, 0.07), step(0.8, pick.y));
    thing = mix(thing, vec3(0.08, 0.17, 0.2), step(0.8, pick.z));
    float tall = 0.12 + 0.22 * pick.y;
    float isThing = step(up, tall) * step(0.08, in_) * step(in_, 0.92) * step(0.16, pick.x);
    // round, not flat: lighter down the middle; dark under the board above
    vec3 color = mix(wall * 0.35, thing * (0.55 + 0.6 * sin(in_ * 3.14159)), isThing);
    color *= 1.0 - 0.55 * smoothstep(0.24, 0.42, up);
    color = mix(color, vec3(0.13, 0.08, 0.05), step(up, 0.03));
    return mix(vec3(0.13, 0.1, 0.075), color, sharp);
  }

  /** The light coming out through the glass, and in cloth the curtain or blind just behind it. */
  vec3 room(out vec4 cloth) {
    vec3 ray = normalize(paneRay);
    ray.z = min(ray.z, -0.001);
    vec3 from = vec3(glass, 0.0);
    float sharp = 1.0 - smoothstep(18.0, 60.0, length(paneRay));
    bool isHome = kind == ${HOME};
    vec3 seed = paneSeed;

    // the room: its middle is not always the window's
    float shift = isHome ? (seed.y - 0.5) * 0.9 : 0.0;
    float half_ = isHome ? paneSize.x * 0.5 + 0.75 : 1.27;
    float low = -paneSize.y * 0.5 - (isHome ? 0.8 : 0.12);
    float high = paneSize.y * 0.5 + (isHome ? 0.3 : 0.45);
    float deep = isHome ? 2.8 + seed.x * 1.6 : 5.2;

    vec3 reach = vec3(((ray.x > 0.0 ? half_ : -half_) + shift - from.x) / (abs(ray.x) < 0.0001 ? 0.0001 : ray.x), ((ray.y > 0.0 ? high : low) - from.y) / (abs(ray.y) < 0.0001 ? 0.0001 : ray.y), -deep / ray.z);
    float t = min(reach.x, min(reach.y, reach.z));
    vec3 hit = from + ray * t;

    vec3 paper = isHome
      ? mix(mix(vec3(0.42, 0.33, 0.22), vec3(0.32, 0.34, 0.3), step(0.4, seed.y)), vec3(0.42, 0.27, 0.22), step(0.75, seed.y))
      : kind == ${EATERY} ? vec3(0.3, 0.12, 0.08) : kind == ${LOBBY} ? vec3(0.26, 0.2, 0.13) : vec3(0.26, 0.25, 0.21);
    vec3 color, normal;
    if (t == reach.z) {
      normal = vec3(0.0, 0.0, 1.0);
      vec2 p = vec2(hit.x - shift, hit.y);
      color = paper;
      if (kind == ${STORE}) color = shelves(vec2(p.x + 9.0, p.y - low), seed.x, paper, sharp);
      else {
        // panelling to the waist, a door, and a picture beside it
        color = mix(color, paper * 0.45, 1.0 - smoothstep(0.0, 0.02, p.y - low - 0.95));
        float side = seed.z > 0.5 ? 1.0 : -1.0;
        vec2 door = vec2(side * half_ * 0.5, low + 1.0);
        color = mix(color, vec3(0.2, 0.13, 0.08), within(p, door, vec2(0.46, 1.04)));
        color = mix(color, vec3(0.1, 0.055, 0.03), within(p, door, vec2(0.39, 0.97)));
        vec2 frame = vec2(-side * half_ * 0.42, low + 1.65);
        color = mix(color, vec3(0.09, 0.06, 0.03), within(p, frame, vec2(0.27, 0.21)));
        color = mix(color, mix(vec3(0.2, 0.22, 0.18), vec3(0.09, 0.11, 0.1), smoothstep(-0.1, 0.1, p.y - frame.y)), within(p, frame, vec2(0.23, 0.17)));
      }
    } else if (t == reach.x) {
      normal = vec3(-sign(ray.x), 0.0, 0.0);
      color = kind == ${STORE} ? shelves(vec2(9.0 - hit.z, hit.y - low), seed.z, paper, sharp) : mix(paper, paper * 0.45, 1.0 - smoothstep(0.0, 0.02, hit.y - low - 0.95));
    } else if (ray.y > 0.0) {
      normal = vec3(0.0, -1.0, 0.0);
      color = vec3(0.4, 0.37, 0.32);
    } else {
      normal = vec3(0.0, 1.0, 0.0);
      vec2 tile = floor(hit.xz / 0.32);
      vec3 boards = vec3(0.19, 0.115, 0.065) * (0.75 + 0.5 * roomHash(vec2(floor(hit.x / 0.13), seed.x)));
      color = mix(vec3(0.15, 0.13, 0.1), isHome || kind == ${LOBBY} ? boards : mix(vec3(0.3, 0.28, 0.24), vec3(0.09, 0.08, 0.075), mod(tile.x + tile.y, 2.0)), sharp);
    }

    // furniture, upright in two planes one behind the other
    for (int i = 0; i < 2; i++) {
      float z = i == 0 ? -deep * 0.78 : -deep * 0.42;
      float s = z / ray.z;
      if (s > t) continue;
      vec3 p = from + ray * s;
      float pick = fract(seed.x * 7.0 + seed.z * 3.0 + float(i) * 0.37);
      vec2 q = vec2(p.x - shift - (pick - 0.5) * half_ * 1.1, p.y - low);
      float is_ = 0.0;
      vec3 stuff = vec3(0.12, 0.075, 0.045);
      if (isHome) {
        if (i == 0) {
          // a sofa, or a tall cupboard
          is_ = pick > 0.45 ? max(within(q, vec2(0.0, 0.36), vec2(0.85, 0.36)), within(q, vec2(0.0, 0.5), vec2(0.68, 0.42))) : within(q, vec2(0.0, 0.95), vec2(0.45, 0.95));
          stuff = pick > 0.45 ? mix(vec3(0.17, 0.08, 0.06), vec3(0.09, 0.11, 0.1), seed.y) * (0.8 + 0.4 * smoothstep(0.3, 0.8, q.y)) : vec3(0.14, 0.085, 0.05) * (1.0 - 0.5 * step(abs(q.x), 0.012));
        } else {
          // a table under the window's edge, with a plant or a vase
          is_ = max(within(q, vec2(0.0, 0.7), vec2(0.5, 0.025)), max(within(q, vec2(-0.44, 0.35), vec2(0.025, 0.35)), within(q, vec2(0.44, 0.35), vec2(0.025, 0.35))));
          is_ = max(is_, within(q, vec2(0.1, 0.83), vec2(0.06, 0.11)));
          float leaves = 1.0 - smoothstep(0.75, 0.95, length((q - vec2(0.1, 1.08)) / vec2(0.2, 0.2)) + 0.3 * sin(atan(q.y - 1.08, q.x - 0.1) * 7.0));
          stuff = mix(stuff, vec3(0.045, 0.075, 0.035), leaves);
          is_ = max(is_, leaves);
        }
      } else if (kind == ${EATERY}) {
        // high backs of the booths and the tables between them; at the back, the bar
        float along = mod(q.x + 0.6, 1.2) - 0.6;
        is_ = i == 0 ? within(q, vec2(0.0, 0.52), vec2(3.0, 0.52)) : max(within(vec2(along, q.y), vec2(0.0, 0.55), vec2(0.24, 0.55)), within(vec2(abs(along) - 0.45, q.y), vec2(0.0, 0.72), vec2(0.2, 0.025)));
        stuff = i == 0 ? vec3(0.13, 0.07, 0.04) : vec3(0.24, 0.045, 0.035) * (0.7 + 0.3 * abs(sin(q.x * 26.0 * sharp)));
      } else if (kind == ${LOBBY}) {
        // the desk with its lamp
        is_ = i == 0 ? max(within(q, vec2(0.0, 0.55), vec2(0.8, 0.55)), within(q, vec2(0.4, 1.3), vec2(0.13, 0.08))) : 0.0;
        stuff = q.y > 1.15 ? vec3(0.1, 0.5, 0.22) : vec3(0.16, 0.085, 0.045) * (0.8 + 0.3 * step(0.05, mod(q.x, 0.4)));
      } else {
        is_ = i == 0 ? within(q, vec2(0.0, 0.5), vec2(0.75, 0.5)) : step(q.y, 0.62) * step(0.25, pick) * within(q, vec2(0.0, 0.3), vec2(0.6, 0.3));
        stuff = vec3(0.15, 0.1, 0.065) * (0.7 + 0.5 * step(0.04, mod(q.y, 0.3)));
      }
      color = mix(color, stuff, is_);
      if (is_ > 0.5) {
        normal = vec3(0.0, 0.0, 1.0);
        hit = p;
        t = s;
      }
    }

    // one lamp hanging in the middle, and how each thing is lit by it
    vec3 lamp = vec3(shift, high - (isHome ? 0.55 : 0.7), -deep * 0.5);
    vec3 to = lamp - hit;
    float far = dot(to, to);
    float fall = (0.3 + 0.9 * max(dot(normal, to / sqrt(far)), 0.0)) * 2.6 / (0.7 + far);
    vec3 glow = isHome ? mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.8, 0.56), seed.x) : kind == ${STORE} ? vec3(0.86, 0.9, 0.8) : vec3(1.0, 0.6, 0.3);
    float power = isHome ? 0.55 + 0.7 * seed.z : 0.8;
    // some have no lamp lit, only a television flickering
    bool isTv = isHome && seed.y > 0.88;
    if (isTv) {
      glow = vec3(0.35, 0.55, 1.0);
      float beat = floor(roomTime * 3.0);
      power = 0.3 + 0.35 * mix(roomHash(vec2(beat, seed.x)), roomHash(vec2(beat + 1.0, seed.x)), smoothstep(0.6, 1.0, fract(roomTime * 3.0)));
    }
    // corners gather shade
    vec3 light = color * glow * fall * power * (0.55 + 0.45 * smoothstep(0.0, 0.7, min(hit.y - low, high - hit.y)));
    // the shade itself, seen where nothing stands before it
    vec3 toLamp = lamp - from;
    float nearest = length(cross(toLamp, ray));
    if (!isTv && dot(toLamp, ray) < t + 0.2) light += glow * power * (smoothstep(0.1, 0.075, nearest) * 1.1 + 0.022 / (0.05 + nearest * nearest * 5.0));

    // cloth just behind the glass: drawn aside, half drawn or shut; shops leave a blind down
    vec3 dye = mix(mix(vec3(0.5, 0.42, 0.3), vec3(0.36, 0.13, 0.1), step(0.5, seed.x)), vec3(0.24, 0.29, 0.27), step(0.78, seed.x));
    float folds = 0.68 + 0.32 * sin((glass.x + 0.012 * sin(glass.y * 5.0)) * 62.0 + seed.y * 20.0) * sharp;
    if (isHome) {
      float gap = seed.z < 0.22 ? -0.1 : 0.25 + 0.6 * fract(seed.z * 5.0);
      float drawn = smoothstep(0.0, 0.02, abs(glass.x + (seed.x - 0.5) * 0.15) / (paneSize.x * 0.5) - gap - 0.03 * sin(glass.y * 3.0));
      cloth = vec4(dye * folds, drawn);
    } else {
      float hem = paneSize.y * (0.42 - 0.3 * seed.y * seed.y);
      cloth = vec4(vec3(0.3, 0.27, 0.21) * (0.75 + 0.25 * step(0.25, fract(glass.y * 22.0)) * sharp), smoothstep(-0.006, 0.006, glass.y - hem));
    }
    // it lets some of the light through, more of it near the lamp
    float through = 0.34 / (1.0 + 0.7 * dot(glass - lamp.xy, glass - lamp.xy));
    return mix(light, cloth.rgb * glow * power * through * 1.7, cloth.a);
  }

  /** Cover of a bar, d metres from its middle line, smooth however far off. */
  float barAt(float d, float half_, float fine) {
    return clamp((half_ - d) / fine + 0.5, 0.0, 1.0);
  }

  /** The sashes and glazing bars of a window by its width, or the glazed door and rail of a shop. */
  float joinery(vec2 h, float fine) {
    vec2 rim = h - abs(glass);
    if (kind != ${HOME}) return max(barAt(min(rim.x, rim.y), 0.07, fine), max(barAt(abs(glass.x - 0.3), 0.03, fine), barAt(abs(glass.y + 0.45), 0.035, fine)));
    bool isNarrow = paneSize.x < 0.8;
    bool isBroad = paneSize.x > 1.5;
    float cover = barAt(min(rim.x, rim.y), 0.06, fine);
    // one upright down the middle, two in the broad ones, none in the narrow
    if (isBroad) cover = max(cover, barAt(abs(abs(glass.x) - paneSize.x / 6.0), 0.025, fine));
    else if (!isNarrow) cover = max(cover, barAt(abs(glass.x), 0.022, fine));
    float across = isNarrow ? min(abs(glass.y - 0.45 * h.y), abs(glass.y + 0.2 * h.y)) : abs(glass.y - (isBroad ? 0.42 * h.y : 0.0));
    return max(cover, barAt(across, 0.03, fine));
  }

  /** What the glass gives back: the glow of the city low down, the roofs opposite and the night sky. */
  vec3 skyInGlass(vec3 ray) {
    // no two panes are set quite true
    float up = ray.y + (paneSeed.y - 0.5) * 0.12 + glass.y * 0.015;
    float along = ray.x + (paneSeed.x - 0.5) * 0.1 + glass.x * 0.015;
    float roof = 0.1 + 0.2 * roomHash(vec2(floor(along * 7.0), 3.0));
    vec3 sky = mix(vec3(0.085, 0.052, 0.042), vec3(0.018, 0.028, 0.055), smoothstep(0.08, 0.55, up));
    vec3 seen = mix(vec3(0.014, 0.012, 0.014), sky, smoothstep(-0.015, 0.015, up - roof));
    float glance = 1.0 + ray.z;
    return seen * (0.35 + 1.6 * glance * glance);
  }
`;

/**
 * Glass with a room behind it, set back in its opening: the sides of the reveal, the joinery and the shade
 * under the lintel are all worked out, and shift as she walks by. isLit: whether somebody has the light on; in the dark only the
 * curtains show, by the light of the street.
 */
export function createRoomGlass(kind: number, isLit: boolean) {
  const material = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.1, metalness: 0.4 });
  if (!isLit) material.color.setHex(0x07090d);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.kind = { value: kind };
    shader.uniforms.roomTime = roomTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', vertexPars).replace('#include <project_vertex>', vertexMain);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', fragmentPars).replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
      vec3 ray = normalize(paneRay);
      ray.z = min(ray.z, -0.02);
      vec2 h = paneSize * 0.5;
      float fine = max(length(fwidth(pane)) * 0.7, 0.002);
      float depth = kind == ${HOME} ? 0.17 : 0.22;
      glass = pane + ray.xy * (depth / -ray.z);
      vec2 past = abs(glass) - h;
      if (max(past.x, past.y) > 0.0) {
        // the eye meets the reveal before the glass: a side, the underside of the lintel or the sill
        vec2 reach = (h - sign(ray.xy) * pane) / max(abs(ray.xy), vec2(0.0001));
        float t = min(reach.x, reach.y);
        float in_ = clamp(t * -ray.z / depth, 0.0, 1.0);
        float face = reach.x < reach.y ? 0.6 : ray.y > 0.0 ? 0.25 : 1.15;
        vec2 spot = pane + ray.xy * t;
        float grain = 0.8 + 0.3 * roomHash(floor(vec2(spot.x + spot.y, in_ * depth) * 25.0) + paneSeed.xy) * (1.0 - smoothstep(0.01, 0.05, fine));
        diffuseColor.rgb = vec3(0.19, 0.165, 0.14) * face * grain * (1.0 - 0.45 * in_);
        roughnessFactor = 0.95;
        metalnessFactor = 0.0;
        // a lit room spills onto the stone nearest the glass
        ${isLit ? 'totalEmissiveRadiance += vec3(0.05, 0.028, 0.012) * in_ * in_;' : ''}
      } else {
        // the shade of the lintel and of the sides falls on all that lies in the opening
        float shade = mix(0.35, 1.0, smoothstep(0.0, 0.3, h.y - glass.y)) * mix(0.7, 1.0, smoothstep(0.0, 0.12, h.x - abs(glass.x)));
        float wood = joinery(h, fine);
        vec4 cloth;
        vec3 seen = room(cloth);
        // years of dirt, thickest at the edges and the foot of the pane
        vec2 rim = abs(glass) / h;
        float dirt = 0.12 + 0.3 * smoothstep(0.75, 1.0, max(rim.x, rim.y)) + 0.15 * smoothstep(0.2, -1.0, glass.y / h.y);
        ${isLit ? 'totalEmissiveRadiance += seen * (1.0 - dirt) * 0.85 * (0.45 + 0.55 * shade) * (1.0 - wood);' : ''}
        totalEmissiveRadiance += skyInGlass(ray) * shade * (1.0 - wood) * ${isLit ? '0.35' : '1.0'};
        diffuseColor.rgb = mix(diffuseColor.rgb, cloth.rgb * 0.35, cloth.a * ${isLit ? '0.4' : '0.8'});
        diffuseColor.rgb += vec3(0.05, 0.048, 0.042) * dirt;
        // old pale paint, or dark varnished wood on the slighter windows and the shops
        vec3 paintwork = kind == ${HOME} && paneSize.x > 1.05 ? vec3(0.23, 0.21, 0.18) : vec3(0.06, 0.038, 0.024);
        diffuseColor.rgb = mix(diffuseColor.rgb, paintwork, wood) * (0.5 + 0.5 * shade);
        roughnessFactor = mix(roughnessFactor, 0.75, wood);
        metalnessFactor = mix(metalnessFactor, 0.0, wood);
      }`,
    );
  };
  material.customProgramCacheKey = () => `room ${isLit}`;
  return material;
}
