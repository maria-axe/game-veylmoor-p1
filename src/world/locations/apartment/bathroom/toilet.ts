import * as THREE from 'three';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';

/** Outline of the bowl, turned around its axis: [radius, height]. */
const PROFILE = [[0.001, 0], [0.11, 0], [0.12, 0.03], [0.085, 0.1], [0.09, 0.18], [0.15, 0.27], [0.19, 0.36], [0.195, 0.4], [0.155, 0.4], [0.13, 0.33], [0.07, 0.27], [0.001, 0.26]];

/** Bowl with water, seat, raised lid and tank, plus the paper roll. */
export function createToilet(builder: Builder, white: THREE.Material) {
  const points = PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  builder.mesh(new THREE.LatheGeometry(points, 40), white, [-1.35, 0, -3.36]).scale.z = 1.25; // oval
  const water = createMaterial({ color: 0x4f8f9e, emissive: 0x0d2a30, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.85 });
  const surface = builder.mesh(new THREE.CircleGeometry(0.128, 40), water, [-1.35, 0.335, -3.36]);
  surface.rotation.x = -Math.PI / 2;
  surface.scale.y = 1.25;
  const seat = builder.mesh(new THREE.TorusGeometry(0.17, 0.028, 12, 48), white, [-1.35, 0.41, -3.36]);
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1, 1.25, 0.6);
  const lid = builder.cylinder(0.185, 0.185, 0.025, white, [-1.35, 0.63, -3.13]);
  lid.rotation.x = Math.PI / 2 - 0.08;
  lid.scale.z = 1.2;
  builder.roundedBox([0.22, 0.38, 0.22], white, [-1.35, 0.2, -3.09]); // foot against the wall
  builder.roundedBox([0.46, 0.36, 0.18], white, [-1.35, 0.6, -2.995], 0.03);
  builder.roundedBox([0.49, 0.045, 0.2], white, [-1.35, 0.8, -2.995], 0.015);
  builder.cylinder(0.022, 0.022, 0.02, builder.steel, [-1.35, 0.83, -2.995]);
  builder.cylinder(0.06, 0.06, 0.11, createMaterial({ color: 0xe8e4da, roughness: 1 }), [-0.93, 0.7, -2.98]).rotation.z = Math.PI / 2;
  builder.solid([0.48, 0.6, 0.72], [-1.35, 0.3, -3.25]);
}
