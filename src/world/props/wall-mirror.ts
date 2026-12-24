import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { isTouchDevice } from '../../core/settings';
import type { Builder, Vec3 } from '../shared/builder';

interface MirrorOptions {
  size: [number, number];
  position: Vec3;
  turn: number;
  color: number;
  /** Reflection resolution on computer and on touch devices. */
  resolution: { desktop: [number, number]; touch: [number, number] };
}

/** On phones the reflection is redrawn every other frame: it costs a second drawing of the house. */
function reflectEveryOtherFrame(glass: Reflector) {
  const reflect = glass.onBeforeRender;
  let last = 0;
  let skip = false;
  glass.onBeforeRender = (...args) => {
    const now = performance.now();
    // never skip the first frame after being out of sight: it would show an old picture
    skip = now - last < 100 && !skip;
    last = now;
    if (!skip) reflect.apply(glass, args);
  };
}

/** A real mirror. It draws the house a second time, so hide it when it cannot be seen. */
export class WallMirror {
  private glass: Reflector;

  constructor(builder: Builder, { size, position, turn, color, resolution }: MirrorOptions) {
    const [textureWidth, textureHeight] = isTouchDevice() ? resolution.touch : resolution.desktop;
    this.glass = new Reflector(new THREE.PlaneGeometry(...size), { color, textureWidth, textureHeight });
    this.glass.position.set(...position);
    this.glass.rotation.y = turn;
    this.glass.userData.isDynamic = true;
    if (isTouchDevice()) reflectEveryOtherFrame(this.glass);
    builder.scene.add(this.glass);
    builder.mirrors.push(this.glass);
  }

  get position() {
    return this.glass.position;
  }

  set visible(isVisible: boolean) {
    this.glass.visible = isVisible;
  }
}
