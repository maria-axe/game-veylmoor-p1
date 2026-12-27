import { penOf } from '../../core/pen';
import * as THREE from 'three';
import { drawTexture } from '../shared/art';
import type { Builder, Vec3 } from '../shared/builder';
import { createMaterial } from '../shared/materials';

/** A small plate with text, redrawn whenever it changes. */
export class Sign {
  readonly mesh: THREE.Mesh;
  private texture: THREE.CanvasTexture;

  constructor(builder: Builder, width: number, height: number, position: Vec3, turn: number, parent?: THREE.Object3D) {
    this.texture = drawTexture(width * 800, height * 800, () => {});
    const material = createMaterial({ map: this.texture, emissive: 0xffffff, emissiveMap: this.texture, emissiveIntensity: 0.25 });
    this.mesh = builder.mesh(new THREE.PlaneGeometry(width, height), material, position, parent);
    this.mesh.rotation.y = turn;
  }

  write(text: string, color = '#e6c983') {
    const canvas = this.texture.image as HTMLCanvasElement;
    const ctx = penOf(canvas);
    ctx.fillStyle = '#17120e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.font = `${canvas.height * 0.68}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height * 0.53);
    this.texture.needsUpdate = true;
  }
}
