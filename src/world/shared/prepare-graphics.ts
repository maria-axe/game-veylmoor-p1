import * as THREE from 'three';
import { wait } from '../../core/let-page-in';

/** A mark in the work of the graphics card: tells whether it has got there, without holding the page up. */
function mark(renderer: THREE.WebGLRenderer) {
  const context = renderer.getContext() as WebGL2RenderingContext;
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  context.flush();
  let isThere = !fence;
  return () => {
    if (isThere || context.getSyncParameter(fence!, context.SYNC_STATUS) !== context.SIGNALED) return isThere;
    context.deleteSync(fence);
    return (isThere = true);
  };
}

/** Longer than this no mark is waited for, in milliseconds. */
const PATIENCE = 30000;

async function reached(isThere: () => boolean) {
  const start = performance.now();
  while (!isThere() && performance.now() - start < PATIENCE) await wait(4);
}

/** Sends the pictures to the graphics card a few at a time, so the screen keeps moving. tell: gets how much of it is done, from 0 to 1. */
export async function uploadTextures(renderer: THREE.WebGLRenderer, scene: THREE.Scene, isHurried: () => boolean, tell: (share: number) => void) {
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
    count++;
    if (!isHurried()) await breathe(renderer);
    else if (count % 8 === 0) await reached(mark(renderer));
    tell(count / textures.size);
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

/** Seconds between one shader and the next, in which the film shows some pictures. */
const REST = 0.05;

/**
 * Waits for the shaders after the first so many. Graphics cards that compile on the side are only asked now and then whether
 * they have done: to wait for all they were given (breathe) would stop the film for as long.
 */
async function compiled(renderer: THREE.WebGLRenderer, from: number) {
  const context = renderer.getContext();
  if (!context.getExtension('KHR_parallel_shader_compile')) return void (await breathe(renderer));
  const fresh = renderer.info.programs!.slice(from) as unknown as { isReady(): boolean }[];
  const start = performance.now();
  context.flush();
  while (!fresh.every((program) => program.isReady()) && performance.now() - start < 3000) await wait(8);
  await wait(REST * 1000);
}

/**
 * Works out how these pictures look in rougher and rougher metal. three.js does so when it first meets one, and then waits for all
 * that the graphics card still has to do: call before it is given any shaders.
 */
export function prepareReflections(renderer: THREE.WebGLRenderer, pictures: THREE.Texture[]) {
  const eye = new THREE.PerspectiveCamera();
  for (const envMap of pictures) {
    renderer.compile(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ envMap })), eye);
  }
}

/**
 * How many shaders the graphics card is given ahead when the player waits: many while the page is too busy to bring it more, and few after that.
 * With all of them at once it is done a little sooner, but shows nothing else meanwhile, and the bar stands still.
 */
const AHEAD = { busy: 16, free: 3 };

/**
 * Has the shaders compiled without drawing, material by material, each finished before the next is asked for: all at
 * once they keep the graphics card from anything else for up to half a minute. Once isHurried says so it always has some to go on with. Mirrors and the film use those of the screen (reflection.ts, lens.ts).
 * The card does it by itself, one after the other: begun while the page is still busy with the models, it costs no time.
 * tell: gets how much of it is done, from 0 to 1.
 */
export function createShaderCompiler(renderer: THREE.WebGLRenderer, scene: THREE.Scene, isHurried: () => boolean, tell: (share: number) => void) {
  const eye = new THREE.PerspectiveCamera();
  /** What has been sent, and as it was then. */
  const sent = new Map<THREE.Material, number>();
  let marks: (() => boolean)[] = [];
  let turn = Promise.resolve();
  let done = 0;
  const reach = (share: number) => tell((done = Math.max(done, share)));

  /** upTo: how much of the whole is done after this. */
  async function send(upTo: number, ahead: number) {
    const users = new Map<THREE.Material, THREE.Object3D[]>();
    scene.traverse((object) => {
      for (const material of [(object as THREE.Mesh).material ?? []].flat()) {
        if (sent.get(material) === material.version) continue;
        if (users.has(material)) users.get(material)!.push(object);
        else users.set(material, [object]);
      }
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const left = [...users];
    const from = done;
    while (left.length) {
      const some = left.splice(0, 1);
      const before = renderer.info.programs?.length ?? 0;
      renderer.compile(new Part(some.flatMap(([, things]) => things)), eye, scene);
      for (const [material] of some) sent.set(material, material.version);
      if (renderer.info.programs!.length === before) continue;
      if (isHurried()) {
        marks.push(mark(renderer));
        if (marks.length > ahead) await reached(marks.shift()!);
      } else await compiled(renderer, before);
      reach(from + (upTo - from) * (1 - (left.length + marks.length) / (users.size + ahead)));
    }
  }

  return {
    /** Sends off what is new in the scene; asked for again, it waits its turn. */
    send: (upTo: number, ahead: keyof typeof AHEAD) => (turn = turn.then(() => send(upTo, AHEAD[ahead]))),
    /** Waits for all that was sent. */
    async finish() {
      await turn;
      const from = done;
      const all = marks.length;
      for (const [i, isThere] of marks.entries()) {
        await reached(isThere);
        reach(from + ((1 - from) * (i + 1)) / all);
      }
      marks = [];
      reach(1);
    },
  };
}

/** The layer of what is drawn in the part at hand. */
const PART = 7;
/** How long a part should keep the graphics card busy, in milliseconds: about half a picture of a film, or more while the player waits and only the bar moves. */
const PART_TIME = 9;
const HURRIED_PART_TIME = 60;

/** Waits for the graphics card to finish what it was given, and then as long again, so that it gets to the rest of the page. Tells how long it took, in milliseconds. */
export async function breathe(renderer: THREE.WebGLRenderer) {
  const start = performance.now();
  const isThere = mark(renderer);
  while (!isThere() && performance.now() - start < 3000) await wait(2);
  const took = performance.now() - start;
  await wait(Math.min(200, took));
  return took;
}

/**
 * Draws all that is visible once, seen or not from there, which sends every shape to the graphics
 * card and has it finish the shaders. A few things at a time, as in one go it stops the whole page for seconds.
 * tell: gets how much of it is done, from 0 to 1.
 */
export async function drawByParts(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Camera, isHurried: () => boolean, tell: (share: number) => void) {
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
  for (let i = 0; i < things.length; ) {
    const part = things.slice(i, i + size);
    i += size;
    for (const object of part) object.layers.enable(PART);
    renderer.render(scene, eye);
    for (const object of part) object.layers.disable(PART);
    const start = performance.now();
    if (isHurried()) await reached(mark(renderer));
    else await breathe(renderer);
    const took = performance.now() - start;
    // breathing takes as long again
    const aim = isHurried() ? HURRIED_PART_TIME : PART_TIME * 2;
    size = Math.max(2, Math.min(400, Math.round(size * (took < aim ? 1.6 : took > aim * 2 ? 0.5 : 1))));
    tell(Math.min(1, i / things.length));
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
