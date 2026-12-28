import * as THREE from 'three';

/** The ways of a hand as its bone sees them: along the fingers, out of the palm, and across it to the thumb. */
export interface Palm {
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
  across: THREE.Vector3;
}

/** Reads them from a hand whose fingers are still straight. */
export function readPalm(model: THREE.Object3D, side: 'Left' | 'Right'): Palm {
  const hand = model.getObjectByName(`${side}Hand`)!;
  hand.updateWorldMatrix(true, true);
  const at = (name: string) => hand.worldToLocal(model.getObjectByName(`${side}Hand${name}`)!.getWorldPosition(new THREE.Vector3()));
  const fingers = at('Middle1').normalize();
  const across = at('Index1').sub(at('Pinky1'));
  across.addScaledVector(fingers, -across.dot(fingers)).normalize();
  const palm = new THREE.Vector3().crossVectors(fingers, across).multiplyScalar(side === 'Left' ? 1 : -1);
  return { fingers, palm, across };
}

const basis = (a: THREE.Vector3, b: THREE.Vector3) => {
  const second = b.clone().addScaledVector(a, -b.dot(a)).normalize();
  return new THREE.Matrix4().makeBasis(a, second, new THREE.Vector3().crossVectors(a, second));
};

/** How a hand must be turned, as its parent sees it, for its fingers and its palm to face these ways of the world. */
export function turnPalm(hand: THREE.Object3D, own: Palm, fingers: THREE.Vector3, palm: THREE.Vector3) {
  const world = new THREE.Quaternion().setFromRotationMatrix(basis(fingers.clone().normalize(), palm).multiply(basis(own.fingers, own.palm).transpose()));
  return hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world);
}

/** Where a hand lies on her thigh, so far along it from the hip: its wrist, and the ways of its fingers and its palm. */
export function onThigh(model: THREE.Object3D, side: 'Left' | 'Right', share: number) {
  const place = (part: string) => model.getObjectByName(side + part)!.getWorldPosition(new THREE.Vector3());
  const out = side === 'Left' ? 1 : -1;
  const hip = place('UpLeg');
  const thigh = place('Leg').sub(hip);
  const wrist = hip.addScaledVector(thigh, share);
  thigh.normalize();
  const square = (x: number) => new THREE.Vector3(out * x, 1, 0).addScaledVector(thigh, -thigh.dot(new THREE.Vector3(out * x, 1, 0))).normalize();
  wrist.addScaledVector(square(0.12), ABOVE);
  // a thigh slopes down to the inside, and the hand with it
  const above = square(-0.17);
  // the back of the hand almost level with the thigh, the fingers curving down onto it and pointing a little inwards
  const fingers = thigh.clone().add(new THREE.Vector3(out * -0.28, 0, 0)).addScaledVector(above, -0.06).normalize();
  return { wrist, fingers, palm: above.negate() };
}
/** From the bone of her thigh to her wrist when the hand lies on it. */
const ABOVE = 0.097;
