import * as THREE from 'three';
import { createCeilingLamp } from '../../../props/ceiling-lamp';
import { LightSwitch } from '../../../props/light-switch';
import type { WallMirror } from '../../../props/wall-mirror';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { createBathtub } from './bathtub';
import { createToilet } from './toilet';
import { createWashbasin } from './washbasin';

export class Bathroom extends Location {
  private mirror: WallMirror;

  constructor(builder: Builder) {
    super(builder);
    const white = createMaterial({ color: 0xd9d6cf, roughness: 0.25 });
    this.buildShell();
    createBathtub(builder, white);
    createToilet(builder, white);
    this.mirror = createWashbasin(builder, white);
    this.buildDetails();
    const light = builder.lights.add(0xbfe0d8, 1.8, 4, [-2, 2.4, -4]);
    const plafon = createCeilingLamp(builder, -2, -4);
    // the only switch is inside
    this.interactables.push(new LightSwitch(builder, [-0.627, 1.2, -4.8], -Math.PI / 2, [light], [plafon], false));
  }

  override update(_dt: number, viewer: THREE.Vector3) {
    // the mirror draws the house again: only when she is in here
    this.mirror.visible = viewer.x < 0.2 && viewer.z > -5.7 && viewer.z < -2.8;
  }

  private buildShell() {
    const { builder } = this;
    builder.shell(-3.4, -0.6, -5.6, -2.9, createPhotoMaterial('bathfloor', 2, 2));
    const tile = (u: number) => createPhotoMaterial('kitchentile', u * 1.5, 2.5, 0x93b0ab);
    builder.wall([0.2, 2.7, 3], [-3.5, 1.35, -4.25], tile(2));
    builder.wall([2.9, 2.7, 0.2], [-2.05, 1.35, -5.7], tile(2));
    builder.wall([2.9, 2.7, 0.2], [-2.05, 1.35, -2.8], tile(2));
    // tiles on the inner side of the hallway wall
    builder.box([0.02, 2.7, 1], tile(0.7), [-0.61, 1.35, -5.1]);
    builder.box([0.02, 2.7, 0.7], tile(0.5), [-0.61, 1.35, -3.25]);
  }

  private buildDetails() {
    const { builder } = this;
    builder.cylinder(0.01, 0.01, 0.5, builder.steel, [-0.66, 1.3, -3.25]).rotation.x = Math.PI / 2;
    builder.roundedBox([0.03, 0.55, 0.36], createMaterial({ color: 0x6b1f24, roughness: 1 }), [-0.67, 1.04, -3.25], 0.01);
    builder.place('wicker_basket_01', { x: -0.85, z: -5.35, scale: 1.2, solid: true });
    builder.roundedBox([0.7, 0.02, 0.45], createMaterial({ color: 0x3f4a47, roughness: 1 }), [-2.6, 0.012, -4.1], 0.008);
  }
}
