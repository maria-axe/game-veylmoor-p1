import { createBlood, splitLetters } from './menu/blood';

/** The blood bar shown between the menu and the game. */
export class LoadingScreen {
  private screen = document.querySelector<HTMLDivElement>('#loading')!;
  private text = document.querySelector<HTMLParagraphElement>('#loading-text')!;
  private title = document.querySelector<HTMLElement>('#loading-title')!;
  private blood = createBlood(this.title, splitLetters(this.title));
  private bar = document.querySelector<HTMLDivElement>('#loading-bar')!;

  show() {
    this.screen.hidden = false;
    this.blood.fill();
    this.bar.getBoundingClientRect(); // draw the empty bar before it starts filling
  }

  hide() {
    this.screen.hidden = true;
  }

  say(text: string) {
    this.text.textContent = text;
  }

  /**
   * Fills the bar up to "value" (0 to 1) in the given time. It is a CSS animation on
   * transform, so it keeps going while the game is busy preparing the scene.
   */
  fill(value: number, seconds: number) {
    this.bar.style.setProperty('--time', `${seconds}s`);
    this.bar.style.setProperty('--value', String(value));
    this.bar.setAttribute('aria-valuenow', String(Math.round(value * 100)));
  }
}
