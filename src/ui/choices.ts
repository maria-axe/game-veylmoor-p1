const box = document.querySelector<HTMLDivElement>('#choices')!;
let pick: ((index: number) => void) | null = null;

/** What she can answer: click, tap or press its number. */
export function showChoices(options: string[], chosen: (index: number) => void) {
  // the mouse is needed back to click on them
  document.exitPointerLock();
  pick = chosen;
  box.replaceChildren(
    ...options.map((text, i) => {
      const button = document.createElement('button');
      const key = document.createElement('kbd');
      key.textContent = String(i + 1);
      button.append(key, text);
      button.addEventListener('click', () => choose(i));
      return button;
    }),
  );
  box.hidden = false;
}

function choose(index: number) {
  if (!pick || index >= box.childElementCount) return;
  const chosen = pick;
  pick = null;
  box.hidden = true;
  chosen(index);
}

addEventListener('keydown', (event) => {
  const number = /^(Digit|Numpad)([1-9])$/.exec(event.code);
  if (number && !event.repeat) choose(Number(number[2]) - 1);
});
