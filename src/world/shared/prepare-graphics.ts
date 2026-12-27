import * as THREE from 'three';

const wait = (time: number) => new Promise((done) => setTimeout(done, time));

/** Sends the pictures to the graphics card a few at a time, so the screen keeps moving. */
async function uploadTextures(renderer: THREE.WebGLRenderer, scene: THREE.Scene, isHurried: () => boolean) {
  const textures = new Set<THREE.Texture>();
  scene.traverse((object) => {
    for (const material of [(object as THREE.Mesh).material].flat()) {
      for (const value of Object.values(material ?? {})) {
        const texture = value as THREE.Texture | null;
        if (texture?.isTexture && texture.image && !texture.isRenderTargetTexture) textures.add(texture);
      }
    }
  });
  let count = 0;
  for (const texture of textures) {
    renderer.initTexture(texture);
    if (++count % 4) continue;
    if (isHurried()) await wait(0);
    else await breathe(renderer);
  }
}

/** Some of the things of a scene, for a renderer that wants one object: they stay where they are. */
class Part extends THREE.Object3D {
  constructor(private things: THREE.Object3D[]) {
    super();
  }

  override traverse(callback: (object: THREE.Object3D) => void) {
    this.things.forEach(callback);
  }

  /** Asked for the lights only, which are those of the whole scene. */
  override traverseVisible() {}
}

/**
 * Has the shaders compiled without drawing, material by material, each finished before the next is asked for: all at
 * once they keep the graphics card from anything else for up to half a minute. Once isHurried says so the rest goes in one go,
 * which is the quickest. The screen and the mirrors (any render target) need different ones.
 */
async function compileShaders(renderer: THREE.WebGLRenderer, scene: THREE.Scene, targets: (THREE.WebGLRenderTarget | null)[], isHurried: () => boolean) {
  const eye = new THREE.PerspectiveCamera();
  const users = new Map<THREE.Material, THREE.Object3D[]>();
  scene.traverse((object) => {
    for (const material of [(object as THREE.Mesh).material ?? []].flat()) {
      if (users.has(material)) users.get(material)!.push(object);
      else users.set(material, [object]);
    }
  });
  const compile = <T>(target: THREE.WebGLRenderTarget | null, run: () => T) => {
    // set again each time: other drawing may happen while we wait
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setRenderTarget(target);
    const result = run();
    renderer.setRenderTarget(null);
    return result;
  };
  for (const target of targets) {
    for (const things of users.values()) {
      if (isHurried()) break;
      const before = renderer.info.programs!.length;
      compile(target, () => renderer.compile(new Part(things), eye, scene));
      if (renderer.info.programs!.length > before) await breathe(renderer);
    }
    if (isHurried()) await compile(target, () => renderer.compileAsync(scene, eye));
  }
}

/** Gets textures and shaders ready, without drawing. */
export async function prepareGraphics(renderer: THREE.WebGLRenderer, scene: THREE.Scene, targets: (THREE.WebGLRenderTarget | null)[], isHurried: () => boolean) {
  await uploadTextures(renderer, scene, isHurried);
  await compileShaders(renderer, scene, targets, isHurried);
}

/** The layer of what is drawn in the part at hand. */
const PART = 7;
/** How long a part should keep the graphics card busy, in milliseconds: about half a picture of a film. */
const PART_TIME = 9;

/** Waits for the graphics card to finish what it was given, and then as long again, so that it gets to the rest of the page. Tells how long it took, in milliseconds. */
export async function breathe(renderer: THREE.WebGLRenderer) {
  const context = renderer.getContext() as WebGL2RenderingContext;
  const start = performance.now();
  const done = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  context.flush();
  while (done && context.getSyncParameter(done, context.SYNC_STATUS) !== context.SIGNALED && performance.now() - start < 3000) await wait(2);
  context.deleteSync(done);
  const took = performance.now() - start;
  await wait(Math.min(200, took));
  return took;
}

/**
 * Draws all that is visible once, seen or not from there, which sends every shape to the graphics
 * card and has it finish the shaders. A few things at a time, as in one go it stops the whole page for seconds.
 * It leaves off as soon as isHurried says so.
 */
export async function drawByParts(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera, isHurried: () => boolean) {
  const things: THREE.Object3D[] = [];
  const lights: THREE.Object3D[] = [];
  scene.traverseVisible((object) => {
    if ((object as THREE.Light).isLight) lights.push(object);
    else if ('material' in object && eye.layers.test(object.layers)) things.push(object);
  });
  const culled = things.filter((object) => object.frustumCulled);
  for (const object of culled) object.frustumCulled = false;
  const seen = eye.layers.mask;
  const { autoUpdate } = renderer.shadowMap;
  renderer.shadowMap.autoUpdate = false;
  eye.layers.set(PART);
  // without all of the lights the shaders would be others
  for (const light of lights) light.layers.enable(PART);
  let size = 4;
  for (let i = 0; i < things.length && !isHurried(); ) {
    const part = things.slice(i, i + size);
    i += size;
    for (const object of part) object.layers.enable(PART);
    renderer.render(scene, eye);
    for (const object of part) object.layers.disable(PART);
    const took = await breathe(renderer);
    size = Math.max(2, Math.min(400, Math.round(size * (took < PART_TIME ? 1.6 : took > PART_TIME * 2 ? 0.5 : 1))));
  }
  for (const light of lights) light.layers.disable(PART);
  eye.layers.mask = seen;
  renderer.shadowMap.autoUpdate = autoUpdate;
  for (const object of culled) object.frustumCulled = true;
}

/** Draws all that is visible in one go, seen or not from there, with its shadows. */
export function drawWhole(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera) {
  const culled: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (object.frustumCulled) culled.push(object);
    object.frustumCulled = false;
  });
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, eye);
  for (const object of culled) object.frustumCulled = true;
}
