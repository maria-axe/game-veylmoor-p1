import * as THREE from 'three';
import { playSwitch } from '../../audio/sound-effects';
import type { Interactable } from '../../core/interaction';
import type { Builder, Vec3 } from '../shared/builder';
import type { LightSource } from '../shared/light-pool';
import { createMaterial } from '../shared/materials';

/** A glowing part of a lamp, and how bright it is when lit. */
export type Fixture = [material: THREE.MeshStandardMaterial, strength: number];

/** Wall switch that turns lights and their lamps on and off. */
export class LightSwitch implements Interactable {
  readonly position: THREE.Vector3;
  private key: THREE.Mesh;

  constructor(builder: Builder, position: Vec3, turn: number, private lights: LightSource[], private fixtures: Fixture[] = [], private isOn = true) {
    this.position = new THREE.Vector3(...position);
    const ivory = createMaterial({ color: 0xd8d0bc, roughness: 0.4, emissive: 0x2a2820 }); // findable in the dark
    const plate = builder.group(position, turn);
    builder.box([0.09, 0.13, 0.014], ivory, [0, 0, 0], plate);
    this.key = builder.box([0.035, 0.055, 0.014], ivory, [0, 0, 0.012], plate);
    this.key.userData.isDynamic = true;
    this.apply();
  }

  prompt() {
    return this.isOn ? 'Apagar a luz' : 'Acender a luz';
  }

  use() {
    this.isOn = !this.isOn;
    playSwitch(this.isOn);
    this.apply();
  }

  private apply() {
    this.key.rotation.x = this.isOn ? -0.22 : 0.22;
    for (const light of this.lights) light.isOn = this.isOn;
    for (const [material, strength] of this.fixtures) material.emissiveIntensity = this.isOn ? strength : 0;
  }
}
