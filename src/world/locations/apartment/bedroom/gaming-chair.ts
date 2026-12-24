import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Low black and white gaming chair. */
export class GamingChair {
  constructor(builder: Builder, x: number, z: number, turn: number) {
    const metal = createMaterial({ color: 0x17181c, metalness: 0.7, roughness: 0.4 });
    const black = createMaterial({ color: 0x0c0c0f, roughness: 0.45 });
    const white = createMaterial({ color: 0xdcd9d3, roughness: 0.55 });
    const chair = builder.group([x, 0, z], turn);
    builder.roundedBox([0.52, 0.1, 0.5], black, [0, 0.38, 0], 0.045, chair);
    builder.roundedBox([0.22, 0.012, 0.46], white, [0, 0.43, 0], 0.005, chair);
    const back = builder.group([0, 0.42, -0.23], 0, chair);
    back.rotation.x = -0.1;
    builder.roundedBox([0.5, 0.66, 0.11], black, [0, 0.34, 0], 0.05, back);
    for (const side of [-1, 1]) {
      builder.roundedBox([0.08, 0.58, 0.14], white, [side * 0.235, 0.32, 0.015], 0.03, back);
      builder.roundedBox([0.07, 0.035, 0.3], black, [side * 0.31, 0.56, 0], 0.015, chair);
      builder.box([0.035, 0.16, 0.05], metal, [side * 0.31, 0.47, -0.04], chair);
    }
    builder.roundedBox([0.26, 0.12, 0.06], white, [0, 0.57, 0.07], 0.028, back); // headrest
    builder.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.25, 16), metal, [0, 0.21, 0], chair);
    for (let i = 0; i < 5; i++) {
      const leg = builder.group([0, 0, 0], (i / 5) * Math.PI * 2, chair);
      builder.box([0.32, 0.035, 0.05], metal, [0.16, 0.085, 0], leg);
      builder.mesh(new THREE.SphereGeometry(0.035, 12, 8), white, [0.31, 0.037, 0], leg);
    }
    builder.solid([0.56, 0.95, 0.56], [x, 0.475, z]);
  }
}
