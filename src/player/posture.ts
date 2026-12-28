import * as THREE from 'three';

type Turn = [x: number, y: number, z: number, angle: number];

/**
 * How she holds herself, whatever she does. The file has her as models are made, shoulders up and chest out:
 * here the shoulders hang and come forward a little, the back is soft, and the head is carried a little ahead.
 */
const EASE: Record<string, Turn[]> = {
  Spine02: [[1, 0, 0, -0.03]],
  Spine01: [[1, 0, 0, 0.05]],
  Spine: [[1, 0, 0, 0.09]],
  neck: [[1, 0, 0, 0.07]],
  Head: [[1, 0, 0, -0.15]],
  LeftShoulder: [[0, 0, 1, -0.24], [0, 1, 0, -0.16]],
  RightShoulder: [[0, 0, 1, 0.2], [0, 1, 0, 0.16]],
};

/** Eases her bones and the clips of the file. Call once, with the model as the file was made. */
export function relax(model: THREE.Object3D, clips: THREE.AnimationClip[]) {
  model.updateMatrixWorld(true);
  const eased = Object.entries(EASE).map(([name, turns]) => {
    const bone = model.getObjectByName(name)!;
    const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
    const turn = new THREE.Quaternion();
    for (const [x, y, z, angle] of turns) turn.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), angle));
    // the same turn as the parent of the bone sees it
    return { name, bone, turn: parent.clone().invert().multiply(turn).multiply(parent) };
  });
  const at = new THREE.Quaternion();
  const turnKeys = (clip: THREE.AnimationClip, name: string, change: (at: THREE.Quaternion) => void) => {
    const values = clip.tracks.find((track) => track.name === `${name}.quaternion`)?.values;
    for (let i = 0; values && i < values.length; i += 4) {
      change(at.fromArray(values, i));
      at.toArray(values, i);
    }
  };
  for (const { name, bone, turn } of eased) {
    for (const clip of clips) turnKeys(clip, name, (key) => key.premultiply(turn));
    if (name.endsWith('Shoulder')) {
      // the arms go on hanging and swinging as they did
      const back = bone.quaternion.clone().invert().multiply(turn.clone().invert()).multiply(bone.quaternion);
      for (const clip of clips) turnKeys(clip, name.replace('Shoulder', 'Arm'), (key) => key.premultiply(back));
    }
    bone.quaternion.premultiply(turn);
  }
  model.updateMatrixWorld(true);
}
