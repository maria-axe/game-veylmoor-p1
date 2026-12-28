import { isPaused, onPause } from '../core/pause';

let lock: WakeLockSentinel | null = null;
let isAsking = false;

/** Holds the screen lit while the page is seen and the game is not paused, and lets go of it otherwise. */
async function follow() {
  const isWanted = document.visibilityState === 'visible' && !isPaused();
  if (!isWanted) return void lock?.release();
  if (isAsking || (lock && !lock.released)) return;
  isAsking = true;
  try {
    lock = await navigator.wakeLock.request('screen');
  } catch {
    // a low battery may refuse it: asked again at the next touch
  }
  isAsking = false;
  // paused or hidden while it was being asked for
  if (isPaused() || document.visibilityState !== 'visible') lock?.release();
}

/** Phones put the screen out when nobody touches it for a while, as during the film. Older browsers cannot be asked not to. */
export function keepAwake() {
  if (!('wakeLock' in navigator)) return;
  // the browser takes it back whenever the page is hidden
  document.addEventListener('visibilitychange', follow);
  addEventListener('click', follow);
  onPause(follow);
  follow();
}
