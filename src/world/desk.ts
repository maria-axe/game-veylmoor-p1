import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { playSwitch } from '../audio/click';
import { drawn } from './art';
import { photo } from './assets';
import { mat, type Builder, type Vec3 } from './builder';
import type { Interactable } from './room';

/** Altura do tampo. */
export const DESK_TOP = 0.78;

/**
 * Bancada em L do quarto: a parte da janela vai até o canto e segue pela outra parede,
 * onde fica o computador com a cadeira gamer.
 */
export function buildDesk(b: Builder) {
  const { scene, mesh, box, solid } = b;
  const wood = photo('floor', 1.2, 0.5, 0x8a6a52);
  wood.roughness = 0.5;
  const metal = mat({ color: 0x17181c, metalness: 0.7, roughness: 0.4 });
  const black = mat({ color: 0x0c0c0f, roughness: 0.45 });
  const white = mat({ color: 0xdcd9d3, roughness: 0.55 });
  const soft = (size: Vec3, material: THREE.Material, pos: Vec3, radius = 0.02, parent?: THREE.Object3D) =>
    mesh(new RoundedBoxGeometry(...size, 3, radius), material, pos, parent);

  // tampo contínuo em L, com pés e um gaveteiro
  const y = DESK_TOP - 0.025;
  box([0.65, 0.05, 2.42], wood, [2.27, y, 1.59]); // debaixo da janela, até o canto
  box([1.47, 0.05, 0.65], wood, [1.21, y, 2.475]); // pela parede do fundo
  for (const [x, z] of [[2.0, 0.43], [2.52, 0.43], [0.53, 2.2], [0.53, 2.74]]) box([0.05, y, 0.05], metal, [x, y / 2, z]);
  box([0.52, 0.66, 0.6], wood, [2.3, 0.34, 2.46]);
  for (const h of [0.16, 0.38, 0.6]) box([0.02, 0.02, 0.16], metal, [2.03, h, 2.46]);
  solid([0.65, DESK_TOP, 2.42], [2.27, DESK_TOP / 2, 1.59]);
  solid([1.47, DESK_TOP, 0.65], [1.21, DESK_TOP / 2, 2.475]);

  // monitor fino, virado para quem senta (olhando para +z)
  soft([0.74, 0.43, 0.025], black, [1.1, 1.14, 2.66], 0.008);
  box([0.05, 0.16, 0.03], metal, [1.1, 0.87, 2.69]);
  soft([0.26, 0.014, 0.18], metal, [1.1, DESK_TOP + 0.007, 2.68], 0.005);
  const wallpaper = drawn(720, 400, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 400);
    sky.addColorStop(0, '#0b1630');
    sky.addColorStop(1, '#41597a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 720, 400);
    ctx.fillStyle = '#e8ecf5';
    ctx.beginPath();
    ctx.arc(560, 90, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#070b14';
    for (let x = 0; x < 740; x += 34) {
      const top = 230 + ((x * 37) % 70);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + 30, 370);
      ctx.lineTo(x - 30, 370);
      ctx.fill();
    }
    ctx.fillStyle = '#10141f';
    ctx.fillRect(0, 366, 720, 34);
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    for (const [i, name] of ['Desenhos', 'Músicas', 'Diário'].entries()) {
      ctx.fillStyle = '#d8b45a';
      ctx.fillRect(30, 30 + i * 80, 46, 36);
      ctx.fillStyle = '#eee';
      ctx.fillText(name, 53, 86 + i * 80);
    }
    ctx.fillStyle = '#eee';
    ctx.fillText('03:12', 672, 389);
  });
  const off = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.15, metalness: 0.4 });
  const on = new THREE.MeshBasicMaterial({ map: wallpaper, toneMapped: false });
  const screen = mesh(new THREE.PlaneGeometry(0.71, 0.4), off, [1.1, 1.14, 2.646]);
  screen.rotation.y = Math.PI;

  // teclado com as teclas, mouse e mousepad (a mão direita fica do lado -x)
  soft([0.95, 0.006, 0.34], black, [0.98, DESK_TOP + 0.003, 2.34], 0.002);
  soft([0.44, 0.022, 0.15], black, [1.12, DESK_TOP + 0.017, 2.34], 0.006);
  const keyGlow = mat({ color: 0x25262c, emissive: 0x7a1020, emissiveIntensity: 0 });
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 14; col++) box([0.025, 0.008, 0.022], keyGlow, [0.925 + col * 0.03, DESK_TOP + 0.031, 2.29 + row * 0.026]);
  }
  soft([0.062, 0.032, 0.105], black, [0.68, DESK_TOP + 0.022, 2.34], 0.015);
  box([0.006, 0.006, 0.025], keyGlow, [0.68, DESK_TOP + 0.04, 2.37]);

  // gabinete no chão, com uma fita de luz
  soft([0.22, 0.48, 0.46], black, [1.72, 0.25, 2.55], 0.012);
  const strip = mat({ color: 0x222228, emissive: 0xc0182c, emissiveIntensity: 0 });
  box([0.012, 0.38, 0.012], strip, [1.66, 0.26, 2.314]);
  solid([0.24, 0.5, 0.48], [1.72, 0.25, 2.55]);

  // cadeira gamer, de costas para o quarto
  const chair = new THREE.Group();
  chair.position.set(1.1, 0, 1.8);
  chair.rotation.y = -0.25;
  scene.add(chair);
  soft([0.52, 0.1, 0.5], black, [0, 0.38, 0], 0.045, chair);
  soft([0.22, 0.012, 0.46], white, [0, 0.43, 0], 0.005, chair);
  const back = new THREE.Group();
  back.position.set(0, 0.42, -0.23);
  back.rotation.x = -0.1;
  chair.add(back);
  soft([0.5, 0.66, 0.11], black, [0, 0.34, 0], 0.05, back);
  for (const side of [-1, 1]) {
    soft([0.08, 0.58, 0.14], white, [side * 0.235, 0.32, 0.015], 0.03, back);
    soft([0.07, 0.035, 0.3], black, [side * 0.31, 0.56, 0], 0.015, chair);
    box([0.035, 0.16, 0.05], metal, [side * 0.31, 0.47, -0.04], chair);
  }
  soft([0.26, 0.12, 0.06], white, [0, 0.57, 0.07], 0.028, back); // apoio de cabeça
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.25, 16), metal, [0, 0.21, 0], chair);
  for (let i = 0; i < 5; i++) {
    const leg = new THREE.Group();
    leg.rotation.y = (i / 5) * Math.PI * 2;
    chair.add(leg);
    box([0.32, 0.035, 0.05], metal, [0.16, 0.085, 0], leg);
    mesh(new THREE.SphereGeometry(0.035, 12, 8), white, [0.31, 0.037, 0], leg);
  }
  solid([0.56, 0.95, 0.56], [1.1, 0.475, 1.8]);

  const glow = new THREE.PointLight(0x7f9cd8, 0, 2.6);
  glow.position.set(1.1, 1.2, 2.3);
  scene.add(glow);

  let running = false;
  const interactable: Interactable = {
    position: new THREE.Vector3(1.1, 1, 2.3),
    prompt: () => (running ? 'Desligar o computador' : 'Ligar o computador'),
    use() {
      running = !running;
      playSwitch(running);
      screen.material = running ? on : off;
      glow.intensity = running ? 1.6 : 0;
      keyGlow.emissiveIntensity = running ? 1 : 0;
      strip.emissiveIntensity = running ? 2 : 0;
    },
  };
  return interactable;
}
