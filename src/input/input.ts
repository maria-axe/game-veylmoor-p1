import { hold } from '../core/hold';
import { settings } from '../core/settings';

/** Keyboard, mouse and touch turned into the same actions. */
export class Input {
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private interactPressed = false;
  private jumpPressed = false;
  private vehiclePressed = false;
  private viewPressed = false;
  private brakeHeld = false;
  private moveTouch: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private lookTouch: { id: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, button: HTMLButtonElement, jumpButton: HTMLButtonElement, viewButton: HTMLButtonElement) {
    viewButton.addEventListener('pointerdown', () => (this.viewPressed = true));
    jumpButton.addEventListener('pointerdown', () => {
      this.jumpPressed = true;
      this.brakeHeld = true;
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) jumpButton.addEventListener(type, () => (this.brakeHeld = false));
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat) this.interactPressed = true;
      if (e.code === 'Space' && !e.repeat) this.jumpPressed = true;
      if (e.code === 'KeyC' && !e.repeat) this.viewPressed = true;
      if (e.code === 'KeyF' && !e.repeat) this.vehiclePressed = true;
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
    if (hold.isTalking) return { x: 0, y: 0 };
    const held = (...codes: string[]) => Number(codes.some((code) => this.keys.has(code)));
    let x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    let y = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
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

  /** Space, or the same button on touch, held down. */
  braking() {
    return this.keys.has('Space') || this.brakeHeld;
  }

  takeJump() {
    const pressed = this.jumpPressed;
    this.jumpPressed = false;
    return pressed && !hold.isTalking;
  }

  /** C: the other way of seeing her in the car. */
  takeView() {
    const pressed = this.viewPressed;
    this.viewPressed = false;
    return pressed;
  }

  takeLook() {
    const look = { x: this.lookX * settings.sensitivity, y: this.lookY * settings.sensitivity };
    this.lookX = this.lookY = 0;
    return look;
  }

  /** F: into the car and out of it. */
  takeVehicle() {
    const pressed = this.vehiclePressed;
    this.vehiclePressed = false;
    return pressed && !hold.isTalking;
  }

  takeInteract() {
    const pressed = this.interactPressed;
    this.interactPressed = false;
    return pressed && !hold.isTalking;
  }
}
