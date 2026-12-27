import { penOf } from '../../../../core/pen';
import * as THREE from 'three';
import { say } from '../../../../audio/voice';
import { showSubtitle } from '../../../../ui/hud';

/** Metres a full tank takes her. */
const RANGE = 2500;
/** Below this the panel warns her. */
const RESERVE = 0.2;
/** How much of the tank the pump gives each second. */
const FLOW = 0.14;
const SEGMENTS = 10;

/** The petrol in her tank, and the little screen on the dashboard that shows it. */
export class Tank {
  /** From 0 to 1; she sets off with not much. */
  level = 0.3;
  isFilling = false;
  readonly panel: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private texture: THREE.CanvasTexture;
  private shown = '';
  private time = 0;

  constructor() {
    this.canvas.width = 340;
    this.canvas.height = 100;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.05), new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    this.draw(false);
  }

  get isEmpty() {
    return this.level <= 0;
  }

  burn(metres: number) {
    const before = this.level;
    this.level = Math.max(0, this.level - metres / RANGE);
    if (before > RESERVE && this.level <= RESERVE) say('lowGas');
    if (before > 0 && this.isEmpty) say('outOfGas');
  }

  fill() {
    this.isFilling = true;
    showSubtitle('Abastecendo…', 3);
  }

  update(dt: number) {
    this.time += dt;
    if (this.isFilling) {
      this.level = Math.min(1, this.level + FLOW * dt);
      if (this.level === 1) {
        this.isFilling = false;
        say('tankFull');
      }
    }
    // the warning blinks
    this.draw(this.level <= RESERVE && !this.isFilling && this.time % 1 < 0.5);
  }

  /** Redrawn only when something on it changes. */
  private draw(isBlinking: boolean) {
    const lit = Math.ceil(this.level * SEGMENTS);
    const isLow = this.level <= RESERVE;
    const state = `${lit} ${isLow} ${isBlinking} ${this.isFilling}`;
    if (state === this.shown) return;
    this.shown = state;
    const draw = penOf(this.canvas);
    draw.fillStyle = '#05080a';
    draw.fillRect(0, 0, 340, 100);
    const ink = isLow ? '#ffab1f' : '#8fe8ff';
    // the little pump
    draw.fillStyle = isBlinking ? '#3a2a08' : ink;
    draw.fillRect(16, 24, 30, 54);
    draw.fillRect(12, 76, 38, 7);
    draw.fillRect(48, 34, 6, 34);
    draw.fillRect(46, 28, 8, 8);
    draw.fillStyle = '#05080a';
    draw.fillRect(21, 30, 20, 16);
    for (let i = 0; i < SEGMENTS; i++) {
      draw.fillStyle = i < lit ? ink : '#1c262c';
      draw.fillRect(72 + i * 25, 18, 20, 36);
    }
    draw.font = 'bold 26px Arial, sans-serif';
    draw.textBaseline = 'middle';
    draw.fillStyle = ink;
    const words = this.isFilling ? 'ABASTECENDO' : isLow ? (isBlinking ? '' : 'RESERVA') : 'COMBUSTÍVEL';
    draw.fillText(words, 72, 78);
    this.texture.needsUpdate = true;
  }
}
