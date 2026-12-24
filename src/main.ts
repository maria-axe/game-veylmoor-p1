import { unlockClick } from './audio/click';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createStorm } from './audio/storm';
import { unlockAudio } from './audio/voice';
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
scene.fog = new THREE.Fog(0x000000, 6, 18);
const environment = new THREE.PMREMGenerator(renderer);
scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.08;
environment.dispose();
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 50);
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
const room = buildRoom(scene, world);
const carol = new Carol(scene, world);
const input = new Input(renderer.domElement, interactButton, jumpButton);

const loading = document.querySelector<HTMLDivElement>('#loading')!;
const loadingText = document.querySelector<HTMLParagraphElement>('#loading-text')!;
const loadingBar = document.querySelector<HTMLDivElement>('#loading-bar')!;
/**
 * Enche a barra até "value" (0 a 1) no tempo pedido. A animação é do CSS, sobre transform,
 * e por isso continua mesmo quando o jogo está ocupado preparando a cena.
 */
const fill = (value: number, seconds: number) => {
  loadingBar.style.setProperty('--time', `${seconds}s`);
  loadingBar.style.setProperty('--value', String(value));
  loadingBar.setAttribute('aria-valuenow', String(Math.round(value * 100)));
};
const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
const start = document.querySelector<HTMLButtonElement>('#start')!;
const menu = document.querySelector<HTMLDivElement>('#menu')!;
// o botão só libera quando o código terminou de carregar
start.disabled = false;
start.textContent = 'Novo jogo';
start.addEventListener('click', () => {
  unlockAudio();
  unlockClick();
  start.disabled = true;
  start.textContent = 'Carregando...';
  loading.hidden = false;
  loadingBar.getBoundingClientRect(); // desenha a barra vazia antes de começar a encher
  // os arquivos já vêm baixando desde o menu; a barra enche devagar mesmo que já tenham chegado
  fill(0.85, 3.5);
  Promise.all([room.ready, carol.ready, wait(3.5)]).catch((error) => console.error('Falha ao carregar o jogo', error)).finally(async () => {
    loadingText.textContent = 'Preparando a casa...';
    // devagar até quase o fim; o último pedaço só quando o jogo estiver pronto de verdade
    fill(0.96, 6);
    const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    // deixa a tela desenhar o aviso antes de travar um instante preparando a cena
    await frames();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    room.warmUp(renderer);
    // o jogo desenha o primeiro quadro ainda por baixo do carregamento
    playing = true;
    menu.hidden = true;
    await frames();
    loadingText.textContent = 'Pronto';
    fill(1, 0.5);
    await wait(0.7);
    loading.hidden = true;
    jumpButton.hidden = !matchMedia('(pointer: coarse)').matches;
    storm.stop();
  });
});

const touch = matchMedia('(pointer: coarse)').matches;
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
    const flat = (item: { position: THREE.Vector3 }) => item.position.clone().sub(carol.position).setY(0);
    const target = room.interactables
      .filter((item) => item.prompt() !== null && flat(item).length() < 1.3 && facing.dot(flat(item).normalize()) > 0.4)
      .sort((a, b) => flat(a).length() - flat(b).length())[0];
    // no computador é só apertar E, sem texto na tela; no toque, um botão pequeno com um ícone
    interactButton.hidden = !target || !touch;
    if (target) interactButton.setAttribute('aria-label', target.prompt()!);
    if (input.takeInteract()) target?.use();
    const shift = room.update(dt, carol.position);
    if (shift) carol.shift(shift);
  }
  carol.placeCamera(camera, room.walls);
  // o terraço e a garagem ficam longe em z; fora deles, nem são desenhados
  const far = carol.position.z < -40 ? 50 : 22;
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.render(scene, camera);
});
