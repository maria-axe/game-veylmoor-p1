import { penOf } from '../../../../core/pen';
import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { mergeNearby, mergeStatic } from '../../../shared/merge-static';
import { CarolCar } from './carol-car';
import { CEILING, GATE_TOP, HALF } from './size';
import { parkVehicles } from './vehicles';

/** A lit green sign with the word on it. */
function createExitSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const draw = penOf(canvas);
  draw.fillStyle = '#0d6b3a';
  draw.fillRect(0, 0, 256, 96);
  draw.fillStyle = '#eafff2';
  draw.font = 'bold 70px sans-serif';
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  draw.fillText('EXIT', 128, 52);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map });
}

/** Only a few real lights exist at once: the concrete glows a little, so the far end is not black. */
function createConcrete(name: string, repeatX: number, repeatY: number, color: number) {
  const material = createPhotoMaterial(name, repeatX, repeatY, color);
  material.emissiveMap = material.map;
  material.emissive.set(color).multiplyScalar(0.16);
  return material;
}

/** Garage. The elevator door is at x = 10, z = doorZ. */
export class Garage extends Location {
  readonly carolCar: CarolCar;
  /** The rolling door to the street, and what stops at it while shut. */
  private shutter!: THREE.Group;
  private gate!: RAPIER.Collider;
  private isGateOpen = false;

  constructor(builder: Builder, private z: number) {
    super(builder);
    const before = new Set(builder.scene.children);
    this.buildStructure();
    this.paintSpaces();
    this.furnish();
    parkVehicles(builder, z);
    this.buildLights();
    mergeNearby(builder.scene, builder.scene.children.filter((object) => !before.has(object)), (box) => `${box.min.z > z + 15}`);
    // nose in, by the elevator, with room to open her door
    this.carolCar = new CarolCar(builder, 2.4, z + HALF - 2.55);
    this.interactables.push(...this.carolCar.interactables);
  }

  update(dt: number, viewer: THREE.Vector3) {
    this.carolCar.update(dt, viewer);
    // it rolls up by itself for whoever comes near, on foot or driving
    this.isGateOpen = Math.hypot(viewer.x + 8.2, viewer.z - this.z) < (this.isGateOpen ? 7.5 : 6.5);
    this.shutter.scale.y = THREE.MathUtils.damp(this.shutter.scale.y, this.isGateOpen ? 0.05 : 1, 3, dt);
    this.gate.setEnabled(this.shutter.scale.y > 0.2);
  }

  private buildStructure() {
    const { builder, z } = this;
    const wall = createConcrete('concrete', 6, 1, 0xb4b2ac);
    const sideWall = createConcrete('concrete', 3, 1, 0xb4b2ac);
    const pillar = createConcrete('concrete', 0.3, 1.5, 0xc4c2bc);
    const yellow = createMaterial({ color: 0xb8901c, roughness: 0.7 });
    const black = createMaterial({ color: 0x151515, roughness: 0.7 });
    // a little gloss, so the tubes show on the floor
    const floor = createConcrete('garagefloor', 6, 8, 0xc8c8c8);
    floor.roughness = 0.55;
    builder.floor(-8, 10, z - HALF, z + HALF, floor);
    builder.box([18, 0.1, HALF * 2], createConcrete('concrete', 6, 8, 0x8a8884), [1, CEILING + 0.05, z]).castShadow = false;
    const up = (width: number, depth: number, x: number, at: number, material: THREE.Material) => builder.wall([width, CEILING, depth], [x, CEILING / 2, at], material);
    for (const side of [-1, 1]) {
      up(18, 0.2, 1, z + side * (HALF + 0.1), wall);
      // beside the way out, and beside the lift
      up(0.2, HALF - 1.9, -8.1, z + (side * (HALF + 1.9)) / 2, sideWall);
      up(0.2, HALF - 1.4, 10.1, z + (side * (HALF + 1.4)) / 2, sideWall);
    }
    builder.box([0.2, CEILING - 2.7, 2.8], sideWall, [10.1, (CEILING + 2.7) / 2, z]);
    // the slits above the panels beside the lift's frame
    for (const side of [-1.18, 1.18]) builder.box([0.2, 0.45, 0.46], sideWall, [10.14, 2.5, z + side]);
    builder.box([0.2, CEILING - GATE_TOP, 3.8], sideWall, [-8.1, (CEILING + GATE_TOP) / 2, z]);
    // the rolling door to the street, in a striped frame
    const gate = createMaterial({ color: 0x6b7076, metalness: 0.6, roughness: 0.45 });
    this.shutter = builder.group([-8.1, GATE_TOP - 0.15, z]);
    for (let y = 0.07; y < GATE_TOP - 0.17; y += 0.12) builder.box([0.04, 0.11, 3.7], gate, [0, y - GATE_TOP + 0.15, 0], this.shutter);
    // its slats rise and fall as one
    mergeStatic(this.shutter);
    this.gate = builder.solid([0.2, GATE_TOP - 0.15, 3.8], [-8.1, (GATE_TOP - 0.15) / 2, z]);
    builder.walls.add(this.gate.handle);
    builder.box([0.2, 0.2, 3.8], gate, [-7.92, GATE_TOP - 0.1, z]);
    for (const side of [-1.88, 1.88]) {
      for (let i = 0; i < 22; i++) builder.box([0.08, 0.2, 0.16], i % 2 ? black : yellow, [-7.96, 0.1 + i * 0.2, z + side]);
    }
    // beams and pipes under the ceiling
    const beam = createConcrete('concrete', 0.3, 8, 0x9a9893);
    for (const x of [-4.6, 1, 5.4]) builder.box([0.35, 0.22, HALF * 2], beam, [x, CEILING - 0.11, z]).castShadow = false;
    const red = createMaterial({ color: 0x8c1d16, metalness: 0.3, roughness: 0.5 });
    const steel = createMaterial({ color: 0x8b8f94, metalness: 0.8, roughness: 0.4 });
    for (const [offset, radius, material] of [[0.5 - HALF, 0.07, red], [0.8 - HALF, 0.045, steel], [HALF - 0.6, 0.09, steel]] as const) {
      builder.cylinder(radius, radius, 18, material, [1, CEILING - 0.3, z + offset]).rotation.z = Math.PI / 2;
    }
    // pillars with a striped foot, between the spaces so the aisle is free to drive
    for (const x of [-4.6, 1, 5.4]) {
      for (const pz of [z - HALF + 1.8, z + HALF - 1.8]) {
        // none beside her space, where it would catch the car on the way out
        if (x === 1 && pz > z) continue;
        up(0.35, 0.35, x, pz, pillar);
        for (let i = 0; i < 5; i++) builder.box([0.37, 0.16, 0.37], i % 2 ? black : yellow, [x, 0.08 + i * 0.16, pz]);
      }
    }
  }

  private paintSpaces() {
    const { builder, z } = this;
    const paint = createMaterial({ color: 0xbdb8a4, roughness: 0.7 });
    const stop = createMaterial({ color: 0x8f8c84, roughness: 0.9 });
    for (const side of [-1, 1]) {
      for (let x = -7.4; x <= 4; x += 2.8) builder.box([0.09, 0.006, 4.6], paint, [x, 0.004, z + side * (HALF - 2.35)]);
      for (let x = -6; x <= 2.4; x += 2.8) builder.roundedBox([1.6, 0.11, 0.16], stop, [x, 0.055, z + side * (HALF - 0.2)], 0.03);
    }
    // the walkway from the elevator
    for (let x = 6.4; x < 9.6; x += 0.7) builder.box([0.4, 0.006, 1.6], stop, [x, 0.004, z]);
  }

  /** The corners by the elevator are used for keeping things. */
  private furnish() {
    const { builder, z } = this;
    for (const x of [7, 8.1]) builder.place('worn_metal_rack', { x, z: z - HALF + 0.35, solid: true });
    // boxes on the shelves, not too tidy
    for (const [x, y, turn] of [[6.82, 0.43, 0.1], [7.25, 0.43, -0.15], [7.0, 0.92, 0.3], [8.0, 0.92, -0.05], [8.28, 1.41, 0.2], [7.9, 0.03, 0]]) {
      builder.place('cardboard_box_01', { x, y, z: z - HALF + 0.35, turn });
    }
    builder.place('metal_tool_chest', { x: 9.3, z: z - HALF + 0.35, solid: true });
    for (const [x, at] of [[9.4, 6.5], [8.7, 6.6], [9.45, 5.8]]) builder.place('Barrel_01', { x, z: z + at + HALF - 7, solid: true });
    for (const x of [6.6, 7.3]) builder.place('old_tyre', { x, z: z + HALF - 0.2 });
  }

  private buildLights() {
    const { builder, z } = this;
    const tube = createMaterial({ color: 0xe8f0ff, emissive: 0xdce8ff, emissiveIntensity: 1.8 });
    const housing = createMaterial({ color: 0x9a9da2, metalness: 0.5, roughness: 0.5 });
    // down the aisle, then over each row of cars
    const tubes = [[-5.9, 0], [-1.8, 0], [3, 0], [7.5, 0], ...[-4.6, 1, 5.4].flatMap((x) => [[x - 1.4, 2.4 - HALF], [x - 1.4, HALF - 2.4]])];
    for (const [x, offset] of tubes) {
      builder.box([1.28, 0.06, 0.24], housing, [x, CEILING - 0.08, z + offset]).castShadow = false;
      for (const side of [-0.06, 0.06]) builder.box([1.2, 0.035, 0.05], tube, [x, CEILING - 0.125, z + offset + side]).castShadow = false;
      builder.lights.add(0xd0dcff, 10, 14, [x, CEILING - 0.4, z + offset]);
    }
    // the way out
    builder.mesh(new THREE.PlaneGeometry(0.6, 0.22), createExitSign(), [-7.98, 2.3, z + 2.4]).rotation.y = Math.PI / 2;
  }
}
