/** Enough for a smooth picture; more than this only warms the phone and drains it. */
export const TOUCH_FPS = 60;
/** Screens are never quite on time: a frame this early (ms) still counts. */
const SLACK = 2;

/** Tells, each time the screen is ready, whether this frame is to be drawn. */
export function createFrameLimit(fps: number) {
  const step = 1000 / fps;
  let due = 0;

  return (now: number) => {
    if (now < due - SLACK) return false;
    // keeps to the beat, so that a 90 Hz screen also averages out right; after a stall it starts afresh
    due = now - due > step ? now + step : due + step;
    return true;
  };
}
