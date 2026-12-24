import { drawTexture } from '../../../shared/art';

/** Desktop picture of Carol's computer (what she reads is in Portuguese). */
export const createWallpaper = () =>
drawTexture(720, 400, (ctx) => {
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
