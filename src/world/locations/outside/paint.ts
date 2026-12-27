import { penOf } from '../../../core/pen';
import * as THREE from 'three';

/** A picture drawn by hand, for signs and windows. */
export function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(penOf(canvas));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Words in the middle of a coloured board, shrunk until they fit. */
export function board(text: string, width: number, height: number, ground: string, ink: string, border = ink) {
  return paint(width, height, (draw) => {
    draw.fillStyle = ground;
    draw.fillRect(0, 0, width, height);
    draw.strokeStyle = border;
    draw.lineWidth = 5;
    draw.strokeRect(6, 6, width - 12, height - 12);
    const lines = text.split('\n');
    let size = (height * 0.62) / lines.length;
    do draw.font = `bold ${size}px Arial, sans-serif`;
    while (Math.max(...lines.map((line) => draw.measureText(line).width)) > width - 28 && (size -= 2) > 8);
    draw.fillStyle = ink;
    draw.textAlign = 'center';
    draw.textBaseline = 'middle';
    lines.forEach((line, i) => draw.fillText(line, width / 2, (height * (i + 0.5)) / lines.length + (lines.length > 1 ? 0 : 2)));
  });
}
