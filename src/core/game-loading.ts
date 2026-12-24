import type { LoadingScreen } from '../ui/loading-screen';

const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
const nextFrames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

/**
 * Takes the player from the menu into the game. The bar only reaches the end when the
 * game is really ready.
 */
export async function loadGame(screen: LoadingScreen, assets: Promise<unknown>[], enterGame: () => void) {
  screen.show();
  // files have been arriving since the menu; the bar still fills slowly
  screen.fill(0.85, 3.5);
  await Promise.all([...assets, wait(3.5)]).catch((error) => console.error('Could not load the game', error));
  screen.say('Preparando a casa...');
  screen.fill(0.96, 6);
  // let the screen draw the message before the game freezes for a moment
  await nextFrames();
  enterGame(); // the first frame is drawn still under the loading screen
  await nextFrames();
  screen.say('Pronto');
  screen.fill(1, 0.5);
  await wait(0.7);
  screen.hide();
}
