import * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import { isTouchDevice } from '../../../../core/settings';
import type { Builder } from '../../../shared/builder';

/** The oil lamp on the nightstand. */
export class OilLamp implements Interactable {
  readonly position = new THREE.Vector3(-2.3, 0.9, -0.35);
  private light = new THREE.PointLight(0xffa548, 0, 9);
  private flame: THREE.Mesh;
  private isLit = false;

  constructor(builder: Builder) {
    builder.place('vintage_oil_lamp', { x: -2.38, z: -0.46, y: 0.62, scale: 0.62 });
    this.light.position.set(-2.15, 1.25, -0.4);
    // its shadow redraws the room six times per frame: not on touch devices
    this.light.castShadow = !isTouchDevice();
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.bias = -0.004;
    // unlit, it casts nothing: its shadow is drawn once, to exist, and again when lit
    this.light.shadow.autoUpdate = false;
    this.light.shadow.needsUpdate = true;
    builder.scene.add(this.light);
    this.flame = builder.mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc060 }), [-2.38, 0.9, -0.46]);
    this.flame.scale.y = 1.8;
    this.flame.visible = false;
    this.flame.userData.isDynamic = true;
  }

  prompt() {
    return this.isLit ? 'Apagar lamparina' : 'Acender lamparina';
  }

  use() {
    this.isLit = !this.isLit;
    this.light.intensity = this.isLit ? 8 : 0;
    this.light.shadow.autoUpdate = this.isLit;
    this.light.shadow.needsUpdate = true;
    this.flame.visible = this.isLit;
  }
}
