import * as THREE from 'three';
import { CEILING, HALF } from '../building/garage/size';
import { createCitySky } from '../../shared/city-sky';
import { Location } from '../../shared/location';
import { createMaterial, createPhotoMaterial } from '../../shared/materials';
import type { Builder, Vec3 } from '../../shared/builder';

/** Her building, which the streets go round; z is measured from the middle of the garage. */
const BLOCK = { west: -8.4, east: 18, half: 14 };
const SIDEWALK = 2.5;
const ROAD = 8;
/** Where the houses across the street begin. */
const ACROSS = { west: BLOCK.west - ROAD - 2 * SIDEWALK, east: BLOCK.east + ROAD + 2 * SIDEWALK, half: BLOCK.half + ROAD + 2 * SIDEWALK };
const DEPTH = 4;
const GATE_HALF = 1.9;

/** True out of doors at street level, given the middle of the garage along z. */
export const isStreet = (at: THREE.Vector3, z: number) =>
  at.z < -60 && (at.x < -8.2 || at.x > 15 || Math.abs(at.z - z) > HALF + 0.3);

type Face = 'west' | 'east' | 'north' | 'south';

/** A spot on a facade: where it is and which way it looks. */
interface Opening {
  position: Vec3;
  turn: number;
}

/** The block round her building, at night. */
export class Street extends Location {
  private sky: THREE.Mesh;
  private brick = createPhotoMaterial('brick', 1, 1, 0xb08878);
  private darkBrick = createPhotoMaterial('brick', 1, 1, 0x70605c);
  private windows: Opening[] = [];
  private shops: Opening[] = [];

  constructor(builder: Builder, private z: number) {
    super(builder);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(75, 48, 24), createCitySky(0.04, new THREE.Vector3(-1, 0.45, 0.6), 1, THREE.BackSide));
    this.sky.position.set(5, 0, z);
    builder.scene.add(this.sky);
    this.buildGround();
    this.buildOwnBuilding();
    this.buildHousesAcross();
    this.hangWindows();
    this.buildLamps();
    this.parkCars();
  }

  override update(_dt: number, viewer: THREE.Vector3) {
    this.sky.visible = viewer.z < -60;
  }

  private buildGround() {
    const { builder, z } = this;
    const width = ACROSS.east - ACROSS.west;
    const length = ACROSS.half * 2;
    const middle = (ACROSS.east + ACROSS.west) / 2;
    // wet after the rain: a little gloss for the lamps to show in
    const asphalt = createPhotoMaterial('asphalt', width / 4, length / 4, 0x8a8c92);
    asphalt.roughness = 0.45;
    // just under the garage floor, so that the two never flicker
    builder.box([width, 0.2, length], asphalt, [middle, -0.11, z]).castShadow = false;
    builder.solid([width, 0.2, length], [middle, -0.11, z]);

    const pavement = (x0: number, x1: number, z0: number, z1: number) => {
      const material = createPhotoMaterial('pavement', (x1 - x0) / 2, (z1 - z0) / 2, 0x9a9890);
      builder.box([x1 - x0, 0.04, z1 - z0], material, [(x0 + x1) / 2, 0.005, z + (z0 + z1) / 2]).castShadow = false;
    };
    const { west, east, half } = BLOCK;
    // round her building (the west one leaves the way out of the garage level with the road)
    pavement(west - SIDEWALK, west, -half - SIDEWALK, -GATE_HALF);
    pavement(west - SIDEWALK, west, GATE_HALF, half + SIDEWALK);
    for (const side of [-1, 1]) pavement(west, east, ...((side < 0 ? [-half - SIDEWALK, -half] : [half, half + SIDEWALK]) as [number, number]));
    pavement(east, east + SIDEWALK, -half - SIDEWALK, half + SIDEWALK);
    // across the street
    pavement(ACROSS.west, ACROSS.west + SIDEWALK, -ACROSS.half, ACROSS.half);
    pavement(ACROSS.east - SIDEWALK, ACROSS.east, -ACROSS.half, ACROSS.half);
    pavement(ACROSS.west + SIDEWALK, ACROSS.east - SIDEWALK, -ACROSS.half, -ACROSS.half + SIDEWALK);
    pavement(ACROSS.west + SIDEWALK, ACROSS.east - SIDEWALK, ACROSS.half - SIDEWALK, ACROSS.half);

    // broken yellow lines down the middle of each street, and a crossing by the gate
    const yellow = createMaterial({ color: 0xc69a1c, roughness: 0.6 });
    const white = createMaterial({ color: 0xbfc0ba, roughness: 0.6 });
    const off = SIDEWALK + ROAD / 2;
    const dash = (x: number, at: number, along: 'x' | 'z') =>
      (builder.box(along === 'x' ? [1.6, 0.006, 0.14] : [0.14, 0.006, 1.6], yellow, [x, -0.006, z + at]).castShadow = false);
    for (let at = -half - off + 3; at <= half + off - 3; at += 3.2) for (const x of [west - off, east + off]) dash(x, at, 'z');
    for (let x = west - off + 3; x <= east + off - 3; x += 3.2) for (const at of [-half - off, half + off]) dash(x, at, 'x');
    for (let x = west - SIDEWALK - ROAD + 0.6; x < west - SIDEWALK; x += 1) builder.box([0.5, 0.006, 2.4], white, [x, -0.005, z + 6]).castShadow = false;
  }

  /** A brick box whose bricks keep their size whatever the size of the box. */
  private house(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: THREE.Material) {
    const size: Vec3 = [x1 - x0, y1 - y0, z1 - z0];
    const geometry = new THREE.BoxGeometry(...size);
    const uv = geometry.attributes.uv;
    const faces = [[size[2], size[1]], [size[2], size[1]], [size[0], size[2]], [size[0], size[2]], [size[0], size[1]], [size[0], size[1]]];
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = faces[Math.floor(i / 4)];
      uv.setXY(i, (uv.getX(i) * u) / 2.4, (uv.getY(i) * v) / 2.4);
    }
    const centre: Vec3 = [(x0 + x1) / 2, (y0 + y1) / 2, this.z + (z0 + z1) / 2];
    const mesh = this.builder.mesh(geometry, material, centre);
    mesh.castShadow = false;
    mesh.userData.isStructure = true;
    if (y0 < 2) this.builder.walls.add(this.builder.solid(size, centre).handle);
    // a stone ledge along the top
    this.builder.box([size[0] + 0.3, 0.3, size[2] + 0.3], this.builder.trim, [centre[0], y1, centre[2]]).castShadow = false;
  }

  /** Rows of windows on one face; at is the plane of the face, from-to its width. */
  private openings(face: Face, at: number, from: number, to: number, top: number) {
    const turn = { west: -Math.PI / 2, east: Math.PI / 2, north: Math.PI, south: 0 }[face];
    const out = face === 'west' || face === 'north' ? -0.02 : 0.02;
    const place = (along: number, y: number): Opening =>
      face === 'west' || face === 'east' ? { position: [at + out, y, this.z + along], turn } : { position: [along, y, this.z + at + out], turn };
    const count = Math.floor((to - from) / 2.6);
    const step = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const along = from + step * (i + 0.5);
      // the way out of the garage stays clear
      if (!(face === 'west' && at === BLOCK.west && Math.abs(along) < GATE_HALF + 1)) this.shops.push(place(along, 1.35));
      for (let y = 4.4; y < top - 1; y += 2.9) this.windows.push(place(along, y));
    }
  }

  private buildOwnBuilding() {
    const { west, east, half } = BLOCK;
    const top = 21;
    this.house(west, east, CEILING + 0.1, top, -half, half, this.brick);
    // the ground floor is hollow: the garage and the lift are inside
    this.house(west, west + 0.2, 0, CEILING + 0.1, -half, -GATE_HALF, this.brick);
    this.house(west, west + 0.2, 0, CEILING + 0.1, GATE_HALF, half, this.brick);
    this.house(west + 0.2, east, 0, CEILING + 0.1, -half, -half + 0.2, this.brick);
    this.house(west + 0.2, east, 0, CEILING + 0.1, half - 0.2, half, this.brick);
    this.house(east - 0.2, east, 0, CEILING + 0.1, -half + 0.2, half - 0.2, this.brick);
    this.openings('west', west, -half, half, top);
    this.openings('east', east, -half, half, top);
    this.openings('north', -half, west, east, top);
    this.openings('south', half, west, east, top);
  }

  private buildHousesAcross() {
    const { west, east, half } = ACROSS;
    const row = (face: Face, from: number, to: number) => {
      let start = from;
      // houses side by side, none as tall as the next
      for (let i = 0; start < to - 1; i++) {
        const end = to - start < 12 ? to : start + 6 + Math.floor(this.builder.random() * 4);
        const height = 6.5 + Math.floor(this.builder.random() * 3) * 2.2;
        const material = i % 2 ? this.darkBrick : this.brick;
        if (face === 'west') this.house(west - DEPTH, west, 0, height, start, end, material);
        if (face === 'east') this.house(east, east + DEPTH, 0, height, start, end, material);
        if (face === 'north') this.house(start, end, 0, height, -half - DEPTH, -half, material);
        if (face === 'south') this.house(start, end, 0, height, half, half + DEPTH, material);
        // these look back at her building
        const looks = ({ west: 'east', east: 'west', north: 'south', south: 'north' } as const)[face];
        this.openings(looks, { west, east, north: -half, south: half }[face], start, end, height);
        start = end;
      }
    };
    row('west', -half - DEPTH, half + DEPTH);
    row('east', -half - DEPTH, half + DEPTH);
    row('north', west, east);
    row('south', west, east);
  }

  /** All the windows are a few shapes repeated, so the whole block costs little to draw. */
  private hangWindows() {
    const { builder } = this;
    const frame = createMaterial({ color: 0xb9b4a8, roughness: 0.7 });
    const dark = createMaterial({ color: 0x0b0f16, roughness: 0.15, metalness: 0.6 });
    const lit = createMaterial({ color: 0x2a1c0c, emissive: 0xffc070, emissiveIntensity: 0.75 });
    const cool = createMaterial({ color: 0x101820, emissive: 0x9fc0ff, emissiveIntensity: 0.4 });
    const shutter = createMaterial({ color: 0x3a3d40, roughness: 0.5, metalness: 0.5 });

    const repeat = (geometry: THREE.BufferGeometry, material: THREE.Material, spots: Opening[]) => {
      const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
      const item = new THREE.Object3D();
      spots.forEach(({ position, turn }, i) => {
        item.position.set(...position);
        item.rotation.y = turn;
        item.updateMatrix();
        mesh.setMatrixAt(i, item.matrix);
      });
      builder.scene.add(mesh);
    };
    const pane = (width: number, height: number, ahead: number) => new THREE.PlaneGeometry(width, height).translate(0, 0, ahead);

    const panes: [Opening[], THREE.Material][] = [[[], dark], [[], lit], [[], cool]];
    for (const spot of this.windows) {
      const chance = builder.random();
      panes[chance < 0.78 ? 0 : chance < 0.93 ? 1 : 2][0].push(spot);
    }
    repeat(new THREE.BoxGeometry(1.26, 1.72, 0.07), frame, this.windows);
    for (const [spots, material] of panes) repeat(pane(1.1, 1.56, 0.04), material, spots);
    // glazing bars
    repeat(new THREE.BoxGeometry(0.05, 1.56, 0.02).translate(0, 0, 0.05), frame, this.windows);
    repeat(new THREE.BoxGeometry(1.1, 0.06, 0.02).translate(0, 0, 0.05), frame, this.windows);
    repeat(new THREE.BoxGeometry(1.4, 0.1, 0.2).translate(0, -0.9, 0.04), frame, this.windows);
    // the shops are shut, but for one here and there
    const open = this.shops.filter(() => builder.random() < 0.15);
    repeat(new THREE.BoxGeometry(1.96, 2.3, 0.06), builder.trim, this.shops);
    repeat(pane(1.7, 2.05, 0.035), shutter, this.shops.filter((spot) => !open.includes(spot)));
    repeat(pane(1.7, 2.05, 0.035), createMaterial({ color: 0x1a120a, emissive: 0xffb060, emissiveIntensity: 0.3 }), open);
    repeat(new THREE.BoxGeometry(0.06, 2.05, 0.02).translate(0, 0, 0.05), builder.trim, open);
    repeat(new THREE.BoxGeometry(1.7, 0.07, 0.02).translate(0, 0.45, 0.05), builder.trim, open);
    for (let y = -0.9; y < 1; y += 0.22) repeat(new THREE.BoxGeometry(1.7, 0.02, 0.02).translate(0, y, 0.045), builder.trim, this.shops.filter((spot) => !open.includes(spot)));
  }

  private buildLamps() {
    const { builder, z } = this;
    const iron = createMaterial({ color: 0x23262a, metalness: 0.7, roughness: 0.45 });
    const glow = createMaterial({ color: 0xfff0d8, emissive: 0xffc27a, emissiveIntensity: 2.4 });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const draw = canvas.getContext('2d')!;
    const fade = draw.createRadialGradient(64, 64, 4, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,184,110,0.34)');
    fade.addColorStop(1, 'rgba(255,184,110,0)');
    draw.fillStyle = fade;
    draw.fillRect(0, 0, 128, 128);
    // the pool of light on the ground, for the lamps too far to have a real light
    const pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

    /** toRoad: the direction of the arm. */
    const lamp = (x: number, at: number, dx: number, dz: number) => {
      builder.cylinder(0.06, 0.1, 5, iron, [x, 2.5, z + at]).castShadow = false;
      builder.box([dx ? 1.1 : 0.08, 0.08, dz ? 1.1 : 0.08], iron, [x + dx * 0.55, 4.96, z + at + dz * 0.55]).castShadow = false;
      const head: Vec3 = [x + dx * 1.1, 4.9, z + at + dz * 1.1];
      builder.box([0.42, 0.14, 0.3], iron, head).castShadow = false;
      builder.box([0.3, 0.05, 0.2], glow, [head[0], 4.81, head[2]]).castShadow = false;
      builder.walls.add(builder.solid([0.24, 3, 0.24], [x, 1.5, z + at]).handle);
      builder.lights.add(0xffc58a, 34, 15, [head[0], 4.6, head[2]]);
      builder.mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), pool, [head[0], 0.035, head[2]]).castShadow = false;
    };
    const { west, east, half } = BLOCK;
    const curb = SIDEWALK - 0.4;
    for (const at of [-11, 11]) {
      lamp(west - curb, at, -1, 0);
      lamp(east + curb, at, 1, 0);
    }
    for (const at of [-half + 3, half - 3]) {
      lamp(ACROSS.west + curb, at * 1.8, 1, 0);
      lamp(ACROSS.east - curb, at * 1.8, -1, 0);
    }
    for (const x of [-2, 12]) {
      lamp(x, -half - curb, 0, -1);
      lamp(x, half + curb, 0, 1);
    }
  }

  private parkCars() {
    const { builder, z } = this;
    const park = (name: string, x: number, at: number, turn: number) =>
      void builder.place(`vehicles/${name}.glb`, { x, z: z + at, turn, scale: 2.35, solid: true });
    park('navy-blue-sedan-car', ACROSS.west + SIDEWALK + 1.1, -9, 0);
    park('white-suv', ACROSS.east - SIDEWALK - 1.1, 6, Math.PI);
    park('burgundy-hatchback-car', 4, -ACROSS.half + SIDEWALK + 1.1, Math.PI / 2);
    park('black-sedan-car', 8, ACROSS.half - SIDEWALK - 1.1, -Math.PI / 2);
  }
}
