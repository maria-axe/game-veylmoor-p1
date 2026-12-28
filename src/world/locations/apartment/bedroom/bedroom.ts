import { createSeat } from '../../../props/seat';
import * as THREE from 'three';
import { shadeCorners } from '../../../shared/contact';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCeilingLamp } from '../../../props/ceiling-lamp';
import { LightSwitch } from '../../../props/light-switch';
import { createPaintedCanvas } from '../../../props/painting';
import { WallMirror } from '../../../props/wall-mirror';
import { createCarpet, createSketch } from '../../../shared/art';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { BedroomDoor } from './bedroom-door';
import { createBedroomWindow } from './bedroom-window';
import { ComputerDesk, DESK_TOP } from './computer-desk';
import { GamingChair } from './gaming-chair';
import { OilLamp } from './oil-lamp';

/** Carol's bedroom: x from -2.6 to 2.6, z from -2.5 to 2.8. The door is at x = 0.6. */
export class Bedroom extends Location {
  private door: BedroomDoor;
  private mirror: WallMirror;

  constructor(builder: Builder) {
    super(builder);
    this.buildShell();
    this.buildBed();
    this.buildShelves();
    const computer = new ComputerDesk(builder);
    new GamingChair(builder, 1.1, 1.8, -0.25);
    this.buildDeskThings();
    this.buildDresser();
    this.mirror = this.buildMirror();
    this.buildDecoration();
    createBedroomWindow(builder);
    this.door = new BedroomDoor(builder);
    const lamp = new OilLamp(builder);

    const deskLight = new THREE.PointLight(0xffc880, 1.2, 3);
    deskLight.position.set(2.1, 1.25, 1.45);
    builder.scene.add(deskLight);
    // the bedroom starts lit only by the lamps
    const ceiling = builder.lights.add(0xffe0b0, 4, 6, [-0.2, 2.4, 0]);
    const plafon = createCeilingLamp(builder, -0.2, 0);
    const lightSwitch = new LightSwitch(builder, [1.32, 1.2, -2.49], 0, [ceiling], [plafon], false);

    this.interactables.push(lamp, this.door, computer, lightSwitch);
    // the gaming chair, the armchair and the side of the bed
    this.interactables.push(createSeat(1.095, 0.43, 1.83, -0.25), createSeat(-2.02, 0.49, 2.32, Math.PI * 0.75), createSeat(-1.2, 0.43, 0.52, Math.PI));
  }

  /** Opens or shuts the door from afar. */
  setDoor(isOpen: boolean) {
    if (this.door.isOpenNow !== isOpen) this.door.use();
  }

  /** The leaf just so far open, silently: for the film. */
  poseDoor(angle: number) {
    this.door.pose(angle);
  }

  get isDoorOpen() {
    return this.door.isOpen;
  }

  override update(dt: number, viewer: THREE.Vector3) {
    this.mirror.visible = this.mirror.position.distanceToSquared(viewer) < 14;
    this.door.update(dt, viewer);
  }

  private buildShell() {
    const { builder } = this;
    const floor = createPhotoMaterial('floor', 3, 3, 0xb8a594);
    floor.roughness = 0.6;
    builder.floor(-2.6, 2.6, -2.5, 2.8, floor);
    builder.ceiling([5.2, 0.1, 5.3], [0, 2.75, 0.15]);
    builder.wall([5.2, 2.7, 0.2], [0, 1.35, 2.9]);
    shadeCorners(builder.scene, [-2.6, 2.6], [0, 2.7], [-2.5, 2.8]).userData.isStructure = true;
    builder.wall([0.2, 2.7, 5.3], [-2.7, 1.35, 0.15]);
    builder.wall([0.2, 2.7, 5.3], [2.7, 1.35, 0.15]);
    builder.wall([2.6, 2.7, 0.2], [-1.3, 1.35, -2.6]);
    builder.wall([1.4, 2.7, 0.2], [1.9, 1.35, -2.6]);
    builder.wall([1.2, 0.5, 0.2], [0.6, 2.45, -2.6]);
    // skirting and cornice
    for (const [x, z, w, d] of [[0, 2.78, 5.2, 0.04], [-2.58, 0.15, 0.04, 5.3], [2.58, 0.15, 0.04, 5.3], [-1.3, -2.48, 2.6, 0.04], [1.9, -2.48, 1.4, 0.04]]) {
      builder.box([w, 0.14, d], builder.trim, [x, 0.07, z]);
      builder.box([w, 0.08, d], builder.trim, [x, 2.66, z]);
    }
  }

  /** Bed, nightstand, alarm clock and picture frames. */
  private buildBed() {
    const { builder } = this;
    builder.place('GothicBed_01', { x: -1.55, z: 0.95, turn: Math.PI / 2, solid: true });
    builder.place('painted_wooden_nightstand', { x: -2.3, z: -0.35, turn: Math.PI / 2, solid: true });
    builder.place('alarm_clock_01', { x: -2.2, z: -0.22, y: 0.62, turn: Math.PI / 2 });
    builder.place('standing_picture_frame_01', { x: -2.42, z: -0.18, y: 0.62, turn: Math.PI / 2 });
    builder.place('hanging_picture_frame_01', { x: -2.58, z: 0.95, y: 1.45, turn: Math.PI / 2 });
    const lake = createPaintedCanvas('lake', 0.46, 0.7);
    builder.mesh(lake.geometry, lake.material, [-2.562, 1.87, 0.95]).rotation.y = Math.PI / 2;
  }

  /** Full bookshelves and the ukulele on the wall. */
  private buildShelves() {
    const { builder } = this;
    builder.placeOn(builder.place('wooden_bookshelf_worn', { x: -1.75, z: -2.2, solid: true }), (_, shelf) => {
      for (const [i, y] of builder.shelfHeights(shelf, -1.75, -2.15).entries()) {
        builder.bookRow(-1.75 + (i % 2 ? 0.12 : -0.08), y, -2.17, i % 2 ? 0.8 : 1, 0.3);
      }
    });
    builder.placeOn(builder.place('Shelf_01', { x: 1.95, z: -2.35, solid: true }), (_, shelf) => {
      for (const [i, y] of builder.shelfHeights(shelf, 1.95, -2.35).entries()) {
        if (i === 2) builder.place('book_encyclopedia_set_01', { x: 1.95, z: -2.36, y });
        else builder.bookRow(1.95 + (i % 2 ? -0.15 : 0.12), y, -2.36, 0.6, 0.27);
      }
    });
    builder.place('Ukulele_01', { x: -0.55, z: -2.44, y: 1.15, scale: 1.25 });
    builder.box([0.06, 0.04, 0.09], builder.brass, [-0.55, 1.83, -2.46]);
    builder.place('hanging_picture_frame_02', { x: -0.55, z: -2.48, y: 1.95, scale: 0.7 });
    const island = createPaintedCanvas('island', 0.43, 0.26);
    builder.mesh(island.geometry, island.material, [-0.55, 2.125, -2.462]);
  }

  private buildDeskThings() {
    const { builder } = this;
    const { random } = builder;
    const paper = createMaterial({ color: 0xbfb6a0, roughness: 1 });
    builder.place('desk_lamp_arm_01', { x: 2.33, z: 1.68, y: DESK_TOP, turn: Math.PI, scale: 0.7 });
    builder.place('book_encyclopedia_set_01', { x: 2.4, z: 0.85, y: DESK_TOP, turn: -Math.PI / 2, scale: 0.85 });
    builder.place('Camera_01', { x: 2.1, z: 0.75, y: DESK_TOP, turn: 0.6 });
    for (let i = 0; i < 7; i++) {
      builder.box([0.21, 0.002, 0.29], paper, [2.05 + random() * 0.2, DESK_TOP + 0.002 * (i + 1), 1.15 + random() * 0.3]).rotation.y = random() * 1.4;
    }
  }

  private buildDresser() {
    const { builder } = this;
    builder.placeOn(builder.place('GothicCommode_01', { x: 2.28, z: -1.2, turn: -Math.PI / 2, solid: true }), (top) => {
      builder.place('ceramic_vase_01', { x: 2.3, z: -1.65, y: top, scale: 0.8 });
      builder.place('brass_candleholders', { x: 2.33, z: -0.98, y: top, turn: -Math.PI / 2, scale: 0.42 });
    });
  }

  /** Full-length mirror between the dresser and the desk. */
  private buildMirror() {
    const { builder } = this;
    const mirror = new WallMirror(builder, {
      size: [0.72, 1.8], position: [2.555, 1.02, -0.16], turn: -Math.PI / 2, color: 0x8a8f94,
      resolution: { desktop: [640, 1600], touch: [256, 640] },
    });
    for (const z of [-0.55, 0.23]) builder.box([0.07, 1.92, 0.07], builder.trim, [2.56, 1.02, z]);
    for (const y of [0.09, 1.95]) builder.box([0.07, 0.08, 0.85], builder.trim, [2.56, y, -0.16]);
    return mirror;
  }

  /** Reading corner, plant, stacked books, her drawings of the cabin and the rug. */
  private buildDecoration() {
    const { builder } = this;
    const { random } = builder;
    builder.place('ArmChair_01', { x: -1.95, z: 2.25, turn: Math.PI * 0.75, solid: true });
    builder.place('potted_plant_02', { x: 0.1, z: 2.55, solid: true });
    for (const [x, z, count] of [[-1.1, 2.5, 7], [-0.82, 2.55, 4], [-2.35, -1.45, 9], [1.25, -2.25, 5]]) {
      let y = 0;
      for (let i = 0; i < count; i++) {
        const height = 0.03 + random() * 0.03;
        const shape = new RoundedBoxGeometry(0.2 + random() * 0.07, height, 0.15 + random() * 0.05, 2, 0.005);
        const book = builder.mesh(shape, builder.bookMaterials[Math.floor(random() * 8)], [x, y + height / 2, z]);
        book.rotation.y = (random() - 0.5) * 0.8;
        y += height;
      }
      builder.solid([0.28, y, 0.2], [x, y / 2, z]);
    }
    for (let i = 0; i < 9; i++) {
      const z = -1.9 + i * 0.17;
      const y = 1.3 + random() * 0.75;
      const sheet = builder.mesh(new THREE.PlaneGeometry(0.15, 0.2), createMaterial({ map: createSketch(i), roughness: 1 }), [-2.592, y, z]);
      sheet.rotation.set(0, Math.PI / 2, (random() - 0.5) * 0.3, 'YXZ');
      builder.mesh(new THREE.SphereGeometry(0.008, 8, 6), createMaterial({ color: 0x8a1a1a }), [-2.585, y + 0.085, z]);
    }
    builder.roundedBox([2.1, 0.02, 1.6], createMaterial({ map: createCarpet(), roughness: 1 }), [0.15, 0.008, 0.3], 0.008).castShadow = false;
  }
}
