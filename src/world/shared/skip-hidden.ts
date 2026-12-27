import * as THREE from 'three';

let isOn = false;

/**
 * From then on what is hidden no longer has its place worked out in every frame, which three does for the whole
 * world, seen or not. It is told to catch up when it shows again. Call once everything is built: building reads
 * the places of hidden things too.
 */
export function skipHidden() {
  if (isOn) return;
  isOn = true;
  const { prototype } = THREE.Object3D;
  const update = prototype.updateMatrixWorld;
  prototype.updateMatrixWorld = function (force) {
    if (this.visible) update.call(this, force);
    else if (force) this.matrixWorldNeedsUpdate = true;
  };
}
