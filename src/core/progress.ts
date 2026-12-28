/** What the game does before it can be entered, and how many seconds each part takes, about, on a first visit. */
const SECONDS = { models: 7, shaders: 14, pictures: 2, drawing: 6 };
export type Step = keyof typeof SECONDS;

const total = Object.values(SECONDS).reduce((sum, seconds) => sum + seconds, 0);

/** How far the game is on its way to being ready, by what has really been done. */
export class Progress {
  private done: Record<Step, number> = { models: 0, shaders: 0, pictures: 0, drawing: 0 };
  /** Called whenever there is something new. */
  onChange?: () => void;

  /** share: how much of that step is done, from 0 to 1; it never goes back. */
  set(step: Step, share: number) {
    if (share <= this.done[step]) return;
    this.done[step] = share;
    this.onChange?.();
  }

  /** From 0 to 1. */
  get share() {
    return (Object.keys(SECONDS) as Step[]).reduce((sum, step) => sum + SECONDS[step] * this.done[step], 0) / total;
  }

  /** How many seconds are left, about. */
  get left() {
    return (1 - this.share) * total;
  }
}
