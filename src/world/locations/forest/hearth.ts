import * as THREE from 'three';
import { dropLog, hearFire, strikeMatch } from '../../../audio/fire-sounds';
import type { Interactable } from '../../../core/interaction';
import type { Builder } from '../../shared/builder';
import type { LightSource } from '../../shared/light-pool';
import { createFire } from './fire';
import { LOGS_NEEDED, type Woodpile } from './firewood';

/** Seconds from the match to the first flame, and from there to a full fire. */
const MATCH = 1.1;
const CATCH = 7;

/** The cold fireplace: she lays the logs in it and lights them herself. */
export class Hearth implements Interactable {
  readonly position: THREE.Vector3;
  /** Seconds since she struck the match; null before. */
  private sinceMatch: number | null = null;
  private fire: ReturnType<typeof createFire>;
  private light: LightSource;
  private time = 0;
  /** Set each frame: from the floor above it is out of her reach. */
  isInReach = true;

  /** x, z: the middle of the hearth, which faces +x; y is how high the group stands. */
  constructor(builder: Builder, group: THREE.Group, private pile: Woodpile, look: THREE.Material[], x: number, z: number, y: number) {
    this.position = new THREE.Vector3(x + 0.45, y + 0.5, z);
    this.fire = createFire(builder.random, look);
    this.fire.group.position.set(x, 0.14, z);
    group.add(this.fire.group);
    this.light = builder.lights.add(0xff7a1e, 0, 12, [x + 0.8, 0.95 + y, z]); // out of the mouth of it, or the mantel would keep it off the wall above
    this.show();
  }

  get isLit() {
    return this.sinceMatch !== null;
  }

  /** What there is to do about the fire, for the objective. */
  get state() {
    return { carried: this.pile.carried, laid: this.pile.delivered, needed: LOGS_NEEDED, isLit: this.isLit };
  }

  /** From 0, cold, to 1, burning well. */
  get heat() {
    return this.sinceMatch === null ? 0 : THREE.MathUtils.smoothstep(this.sinceMatch, MATCH, MATCH + CATCH);
  }

  set isVisible(isVisible: boolean) {
    this.fire.group.visible = isVisible;
  }

  prompt() {
    if (!this.isInReach || this.isLit) return null;
    if (this.pile.carried) return 'Colocar a lenha na lareira';
    return this.pile.delivered >= LOGS_NEEDED ? 'Acender a lareira' : null;
  }

  use() {
    if (this.pile.carried) {
      const more = this.pile.handOver();
      for (let i = 0; i < more; i++) dropLog(1, i * 0.22);
    } else {
      this.sinceMatch = 0;
      strikeMatch();
    }
    this.show();
  }

  private show() {
    this.fire.lay(this.pile.delivered);
    this.fire.burn(this.heat);
  }

  /** loud: how well the hearth is heard from where she is, from 0 to 1. */
  update(dt: number, loud: number) {
    this.time += dt;
    const { heat, time } = this;
    hearFire(loud * heat);
    if (this.sinceMatch === null) return;
    this.sinceMatch += dt;
    if (heat < 1) this.fire.burn(heat);
    // the match flares before anything catches
    const match = 1.6 * THREE.MathUtils.smoothstep(this.sinceMatch, 0.3, 0.5) * (1 - heat);
    this.light.intensity = match + heat * (13 + Math.sin(time * 11) * 2.2 + Math.sin(time * 27) * 1.5);
  }
}
