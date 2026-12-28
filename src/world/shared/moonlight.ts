import * as THREE from 'three';
import { isTouchDevice } from '../../core/settings';
import { castsForMoon, drawInTurn, throwShadows } from './shadows';

/** Where the moon stands over the woods: the same spot as in their sky. */
export const WOODS_MOON = new THREE.Vector3(-1, 0.55, -0.22).normalize();
/** How far off the lamp is held out there, how far about her it reaches, and how bright it is, by the house and out on the road. */
const FAR = 95;
const ABOUT = 48;
const [BY_HOUSE, ON_ROAD] = [0.9, 0.9];

/**
 * The light of the moon, one lamp for every place, as each lamp there is costs everywhere: in at the window of her
 * bedroom, or over the woods, going along with her.
 */
export class Moonlight {
  private light = new THREE.SpotLight(0x8aa4e0, 22, 9, 0.65, 0.6);
  private isOut = false;

  constructor(scene: THREE.Scene) {
    const { light } = this;
    if (isTouchDevice()) {
      light.castShadow = true;
      light.shadow.mapSize.set(512, 512);
      light.shadow.bias = -0.002;
    } else throwShadows(light, 2048, { bias: -0.0012, near: 0.5 });
    this.shineIn();
    scene.add(light, light.target);
  }

  /** viewer: where she is; isOut: in the woods by night; shade: how much of it the trees keep off, from 0 to 1. On phones it stays at her window. */
  update(viewer: THREE.Vector3, isOut: boolean, isDream: boolean, shade: number) {
    const { light } = this;
    if (isTouchDevice()) return;
    if (isOut !== this.isOut) {
      this.isOut = isOut;
      if (isOut) this.shineOver();
      else this.shineIn();
    }
    if (isOut) {
      light.intensity = isDream ? 0 : THREE.MathUtils.lerp(ON_ROAD, BY_HOUSE, Math.min(1, shade / 0.45));
      light.target.position.copy(viewer);
      light.position.copy(viewer).addScaledVector(WOODS_MOON, FAR);
      light.target.updateMatrixWorld();
    }
    // nobody sees her window from the garage or the street
    if (light.intensity > 0 && (isOut || viewer.z > -20)) drawInTurn(light);
  }

  private shineIn() {
    const { light } = this;
    Object.assign(light, { intensity: 22, distance: 9, angle: 0.65, penumbra: 0.6, decay: 2 });
    light.position.set(2.45, 2.2, 1.2);
    light.target.position.set(0, 0, 0.2);
    light.target.updateMatrixWorld();
    castsForMoon(light, false);
  }

  private shineOver() {
    const { light } = this;
    Object.assign(light, { distance: 0, angle: Math.atan(ABOUT / FAR), penumbra: 1, decay: 0 });
    castsForMoon(light, true);
  }
}
