import * as THREE from 'three';
import { paint } from '../../outside/paint';
import type { Kit, Random, Turn } from './kit';

/** Where each thing lies in the one picture, as x, y, width and height of it. */
const PARTS = {
  lastStop: [0, 0, 1024, 150],
  gas: [0, 150, 360, 110],
  dontStop: [0, 512, 512, 240],
  yourName: [512, 512, 512, 218],
  pumpFace: [0, 300, 200, 200],
  dust: [200, 300, 300, 212],
  cobweb: [500, 300, 212, 212],
  noSmoking: [400, 150, 360, 150],
} as const;

export type Part = keyof typeof PARTS;

/** The letters as a knife makes them: straight cuts only, in a box from 0 to 1, across and down. */
const STROKES: Record<string, [number, number][][]> = {
  A: [[[0, 1], [0.5, 0]], [[0.5, 0], [1, 1]], [[0.18, 0.64], [0.84, 0.64]]],
  D: [[[0, 0], [0, 1]], [[0, 0], [0.7, 0.14], [1, 0.5], [0.7, 0.86], [0, 1]]],
  E: [[[0, 0], [0, 1]], [[0, 0], [0.95, 0]], [[0, 0.5], [0.72, 0.5]], [[0, 1], [0.95, 1]]],
  G: [[[0.96, 0.14], [0.55, 0], [0.08, 0.24], [0, 0.74], [0.42, 1], [0.98, 0.82], [0.98, 0.56]], [[0.56, 0.56], [1, 0.56]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
  I: [[[0.5, 0], [0.5, 1]]],
  K: [[[0, 0], [0, 1]], [[0.95, 0], [0.04, 0.56]], [[0.28, 0.42], [1, 1]]],
  M: [[[0, 1], [0.04, 0]], [[0.04, 0], [0.5, 0.62]], [[0.5, 0.62], [0.96, 0]], [[0.96, 0], [1, 1]]],
  N: [[[0, 1], [0, 0]], [[0, 0], [1, 1]], [[1, 1], [1, 0]]],
  O: [[[0.5, 0], [0.04, 0.26], [0, 0.72], [0.45, 1], [0.96, 0.74], [1, 0.3], [0.5, 0]]],
  P: [[[0, 1], [0, 0]], [[0, 0], [0.85, 0.1], [0.9, 0.42], [0, 0.55]]],
  R: [[[0, 1], [0, 0]], [[0, 0], [0.85, 0.08], [0.88, 0.4], [0, 0.52]], [[0.34, 0.5], [1, 1]]],
  S: [[[0.95, 0.12], [0.5, 0], [0.06, 0.2], [0.18, 0.44], [0.82, 0.58], [0.96, 0.82], [0.5, 1], [0.04, 0.88]]],
  T: [[[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
  U: [[[0, 0], [0.04, 0.72], [0.34, 1], [0.72, 0.98], [0.96, 0.7], [1, 0]]],
  W: [[[0, 0], [0.24, 1]], [[0.24, 1], [0.5, 0.3]], [[0.5, 0.3], [0.76, 1]], [[0.76, 1], [1, 0]]],
  Y: [[[0, 0], [0.5, 0.52]], [[1, 0], [0.5, 0.52]], [[0.5, 0.52], [0.5, 1]]],
  "'": [[[0.7, 0], [0.3, 0.26]]],
};

/** All that is painted, scratched, dusty or spun, in one picture and so drawn at once. */
export function createLettering(random: Random) {
  const texture = paint(1024, 768, (draw) => {
    const within = (part: Part, make: (w: number, h: number) => void) => {
      const [x, y, w, h] = PARTS[part];
      draw.save();
      draw.translate(x, y);
      draw.beginPath();
      draw.rect(0, 0, w, h);
      draw.clip();
      make(w, h);
      draw.restore();
    };
    const blot = (x: number, y: number, long: number, tall: number) => {
      draw.beginPath();
      draw.ellipse(x, y, long, tall, 0, 0, 7);
      draw.fill();
    };
    /** Takes paint away again: flakes, and streaks where the rain has run for years. */
    const wear = (w: number, h: number, flakes: number) => {
      draw.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < flakes; i++) {
        draw.globalAlpha = 0.25 + random() * 0.75;
        blot(random() * w, random() * h, 1 + random() * 7, 1 + random() * 4);
      }
      for (let i = 0; i < w / 14; i++) {
        draw.globalAlpha = random() * 0.5;
        draw.fillRect(random() * w, 0, 1 + random() * 6, h);
      }
      draw.globalAlpha = 1;
      draw.globalCompositeOperation = 'source-over';
    };
    const write = (part: Part, text: string, font: string, colour: string, flakes: number) =>
      within(part, (w, h) => {
        const rows = text.split('\n');
        draw.font = `bold ${(h / rows.length) * 0.8}px ${font}`;
        draw.textAlign = 'center';
        draw.textBaseline = 'middle';
        draw.fillStyle = colour;
        rows.forEach((row, i) => draw.fillText(row, w / 2, (h / rows.length) * (i + 0.5), w * 0.94));
        wear(w, h, flakes);
      });
    /**
     * Cut with a knife, stroke by stroke: no two letters of a size or on a line, each stroke gone over a few
     * times and run past its end, a dark groove with fresh pale wood along one lip of it.
     */
    const carve = (part: Part, text: string) =>
      within(part, (w, h) => {
        const rows = text.split('\n');
        const tall = (h / rows.length) * 0.64;
        const shake = (much: number) => (random() - 0.5) * much;
        draw.lineCap = 'round';
        const cut = (from: number[], to: number[], deep: number) => {
          const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
          const long = Math.hypot(dx, dy) || 1;
          const [past, before] = [random() * 0.16 + 0.02, random() * 0.1];
          const a = [from[0] - dx * before + shake(3), from[1] - dy * before + shake(3)];
          const b = [to[0] + dx * past + shake(3), to[1] + dy * past + shake(3)];
          const bend = shake(long * 0.09);
          const mid = [(a[0] + b[0]) / 2 - (dy / long) * bend, (a[1] + b[1]) / 2 + (dx / long) * bend];
          // a blade goes in thin, bites in the middle and leaves thin
          const blade = (colour: string, wide: number, ox: number, oy: number) => {
            draw.fillStyle = colour;
            const [nx, ny] = [(-dy / long) * wide, (dx / long) * wide];
            draw.beginPath();
            draw.moveTo(a[0] + ox, a[1] + oy);
            draw.quadraticCurveTo(mid[0] + nx + ox, mid[1] + ny + oy, b[0] + ox, b[1] + oy);
            draw.quadraticCurveTo(mid[0] - nx + ox, mid[1] - ny + oy, a[0] + ox, a[1] + oy);
            draw.fill();
          };
          blade(`rgba(172, 146, 108, ${0.45 + random() * 0.4})`, deep, 1.1, 1.5);
          blade(`rgba(14, 9, 5, ${0.8 + random() * 0.2})`, deep * 0.85, -0.3, -0.4);
        };
        rows.forEach((row, line) => {
          const widths = [...row].map((letter) => (letter === ' ' ? 0.45 : letter === "'" ? 0.2 : letter === 'I' ? 0.22 : letter === 'W' || letter === 'M' ? 0.86 : 0.6) * tall);
          const total = widths.reduce((sum, one) => sum + one + tall * 0.2, 0);
          const squeeze = Math.min(1, (w * 0.9) / total);
          let x = (w - total * squeeze) / 2 + shake(w * 0.04);
          const slope = shake(0.07);
          [...row].forEach((letter, i) => {
            const wide = widths[i] * squeeze * (0.85 + random() * 0.3);
            const size = tall * (0.82 + random() * 0.34);
            const top = (h / rows.length) * (line + 0.5) - size / 2 + shake(tall * 0.2) + (x - w / 2) * slope;
            const lean = shake(0.16);
            const deep = 3 + random() * 3.2;
            for (const stroke of STROKES[letter] ?? []) {
              const points = stroke.map(([px, py]) => [x + px * wide + (0.5 - py) * size * lean + shake(2.5), top + py * size + shake(2.5)]);
              for (let k = 1; k < points.length; k++) for (let pass = random() < 0.45 ? 2 : 1; pass > 0; pass--) cut(points[k - 1], points[k], deep * (pass > 1 ? 0.55 : 1));
            }
            x += (widths[i] + tall * 0.2) * squeeze;
          });
        });
        wear(w, h, 60);
      });
    const serif = 'Georgia, "Times New Roman", serif';
    write('lastStop', 'LAST  STOP', serif, '#a69a7c', 520);
    write('gas', 'GAS', serif, '#8f5a3c', 180);
    write('noSmoking', 'NO SMOKING\nSTOP ENGINE', serif, '#1d1611', 70);
    carve('dontStop', "DON'T STOP\nAT NIGHT");
    carve('yourName', 'WE KNOW\nYOUR NAME');
    within('pumpFace', (w, h) => {
      draw.fillStyle = '#9c9072';
      blot(w / 2, h / 2, w * 0.46, h * 0.46);
      draw.fillStyle = '#4a1d12';
      draw.font = `bold ${h * 0.3}px ${serif}`;
      draw.textAlign = 'center';
      draw.textBaseline = 'middle';
      draw.fillText('GAS', w / 2, h / 2);
      wear(w, h, 130);
    });
    // thick in the corners and along the foot, wiped thinner in the middle
    within('dust', (w, h) => {
      draw.fillStyle = 'rgba(96, 84, 66, 0.22)';
      draw.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = random() * w;
        const y = h - random() ** 2 * h;
        const edge = Math.max(Math.abs(x / w - 0.5), Math.abs(y / h - 0.5)) * 2;
        draw.fillStyle = `rgba(112, 98, 76, ${0.03 + edge * edge * 0.14})`;
        blot(x, y, 2 + random() * 10, 2 + random() * 6);
      }
    });
    // a web hung in a corner, its spokes from the top left
    within('cobweb', (w, h) => {
      draw.strokeStyle = 'rgba(178, 172, 160, 0.34)';
      draw.lineWidth = 0.8;
      const spokes = Array.from({ length: 9 }, (_, i) => (i / 8) * (Math.PI / 2));
      const reach = spokes.map(() => w * (0.62 + random() * 0.36));
      spokes.forEach((angle, i) => {
        draw.beginPath();
        draw.moveTo(0, 0);
        draw.lineTo(Math.cos(angle) * reach[i], Math.sin(angle) * reach[i]);
        draw.stroke();
      });
      for (let ring = 0.14; ring < 0.95; ring += 0.05 + random() * 0.06) {
        for (let i = 1; i < spokes.length; i++) {
          if (random() < 0.18) continue;
          const [a, b] = [i - 1, i].map((k) => [Math.cos(spokes[k]) * reach[k] * ring, Math.sin(spokes[k]) * reach[k] * ring]);
          draw.beginPath();
          draw.moveTo(a[0], a[1]);
          draw.quadraticCurveTo(((a[0] + b[0]) / 2) * 0.88, ((a[1] + b[1]) / 2) * 0.88, b[0], b[1]);
          draw.stroke();
        }
      }
    });
  });
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.05 });

  return (kit: Kit, part: Part, w: number, h: number, x: number, y: number, at: number, turn?: Turn) => {
    const [px, py, pw, ph] = PARTS[part];
    const shape = new THREE.PlaneGeometry(w, h);
    const { uv } = shape.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / 1024, 1 - (py + (1 - uv.getY(i)) * ph) / 768);
    kit.add(material, shape, x, y, at, turn);
  };
}

export type Letter = ReturnType<typeof createLettering>;
