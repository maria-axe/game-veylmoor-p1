import { penOf } from '../../core/pen';
import * as THREE from 'three';
import type { Builder } from '../../world/shared/builder';
import { createMaterial, createPhotoMaterial } from '../../world/shared/materials';

/** The size of the book that falls: thickness, height and depth. */
export const BOOK = { thick: 0.036, high: 0.205, deep: 0.135 };

/** Double lines, corner leaves and a lozenge, as pressed in gold on old covers; rubbed off here and there. */
function createTooling() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [320, 512];
  const paint = penOf(canvas);
  paint.strokeStyle = '#fff';
  for (const [inset, width] of [[16, 5], [27, 2], [50, 2]]) {
    paint.lineWidth = width;
    paint.strokeRect(inset, inset, 320 - inset * 2, 512 - inset * 2);
  }
  paint.lineWidth = 2.5;
  for (const [x, y] of [[50, 50], [270, 50], [270, 462], [50, 462]]) {
    const [right, down] = [x < 160 ? 1 : -1, y < 256 ? 1 : -1];
    for (const size of [22, 34, 46]) {
      paint.beginPath();
      paint.moveTo(x, y + down * size);
      paint.quadraticCurveTo(x + right * size * 0.9, y + down * size * 0.9, x + right * size, y);
      paint.stroke();
    }
  }
  for (const size of [70, 58, 26]) {
    paint.beginPath();
    for (let k = 0; k <= 4; k++) paint.lineTo(160 + Math.sin((k * Math.PI) / 2) * size * 0.72, 256 + Math.cos((k * Math.PI) / 2) * size * 1.2);
    paint.stroke();
  }
  // years of hands
  paint.globalCompositeOperation = 'destination-out';
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    paint.globalAlpha = 0.15 + random() * 0.6;
    paint.beginPath();
    paint.arc(random() * 320, random() * 512, 1 + random() * 7, 0, 7);
    paint.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** An old clothbound book, its pages showing on three sides: standing, the spine to +z. */
export function createBook(builder: Builder) {
  const book = new THREE.Group();
  const cloth = createPhotoMaterial('linen', 1, 1.4, 0xa03028);
  const paper = createMaterial({ color: 0xb9ab8c, roughness: 1 });
  const { thick, high, deep } = BOOK;
  for (const side of [-1, 1]) builder.roundedBox([0.004, high, deep], cloth, [side * (thick / 2 - 0.002), 0, 0], 0.0015, book);
  builder.roundedBox([thick, high, 0.006], cloth, [0, 0, deep / 2 - 0.003], 0.003, book);
  builder.box([thick - 0.008, high - 0.012, deep - 0.012], paper, [0, 0, -0.001], book);
  // the frame tooled on its covers, half worn away
  const gilt = new THREE.MeshStandardMaterial({ map: createTooling(), color: 0xc9a45c, transparent: true, roughness: 0.5, metalness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const side of [-1, 1]) {
    const cover = builder.mesh(new THREE.PlaneGeometry(deep - 0.012, high - 0.01), gilt, [side * (thick / 2 + 0.0004), 0, 0], book);
    cover.rotation.y = (side * Math.PI) / 2;
    cover.castShadow = false;
  }
  for (const y of [-0.075, 0.06, 0.085]) builder.box([thick + 0.001, 0.004, 0.002], builder.brass, [0, y, deep / 2], book);
  book.visible = false;
  builder.scene.add(book);
  return book;
}

/** A tumbler, and the water in it from 0 to 1. */
export function createGlass(builder: Builder) {
  const glass = new THREE.Group();
  const clear = new THREE.MeshStandardMaterial({ color: 0xdfeaf0, transparent: true, opacity: 0.24, roughness: 0.04, metalness: 0.25, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 9 });
  const wall = [[0, 0.006], [0.026, 0.006], [0.0295, 0.012], [0.034, 0.118], [0.0325, 0.119], [0.028, 0.014], [0, 0.012]].map(([r, y]) => new THREE.Vector2(r, y - 0.06));
  builder.mesh(new THREE.LatheGeometry(wall, 28), clear, [0, 0, 0], glass).castShadow = false;
  const drink = new THREE.MeshStandardMaterial({ color: 0x9fc0cc, transparent: true, opacity: 0.4, roughness: 0.03, envMapIntensity: 9 });
  const water = builder.mesh(new THREE.CylinderGeometry(0.031, 0.028, 0.092, 28).translate(0, 0.046, 0), drink, [0, -0.046, 0], glass);
  water.castShadow = false;
  // clear, but still there for the lens, which would take it for the wall behind
  const place = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
  const body = builder.mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.12, 20), place, [0, 0, 0], glass);
  body.castShadow = false;
  body.renderOrder = 10;
  glass.visible = false;
  builder.scene.add(glass);
  return {
    group: glass,
    fill(share: number) {
      water.visible = share > 0.01;
      water.scale.y = Math.max(0.01, share);
    },
  };
}

/** Water from the tap to the glass or the sink. */
export function createStream(builder: Builder) {
  const look = new THREE.MeshStandardMaterial({ color: 0xc6dde6, transparent: true, opacity: 0.5, roughness: 0.05, envMapIntensity: 8 });
  const stream = builder.mesh(new THREE.CylinderGeometry(0.0065, 0.0045, 1, 10).translate(0, -0.5, 0), look, [0, 0, 0]);
  stream.castShadow = false;
  stream.visible = false;
  return stream;
}

/** Sheets of black one behind another: a doorway that nothing can be seen through from the front, which is +z. */
export function createDarkness(builder: Builder, width: number, height: number) {
  const group = new THREE.Group();
  const sheets = 9;
  for (let i = 0; i < sheets; i++) {
    const last = i === sheets - 1;
    const black = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: !last, opacity: last ? 1 : 0.4, depthWrite: last, fog: false });
    const sheet = builder.mesh(new THREE.PlaneGeometry(width, height), black, [0, 0, -i * 0.09], group);
    sheet.castShadow = sheet.receiveShadow = false;
    sheet.renderOrder = sheets - i;
  }
  group.visible = false;
  builder.scene.add(group);
  return group;
}
