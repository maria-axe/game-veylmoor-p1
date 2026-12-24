import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

export type Pose = 'idle' | 'walk' | 'run' | 'jump';

/** Turns the bone so it points in the given direction, in world coordinates. */
function aim(bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3) {
  bone.updateWorldMatrix(true, true);
  const current = child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(current, direction.normalize());
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
}

/** The file has no idle animation: lower the arms of the bind pose and breathe. */
function createIdleClip(model: THREE.Object3D) {
  const bone = (name: string) => model.getObjectByName(name)!;
  for (const [side, x] of [['Left', 1], ['Right', -1]] as const) {
    aim(bone(`${side}Arm`), bone(`${side}ForeArm`), new THREE.Vector3(x * 0.16, -1, 0));
    aim(bone(`${side}ForeArm`), bone(`${side}Hand`), new THREE.Vector3(x * 0.08, -1, 0.12));
  }
  const tracks: THREE.KeyframeTrack[] = [];
  model.traverse((node) => {
    if (!(node as THREE.Bone).isBone) return;
    const rest = node.quaternion;
    const inhale = node.name === 'Spine01' ? rest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.025)) : rest;
    tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, [0, 2, 4], [...rest.toArray(), ...inhale.toArray(), ...rest.toArray()]));
    tracks.push(new THREE.VectorKeyframeTrack(`${node.name}.position`, [0], node.position.toArray()));
  });
  return new THREE.AnimationClip('idle', 4, tracks);
}

/** The last frame of the walk does not match the first: ease the ends together. */
function closeLoop(clip: THREE.AnimationClip) {
  for (const track of clip.tracks) {
    const size = track.getValueSize();
    const keys = track.times.length;
    const blend = Math.min(6, keys - 1);
    const gap = Array.from({ length: size }, (_, k) => {
      let first = track.values[k];
      // a quaternion and its negative are the same rotation
      if (size === 4) {
        let dot = 0;
        for (let i = 0; i < 4; i++) dot += track.values[i] * track.values[(keys - 1) * 4 + i];
        if (dot < 0) first = -first;
      }
      return first - track.values[(keys - 1) * size + k];
    });
    for (let step = 1; step <= blend; step++) {
      const key = keys - 1 - blend + step;
      for (let k = 0; k < size; k++) track.values[key * size + k] += gap[k] * (step / blend);
    }
  }
}

/** Idle, walk, run and jump, with soft transitions. */
export class CarolAnimation {
  private mixer: THREE.AnimationMixer;
  private actions: Record<Pose, THREE.AnimationAction>;
  private pose: Pose = 'idle';

  constructor(gltf: GLTF, walkSpeed: number, runSpeed: number) {
    const clip = (name: string) => {
      const found = THREE.AnimationClip.findByName(gltf.animations, name)!;
      // the hips must not drag the body away: the game does the moving
      for (const track of found.tracks) {
        if (track.name !== 'Hips.position') continue;
        for (let i = 0; i < track.values.length; i += 3) {
          track.values[i] = track.values[0];
          track.values[i + 2] = track.values[2];
        }
      }
      closeLoop(found);
      return found;
    };
    const walk = clip('walk');
    const run = clip('run');
    const idle = createIdleClip(gltf.scene);
    this.mixer = new THREE.AnimationMixer(gltf.scene);
    // the clips were made for 1.37 m/s (walk) and 4.34 m/s (run); following the
    // real speed keeps the feet from sliding
    this.actions = {
      idle: this.mixer.clipAction(idle),
      walk: this.mixer.clipAction(walk).setEffectiveTimeScale(walkSpeed / 1.37),
      run: this.mixer.clipAction(run).setEffectiveTimeScale(runSpeed / 4.34),
      // there is no jump clip: freeze the open stride of the run
      jump: this.mixer.clipAction(run.clone()),
    };
    this.actions.idle.play();
  }

  setPose(pose: Pose) {
    if (pose === this.pose) return;
    const from = this.actions[this.pose];
    const to = this.actions[pose];
    this.pose = pose;
    to.reset().play();
    if (pose === 'jump') {
      to.time = 0.16;
      to.paused = true;
    }
    from.crossFadeTo(to, pose === 'jump' ? 0.1 : 0.25, false);
  }

  /** Walking and running played in reverse are steps backwards. */
  setBackwards(isBackwards: boolean) {
    for (const action of [this.actions.walk, this.actions.run]) {
      action.timeScale = Math.abs(action.timeScale) * (isBackwards ? -1 : 1);
    }
  }

  update(dt: number) {
    this.mixer.update(dt);
  }
}
