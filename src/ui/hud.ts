import { settings } from '../core/settings';

const subtitle = document.querySelector<HTMLDivElement>('#subtitle')!;
export const jumpButton = document.querySelector<HTMLButtonElement>('#jump')!;
export const interactButton = document.querySelector<HTMLButtonElement>('#interact')!;

export const viewButton = document.querySelector<HTMLButtonElement>('#view')!;
const viewHint = document.querySelector<HTMLDivElement>('#view-hint')!;

/** In the car: what C would change to, and the button on touch; null hides both. */
export function showViewHint(text: string | null, isTouch: boolean) {
  viewHint.hidden = text === null;
  viewButton.hidden = text === null || !isTouch;
  // in the car the jump button is the brake
  const jumps = text === null ? 'Pular' : 'Frear';
  if (jumpButton.textContent !== jumps) jumpButton.textContent = jumps;
  if (text !== null && viewHint.lastElementChild!.textContent !== text) viewHint.lastElementChild!.textContent = text;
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

/** The next thing to do, top left. */
export function showObjective(text: string) {
  objective.hidden = false;
  if (objectiveText.textContent !== text) objectiveText.textContent = text;
}

const dark = document.querySelector<HTMLDivElement>('#fade')!;

/** The last word of the story so far, over the black. */
export function showEnding() {
  const ending = document.querySelector<HTMLDivElement>('#ending')!;
  document.exitPointerLock();
  ending.hidden = false;
  ending.querySelector('button')!.addEventListener('click', () => location.reload());
}

/** The screen goes slowly black, or comes back. */
export function fade(isDark: boolean) {
  dark.classList.toggle('on', isDark);
}

let timer = 0;

export function showSubtitle(text: string, seconds: number) {
  subtitle.textContent = settings.subtitles ? text : '';
  clearTimeout(timer);
  timer = window.setTimeout(() => (subtitle.textContent = ''), seconds * 1000);
}
