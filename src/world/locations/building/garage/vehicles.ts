import { penOf } from '../../../../core/pen';
import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { HALF } from './size';

/** The files are about 1.9 long: scale gives the real size; width and length are of the file. */
export const VEHICLES = {
  'black-sedan-car': { scale: 2.42, width: 0.81, length: 1.9 },
  'navy-blue-sedan-car': { scale: 2.42, width: 0.82, length: 1.9 },
  'white-suv': { scale: 2.38, width: 0.91, length: 1.89 },
  'burgundy-hatchback-car': { scale: 2.2, width: 0.97, length: 1.9 },
  'blue-street-motorbike': { scale: 1.05, width: 0.6, length: 1.9 },
};

/** The soft dark patch under a parked vehicle: without it they seem to float. */
export function createShadowMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const draw = penOf(canvas);
  draw.filter = 'blur(10px)';
  draw.fillStyle = '#000';
  draw.beginPath();
  draw.roundRect(20, 18, 88, 92, 22);
  draw.fill();
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.75, depthWrite: false });
}

/** Cars in their spaces, noses to the aisle, and Carol's motorbike. */
export function parkVehicles(builder: Builder, z: number) {
  const shadow = createShadowMaterial();
  const park = (name: keyof typeof VEHICLES, x: number, at: number, turn: number) => {
    const { scale, width, length } = VEHICLES[name];
    builder.place(`vehicles/${name}.glb`, { x, z: at, turn, scale, solid: true });
    const patch = new THREE.PlaneGeometry(width * scale * 1.25, length * scale * 1.12).rotateX(-Math.PI / 2);
    builder.mesh(patch, shadow, [x, 0.009, at]).castShadow = false;
  };
  // the back row looks towards +z, the front row towards -z
  (['burgundy-hatchback-car', 'black-sedan-car', 'white-suv'] as const).forEach((name, i) => park(name, -6 + i * 2.8, z - HALF + 2.4, 0));
  park('navy-blue-sedan-car', -6, z + HALF - 2.4, Math.PI);
  park('blue-street-motorbike', -3.2, z + HALF - 1.8, Math.PI);
  // the last space is for Carol's own car, which brings its shadow along; the spaces beside and
  // across from it stay empty, or there would be no room to drive out
}
