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
  showPrompt(text: string | null, key: string): void;
  showViewHint(text: string | null, isTouch: boolean): void;
}

/** How near the handle she must be for F to take the car. */
const CAR_REACH = 1.8;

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
    const items = level.interactables.filter((item) => !item.isVehicle && !(carol.isSitting && item.seat));
    target = carol.isBusy ? undefined : pickTarget(items, carol.position, view, target, sees);
    // the car has its own key: in her seat it is the way out, on foot the way in
    const car = carol.door ?? (carol.isSitting || carol.isBusy ? undefined : level.interactables.find((item) => item.isVehicle && item.prompt() !== null && carol.position.distanceTo(item.position) < CAR_REACH));
    let isPressed = input.takeInteract();
    // on touch there is one button: it takes the car when there is nothing else at hand
    if (car && (input.takeVehicle() || (isPressed && !target && !(carol.isSitting && !carol.door)))) {
      if (car.seat) carol.sit(car.seat);
      car.use();
      isPressed = false;
    } else input.takeVehicle();
    if (isPressed) {
      if (target?.seat) carol.sit(target.seat);
      else if (target) {
        const thing = target;
        const spot = carol.isSitting ? null : thing.standAt?.();
        const act = () => {
          if (!carol.isSitting) carol.faceTowards(thing.position);
          thing.use();
        };
        if (spot) carol.walkTo(spot, act);
        else act();
      } else if (carol.isSitting) carol.stand();
    }
    // read after using it, so the text changes at once
    const aimed = (target?.seat ? null : target?.prompt()) ?? null;
    const boarding = car?.prompt() ?? null;
    const sitting = carol.isSitting && !carol.door ? 'Levantar' : null;
    const action = aimed ?? boarding ?? sitting ?? target?.prompt() ?? null;
    showPrompt(action, !aimed && boarding ? 'F' : 'E');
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
    // by the lake it sees to the far end of the mist
    const far = carol.position.x < -1270 && carol.position.z < -60 ? 480 : carol.position.z < -60 ? 230 : carol.position.z < -40 ? 50 : 22;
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
