import * as THREE from 'three';
import { createPleatedCurtain } from '../../../props/pleated-curtain';
import { createWindowSky } from '../../../props/window-sky';
import type { Builder } from '../../../shared/builder';
import { createPhotoMaterial } from '../../../shared/materials';

/** Window with the city at night, curtains and moonlight. */
export function createBedroomWindow(builder: Builder) {
  createWindowSky(builder, [2.595, 1.6, 1.2]);
  for (const y of [0.98, 1.6, 2.22]) builder.box([0.08, 0.06, 1.2], builder.trim, [2.57, y, 1.2]);
  for (const z of [0.62, 1.2, 1.78]) builder.box([0.08, 1.3, 0.05], builder.trim, [2.57, 1.6, z]);
  const fabric = createPhotoMaterial('wool', 2, 3, 0x6a2a32);
  fabric.side = THREE.DoubleSide;
  for (const z of [0.42, 1.98]) {
    createPleatedCurtain(builder, fabric, [2.47, 1.42, z], { width: 0.42, height: 1.95, folds: 62, depth: 0.035 }).rotation.y = -Math.PI / 2;
  }
  builder.mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.2, 8), builder.brass, [2.47, 2.42, 1.2]).rotation.x = Math.PI / 2;

  const moon = new THREE.SpotLight(0x8aa4e0, 22, 9, 0.65, 0.6);
  moon.position.set(2.45, 2.2, 1.2);
  moon.target.position.set(0, 0, 0.2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(512, 512);
  moon.shadow.bias = -0.002;
  builder.scene.add(moon, moon.target);
}
