let isOn = false;
const listeners: ((isPaused: boolean) => void)[] = [];

/** True while the game stands still behind its menu. */
export const isPaused = () => isOn;

export function setPaused(paused: boolean) {
  if (paused === isOn) return;
  isOn = paused;
  for (const listener of listeners) listener(paused);
}

export const onPause = (listener: (isPaused: boolean) => void) => void listeners.push(listener);

/** Like setTimeout, but the time does not run while the game is paused. Returns what calls it off. */
export function later(then: () => void, seconds: number) {
  let left = seconds * 1000;
  let since = 0;
  let timer = 0;
  const run = (paused: boolean) => {
    clearTimeout(timer);
    if (paused) {
      left -= performance.now() - since;
      return;
    }
    since = performance.now();
    timer = window.setTimeout(() => {
      stop();
      then();
    }, left);
  };
  const stop = () => {
    clearTimeout(timer);
    const i = listeners.indexOf(run);
    if (i >= 0) listeners.splice(i, 1);
  };
  since = performance.now();
  listeners.push(run);
  if (!isOn) run(false);
  return stop;
}
