import * as THREE from 'three';

/** Texturas desenhadas por código: nada de arquivos de terceiros. */
function canvasTexture(repeat: [number, number], draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  draw(canvas.getContext('2d')!, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha / 2})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
}

export function wood(repeat: [number, number], lightness = 24) {
  return canvasTexture(repeat, (ctx, size) => {
    const planks = 8;
    const width = size / planks;
    for (let i = 0; i < planks; i++) {
      const tone = lightness + Math.random() * 8;
      ctx.fillStyle = `hsl(22, 35%, ${tone}%)`;
      ctx.fillRect(i * width, 0, width, size);
      for (let g = 0; g < 14; g++) {
        ctx.fillStyle = `rgba(20,8,0,${0.08 + Math.random() * 0.18})`;
        ctx.fillRect(i * width + Math.random() * width, 0, 1 + Math.random() * 2, size);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(i * width, 0, 2, size);
      ctx.fillRect(i * width, Math.random() * size, width, 2);
    }
    speckle(ctx, size, 2500, 0.2);
  });
}

export function wallpaper(repeat: [number, number]) {
  return canvasTexture(repeat, (ctx, size) => {
    ctx.fillStyle = '#6b6f66';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 64) {
      ctx.fillStyle = 'rgba(30,35,30,0.28)';
      ctx.fillRect(x, 0, 24, size);
      for (let y = 32; y < size; y += 64) {
        ctx.fillStyle = 'rgba(200,190,150,0.22)';
        ctx.beginPath();
        ctx.ellipse(x + 44, y, 5, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // manchas de umidade
    for (let i = 0; i < 12; i++) {
      const x = Math.random() * size, y = Math.random() * size, r = 20 + Math.random() * 60;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
      stain.addColorStop(0, 'rgba(40,30,10,0.18)');
      stain.addColorStop(1, 'rgba(40,30,10,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(ctx, size, 5000, 0.15);
  });
}

export function fabric(color: string) {
  return canvasTexture([2, 2], (ctx, size) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, 16000, 0.18);
  });
}
