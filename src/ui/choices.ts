import { isPaused } from '../core/pause';
import { lockPointer, releasePointer } from '../input/pointer';

const box = document.querySelector<HTMLDivElement>('#choices')!;
/** What had the mouse before the answers took it, and gets it back. */
let held: Element | null = null;

addEventListener('keydown', ({ key }) => {
  if (!box.hidden && !isPaused()) box.querySelector<HTMLButtonElement>(`[data-key="${CSS.escape(key)}"]`)?.click();
});

/** What she can answer: picked with a click of the mouse, a tap or its number. */
export function showChoices(options: string[], chosen: (index: number) => void) {
  // the mouse is needed back to click on them
  held = document.pointerLockElement;
  releasePointer();
  box.replaceChildren(
    ...options.map((text, i) => {
      const button = document.createElement('button');
      const key = document.createElement('kbd');
      button.dataset.key = key.textContent = String(i + 1);
      button.append(key, text);
      button.addEventListener('click', () => {
        if (box.hidden) return;
        hideChoices();
        chosen(i);
      });
      return button;
    }),
  );
  box.hidden = false;
}

export function hideChoices() {
  box.hidden = true;
  if (held) lockPointer(held);
  held = null;
}
