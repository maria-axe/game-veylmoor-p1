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

/** The quiet line that says what E (or the hand button) would do; null hides it. */
export function showPrompt(text: string | null) {
  prompt.hidden = text === null;
  if (text !== null && promptText.textContent !== text) promptText.textContent = text;
}

let timer = 0;

export function showSubtitle(text: string, seconds: number) {
  subtitle.textContent = settings.subtitles ? text : '';
  clearTimeout(timer);
  timer = window.setTimeout(() => (subtitle.textContent = ''), seconds * 1000);
}
