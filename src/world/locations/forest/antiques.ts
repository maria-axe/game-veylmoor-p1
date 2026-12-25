import * as THREE from 'three';
import type { Builder, Vec3 } from '../../shared/builder';
import { createMaterial } from '../../shared/materials';
import { mergeStatic } from '../../shared/merge-static';
import { paint } from '../outside/paint';
import { dusty } from './dust';

interface House {
  front: number;
  back: number;
  half: number;
  z: number;
  solid: (size: Vec3, position: Vec3, isWall?: boolean) => unknown;
}

/**
 * What was left behind long ago: a gramophone, a valve radio, trunks, wooden barrels,
 * furniture under sheets, torn curtains and the litter of years.
 */
export function leaveAntiques(builder: Builder, indoors: THREE.Group, outdoors: THREE.Group, { front, back, half, z, solid }: House) {
  const { random } = builder;
  const wood = dusty(createMaterial({ color: 0x3a2314, roughness: 0.8 }));
  const iron = dusty(createMaterial({ color: 0x26211d, metalness: 0.6, roughness: 0.7 }));
  const brass = dusty(createMaterial({ color: 0x8a6c34, metalness: 0.75, roughness: 0.55, side: THREE.DoubleSide }));
  const linen = dusty(createMaterial({ color: 0x8d877a, roughness: 1, side: THREE.DoubleSide }));
  const shellac = createMaterial({ color: 0x0a0908, roughness: 0.35 });
  const floor = 0.06;
  const up = 3.18;

  // each piece is made about its own middle, then put where it belongs
  const inside = new THREE.Group();
  const outside = new THREE.Group();
  const piece = (x: number, y: number, at: number, turn = 0, host = inside) => builder.group([x, y, z + at], turn, host);
  const add = (host: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: Vec3) => {
    const mesh = builder.mesh(geometry, material, position, host);
    mesh.castShadow = false;
    return mesh;
  };
  const box = (host: THREE.Object3D, size: Vec3, material: THREE.Material, position: Vec3) => add(host, new THREE.BoxGeometry(...size), material, position);
  const turned = (host: THREE.Object3D, profile: [number, number][], material: THREE.Material, position: Vec3, sides = 20) =>
    add(host, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), material, position);

  function gramophone(x: number, y: number, at: number) {
    const player = piece(x, y, at, Math.PI);
    const dark = createMaterial({ color: 0x1c0f07, roughness: 0.45 });
    const walnut = createMaterial({ color: 0x4a2a14, roughness: 0.4 });
    const gilt = createMaterial({ color: 0xc29a48, metalness: 0.65, roughness: 0.32, side: THREE.DoubleSide });
    const rounded = (size: Vec3, material: THREE.Material, position: Vec3, radius: number) => {
      const mesh = builder.roundedBox(size, material, position, radius, player);
      mesh.castShadow = false;
      return mesh;
    };
    // a table on turned legs
    rounded([0.78, 0.05, 0.6], walnut, [0, 0.62, 0], 0.012);
    box(player, [0.68, 0.09, 0.5], dark, [0, 0.55, 0]);
    rounded([0.66, 0.03, 0.48], dark, [0, 0.16, 0], 0.01);
    for (const dx of [-0.31, 0.31]) {
      for (const dz of [-0.22, 0.22]) turned(player, [[0, 0], [0.022, 0], [0.034, 0.05], [0.018, 0.1], [0.028, 0.17], [0.017, 0.24], [0.033, 0.4], [0.02, 0.5], [0.032, 0.6], [0, 0.6]], walnut, [dx, 0, dz], 10);
    }
    // the case: a plinth, the sides with an inlaid panel, a moulded lid and brass corners
    rounded([0.5, 0.04, 0.5], dark, [0, 0.665, 0], 0.012);
    rounded([0.45, 0.14, 0.45], walnut, [0, 0.75, 0], 0.01);
    rounded([0.49, 0.03, 0.49], dark, [0, 0.832, 0], 0.01);
    box(player, [0.34, 0.085, 0.006], dark, [0, 0.75, 0.227]);
    box(player, [0.3, 0.06, 0.006], walnut, [0, 0.75, 0.23]);
    add(player, new THREE.CircleGeometry(0.018, 16), gilt, [0, 0.75, 0.235]);
    for (const dx of [-0.215, 0.215]) for (const dz of [-0.215, 0.215]) box(player, [0.03, 0.15, 0.03], gilt, [dx, 0.75, dz]);
    // the turntable and a grooved record
    const grooves = paint(256, 256, (draw) => {
      draw.fillStyle = '#0b0a09';
      draw.fillRect(0, 0, 256, 256);
      for (let r = 46; r < 126; r += 3) {
        draw.strokeStyle = `rgba(150, 140, 125, ${0.08 + random() * 0.14})`;
        draw.beginPath();
        draw.arc(128, 128, r, 0, Math.PI * 2);
        draw.stroke();
      }
      draw.fillStyle = '#7a2a1c';
      draw.beginPath();
      draw.arc(128, 128, 42, 0, Math.PI * 2);
      draw.fill();
      draw.strokeStyle = draw.fillStyle = '#c9a95c';
      draw.beginPath();
      draw.arc(128, 128, 36, 0, Math.PI * 2);
      draw.stroke();
      draw.font = '13px serif';
      draw.textAlign = 'center';
      draw.fillText('Victrola', 128, 114);
      draw.fillText('1924', 128, 152);
    });
    add(player, new THREE.CylinderGeometry(0.185, 0.185, 0.012, 40), gilt, [0, 0.853, 0.02]);
    add(player, new THREE.CircleGeometry(0.178, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grooves, roughness: 0.35 }), [0, 0.861, 0.02]);
    add(player, new THREE.CylinderGeometry(0.006, 0.006, 0.035, 8), gilt, [0, 0.875, 0.02]);
    const tube = (points: Vec3[], radius: number) => add(player, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, radius, 10), gilt, [0, 0, 0]);
    // the arm and its sound box resting on the record
    tube([[0.19, 0.85, -0.17], [0.19, 0.93, -0.17], [0.16, 0.945, -0.06], [0.11, 0.895, 0.05]], 0.011);
    add(player, new THREE.CylinderGeometry(0.032, 0.032, 0.02, 20).rotateZ(Math.PI / 2), gilt, [0.11, 0.893, 0.055]);
    // the crank on its side
    tube([[0.225, 0.75, 0.02], [0.29, 0.75, 0.02], [0.3, 0.72, 0.02], [0.3, 0.66, 0.02], [0.33, 0.66, 0.02]], 0.008);
    add(player, new THREE.CylinderGeometry(0.018, 0.018, 0.055, 12).rotateZ(Math.PI / 2), dark, [0.35, 0.66, 0.02]);
    // the horn: a swan neck from the back, opening into ribbed petals
    tube([[-0.14, 0.85, -0.19], [-0.14, 1.08, -0.21], [-0.08, 1.24, -0.17], [0, 1.3, -0.08]], 0.028);
    const flare = [[0.028, 0], [0.04, 0.1], [0.062, 0.19], [0.1, 0.27], [0.16, 0.33], [0.24, 0.37], [0.31, 0.385]].map(([r, h]) => new THREE.Vector2(r, h));
    const petals = new THREE.LatheGeometry(flare, 96);
    const points = petals.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const [px, py, pz] = [points.getX(i), points.getY(i), points.getZ(i)];
      const open = py / 0.385;
      const rib = Math.abs(Math.sin(Math.atan2(pz, px) * 5));
      const swell = 1 + (rib - 0.6) * 0.16 * open;
      points.setXYZ(i, px * swell, py + (rib - 0.6) * 0.035 * open ** 3, pz * swell);
    }
    petals.computeVertexNormals();
    const horn = add(player, petals, gilt, [0, 1.3, -0.08]);
    horn.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, new THREE.Vector3(0, 0.32, 1).normalize());
    // records leaning against a leg
    for (let i = 0; i < 4; i++) add(player, new THREE.CylinderGeometry(0.15, 0.15, 0.006, 32).rotateX(Math.PI / 2), i % 2 ? shellac : linen, [-0.46 - i * 0.012, 0.15, 0.02 * i]).rotation.set(0, Math.PI / 2, 0);
    solid([0.85, 1.3, 0.62], [x, 0.65, z + at]);
  }

  // the gramophone, against the side wall, facing into the room
  gramophone(back + 3, floor, half - 0.55);

  // a valve radio with its arched case, on the chest of drawers
  const radio = piece(front - 0.45, floor + 0.86, 1.75, -Math.PI / 2);
  box(radio, [0.36, 0.2, 0.2], wood, [0, 0.1, 0]);
  add(radio, new THREE.CylinderGeometry(0.18, 0.18, 0.2, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), wood, [0, 0.2, 0]);
  add(radio, new THREE.CircleGeometry(0.11, 24, 0, Math.PI), linen, [0, 0.2, 0.102]);
  for (const x of [-0.05, 0, 0.05]) box(radio, [0.012, 0.1, 0.006], wood, [x, 0.245, 0.105]);
  for (const x of [-0.08, 0.08]) add(radio, new THREE.CylinderGeometry(0.022, 0.022, 0.025, 12).rotateX(Math.PI / 2), brass, [x, 0.07, 0.11]);

  // trunks bound in iron
  const trunk = (x: number, y: number, at: number, turn: number) => {
    const chest = piece(x, y, at, turn);
    box(chest, [0.9, 0.36, 0.48], wood, [0, 0.18, 0]);
    add(chest, new THREE.CylinderGeometry(0.24, 0.24, 0.9, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), wood, [0, 0.36, 0]).scale.y = 0.55;
    for (const dx of [-0.32, 0.32]) box(chest, [0.05, 0.4, 0.5], iron, [dx, 0.2, 0]);
    box(chest, [0.08, 0.1, 0.02], brass, [0, 0.3, 0.25]);
  };
  trunk(back + 3.2, up, 2.5, Math.PI / 2);
  solid([0.5, 0.55, 0.9], [back + 3.2, up + 0.28, z + 2.5]);
  trunk(back + 1.45, floor, half - 0.45, 0.06);
  solid([0.9, 0.55, 0.5], [back + 1.45, 0.3, z + half - 0.45]);

  // furniture under dust sheets, the cloth falling in folds
  const sheeted = (x: number, y: number, at: number, height: number, radius: number) => {
    const shape = new THREE.LatheGeometry([[radius * 1.25, 0], [radius, height * 0.55], [radius * 0.85, height * 0.9], [radius * 0.5, height], [0, height * 1.02]].map(([r, h]) => new THREE.Vector2(r, h)), 48);
    const points = shape.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const [px, py, pz] = [points.getX(i), points.getY(i), points.getZ(i)];
      const turn = Math.atan2(pz, px);
      const fold = 1 + (Math.sin(turn * 11) * 0.09 + Math.sin(turn * 5 + 1) * 0.07) * (1 - (py / height) * 0.7);
      points.setXYZ(i, px * fold, py, pz * fold);
    }
    shape.computeVertexNormals();
    add(piece(x, y, at), shape, linen, [0, 0, 0]);
    solid([radius * 2, height, radius * 2], [x, y + height / 2, z + at]);
  };
  // under the stair, out of the way of anyone crossing the room
  sheeted(front - 3.9, floor, -half + 0.65, 0.95, 0.42);
  sheeted(front - 0.8, up, -2.4, 0.8, 0.55);

  // wooden barrels on the veranda and indoors
  const barrel = (x: number, y: number, at: number, host: THREE.Object3D) => {
    const cask = piece(x, y, at, random() * 6, host as THREE.Group);
    turned(cask, [[0, 0], [0.25, 0], [0.31, 0.22], [0.33, 0.42], [0.31, 0.62], [0.25, 0.84], [0, 0.8]], wood, [0, 0, 0], 14);
    for (const [r, h] of [[0.275, 0.09], [0.33, 0.29], [0.33, 0.57], [0.275, 0.76]]) add(cask, new THREE.TorusGeometry(r, 0.012, 5, 20).rotateX(Math.PI / 2), iron, [0, h, 0]);
  };
  barrel(back + 0.55, floor, half - 0.55, inside);
  solid([0.66, 0.85, 0.66], [back + 0.55, 0.45, z + half - 0.55]);
  for (const at of [3.6, 4.3]) {
    barrel(front + 0.55, 0.09, at, outside);
    solid([0.66, 0.85, 0.66], [front + 0.55, 0.5, z + at]);
  }

  // what is left of curtains, inside the windows
  const rag = paint(128, 256, (draw) => {
    draw.fillStyle = '#6d5f4a';
    draw.beginPath();
    draw.moveTo(0, 0);
    draw.lineTo(128, 0);
    for (let x = 128; x >= 0; x -= 8) draw.lineTo(x, 150 + random() * 105);
    draw.fill();
    for (let x = 6; x < 128; x += 14) {
      draw.fillStyle = 'rgba(20, 14, 8, 0.4)';
      draw.fillRect(x, 0, 5, 256);
    }
    draw.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 14; i++) {
      draw.beginPath();
      draw.ellipse(random() * 128, 60 + random() * 180, 2 + random() * 9, 3 + random() * 16, random(), 0, Math.PI * 2);
      draw.fill();
    }
  });
  const cloth = new THREE.MeshStandardMaterial({ map: rag, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const glass = createMaterial({ color: 0x07090c, roughness: 0.3, metalness: 0.5 });
  for (const at of [-2.9, 2.9]) {
    box(inside, [0.02, 1.15, 1.35], glass, [front - 0.14, 1.7, z + at]);
    box(inside, [0.05, 0.05, 1.8], iron, [front - 0.17, 2.34, z + at]);
    for (const side of [-0.55, 0.55]) add(inside, new THREE.PlaneGeometry(0.55, 1.45), cloth, [front - 0.19, 1.63, z + at + side]).rotation.y = -Math.PI / 2;
  }

  // leaves blown in, old papers and splinters of board
  const scrap = paint(64, 64, (draw) => {
    draw.fillStyle = '#fff';
    draw.beginPath();
    draw.moveTo(2, 32);
    draw.quadraticCurveTo(22, 8, 62, 30);
    draw.quadraticCurveTo(30, 54, 2, 32);
    draw.fill();
  });
  const litter = (count: number, host: THREE.Group, x0: number, x1: number, at0: number, at1: number, y: number) => {
    const flat = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: scrap, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 }), count);
    const item = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const isPaper = random() < 0.04;
      // more of it gathered along the walls
      const along = random();
      item.position.set(x0 + random() * (x1 - x0), y + random() * 0.012, z + (random() < 0.5 ? at0 + (at1 - at0) * along ** 2.5 : at1 - (at1 - at0) * along ** 2.5));
      item.rotation.set((random() - 0.5) * 0.25, random() * 6, (random() - 0.5) * 0.25);
      item.scale.setScalar(isPaper ? 0.2 + random() * 0.1 : 0.04 + random() * 0.09);
      item.updateMatrix();
      flat.setMatrixAt(i, item.matrix);
      flat.setColorAt(i, isPaper ? tint.setRGB(0.2, 0.17, 0.11) : tint.setHSL(0.06 + random() * 0.05, 0.5, 0.05 + random() * 0.1));
    }
    host.add(flat);
  };
  litter(420, indoors, back + 0.3, front - 0.3, -half + 0.3, half - 0.3, floor + 0.016);
  litter(130, indoors, back + 0.3, front - 4.9, -half + 0.3, half - 0.8, up + 0.01);
  litter(260, outdoors, front + 0.2, front + 2.3, -half, half, 0.095);
  for (const [x, y, at, length, turn, lean] of [[back + 2.6, floor + 0.03, 2.9, 1.4, 0.5, 0], [front - 2.6, floor + 0.03, -1.2, 0.9, 2.1, 0], [back + 0.4, floor + 0.8, 3.7, 1.7, 0, 0.2], [back + 4.2, up + 0.03, -1, 1.1, 1.2, 0]]) {
    const plank = piece(x, y, at, turn);
    box(plank, lean ? [0.05, length, 0.16] : [length, 0.04, 0.15], wood, [0, 0, 0]).rotation.z = lean;
  }

  mergeStatic(inside);
  mergeStatic(outside);
  indoors.add(inside);
  outdoors.add(outside);
}
