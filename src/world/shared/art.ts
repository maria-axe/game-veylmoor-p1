import * as THREE from 'three';
import { createRandom } from './random';

const random = createRandom(5);

/** Image drawn by code: paintings, sketches, carpet and signs. */
export function drawTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Pencil sketch of the nightmare cabin, a little different each time. */
export const createSketch = (index: number) =>
  drawTexture(150, 200, (ctx) => {
    ctx.fillStyle = '#b3a88e';
    ctx.fillRect(0, 0, 150, 200);
    ctx.strokeStyle = 'rgba(25,18,12,0.75)';
    const line = (x1: number, y1: number, x2: number, y2: number) => {
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        ctx.moveTo(x1 + random() * 3, y1 + random() * 3);
        ctx.lineTo(x2 + random() * 3, y2 + random() * 3);
        ctx.stroke();
      }
    };
    for (let i = 0; i < 9 + index; i++) {
      const x = random() * 150;
      line(x, 30 + random() * 40, x, 160);
      line(x, 70, x - 12, 55);
      line(x, 95, x + 13, 80);
    }
    ctx.fillStyle = '#b3a88e';
    ctx.fillRect(40, 95, 70, 65);
    line(45, 160, 45, 120);
    line(105, 160, 105, 120);
    line(38, 122, 75, 95);
    line(75, 95, 112, 122);
    line(45, 160, 105, 160);
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(67, 132, 16, 28);
    // nervous scribbles, stronger each time
    for (let i = 0; i < index * 5; i++) line(random() * 150, random() * 200, random() * 150, random() * 200);
  });

/** Dark painting for the frames: a forest under the moon. */
export const createPainting = (width: number, height: number) =>
  drawTexture(width, height, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#22303a');
    sky.addColorStop(0.65, '#8a7a58');
    sky.addColorStop(1, '#14100a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#d8cfa8';
    ctx.beginPath();
    ctx.arc(width * 0.7, height * 0.22, height * 0.06, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 70; i++) {
      const x = random() * width;
      const base = height * (0.66 + random() * 0.3);
      const tall = height * (0.15 + random() * 0.35);
      ctx.fillStyle = `rgba(${10 + random() * 20},${18 + random() * 20},14,0.92)`;
      ctx.beginPath();
      ctx.moveTo(x, base - tall);
      ctx.lineTo(x + tall * 0.2, base);
      ctx.lineTo(x - tall * 0.2, base);
      ctx.fill();
    }
  });

/** Rug with borders and diamonds. */
export const createCarpet = () =>
  drawTexture(512, 384, (ctx) => {
    ctx.fillStyle = '#4a1516';
    ctx.fillRect(0, 0, 512, 384);
    for (const [inset, color, width] of [[14, '#b39a68', 6], [30, '#1b1420', 16], [50, '#8a6a42', 4]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, 512 - inset * 2, 384 - inset * 2);
    }
    for (let x = 90; x < 440; x += 55) {
      for (let y = 90; y < 310; y += 50) {
        const centre = Math.hypot(x - 256, y - 192) < 90;
        ctx.fillStyle = centre ? '#6e4a30' : '#2a1622';
        ctx.beginPath();
        ctx.moveTo(x, y - 18);
        ctx.lineTo(x + 20, y);
        ctx.lineTo(x, y + 18);
        ctx.lineTo(x - 20, y);
        ctx.fill();
      }
    }
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = random() < 0.6 ? 'rgba(0,0,0,0.25)' : 'rgba(255,230,200,0.12)';
      ctx.fillRect(random() * 512, random() * 384, 2, 2);
    }
  });

