import * as THREE from 'three';
import { playCarDoor } from '../../../../audio/street-sounds';
import type { Interactable } from '../../../../core/interaction';
import { burden } from '../../../../player/burden';
import { Flashlight, STANDING } from '../../../props/flashlight';
import { Luggage, SUITCASES } from '../../../props/luggage';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** How far the door at the back swings, on the hinges by the spare wheel. */
const OPEN = THREE.MathUtils.degToRad(105);
/** The floor of the trunk, in the measures of the car. */
export const FLOOR = 0.546;

/** How wide it is inside, to either side of its middle, and where its floor begins and ends. */
export const INSIDE = 0.85;
const [FRONT, BACK] = [-0.82, -2.03];
/** Where the flashlight stands, by the edge in the middle, and where she does to take it: her right arm in line with it. */
const LIGHT = { x: 0.14, z: -2.01 };
const BEFORE_IT = { x: 0.28, z: -2.72 };

/** A flat floor from wall to wall, and the walls up to the windows. */
function createLining(builder: Builder) {
  const lining = new THREE.Group();
  const cloth = createMaterial({ color: 0x4a4b4f, roughness: 0.97 });
  const [length, middle] = [FRONT - BACK, (FRONT + BACK) / 2];
  const [low, high] = [FLOOR - 0.03, 1.02];
  const sheets: [THREE.BoxGeometry, [number, number, number]][] = [
    [new THREE.BoxGeometry(INSIDE * 2, 0.03, length), [0, FLOOR - 0.015, middle]],
    ...[-1, 1].map((side): [THREE.BoxGeometry, [number, number, number]] => [new THREE.BoxGeometry(0.02, high - low, length), [side * (INSIDE + 0.008), (low + high) / 2, middle]]),
  ];
  for (const [geometry, at] of sheets) builder.mesh(geometry, cloth, at, lining).castShadow = false;
  return lining;
}

/** The back of Carol's car: a door that swings aside, and behind it her flashlight and her suitcases. */
export class Trunk implements Interactable {
  readonly position = new THREE.Vector3();
  readonly flashlight: Flashlight;
  readonly luggage: Luggage;
  /** Told by the story: whether there is anything to look for in it yet, and whether the house is ready for her things. */
  isOffered = false;
  isTimeForLuggage = false;
  isOpen = false;
  private door?: THREE.Object3D;
  private leaf;
  private spots = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private aside = new THREE.Vector3();
  private before = new THREE.Vector3();
  private model?: THREE.Object3D;

  constructor(private builder: Builder) {
    this.flashlight = new Flashlight();
    this.luggage = new Luggage(builder);
    // where the door stands when it is open; out of the camera's way
    this.leaf = builder.solid([0.2, 1.3, 1.5], [0, -20, 0]);
    this.leaf.setEnabled(false);
  }

  /** Whether the flashlight is still in it: she may have her hand out for it already. */
  get hasFlashlight() {
    return this.flashlight.parent === this.model;
  }

  arrive(model: THREE.Object3D) {
    this.door = model.getObjectByName('Tailgate')!;
    this.model = model;
    this.flashlight.position.set(LIGHT.x, FLOOR + STANDING, LIGHT.z);
    this.flashlight.rotation.set(-Math.PI / 2, 0, 0);
    model.add(createLining(this.builder));
    model.add(this.flashlight, ...this.luggage.cases.map(({ object }) => object));
    this.luggage.ready.then(() => this.settle());
  }

  /** The suitcases stand side by side against the right wall, clear of the flashlight, which is as dark as they are. */
  private settle() {
    this.luggage.cases.forEach((suitcase, i) => {
      const { object } = suitcase;
      object.rotation.y = i ? 0.03 : -0.06;
      suitcase.stand(object.position, new THREE.Vector3(i ? -0.7 : -0.45, FLOOR, i ? -1.4 : -1.5), object.quaternion);
    });
  }

  /** Puts its spots where the car now is. */
  follow(model: THREE.Object3D, heading: number) {
    const at = (point: THREE.Vector3, x: number, y: number, z: number) => model.localToWorld(point.set(x, y, z));
    [0.64, 0.15, -0.4].forEach((x, i) => at(this.spots[i], x, 1.1, -2.62));
    // she looks into it, not at its edge
    at(this.position, 0.15, 1, -0.6);
    at(this.before, BEFORE_IT.x, 1, BEFORE_IT.z);
    // beyond the reach of the door as it swings
    at(this.aside, 1.08, 1, -2.95);
    const leaf = at(new THREE.Vector3(), -0.8 + Math.cos(OPEN) * 0.8, 1.2, -2.1 - Math.sin(OPEN) * 0.8);
    this.leaf.setTranslation(leaf);
    this.leaf.setRotation(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, heading + OPEN + Math.PI / 2));
  }

  points() {
    return this.spots;
  }

  private get next(): 'open' | 'flashlight' | 'suitcase' | 'shut' {
    if (!this.isOpen) return 'open';
    if (this.hasFlashlight) return 'flashlight';
    return this.isTimeForLuggage && !this.luggage.isAllTaken && (!burden.left || !burden.right) ? 'suitcase' : 'shut';
  }

  prompt() {
    // with her arms full there is no hand for it
    if (!this.isOffered || burden.load) return null;
    switch (this.next) {
      case 'open': return 'Abrir o porta-malas';
      case 'flashlight': return 'Pegar a lanterna';
      case 'suitcase': return `Pegar uma mala (${this.luggage.outOfCar} de ${SUITCASES})`;
      case 'shut': return 'Fechar o porta-malas';
    }
  }

  /** The door would sweep over her: she stands aside for it. */
  standAt() {
    const { next } = this;
    if (next === 'flashlight') return this.before;
    return next === 'open' || next === 'shut' ? this.aside : null;
  }

  use() {
    const { next } = this;
    if (next === 'flashlight') burden.corded = this.flashlight;
    else if (next === 'suitcase') this.luggage.take();
    else this.setOpen(next === 'open');
  }

  setOpen(isOpen: boolean) {
    if (isOpen === this.isOpen) return;
    this.isOpen = isOpen;
    playCarDoor(isOpen);
  }

  update(dt: number) {
    if (!this.door) return;
    this.door.rotation.y = THREE.MathUtils.damp(this.door.rotation.y, this.isOpen ? OPEN : 0, this.isOpen ? 3.5 : 6, dt);
    this.leaf.setEnabled(this.door.rotation.y > OPEN * 0.9);
  }
}
