import * as THREE from 'three';
import { FACE } from './expressions';
import { bentNormals } from './face-relief';
import { createMouth, dropJaw, MOUTH_CUTS, partLips, round, SAID, speak, talk } from './mouth';
import { cut } from './skin';

/** Where the mouth of a face is, as in its file: how high the line of its lips is and how far it is to the front, half its width, and its chin. */
export interface MouthPlace {
  lips: number;
  front: number;
  half: number;
  chin: number;
}

/** Where the line of the lips of Carol is to the front. */
const FRONT = 0.1035;
/** How much further in and up the teeth are than hers. */
const INSIDE = new THREE.Vector3(0, 0.0022, -0.0075);
/** How much higher the upper teeth are than hers, and further to the front the walls of the mouth, so that nothing shows through from the side. */
const [HIDDEN, FORWARD] = [0.0016, 0.004];
/** What of a face moves when it speaks, by the measures of Carol's: beyond this nothing does. */
const MOVED = new THREE.Box3(new THREE.Vector3(-0.06, 1.382, 0.028), new THREE.Vector3(0.066, 1.493, 1));

/** Takes the triangles about the mouth out of the skin and returns them as a skin of their own: only those few then have to change shape. */
function takeOut(skin: THREE.SkinnedMesh, isThere: (at: THREE.Vector3) => boolean) {
  const { index, attributes } = skin.geometry;
  const at = new THREE.Vector3();
  const near = Uint8Array.from({ length: attributes.position.count }, (_, i) => Number(isThere(at.fromBufferAttribute(attributes.position, i))));
  const [kept, taken]: number[][] = [[], []];
  for (let t = 0; t < index!.count; t += 3) {
    const corners = [0, 1, 2].map((k) => index!.getX(t + k));
    (corners.some((i) => near[i]) ? taken : kept).push(...corners);
  }
  const ids = new Map<number, number>();
  for (const i of taken) if (!ids.has(i)) ids.set(i, ids.size);
  const geometry = new THREE.BufferGeometry();
  for (const [name, all] of Object.entries(attributes)) {
    const values = [...ids.keys()].flatMap((i) => Array.from({ length: all.itemSize }, (_, k) => all.getComponent(i, k)));
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, all.itemSize));
  }
  geometry.setIndex(taken.map((i) => ids.get(i)!));
  skin.geometry.setIndex(kept);
  // of a material of its own, or the card would change over between the two at every drawing
  const piece = new THREE.SkinnedMesh(geometry, (skin.material as THREE.Material).clone());
  piece.position.copy(skin.position);
  piece.quaternion.copy(skin.quaternion);
  piece.scale.copy(skin.scale);
  piece.frustumCulled = false;
  piece.castShadow = skin.castShadow;
  piece.receiveShadow = skin.receiveShadow;
  skin.parent!.add(piece);
  piece.bind(skin.skeleton, skin.bindMatrix);
  return piece;
}

/** Gives a figure made with its lips shut the mouth of Carol, fitted to its own. Call once its animations are made: they shape every skin they find. */
export class OtherMouth {
  private now = { talk: 0, round: 0 };
  private time = 0;
  private shapes: number[];
  private jaw: THREE.Object3D[];
  private rest: THREE.Vector3[];

  constructor(model: THREE.Object3D, skin: THREE.SkinnedMesh, { lips, front, half, chin }: MouthPlace) {
    // from its face to hers
    const size = new THREE.Vector3(FACE.mouth / half, (FACE.lips - FACE.chin) / (lips - chin), FACE.mouth / half);
    const toHers = new THREE.Matrix4().makeScale(...size.toArray()).setPosition(FACE.middle, FACE.lips - lips * size.y, FRONT - front * size.z);
    const at = new THREE.Vector3();
    const piece = takeOut(skin, (point) => MOVED.containsPoint(at.copy(point).applyMatrix4(toHers)));
    piece.geometry.attributes.position.applyMatrix4(toHers);
    cut(piece, ...MOUTH_CUTS.map((height) => (_: unknown, __: number, point: THREE.Vector3) => height(point)));
    partLips(piece);

    const { geometry } = piece;
    const { position } = geometry.attributes;
    const lower = geometry.userData.lowerLip as Set<number>;
    const moves = [talk, round].map((bend) => {
      const move = new THREE.Vector3();
      const moved = Array.from({ length: position.count }, (_, i) => {
        bend(at.fromBufferAttribute(position, i), lower.has(i), move.set(0, 0, 0));
        return move.toArray();
      });
      return new THREE.Float32BufferAttribute(moved.flat(), 3);
    });
    geometry.morphAttributes.normal = bentNormals(geometry, moves, lower);
    // and back to where it is on its own face
    const back = toHers.clone().invert();
    position.applyMatrix4(back);
    for (const move of moves) for (let i = 0; i < move.count; i++) move.setXYZ(i, move.getX(i) / size.x, move.getY(i) / size.y, move.getZ(i) / size.z);
    geometry.morphAttributes.position = moves;
    geometry.morphTargetsRelative = true;
    piece.updateMorphTargets();
    this.shapes = piece.morphTargetInfluences!;

    // where only their edges show, under a moustache, teeth as uneven as hers look like a saw
    const { mouth, jaw, inside, teeth } = createMouth(0.3);
    teeth[0].position.y += HIDDEN;
    inside.position.z += FORWARD;
    this.jaw = jaw;
    this.rest = jaw.map((part) => part.position.clone());
    const head = model.getObjectByName('Head') as THREE.Bone;
    const { bones, boneInverses } = skin.skeleton;
    // behind thicker lips than hers
    mouth.position.copy(INSIDE);
    mouth.applyMatrix4(boneInverses[bones.indexOf(head)].clone().multiply(skin.bindMatrix).multiply(back));
    mouth.traverse((part) => (part.frustumCulled = false));
    head.add(mouth);
  }

  /** voice: how loud it is speaking, from 0 to 1. */
  update(dt: number, voice: number) {
    this.time += dt;
    speak(this.now, voice, this.time, dt);
    [this.shapes[0], this.shapes[1]] = [this.now.talk, this.now.round];
    dropJaw(this.jaw, this.rest, SAID * this.now.talk);
  }
}
