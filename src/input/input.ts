import { onPause } from '../core/pause';
import { settings } from '../core/settings';
import { lockPointer } from './pointer';
import { Stick } from './stick';

/** How fast the right stick, pushed fully, turns the view: as many pixels of the mouse in a second. */
const TURN = 1000;
const TILT = 450;

/** What there is to touch on the screen. */
export interface TouchControls {
  interact: HTMLElement;
  jump: HTMLElement;
  view: HTMLElement;
  gadget: HTMLElement;
  moveStick: HTMLElement;
  lookStick: HTMLElement;
}

/** Keyboard, mouse and touch turned into the same actions. */
export class Input {
  private keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private interactPressed = false;
  private jumpPressed = false;
  private vehiclePressed = false;
  private viewPressed = false;
  private gadgetPressed = false;
  private brakeHeld = false;
  private moveStick: Stick;
  private lookStick: Stick;
  private lookTouch: { id: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, { interact, jump, view, gadget, moveStick, lookStick }: TouchControls) {
    this.moveStick = new Stick(moveStick);
    this.lookStick = new Stick(lookStick, true);
    view.addEventListener('pointerdown', () => (this.viewPressed = true));
    gadget.addEventListener('pointerdown', () => (this.gadgetPressed = true));
    jump.addEventListener('pointerdown', () => {
      this.jumpPressed = true;
      this.brakeHeld = true;
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) jump.addEventListener(type, () => (this.brakeHeld = false));
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyE' && !e.repeat) this.interactPressed = true;
      if (e.code === 'Space' && !e.repeat) this.jumpPressed = true;
      if (e.code === 'KeyC' && !e.repeat) this.viewPressed = true;
      if (e.code === 'KeyL' && !e.repeat) this.gadgetPressed = true;
      if (e.code === 'KeyF' && !e.repeat) this.vehiclePressed = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    onPause(() => this.forget());
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      // on Linux the browser sometimes reports a huge jump: ignore it
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    canvas.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      lockPointer(canvas);
    });
    interact.addEventListener('pointerdown', () => (this.interactPressed = true));

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.lookTouch ??= { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.lookTouch?.id === e.pointerId) {
        this.lookX += (e.clientX - this.lookTouch.x) * 2;
        this.lookY += (e.clientY - this.lookTouch.y) * 2;
        this.lookTouch.x = e.clientX;
        this.lookTouch.y = e.clientY;
      }
    });
    const end = (e: PointerEvent) => {
      if (this.lookTouch?.id === e.pointerId) this.lookTouch = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /** What was pressed in the menu is not meant for the game, nor is what was held as it opened. */
  private forget() {
    this.keys.clear();
    this.lookX = this.lookY = 0;
    this.interactPressed = this.jumpPressed = this.vehiclePressed = this.viewPressed = this.gadgetPressed = this.brakeHeld = false;
  }

  /** x: right, y: forward. Length at most 1. */
  move(): { x: number; y: number } {
    const held = (...codes: string[]) => Number(codes.some((code) => this.keys.has(code)));
    let x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    let y = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
    if (this.moveStick.isHeld) ({ x, y } = this.moveStick.push());
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length };
  }

  /** Shift on the keyboard; on touch, push the left stick past its ring. */
  running() {
    if (this.moveStick.isHeld) return this.moveStick.isRunning;
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  /** Space, or the same button on touch, held down. */
  braking() {
    return this.keys.has('Space') || this.brakeHeld;
  }

  takeJump() {
    const pressed = this.jumpPressed;
    this.jumpPressed = false;
    return pressed;
  }

  /** C: the other way of seeing her in the car. */
  takeView() {
    const pressed = this.viewPressed;
    this.viewPressed = false;
    return pressed;
  }

  /** L: the flashlight, put away or lit again. */
  takeGadget() {
    const pressed = this.gadgetPressed;
    this.gadgetPressed = false;
    return pressed;
  }

  /** dt: the stick turns the view for as long as it is pushed, the mouse and the finger only as far as they went. */
  takeLook(dt: number) {
    const push = this.lookStick.push();
    // gentle near the middle, to aim; quick at the edge
    const force = Math.hypot(push.x, push.y) * dt;
    this.lookX += push.x * force * TURN;
    this.lookY -= push.y * force * TILT;
    const look = { x: this.lookX * settings.sensitivity, y: this.lookY * settings.sensitivity };
    this.lookX = this.lookY = 0;
    return look;
  }

  /** F: into the car and out of it. */
  takeVehicle() {
    const pressed = this.vehiclePressed;
    this.vehiclePressed = false;
    return pressed;
  }

  takeInteract() {
    const pressed = this.interactPressed;
    this.interactPressed = false;
    return pressed;
  }
}
