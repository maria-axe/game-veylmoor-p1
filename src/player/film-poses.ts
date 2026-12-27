import * as THREE from 'three';
import { aim } from './carol-hands';
import { tip } from './tip';

/** What she only does in the film: lying on her back, sitting up in bed out of breath, down on one knee, getting up from the bed, and being pulled away. */
export type FilmPose = Held | 'rise' | 'seized';
/** The ones she stays in. */
type Held = 'lie' | 'wake' | 'crouch';

type Way = [x: number, y: number, z: number];
interface Limbs {
  /** How far the trunk leans, and how far the back bends forward again. */
  lean: number;
  bend: number;
  /** The thigh, shin and foot, then the upper arm and forearm, of each side; the file faces +z, x is to her left. */
  Left: [Way, Way, Way, Way, Way];
  Right: [Way, Way, Way, Way, Way];
  /** Seconds of a breath, and how deep it is. */
  breath: number;
  depth: number;
  isOnFeet?: boolean;
}

const POSES: Record<Held, Limbs> = {
  lie: {
    lean: -1.5, bend: 0.08, breath: 4, depth: 0.02,
    Left: [[0.12, -0.1, 1], [0.05, -0.1, 1], [0.35, 0.8, 0.5], [0.42, -0.02, 1], [0.1, 0.06, 1]],
    Right: [[-0.12, 0.2, 1], [-0.02, -0.4, 1], [-0.3, 0.8, 0.5], [-0.4, 0.02, 1], [0.6, 0.42, 0.75]],
  },
  wake: {
    lean: -0.3, bend: 0.2, breath: 1.35, depth: 0.075,
    Left: [[0.12, -0.1, 1], [0.05, -0.1, 1], [0.35, 0.8, 0.5], [0.4, -1, -0.5], [0.12, -1, -0.12]],
    Right: [[-0.12, 0.2, 1], [-0.02, -0.4, 1], [-0.2, 0.6, 0.7], [-0.42, -1, -0.42], [-0.05, -1, -0.2]],
  },
  crouch: {
    lean: 1.05, bend: 0.3, breath: 3, depth: 0.03, isOnFeet: true,
    Left: [[0.05, 0.6, 1], [0.02, -1, -0.4], [0.12, -0.35, 1], [0.3, -1, 0.1], [0.12, -1, 0.3]],
    Right: [[-0.05, -0.2, 0.95], [-0.02, -0.12, -1], [-0.02, -1, 0.25], [-0.14, -1, 0.35], [0.05, -0.8, 0.6]],
  },
};
const PARTS = [['UpLeg', 'Leg'], ['Leg', 'Foot'], ['Foot', 'ToeBase'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand']] as const;
const CYCLES = 8;
const STEPS = 6;

/** Bends the bones into a pose, keeps the result as a clip with her breathing in it, and puts them back. */
export function createFilmClip(model: THREE.Object3D, name: Held) {
  const limbs = POSES[name];
  const bone = (part: string) => model.getObjectByName(part)!;
  const bones: THREE.Object3D[] = [];
  model.traverse((node) => (node as THREE.Bone).isBone && bones.push(node));
  const rest = bones.map((node) => node.quaternion.clone());
  const height = (part: string) => bone(part).getWorldPosition(new THREE.Vector3()).y;
  const lowest = () => {
    model.updateMatrixWorld(true);
    return Math.min(...['LeftToeBase', 'RightToeBase', 'LeftFoot'].map(height));
  };
  const ground = lowest();

  tip(bone('Hips'), 1, 0, 0, limbs.lean);
  for (const part of ['Spine02', 'Spine01', 'Spine']) tip(bone(part), 1, 0, 0, limbs.bend / 3);
  for (const side of ['Left', 'Right'] as const) {
    PARTS.forEach(([part, child], i) => aim(bone(side + part), bone(side + child), new THREE.Vector3(...limbs[side][i])));
  }
  // down on one knee the hips come down with it
  const hips = bone('Hips');
  const place = hips.position.clone();
  if (limbs.isOnFeet) {
    const drop = ground - lowest();
    const at = hips.getWorldPosition(new THREE.Vector3());
    hips.parent!.worldToLocal(at.setY(at.y + drop));
    place.copy(at);
  }

  const pose = new Map(bones.map((node) => [node, node.quaternion.clone()]));
  const times = Array.from({ length: CYCLES * STEPS + 1 }, (_, i) => (i * limbs.breath) / STEPS);
  const moving = new Map<THREE.Object3D, number[]>([bone('Spine01'), bone('neck'), bone('Head')].map((node) => [node, []]));
  const whole = times.at(-1)!;
  for (const t of times) {
    const chest = (1 - Math.cos((t / limbs.breath) * Math.PI * 2)) / 2;
    const wander = (t / whole) * Math.PI * 2;
    for (const [node] of moving) node.quaternion.copy(pose.get(node)!);
    tip(bone('Spine01'), 1, 0, 0, -limbs.depth * chest);
    // the head does not rock with every breath
    tip(bone('neck'), 1, 0, 0, limbs.depth * 0.6 * chest);
    if (name === 'wake') tip(bone('Head'), 0, 1, 0, 0.12 * Math.sin(wander) + 0.05 * Math.sin(wander * 3));
    for (const [node, values] of moving) values.push(...node.quaternion.toArray());
  }
  const tracks = bones.flatMap((node) => [
    new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, moving.has(node) ? times : [0], moving.get(node) ?? pose.get(node)!.toArray()),
    new THREE.VectorKeyframeTrack(`${node.name}.position`, [0], (node === hips ? place : node.position).toArray()),
  ]);
  bones.forEach((node, i) => node.quaternion.copy(rest[i]));
  model.updateMatrixWorld(true);
  return new THREE.AnimationClip(name, whole, tracks);
}
