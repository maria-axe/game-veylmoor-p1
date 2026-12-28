import { unlockSoundEffects } from './audio/sound-effects';
import { unlockStreetSounds } from './audio/street-sounds';
import { fetchVoices, unlockAudio } from './audio/voice';
import { clearSave, loadCheckpoint, type Checkpoint } from './core/save';
import { enterFullScreen } from './ui/full-screen';
import { createIntro } from './ui/menu/intro';
import { setupPanels } from './ui/menu/panels';
import { setupSettingsPanel } from './ui/menu/settings-panel';

const intro = createIntro();
setupSettingsPanel(intro.updateSettings);
setupPanels();

const menu = document.querySelector<HTMLDivElement>('#menu')!;
const goOn = document.querySelector<HTMLButtonElement>('#continue')!;
const start = document.querySelector<HTMLButtonElement>('#start')!;
const saved = loadCheckpoint();

// the code follows the start of the film; the world is built behind the intro
const code = intro.cleared.then(() => import('./game'));

const game = intro.started.then(async () => (await code).createGame());
game.then(
  () => {
    start.disabled = false;
    start.textContent = 'New game';
    goOn.disabled = !saved;
  },
  (error) => console.error('Could not build the game', error),
);
// behind the film the graphics card gets everything a little at a time; to draw it all in one go would hold the film up, and waits until the menu has come to rest
game
  .then(async ({ prepare, warmUp }) => {
    await prepare();
    // needed last of all
    fetchVoices();
    await intro.rested;
    await warmUp();
  })
  .catch((error) => console.error('Could not prepare the game', error));

let isPlaying = false;
// the first click fills the screen, that of the intro too. 'click' and not 'pointerdown': phones only allow sound and full screen on release
addEventListener('click', () => {
  if (!isPlaying) enterFullScreen();
});

async function play(button: HTMLButtonElement, from: Checkpoint | null) {
  unlockAudio();
  unlockSoundEffects();
  unlockStreetSounds();
  start.disabled = goOn.disabled = true;
  button.textContent = 'Loading...';
  intro.hush();
  await (await game).play(from, () => {
    isPlaying = true;
    menu.hidden = true;
    intro.close();
  });
}
start.addEventListener('click', () => {
  clearSave();
  play(start, null);
});
goOn.addEventListener('click', () => play(goOn, saved));
