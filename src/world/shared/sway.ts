import type * as THREE from 'three';
import { PASSAGE, passage } from './passage';

/** The clock of the wind, shared by everything it moves. */
export const windTime = { value: 0 };

/**
 * How each kind gives way to her body, in the shader. give: metres added before the bend, held to
 * length by it; after: what is added once bent.
 */
const YIELDS = {
  /** A bough turns as one about the trunk, by the line to its tip (the attribute of crown() in pines.ts). */
  bough: {
    give: '',
    after: `if (passTrailNear(origin, length(boughLine.xyz))) {
          vec3 from = origin + m * vec3(0.0, boughLine.w, 0.0);
          move += passBough(from, m * boughLine.xyz, origin + m * transformed + move);
          if (uv.x > 0.0) move += passClear(origin + m * transformed + move, from);
        }`,
  },
  /** Saplings only: a grown pine has nothing but its trunk at her height. */
  pine: {
    give: `if (length(m[1]) < 0.35 && passNear(origin, 1.0)) give = passGive(origin, m[1] * 9.0, PASS_RADIUS + 0.1) * position.y / 9.0;`,
    after: '',
  },
  /** A card of leaves is moved whole, out of the way of her legs. */
  leaf: { give: '', after: `if (passNear(origin, 0.5)) move += passGive(origin, vec3(0.0), PASS_RADIUS + 0.08);` },
  /** Grass is trodden down and lies aside. */
  blade: {
    give: `if (passNear(origin, 1.0)) {
          vec2 lie = passTread(origin + arm, origin.y);
          give = vec3(lie.x, -0.6 * length(lie), lie.y) * 1.3 * max(arm.y, 0.0);
        }`,
    after: '',
  },
};

/**
 * How each kind of foliage gives to the wind. lean: the whole of it, heavy and slow; dip: the
 * bough or blade springing; tremble: the tips. held multiplies the weight of the caller, anchor
 * is the point of the model it bends about, and size the scale its movement grows with.
 */
const KINDS = {
  plant: { lean: 1.0, dip: 0.4, tremble: 0.12, held: '1.0', anchor: 'vec3(0.0, -0.5, 0.0)', size: 'length(m[1])' },
  /** Crossed cards running out from a trunk, uv.x from trunk to tip: the trunk edge stays put. */
  bough: { lean: 0.8, dip: 0.65, tremble: 0.12, held: 'uv.x', anchor: 'vec3(0.0, position.y, 0.0)', size: 'length(m[1])' },
  /** A whole conifer standing on the ground. */
  pine: { lean: 1.7, dip: 0.25, tremble: 0.07, held: '1.0', anchor: 'vec3(0.0)', size: 'length(m[1])' },
  /** A broad crown on a trunk that does not move. */
  tree: { lean: 1.4, dip: 0.5, tremble: 0.15, held: '1.0', anchor: 'vec3(0.0)', size: 'length(m[1])' },
  /** One card of leaves rocking on its stem, at the foot of the picture: the same however big. */
  leaf: { lean: 0.25, dip: 0.2, tremble: 0.18, held: 'uv.y', anchor: 'vec3(0.0, -0.5, 0.0)', size: '1.0' },
  /** A tuft of grass standing on the ground. */
  blade: { lean: 1.0, dip: 0.3, tremble: 0.12, held: '1.0', anchor: 'vec3(0.0)', size: 'length(m[1])' },
};

export type SwayKind = keyof typeof KINDS;

/**
 * The wind itself, one for the whole world. The clock is wrapped at ten minutes and every wave
 * makes a whole number of turns in that time, so that phones keep their precision for hours and
 * nothing jumps.
 */
const WIND = /* glsl */ `
uniform highp float windTime;
const vec2 WIND_WAY = vec2(0.83, 0.5578);

// a sine that turns so many times in ten minutes, from a start given in turns
float windWave(float turns, float start) {
  highp float spun = mod(windTime, 600.0) * turns / 600.0;
  return sin(6.2831853 * fract(spun + start));
}

// 0 calm, 1 a gust: fronts some 4.5 m/s going downwind, bent and uneven, with lulls between
float windGust(vec2 at) {
  highp float along = dot(at, WIND_WAY);
  highp float across = dot(at, vec2(-WIND_WAY.y, WIND_WAY.x));
  along += 6.0 * sin(6.2831853 * fract(across / 47.0));
  float sum = windWave(-44.0, fract(along / 61.0))
    + 0.7 * windWave(-97.0, fract(along / 29.0))
    + 0.45 * windWave(-199.0, fract(along / 13.0));
  return smoothstep(0.0, 1.7, sum);
}
`;

/**
 * Makes instanced foliage move in the wind, on the graphics card. reach is how far, in metres
 * of a full-sized model, weight a GLSL expression of position (0 held fast, 1 free) and kind
 * the way it gives.
 */
export function sway<T extends THREE.Material>(material: T, reach: number, weight = '1.0', { kind = 'plant' }: { kind?: SwayKind } = {}): T {
  const { lean, dip, tremble, held, anchor, size } = KINDS[kind];
  // the crowns of the city trees are far above her
  const yields = kind in YIELDS ? YIELDS[kind as keyof typeof YIELDS] : null;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windTime;
    if (yields) Object.assign(shader.uniforms, passage.uniforms);
    const declared = yields ? PASSAGE + (kind === 'bough' ? 'attribute vec4 boughLine;\n' : '') : '';
    shader.vertexShader = `${WIND}${declared}\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
      {
        mat3 m = mat3(modelMatrix) * mat3(instanceMatrix);
        highp vec3 origin = (modelMatrix * instanceMatrix[3]).xyz;
        highp vec2 root = origin.xz;
        float own = fract(dot(root, vec2(0.1731, 0.2917)));
        float gust = windGust(root);
        float held = clamp((${weight}) * ${held}, 0.0, 1.0);
        float free = held * ${reach.toFixed(3)} * ${size};
        vec3 downwind = vec3(WIND_WAY.x, 0.0, WIND_WAY.y);
        vec3 aside = vec3(-WIND_WAY.y, 0.0, WIND_WAY.x);

        // the whole plant: a steady lean with a slow swing about it, neighbours nearly together
        float swing = windWave(170.0, own * 0.3 - fract(dot(root, WIND_WAY) / 23.0));
        vec3 move = downwind * ${lean.toFixed(2)} * (0.1 + 0.08 * swing + gust * (0.85 + 0.35 * swing));

        // each bough dips and springs back in its own time
        float late = own + dot(position, vec3(0.31, 0.43, 0.23));
        float springy = ${dip.toFixed(2)} * (0.08 + 0.92 * gust);
        move.y += springy * (windWave(420.0, late) - 0.5 * gust);
        move += aside * springy * 0.5 * windWave(310.0, late + 0.25);

        // the tips tremble, light and quick
        float fine = own + dot(position, vec3(1.9, 1.3, 1.6));
        float flutter = windWave(2300.0, fine) * (0.2 + 0.8 * gust);
        move += vec3(0.4 * flutter, flutter, 0.5 * windWave(1750.0, fine * 1.3) * (0.2 + 0.8 * gust)) * ${tremble.toFixed(2)};

        // bent, not stretched: it stays as far from where it is held as it was
        vec3 arm = m * (transformed - ${anchor});
        vec3 give = vec3(0.0);
        ${yields?.give ?? ''}
        vec3 bent = arm + move * free + give;
        move = bent * (length(arm) / max(length(bent), 0.0001)) - arm;
        ${yields?.after ?? ''}

        // back into the space of the instance, undoing its turn and scale
        transformed += (move * m) / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));

        // a leaf that turns catches the light differently
        #ifndef FLAT_SHADED
          vec3 tilt = vec3(WIND_WAY.x, 0.6, WIND_WAY.y) * flutter * held * 0.22;
          vNormal = normalize(vNormal + (viewMatrix * vec4(tilt, 0.0)).xyz);
        #endif
      }
      #endif`,
    );
  };
  material.customProgramCacheKey = () => `sway ${kind} ${reach} ${weight}`;
  // for whoever must know what grows where: the sound of her passing
  material.userData.sway = kind;
  return material;
}
