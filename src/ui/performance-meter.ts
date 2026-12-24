import type * as THREE from 'three';
import { settings } from '../core/settings';

/**
 * Shows frames per second, draw calls and triangles. Turned on in the settings menu
 * or with F3, so it also works on phones.
 */
export function createPerformanceMeter(renderer: THREE.WebGLRenderer) {
  const panel = document.querySelector<HTMLDivElement>('#performance')!;
  const checkbox = document.querySelector<HTMLInputElement>('#show-performance')!;
  // without this, each mirror and shadow pass would restart the count
  renderer.info.autoReset = false;

  addEventListener('keydown', (event) => {
    if (event.code !== 'F3') return;
    event.preventDefault();
    checkbox.checked = !checkbox.checked;
    checkbox.dispatchEvent(new Event('input', { bubbles: true }));
  });

  let frames = 0;
  let since = performance.now();

  return {
    /** Call once per frame, before drawing. */
    update() {
      const { calls, triangles } = renderer.info.render; // totals of the previous frame
      renderer.info.reset();
      panel.hidden = !settings.showPerformance;
      frames++;
      const elapsed = performance.now() - since;
      if (elapsed < 500) return;
      panel.textContent = `${Math.round((frames * 1000) / elapsed)} FPS\n${calls} draw calls\n${Math.round(triangles / 1000)} mil triângulos`;
      frames = 0;
      since = performance.now();
    },
  };
}
