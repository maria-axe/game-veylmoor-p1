import * as THREE from 'three';
import { GREY, type Kit } from './kit';
import type { Materials } from './materials';

/** How much of each board shows below the next. */
const SHOWS = 0.17;

/** A wall seen from outside: where it is along it, which way it faces, and what is left open. */
export interface Face {
  from: number;
  to: number;
  /** A place along the wall, in the yard. */
  place: (along: number) => [number, number];
  turn: number;
  /** Openings, as [from, to, foot, head]. */
  open?: [number, number, number, number][];
  /** Half the width left at a height, under a roof. */
  half?: (y: number) => number;
}

/** Boards laid along a wall, each a little out over the one below it. */
export function lap(kit: Kit, look: Materials, face: Face, foot: number, head: number) {
  const { random } = kit;
  const { from, to, place, turn, open = [], half } = face;
  for (let y = foot; y < head - 0.04; y += SHOWS) {
    // what is left of this course between the openings
    let runs: [number, number][] = [[from, to]];
    for (const [a, b, low, high] of open) {
      if (y + SHOWS <= low + 0.05 || y >= high - 0.05) continue;
      runs = runs.flatMap(([c, d]) => [[c, Math.min(d, a)], [Math.max(c, b), d]].filter(([e, f]) => f - e > 0.05) as [number, number][]);
    }
    for (const [start, end] of runs) {
      for (let at = start; at < end - 0.02; ) {
        const long = Math.min(1.1 + random() * 2.2, end - at);
        const middle = at + long / 2;
        // which way along the wall the board's own x runs
        const way = Math.cos(turn) < -0.5 ? -1 : 1;
        at += long;
        const shape = new THREE.BoxGeometry(long - 0.008, SHOWS + 0.025, 0.022);
        const { position, uv } = shape.attributes;
        const strip = Math.floor(random() * GREY.planks) / GREY.planks;
        const tone = 0.72 + random() * 0.34;
        // the way the paint reads it (see materials.ts): the board's length, a shift of its own, the way along
        const start = 8 * Math.round(long * 10) + ((tone * 17) % 1) * 4;
        for (let i = 0; i < position.count; i++) {
          let x = position.getX(i);
          if (half) {
            // cut to the slope of the roof
            const most = Math.max(0, half(y + SHOWS / 2 + position.getY(i)));
            x = (THREE.MathUtils.clamp(middle + way * x, -most, most) - middle) * way;
            position.setX(i, x);
          }
          // the last face of a box is its back, to be seen only from indoors
          uv.setXY(i, strip + 0.015 + (position.getY(i) / 0.2 + 0.5) * 0.15, (i < 20 ? start : -4) + (x + long / 2) / GREY.metres);
        }
        shape.rotateX(-0.13);
        const [px, pz] = place(middle);
        // one here and there has worked loose at an end
        shape.rotateZ(random() < 0.05 ? (random() - 0.5) * 0.05 : (random() - 0.5) * 0.006).rotateY(turn);
        kit.add(look.boards, shape, px + Math.sin(turn) * 0.045, y + SHOWS / 2, pz + Math.cos(turn) * 0.045, [0, 0, 0], new THREE.Color(tone, tone, tone));
      }
    }
  }
}
