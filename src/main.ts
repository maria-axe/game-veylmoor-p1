import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { say, unlockAudio } from './audio/voice';
import { Input } from './input/input';
import { Carol } from './player/carol';
import './style.css';
import { interactButton } from './ui/hud';
import { buildRoom } from './world/room';

await RAPIER.init();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // poupa o celular
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 4, 14);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 50);
const resize = () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const door = buildRoom(scene, world);
const carol = new Carol(scene, world);
const input = new Input(renderer.domElement, interactButton);

const start = document.querySelector<HTMLButtonElement>('#start')!;
let playing = false;
start.addEventListener('click', () => {
  unlockAudio();
  playing = true;
  start.hidden = true;
});

const timer = new THREE.Timer();
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  if (playing) {
    carol.update(dt, input);
    world.timestep = dt;
    world.step();

    const toDoor = door.position.clone().sub(carol.position);
    const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(carol.model.quaternion);
    const canOpen = !door.opened && toDoor.length() < 1.6 && facing.dot(toDoor.setY(0).normalize()) > 0.5;
    interactButton.hidden = !canOpen;
    if (input.takeInteract() && canOpen) {
      door.open();
      setTimeout(() => say('call'), 800);
      setTimeout(() => say('someone'), 3400);
    }
    door.update(dt);
  }
  carol.placeCamera(camera);
  renderer.render(scene, camera);
});
