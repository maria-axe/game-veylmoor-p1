import * as THREE from 'three';
import type { Builder } from '../../world/shared/builder';
import { createPhotoMaterial } from '../../world/shared/materials';

/*
 * How the blanket lies was worked out once as cloth falling on her and on the bed, and is only read
 * here: a net of points, from its hem at her chest to the foot of the bed, for each of these moments.
 */
const MOMENTS = ['over', 'slipping', 'slipped', 'lap', 'aside'] as const;
type Moment = (typeof MOMENTS)[number];
const [ROWS, COLUMNS] = [92, 104];
const NET = ROWS * COLUMNS * 3;
/** The file counts in tenths of a millimetre. */
const UNIT = 1e-4;

/** When, as she sits up, it has slid this far. */
const SLIDE: [number, Moment][] = [[0, 'over'], [0.22, 'slipping'], [0.48, 'slipped'], [1.15, 'lap']];

/** One line of points across a layer: over which row of the net, how far beyond the hem, and how far off the net. */
type Line = [row: number, beyond: number, off: number];
const rows = (from: number, to: number, step: number, off: number): Line[] => Array.from({ length: Math.floor(Math.abs(to - from) / Math.abs(step)) + 1 }, (_, i) => [from + i * step, 0, off]);

/** Thick wool: under, round its hem and over, pressed down where the sheet lies on it. */
const WOOL: Line[] = [...rows(ROWS - 2, 0, -2, -0.005), [0, 0.001, 0], ...rows(0, 8, 1, -0.002), ...rows(9, ROWS - 1, 1, 0.005)];
/** The sheet under it, turned down over the hem. */
const LINEN: Line[] = [[0.6, 0, -0.004], [0, 0.007, -0.004], [0, 0.008, 0.006], ...rows(0, 9, 1, 0.0115), [9.3, 0, 0.003]];

/** A layer of cloth that follows the net. */
class Layer {
  readonly mesh: THREE.Mesh;

  constructor(private lines: Line[], material: THREE.Material) {
    const shape = new THREE.BufferGeometry();
    const count = lines.length * COLUMNS;
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
    let along = 0;
    lines.forEach(([row], i) => {
      if (i) along += Math.max(0.3, Math.abs(row - lines[i - 1][0]));
      for (let c = 0; c < COLUMNS; c++) shape.attributes.uv.setXY(i * COLUMNS + c, (c / COLUMNS) * 1.6, along / ROWS);
    });
    const index: number[] = [];
    for (let i = 0; i < lines.length - 1; i++) {
      for (let c = 0; c < COLUMNS - 1; c++) {
        const a = i * COLUMNS + c;
        index.push(a, a + 1, a + COLUMNS, a + 1, a + COLUMNS + 1, a + COLUMNS);
      }
    }
    shape.setIndex(index);
    this.mesh = new THREE.Mesh(shape, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  follow(net: Float32Array, normals: Float32Array) {
    const { position } = this.mesh.geometry.attributes;
    const to = position.array as Float32Array;
    this.lines.forEach(([row, beyond, off], i) => {
      const from = Math.min(ROWS - 2, Math.floor(row));
      const part = row - from;
      for (let c = 0; c < COLUMNS; c++) {
        const a = (from * COLUMNS + c) * 3;
        const b = a + COLUMNS * 3;
        // thin at its sides, so that over and under meet there
        const thick = off * Math.min(1, c / 1.5, (COLUMNS - 1 - c) / 1.5);
        for (let k = 0; k < 3; k++) {
          const edge = beyond ? ((net[a + k] - net[b + k]) / 0.0146) * beyond : 0;
          to[(i * COLUMNS + c) * 3 + k] = net[a + k] + (net[b + k] - net[a + k]) * part + normals[a + k] * thick + edge;
        }
      }
    });
    position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** A woollen blanket and a sheet on her bed: over her, slid to her lap as she sits up, or thrown aside. */
export class Blanket extends THREE.Group {
  private moments: Partial<Record<Moment, Float32Array>> = {};
  private net = new Float32Array(NET);
  private normals = new Float32Array(NET);
  private cloths: Layer[];
  /** Seconds since she started to sit up. */
  private slid = 0;
  private way: 'over' | 'aside' = 'over';

  constructor(builder: Builder) {
    super();
    const wool = createPhotoMaterial('wool', 2.4, 2.4, 0x5b6472);
    const linen = createPhotoMaterial('linen', 3, 3, 0xaeaaa2);
    linen.map = null; // the weave only: the picture is of a blue one
    for (const cloth of [wool, linen]) Object.assign(cloth, { side: THREE.DoubleSide, roughness: 1 });
    this.cloths = [new Layer(WOOL, wool), new Layer(LINEN, linen)];
    for (const { mesh } of this.cloths) this.add(mesh);
    builder.scene.add(this);
    this.visible = false;
    void this.load();
  }

  private async load() {
    const file = new Int16Array(await (await fetch('models/bedding/blanket.bin')).arrayBuffer());
    MOMENTS.forEach((moment, i) => (this.moments[moment] = Float32Array.from(file.subarray(i * NET, (i + 1) * NET), (n) => n * UNIT)));
    this.lay();
  }

  lie(way: 'over' | 'aside' | null) {
    this.visible = way !== null;
    if (!way) return;
    this.way = way;
    this.slid = 0;
    this.lay();
  }

  /** She sits up: it slides from her chest to her lap. */
  slide(dt: number) {
    if (this.way !== 'over' || this.slid >= SLIDE[SLIDE.length - 1][0]) return;
    this.slid += dt;
    this.lay();
  }

  private lay() {
    const next = Math.min(SLIDE.length - 1, Math.max(1, SLIDE.findIndex(([at]) => at >= this.slid)));
    const isOver = this.slid >= SLIDE[SLIDE.length - 1][0];
    const [[start, before], [end, after]] = [SLIDE[isOver ? SLIDE.length - 1 : next - 1], SLIDE[isOver ? SLIDE.length - 1 : next]];
    const from = this.moments[this.way === 'aside' ? 'aside' : before];
    const to = this.moments[this.way === 'aside' ? 'aside' : after];
    if (!from || !to) return;
    const t = end > start ? THREE.MathUtils.clamp((this.slid - start) / (end - start), 0, 1) : 1;
    // it settles slowly at the end, once nothing pulls at it
    const part = after === 'lap' ? 1 - (1 - t) ** 2 : t;
    for (let i = 0; i < NET; i++) this.net[i] = from[i] + (to[i] - from[i]) * part;
    this.face();
    for (const layer of this.cloths) layer.follow(this.net, this.normals);
  }

  /** Which way the net faces at each point. */
  private face() {
    const [along, across] = [new THREE.Vector3(), new THREE.Vector3()];
    const between = (to: THREE.Vector3, a: number, b: number) => to.set(this.net[b * 3] - this.net[a * 3], this.net[b * 3 + 1] - this.net[a * 3 + 1], this.net[b * 3 + 2] - this.net[a * 3 + 2]);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        between(along, Math.max(0, r - 1) * COLUMNS + c, Math.min(ROWS - 1, r + 1) * COLUMNS + c);
        between(across, r * COLUMNS + Math.max(0, c - 1), r * COLUMNS + Math.min(COLUMNS - 1, c + 1));
        across.cross(along).normalize().toArray(this.normals, (r * COLUMNS + c) * 3);
      }
    }
  }
}
