import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createStorm } from './audio/storm';
import { say, unlockAudio } from './audio/voice';
import { Input } from './input/input';
import { createCover } from './menu/cover';
import { setupPanels } from './menu/panels';
import { setupSettings } from './menu/settings';
import { Carol } from './player/carol';
import { interactButton, jumpButton } from './ui/hud';
import { buildRoom } from './world/room';

await RAPIER.init();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // poupa o celular
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 4, 14);
const environment = new THREE.PMREMGenerator(renderer);
scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.08;
environment.dispose();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 50);
const storm = createStorm();
const cover = createCover(() => storm.thunder(0.6));
setupSettings(() => storm.updateVolume());
setupPanels();
// O primeiro clique ou toque na capa liga a chuva e entra em tela cheia.
// 'click' e não 'pointerdown': no celular o toque só libera som e tela cheia ao soltar.
addEventListener('click', () => {
  if (playing) return;
  storm.start();
  if (document.fullscreenEnabled && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
});

const resize = () => {
  cover.resize(innerWidth / innerHeight);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

let playing = false;
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const room = buildRoom(scene, world, () => {
  setTimeout(() => say('call'), 800);
  setTimeout(() => say('someone'), 3400);
});
const carol = new Carol(scene, world);
const input = new Input(renderer.domElement, interactButton, jumpButton);

const start = document.querySelector<HTMLButtonElement>('#start')!;
const menu = document.querySelector<HTMLDivElement>('#menu')!;
// o botão só libera quando o código terminou de carregar
start.disabled = false;
start.textContent = 'Novo jogo';
start.addEventListener('click', () => {
  unlockAudio();
  start.disabled = true;
  start.textContent = 'Carregando...';
  Promise.all([room.ready, carol.ready]).catch((error) => console.error('Falha ao carregar o jogo', error)).finally(() => {
    menu.classList.add('leaving');
    setTimeout(() => {
    playing = true;
    menu.hidden = true;
    jumpButton.hidden = !matchMedia('(pointer: coarse)').matches;
    storm.stop();
    }, 800);
  });
});

const timer = new THREE.Timer();
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  if (!playing) {
    cover.update(dt);
    renderer.toneMapping = THREE.NoToneMapping;
    cover.render(renderer);
    return;
  }
  {
    carol.update(dt, input);
    world.timestep = dt;
    world.step();

    const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(carol.model.quaternion);
    const target = room.interactables.find((item) => {
      const to = item.position.clone().sub(carol.position).setY(0);
      return item.prompt() !== null && to.length() < 1.3 && facing.dot(to.normalize()) > 0.4;
    });
    interactButton.hidden = !target;
    if (target) interactButton.textContent = `${target.prompt()} (E)`;
    if (input.takeInteract()) target?.use();
    room.update(dt);
  }
  carol.placeCamera(camera, room.walls);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.render(scene, camera);
});
