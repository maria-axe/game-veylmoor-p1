import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Builder } from '../../shared/builder';
import { AVENUE, DEPTH, OUTER } from './layout';
import { paint } from './paint';

/** The face of a tower at night: a grid of windows, a few still lit. */
function face(seed: number, wall: string, glass: string, lit: string) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return paint(512, 1024, (draw) => {
    // hazy with the city's glow towards the foot
    const air = draw.createLinearGradient(0, 0, 0, 1024);
    air.addColorStop(0, wall);
    air.addColorStop(1, '#3a2f38');
    draw.fillStyle = air;
    draw.fillRect(0, 0, 512, 1024);
    // rain stains
    for (let i = 0; i < 220; i++) {
      draw.fillStyle = `rgba(0,0,0,${random() * 0.09})`;
      draw.fillRect(random() * 512, random() * 1024, 2 + random() * 9, 60 + random() * 380);
    }
    for (let y = 16; y < 1000; y += 40) {
      // the edge of each floor
      draw.fillStyle = 'rgba(255,255,255,0.035)';
      draw.fillRect(0, y - 9, 512, 3);
      draw.fillStyle = 'rgba(0,0,0,0.25)';
      draw.fillRect(0, y - 6, 512, 2);
      for (let x = 20; x < 490; x += 40) {
        draw.fillStyle = 'rgba(0,0,0,0.35)';
        draw.fillRect(x - 2, y - 2, 28, 28);
        draw.fillStyle = glass;
        draw.fillRect(x, y, 24, 24);
        if (random() < 0.13) {
          // no two alike: how bright, how far the blind is down
          draw.globalAlpha = 0.25 + random() * 0.6;
          const blind = random() < 0.6 ? Math.floor(random() * 16) : 0;
          const light = draw.createLinearGradient(0, y, 0, y + 24);
          light.addColorStop(0, lit);
          light.addColorStop(1, wall);
          draw.fillStyle = light;
          draw.fillRect(x, y + blind, 24, 24 - blind);
          draw.globalAlpha *= 0.35;
          draw.fillStyle = lit;
          draw.fillRect(x, y, 24, blind);
          draw.globalAlpha = 1;
        }
        draw.fillStyle = wall;
        draw.fillRect(x + 11, y, 2, 24);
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
  // walls and roofs are gathered by squares of ground and drawn together: a box with a
  // picture on some sides and not on others would cost six drawings each
  const gathered = new Map<string, { material: THREE.Material; parts: THREE.BufferGeometry[] }>();
  const gather = (geometry: THREE.BufferGeometry, material: THREE.Material, [x, y, at]: [number, number, number]) => {
    const key = `${material.uuid} ${Math.floor(x / 64)} ${Math.floor(at / 64)}`;
    if (!gathered.has(key)) gathered.set(key, { material, parts: [] });
    gathered.get(key)!.parts.push(geometry.translate(x, y, at));
  };
  /** Some of the six sides of a box: east, west, top, bottom, south, north. */
  const sides = (box: THREE.BoxGeometry, wanted: number[]) => {
    const some = box.clone();
    const index = box.index!.array;
    some.setIndex(wanted.flatMap((i) => Array.from(index.slice(box.groups[i].start, box.groups[i].start + box.groups[i].count))));
    some.clearGroups();
    return some;
  };
  for (const map of faces) {
    // no fog: they stand against the sky, which has none either
    const material = new THREE.MeshBasicMaterial({ map, color: 0xb0b0b0, fog: false });
    const roof = new THREE.MeshBasicMaterial({ color: 0x24212b, fog: false });
    for (const [x, at] of clear.filter((_, i) => i % faces.length === faces.indexOf(map))) {
      const [width, height, depth] = [6 + random() * 6, 13 + random() * 20, 6 + random() * 3];
      const [cx, cz] = [x + random() * 8 - 4, z + at + random() * 4 - 2];
      const block = (w: number, h: number, d: number, y: number) => {
        const box = new THREE.BoxGeometry(w, h, d);
        gather(sides(box, [0, 1, 4, 5]), material, [cx, y + h / 2, cz]);
        gather(sides(box, [2, 3]), roof, [cx, y + h / 2, cz]);
      };
      block(width, height, depth, 0);
      // some step back towards the top, some carry a mast
      const top = random() < 0.6 ? 2 + random() * 6 : 0;
      if (top) block(width * 0.6, top, depth * 0.6, height);
      if (random() < 0.4) gather(new THREE.CylinderGeometry(0.06, 0.12, 4, 6), roof, [cx, height + top + 2, cz]);
    }
  }
  for (const { material, parts } of gathered.values()) {
    const mesh = builder.mesh(mergeGeometries(parts), material, [0, 0, 0]);
    mesh.castShadow = mesh.receiveShadow = false;
  }
}
