import * as THREE from 'three';

/** Where her arm starts to be drawn, by the length of the upper arm from its joint: with her shoulder, or it would be seen to be hollow. */
const START = -0.6;
const ARM = /^Right(Shoulder|Arm|ForeArm|ForeArmTwist|Hand.*)$/;

/**
 * What she sees of herself: her right arm and hand alone, from the shoulder. Bending over something, the eyes of the
 * film would otherwise be full of her own chest.
 */
export class OwnEyes {
  private parts: { geometry: THREE.BufferGeometry; whole: THREE.BufferAttribute; arm: THREE.BufferAttribute }[] = [];
  private isOn = false;

  /** Call with the model still in its bind pose. */
  constructor(model: THREE.Object3D) {
    model.updateMatrixWorld(true);
    const at = (name: string) => model.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
    const [shoulder, elbow] = [at('RightArm'), at('RightForeArm')];
    const along = elbow.clone().sub(shoulder);
    const from = START * along.length();
    along.normalize();
    const point = new THREE.Vector3();
    model.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh || !mesh.geometry.index) return;
      const { geometry, skeleton } = mesh;
      const { position, skinIndex, skinWeight } = geometry.attributes;
      const isArm = skeleton.bones.map((bone) => ARM.test(bone.name));
      const share = (i: number) => [0, 1, 2, 3].reduce((sum, k) => sum + (isArm[skinIndex.getComponent(i, k)] ? skinWeight.getComponent(i, k) : 0), 0);
      const isBelow = (i: number) => point.fromBufferAttribute(position as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld).sub(shoulder).dot(along) > from;
      const whole = geometry.index!;
      const kept: number[] = [];
      for (let t = 0; t < whole.count; t += 3) {
        const corners = [0, 1, 2].map((k) => whole.getX(t + k));
        if (corners.every((i) => share(i) > 0.5 && isBelow(i))) kept.push(...corners);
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
