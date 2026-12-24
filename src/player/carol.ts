import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Input } from '../input/input';

const SPEED = 2.2;
const HALF = 0.5;
const RADIUS = 0.3;

/** Boneco provisório no lugar da Carol, com câmera sobre o ombro. */
export class Carol {
  readonly model = new THREE.Group();
  private yaw = 0;
  private pitch = -0.15;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;

  constructor(scene: THREE.Scene, private world: RAPIER.World) {
    const material = new THREE.MeshStandardMaterial({ color: 0x8a3b45 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(RADIUS, HALF * 2), material);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.15), material);
    nose.position.set(0, 0.5, -0.33);
    torso.castShadow = true;
    this.model.add(torso, nose);
    scene.add(this.model);

    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0.3, HALF + RADIUS + 0.02, 1.2));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), this.body);
    this.controller = world.createCharacterController(0.02);
  }

  get position() {
    return this.model.position;
  }

  update(dt: number, input: Input) {
    const look = input.takeLook();
    this.yaw -= look.x * 0.0025;
    this.pitch = THREE.MathUtils.clamp(this.pitch - look.y * 0.0025, -0.9, 0.5);

    const move = input.move();
    const step = new THREE.Vector3(move.x, 0, -move.y).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw).multiplyScalar(SPEED * dt);
    if (step.lengthSq() > 0) this.model.rotation.y = Math.atan2(-step.x, -step.z);
    this.controller.computeColliderMovement(this.collider, { x: step.x, y: -2 * dt, z: step.z });
    const moved = this.controller.computedMovement();
    const p = this.body.translation();
    const next = { x: p.x + moved.x, y: p.y + moved.y, z: p.z + moved.z };
    this.body.setNextKinematicTranslation(next);
    this.model.position.set(next.x, next.y, next.z);
  }

  /** A câmera se aproxima quando há parede atrás. */
  placeCamera(camera: THREE.PerspectiveCamera) {
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const head = this.position.clone().add(new THREE.Vector3(0, 0.6, 0));
    const offset = new THREE.Vector3(0.4, 0.25, 1.7).applyQuaternion(camera.quaternion);
    const distance = offset.length();
    const direction = offset.normalize();
    const hit = this.world.castShape(head, { x: 0, y: 0, z: 0, w: 1 }, direction, new RAPIER.Ball(0.15), 0, distance, true, undefined, undefined, this.collider);
    camera.position.copy(head).addScaledVector(direction, hit ? hit.time_of_impact : distance);
  }
}
