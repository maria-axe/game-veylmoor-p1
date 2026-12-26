import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { createRain } from './audio/rain';
import { createAdaptiveResolution } from './core/adaptive-resolution';
import { unlockSoundEffects } from './audio/sound-effects';
import { unlockStreetSounds } from './audio/street-sounds';
import { unlockAudio } from './audio/voice';
import { createRenderer, createScene } from './core/create-renderer';
import { createFrameLimit, TOUCH_FPS } from './core/frame-limit';
import { loadGame } from './core/game-loading';
import { clearSave, loadCheckpoint, type Checkpoint } from './core/save';
import { createGameFrame } from './core/game-loop';
import { Input } from './input/input';
import { Carol } from './player/carol';
import { interactButton, showObjective, showPrompt, showViewHint, touchControls } from './ui/hud';
import { LoadingScreen } from './ui/loading-screen';
import { createCover } from './ui/menu/cover';
import { setupPanels } from './ui/menu/panels';
import { setupSettingsPanel } from './ui/menu/settings-panel';
import { createPerformanceMeter } from './ui/performance-meter';
import { createWorld } from './world/create-world';
import { isTouchDevice } from './core/settings';

await RAPIER.init();

const renderer = createRenderer();
const scene = createScene(renderer);
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 50);
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const level = createWorld(scene, world);
const carol = new Carol(scene, world);
const input = new Input(renderer.domElement, touchControls);
const gameFrame = createGameFrame(renderer, scene, { world, level, carol, input, camera, interactButton, showPrompt, showViewHint });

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
  await loadGame(new LoadingScreen(), [level.ready, carol.ready], async () => {
    await level.warmUp(renderer);
    if (from) level.resume(from, carol);
    isPlaying = true;
    menu.hidden = true;
  });
  const { jump, moveStick, lookStick } = touchControls;
  jump.hidden = moveStick.hidden = lookStick.hidden = !isTouchDevice();
  rain.stop();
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
    showObjective(level.objective(carol.position));
    return gameFrame(dt);
  }
  cover.update(dt);
  renderer.toneMapping = THREE.NoToneMapping;
  cover.render(renderer);
});
