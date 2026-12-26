import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Builder } from '../../../shared/builder';
import { litAsOne, loadCutOut } from '../../../shared/cut-out';

/** The plants of the picture, left to right and top to bottom, and how tall each stands in metres. */
const KINDS = { periwinkle: 0.75, gazania: 0.72, ursinia: 0.7, dandelion: 0.55, shrub: 1.1, fern: 0.85, heliophila: 0.8, grass: 0.62 };
export type Kind = keyof typeof KINDS;
const ORDER = Object.keys(KINDS) as Kind[];

let material: THREE.MeshLambertMaterial | undefined;

/** One clump: three cards crossed, each with the whole plant on it. */
function clump(kind: Kind, size: number, turn: number, shade: number) {
  const height = KINDS[kind] * size;
  const pick = ORDER.indexOf(kind);
  const geometry = mergeGeometries([0, 1, 2].map((i) => new THREE.PlaneGeometry(height, height).translate(0, height / 2 - 0.02, height * 0.08).rotateY(turn + (i * Math.PI) / 3)));
  const { uv, normal, position } = geometry.attributes;
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < uv.count; i++) {
    const up = uv.getY(i);
    // a hair inside the cell, so that no neighbour shows at the edge
    uv.setXY(i, ((pick % 4) + 0.01 + uv.getX(i) * 0.98) / 4, (1 - Math.floor(pick / 4) + 0.005 + up * 0.98) / 2);
    normal.setXYZ(i, position.getX(i) * 0.6, 1, position.getZ(i) * 0.6);
    // darker towards the soil; the grass is short, and its picture dark already
    color.fill(kind === 'grass' ? shade * (1.1 + 0.9 * up) : shade * (0.6 + 0.6 * up), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geometry;
}

/** Collects plants for a stretch of ground and sets them all down in one piece. */
export class Bed {
  private clumps: THREE.BufferGeometry[] = [];

  constructor(private builder: Builder) {
    material ??= litAsOne(new THREE.MeshLambertMaterial({ map: loadCutOut('plants'), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true }));
  }

  add(kind: Kind, x: number, y: number, z: number, size = 1) {
    const { random } = this.builder;
    this.clumps.push(clump(kind, size * (0.8 + random() * 0.4), random() * Math.PI, 0.75 + random() * 0.35).translate(x, y, z));
  }

  finish() {
    if (!this.clumps.length) return;
    this.builder.mesh(mergeGeometries(this.clumps), material!, [0, 0, 0]).castShadow = false;
    this.clumps = [];
  }
}
