import * as THREE from 'three';
import { playSwitch } from '../../../../audio/sound-effects';
import type { Interactable } from '../../../../core/interaction';
import type { Builder } from '../../../shared/builder';
import { createMaterial, createPhotoMaterial } from '../../../shared/materials';
import { createWallpaper } from './wallpaper';

/** Height of the desk top. */
export const DESK_TOP = 0.78;

/**
 * L-shaped desk: the part under the window reaches the corner and goes on along the
 * other wall, where the computer is.
 */
export class ComputerDesk implements Interactable {
  readonly position = new THREE.Vector3(1.1, 1, 2.3);
  private isRunning = false;
  private screen: THREE.Mesh;
  private screenOff = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.15, metalness: 0.4 });
  private screenOn = new THREE.MeshBasicMaterial({ map: createWallpaper(), toneMapped: false });
  private keyGlow = createMaterial({ color: 0x25262c, emissive: 0x7a1020, emissiveIntensity: 0 });
  private strip = createMaterial({ color: 0x222228, emissive: 0xc0182c, emissiveIntensity: 0 });
  private glow = new THREE.PointLight(0x7f9cd8, 0, 2.6);

  constructor(builder: Builder) {
    const metal = createMaterial({ color: 0x17181c, metalness: 0.7, roughness: 0.4 });
    const black = createMaterial({ color: 0x0c0c0f, roughness: 0.45 });
    this.buildTop(builder, metal);

    // thin monitor facing whoever sits (looking towards +z)
    builder.roundedBox([0.74, 0.43, 0.025], black, [1.1, 1.14, 2.66], 0.008);
    builder.box([0.05, 0.16, 0.03], metal, [1.1, 0.87, 2.69]);
    builder.roundedBox([0.26, 0.014, 0.18], metal, [1.1, DESK_TOP + 0.007, 2.68], 0.005);
    this.screen = builder.mesh(new THREE.PlaneGeometry(0.71, 0.4), this.screenOff, [1.1, 1.14, 2.646]);
    this.screen.rotation.y = Math.PI;
    this.screen.userData.isDynamic = true;

    // keyboard with keys, mouse and mousepad (her right hand is on the -x side)
    builder.roundedBox([0.95, 0.006, 0.34], black, [0.98, DESK_TOP + 0.003, 2.34], 0.002);
    builder.roundedBox([0.44, 0.022, 0.15], black, [1.12, DESK_TOP + 0.017, 2.34], 0.006);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 14; col++) builder.box([0.025, 0.008, 0.022], this.keyGlow, [0.925 + col * 0.03, DESK_TOP + 0.031, 2.29 + row * 0.026]);
    }
    builder.roundedBox([0.062, 0.032, 0.105], black, [0.68, DESK_TOP + 0.022, 2.34], 0.015);
    builder.box([0.006, 0.006, 0.025], this.keyGlow, [0.68, DESK_TOP + 0.04, 2.37]);

    // tower on the floor with a light strip
    builder.roundedBox([0.22, 0.48, 0.46], black, [1.72, 0.25, 2.55], 0.012);
    builder.box([0.012, 0.38, 0.012], this.strip, [1.66, 0.26, 2.314]);
    builder.solid([0.24, 0.5, 0.48], [1.72, 0.25, 2.55]);

    this.glow.position.set(1.1, 1.2, 2.3);
    builder.scene.add(this.glow);
  }

  /** One continuous L top, with legs and a drawer unit. */
  private buildTop(builder: Builder, metal: THREE.Material) {
    const wood = createPhotoMaterial('floor', 1.2, 0.5, 0x8a6a52);
    wood.roughness = 0.5;
    const y = DESK_TOP - 0.025;
    builder.box([0.65, 0.05, 2.42], wood, [2.27, y, 1.59]); // under the window, to the corner
    builder.box([1.47, 0.05, 0.65], wood, [1.21, y, 2.475]); // along the far wall
    for (const [x, z] of [[2.0, 0.43], [2.52, 0.43], [0.53, 2.2], [0.53, 2.74]]) builder.box([0.05, y, 0.05], metal, [x, y / 2, z]);
    builder.box([0.52, 0.66, 0.6], wood, [2.3, 0.34, 2.46]);
    for (const h of [0.16, 0.38, 0.6]) builder.box([0.02, 0.02, 0.16], metal, [2.03, h, 2.46]);
    builder.solid([0.65, DESK_TOP, 2.42], [2.27, DESK_TOP / 2, 1.59]);
    builder.solid([1.47, DESK_TOP, 0.65], [1.21, DESK_TOP / 2, 2.475]);
  }

  prompt() {
    return this.isRunning ? 'Desligar o computador' : 'Ligar o computador';
  }

  use() {
    this.isRunning = !this.isRunning;
    playSwitch(this.isRunning);
    this.screen.material = this.isRunning ? this.screenOn : this.screenOff;
    this.glow.intensity = this.isRunning ? 1.6 : 0;
    this.keyGlow.emissiveIntensity = this.isRunning ? 1 : 0;
    this.strip.emissiveIntensity = this.isRunning ? 2 : 0;
  }
}
