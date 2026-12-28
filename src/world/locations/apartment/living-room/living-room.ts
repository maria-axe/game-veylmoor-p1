import { createSeat } from '../../../props/seat';
import * as THREE from 'three';
import { LightSwitch } from '../../../props/light-switch';
import { createPictureFrame } from '../../../props/picture-frame';
import { createPleatedCurtain } from '../../../props/pleated-curtain';
import { createWindowSky } from '../../../props/window-sky';
import { createCarpet } from '../../../shared/art';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { Television } from './television';

/** Sofa, TV, window and the wall with the front door. */
export class LivingRoom extends Location {
  readonly television: Television;

  constructor(builder: Builder) {
    super(builder);
    this.buildShell();
    this.buildSeating();
    this.television = new Television(builder);
    this.buildFurniture();
    this.buildPictures();
    this.buildWindow();
    const lightSwitch = this.buildLights();
    this.interactables.push(lightSwitch, this.television);
    // the sofa, facing the TV, and the armchair
    this.interactables.push(createSeat(0.2, 0.52, -9.355, Math.PI), createSeat(1.2, 0.52, -9.28, Math.PI), createSeat(-1.79, 0.49, -10.55, Math.PI / 2 + 0.3));
  }

  override update(dt: number) {
    this.television.update(dt);
  }

  private buildShell() {
    const { builder } = this;
    builder.shell(-3, 5.4, -12.2, -7.4, createPhotoMaterial('floor', 4, 2.4, 0xa89080));
    builder.wall([2.7, 2.7, 0.2], [-1.75, 1.35, -7.3]);
    builder.wall([3.7, 2.7, 0.2], [3.65, 1.35, -7.3]);
    builder.wall([2.2, 0.35, 0.2], [0.7, 2.52, -7.3]);
    builder.wall([0.2, 2.7, 5.1], [-3.1, 1.35, -9.8]);
    builder.wall([0.2, 2.7, 5.1], [5.5, 1.35, -9.8]);
    // far wall, with the opening of the front door
    builder.wall([5.9, 2.7, 0.2], [-0.25, 1.35, -12.3]);
    builder.wall([1.9, 2.7, 0.2], [4.65, 1.35, -12.3]);
    builder.wall([1, 0.45, 0.2], [3.2, 2.475, -12.3]);
    builder.skirting(-3, -2.97, -12.2, -7.4);
    builder.skirting(5.37, 5.4, -12.2, -7.4);
    builder.skirting(-3, 2.65, -12.2, -12.17);
    builder.skirting(3.75, 5.4, -12.2, -12.17);
  }

  private buildSeating() {
    const { builder } = this;
    builder.roundedBox([3, 0.02, 2.4], createMaterial({ map: createCarpet(), roughness: 1 }), [0.7, 0.01, -10.6], 0.008).castShadow = false;
    builder.place('sofa_03', { x: 0.7, z: -9.2, turn: Math.PI, solid: true });
    builder.place('throw_pillows_01', { x: 0.2, z: -9.15, y: 0.5, turn: Math.PI, scale: 0.8 });
    builder.placeOn(builder.place('gothic_coffee_table', { x: 0.7, z: -10.62, scale: 0.48, solid: true }), (top) => {
      builder.place('wooden_bowl_01', { x: 0.5, z: -10.6, y: top, scale: 0.7 });
      builder.place('book_encyclopedia_set_01', { x: 0.95, z: -10.5, y: top, turn: 0.5, scale: 0.6 });
    });
    builder.place('ArmChair_01', { x: -1.7, z: -10.6, turn: Math.PI / 2 + 0.3, solid: true });
  }

  private buildFurniture() {
    const { builder } = this;
    builder.place('vintage_grandfather_clock_01', { x: -2.7, z: -11.6, turn: Math.PI / 4, solid: true });
    builder.place('potted_plant_02', { x: 4.9, z: -11.7, solid: true });
    builder.placeOn(builder.place('wooden_bookshelf_worn', { x: -2.75, z: -8.6, turn: Math.PI / 2, solid: true }), (_, shelf) => {
      for (const y of builder.shelfHeights(shelf, -2.7, -8.6)) builder.bookRow(-2.73, y, -8.6, 0.8, 0.28, Math.PI / 2);
    });
    builder.placeOn(builder.place('ClassicConsole_01', { x: 5.1, z: -8.2, turn: -Math.PI / 2, solid: true }), (top) => {
      builder.place('standing_picture_frame_01', { x: 5.15, z: -7.8, y: top, turn: -Math.PI / 2 });
      builder.place('brass_candleholders', { x: 5.1, z: -8.5, y: top, turn: Math.PI / 2, scale: 0.4 });
    });
  }

  private buildPictures() {
    const { builder } = this;
    createPictureFrame(builder, [-1.1, 1.65, -12.185], 0, 0.7, 0.5, 'house');
    createPictureFrame(builder, [2.0, 1.55, -12.185], 0, 0.45, 0.65, 'lane');
    createPictureFrame(builder, [-2.985, 1.6, -10.4], Math.PI / 2, 0.9, 0.6, 'abbey');
    createPictureFrame(builder, [4.5, 1.65, -7.415], Math.PI, 0.6, 0.45, 'moongazers');
    createPictureFrame(builder, [-1.7, 1.55, -7.415], Math.PI, 0.45, 0.6, 'lake');
  }

  /** The same city, seen from the living room. */
  private buildWindow() {
    const { builder } = this;
    createWindowSky(builder, [5.395, 1.6, -10]);
    for (const y of [0.98, 1.6, 2.22]) builder.box([0.08, 0.06, 1.2], builder.trim, [5.37, y, -10]);
    for (const z of [-10.58, -10, -9.42]) builder.box([0.08, 1.3, 0.05], builder.trim, [5.37, 1.6, z]);
    const fabric = createPhotoMaterial('wool', 2, 3, 0x2f4a4a);
    fabric.side = THREE.DoubleSide;
    for (const z of [-10.8, -9.2]) {
      createPleatedCurtain(builder, fabric, [5.27, 1.42, z], { width: 0.45, height: 2, folds: 60, depth: 0.035 }).rotation.y = -Math.PI / 2;
    }
    builder.cylinder(0.015, 0.015, 2.2, builder.brass, [5.27, 2.45, -10]).rotation.x = Math.PI / 2;
    builder.lights.add(0x6f86b8, 1.6, 5, [4.8, 1.8, -10]).throwsShadows = false; // moonlight
  }

  /** Floor lamp beside the sofa and the switch. */
  private buildLights() {
    const { builder } = this;
    builder.cylinder(0.16, 0.18, 0.03, builder.brass, [2.5, 0.015, -9.2]);
    builder.cylinder(0.015, 0.015, 1.45, builder.brass, [2.5, 0.74, -9.2]);
    builder.solid([0.36, 1.4, 0.36], [2.5, 0.7, -9.2]);
    const shade = createMaterial({ color: 0x8a6a48, emissive: 0xffb060, emissiveIntensity: 0.6, side: THREE.DoubleSide });
    builder.mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.3, 24, 1, true), shade, [2.5, 1.55, -9.2]).castShadow = false;
    const light = builder.lights.add(0xffb060, 3, 6, [2.5, 1.5, -9.3]);
    return new LightSwitch(builder, [2.3, 1.2, -7.408], Math.PI, [light], [[shade, 0.6]]);
  }
}
