import * as THREE from 'three';
import type { createRandom } from '../../shared/random';
import type { Interactable } from '../../../core/interaction';
import { dropLog } from '../../../audio/fire-sounds';
import { burden } from '../../../player/burden';
import { createPhotoMaterial } from '../../shared/materials';
import { paint } from '../outside/paint';

/** How many logs the hearth takes, and as many as she can carry. */
export const LOGS_NEEDED = 3;
export const LOG = { length: 0.6, radius: 0.07 };

type Random = ReturnType<typeof createRandom>;

/** Bark round a log and the rings of the wood at both ends. */
export function createLogLook(random: Random) {
  const rings = paint(128, 128, (draw) => {
    draw.fillStyle = '#7c6146';
    draw.fillRect(0, 0, 128, 128);
    for (let r = 60; r > 3; r -= 3 + random() * 3) {
      draw.strokeStyle = `rgba(52, 34, 20, ${0.25 + random() * 0.4})`;
      draw.lineWidth = 1 + random() * 1.5;
      draw.beginPath();
      draw.ellipse(64, 64, r, r * 0.94, 0, 0, Math.PI * 2);
      draw.stroke();
    }
    // it splits from the middle as it dries
    draw.strokeStyle = 'rgba(20, 12, 7, 0.8)';
    for (let i = 0; i < 6; i++) {
      const turn = random() * Math.PI * 2;
      const far = 25 + random() * 38;
      draw.beginPath();
      draw.moveTo(64, 64);
      draw.lineTo(64 + Math.cos(turn) * far, 64 + Math.sin(turn) * far);
      draw.stroke();
    }
  });
  const bark = createPhotoMaterial('bark', 1, 1, 0xa89a88);
  const cut = new THREE.MeshStandardMaterial({ map: rings, roughness: 1 });
  return [bark, cut, cut];
}

/** A log lying along x, a little crooked, no two alike. */
export function createLogShape(random: Random, length = LOG.length, radius = LOG.radius) {
  const shape = new THREE.CylinderGeometry(radius * 0.92, radius, length, 14, 5).rotateZ(Math.PI / 2);
  const points = shape.attributes.position;
  const [bend, phase] = [0.012 + random() * 0.012, random() * 6];
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    const turn = Math.atan2(z, y);
    const knot = 1 + Math.sin(turn * 3 + phase) * 0.06 + Math.sin(turn * 5 + x * 9 + phase) * 0.035;
    points.setXYZ(i, x, y * knot + Math.cos((x / length) * Math.PI) * bend, z * knot);
  }
  shape.computeVertexNormals();
  return shape;
}

/** The firewood stacked by the wall of the cabin. She takes it a log at a time, into her arms. */
export class Woodpile implements Interactable {
  readonly position: THREE.Vector3;
  private stack: THREE.InstancedMesh;
  private left: number;
  private bundle = new THREE.Group();
  private spots: THREE.Vector3[];
  /** How many she has already handed over. */
  delivered = 0;

  /** x, z: the middle of the foot of the pile, which runs along z; y is how high the group stands. */
  constructor(random: Random, group: THREE.Group, look: THREE.Material[], x: number, z: number, y: number) {
    const [rows, across] = [6, 11];
    const count = rows * across - (rows * (rows - 1)) / 2;
    this.stack = new THREE.InstancedMesh(createLogShape(random, 0.68, 0.075), look, count);
    this.stack.userData.isDynamic = true;
    const item = new THREE.Object3D();
    const tint = new THREE.Color();
    let i = 0;
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < across - row; k++) {
        item.position.set(x + (random() - 0.5) * 0.09, 0.075 + row * 0.128, z + (k - (across - row - 1) / 2) * 0.15);
        item.rotation.set(random() * 6, (random() - 0.5) * 0.06, 0);
        item.scale.set(1, 0.9 + random() * 0.12, 0.9 + random() * 0.12);
        item.updateMatrix();
        this.stack.setMatrixAt(i, item.matrix);
        this.stack.setColorAt(i++, tint.setScalar(0.6 + random() * 0.4));
      }
    }
    this.left = count;
    group.add(this.stack);
    // from the end of the pile towards the porch, and all along its outer side
    this.position = new THREE.Vector3(x + 0.42, y + 0.7, z);
    this.spots = [-0.6, 0, 0.6].map((along) => new THREE.Vector3(x + 0.42, y + 0.7, z + along));

    // two side by side and one on top
    for (const [dy, dz] of [[0, 0.075], [0, -0.075], [0.125, 0]]) {
      const log = new THREE.Mesh(createLogShape(random), look);
      log.position.set((random() - 0.5) * 0.05, dy, dz);
      log.rotation.x = random() * 6;
      this.bundle.add(log);
    }
  }

  get carried() {
    return burden.load === this.bundle ? this.bundle.children.filter((log) => log.visible).length : 0;
  }

  points() {
    return this.spots;
  }

  prompt() {
    const gathered = this.delivered + this.carried;
    return gathered < LOGS_NEEDED ? `Pegar lenha (${gathered} de ${LOGS_NEEDED})` : null;
  }

  use() {
    const carried = this.carried + 1;
    this.bundle.children.forEach((log, i) => (log.visible = i < carried));
    burden.load = this.bundle;
    // the ones on top go first
    this.stack.count = --this.left;
    dropLog(0.5);
  }

  /** Empties her arms; returns how many logs there were. */
  handOver() {
    const { carried } = this;
    burden.load = null;
    this.delivered += carried;
    return carried;
  }
}
