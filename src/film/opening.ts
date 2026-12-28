import type * as THREE from 'three';
import type { Carol } from '../player/carol';
import { isTouchDevice } from '../core/settings';
import { closeFilmScreen } from '../ui/film-screen';
import { createCrew } from './crew';
import { Film } from './film';
import { Lens } from './lens';
import { createDream } from './scenes/dream';
import { createFalseAwakening } from './scenes/false-awakening';
import { createKitchen } from './scenes/kitchen';
import { createTelevisionScene } from './scenes/television';
import { createTrueAwakening } from './scenes/true-awakening';
import type { Stage } from './stage';

/** The side of the bed, where she is when the player takes her over. */
const EDGE = { x: -0.95, z: -0.15, heading: 0 };

interface View {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

/**
 * The film the game opens with: a dream of the cabin, a waking that is also a dream, and the real one.
 * update draws nothing: it moves the world, Carol and the camera by one frame.
 */
export function createOpening(stage: Stage, carol: Carol, { renderer, scene, camera }: View, moveWorld: (dt: number, viewer: THREE.Vector3) => void) {
  const crew = createCrew(stage, carol);
  const { fov } = camera;
  // phones have enough with the picture itself
  const lens = isTouchDevice() ? null : new Lens(renderer);
  let onEnd = () => {};
  const film = new Film(
    [createDream(crew), createFalseAwakening(crew), createKitchen(crew), createTelevisionScene(crew), createTrueAwakening(crew)],
    camera,
    (dt) => {
      crew.actor.update(dt);
      moveWorld(dt, carol.position);
    },
    (isHidden) => carol.seeAsHer(isHidden),
    () => {
      crew.wrap();
      stage.setGloom(0);
      stage.setBedroomDoor(false);
      camera.fov = fov;
      lens?.dispose();
      camera.updateProjectionMatrix();
      carol.release();
      carol.dress();
      carol.teleport(EDGE.x, EDGE.z, EDGE.heading);
      closeFilmScreen(1.8);
      onEnd();
    },
  );
  return {
    get isPlaying() {
      return film.isPlaying;
    },
    get exposure() {
      return film.exposure;
    },
    update: (dt: number) => film.update(dt),
    /** Draws it through the lens of the film. */
    render: () => (lens ? lens.render(scene, camera, film.focus) : renderer.render(scene, camera)),
    /** Fetches what only the film needs: its sounds, and what she wears in it. */
    prepare: () => Promise.all([crew.loadSounds(), carol.wearPyjamas()]),
    play(then: () => void) {
      onEnd = then;
      // while developing, ?film=kitchen@6 starts six seconds into that scene
      const [name, at] = (import.meta.env.DEV && new URLSearchParams(location.search).get('film')?.split('@')) || [];
      film.play(name, Number(at ?? 0));
    },
  };
}
