const KEY = 'veylmoor-to-menu';

/** The next time the page opens it goes straight to the menu, without the intro. */
export function skipIntroOnce() {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // private browsing: the intro is seen again
  }
}

/** Whether the player comes back from the game; asked once. */
export function takeReturn() {
  try {
    const isBack = sessionStorage.getItem(KEY) !== null;
    sessionStorage.removeItem(KEY);
    return isBack;
  } catch {
    return false;
  }
}
