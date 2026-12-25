import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // easier on phones
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // asking the graphics card whether each shader compiled stalls it for seconds at the start;
  // only worth it while writing them
  renderer.debug.checkShaderErrors = location.search.includes('shader-errors');
  document.body.prepend(renderer.domElement);
  return renderer;
}

/** Dark scene with fog and a faint ambient reflection. */
export function createScene(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 6, 18);
  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.08;
  generator.dispose();
  return scene;
}
