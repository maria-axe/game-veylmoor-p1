import { later } from '../core/pause';
import { settings } from '../core/settings';

const subtitle = document.querySelector<HTMLDivElement>('#subtitle')!;
const jumpButton = document.querySelector<HTMLButtonElement>('#jump')!;
/** On touch: the left thumb walks and drives, the right one looks. */
const moveStick = document.querySelector<HTMLDivElement>('#move-stick')!;
const lookStick = document.querySelector<HTMLDivElement>('#look-stick')!;
export const interactButton = document.querySelector<HTMLButtonElement>('#interact')!;

const viewButton = document.querySelector<HTMLButtonElement>('#view')!;
const gadgetButton = document.querySelector<HTMLButtonElement>('#gadget')!;
/** Everything there is to touch, for the input. */
export const touchControls = { interact: interactButton, jump: jumpButton, view: viewButton, gadget: gadgetButton, moveStick, lookStick };
const viewHint = document.querySelector<HTMLDivElement>('#view-hint')!;
const gadgetHint = document.querySelector<HTMLDivElement>('#gadget-hint')!;

/** A quiet line under the prompt for a key of its own, and its button on touch; null hides both. */
function showHint(hint: HTMLElement, button: HTMLElement, text: string | null, isTouch: boolean) {
  hint.hidden = text === null;
  button.hidden = text === null || !isTouch;
  if (text !== null && hint.lastElementChild!.textContent !== text) hint.lastElementChild!.textContent = text;
}

/** What L would do with her flashlight. */
export function showGadgetHint(text: string | null, isTouch: boolean) {
  showHint(gadgetHint, gadgetButton, text, isTouch);
  if (text !== null && gadgetButton.textContent !== text) gadgetButton.textContent = text;
}

/** In the car: what C would change to, and the button on touch; null hides both. */
export function showViewHint(text: string | null, isTouch: boolean) {
  showHint(viewHint, viewButton, text, isTouch);
  // in the car the jump button is the brake
  const jumps = text === null ? 'Pular' : 'Frear';
  if (jumpButton.textContent !== jumps) jumpButton.textContent = jumps;
}

const prompt = document.querySelector<HTMLDivElement>('#prompt')!;
const promptText = prompt.querySelector('span')!;
const promptKey = prompt.querySelector('kbd')!;

/** The quiet line that says what E (or the hand button) would do; null hides it. */
export function showPrompt(text: string | null, key = 'E') {
  prompt.hidden = text === null;
  if (promptKey.textContent !== key) promptKey.textContent = key;
  if (text !== null && promptText.textContent !== text) promptText.textContent = text;
}

const objective = document.querySelector<HTMLDivElement>('#objective')!;
const objectiveText = objective.querySelector('span')!;

/** The next thing to do, top left; nothing when there is none. */
export function showObjective(text: string) {
  objective.hidden = !text;
  if (objectiveText.textContent !== text) objectiveText.textContent = text;
}

const dark = document.querySelector<HTMLDivElement>('#fade')!;

/** The screen goes slowly black, or comes back. */
export function fade(isDark: boolean) {
  dark.classList.toggle('on', isDark);
}

let clear = () => {};

export function showSubtitle(text: string, seconds: number) {
  subtitle.textContent = settings.subtitles ? text : '';
  clear();
  clear = later(() => (subtitle.textContent = ''), seconds);
}
