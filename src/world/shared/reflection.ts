import * as THREE from 'three';
import type { Reflector } from 'three/addons/objects/Reflector.js';

interface Thrift {
  /** Drawn again once in this many frames; in between, the picture stays true to where things are. */
  every?: number;
  /** Called about the drawing of the reflection. */
  before?: () => void;
  after?: () => void;
}

/** An exposure no picture has: told by it, a shader leaves its colours as light, neither toned nor coded for the screen. */
const AS_LIGHT = -1;

// a mirror needs its picture as light, for which three.js would compile every shader a second time, half of the wait
// before the game: instead the one made for the screen is told which of the two it draws
const { ShaderChunk } = THREE;
ShaderChunk.colorspace_pars_fragment += /* glsl */ `
#ifndef TONE_MAPPING
  uniform float toneMappingExposure;
#endif
`;
ShaderChunk.tonemapping_fragment = /* glsl */ `
#ifdef TONE_MAPPING
  if (toneMappingExposure >= 0.0) gl_FragColor.rgb = toneMapping(gl_FragColor.rgb);
#endif
`;
ShaderChunk.colorspace_fragment = /* glsl */ `
if (toneMappingExposure >= 0.0) gl_FragColor = linearToOutputTexel(gl_FragColor);
`;

/** Has the renderer take the picture of a mirror for the screen, and so use its shaders. */
function shareShaders(glass: Reflector) {
  const target = glass.getRenderTarget();
  Object.assign(target, { isXRRenderTarget: true });
  target.texture.colorSpace = THREE.SRGBColorSpace;
}

/** Runs what draws a mirror, all of it as light. */
function drawAsLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene, draw: () => void) {
  const { toneMappingExposure } = renderer;
  const { fog, background } = scene;
  const fogColor = fog?.color.clone();
  renderer.toneMappingExposure = AS_LIGHT;
  // these two the renderer codes for the screen by itself: undone beforehand
  fog?.color.convertSRGBToLinear();
  if (background instanceof THREE.Color) scene.background = background.clone().convertSRGBToLinear();
  draw();
  scene.background = background;
  if (fogColor) fog!.color.copy(fogColor);
  renderer.toneMappingExposure = toneMappingExposure;
}

/** Sides of the pieces a sheet is looked for by, in metres. */
const PIECE = 8;

/** Boxes round the pieces of a sheet: one round all of a lake would nearly always be in view. */
function piecesOf(geometry: THREE.BufferGeometry) {
  const pieces = new Map<string, THREE.Box3>();
  const { position } = geometry.attributes;
  const cut = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const [ab, bc, ca] = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)];
    const longest = Math.max(ab, bc, ca);
    if (longest > PIECE) {
      // across the middle of its longest side
      const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
      const middle = p.clone().lerp(q, 0.5);
      cut(p, middle, r);
      return cut(middle, q, r);
    }
    const key = `${Math.floor(a.x / PIECE)} ${Math.floor(a.y / PIECE)}`;
    if (!pieces.has(key)) pieces.set(key, new THREE.Box3());
    for (const corner of [a, b, c]) pieces.get(key)!.expandByPoint(corner);
  };
  const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, geometry.index ? geometry.index.getX(i) : i);
  const count = geometry.index?.count ?? position.count;
  for (let i = 0; i < count; i += 3) cut(corner(i), corner(i + 1), corner(i + 2));
  return [...pieces.values()];
}

/**
 * A reflection costs a second drawing of all there is. This spares what does not show: most
 * frames, any frame in which the glass itself is out of the view, and working out again where everything stands.
 */
export function spareReflection(glass: Reflector, { every = 2, before, after }: Thrift = {}) {
  const reflect = glass.onBeforeRender;
  shareShaders(glass);
  const pieces = piecesOf(glass.geometry);
  const view = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  let last = 0;
  let since = 0;
  glass.onBeforeRender = (...args) => {
    const [renderer, scene, camera] = args;
    // what she sees, told in the glass's own measures
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(glass.matrixWorld));
    if (!pieces.some((piece) => view.intersectsBox(piece))) return;
    const now = performance.now();
    // never skip the first frame after being out of sight: it would show an old picture
    if (now - last < 150 && ++since < every) return void (last = now);
    last = now;
    since = 0;
    before?.();
    // the drawing under way has just done it
    const isAuto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    drawAsLight(renderer, scene, () => reflect.apply(glass, args));
    scene.matrixWorldAutoUpdate = isAuto;
    after?.();
  };
}
