import { settings } from '../core/settings';

const subtitle = document.querySelector<HTMLDivElement>('#subtitle')!;
export const jumpButton = document.querySelector<HTMLButtonElement>('#jump')!;
export const interactButton = document.querySelector<HTMLButtonElement>('#interact')!;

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
