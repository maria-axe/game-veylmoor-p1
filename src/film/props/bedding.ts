import * as THREE from 'three';
import type { Builder } from '../../world/shared/builder';
import { createPhotoMaterial } from '../../world/shared/materials';

/** The bed as the blanket sees it: the middle of its foot end, the mattress and its size. */
const [MIDDLE, TOP] = [0.95, 0.445];
const [HEAD, FOOT] = [-1.63, -0.52];
const HALF = 0.86;

const bump = (d: number, wide: number) => Math.exp(-((d / wide) ** 2));
const { lerp, smoothstep } = THREE.MathUtils;

/** Over her: up to the waist, shaped by the legs under it, hanging at both sides. side: -1 to 1; along: from hips to feet. */
function over(side: number, along: number): [number, number, number] {
  const spread = side * (HALF + 0.24);
  const beyond = Math.max(0, Math.abs(spread) - HALF);
  // two legs, one knee a little up, and toes at the end; she faces the foot of the bed, her left to -z
  const toes = bump(along - 0.86, 0.1) * 0.11;
  const straight = lerp(0.29, 0.185, along) + toes;
  const bent = lerp(0.29, 0.205, along) + 0.1 * bump(along - 0.4, 0.22) + toes;
  // gathered in her lap, over her belt
  const lap = bump(along, 0.17) * bump(spread, 0.3) * 0.41;
  const falls = 1 - smoothstep(along, 0.93, 1);
  const legs = Math.max(bump(spread + 0.13, 0.19) * straight, bump(spread - 0.13, 0.19) * bent, bump(spread, 0.22) * 0.21 * (1 - along * 0.6), lap) * falls;
  const folds = Math.sin(along * 23 + spread * 7) * 0.006 + Math.sin(spread * 21 - along * 9) * 0.005 + Math.sin(along * 51 + Math.sin(spread * 12) * 2) * 0.0025;
  const gathers = bump(along - 0.08, 0.13) * Math.sin(along * 70 + Math.sin(spread * 9) * 1.6) * 0.012;
  const edge = 0.03 * bump(along - 0.012, 0.03); // the turned-down hem
  return [lerp(HEAD, FOOT, along) + Math.sin(spread * 9) * 0.012, TOP + 0.028 + legs + folds + gathers + edge - beyond * 1.25, MIDDLE + Math.sign(spread) * Math.min(Math.abs(spread), HALF + beyond * 0.22) + folds * 2];
}

/** Thrown back to the far side of the bed as she got up, lying in heavy folds. */
function aside(side: number, along: number): [number, number, number] {
  const across = side * 0.5 + 0.5;
  const spread = lerp(-0.12, HALF + 0.24, across) + 0.09 * Math.sin(along * 5 + 0.6) * (1 - across);
  const beyond = Math.max(0, spread - HALF);
  const heap = 0.1 * bump(across - 0.16, 0.16) * (0.7 + 0.3 * Math.sin(along * 7 + 1)) + 0.05 * bump(across - 0.5, 0.14);
  const folds = Math.sin(across * 34 + Math.sin(along * 6) * 2.2) * 0.014 * (1 - across * 0.5) + Math.sin(along * 19 + across * 8) * 0.007;
  const hem = smoothstep(across, 0, 0.07) * smoothstep(along, 0, 0.05) * (1 - smoothstep(along, 0.95, 1));
  return [lerp(HEAD + 0.16, FOOT, along) + Math.sin(across * 11) * 0.03, TOP + 0.012 + (heap + Math.abs(folds) + 0.014) * hem - beyond * 1.25, MIDDLE + Math.min(spread, HALF + beyond * 0.22)];
}

/** A woollen blanket on her bed: over her legs, or thrown aside. */
export class Blanket extends THREE.Group {
  private shapes: Record<'over' | 'aside', THREE.Mesh>;

  constructor(builder: Builder) {
    super();
    const wool = createPhotoMaterial('wool', 3, 3, 0x5b6472);
    wool.side = THREE.DoubleSide;
    wool.roughness = 1;
    const lay = (place: typeof over) => {
      const shape = new THREE.PlaneGeometry(1, 1, 96, 80);
      const at = shape.attributes.position;
      for (let i = 0; i < at.count; i++) at.setXYZ(i, ...place(at.getX(i) * 2, 0.5 - at.getY(i)));
      shape.computeVertexNormals();
      const mesh = new THREE.Mesh(shape, wool);
      mesh.castShadow = mesh.receiveShadow = true;
      this.add(mesh);
      return mesh;
    };
    this.shapes = { over: lay(over), aside: lay(aside) };
    builder.scene.add(this);
    this.lie(null);
  }

  lie(way: 'over' | 'aside' | null) {
    this.visible = way !== null;
    this.shapes.over.visible = way === 'over';
    this.shapes.aside.visible = way === 'aside';
  }
}
