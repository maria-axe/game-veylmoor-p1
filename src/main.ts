import { unlockSoundEffects } from './audio/sound-effects';
import { unlockStreetSounds } from './audio/street-sounds';
import { unlockAudio } from './audio/voice';
import { clearSave, loadCheckpoint, type Checkpoint } from './core/save';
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

// the code arrives while the first screen waits for a touch; the world is built behind the intro
const code = import('./game');
const game = intro.started.then(async () => (await code).createGame());
game.then(
  () => {
    start.disabled = false;
    start.textContent = 'New game';
    goOn.disabled = !saved;
  },
  (error) => console.error('Could not build the game', error),
);
// whatever the graphics card is given holds up the pictures of the film, on a first visit for many seconds: it gets only pictures, one at a time, until the menu has come to rest
game
  .then(async ({ sendPictures, warmUp }) => {
    await Promise.all([sendPictures(), intro.rested]);
    await warmUp();
  })
  .catch((error) => console.error('Could not prepare the game', error));

let isPlaying = false;
// the first click fills the screen, that of the intro too. 'click' and not 'pointerdown': phones only allow sound and full screen on release
addEventListener('click', () => {
  if (isPlaying || !document.fullscreenEnabled || document.fullscreenElement) return;
  document.documentElement.requestFullscreen().catch(() => {});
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
