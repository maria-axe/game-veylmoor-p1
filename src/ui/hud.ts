import { settings } from '../core/settings';

const subtitle = document.querySelector<HTMLDivElement>('#subtitle')!;
export const jumpButton = document.querySelector<HTMLButtonElement>('#jump')!;
/** Where the thumb walks and drives, on touch. */
export const stick = document.querySelector<HTMLDivElement>('#stick')!;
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

let timer = 0;

export function showSubtitle(text: string, seconds: number) {
  subtitle.textContent = settings.subtitles ? text : '';
  clearTimeout(timer);
  timer = window.setTimeout(() => (subtitle.textContent = ''), seconds * 1000);
}
