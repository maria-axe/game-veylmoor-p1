import * as THREE from 'three';
import { groundIt } from '../../shared/contact';
import type { Builder, Placement, Vec3 } from '../../shared/builder';
import { leaveAntiques } from './antiques';
import { dusty } from './dust';
import { paint } from '../outside/paint';

interface House {
  front: number;
  back: number;
  half: number;
  z: number;
  /** How high the group stands. */
  lift: number;
  solid: (size: Vec3, position: Vec3, isWall?: boolean) => unknown;
}

/**
 * The things in and about the cabin, all of them old. They go in its group, so they stand on
 * top of the hill. Returns those indoors, which need not be drawn while the door is shut,
 * and the gramophone.
 */
export function furnish(builder: Builder, group: THREE.Group, { front, back, half, z, lift, solid }: House) {
  const indoors = new THREE.Group();
  group.add(indoors);
  const worn = new Map<string, THREE.Material>();
  /** A dulled, darkened copy: the same models are new and clean back in the apartment. */
  const age = (material: THREE.Material, tone: number) => {
    const key = `${material.uuid} ${tone}`;
    let old = worn.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!old) {
      old = (material as THREE.MeshStandardMaterial).clone();
      old.color.multiply(new THREE.Color(tone));
      old.roughness = 1;
      old.metalness *= 0.4;
      dusty(old);
      worn.set(key, old);
    }
    return old;
  };
  interface Put extends Omit<Placement, 'x' | 'z' | 'solid'> {
    /** Whether she walks round it. */
    blocks?: boolean;
    isOutside?: boolean;
    tone?: number;
    /** Things to build on it while it still stands where it was placed. */
    then?: (object: THREE.Object3D, top: number) => void;
  }
  /** at: across the house from its middle. */
  const put = (name: string, x: number, at: number, { blocks = true, isOutside = false, tone = 0x97806a, then, ...rest }: Put = {}) => {
    builder.loading.push(
      builder.place(name, { x, z: z + at, ...rest }).then((object) => {
        const bounds = new THREE.Box3().setFromObject(object);
        const size = bounds.getSize(new THREE.Vector3());
        object.traverse((node) => {
          if (!(node instanceof THREE.Mesh)) return;
          const material = node.material as THREE.Material;
          // the candles and oil lamps come lit; nobody has lit these for years
          if (material.name.endsWith('_flame')) node.visible = false;
          else node.material = age(material, tone);
        });
        then?.(object, bounds.max.y);
        (isOutside ? group : indoors).add(object);
        if (rest.y === floor || rest.y === up) groundIt(object);
        if (blocks) solid([size.x, size.y, size.z], [x, (rest.y ?? 0) + size.y / 2, z + at], size.y > 1.4);
      }),
    );
  };
  const quarter = Math.PI / 2;
  const floor = 0.06;
  const up = 3.18;

  // a rug faded and eaten through, its pattern hardly there
  const weave = paint(256, 256, (draw) => {
    draw.fillStyle = '#4a2a20';
    draw.fillRect(0, 0, 256, 256);
    for (const [inset, color] of [[8, '#6d5a3e'], [18, '#2c1b17'], [30, '#5b3a2a'], [70, '#33201c']] as const) {
      draw.strokeStyle = color;
      draw.lineWidth = 6;
      draw.strokeRect(inset, inset, 256 - inset * 2, 256 - inset * 2);
    }
    for (let i = 0; i < 5000; i++) {
      draw.fillStyle = `rgba(${120 + builder.random() * 60}, ${105 + builder.random() * 50}, 80, ${builder.random() * 0.22})`;
      draw.fillRect(builder.random() * 256, builder.random() * 256, 1 + builder.random() * 5, 1);
    }
    draw.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 60; i++) {
      const isEdge = i < 45;
      const along = builder.random() * 256;
      const [x, y] = isEdge ? (i % 2 ? [along, i % 4 < 2 ? 0 : 256] : [i % 4 < 2 ? 0 : 256, along]) : [builder.random() * 256, builder.random() * 256];
      draw.beginPath();
      draw.ellipse(x, y, 2 + builder.random() * (isEdge ? 12 : 7), 2 + builder.random() * 9, builder.random() * 3, 0, Math.PI * 2);
      draw.fill();
    }
  });
  const rug = dusty(new THREE.MeshStandardMaterial({ map: weave, alphaTest: 0.5, roughness: 1 }));
  builder.box([2.6, 0.015, 3], rug, [back + 2.6, 0.068, z], indoors).castShadow = false;

  put('ArmChair_01', back + 2.1, -1.7, { y: floor, turn: quarter * 0.6, tone: 0x6a4c34 });
  put('wooden_bookshelf_worn', back + 0.45, -3.2, {
    y: floor,
    turn: quarter,
    tone: 0x7a6450,
    then: (shelf) => {
      const before = builder.scene.children.length;
      for (const y of builder.shelfHeights(shelf, back + 0.45, z - 3.2)) builder.bookRow(back + 0.45, y, z - 3.2, 0.8, 0.28, quarter);
      indoors.add(...builder.scene.children.slice(before));
    },
  });
  put('vintage_grandfather_clock_01', back + 0.45, 2, { y: floor, turn: quarter });
  put('painted_wooden_cabinet', front - 0.45, 3.2, { y: floor, turn: -quarter, tone: 0x6f6450 });
  put('GothicCommode_01', front - 0.45, 1.75, { y: floor, turn: -quarter, tone: 0x756050 });
  put('dining_table', front - 2.2, 2.1, {
    y: floor,
    scale: 0.6,
    then: (_, top) => {
      put('vintage_oil_lamp', front - 2.2, 1.9, { y: top, scale: 0.6, blocks: false });
      put('wine_bottles_01', front - 2.35, 2.35, { y: top, blocks: false });
      put('wooden_bowl_01', front - 1.95, 2.3, { y: top, blocks: false });
      put('brass_candleholders', front - 2.05, 2.05, { y: top, scale: 0.4, blocks: false });
    },
  });
  put('dining_chair_02', front - 2.2, 1.2, { y: floor, tone: 0x6e5844 });
  put('dining_chair_02', front - 1.4, 2.7, {
    y: floor,
    tone: 0x6e5844,
    blocks: false,
    then: (chair) => {
      chair.rotation.set(0, -quarter * 1.3, Math.PI / 2 - 0.1, 'YXZ');
      chair.updateMatrixWorld(true);
      const lying = new THREE.Box3().setFromObject(chair);
      chair.position.y += floor - lying.min.y;
      chair.position.x += front - 1.4 - (lying.min.x + lying.max.x) / 2;
      chair.position.z += z + 2.7 - (lying.min.z + lying.max.z) / 2;
    },
  });
  // the bedroom upstairs
  builder.box([2.4, 0.015, 2.8], rug, [back + 3, up + 0.01, z + 0.4], indoors).castShadow = false;
  put('GothicBed_01', back + 1.5, 2.5, { y: up, tone: 0x756050 });
  put('painted_wooden_nightstand', back + 0.5, 1.15, {
    y: up,
    then: (_, top) => put('vintage_oil_lamp', back + 0.5, 1.15, { y: top, scale: 0.6, blocks: false }),
  });
  put('painted_wooden_cabinet', back + 0.55, -1.9, { y: up, turn: quarter, tone: 0x6f6450 });
  put('GothicCommode_01', front - 0.55, 2.4, { y: up, turn: -quarter, tone: 0x756050 });
  put('ArmChair_01', front - 1.5, -1.2, { y: up, turn: -quarter * 1.3, tone: 0x6a4c34 });
  put('wicker_basket_01', front - 0.6, 0.9, { y: up, blocks: false });

  // on the mantel
  put('ceramic_vase_01', back + 0.55, -0.9, { y: 1.41, scale: 0.6, blocks: false, tone: 0x8a7a64 });
  put('brass_candleholders', back + 0.55, 0.75, { y: 1.41, scale: 0.35, turn: quarter, blocks: false });

  // out on the veranda and against the walls
  const outside = { isOutside: true };
  put('wicker_basket_01', front + 0.6, -1.5, { ...outside, y: 0.09, blocks: false });
  put('pot_enamel_01', front + 1.6, 4, { ...outside, y: 0.09, blocks: false });

  const gramophone = leaveAntiques(builder, indoors, group, { front, back, half, z, lift, solid });

  return { indoors, gramophone };
}
