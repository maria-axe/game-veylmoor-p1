const box = document.querySelector<HTMLDivElement>('#choices')!;

/** What she can answer: picked with a click of the mouse, or a tap. */
export function showChoices(options: string[], chosen: (index: number) => void) {
  // the mouse is needed back to click on them
  document.exitPointerLock();
  box.replaceChildren(
    ...options.map((text, i) => {
      const button = document.createElement('button');
      button.textContent = text;
      button.addEventListener('click', () => {
        if (box.hidden) return;
        box.hidden = true;
        chosen(i);
      });
      return button;
    }),
  );
  box.hidden = false;
}
