import * as THREE from 'three';
import { drawWithReflections } from '../world/shared/reflection';
import { isTouchDevice } from './settings';

/** Draws the world from where the camera is; viewer is where Carol is. The film brings its own way to render. */
export function createDrawFrame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, cull: (camera: THREE.PerspectiveCamera) => void) {
  const touch = isTouchDevice();
  // on phones the shadows are redrawn every other frame
  renderer.shadowMap.autoUpdate = !touch;
  let frame = 0;
  return (viewer: THREE.Vector3, exposure = 1.3, render = () => renderer.render(scene, camera)) => {
    // rooftop and garage are far along z; from elsewhere they are not even drawn
    // the garage opens onto the street, which is seen a long way
    // by the lake it sees to the far end of the mist
    const far = viewer.x < -1270 && viewer.z < -60 ? 480 : viewer.z < -60 ? 230 : viewer.z < -40 ? 50 : 22;
    if (camera.far !== far) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = exposure;
    cull(camera);
    if (touch) renderer.shadowMap.needsUpdate = frame++ % 2 === 0;
    drawWithReflections(renderer, scene, camera, render);
  };
}
