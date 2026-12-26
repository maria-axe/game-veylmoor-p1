import * as THREE from 'three';
import { tip } from './tip';

/** How far the neck and the head turn together, to the side and up or down. */
const [ASIDE, TILT] = [1.15, 0.55];

/** Turns her head to what she looks at, over whatever the clips are doing. */
export class Gaze {
  private bones: THREE.Object3D[];
  private before: THREE.Quaternion[] = [];
  private yaw = 0;
  private pitch = 0;

  constructor(model: THREE.Object3D) {
    this.bones = ['neck', 'Head'].map((name) => model.getObjectByName(name)!);
  }

  /** Gives the bones back to the clips, which do not set again what has not changed. */
  release() {
    this.before.splice(0).forEach((turn, i) => this.bones[i].quaternion.copy(turn));
  }

  update(dt: number, spot: THREE.Vector3 | null, heading: number) {
    const eye = this.bones[1].getWorldPosition(new THREE.Vector3());
    let [yaw, pitch] = [0, 0];
    if (spot) {
      const [x, z] = [spot.x - eye.x, spot.z - eye.z];
      const turn = Math.atan2(-x, -z) - heading;
      yaw = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -ASIDE, ASIDE);
      pitch = THREE.MathUtils.clamp(Math.atan2(spot.y - eye.y - 0.08, Math.hypot(x, z)), -TILT, TILT);
    }
    this.yaw = THREE.MathUtils.damp(this.yaw, yaw, 4.5, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, pitch, 4.5, dt);
    if (Math.abs(this.yaw) + Math.abs(this.pitch) < 0.002) return;
    this.before = this.bones.map((bone) => bone.quaternion.clone());
    // her right, as she now faces
    const side = heading + this.yaw;
    for (const bone of this.bones) {
      tip(bone, 0, 1, 0, this.yaw / 2);
      tip(bone, Math.cos(side), 0, -Math.sin(side), this.pitch / 2);
    }
  }
}
