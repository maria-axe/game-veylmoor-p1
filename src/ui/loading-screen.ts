import { createBlood, splitLetters } from './menu/blood';

/** Where the blood runs over the rim of the bar: at how much of it, and which of the three pictures, with their heights for a width of 40. */
const DRIPS = [
  { at: 0.09, picture: 1 },
  { at: 0.2, picture: 3 },
  { at: 0.33, picture: 2 },
  { at: 0.52, picture: 1 },
  { at: 0.58, picture: 3 },
  { at: 0.74, picture: 2 },
  { at: 0.9, picture: 3 },
];
const HEIGHTS = [78, 110, 60];

/** The groove of the bar, as shares of its picture: where it begins, and how long it is. */
const GROOVE = { from: 0.062, length: 0.876 };
/** How often the pace of the blood is looked at, in milliseconds. */
const LOOK = 100;
/** Within this much of where it may go the blood slows down, and it never quite stops: at least this share of its pace. */
const SLOWS = 0.12;
const LEAST = 0.08;

/** One of them, dry until it is let run. */
function createDrip(bar: HTMLElement, at: number, picture: number) {
  const drip = document.createElement('div');
  drip.className = 'drip';
  drip.style.left = `${(GROOVE.from + at * GROOVE.length) * 100 - 3.33}%`;
  drip.style.aspectRatio = `40 / ${HEIGHTS[picture - 1]}`;
  const blood = document.createElement('i');
  blood.style.backgroundImage = `url('textures/menu/bar-drip-${picture}.webp')`;
  drip.append(blood);
  bar.append(drip);
  return { at, run: () => drip.classList.add('runs') };
}

/**
 * Blood that runs along the groove. It is one animation of the browser from end to end, which goes on while the page is held up;
 * only its pace is changed, and seldom: started anew each time, it would not get on while the graphics card is busy.
 */
function createFlow(bar: HTMLElement) {
  const find = (part: string) => bar.querySelector<HTMLElement>(part)!;
  const [start, end] = [GROOVE.from, GROOVE.from + GROOVE.length];
  // the cover of the picture is drawn aside while the picture stands still; the front is a picture 4% as wide
  const move = (part: string, to: (at: number) => number) =>
    find(part).animate([start, end].map((at) => ({ transform: `translateX(${to(at) * 100}%)` })), { duration: 1000, fill: 'both' });
  const parts = [move('.blood', (at) => at - 1.0125), move('.blood i', (at) => 1.0125 - at), move('.front', (at) => at * 25 - 0.94)];
  parts.forEach((part) => part.pause());
  let pace = 0;
  return {
    /** From 0 to 1. */
    get at() {
      return Math.min(1, Number(parts[0].currentTime ?? 0) / 1000);
    },
    /** In bars a second. */
    run(to: number) {
      if (pace && Math.abs(to / pace - 1) < 0.3) return;
      for (const part of parts) {
        part.updatePlaybackRate(to);
        if (!pace) part.play();
      }
      pace = to;
    },
    finished: () => parts[0].finished,
  };
}

/** The blood bar shown between the menu and the game. */
export class LoadingScreen {
  private screen = document.querySelector<HTMLDivElement>('#loading')!;
  private text = document.querySelector<HTMLParagraphElement>('#loading-text')!;
  private title = document.querySelector<HTMLElement>('#loading-title')!;
  private blood = createBlood(this.title, splitLetters(this.title));
  private bar = document.querySelector<HTMLDivElement>('#loading-bar')!;
  private flow = createFlow(this.bar);
  /** How far the blood may go. */
  private limit = 0;
  private pace = 0.1;
  private watch = 0;
  private drips = DRIPS.map(({ at, picture }) => createDrip(this.bar, at, picture));

  /** pace: how fast the blood runs at most, in bars a second. */
  show(pace: number) {
    this.pace = pace;
    this.screen.hidden = false;
    this.blood.fill();
    this.watch = window.setInterval(() => this.look(), LOOK);
  }

  hide() {
    clearInterval(this.watch);
    this.screen.hidden = true;
  }

  say(text: string) {
    this.text.textContent = text;
  }

  /** Lets the blood run on to "limit" (0 to 1); it takes its time and never runs back. */
  fill(limit: number) {
    this.limit = Math.max(this.limit, limit);
    this.bar.setAttribute('aria-valuenow', String(Math.round(this.limit * 100)));
  }

  /** Lets the blood run to the end, at so many bars a second. Resolves once it is there. */
  async finish(pace: number) {
    this.fill(1);
    clearInterval(this.watch);
    this.flow.run(pace);
    this.watch = window.setInterval(() => this.drip(), LOOK);
    await this.flow.finished();
  }

  private look() {
    const left = this.limit - this.flow.at;
    this.flow.run(this.pace * Math.min(1, Math.max(LEAST, left / SLOWS)));
    this.drip();
  }

  /** What runs over the rim does so once the blood is there. */
  private drip() {
    while (this.drips[0]?.at < this.flow.at) this.drips.shift()!.run();
  }
}
