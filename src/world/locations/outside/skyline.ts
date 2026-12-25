import * as THREE from 'three';
import type { Builder } from '../../shared/builder';
import { AVENUE, DEPTH, OUTER } from './layout';
import { paint } from './paint';

/** The face of a tower at night: a grid of windows, a few still lit. */
function face(seed: number, wall: string, glass: string, lit: string) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return paint(128, 256, (draw) => {
    // hazy with the city's glow towards the foot
    const air = draw.createLinearGradient(0, 0, 0, 256);
    air.addColorStop(0, wall);
    air.addColorStop(1, '#4a3846');
    draw.fillStyle = air;
    draw.fillRect(0, 0, 128, 256);
    for (let y = 6; y < 250; y += 11) {
      for (let x = 6; x < 120; x += 13) {
        draw.fillStyle = random() < 0.16 ? lit : glass;
        draw.fillRect(x, y, 8, 6);
      }
    }
  });
}

/** Taller buildings further off, so that the roofs of the street are not the end of the city. */
export function skyline(builder: Builder, z: number) {
  const faces = [
    face(3, '#2e2a36', '#1b1d27', '#c9a870'),
    face(19, '#343036', '#20222a', '#9fb4d8'),
    face(57, '#252c3a', '#2f3a4c', '#d4b488'),
  ];
  const { random } = builder;
  const back = DEPTH + 16;
  const spots: [number, number][] = [];
  for (let x = OUTER.west; x <= OUTER.east; x += 17) spots.push([x, -OUTER.half - back], [x, OUTER.half + back]);
  for (let at = -OUTER.half + 6; at <= OUTER.half; at += 17) spots.push([OUTER.west - back, at], [OUTER.east + back, at]);
  // none standing in the avenue; more of them behind its houses
  const clear = spots.filter(([x, at]) => x > OUTER.west || Math.abs(at) > AVENUE.half + back);
  for (let x = AVENUE.end; x < OUTER.west - back; x += 19) {
    // further off behind the gas station, whose lot goes deeper than the houses
    const { from, to, back: lot } = AVENUE.station;
    clear.push([x, x > from - 10 && x < to + 10 ? -lot - 16 : -AVENUE.half - back], [x, AVENUE.half + back]);
  }
  clear.push([AVENUE.end - back, -8], [AVENUE.end - back, 10]);
  for (const map of faces) {
    // no fog: they stand against the sky, which has none either
    const material = new THREE.MeshBasicMaterial({ map, color: 0xb0b0b0, fog: false });
    const roof = new THREE.MeshBasicMaterial({ color: 0x24212b, fog: false });
    for (const [x, at] of clear.filter((_, i) => i % faces.length === faces.indexOf(map))) {
      const [width, height, depth] = [6 + random() * 6, 13 + random() * 20, 6 + random() * 3];
      const [cx, cz] = [x + random() * 8 - 4, z + at + random() * 4 - 2];
      const block = (w: number, h: number, d: number, y: number) => {
        const part = builder.mesh(new THREE.BoxGeometry(w, h, d), material, [cx, y + h / 2, cz]);
        part.material = [material, material, roof, roof, material, material] as unknown as THREE.Material;
        part.castShadow = part.receiveShadow = false;
      };
      block(width, height, depth, 0);
      // some step back towards the top, some carry a mast
      const top = random() < 0.6 ? 2 + random() * 6 : 0;
      if (top) block(width * 0.6, top, depth * 0.6, height);
      if (random() < 0.4) builder.mesh(new THREE.CylinderGeometry(0.06, 0.12, 4, 6), roof, [cx, height + top + 2, cz]).castShadow = false;
    }
  }
}
