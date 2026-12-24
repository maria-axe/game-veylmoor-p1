import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Input } from '../input/input';

// as animações foram feitas para 1,37 m/s (andar) e 4,34 m/s (correr);
// o ritmo de cada uma segue a velocidade, para os pés não escorregarem
const WALK_SPEED = 1.25;
const RUN_SPEED = 3;
const JUMP_SPEED = 3; // sobe cerca de meio metro
const GRAVITY = 9.81;

type Pose = 'idle' | 'walk' | 'run' | 'jump';
const HALF = 0.5;
const RADIUS = 0.23; // estreita o bastante para passar entre os móveis
/** Altura do centro do corpo quando ela está no chão. */
const REST = HALF + RADIUS + 0.02;

/** Gira o osso para que ele aponte na direção pedida, em coordenadas do mundo. */
function aim(bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3) {
  bone.updateWorldMatrix(true, true);
  const current = child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(current, direction.normalize());
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(turn);
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
}

/** O arquivo não traz animação parada: baixa os braços da pose original e faz a respiração. */
function idleClip(model: THREE.Object3D) {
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

/** O último quadro da caminhada não bate com o primeiro: aproxima os finais para não dar tranco. */
function closeLoop(clip: THREE.AnimationClip) {
  for (const track of clip.tracks) {
    const size = track.getValueSize();
    const keys = track.times.length;
    const blend = Math.min(6, keys - 1);
    const gap = Array.from({ length: size }, (_, k) => {
      let first = track.values[k];
      // um quaternion e o seu negativo são a mesma rotação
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

/** A Carol, com câmera sobre o ombro. */
export class Carol {
  readonly model = new THREE.Group();
  private yaw = 0;
  private pitch = -0.15;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private mixer?: THREE.AnimationMixer;
  private actions?: Record<Pose, THREE.AnimationAction>;
  private pose: Pose = 'idle';
  private fall = 0; // velocidade vertical
  private velocity = new THREE.Vector3();
  private reach = 1.6; // distância atual da câmera
  private frame = 1 / 60;
  private airborne = false;
  readonly ready: Promise<void>;

  constructor(scene: THREE.Scene, private world: RAPIER.World) {
    scene.add(this.model);

    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0.3, REST, 1.2));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), this.body);
    this.controller = world.createCharacterController(0.02);
    this.ready = this.load();
  }

  private async load() {
    const gltf = await new GLTFLoader().loadAsync('models/carol/carol.glb');
    const body = gltf.scene;
    body.traverse((node) => {
      node.castShadow = node.receiveShadow = true;
      node.frustumCulled = false;
    });
    const clip = (name: string) => {
      const found = THREE.AnimationClip.findByName(gltf.animations, name)!;
      // o quadril não pode arrastar o corpo para longe: quem anda é o jogo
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
    const idle = idleClip(body);
    this.mixer = new THREE.AnimationMixer(body);
    this.actions = {
      idle: this.mixer.clipAction(idle),
      walk: this.mixer.clipAction(walk).setEffectiveTimeScale(WALK_SPEED / 1.37),
      run: this.mixer.clipAction(run).setEffectiveTimeScale(RUN_SPEED / 4.34),
      // não há animação de pulo: congela a passada aberta da corrida
      jump: this.mixer.clipAction(run.clone()),
    };
    this.actions.idle.play();
    body.rotation.y = Math.PI; // o arquivo olha para +z; o jogo anda para -z
    body.position.y = -(HALF + RADIUS);
    this.model.add(body);
  }

  get position() {
    return this.model.position;
  }

  /** O elevador a leva para outra área, em z. */
  shift(dz: number) {
    const p = this.body.translation();
    const next = { x: p.x, y: p.y, z: p.z + dz };
    this.body.setTranslation(next, true);
    this.body.setNextKinematicTranslation(next);
    this.model.position.z = next.z;
  }

  update(dt: number, input: Input) {
    this.frame = dt;
    const look = input.takeLook();
    this.yaw -= look.x * 0.0025;
    this.pitch = THREE.MathUtils.clamp(this.pitch - look.y * 0.0025, -0.6, 0.22);

    const move = input.move();
    const running = input.running();
    const speed = running ? RUN_SPEED : WALK_SPEED;
    const step = new THREE.Vector3(move.x, 0, -move.y).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw).multiplyScalar(speed);
    // arranca, para e vira aos poucos
    this.velocity.lerp(step, 1 - Math.exp(-9 * dt));
    if (step.lengthSq() > 0) {
      const heading = Math.atan2(-step.x, -step.z);
      const turn = Math.atan2(Math.sin(heading - this.model.rotation.y), Math.cos(heading - this.model.rotation.y));
      this.model.rotation.y += turn * (1 - Math.exp(-12 * dt));
    }
    step.copy(this.velocity).multiplyScalar(dt);
    this.holdBack(step, running);

    if (input.takeJump() && !this.airborne) {
      this.airborne = true;
      this.fall = JUMP_SPEED;
    }
    // no chão o movimento vertical é zero: empurrar para baixo fazia o controlador travar o passo
    if (this.airborne) this.fall -= GRAVITY * dt;
    this.controller.computeColliderMovement(this.collider, { x: step.x, y: this.airborne ? this.fall * dt : 0, z: step.z });
    const moved = this.controller.computedMovement();
    const p = this.body.translation();
    const next = { x: p.x + moved.x, y: p.y + moved.y, z: p.z + moved.z };
    if (this.airborne && this.fall < 0 && next.y <= REST) {
      next.y = REST;
      this.fall = 0;
      this.airborne = false;
    }
    this.body.setNextKinematicTranslation(next);
    this.model.position.set(next.x, next.y, next.z);

    const moving = Math.hypot(moved.x, moved.z) > 0.25 * dt; // mais de 25 cm/s
    this.setPose(this.airborne ? 'jump' : !moving ? 'idle' : running ? 'run' : 'walk');
    this.mixer?.update(dt);
  }

  /**
   * O corpo desenhado vai além da cápsula, principalmente correndo. Antes de andar, olha
   * à frente e para mais cedo de cara com um obstáculo, sem ficar mais larga dos lados.
   */
  private holdBack(step: THREE.Vector3, running: boolean) {
    const length = Math.hypot(step.x, step.z);
    if (length < 1e-5) return;
    const direction = { x: step.x / length, y: 0, z: step.z / length };
    const thin = 0.12;
    const front = running ? 0.56 : 0.38; // do centro até onde chegam pés e cabeça
    // três sondas lado a lado: só conta obstáculo largo, de frente. Quina de porta, pé de
    // cadeira ou parede em ângulo ficam com a cápsula, que desliza sem agarrar.
    const centre = this.body.translation();
    const probe = (side: number) =>
      this.world.castShape(
        { x: centre.x - direction.z * side, y: centre.y, z: centre.z + direction.x * side },
        { x: 0, y: 0, z: 0, w: 1 }, direction, new RAPIER.Capsule(0.5, thin),
        0, front - thin + length, true, undefined, undefined, this.collider,
      );
    const hit = probe(0);
    if (!hit || !probe(-0.2) || !probe(0.2)) return;
    const normal = new THREE.Vector3(hit.normal1.x, 0, hit.normal1.z).normalize();
    let facing = normal.x * direction.x + normal.z * direction.z;
    if (facing > 0) {
      normal.negate();
      facing = -facing;
    }
    if (facing > -0.8) return;
    // tira só a parte do passo que vai contra o obstáculo: de lado ela continua deslizando
    const into = -(step.x * normal.x + step.z * normal.z);
    const allowed = Math.max(0, hit.time_of_impact - (front - thin)) * -facing;
    if (into > allowed) step.addScaledVector(normal, into - allowed);
  }

  private setPose(pose: Pose) {
    if (pose === this.pose || !this.actions) return;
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

  /**
   * Câmera sobre o ombro. Primeiro vai da cabeça para o lado, depois para trás: assim ela
   * não passa pelo batente das portas. Encosta na hora quando há parede e se afasta devagar.
   */
  placeCamera(camera: THREE.PerspectiveCamera, walls: Set<number>) {
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    const head = this.position.clone().add(new THREE.Vector3(0, 0.6, 0));
    const ball = new RAPIER.Ball(0.2);
    const free = (from: THREE.Vector3, direction: THREE.Vector3, distance: number) => {
      const hit = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, direction, ball, 0, distance, true, undefined, undefined, undefined, undefined, (other) => walls.has(other.handle));
      return hit ? hit.time_of_impact : distance;
    };
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
    const shoulder = head.clone().addScaledVector(right, free(head, right, 0.35));
    const back = new THREE.Vector3(0, 0.25, 1.6).applyQuaternion(camera.quaternion);
    const distance = back.length();
    const direction = back.normalize();
    const room = free(shoulder, direction, distance);
    this.reach = room < this.reach ? room : THREE.MathUtils.damp(this.reach, room, 4, this.frame);
    camera.position.copy(shoulder).addScaledVector(direction, this.reach);
    camera.position.y = Math.min(camera.position.y, 2.5); // abaixo do teto
    this.model.visible = this.reach > 0.45; // encostada na parede, o boneco taparia a tela
  }
}
