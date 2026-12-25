import * as THREE from 'three';
import { drawTexture } from '../../../shared/art';
import type { Builder } from '../../../shared/builder';
import { createMaterial } from '../../../shared/materials';
import type { RooftopMaterials } from './rooftop-materials';

/** The two strings: where they hang along z, and from which x to which. */
export const STRINGS = { at: [-5.5, 2.4], from: -5.8, to: 8.6, top: 2.68, sag: 0.4 };
const BULBS = 22;

/** A soft round halo, to add light around each bulb. */
function createHalo() {
  return drawTexture(128, 128, (ctx) => {
    const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,214,150,0.9)');
    glow.addColorStop(0.18, 'rgba(255,180,90,0.45)');
    glow.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Hanging bulbs on a wire between poles, `z` being the middle of the terrace. */
export function createStringLights(builder: Builder, z: number, { metal }: RooftopMaterials) {
  const { from, to, top, sag } = STRINGS;
  const glass = createMaterial({ color: 0xffd9a0, emissive: 0xffb050, emissiveIntensity: 2.2, roughness: 0.2 });
  const halos: number[] = [];
  const height = (t: number) => top - Math.sin(t * Math.PI) * sag;

  for (const offset of STRINGS.at) {
    for (const x of [from, to]) builder.cylinder(0.035, 0.04, 2.7, metal, [x, 1.35, z + offset]);
    const wire = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => new THREE.Vector3(from + (i / 16) * (to - from), height(i / 16), z + offset)));
    builder.mesh(new THREE.TubeGeometry(wire, 64, 0.008, 5), metal, [0, 0, 0]).castShadow = false;
    for (let i = 1; i < BULBS; i++) {
      const t = i / BULBS;
      const x = from + t * (to - from);
      const y = height(t);
      builder.cylinder(0.022, 0.028, 0.06, metal, [x, y - 0.035, z + offset]).castShadow = false;
      const bulb = builder.mesh(new THREE.SphereGeometry(0.065, 14, 10), glass, [x, y - 0.12, z + offset]);
      bulb.scale.y = 1.25;
      bulb.castShadow = false;
      halos.push(x, y - 0.12, z + offset);
    }
  }
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.Float32BufferAttribute(halos, 3));
  const halo = new THREE.PointsMaterial({ map: createHalo(), size: 0.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  builder.scene.add(new THREE.Points(points, halo));
}
