import * as THREE from 'three';
import { Kit as Gathering, type Turn } from '../../../shared/kit';

export type { Random, Turn } from '../../../shared/kit';

/** How a picture of boards is laid: how many it holds, how many metres it covers and which way they run in it. */
export interface Grain {
  planks: number;
  metres: number;
  isAlongU: boolean;
}

/** The pictures this station is boarded with. */
export const GREY: Grain = { planks: 5, metres: 1.5, isAlongU: false };
export const BROWN: Grain = { planks: 13, metres: 1.8, isAlongU: true };

/** The gathering kit, with boards sawn from those pictures. */
export class Kit extends Gathering {
  /**
   * One sawn piece of wood, its grain along its longest side and its picture kept to a single plank, no two
   * of one tone. broken: how far the far end is splintered, in metres.
   */
  board(material: THREE.Material, grain: Grain, size: [number, number, number], x: number, y: number, at: number, turn: Turn = [0, 0, 0], broken = 0) {
    const { random } = this;
    const shape = new THREE.BoxGeometry(...size);
    const { position, normal, uv } = shape.attributes;
    const long = size.indexOf(Math.max(...size));
    const snapped = Array.from({ length: 4 }, () => -random() * broken);
    const offset = random();
    const strip = Math.floor(random() * grain.planks);
    const margin = 0.012;
    const room = 1 / grain.planks - 2 * margin;
    for (let i = 0; i < position.count; i++) {
      const point = [position.getX(i), position.getY(i), position.getZ(i)];
      const face = [0, 1, 2].find((axis) => Math.abs([normal.getX(i), normal.getY(i), normal.getZ(i)][axis]) > 0.9)!;
      const [first, second] = [0, 1, 2].filter((axis) => axis !== long);
      const across = face === long ? first : face === first ? second : first;
      const along = point[long] / grain.metres + offset;
      const over = strip / grain.planks + margin + (point[across] / size[across] + 0.5) * Math.min(size[across] / grain.metres, room);
      uv.setXY(i, grain.isAlongU ? along : over, grain.isAlongU ? over : along);
      if (broken && point[long] > 0) {
        point[long] += snapped[(point[first] > 0 ? 1 : 0) + (point[second] > 0 ? 2 : 0)];
        position.setXYZ(i, point[0], point[1], point[2]);
      }
    }
    const tone = 0.6 + random() * 0.55;
    this.add(material, shape, x, y, at, turn, new THREE.Color(tone, tone * (0.97 + random() * 0.05), tone * (0.93 + random() * 0.08)));
  }
}
