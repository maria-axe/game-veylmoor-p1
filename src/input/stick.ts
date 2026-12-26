/** How far from the middle, as a share of the stick's own radius, it starts to count, is pushed fully, and makes her run. */
const DEAD = 0.18;
const FULL = 0.75;
const RUN = 1.05;

/** The stick on the screen of a phone, as on a game pad: forward, back and to both sides. */
export class Stick {
  private finger: number | null = null;
  private x = 0;
  private y = 0;
  private knob: HTMLElement;

  constructor(private pad: HTMLElement) {
    this.knob = pad.querySelector('i')!;
    pad.addEventListener('pointerdown', (e) => {
      if (this.finger !== null) return;
      this.finger = e.pointerId;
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
    const box = this.pad.getBoundingClientRect();
    const radius = box.width / 2;
    this.x = (e.clientX - box.left - radius) / radius;
    this.y = (box.top + radius - e.clientY) / radius;
    this.show();
  }

  private letGo() {
    this.finger = null;
    this.x = this.y = 0;
    this.show();
  }

  private show() {
    // the knob stays within the ring, however far the thumb goes
    const inside = Math.min(1, 0.7 / Math.max(this.far, 0.001));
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
  move() {
    const push = Math.min(1, Math.max(0, (this.far - DEAD) / (FULL - DEAD)));
    const scale = this.far ? push / this.far : 0;
    return { x: this.x * scale, y: this.y * scale };
  }
}
