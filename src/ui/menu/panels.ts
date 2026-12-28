/** The panels opened from the buttons of the menus: settings, controls, credits and whatever asks to be sure. */
export function setupPanels() {
  const panels = [...document.querySelectorAll<HTMLElement>('.panel[role=dialog]')];
  const closeAll = () => panels.forEach((panel) => (panel.hidden = true));
  document.querySelectorAll<HTMLElement>('[data-open]').forEach((button) =>
    button.addEventListener('click', () => {
      closeAll();
      document.getElementById(button.dataset.open!)!.hidden = false;
    }),
  );
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', closeAll));
  addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || panels.every((panel) => panel.hidden)) return;
    // the key is used up: it does not close the menu below as well
    event.preventDefault();
    closeAll();
  });
}
