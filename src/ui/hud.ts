import { settings } from '../menu/settings';

const subtitle = document.querySelector<HTMLDivElement>('#subtitle')!;
export const jumpButton = document.querySelector<HTMLButtonElement>('#jump')!;
export const interactButton = document.querySelector<HTMLButtonElement>('#interact')!;

let timer = 0;

export function showSubtitle(text: string, seconds: number) {
  subtitle.textContent = settings.subtitles ? text : '';
  clearTimeout(timer);
  timer = window.setTimeout(() => (subtitle.textContent = ''), seconds * 1000);
}
