import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Input } from '../input/input';
import { listenFrom } from '../audio/street-sounds';
import type { Carol } from '../player/carol';
import { type Interactable, pickTarget, type Sees } from './interaction';
import { isTouchDevice } from './settings';

/** What the loop needs from the world. */
export interface Level {
  interactables: Interactable[];
  walls: Set<number>;
  update(dt: number, viewer: THREE.Vector3): number;
  cull(camera: THREE.PerspectiveCamera): void;
}

interface GameParts {
  world: RAPIER.World;
  level: Level;
  carol: Carol;
  input: Input;
  camera: THREE.PerspectiveCamera;
  interactButton: HTMLButtonElement;
  showPrompt(text: string | null): void;
  showViewHint(text: string | null, isTouch: boolean): void;
}

/** Returns the function that advances and draws one frame of the game. */
export function createGameFrame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, { world, level, carol, input, camera, interactButton, showPrompt, showViewHint }: GameParts) {
  const touch = isTouchDevice();
  // on phones the shadows are redrawn every other frame
  renderer.shadowMap.autoUpdate = !touch;
  let frame = 0;
  let target: Interactable | undefined;
  const view = new THREE.Vector3();
  const sees: Sees = (from, to) => {
    const eye = from.clone().setY(from.y + 0.6);
    const direction = to.clone().sub(eye);
    // every spot is just in front of its surface, so there is next to no slack
    const length = Math.max(0, direction.length() - 0.03);
    const ray = new RAPIER.Ray(eye, direction.normalize());
    return !world.castRay(ray, length, false, undefined, undefined, undefined, undefined, (other) => level.walls.has(other.handle));
  };

  return (dt: number) => {
    carol.update(dt, input);
    world.timestep = dt;
    world.step();

    // the camera of the last frame is what the player is looking at
    camera.getWorldDirection(view).setY(0).normalize();
    // seated, the other seats are out of the question, but what is at hand is not
    const items = carol.isSitting ? level.interactables.filter((item) => !item.seat) : level.interactables;
    target = carol.door ?? pickTarget(items, carol.position, view, target, sees);
    if (input.takeInteract()) {
      if (target?.seat) carol.sit(target.seat);
      else if (target) {
        if (!carol.isSitting) carol.faceTowards(target.position);
        target.use();
      } else if (carol.isSitting) carol.stand();
    }
    // read after using it, so the text changes at once
    // in the car only its door is at hand, and not while it moves
    const seated = carol.door ? carol.door.prompt() : ((target?.seat ? null : target?.prompt()) ?? 'Levantar');
    const action = carol.isSitting ? seated : (target?.prompt() ?? null);
    showPrompt(action);
    showViewHint(carol.viewHint, touch);
    // on touch, also a button to press
    interactButton.hidden = !action || !touch;
    if (action) interactButton.setAttribute('aria-label', action);

    const shift = level.update(dt, carol.position);
    if (shift) carol.shift(shift);
    carol.placeCamera(camera, level.walls);
    listenFrom(camera);

    // rooftop and garage are far along z; from elsewhere they are not even drawn
    // the garage opens onto the street, which is seen a long way
    const far = carol.position.z < -60 ? 190 : carol.position.z < -40 ? 50 : 22;
    if (camera.far !== far) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    level.cull(camera);
    if (touch) renderer.shadowMap.needsUpdate = frame++ % 2 === 0;
    renderer.render(scene, camera);
  };
}
