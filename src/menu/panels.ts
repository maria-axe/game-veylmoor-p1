/** Painéis de controles e créditos. */
export function setupPanels() {
  const panels = document.querySelectorAll<HTMLElement>('.panel');
  const closeAll = () => panels.forEach((panel) => (panel.hidden = true));
  document.querySelectorAll<HTMLElement>('[data-open]').forEach((button) =>
    button.addEventListener('click', () => {
      closeAll();
      document.getElementById(button.dataset.open!)!.hidden = false;
    }),
  );
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', closeAll));
  addEventListener('keydown', (e) => e.code === 'Escape' && closeAll());
}
