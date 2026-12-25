import type * as THREE from 'three';

const STEP = 0.2;
/** Never blurrier than this. */
const LOWEST = 0.7;

/**
 * Draws fewer pixels while the frames come slowly, and sharpens again once they are quick.
 * It moves seldom: changing the size of the picture is itself a small hitch.
 */
export function createAdaptiveResolution(renderer: THREE.WebGLRenderer) {
  const highest = renderer.getPixelRatio();
  let seconds = 0;
  let frames = 0;
  /** Good stretches in a row, and how many are asked for before sharpening. */
  let good = 0;
  let patience = 3;

  const set = (ratio: number) => renderer.setPixelRatio(Math.min(highest, Math.max(LOWEST, ratio)));

  return (elapsed: number) => {
    // a hidden tab or a single long stall says nothing about the drawing
    if (elapsed > 0.5) return;
    seconds += elapsed;
    frames++;
    if (seconds < 2) return;
    const fps = frames / seconds;
    seconds = frames = 0;
    const ratio = renderer.getPixelRatio();
    if (fps < 48 && ratio > LOWEST) {
      set(ratio - STEP);
      good = 0;
      // having had to give way, be slower to try again
      patience = Math.min(30, patience * 2);
    } else if (fps > 57 && ratio < highest) {
      if (++good >= patience) {
        set(ratio + STEP);
        good = 0;
      }
    } else good = 0;
  };
}
