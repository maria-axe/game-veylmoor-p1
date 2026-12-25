import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { createPhotoMaterial } from '../../../shared/materials';
import type { RooftopMaterials } from './rooftop-materials';

const RIBS = 8;
const RADIUS = 1.15;
const TOP = 2.45;
const DROP = 0.38;

/** A point of the cloth: around is 0 to 1 all the way round, out is 0 at the pole and 1 at the rim. */
function clothAt(around: number, out: number) {
  const between = Math.sin(((around * RIBS) % 1) * Math.PI); // 0 on a rib, 1 half way to the next
  const angle = around * Math.PI * 2;
  const radius = RADIUS * out * (1 - 0.035 * between);
  const y = TOP - DROP * out ** 1.5 - 0.055 * between * out;
  return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
}

/** A sheet going round the umbrella; at(around, down) gives each of its points. */
function sheet(rows: number, at: (around: number, down: number) => THREE.Vector3) {
  const geometry = new THREE.PlaneGeometry(1, 1, RIBS * 8, rows);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const point = at(uv.getX(i), 1 - uv.getY(i));
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Cloth canopy with its ribs, scalloped edge and wooden finial, on a pole at (x, z). */
export function createUmbrella(builder: Builder, x: number, z: number, { metal }: RooftopMaterials) {
  const cloth = createPhotoMaterial('linen', 9, 2, 0xb04436);
  cloth.side = THREE.DoubleSide;
  builder.mesh(sheet(10, clothAt), cloth, [x, 0, z]);
  const edge = sheet(2, (around, down) => {
    const point = clothAt(around, 1);
    point.y -= down * (0.07 + 0.06 * Math.sin(((around * RIBS) % 1) * Math.PI));
    return point;
  });
  builder.mesh(edge, cloth, [x, 0, z]);
  for (let i = 0; i < RIBS; i++) {
    const points = Array.from({ length: 7 }, (_, step) => clothAt(i / RIBS, step / 6).setY(TOP - DROP * (step / 6) ** 1.5 - 0.015));
    builder.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.009, 5), metal, [x, 0, z]);
    // the stretcher that holds each rib open
    const stretcher = new THREE.LineCurve3(new THREE.Vector3(0, TOP - 0.55, 0), points[3]);
    builder.mesh(new THREE.TubeGeometry(stretcher, 1, 0.007, 5), metal, [x, 0, z]);
  }
  builder.cylinder(0.022, 0.022, TOP, metal, [x, TOP / 2, z]);
  builder.mesh(new THREE.SphereGeometry(0.04, 12, 10), metal, [x, TOP + 0.04, z]);
}
