import { settings } from '../core/settings';

/** Keyboard, mouse and touch turned into the same actions. */
export class Input {
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private interactPressed = false;
  private jumpPressed = false;
  private moveTouch: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private lookTouch: { id: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, button: HTMLButtonElement, jumpButton: HTMLButtonElement) {
    jumpButton.addEventListener('pointerdown', () => (this.jumpPressed = true));
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat) this.interactPressed = true;
      if (e.code === 'Space' && !e.repeat) this.jumpPressed = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      // on Linux the browser sometimes reports a huge jump: ignore it
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    canvas.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      // raw mouse, without the system's acceleration; not every system allows it
      const locking: Promise<void> | undefined = canvas.requestPointerLock({ unadjustedMovement: true });
      locking?.catch(() => canvas.requestPointerLock());
    });
    button.addEventListener('pointerdown', () => (this.interactPressed = true));

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      canvas.setPointerCapture(e.pointerId);
      const touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (e.clientX < innerWidth / 2) this.moveTouch ??= { ...touch, dx: 0, dy: 0 };
      else this.lookTouch ??= touch;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.moveTouch?.id === e.pointerId) {
        this.moveTouch.dx = e.clientX - this.moveTouch.x;
        this.moveTouch.dy = e.clientY - this.moveTouch.y;
      } else if (this.lookTouch?.id === e.pointerId) {
        this.lookX += (e.clientX - this.lookTouch.x) * 2;
        this.lookY += (e.clientY - this.lookTouch.y) * 2;
        this.lookTouch.x = e.clientX;
        this.lookTouch.y = e.clientY;
      }
    });
    const end = (e: PointerEvent) => {
      if (this.moveTouch?.id === e.pointerId) this.moveTouch = null;
      if (this.lookTouch?.id === e.pointerId) this.lookTouch = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /** x: right, y: forward. Length at most 1. */
  move(): { x: number; y: number } {
    let x = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
    let y = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
    if (this.moveTouch) {
      x = this.moveTouch.dx / 60;
      y = -this.moveTouch.dy / 60;
    }
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length };
  }

  /** Shift on the keyboard; on touch, drag the finger far. */
  running() {
    if (this.moveTouch) return Math.hypot(this.moveTouch.dx, this.moveTouch.dy) > 110;
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  takeJump() {
    const pressed = this.jumpPressed;
    this.jumpPressed = false;
    return pressed;
  }

  takeLook() {
    const look = { x: this.lookX * settings.sensitivity, y: this.lookY * settings.sensitivity };
    this.lookX = this.lookY = 0;
    return look;
  }

  takeInteract() {
    const pressed = this.interactPressed;
    this.interactPressed = false;
    return pressed;
  }
}
