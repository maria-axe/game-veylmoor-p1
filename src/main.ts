import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { createRain } from './audio/rain';
import { createAdaptiveResolution } from './core/adaptive-resolution';
import { unlockSoundEffects } from './audio/sound-effects';
import { unlockStreetSounds } from './audio/street-sounds';
import { unlockAudio } from './audio/voice';
import { createRenderer, createScene } from './core/create-renderer';
import { createDrawFrame } from './core/draw-frame';
import { createFrameLimit, TOUCH_FPS } from './core/frame-limit';
import { loadGame } from './core/game-loading';
import { clearSave, loadCheckpoint, type Checkpoint } from './core/save';
import { createGameFrame } from './core/game-loop';
import { createOpening } from './film/opening';
import { Input } from './input/input';
import { Carol } from './player/carol';
import { openFilmScreen } from './ui/film-screen';
import { interactButton, showGadgetHint, showObjective, showPrompt, showViewHint, touchControls } from './ui/hud';
import { LoadingScreen } from './ui/loading-screen';
import { createCover } from './ui/menu/cover';
import { setupPanels } from './ui/menu/panels';
import { setupSettingsPanel } from './ui/menu/settings-panel';
import { createPerformanceMeter } from './ui/performance-meter';
import { createWorld } from './world/create-world';
import { seeEverything } from './world/shared/layers';
import { isTouchDevice } from './core/settings';

await RAPIER.init();

const renderer = createRenderer();
const scene = createScene(renderer);
const camera = seeEverything(new THREE.PerspectiveCamera(60, 1, 0.05, 50));
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const level = createWorld(scene, world);
const carol = new Carol(scene, world);
const input = new Input(renderer.domElement, touchControls);
const draw = createDrawFrame(renderer, scene, camera, level.cull);
const opening = createOpening(level.stage, carol, { renderer, scene, camera }, (dt, viewer) => void level.update(dt, viewer));
const gameFrame = createGameFrame({ draw, world, level, carol, input, camera, interactButton, showPrompt, showViewHint, showGadgetHint });

const rain = createRain();
const cover = createCover(() => rain.thunder(0.6));
setupSettingsPanel(() => rain.updateVolume());
setupPanels();

let isPlaying = false;

// The first click or touch on the cover starts the rain and goes full screen.
// 'click' and not 'pointerdown': phones only allow sound and full screen on release.
addEventListener('click', () => {
  if (isPlaying) return;
  rain.start();
  if (document.fullscreenEnabled && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
});

const resize = () => {
  cover.resize(innerWidth / innerHeight);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const menu = document.querySelector<HTMLDivElement>('#menu')!;
const goOn = document.querySelector<HTMLButtonElement>('#continue')!;
const start = document.querySelector<HTMLButtonElement>('#start')!;
// the button unlocks once the code has loaded
start.disabled = false;
start.textContent = 'Novo jogo';
const saved = loadCheckpoint();
goOn.disabled = !saved;

/** Loads and enters the game: from the beginning, or from where a saved one stopped. */
async function play(button: HTMLButtonElement, from: Checkpoint | null) {
  unlockAudio();
  unlockSoundEffects();
  unlockStreetSounds();
  start.disabled = goOn.disabled = true;
  button.textContent = 'Carregando...';
  // a new game opens with the film; a saved one goes straight on
  await loadGame(new LoadingScreen(), [level.ready, carol.ready, ...(from ? [] : [opening.prepare()])], async () => {
    await level.warmUp(renderer);
    if (from) level.resume(from, carol);
    else openFilmScreen();
    isPlaying = true;
    menu.hidden = true;
  });
  rain.stop();
  if (from) return showControls();
  opening.play(showControls);
}

function showControls() {
  const { jump, moveStick, lookStick } = touchControls;
  jump.hidden = moveStick.hidden = lookStick.hidden = !isTouchDevice();
}
start.addEventListener('click', () => {
  clearSave();
  play(start, null);
});
goOn.addEventListener('click', () => play(goOn, saved));

// get the house ready while the player is still on the menu
Promise.all([level.ready, carol.ready])
  .then(() => level.prepare(renderer))
  .catch((error) => console.error('Could not prepare the game', error));

const adaptResolution = createAdaptiveResolution(renderer);
const timer = new THREE.Timer();
const performanceMeter = createPerformanceMeter(renderer);
// phones only: a computer draws as fast as its screen
const isDue = isTouchDevice() ? createFrameLimit(TOUCH_FPS) : () => true;
renderer.setAnimationLoop((now) => {
  if (!isDue(now)) return;
  timer.update();
  performanceMeter.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  if (isPlaying) {
    adaptResolution(timer.getDelta());
    if (opening.isPlaying) {
      opening.update(timer.getDelta());
      return draw(carol.position, opening.exposure, opening.render);
    }
    showObjective(level.objective(carol.position));
    return gameFrame(dt);
  }
  cover.update(dt);
  renderer.toneMapping = THREE.NoToneMapping;
  cover.render(renderer);
});
