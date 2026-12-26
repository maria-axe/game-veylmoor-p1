import { createSeat } from '../../../props/seat';
import { LightSwitch } from '../../../props/light-switch';
import { createPictureFrame } from '../../../props/picture-frame';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createPhotoMaterial } from '../../../shared/materials';
import { createCounter } from './counter';
import { createDiningTable } from './dining-table';
import { createFridge } from './fridge';

export class Kitchen extends Location {
  constructor(builder: Builder) {
    super(builder);
    this.buildShell();
    createCounter(builder);
    this.buildAppliances();
    createFridge(builder);
    createDiningTable(builder);
    this.interactables.push(createSeat(2.34, 0.45, -6.74, Math.PI / 2), createSeat(3.98, 0.45, -6.74, -Math.PI / 2));
    createPictureFrame(builder, [4.35, 1.6, -2.915], Math.PI, 0.45, 0.34, 'house');
    builder.place('modern_ceiling_lamp_01', { x: 3.4, z: -5, y: 2.2, scale: 0.55 });
    const light = builder.lights.add(0xffd9a0, 2.6, 5.5, [3.5, 2.35, -5]);
    this.interactables.push(new LightSwitch(builder, [2.008, 1.2, -5.65], Math.PI / 2, [light]));
  }

  private buildShell() {
    const { builder } = this;
    builder.shell(2, 5.4, -7.2, -2.9, createPhotoMaterial('kitchenfloor', 2, 2.5));
    builder.wall([0.2, 2.7, 4.5], [5.5, 1.35, -5.05]);
    builder.wall([3.5, 2.7, 0.2], [3.75, 1.35, -2.8]);
    builder.box([0.02, 1.1, 4.3], createPhotoMaterial('kitchentile', 2, 1.4, 0xc4bda8), [5.39, 1.45, -5.05]);
  }

  private buildAppliances() {
    const { builder } = this;
    builder.placeOn(builder.place('electric_stove', { x: 5.05, z: -3.45, turn: -Math.PI / 2, solid: true }), (top) => {
      builder.place('pot_enamel_01', { x: 5.05, z: -3.5, y: top - 0.02 });
    });
    builder.place('vintage_microwave', { x: 5.1, z: -4.2, y: 0.9, turn: -Math.PI / 2, scale: 0.55 });
    builder.place('vintage_electric_kettle', { x: 5.15, z: -5.75, y: 0.9 });
  }
}
