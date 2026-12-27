import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { dropLog } from '../../audio/fire-sounds';
import type { Interactable } from '../../core/interaction';
import { burden } from '../../player/burden';
import { loadModel } from '../shared/assets';
import type { Builder } from '../shared/builder';
import type { Surfaces } from '../shared/surfaces';

/** How many suitcases she has brought with her. */
export const SUITCASES = 2;
const SCALE = 0.85;
/** From the middle of her body: her feet, how high she can lift one, how far she reaches, and how near is on her toes. */
const [FEET, HIGH, FAR, NEAR] = [-0.75, 0.55, 1.35, 0.34];
/** Seconds it takes from her hand to where it stands. */
const LOWERING = 0.4;
/** How strongly the place meant for it shows. */
const GHOST = 0.14;

interface Spot {
  foot: THREE.Vector3;
  turn: number;
}

/** One of them: it hangs from the middle of its handle, its length along z. */
class Suitcase implements Interactable {
  readonly object = new THREE.Group();
  readonly position = new THREE.Vector3();
  /** Its bounds about the handle, and their size. */
  readonly bounds = new THREE.Box3();
  readonly size = new THREE.Vector3();
  isPlaced = false;
  private solid?: RAPIER.Collider;
  private marker?: ReturnType<Surfaces['addBox']>;
  private from = new THREE.Vector3();
  private fromTurn = new THREE.Quaternion();
  private to = new THREE.Vector3();
  private toTurn = new THREE.Quaternion();
  private lowered = 1;

  constructor() {
    this.object.userData.isDynamic = true;
  }

  get handle() {
    return this.marker?.handle ?? -1;
  }

  arrive(builder: Builder, parts: THREE.Object3D[]) {
    const one = new THREE.Group();
    one.add(...parts);
    one.scale.setScalar(SCALE);
    one.rotation.y = Math.PI / 2;
    one.traverse((node) => (node.castShadow = false));
    // measured as it hangs, turned and to size
    one.updateMatrixWorld(true);
    const handle = new THREE.Box3().setFromObject(parts.find((part) => part.name.endsWith('handle'))!);
    one.position.set(-(handle.min.x + handle.max.x) / 2, -handle.max.y + 0.015, -(handle.min.z + handle.max.z) / 2);
    one.updateMatrixWorld(true);
    this.bounds.setFromObject(one).getSize(this.size);
    this.object.add(one);
    this.solid = builder.solid(this.size.toArray(), [0, -20, 0]);
    this.solid.setEnabled(false);
  }

  /** Lets the surfaces know of it, so that the other one is not put into it. */
  introduce(surfaces: Surfaces) {
    this.marker = surfaces.addBox(this.size);
  }

  prompt() {
    return this.isPlaced && this.lowered >= 1 && !burden.left && !burden.load ? 'Pegar a mala' : null;
  }

  use() {
    this.take();
  }

  take() {
    this.isPlaced = false;
    this.solid!.setEnabled(false);
    this.marker?.move(null);
    burden.left = this.object;
  }

  putDown(host: THREE.Object3D, { foot, turn }: Spot) {
    burden.left = null;
    host.attach(this.object);
    this.isPlaced = true;
    this.lowered = 0;
    this.from.copy(this.object.position);
    this.fromTurn.copy(this.object.quaternion);
    this.toTurn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
    this.stand(this.to, foot, this.toTurn);
    const middle = foot.clone().setY(foot.y + this.size.y / 2);
    this.position.copy(middle);
    this.marker!.move(middle, turn);
    this.solid!.setTranslation(middle);
    this.solid!.setRotation(this.toTurn);
    this.solid!.setEnabled(true);
    host.worldToLocal(this.to);
  }

  /** Where its handle is when it stands on foot: the handle is not quite over its middle. */
  stand(into: THREE.Vector3, foot: THREE.Vector3, turn: THREE.Quaternion) {
    const { min, max } = this.bounds;
    return into.set(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2).applyQuaternion(turn).add(foot);
  }

  update(dt: number) {
    if (!this.isPlaced || this.lowered >= 1) return;
    this.lowered = Math.min(1, this.lowered + dt / LOWERING);
    const share = THREE.MathUtils.smootherstep(this.lowered, 0, 1);
    this.object.position.lerpVectors(this.from, this.to, share);
    this.object.quaternion.slerpQuaternions(this.fromTurn, this.toTurn, share);
    if (this.lowered === 1) dropLog(0.35);
  }
}

/**
 * Carol's two suitcases, carried one at a time by the handle. She can stand one on anything that
 * holds it within her reach, where a pale shape shows it, and take it up again.
 */
export class Luggage implements Interactable {
  readonly cases = Array.from({ length: SUITCASES }, () => new Suitcase());
  readonly ready: Promise<void>;
  /** Where one would stand now, in the middle of the view. */
  readonly position = new THREE.Vector3();
  /** Anything else she looks at comes first, unless it is well to the side. */
  readonly weight = 1.05;
  /** Told by the place: whether a spot is indoors, and where one would be in the way. */
  isHome: (at: THREE.Vector3) => boolean = () => false;
  isInTheWay: (at: THREE.Vector3) => boolean = () => false;
  private surfaces?: Surfaces;
  private host!: THREE.Object3D;
  private taken = 0;
  private spot: Spot | null = null;
  /** The pale shape of each. */
  private ghosts: THREE.Object3D[] = [];
  private haze = new THREE.MeshBasicMaterial({ color: 0xcfd6e0, transparent: true, opacity: 0, depthWrite: false });
  private last = new THREE.Vector3();
  private stillness = 0;

  constructor(builder: Builder) {
    this.ready = loadModel('vintage_suitcase').then((model) => {
      this.cases.forEach((suitcase, i) => suitcase.arrive(builder, model.children.filter((part) => part.name.startsWith(`vintage_suitcase_0${i + 1}`))));
    });
    builder.loading.push(this.ready);
  }

  /** Called once the place where they can be put is all there. */
  settleIn(surfaces: Surfaces, host: THREE.Object3D) {
    this.surfaces = surfaces;
    this.host = host;
    for (const suitcase of this.cases) suitcase.introduce(surfaces);
    this.ghosts = this.cases.map(({ object }) => {
      const ghost = object.clone();
      ghost.traverse((node) => node instanceof THREE.Mesh && (node.material = this.haze));
      // it has no place of its own that it could be left out with
      ghost.userData.isRoaming = true;
      host.add(ghost);
      return ghost;
    });
  }

  private get inHand() {
    return this.cases.find((suitcase) => suitcase.object === burden.left);
  }

  get isAllTaken() {
    return this.taken === SUITCASES;
  }

  /** How many have been taken out of the car. */
  get outOfCar() {
    return this.taken;
  }

  get state() {
    const brought = this.cases.filter((suitcase) => suitcase.isPlaced && this.isHome(suitcase.position)).length;
    return { brought, isCarrying: this.inHand !== undefined, areInCar: !this.isAllTaken, needed: SUITCASES };
  }

  /** The next one out of the car. */
  take() {
    this.cases[this.taken++].take();
  }

  prompt() {
    return this.spot && this.inHand ? 'Deixar a mala aqui' : null;
  }

  use() {
    this.inHand!.putDown(this.host, this.spot!);
    this.spot = null;
  }

  /** Finds the place the player looks at, or the one just ahead of her. */
  aim(camera: THREE.Camera, from: THREE.Vector3) {
    const suitcase = this.inHand;
    this.spot = suitcase && this.surfaces ? this.find(this.surfaces, suitcase, camera, from) : null;
    if (this.spot) this.position.copy(this.spot.foot);
  }

  private find(surfaces: Surfaces, { size }: Suitcase, camera: THREE.Camera, from: THREE.Vector3): Spot | null {
    const sight = camera.getWorldDirection(new THREE.Vector3());
    const ahead = sight.clone().setY(0).normalize();
    // from beside her on: the camera is behind her
    const start = camera.position.clone().addScaledVector(sight, Math.max(0, from.clone().sub(camera.position).dot(ahead)) + 0.2);
    let hit = surfaces.look(start, sight, 3);
    const isFar = !hit || Math.hypot(hit.point.x - from.x, hit.point.z - from.z) > FAR;
    // looking further off, it goes a step ahead of her, or against what is there; beside her, or she would hide it
    if (isFar) {
      start.setY(from.y);
      hit = surfaces.look(start, ahead, 0.85) ?? { point: start.clone().addScaledVector(ahead, 0.7), normal: new THREE.Vector3(0, 1, 0) };
    }
    const { point, normal } = hit!;
    const across = Math.atan2(ahead.x, ahead.z) + Math.PI / 2;
    // flat against a wall, or its broad side to her
    const turns = Math.abs(normal.y) < 0.4 ? [Math.atan2(normal.x, normal.z) + Math.PI / 2, across] : [across, across - Math.PI / 2];
    const top = Math.min(from.y + HIGH, isFar ? Infinity : point.y + 0.35);
    const refused = this.cases.map((other) => other.handle);
    for (let back = 0; back <= 1; back += 0.08) {
      // nearer to her each time, and to her side where there is no room straight ahead
      for (const [aside, turn] of [0, 0.2, 0.4].flatMap((off) => turns.map((one) => [off, one]))) {
        const [x, z] = [point.x - ahead.x * back + ahead.z * aside, point.z - ahead.z * back - ahead.x * aside];
        if (this.gap(from, x, z, turn, size) < NEAR) continue;
        const foot = surfaces.settle(size, x, top, z, turn, refused);
        if (foot && foot.y > from.y + FEET - 0.5 && !this.isInTheWay(foot) && this.canReach(surfaces, from, foot, size)) return { foot, turn };
      }
    }
    return null;
  }

  /** How far from the middle of her body its side would be. */
  private gap(from: THREE.Vector3, x: number, z: number, turn: number, size: THREE.Vector3) {
    const [dx, dz] = [from.x - x, from.z - z];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - size.x / 2), Math.max(0, Math.abs(dx * s + dz * c) - size.z / 2));
  }

  /** Never through a wall or a table top. */
  private canReach(surfaces: Surfaces, from: THREE.Vector3, foot: THREE.Vector3, size: THREE.Vector3) {
    const eye = from.clone().setY(from.y + 0.6);
    const line = foot.clone().setY(foot.y + size.y * 0.9).sub(eye);
    const length = line.length();
    const hit = surfaces.look(eye, line.normalize(), length - 0.05);
    return !hit;
  }

  update(dt: number, viewer: THREE.Vector3) {
    for (const suitcase of this.cases) suitcase.update(dt);
    if (!this.surfaces) return;
    // only once she slows down: it would run ahead of her all the way from the car
    const isStill = viewer.distanceTo(this.last) < 0.5 * dt;
    this.last.copy(viewer);
    this.stillness = isStill ? this.stillness + dt : 0;
    const { spot, haze } = this;
    haze.opacity = THREE.MathUtils.damp(haze.opacity, spot && this.stillness > 0.15 ? GHOST : 0, spot ? 8 : 30, dt);
    const suitcase = this.inHand;
    this.ghosts.forEach((ghost, i) => (ghost.visible = haze.opacity > 0.005 && this.cases[i] === suitcase));
    if (!spot || !suitcase) return;
    const ghost = this.ghosts[this.cases.indexOf(suitcase)];
    ghost.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, spot.turn);
    this.host.worldToLocal(suitcase.stand(ghost.position, spot.foot, ghost.quaternion));
  }
}
