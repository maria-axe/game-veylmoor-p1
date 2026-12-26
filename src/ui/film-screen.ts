const screen = document.querySelector<HTMLDivElement>('#film')!;
const black = screen.querySelector<HTMLDivElement>('.black')!;

/** The bars, grain and dark corners of the picture while the film plays; it starts out black. */
export function openFilmScreen() {
  screen.hidden = false;
  document.body.classList.add('in-film');
  cutToBlack(true);
}

/** Out of black into the game, the bars drawing back. */
export function closeFilmScreen(seconds: number) {
  document.body.classList.remove('in-film');
  screen.classList.add('closing');
  cutToBlack(false, seconds);
  setTimeout(() => {
    screen.hidden = true;
    screen.classList.remove('closing');
  }, seconds * 1000);
}

/** Cuts to black or out of it: at once, or over some seconds. */
export function cutToBlack(isBlack: boolean, seconds = 0) {
  black.style.transitionDuration = `${seconds}s`;
  // makes the browser take the new duration before the new value
  void black.offsetWidth;
  black.style.opacity = isBlack ? '1' : '0';
}
