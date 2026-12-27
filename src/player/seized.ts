import * as THREE from 'three';
import { aim } from './carol-hands';
import { bendLimb } from './limb';
import { tip } from './tip';

/*
 * Pulled away by the waist. The hips are led; the trunk is left behind and then folds over what holds her,
 * one foot steps out to brace, both skid, and at the second pull they leave the ground and trail behind.
 * Told in a few poses, with everything between them flowing.
 */

export const SEIZED_SECONDS = 2;
const PER_SECOND = 30;

const { smoothstep } = THREE.MathUtils;

/** How far she has been pulled after so many seconds: a tug, a struggle in which she only skids, and then away. */
export function pulledBy(t: number) {
  const away = Math.max(0, t - 0.72);
  return 0.24 * smoothstep(t, 0, 0.32) + 0.12 * smoothstep(t, 0.2, 0.9) + (away < 0.5 ? 3.2 * away ** 2 : 0.8 + 3.2 * (away - 0.5));
}

/** When each of the poses is reached. */
const TIMES = [0, 0.16, 0.36, 0.74, 1.05, 1.32, SEIZED_SECONDS];

/** A smooth way through values at the times above, never going beyond them. */
function flow(values: number[]) {
  const slopes = values.slice(1).map((value, i) => (value - values[i]) / (TIMES[i + 1] - TIMES[i]));
  const lean = values.map((_, i) => {
    const [a, b] = [slopes[i - 1], slopes[i]];
    if (a === undefined || b === undefined || a * b <= 0) return 0;
    return (2 * a * b) / (a + b);
  });
  return (t: number) => {
    const i = Math.min(TIMES.length - 2, Math.max(0, TIMES.filter((at) => at <= t).length - 1));
    const span = TIMES[i + 1] - TIMES[i];
    const s = Math.min(1, Math.max(0, (t - TIMES[i]) / span));
    const [s2, s3] = [s * s, s * s * s];
    return values[i] * (2 * s3 - 3 * s2 + 1) + values[i + 1] * (3 * s2 - 2 * s3) + span * (lean[i] * (s3 - 2 * s2 + s) + lean[i + 1] * (s3 - s2));
  };
}
type Way = [x: number, y: number, z: number];
const flowing = (ways: Way[]) => {
  const parts = [0, 1, 2].map((k) => flow(ways.map((way) => way[k])));
  return (t: number) => new THREE.Vector3(parts[0](t), parts[1](t), parts[2](t)).normalize();
};

/** Angles are of the whole body: more than 0 leans towards where she is pulled. */
const raised = flow([0, -0.03, -0.08, -0.09, -0.02, 0.05, 0.08]);
const pelvis = flow([0, -0.16, -0.26, -0.2, 0.2, 0.62, 0.8]);
const trunk = flow([0, -0.26, -0.34, -0.22, 0.34, 0.85, 1]);
const head = flow([0, -0.2, 0.12, 0.2, -0.05, -0.3, -0.35]);
const twist = flow([0, 0.08, 0.2, -0.1, -0.16, 0.05, 0.1]);
/** Each foot: how far before the hips, how high, and how far its toes point down. */
const FEET = {
  Left: { ahead: flow([0.03, -0.12, -0.22, -0.26, -0.46, -0.66, -0.72]), up: flow([0, 0, 0, 0, 0.02, 0.09, 0.16]), down: flow([0, 0.25, 0.5, 0.55, 0.95, 1.3, 1.4]) },
  Right: { ahead: flow([-0.02, -0.04, 0.24, 0.2, -0.2, -0.52, -0.66]), up: flow([0, 0.07, 0, 0, 0.02, 0.05, 0.12]), down: flow([0, 0.1, -0.1, 0, 0.6, 1.1, 1.3]) },
};
/** The arms: outwards, up, and towards where she is pulled. They fly up, go for what holds her, and are left behind. */
const UPPER = flowing([[0.14, -1, -0.05], [0.4, -0.88, -0.2], [0.72, -0.5, 0.4], [0.42, -0.85, 0.22], [0.62, -0.62, 0.1], [0.68, -0.4, -0.45], [0.6, -0.3, -0.75]]);
const FORE = flowing([[0.05, -1, 0.2], [0.25, -0.85, 0.3], [0.12, 0.75, 0.6], [-0.42, -0.45, 0.8], [0.3, -0.35, 0.7], [0.62, -0.45, -0.3], [0.45, -0.2, -0.9]]);

export function createSeizedClip(model: THREE.Object3D) {
  const bone = (part: string) => model.getObjectByName(part)!;
  const place = (part: string) => bone(part).getWorldPosition(new THREE.Vector3());
  const bones: THREE.Object3D[] = [];
  model.traverse((node) => (node as THREE.Bone).isBone && bones.push(node));
  const rest = bones.map((node) => node.quaternion.clone());
  model.updateMatrixWorld(true);
  const hips = bone('Hips');
  const home = hips.position.clone();
  const standing = place('Hips');
  const sides = (['Left', 'Right'] as const).map((side) => ({
    side,
    out: side === 'Left' ? 1 : -1,
    ankle: place(`${side}Foot`),
    level: place(`${side}ToeBase`).y,
    toes: place(`${side}ToeBase`).sub(place(`${side}Foot`)),
  }));
  const across = new THREE.Vector3(1, 0, 0);

  const count = Math.round(SEIZED_SECONDS * PER_SECOND);
  const times = Array.from({ length: count + 1 }, (_, i) => i / PER_SECOND);
  const turns = bones.map(() => [] as number[]);
  const places: number[] = [];
  for (const t of times) {
    bones.forEach((node, i) => node.quaternion.copy(rest[i]));
    // the clip stays in one place: whoever plays it moves her
    hips.position.copy(hips.parent!.worldToLocal(standing.clone().setY(standing.y + raised(t))));
    model.updateMatrixWorld(true);
    tip(hips, 1, 0, 0, pelvis(t));
    tip(hips, 0, 1, 0, twist(t));
    for (const part of ['Spine02', 'Spine01', 'Spine']) {
      // the shoulders are later than the hips in all of it
      tip(bone(part), 1, 0, 0, (trunk(t - 0.04) - pelvis(t)) / 3);
      tip(bone(part), 0, 1, 0, -twist(t - 0.08) * 0.45);
    }
    for (const part of ['neck', 'Head']) tip(bone(part), 1, 0, 0, head(t - 0.07) / 2);
    for (const { side, out, ankle, toes } of sides) {
      const foot = FEET[side];
      const down = foot.down(t);
      // on its toes the ankle is higher
      const spot = ankle.clone().setZ(ankle.z + foot.ahead(t)).setY(ankle.y + foot.up(t) + 0.12 * Math.sin(Math.max(0, down)));
      bendLimb(bone(`${side}UpLeg`), bone(`${side}Leg`), bone(`${side}Foot`), spot, new THREE.Vector3(out * 0.08, 0, 1));
      aim(bone(`${side}Foot`), bone(`${side}ToeBase`), toes.clone().applyAxisAngle(across, down));
      // the two arms do not do the same at the same moment
      const late = side === 'Left' ? t - 0.06 : t;
      const outwards = new THREE.Vector3(out, 1, 1);
      aim(bone(`${side}Arm`), bone(`${side}ForeArm`), UPPER(late).multiply(outwards).add(new THREE.Vector3(0, side === 'Left' ? 0.12 : 0, 0)));
      aim(bone(`${side}ForeArm`), bone(`${side}Hand`), FORE(late - 0.05).multiply(outwards));
    }
    // bent low, no toe may go through the floor
    const sunk = Math.max(...sides.map(({ side, level }) => level - place(`${side}ToeBase`).y));
    if (sunk > 0) hips.position.copy(hips.parent!.worldToLocal(place('Hips').setY(place('Hips').y + sunk)));
    bones.forEach((node, i) => turns[i].push(...node.quaternion.toArray()));
    places.push(...hips.position.toArray());
  }
  bones.forEach((node, i) => node.quaternion.copy(rest[i]));
  hips.position.copy(home);
  model.updateMatrixWorld(true);
  return new THREE.AnimationClip('seized', SEIZED_SECONDS, [
    ...bones.map((node, i) => new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, turns[i])),
    ...bones.map((node) => (node === hips ? new THREE.VectorKeyframeTrack('Hips.position', times, places) : new THREE.VectorKeyframeTrack(`${node.name}.position`, [0], node.position.toArray()))),
  ]);
}
