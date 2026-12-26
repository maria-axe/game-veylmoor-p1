/** How far from the middle, as a share of the stick's own radius, it starts to count, is pushed fully, and makes her run. */
const DEAD = 0.18;
const FULL = 0.75;
const RUN = 1.05;

/** One of the two sticks on the screen of a phone, as on a game pad: the left one walks, the right one looks. */
export class Stick {
  private finger: number | null = null;
  private from = { x: 0, y: 0 };
  private x = 0;
  private y = 0;
  private knob: HTMLElement;

  /**
   * isLoose: the push is measured from where the thumb lands and not from the middle of the ring,
   * so that touching it off centre does not jerk the view.
   */
  constructor(private pad: HTMLElement, isLoose = false) {
    this.knob = pad.querySelector('i')!;
    pad.addEventListener('pointerdown', (e) => {
      if (this.finger !== null) return;
      this.finger = e.pointerId;
      const box = pad.getBoundingClientRect();
      this.from = isLoose ? { x: e.clientX, y: e.clientY } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      this.follow(e);
      // the thumb may slide off it and still steer
      pad.setPointerCapture(e.pointerId);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.finger) this.follow(e);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      pad.addEventListener(type, (e) => {
        if (e.pointerId === this.finger) this.letGo();
      });
    }
    addEventListener('blur', () => this.letGo());
  }

  private follow(e: PointerEvent) {
    const radius = this.pad.offsetWidth / 2;
    this.x = (e.clientX - this.from.x) / radius;
    this.y = (this.from.y - e.clientY) / radius;
    this.show();
  }

  private letGo() {
    this.finger = null;
    this.x = this.y = 0;
    this.show();
  }

  private show() {
    // the knob stays within the ring, however far the thumb goes
    const inside = Math.min(1, 0.5 / Math.max(this.far, 0.001));
    this.knob.style.translate = `${this.x * inside * 50}cqw ${-this.y * inside * 50}cqw`;
    this.pad.classList.toggle('run', this.isRunning);
  }

  private get far() {
    return Math.hypot(this.x, this.y);
  }

  get isHeld() {
    return this.finger !== null;
  }

  get isRunning() {
    return this.far > RUN;
  }

  /** x: right, y: forward. Length at most 1. */
  push() {
    const push = Math.min(1, Math.max(0, (this.far - DEAD) / (FULL - DEAD)));
    const scale = this.far ? push / this.far : 0;
    return { x: this.x * scale, y: this.y * scale };
  }
}
