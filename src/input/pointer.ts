/** What the mouse is to be given to, for as long as the browser refuses it. */
let wanting: Element | null = null;
/** True from when the game itself gives the mouse back until the browser has done it. */
let isReleasing = false;

/** Gives the mouse to the view: raw, without the system's acceleration, where the system allows it. */
export async function lockPointer(element: Element) {
  wanting = element;
  try {
    await element.requestPointerLock({ unadjustedMovement: true });
  } catch {
    await Promise.resolve(element.requestPointerLock()).catch(() => {});
  }
}

// browsers refuse it just after Escape, and when nothing was pressed for a while: the next key asks again
addEventListener('keydown', ({ code }) => {
  if (wanting && code !== 'Escape') lockPointer(wanting);
});

/** Gives the mouse back, to click on something. */
export function releasePointer() {
  wanting = null;
  isReleasing = !!document.pointerLockElement;
  document.exitPointerLock();
}

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) wanting = null;
});

/** The player, or the browser, took the mouse from the view: Escape, or another window. */
export function onPointerLost(listener: () => void) {
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) return;
    if (!isReleasing) listener();
    isReleasing = false;
  });
}
