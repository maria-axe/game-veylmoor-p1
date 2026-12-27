import * as THREE from 'three';
import { CEILING, HALF } from '../building/garage/size';
import { createCitySky, createCityStars } from '../../shared/city-sky';
import { Location } from '../../shared/location';
import { createPhotoMaterial } from '../../shared/materials';
import { mergeNearby } from '../../shared/merge-static';
import type { Builder } from '../../shared/builder';
import { Facades, STYLE_COUNT } from './facades';
import { roomTime } from './rooms';
import { skyline } from './skyline';
import { furnish } from './furniture';
import { shine } from './paintwork';
import { createAsphalt, createRoadPaint } from './asphalt';
import { BEND_PATH } from './avenue-bend';
import { curb, ramp } from './ground';
import { DROP, roadHeight } from './road-height';
import { setCity } from '../../shared/ground';
import { windTime } from '../../shared/sway';
import { hearFridges } from '../../../audio/indoor-sounds';
import { muffle, WALLS, within, type Room } from '../../../audio/indoors';
import { hearStreet, sideOf } from '../../../audio/street-sounds';
import { AVENUE, BEND, BLOCK, CORNER, CROSSINGS, DEPTH, FRIDGES, GATE_HALF, LANE, OUTER, OUTER_CORNER, ROAD, ROADS_X, ROADS_Z, SECOND, SIDEWALK, SHOP } from './layout';
import { buildAvenue } from './avenue';
import type { Station } from './gas-station';
import { closed, flat, lengthOf, openWest, outline, pointAlong, stretch, type Line } from './outline';
import { STOP_LINE, Traffic } from './traffic';

/** True out of doors at street level, given the middle of the garage along z. */
export const isStreet = (at: THREE.Vector3, z: number) =>
  at.z < -60 && (at.x < -8.2 || at.x > 15 || Math.abs(at.z - z) > HALF + 0.3);

/** The curb of the outer pavement turns with the road, inside the houses. */
const CURB = OUTER_CORNER - SIDEWALK;

/** Her building and the block across, rounded where the road bends round them. */
const ownOutline = () => outline(BLOCK.west, BLOCK.east, -BLOCK.half, BLOCK.half, [0, CORNER, CORNER, 0]);
const secondOutline = () => outline(SECOND.west, SECOND.east, -BLOCK.half, BLOCK.half, [CORNER, 0, 0, CORNER]);

/** Two blocks of streets at night: hers and the one across from the way out. */
export class Street extends Location {
  private sky: THREE.Mesh;
  /** The shop of the gas station, where the street comes in thinly, and what of it is heard. */
  private shop: Room;
  private heard = { level: 1, cutoff: 20000 };
  /** The front of the row of fridges, and the spot of it nearest to her. */
  private fridges: { from: number; to: number; z: number };
  private fridge = new THREE.Vector3();
  private traffic: Traffic;
  /** The gas station down the avenue, with what can be done there. */
  readonly station: Station;
  /** The pieces of the avenue, each with where it is along it: the far ones are not drawn. */
  private stretches: { object: THREE.Object3D; x: number }[] = [];
  /** Everything of the streets, left out of the drawing from elsewhere. */
  readonly parts: THREE.Object3D[];

  constructor(builder: Builder, private z: number) {
    super(builder);
    const before = new Set(builder.scene.children);
    setCity(roadHeight(z, BEND_PATH));
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), createCitySky(0.04, new THREE.Vector3(-1, 0.45, 0.6), 1, THREE.BackSide));
    builder.scene.add(this.sky);
    // after everything solid, so that it is worked out only where it shows
    this.sky.renderOrder = 10;
    this.sky.frustumCulled = false;
    const sky = this.sky.material as THREE.ShaderMaterial;
    sky.depthWrite = false;
    sky.defines = { DOME: '' };
    sky.uniforms.hazy.value = 1;
    builder.scene.add(createCityStars(sky));
    this.buildGround();
    const facades = new Facades(builder, z);
    this.buildOwnBuilding(facades);
    this.row(facades, closed(secondOutline()), 7);
    // gone round the other way, so that they look inwards
    this.row(facades, openWest(outline(OUTER.west, OUTER.east, -OUTER.half, OUTER.half, [OUTER_CORNER, OUTER_CORNER, OUTER_CORNER, OUTER_CORNER]), OUTER.west, AVENUE.half).reverse(), DEPTH);
    this.station = buildAvenue(builder, z, facades);
    const { from, to, back } = AVENUE.station;
    const [middle, front] = [(from + to) / 2, z - back + SHOP.deep];
    this.shop = { x: [middle - SHOP.half, middle + SHOP.half], z: [z - back, front], walls: WALLS.shop, door: [middle, front] };
    const { doors, half, front: face } = FRIDGES;
    this.fridges = { from: middle + doors[0] - half, to: middle + doors[doors.length - 1] + half, z: z - back + face };
    facades.finish();
    furnish(builder, z);
    skyline(builder, z);
    // thousands of still boxes, drawn together; by the garage, what is seen from the house and
    // what is seen from the street stay apart (see leftOut in create-world)
    const still = builder.scene.children.filter((object) => !before.has(object) && object !== this.sky);
    mergeNearby(builder.scene, still, (box) => `${box.min.z > z + 15} ${box.max.z < z + HALF + 1}`);
    // before the cars, which move about
    for (const object of builder.scene.children) if (!before.has(object)) this.leaveWhenFar(object);
    this.traffic = new Traffic(builder, z);
    this.parts = builder.scene.children.filter((object) => !before.has(object) && !(object instanceof THREE.PointLight));
    this.parkCars();
  }

  /** The colour of the mist about her. */
  mist(color: THREE.Color) {
    (this.sky.material as THREE.ShaderMaterial).uniforms.haze.value.copy(color);
  }

  override update(dt: number, viewer: THREE.Vector3) {
    // the forest lies far to the north, with none of the city about it
    const isNear = viewer.z < -60 && viewer.z > this.z - 700;
    this.station.update(dt, viewer);
    const area = viewer.z >= -60 ? 'indoors' : !isNear ? 'garage' : isStreet(viewer, this.z) ? 'street' : 'garage';
    hearStreet(area, this.traffic.passing, muffle([this.shop], viewer, this.heard));
    const { from, to, z: at } = this.fridges;
    this.fridge.set(THREE.MathUtils.clamp(viewer.x, from, to), viewer.y, at);
    hearFridges(within(this.shop, viewer), this.fridge.distanceTo(viewer), sideOf(this.fridge));
    if (this.parts[0].visible !== isNear) for (const part of this.parts) part.visible = isNear;
    if (!isNear) return;
    roomTime.value += dt;
    windTime.value += dt;
    this.sky.position.set(viewer.x, 0, viewer.z);
    // past the fog
    for (const { object, x } of this.stretches) object.visible = Math.abs(x - viewer.x) < 230;
    this.traffic.update(Math.min(dt, 0.1), viewer);
  }

  private leaveWhenFar(object: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty() || box.max.x > OUTER.west || box.max.x - box.min.x > 90) return;
    this.stretches.push({ object, x: (box.min.x + box.max.x) / 2 });
  }

  private buildGround() {
    const { builder, z } = this;
    const west = OUTER.west - DEPTH;
    const width = OUTER.east + DEPTH - west;
    const length = (OUTER.half + DEPTH) * 2;
    const asphalt = createAsphalt();
    // just under the garage floor, so that the two never flicker
    builder.box([width, 0.2, length], asphalt, [west + width / 2, -0.11 - DROP, z]).castShadow = false;
    builder.solid([width, 0.2, length], [west + width / 2, -0.15 - DROP, z]);
    // out of the garage it slopes down across the pavement, between two curbs
    const [top, foot] = [BLOCK.west, BLOCK.west - SIDEWALK];
    const slope = ramp([foot, top + 0.4], [-GATE_HALF, GATE_HALF], (x) => (x < top ? -DROP - 0.008 : -0.004));
    builder.mesh(slope, asphalt, [0, 0, z]).castShadow = false;
    for (const side of [-1, 1]) curb(builder, z, [new THREE.Vector2(foot, side * (GATE_HALF + 0.12)), new THREE.Vector2(top, side * (GATE_HALF + 0.12))]);

    const paving = createPhotoMaterial('sidewalk', 0.55, 0.55, 0xc4c2bc);
    const pavement = (line: Line, ...holes: Line[]) => (builder.mesh(flat(line, ...holes), paving, [0, 0.025, z]).castShadow = false);
    const { half } = BLOCK;
    // round her block: the pavement leaves the way out of the garage level with the road
    const own = outline(BLOCK.west - SIDEWALK, BLOCK.east + SIDEWALK, -half - SIDEWALK, half + SIDEWALK, [SIDEWALK, CORNER + SIDEWALK, CORNER + SIDEWALK, SIDEWALK]);
    const gate = (x: number, side: number) => new THREE.Vector2(x, side * GATE_HALF);
    const edge = BLOCK.west - SIDEWALK;
    pavement([gate(edge, -1), ...own, gate(edge, 1), gate(BLOCK.west, 1), ...ownOutline().reverse(), gate(BLOCK.west, -1)]);
    // round the block across
    pavement(
      outline(SECOND.west - SIDEWALK, SECOND.east + SIDEWALK, -half - SIDEWALK, half + SIDEWALK, [CORNER + SIDEWALK, SIDEWALK, SIDEWALK, CORNER + SIDEWALK]),
      secondOutline(),
    );
    // the outer pavement and its curb leave the avenue open
    const outer = openWest(outline(OUTER.west, OUTER.east, -OUTER.half, OUTER.half, [OUTER_CORNER, OUTER_CORNER, OUTER_CORNER, OUTER_CORNER]), OUTER.west, AVENUE.road);
    const inner = openWest(
      outline(OUTER.west + SIDEWALK, OUTER.east - SIDEWALK, -OUTER.half + SIDEWALK, OUTER.half - SIDEWALK, [CURB, CURB, CURB, CURB]),
      OUTER.west + SIDEWALK,
      AVENUE.road,
    );
    pavement([...outer, ...inner.slice().reverse()]);

    // the raised edges of the pavements
    curb(builder, z, [gate(edge, -1), ...own, gate(edge, 1)]);
    curb(builder, z, closed(outline(SECOND.west - SIDEWALK, SECOND.east + SIDEWALK, -half - SIDEWALK, half + SIDEWALK, [CORNER + SIDEWALK, SIDEWALK, SIDEWALK, CORNER + SIDEWALK])));
    curb(builder, z, inner);

    const yellow = createRoadPaint(0xc69a1c);
    const white = createRoadPaint(0xbfc0ba);
    const mark = (w: number, d: number, x: number, at: number, material: THREE.Material) =>
      (builder.box([w, 0.006, d], material, [x, -0.006 - DROP, z + at]).castShadow = false);
    // broken lines down the middle: round the whole ring, and along the road across
    const [north, south] = ROADS_Z;
    for (let at = north + ROAD / 2 + 4; at <= south - ROAD / 2 - 4; at += 3.2) mark(0.14, 1.6, ROADS_X[1], at, yellow);
    const ring = closed(outline(ROADS_X[0], ROADS_X[2], north, south, [BEND, BEND, BEND, BEND]));
    const around = lengthOf(ring);
    for (let at = 1.6; at < around; at += 3.2) {
      const { point, out } = pointAlong(ring, at);
      if (Math.abs(point.x - ROADS_X[1]) < ROAD / 2 + 4) continue;
      // no line across the mouth of the avenue
      if (point.x < ROADS_X[0] + 8 && Math.abs(point.y) < AVENUE.road) continue;
      const dash = builder.box([1.6, 0.006, 0.14], yellow, [point.x, -0.006 - DROP, z + point.y]);
      dash.rotation.y = Math.atan2(out.x, out.y);
      dash.castShadow = false;
    }
    // at every arm of a crossing: stripes to walk over, and the line the cars stop at
    for (const crossing of CROSSINGS) {
      for (const [ax, az] of crossing.arms) {
        for (let across = -ROAD / 2 + 0.55; across < ROAD / 2; across += 0.98) {
          mark(ax ? 1.8 : 0.5, ax ? 0.5 : 1.8, crossing.x + ax * (ROAD / 2 + 1.1) + (ax ? 0 : across), crossing.z + az * (ROAD / 2 + 1.1) + (az ? 0 : across), white);
        }
        // only the lane arriving
        mark(ax ? 0.3 : ROAD / 2 - 0.3, ax ? ROAD / 2 - 0.3 : 0.3, crossing.x + ax * STOP_LINE + az * LANE, crossing.z + az * STOP_LINE - ax * LANE, white);
      }
    }
  }

  private buildOwnBuilding(facades: Facades) {
    const { west } = BLOCK;
    const top = 21;
    const brick = facades.wall();
    const round = closed(ownOutline());
    facades.ribbon(round, CEILING + 0.1, top + 0.5, brick);
    facades.roof(ownOutline(), top, facades.base);
    // the ground floor is open in front of the garage, and hollow: the lift is inside too
    const [first, ...rest] = ownOutline();
    const ground = [new THREE.Vector2(west, -GATE_HALF), first, ...rest, new THREE.Vector2(west, GATE_HALF)];
    facades.ribbon(ground, 0, CEILING + 0.1, brick);
    facades.block(ground);
    facades.ledge(round, top, 0.22, 0.4);
    facades.ledge(ground, 3.05, 0.18, 0.22);
    const isWayOut = (at: THREE.Vector2) => at.x < west + 1 && Math.abs(at.y) < GATE_HALF + 1;
    facades.openings(round, top, 'windows', isWayOut);
    facades.openings(ground, top, 'shops', isWayOut);
  }

  /** Houses side by side along a line, much the same height, their fronts to the street. */
  private row(facades: Facades, line: Line, depth: number) {
    const { random } = this.builder;
    const length = lengthOf(line);
    let last = 0;
    for (let start = 0; start < length - 0.5; ) {
      const end = length - start < 14 ? length : start + 6 + random() * 6;
      // from two floors to five, never the same as next door
      const heights = [6.6, 9, 11.8, 14.6, 17.4].filter((height) => height !== last);
      last = heights[Math.floor(random() * heights.length)];
      facades.house(stretch(line, start, end), last, depth, Math.floor(random() * STYLE_COUNT));
      start = end;
    }
  }

  private parkCars() {
    const { builder, z } = this;
    const park = (name: string, x: number, at: number, turn: number) =>
      void builder.place(`vehicles/${name}.glb`, { x, y: -DROP, z: z + at, turn, scale: 2.35, solid: true }).then((car) => {
        shine(car);
        this.parts.push(car);
        this.leaveWhenFar(car);
      });
    // close to the curb, clear of the lanes
    park('navy-blue-sedan-car', OUTER.west - 24, AVENUE.road - 1.2, Math.PI / 2);
    // left for the night down both sides of the avenue
    const left = ['white-suv', 'burgundy-hatchback-car', 'black-sedan-car', 'navy-blue-sedan-car'];
    for (let x = OUTER.west - 42, i = 0; x > AVENUE.end + 20; x -= 27, i++) {
      const side = i % 2 ? 1 : -1;
      // not across the way into the gas station
      if (side < 0 && x > AVENUE.station.from - 3 && x < AVENUE.station.to + 3) continue;
      park(left[i % left.length], x, side * (AVENUE.road - 1.2), (side * Math.PI) / 2);
    }
    park('white-suv', OUTER.east - SIDEWALK - 1.2, -6, Math.PI);
    park('burgundy-hatchback-car', 4, -OUTER.half + SIDEWALK + 1.2, Math.PI / 2);
    park('black-sedan-car', -36, OUTER.half - SIDEWALK - 1.2, -Math.PI / 2);
  }
}
