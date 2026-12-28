import { isPaused, setPaused } from '../../core/pause';
import { loadCheckpoint, type Checkpoint } from '../../core/save';
import { isTouchDevice } from '../../core/settings';
import { lockPointer, onPointerLost, releasePointer } from '../../input/pointer';
import { enterFullScreen, keepsEscape } from '../full-screen';
import { createBlood, splitLetters } from './blood';
import { skipIntroOnce } from './return';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const PLACES: Record<Checkpoint, string> = {
  garage: 'the garage of the building',
  town: 'the gas station in town',
  road: 'the road through the woods',
  station: 'the old gas station',
  cabin: 'the end of the road, near the cabin',
};

/** Seconds a tab has to close before it is taken that the browser will not do it. */
const CLOSES = 0.6;

/** The menu over the game: Escape, or its button on touch. canvas: what the mouse is given back to. */
export function createPauseMenu(canvas: HTMLCanvasElement) {
  const screen = find('#pause');
  const button = find('#pause-button');
  const leave = find('#leave');
  const title = find('#pause h2');
  const blood = createBlood(title, splitLetters(title));
  /** Escape left the full screen as well, where the page cannot have that key. */
  let hasLeftFullScreen = false;
  let isEnabled = false;
  /** What to do once the player is sure. */
  let go = () => {};

  function open() {
    if (!isEnabled || isPaused()) return;
    setPaused(true);
    releasePointer();
    screen.hidden = false;
    blood.fill();
    find('#resume').focus({ preventScroll: true });
  }

  function resume() {
    screen.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
    if (hasLeftFullScreen) enterFullScreen();
    hasLeftFullScreen = false;
    setPaused(false);
    // the mouse goes back to the view, unless there is something in the game to click on
    if (!isTouchDevice() && !document.querySelector('#choices:not([hidden]), #floors:not([hidden])')) lockPointer(canvas);
  }

  function ask(question: string, then: () => void) {
    const saved = loadCheckpoint();
    find('#leave h2').textContent = question;
    find('#leave p').textContent = saved ? `"Continue" will take you back to ${PLACES[saved]}.` : 'Nothing is saved yet: you would start a new game.';
    go = then;
    leave.hidden = false;
  }

  button.addEventListener('click', open);
  find('#resume').addEventListener('click', resume);
  find('#to-menu').addEventListener('click', () => ask('Back to the main menu?', () => {
    skipIntroOnce();
    // a fresh page: the whole world goes back to how it was
    location.reload();
  }));
  find('#quit').addEventListener('click', () => ask('Quit the game?', () => {
    skipIntroOnce();
    // browsers let a page close its tab only if nothing else was open in it before: in the others this one says goodbye, and lets go of the game
    window.close();
    setTimeout(() => location.replace('bye.html'), CLOSES * 1000);
  }));
  find('#sure').addEventListener('click', () => go());

  onPointerLost(open);
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement || !isEnabled) return;
    hasLeftFullScreen = !keepsEscape;
    open();
  });
  addEventListener('keydown', (event) => {
    // another panel was open and has just been closed with it
    if (event.code !== 'Escape' || event.repeat || event.defaultPrevented) return;
    if (isPaused()) resume();
    else open();
  });

  return {
    /** From now on there is a game to pause. */
    enable() {
      isEnabled = true;
      button.hidden = !isTouchDevice();
    },
  };
}
