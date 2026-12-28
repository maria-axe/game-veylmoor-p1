import * as THREE from 'three';
import { drawAsLight, takeForScreen } from './reflection';

/** Side of each of the six pictures; that of the picture all things share at first, so that no shader has to change. */
const SIZE = 256;
/** Metres she goes, or seconds that pass, before they are taken again. */
const [FAR_ENOUGH, LONG_ENOUGH] = [4, 5];
/** And never sooner than this, in seconds. */
const PAUSE = 1.6;
/** How far is seen in them, in metres. */
const REACH = 60;

/** Whether what stands round a thing shows in it: metal, glass and glaze. */
const isShiny = (material: THREE.MeshStandardMaterial) => material.metalness > 0.5 || material.roughness < 0.3;

/**
 * What metal and glass mirror: the place she is in, pictured from where she stands, and not a studio that is nowhere in
 * the game. One of the six ways is drawn in a frame, so that none takes long.
 */
export class Surroundings {
  private target = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType });
  private eye = new THREE.CubeCamera(0.15, REACH, this.target);
  private generator: THREE.PMREMGenerator;
  private picture: ReturnType<THREE.PMREMGenerator['fromCubemap']>;
  private taken = new THREE.Vector3(Infinity, 0, 0);
  private age = Infinity;
  /** The way to be drawn next; 6 to put them together; -1 while there is nothing to do. */
  private step = -1;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.generator = new THREE.PMREMGenerator(renderer);
    takeForScreen(this.target);
    this.picture = this.generator.fromCubemap(this.target.texture);
    this.eye.coordinateSystem = renderer.coordinateSystem;
    this.eye.updateCoordinateSystem();
  }

  /** Has all that shines mirror it. Call once everything has arrived. */
  adopt() {
    this.scene.traverse((object) => {
      for (const material of [(object as THREE.Mesh).material].flat() as THREE.MeshStandardMaterial[]) {
        if (!material?.isMeshStandardMaterial || !isShiny(material)) continue;
        if (material.envMap && material.envMap !== this.scene.environment) continue;
        material.envMap = this.picture.texture;
        material.envMapIntensity = 1;
      }
    });
  }

  /** Call before drawing. viewer: the middle of her body; hidden: what is not to be in it, being where it is taken from; cull: leaves out what a camera does not see. */
  update(dt: number, viewer: THREE.Vector3, hidden: (THREE.Object3D | undefined)[], cull: (camera: THREE.PerspectiveCamera) => void) {
    this.age += dt;
    if (this.step < 0) {
      if (this.age < PAUSE || (this.age < LONG_ENOUGH && this.taken.distanceTo(viewer) < FAR_ENOUGH)) return;
      this.taken.copy(viewer);
      this.age = 0;
      this.step = 0;
      this.eye.position.copy(viewer).setY(viewer.y + 0.5);
      this.eye.updateMatrixWorld(true);
    }
    if (this.step === 6) this.generator.fromCubemap(this.target.texture, this.picture as THREE.WebGLCubeRenderTarget);
    else this.take(this.eye.children[this.step] as THREE.PerspectiveCamera, hidden, cull);
    this.step = this.step === 6 ? -1 : this.step + 1;
  }

  private take(camera: THREE.PerspectiveCamera, hidden: (THREE.Object3D | undefined)[], cull: (camera: THREE.PerspectiveCamera) => void) {
    const { renderer, scene, target, step } = this;
    const shown = hidden.filter((object) => object?.visible) as THREE.Object3D[];
    for (const object of shown) object.visible = false;
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false;
    cull(camera);
    drawAsLight(renderer, scene, () => {
      renderer.setRenderTarget(target, step);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    });
    renderer.shadowMap.autoUpdate = autoUpdate;
    for (const object of shown) object.visible = true;
  }
}
