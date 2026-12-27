import * as THREE from 'three';

/** The sleeve is seen from here down, in the file: above it is her shoulder, right under her eyes. */
const SLEEVE = 1.22;

/**
 * What she sees of herself: her right arm and hand alone. Bending over something, the eyes of the
 * film would otherwise be full of her own chest.
 */
export class OwnEyes {
  private parts: { geometry: THREE.BufferGeometry; whole: THREE.BufferAttribute; arm: THREE.BufferAttribute }[] = [];
  private isOn = false;

  constructor(model: THREE.Object3D) {
    model.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh || !mesh.geometry.index) return;
      const { geometry, skeleton } = mesh;
      const { position, skinIndex, skinWeight } = geometry.attributes;
      const isArm = skeleton.bones.map((bone) => /^Right(Arm|ForeArm|Hand)$/.test(bone.name));
      const share = (i: number) => [0, 1, 2, 3].reduce((sum, k) => sum + (isArm[skinIndex.getComponent(i, k)] ? skinWeight.getComponent(i, k) : 0), 0);
      const whole = geometry.index!;
      const kept: number[] = [];
      for (let t = 0; t < whole.count; t += 3) {
        const corners = [0, 1, 2].map((k) => whole.getX(t + k));
        if (corners.every((i) => share(i) > 0.6 && position.getY(i) < SLEEVE)) kept.push(...corners);
      }
      this.parts.push({ geometry, whole, arm: new THREE.BufferAttribute(new Uint32Array(kept), 1) });
    });
  }

  show(isOn: boolean) {
    if (isOn === this.isOn) return;
    this.isOn = isOn;
    for (const { geometry, whole, arm } of this.parts) geometry.setIndex(isOn ? arm : whole);
  }
}
