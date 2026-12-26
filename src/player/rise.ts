import * as THREE from 'three';
import { aim } from './carol-hands';
import { tip } from './tip';

/** Seconds she sits on the edge of the bed, and seconds she takes to get up. */
const [SITS, RISES] = [1.5, 1.9];
export const RISE_SECONDS = SITS + RISES;
/** The hips when seated: their height, and how far behind her heels. */
const [LOW, BEHIND] = [0.63, 0.37];
const PER_SECOND = 20;

const { smoothstep, smootherstep, lerp } = THREE.MathUtils;

/**
 * Sitting on the edge of a bed and getting up from it, her feet where they are throughout: she leans
 * over them, her hands on her thighs, and comes up. The clip starts seated and ends standing.
 */
export function createRiseClip(model: THREE.Object3D) {
  const bone = (part: string) => model.getObjectByName(part)!;
  const place = (part: string) => bone(part).getWorldPosition(new THREE.Vector3());
  const bones: THREE.Object3D[] = [];
  model.traverse((node) => (node as THREE.Bone).isBone && bones.push(node));
  const rest = bones.map((node) => node.quaternion.clone());
  const hips = bone('Hips');
  const home = hips.position.clone();
  model.updateMatrixWorld(true);
  const standing = place('Hips');
  const sides = (['Left', 'Right'] as const).map((side) => ({
    side,
    out: side === 'Left' ? 1 : -1,
    ankle: place(`${side}Foot`),
    toes: place(`${side}ToeBase`).sub(place(`${side}Foot`)),
  }));

  /** Bends a limb of two bones so that its end comes to a spot, the joint between them pointing one way. */
  const reach = (root: string, joint: string, end: string, spot: THREE.Vector3, way: THREE.Vector3) => {
    const [a, b, c] = [place(root), place(joint), place(end)];
    const [upper, lower] = [a.distanceTo(b), b.distanceTo(c)];
    const line = spot.clone().sub(a);
    const far = Math.min(line.length(), (upper + lower) * 0.999);
    line.normalize();
    const along = (upper ** 2 + far ** 2 - lower ** 2) / (2 * far);
    const aside = way.clone().addScaledVector(line, -way.dot(line)).normalize();
    const middle = line.clone().multiplyScalar(along).addScaledVector(aside, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));
    aim(bone(root), bone(joint), middle.clone());
    aim(bone(joint), bone(end), line.multiplyScalar(far).sub(middle));
  };

  const count = Math.round(RISE_SECONDS * PER_SECOND);
  const times = Array.from({ length: count + 1 }, (_, i) => i / PER_SECOND);
  const turns = bones.map(() => [] as number[]);
  const places: number[] = [];
  for (const t of times) {
    bones.forEach((node, i) => node.quaternion.copy(rest[i]));
    hips.position.copy(home);
    model.updateMatrixWorld(true);
    const s = Math.max(0, t - SITS) / RISES;
    // first over her feet, and only then up
    const up = smootherstep(s, 0.24, 0.92);
    const lean = 0.1 + 0.62 * smoothstep(s, 0, 0.38) - 0.72 * smoothstep(s, 0.42, 1);
    const breath = Math.sin((t / 3.4) * Math.PI * 2) * 0.012 * (1 - up);
    const at = standing.clone();
    at.y = lerp(LOW, standing.y, up);
    at.z -= BEHIND * (1 - smoothstep(s, 0.12, 0.8));
    hips.position.copy(hips.parent!.worldToLocal(at));
    tip(hips, 1, 0, 0, lean * 0.6 - 0.1 * (1 - up));
    for (const part of ['Spine02', 'Spine01', 'Spine']) tip(bone(part), 1, 0, 0, lean * 0.15 + 0.05 * (1 - up) + breath);
    // looking at the floor before her, then ahead
    tip(bone('neck'), 1, 0, 0, 0.16 * (1 - up) - lean * 0.45);
    for (const { side, out, ankle, toes } of sides) {
      reach(`${side}UpLeg`, `${side}Leg`, `${side}Foot`, ankle, new THREE.Vector3(out * 0.06, 0, 1));
      aim(bone(`${side}Foot`), bone(`${side}ToeBase`), toes.clone());
      // the hands lie on her thighs and leave them as she straightens
      const [hip, knee] = [place(`${side}UpLeg`), place(`${side}Leg`)];
      const thigh = knee.clone().sub(hip);
      const lap = hip.clone().addScaledVector(thigh, side === 'Left' ? 0.56 : 0.66);
      const above = new THREE.Vector3(0, 1, 0.0).addScaledVector(thigh, -thigh.y / thigh.lengthSq()).normalize();
      lap.addScaledVector(above, 0.105).add(new THREE.Vector3(out * 0.025, 0, -0.03));
      const shoulder = place(`${side}Arm`);
      const hang = shoulder.clone().add(new THREE.Vector3(out * 0.055, -0.455, 0.03));
      const off = smootherstep(s, 0.42, 0.95);
      reach(`${side}Arm`, `${side}ForeArm`, `${side}Hand`, lap.lerp(hang, off), new THREE.Vector3(out * 0.75, -0.25, -1));
      const wrist = place(`${side}Hand`);
      const elbow = place(`${side}ForeArm`);
      // the file has the hand in line with the forearm: it is laid along the thigh
      const forearm = wrist.sub(elbow).normalize();
      const fingers = thigh.normalize().add(new THREE.Vector3(out * -0.2, 0, 0)).lerp(forearm, off).normalize();
      const axis = forearm.clone().cross(fingers).normalize();
      if (axis.lengthSq() > 0.5) tip(bone(`${side}Hand`), axis.x, axis.y, axis.z, forearm.angleTo(fingers));
    }
    bones.forEach((node, i) => turns[i].push(...node.quaternion.toArray()));
    places.push(...hips.position.toArray());
  }
  bones.forEach((node, i) => node.quaternion.copy(rest[i]));
  hips.position.copy(home);
  model.updateMatrixWorld(true);
  return new THREE.AnimationClip('rise', RISE_SECONDS, [
    ...bones.map((node, i) => new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, turns[i])),
    ...bones.map((node) => (node === hips ? new THREE.VectorKeyframeTrack('Hips.position', times, places) : new THREE.VectorKeyframeTrack(`${node.name}.position`, [0], node.position.toArray()))),
  ]);
}
