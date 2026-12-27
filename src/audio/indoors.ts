import * as THREE from 'three';

/**
 * Being indoors, for the ear: which building she is in, how much of the sound outside its walls let through
 * and how dull they make it. One for every place that is heard from inside.
 */

/** through: the share of its loudness that comes in; dull: the pitch, in Hz, above which it is lost. */
export interface Walls {
  through: number;
  dull: number;
}

export const WALLS = {
  /** The thick logs of the cabin. */
  logs: { through: 0.35, dull: 1400 },
  /** Thin old boards with gaps between them. */
  boards: { through: 0.3, dull: 1100 },
  /** A closed modern shop behind its glass. */
  shop: { through: 0.14, dull: 600 },
};

/** A building seen from above. door: the middle of a doorway that stands open, where more comes in. */
export interface Room {
  x: [number, number];
  z: [number, number];
  walls: Walls;
  door?: [number, number];
}

/** What is left of the sound outside: its level, and the top of what is heard of it. */
export interface Muffle {
  level: number;
  cutoff: number;
}

const OPEN_AIR = 20000;
/** Metres either side of a wall over which in becomes out. */
const SILL = 0.4;

/** How far indoors a spot is, from 0 to 1: it goes over across the wall or doorway. */
export function within({ x, z }: Room, at: THREE.Vector3) {
  // how deep inside: less than nothing outside
  const depth = Math.min(at.x - x[0], x[1] - at.x, at.z - z[0], z[1] - at.z);
  return THREE.MathUtils.smoothstep(depth, -SILL, SILL);
}

/** What of outside is heard at a spot, written into out. */
export function muffle(rooms: Room[], at: THREE.Vector3, out: Muffle = { level: 1, cutoff: OPEN_AIR }) {
  out.level = 1;
  out.cutoff = OPEN_AIR;
  for (const room of rooms) {
    const inside = within(room, at);
    if (!inside) continue;
    const { walls, door } = room;
    const open = door ? 1 - THREE.MathUtils.smoothstep(Math.hypot(at.x - door[0], at.z - door[1]), 0.5, 2.5) : 0;
    out.level = 1 + (walls.through * (1 + open) - 1) * inside;
    out.cutoff = OPEN_AIR * ((walls.dull * (1 + 1.5 * open)) / OPEN_AIR) ** inside;
  }
  return out;
}

/** The walls in the way of a sound: send it to input. */
export function createWalls(context: AudioContext, into: AudioNode) {
  const level = context.createGain();
  level.connect(into);
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  // no ringing where it cuts off
  dull.Q.value = -3;
  dull.frequency.value = OPEN_AIR;
  dull.connect(level);
  const set: Muffle = { level: 1, cutoff: OPEN_AIR };
  return {
    input: dull as AudioNode,
    hear({ level: loud, cutoff }: Muffle) {
      if (Math.abs(loud - set.level) < 0.005 && Math.abs(cutoff - set.cutoff) < set.cutoff * 0.01) return;
      set.level = loud;
      set.cutoff = cutoff;
      level.gain.setTargetAtTime(loud, context.currentTime, 0.08);
      dull.frequency.setTargetAtTime(cutoff, context.currentTime, 0.08);
    },
  };
}
