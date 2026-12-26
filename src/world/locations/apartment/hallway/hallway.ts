import { createPictureFrame } from '../../../props/picture-frame';
import { LightSwitch } from '../../../props/light-switch';
import { createCarpet } from '../../../shared/art';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';

/** The corridor inside the apartment: x from -0.4 to 1.8. Bathroom left, kitchen right. */
export class Hallway extends Location {
  constructor(builder: Builder) {
    super(builder);
    // the floor goes on under each doorway
    const boards = createPhotoMaterial('floor', 0.5, 0.5, 0xa89080);
    builder.threshold([0.2, 0.2, 1], [-0.5, -0.1, -4.1], boards);
    builder.threshold([0.2, 0.2, 1.4], [1.9, -0.1, -4.7], boards);
    builder.threshold([2.2, 0.2, 0.2], [0.7, -0.1, -7.3], boards);
    this.buildShell();
    this.buildDecoration();
    const light = builder.lights.add(0xffc58a, 2.2, 5, [0.7, 1.95, -5.2]);
    this.interactables.push(new LightSwitch(builder, [1.792, 1.2, -3.4], -Math.PI / 2, [light]));
  }

  private buildShell() {
    const { builder } = this;
    builder.shell(-0.4, 1.8, -7.2, -2.7, createPhotoMaterial('floor', 1.2, 2.4, 0xb8a594));
    builder.wall([0.2, 2.7, 2.6], [-0.5, 1.35, -5.9]);
    builder.wall([0.2, 2.7, 0.9], [-0.5, 1.35, -3.15]);
    builder.wall([0.2, 0.5, 1], [-0.5, 2.45, -4.1]); // lintel of the bathroom door
    builder.wall([0.2, 2.7, 1.8], [1.9, 1.35, -6.3]);
    builder.wall([0.2, 2.7, 1.3], [1.9, 1.35, -3.35]);
    builder.wall([0.2, 0.4, 1.4], [1.9, 2.5, -4.7]);
    builder.skirting(-0.4, -0.37, -7.2, -4.6);
    builder.skirting(1.77, 1.8, -7.2, -5.4);
    builder.skirting(1.77, 1.8, -4, -2.7);
    for (const z of [-4.62, -3.58]) builder.box([0.26, 2.24, 0.08], builder.trim, [-0.5, 1.12, z]);
    for (const z of [-5.42, -3.98]) builder.box([0.26, 2.34, 0.08], builder.trim, [1.9, 1.17, z]);
  }

  private buildDecoration() {
    const { builder } = this;
    builder.roundedBox([0.9, 0.015, 3.4], createMaterial({ map: createCarpet(), roughness: 1 }), [0.7, 0.008, -5], 0.005).castShadow = false;
    builder.placeOn(builder.place('ClassicConsole_01', { x: 1.6, z: -6.4, turn: -Math.PI / 2, scale: 0.85, solid: true }), (top) => {
      builder.place('potted_plant_04', { x: 1.6, z: -6.7, y: top });
      builder.place('wooden_bowl_01', { x: 1.58, z: -6.15, y: top, scale: 0.8 });
    });
    builder.place('rubber_boots', { x: -0.2, z: -6.6, turn: Math.PI / 2, scale: 0.75, solid: true });
    builder.place('wall_clock', { x: -0.37, z: -5.6, y: 1.75, turn: Math.PI / 2 });
    createPictureFrame(builder, [-0.385, 1.55, -6.5], Math.PI / 2, 0.4, 0.55, 'lane');
    createPictureFrame(builder, [1.785, 1.55, -3.3], -Math.PI / 2, 0.5, 0.36, 'island');
    createPictureFrame(builder, [1.785, 1.6, -6.4], -Math.PI / 2, 0.7, 0.5, 'moongazers');
    builder.place('modern_ceiling_lamp_01', { x: 0.7, z: -5.2, y: 2.05, scale: 0.7 });
  }
}
