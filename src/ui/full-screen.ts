/** Only in some browsers: lets the page have the Escape key, which otherwise leaves the full screen. */
const keyboard = (navigator as Navigator & { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard;

/** True where Escape comes to the page and only a long press leaves the full screen. */
export const keepsEscape = !!keyboard?.lock;

/** Fills the screen; only works from a click or a key. */
export async function enterFullScreen() {
  if (!document.fullscreenEnabled || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen();
    await keyboard?.lock?.(['Escape']);
  } catch {
    // refused: the game goes on in its window
  }
}
