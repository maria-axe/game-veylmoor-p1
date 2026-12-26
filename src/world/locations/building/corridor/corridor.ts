import * as THREE from 'three';
import { Sign } from '../../../props/sign';
import type { Builder, Vec3 } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { ApartmentDoor } from './apartment-door';
import { FrontDoor } from './front-door';

const HOME_FLOOR = 7;

/**
 * Building corridor (z from -14.4 to -12.4). The seven floors share this one corridor:
 * changing floors changes the numbers and locks Carol's door.
 */
export class Corridor extends Location {
  private frontDoor: FrontDoor;
  private doors: ApartmentDoor[] = [];
  private floorSign: Sign;

  constructor(builder: Builder) {
    super(builder);
    this.buildShell();
    this.buildDoors();
    this.frontDoor = new FrontDoor(builder);
    this.floorSign = this.buildDetails();
    this.interactables.push(this.frontDoor);
    this.showFloor(String(HOME_FLOOR));
  }

  /** Floor is "1" to "7"; "G" and "L" leave the numbers as they were. */
  showFloor(floor: string) {
    const number = Number(floor);
    if (!number) return this.frontDoor.setHome(false);
    this.doors.forEach((door) => door.showFloor(number));
    this.floorSign.write(`${floor}º`);
    this.frontDoor.showFloor(number, number === HOME_FLOOR);
  }

  override update(dt: number, viewer: THREE.Vector3) {
    this.frontDoor.update(dt, viewer);
  }

  private buildShell() {
    const { builder } = this;
    const upper = createPhotoMaterial('plaster', 1, 1, 0xb3a688);
    const lower = createPhotoMaterial('plaster', 1, 1, 0x3f5a4c);
    /** The plaster keeps its size however long the wall. */
    const plaster = (size: Vec3, material: THREE.Material, position: Vec3) => {
      const { uv } = builder.box(size, material, position).geometry.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size[0]) / 2, (uv.getY(i) * size[1]) / 2);
    };
    /** Green dado, rail and light wall along a stretch. */
    const finish = (x0: number, x1: number, z: number) => {
      const size = x1 - x0;
      const x = (x0 + x1) / 2;
      plaster([size, 1, 0.02], lower, [x, 0.5, z]);
      builder.box([size, 0.06, 0.04], builder.trim, [x, 1.03, z]);
      plaster([size, 1.64, 0.02], upper, [x, 1.88, z]);
    };
    builder.shell(-8, 10, -14.4, -12.4, createPhotoMaterial('kitchenfloor', 9, 1, 0x9a8f80));
    builder.wall([18.4, 2.7, 0.2], [1, 1.35, -14.5]);
    finish(-8, 10, -14.39);
    // apartment side: from x -3.2 to 5.6 the wall is the living room's own
    builder.wall([4.8, 2.7, 0.2], [-5.6, 1.35, -12.3]);
    builder.wall([4.4, 2.7, 0.2], [7.8, 1.35, -12.3]);
    finish(-8, 2.7, -12.41);
    finish(3.7, 10, -12.41);
    plaster([1, 0.5, 0.02], upper, [3.2, 2.45, -12.41]);
    builder.wall([0.2, 2.7, 2.2], [-8.1, 1.35, -13.4]);
  }

  private buildDoors() {
    const { builder } = this;
    const wood = ApartmentDoor.createWood();
    const doors: [x: number, z: number, turn: number, number?: number][] = [
      [-5.6, -12.45, Math.PI, 1], [-1, -12.45, Math.PI, 2], [7.6, -12.45, Math.PI, 3],
      [-3.4, -14.36, 0, 5], [1, -14.36, 0, 6], [5.4, -14.36, 0, 7],
      [-7.96, -13.4, Math.PI / 2], // stairs
    ];
    this.doors = doors.map(([x, z, turn, number]) => new ApartmentDoor(builder, wood, x, z, turn, number));
    new Sign(builder, 0.5, 0.12, [-7.9, 2.4, -13.4], Math.PI / 2).write('ESCADA', '#9fd0a0');
  }

  /** Ceiling lamps, extinguisher and the floor sign, which is returned. */
  private buildDetails() {
    const { builder } = this;
    const glass = createMaterial({ color: 0xcfc8b8, emissive: 0xffe2b8, emissiveIntensity: 0.8 });
    for (const x of [-5.5, -1.3, 3.2, 7.7]) {
      builder.cylinder(0.14, 0.17, 0.06, glass, [x, 2.66, -13.4]).castShadow = false;
      builder.lights.add(0xffd9a8, 2, 5.5, [x, 2.4, -13.4]);
    }
    builder.cylinder(0.08, 0.08, 0.42, createMaterial({ color: 0x8a1c1c, roughness: 0.4 }), [8.9, 0.75, -14.29]);
    builder.cylinder(0.02, 0.03, 0.08, builder.steel, [8.9, 1, -14.29]);
    return new Sign(builder, 0.4, 0.3, [8.3, 1.75, -14.375], 0);
  }
}
