import * as THREE from 'three';
import { createPhotoMaterial } from '../../../shared/materials';
import { loadCovers } from '../magazines';
import { paint } from '../paint';
import { createLabels, createSigns } from './atlas';

export type Materials = ReturnType<typeof createMaterials>;

/** A picture of square panels with their joints, repeated. */
function tiles(ground: string, joint: string, speckle: number, random: () => number) {
  const texture = paint(256, 256, (draw) => {
    draw.fillStyle = ground;
    draw.fillRect(0, 0, 256, 256);
    for (let i = 0; i < speckle; i++) {
      draw.fillStyle = `rgba(${random() < 0.5 ? '0,0,0' : '255,255,255'},${random() * 0.09})`;
      draw.fillRect(random() * 256, random() * 256, 1 + random() * 2, 1 + random() * 2);
    }
    draw.fillStyle = joint;
    for (const at of [0, 127]) {
      draw.fillRect(at, 0, 2, 256);
      draw.fillRect(0, at, 256, 2);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** All the station is made of. Colours come by the vertex, so that one material serves many things. */
export function createMaterials(name: string, random: () => number) {
  const plain = (parameters: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, ...parameters });
  const covers = loadCovers();
  const concrete = createPhotoMaterial('garagefloor', 1, 1);
  concrete.vertexColors = true;
  const brick = createPhotoMaterial('darkbrick', 1, 1);
  brick.vertexColors = true;
  // the lamps hang too near it to light it: it gives back a little of its own
  const panels = tiles('#d6d5cf', '#9a9994', 1500, random);
  const ceiling = plain({ map: panels, roughness: 0.95, emissive: 0xffffff, emissiveMap: panels, emissiveIntensity: 0.3 });
  return {
    plain: plain(),
    metal: plain({ roughness: 0.3, metalness: 0.75 }),
    // smooth painted walls
    wall: plain({ roughness: 0.88 }),
    concrete,
    brick,
    // large porcelain tiles, sixty centimetres, and the grid of the ceiling
    floor: plain({ map: tiles('#b9b6ae', '#77746e', 2600, random), roughness: 0.38, metalness: 0.05 }),
    ceiling,
    /** What shines of itself: lamps, strips of light, the backs of the fridges. */
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbfe0f0, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.13, depthWrite: false, vertexColors: true }),
    covers: new THREE.MeshStandardMaterial({ map: covers, roughness: 0.32, vertexColors: true, emissive: 0xffffff, emissiveMap: covers, emissiveIntensity: 0.12 }),
    labels: createLabels(),
    signs: createSigns(name),
  };
}
