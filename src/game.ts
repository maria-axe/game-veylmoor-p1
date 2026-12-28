import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { createAdaptiveResolution } from './core/adaptive-resolution';
import { createRenderer, createScene } from './core/create-renderer';
import { createDrawFrame } from './core/draw-frame';
import { createFrameLimit, TOUCH_FPS } from './core/frame-limit';
import { loadGame } from './core/game-loading';
import { isPaused } from './core/pause';
import { Progress } from './core/progress';
import type { Checkpoint } from './core/save';
import { createGameFrame } from './core/game-loop';
import { createOpening } from './film/opening';
import { Input } from './input/input';
import { Carol } from './player/carol';
import { studioReflection } from './player/carol-outfit';
import { followTalk } from './story/conversation';
import { openFilmScreen } from './ui/film-screen';
import { interactButton, showGadgetHint, showObjective, showPrompt, showViewHint, touchControls } from './ui/hud';
import { LoadingScreen } from './ui/loading-screen';
import { createPerformanceMeter } from './ui/performance-meter';
import { createPauseMenu } from './ui/menu/pause-menu';
import { createWorld } from './world/create-world';
import { streetReflection } from './world/locations/outside/paintwork';
import { seeEverything } from './world/shared/layers';
import { breathe, prepareReflections } from './world/shared/prepare-graphics';
import { Surroundings } from './world/shared/surroundings';
import { isTouchDevice } from './core/settings';

/** Builds the whole game, which holds the page up for a while, and gets it ready behind the intro and the menu. */
export async function createGame() {
  await RAPIER.init();

  const renderer = createRenderer();
  const scene = createScene(renderer);
  // the graphics card gets this over with now, while the film is still coming out of the dark
  await breathe(renderer);
  const camera = seeEverything(new THREE.PerspectiveCamera(60, 1, 0.05, 50));
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const progress = new Progress();
  const level = await createWorld(scene, world, progress);
  const carol = new Carol(scene, world);
  const input = new Input(renderer.domElement, touchControls);
  const draw = createDrawFrame(renderer, scene, camera, level.cull);
  // on phones the metal keeps the plain picture it starts with
  const surroundings = isTouchDevice() ? null : new Surroundings(renderer, scene);
  const opening = createOpening(level.stage, carol, { renderer, scene, camera }, (dt, viewer) => void level.update(dt, viewer));
  const gameFrame = createGameFrame({ draw, world, level, carol, input, camera, interactButton, showPrompt, showViewHint, showGadgetHint });

  const pauseMenu = createPauseMenu(renderer.domElement);
  let isPlaying = false;
  const showPicture = () => (opening.isPlaying ? draw(carol.position, opening.exposure, opening.render) : draw(carol.position));

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    // the picture is lost with the old size, and nobody else draws it now
    if (isPaused()) showPicture();
  };
  // while it all gets ready the graphics card would keep the page waiting for seconds: play() sees to it in time
  addEventListener('resize', () => {
    if (isPlaying) resize();
  });
  resize();

  /** The player has left the menu and waits. */
  let isHurried = false;
  let hurry!: () => void;
  const hurried = new Promise<void>((done) => (hurry = () => done(void (isHurried = true))));
  const dressed = Promise.all([level.ready, carol.ready]).then(() => surroundings?.adopt());
  prepareReflections(renderer, [studioReflection(), streetReflection()]);
  // before the shaders, which are others with it: what is there, and then what arrives
  surroundings?.adopt();

  let warmed: Promise<void> | undefined;
  /**
   * Gets it all ready behind the menu, so that there is less to wait for later. rested: resolves once nothing runs there any more
   * that could be seen to stop; until then only models and pictures are seen to.
   */
  const warmUp = (rested: Promise<unknown> = hurried) =>
    (warmed ??= level.prepare(renderer, () => isHurried, dressed, Promise.race([rested, hurried])).then(() => (isHurried ? undefined : level.warmUp(renderer))));

  /** Loads and enters the game: from the beginning, or from where a saved one stopped. onEnter: the first picture is about to be seen. */
  async function play(from: Checkpoint | null, onEnter: () => void) {
    hurry();
    // a new game opens with the film; a saved one goes straight on
    await loadGame(new LoadingScreen(), progress, [warmUp(), ...(from ? [] : [opening.prepare()])], async () => {
      resize();
      await level.rehearse(renderer);
      if (from) level.resume(from, carol);
      else openFilmScreen();
      isPlaying = true;
      onEnter();
    });
    pauseMenu.enable();
    if (from) return showControls();
    opening.play(showControls);
  }

  function showControls() {
    const { jump, moveStick, lookStick } = touchControls;
    jump.hidden = moveStick.hidden = lookStick.hidden = !isTouchDevice();
  }

  const adaptResolution = createAdaptiveResolution(renderer);
  const timer = new THREE.Timer();
  const performanceMeter = createPerformanceMeter(renderer);
  // phones only: a computer draws as fast as its screen
  const isDue = isTouchDevice() ? createFrameLimit(TOUCH_FPS) : () => true;
  renderer.setAnimationLoop((now) => {
    // until then the menu has its own pictures
    if (!isPlaying || !isDue(now)) return;
    timer.update();
    if (isPaused()) return;
    performanceMeter.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    adaptResolution(timer.getDelta());
    surroundings?.update(dt, carol.position, [carol.model, carol.isSitting ? level.car : undefined], level.cull);
    if (opening.isPlaying) {
      opening.update(timer.getDelta());
      return showPicture();
    }
    followTalk(carol.position);
    showObjective(level.objective(carol.position));
    gameFrame(dt);
  });

  return { play, dressed, warmUp };
}
