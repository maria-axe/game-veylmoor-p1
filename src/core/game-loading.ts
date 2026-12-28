import type { LoadingScreen } from '../ui/loading-screen';
import type { Progress } from './progress';

const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
const nextFrames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

/** Where the bar stands when only the last drawing is left, which cannot tell how far it is. */
const LAST = 0.93;
/** The first of it holds the page up so much that nothing can be told: the blood may go this far by itself. */
const START = 0.2;
/** The bar takes at least this much of the time that is thought to be left: some of the work is done side by side. */
const PACE = 0.65;

/**
 * Takes the player from the menu into the game. The bar goes by what has really been done since; what was already done
 * behind the menu is no part of the wait. It never leaps, however quickly a part of it is over, and only reaches the end when the game is really ready.
 */
export async function loadGame(screen: LoadingScreen, progress: Progress, assets: Promise<unknown>[], enterGame: () => Promise<void>) {
  const from = progress.share;
  screen.show(1 / (PACE * Math.max(5, progress.left)));
  screen.fill(START);
  progress.onChange = () => screen.fill((LAST * (progress.share - from)) / Math.max(0.01, 1 - from));
  await Promise.all(assets).catch((error) => console.error('Could not load the game', error));
  progress.onChange = undefined;
  screen.say('Preparing the game...');
  screen.fill(0.98);
  // let the screen draw the message before the game freezes for a moment
  await nextFrames();
  await enterGame(); // the first frame is drawn still under the loading screen
  await nextFrames();
  screen.say('Ready');
  // what is missing runs in, quicker than before
  await screen.finish(0.5);
  await wait(0.3);
  screen.hide();
}
