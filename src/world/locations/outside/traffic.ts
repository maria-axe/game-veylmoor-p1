import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { loadModel } from '../../shared/assets';
import type { Builder } from '../../shared/builder';
import { createMaterial } from '../../shared/materials';
import { createShadowMaterial, VEHICLES } from '../building/garage/vehicles';
import { AVENUE, AVENUE_LANES, OUTER, BEND, CROSSINGS, LANE, ROAD, ROADS_X, ROADS_Z } from './layout';
import { playHorn } from '../../../audio/street-sounds';
import { paint } from './paint';
import { DROP } from './road-height';
import { shine } from './paintwork';
import { splitWheels, type Wheels } from './wheels';

type Axis = 'x' | 'z';
type Colour = 'red' | 'yellow' | 'green';

/** Seconds each way has green, then yellow. */
const GREEN = 9;
const YELLOW = 2;

/** Metres a second the traffic goes, and picks up and loses each second. */
const CRUISE = 7;
const PULL = 3;
const BRAKES = 9;
/** The same in each lane of the avenue, from the median out: the outer ones are slower. */
const AVENUE_CRUISE = [8.4, 7.8, 7.2, 6.6];
/** Never more than OPEN_WITH cars side by side on the avenue, in any CLUSTER metres of it: she can always get by. */
const CLUSTER = 18;
const OPEN_WITH = 2;
/** Half the length of a car. */
const HALF_LENGTH = 2.3;
/** How far before the middle of a crossing the cars wait. */
export const STOP_LINE = ROAD / 2 + 2.4;

/** A soft round glow. */
const glow = () =>
  paint(64, 64, (draw) => {
    const spread = draw.createRadialGradient(32, 32, 3, 32, 32, 32);
    spread.addColorStop(0, 'rgba(255,255,255,0.75)');
    spread.addColorStop(1, 'rgba(255,255,255,0)');
    draw.fillStyle = spread;
    draw.fillRect(0, 0, 64, 64);
  });

/** The lights of every crossing change together. */
class Signals {
  private time = 0;
  private lenses: Record<Axis, Record<Colour, THREE.MeshStandardMaterial>>;
  /** The light each lit lens throws round itself. */
  private halos!: Record<Axis, Record<Colour, THREE.MeshBasicMaterial>>;

  constructor(builder: Builder, z: number) {
    const lens = (color: number) => createMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0.05 });
    const set = () => ({ red: lens(0xff2a1a), yellow: lens(0xffb000), green: lens(0x22ff77) });
    this.lenses = { x: set(), z: set() };
    const iron = createMaterial({ color: 0x1c1f22, metalness: 0.6, roughness: 0.5 });
    const yellow = createMaterial({ color: 0xc69a1c, roughness: 0.6 });
    const disc = new THREE.CircleGeometry(0.16, 24);
    const around = new THREE.PlaneGeometry(1.1, 1.1);
    const halo = (color: number) =>
      new THREE.MeshBasicMaterial({ map: glow(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const halos = () => ({ red: halo(0xff2a1a), yellow: halo(0xffb000), green: halo(0x22ff77) });
    this.halos = { x: halos(), z: halos() };
    for (const crossing of CROSSINGS) {
      for (const [ax, az] of crossing.arms) {
        // on the pavement at the right hand of whoever arrives along this arm, facing them
        const side = ROAD / 2 + 0.6;
        const [x, at] = [crossing.x + ax * (ROAD / 2 + 1.6) + az * side, crossing.z + az * (ROAD / 2 + 1.6) - ax * side];
        builder.cylinder(0.11, 0.15, 6, iron, [x, 3, z + at]).castShadow = false;
        builder.walls.add(builder.solid([0.3, 3, 0.3], [x, 1.5, z + at]).handle);
        // and an arm reaching out over their lane
        const reach = side - LANE;
        builder.box([az ? reach : 0.12, 0.12, ax ? reach : 0.12], iron, [x - (az * reach) / 2, 5.85, z + at + (ax * reach) / 2]).castShadow = false;
        const axis = ax ? 'x' : 'z';
        for (const [hx, y, hat] of [[x - az * reach, 5.35, at + ax * reach], [x, 3.3, at]]) {
          const head = builder.group([hx, y, z + hat], Math.atan2(ax, az));
          builder.box([0.48, 1.34, 0.3], yellow, [0, 0, 0], head).castShadow = false;
          builder.box([0.4, 1.26, 0.04], iron, [0, 0, 0.145], head).castShadow = false;
          (['red', 'yellow', 'green'] as const).forEach((colour, i) => {
            const up = 0.4 - i * 0.4;
            builder.mesh(disc, this.lenses[axis][colour], [0, up, 0.17], head).castShadow = false;
            builder.mesh(around, this.halos[axis][colour], [0, up, 0.2], head).castShadow = false;
            builder.box([0.4, 0.04, 0.2], iron, [0, up + 0.19, 0.24], head).castShadow = false;
          });
        }
      }
    }
  }

  colour(axis: Axis): Colour {
    const half = GREEN + YELLOW;
    const at = (this.time + (axis === 'z' ? 0 : half)) % (half * 2);
    return at < GREEN ? 'green' : at < half ? 'yellow' : 'red';
  }

  update(dt: number) {
    this.time += dt;
    for (const axis of ['x', 'z'] as const) {
      const now = this.colour(axis);
      for (const colour of ['red', 'yellow', 'green'] as const) {
        this.lenses[axis][colour].emissiveIntensity = colour === now ? 3 : 0.05;
        this.halos[axis][colour].visible = colour === now;
      }
    }
  }
}

interface Route {
  path: THREE.CurvePath<THREE.Vector3>;
  length: number;
  stops: { at: number; axis: Axis }[];
}

/** Round a rectangle through its corners in the order given, each turned on its own radius. */
function createRoute(corners: [number, number][], radii: number[], z: number): Route {
  const points = corners.map(([x, at]) => new THREE.Vector3(x, -DROP, z + at));
  const path = new THREE.CurvePath<THREE.Vector3>();
  const near = (from: THREE.Vector3, to: THREE.Vector3, radius: number) => from.clone().add(to.clone().sub(from).setLength(radius));
  points.forEach((corner, i) => {
    const before = points[(i + 3) % 4];
    const after = points[(i + 1) % 4];
    const [from, to] = [near(corner, before, radii[i]), near(corner, after, radii[i])];
    // a quarter of a circle
    path.add(new THREE.CubicBezierCurve3(from, from.clone().lerp(corner, 0.5523), to.clone().lerp(corner, 0.5523), to));
    path.add(new THREE.LineCurve3(to, near(after, corner, radii[(i + 1) % 4])));
  });
  const length = path.getLength();
  const stops: Route['stops'] = [];
  const point = new THREE.Vector3();
  const way = new THREE.Vector3();
  let last = -10;
  for (let s = 0; s < length; s += 0.2) {
    path.getPointAt(s / length, point);
    path.getTangentAt(s / length, way);
    if (Math.max(Math.abs(way.x), Math.abs(way.z)) < 0.995) continue;
    for (const crossing of CROSSINGS) {
      const dx = crossing.x - point.x;
      const dz = z + crossing.z - point.z;
      const along = dx * way.x + dz * way.z;
      const aside = Math.abs(dx * way.z - dz * way.x);
      if (Math.abs(along - STOP_LINE) < 0.15 && aside < LANE + 0.6 && s - last > 3) {
        stops.push({ at: s, axis: Math.abs(way.x) > 0.5 ? 'x' : 'z' });
        last = s;
      }
    }
  }
  return { path, length, stops };
}

interface Car {
  route: Route;
  /** Metres a second it goes with nothing in its way. */
  cruise: number;
  /** On the avenue, where others drive beside it. */
  isAbreast: boolean;
  s: number;
  speed: number;
  body: THREE.Group;
  collider: RAPIER.Collider;
  rolling?: Wheels & { scale: number };
  /** Seconds kept waiting by her or her car, since the last time it hooted. */
  held: number;
  /** Seconds held up by another car of the traffic. */
  waited: number;
}

/** The tyres of each car, in the units of its file. */
const TYRES: Record<string, number> = {
  'navy-blue-sedan-car': 0.15,
  'white-suv': 0.19,
  'burgundy-hatchback-car': 0.178,
  'black-sedan-car': 0.152,
};

/** Cars going about their business: they keep right, stop at red and wait for what is ahead. */
export class Traffic {
  private signals: Signals;
  private cars: Car[] = [];

  constructor(private builder: Builder, z: number) {
    this.signals = new Signals(builder, z);
    const [west, middle, east] = ROADS_X;
    const [north, south] = ROADS_Z;
    // keeping right: round each block one way, round the outside the other
    const ring = (x0: number, x1: number, radii: number[]) =>
      createRoute([[x0 + LANE, north + LANE], [x1 - LANE, north + LANE], [x1 - LANE, south - LANE], [x0 + LANE, south - LANE]], radii, z);
    const swing = BEND + LANE;
    const outside = createRoute(
      [[west - LANE, north - LANE], [west - LANE, south + LANE], [east + LANE, south + LANE], [east + LANE, north - LANE]],
      [swing, swing, swing, swing],
      z,
    );
    // tight at the crossings, wide round the far bends
    const [turn, bend] = [5.5, BEND - LANE];
    // down the avenue and back, turning round at either end; the inner loop nests in the outer
    const avenue = AVENUE_LANES.map((lane) => {
      const inside = AVENUE_LANES[AVENUE_LANES.length - 1] - lane;
      const [far, near] = [AVENUE.end + 8 + inside, OUTER.west - 4 - inside];
      // a hair short of the whole width, so that a straight is left between the two quarters
      const radius = lane - 0.05;
      return createRoute([[near, -lane], [far, -lane], [far, lane], [near, lane]], [radius, radius, radius, radius], z);
    });
    const names = ['navy-blue-sedan-car', 'white-suv', 'burgundy-hatchback-car', 'black-sedan-car'] as const;
    let next = 0;
    for (const [route, count] of [[ring(middle, east, [turn, bend, bend, turn]), 2], [ring(west, middle, [bend, turn, turn, bend]), 3], [outside, 4], ...avenue.map((route) => [route, 5] as const)] as const) {
      const lane = avenue.indexOf(route);
      // the lanes of the avenue start out of step with each other
      const shift = 0.37 + Math.max(0, lane) / avenue.length;
      for (let i = 0; i < count; i++) this.add(names[next++ % names.length], route, (((i + shift) / count) % 1) * route.length, AVENUE_CRUISE[lane]);
    }
  }

  /** The cars as they are to be heard. */
  get passing() {
    return this.cars.map((car) => ({ position: car.body.position, speed: car.speed }));
  }

  private add(name: keyof typeof VEHICLES, route: Route, s: number, avenueCruise?: number) {
    const { builder } = this;
    const { scale, width, length } = VEHICLES[name];
    const body = builder.group([0, 0, 0]);
    const patch = new THREE.PlaneGeometry(width * scale * 1.25, length * scale * 1.12).rotateX(-Math.PI / 2);
    builder.mesh(patch, createShadowMaterial(), [0, 0.012, 0], body).castShadow = false;
    const collider = builder.world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.75, HALF_LENGTH));
    const cruise = avenueCruise ?? CRUISE;
    const car: Car = { route, cruise, isAbreast: avenueCruise !== undefined, s, speed: cruise, body, collider, waited: 0, held: 0 };
    builder.loading.push(
      loadModel(`vehicles/${name}.glb`).then((model) => {
        shine(model);
        model.scale.setScalar(scale);
        const bounds = new THREE.Box3().setFromObject(model);
        const centre = bounds.getCenter(new THREE.Vector3());
        model.position.set(-centre.x, -bounds.min.y, -centre.z);
        let shell: THREE.Mesh | undefined;
        model.traverse((node) => {
          node.castShadow = false;
          if (node instanceof THREE.Mesh) shell = node;
        });
        this.fitLamps(body, model);
        if (shell) car.rolling = { ...splitWheels(shell, TYRES[name]), scale };
        body.add(model);
      }),
    );
    this.cars.push(car);
    this.move(car);
  }

  /** Head and tail lamps laid on the bodywork, wherever its nose and tail are. */
  private fitLamps(body: THREE.Group, model: THREE.Object3D) {
    const white = createMaterial({ color: 0xffffff, emissive: 0xfff1d0, emissiveIntensity: 1.6 });
    const red = createMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 1.6 });
    model.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    for (const [end, material, y] of [[1, white, 0.68], [-1, red, 0.85]] as const) {
      for (const x of [-0.6, 0.6]) {
        ray.set(new THREE.Vector3(x, y, end * 5), new THREE.Vector3(0, 0, -end));
        const hit = ray.intersectObject(model, true)[0];
        if (hit) this.builder.box([0.2, 0.07, 0.03], material, [x, y, hit.point.z], body).castShadow = false;
      }
    }
  }

  private move(car: Car) {
    const { path, length } = car.route;
    const at = path.getPointAt(car.s / length);
    const way = path.getTangentAt(car.s / length);
    car.body.position.copy(at);
    car.body.rotation.y = Math.atan2(way.x, way.z);
    car.collider.setTranslation({ x: at.x, y: 0.85, z: at.z });
    car.collider.setRotation(car.body.quaternion);
  }

  /** How fast it may go so as to stop at the next light against it. */
  private lightLimit(car: Car) {
    const { length, stops } = car.route;
    let limit = car.cruise;
    for (const stop of stops) {
      const gap = (stop.at - car.s - HALF_LENGTH + length) % length;
      if (gap > 12) continue;
      const colour = this.signals.colour(stop.axis);
      // too close to a light that has just turned: carry on
      if (colour === 'green' || (colour === 'yellow' && gap < 3)) continue;
      limit = Math.min(limit, Math.sqrt(2 * 3 * Math.max(0, gap - 0.3)));
    }
    return limit;
  }

  /** What of hers stands just ahead: her car or herself. */
  private ahead(car: Car) {
    const reach = 1.5 + car.speed * 0.6;
    const forward = new THREE.Vector3(0, 0, HALF_LENGTH + reach / 2 + 0.05).applyQuaternion(car.body.quaternion).add(car.body.position);
    const shape = new RAPIER.Cuboid(1, 0.5, reach / 2);
    return this.builder.world.intersectionWithShape(
      { x: forward.x, y: 1, z: forward.z },
      car.body.quaternion,
      shape,
      undefined,
      undefined,
      car.collider,
      undefined,
      // the other cars of the traffic are seen along the way it will take, not straight on
      (other) => !this.cars.some((one) => one.collider.handle === other.handle),
    );
  }

  /** The first other car standing where this one is about to be, round bends too. */
  private carAhead(car: Car) {
    const { path, length } = car.route;
    const reach = 1.2 + (car.speed * car.speed) / (2 * BRAKES) + car.speed * 0.35;
    const point = new THREE.Vector3();
    // only those close enough to be met within that reach are worth looking at
    const near = this.cars.filter((other) => other !== car && other.body.position.distanceTo(car.body.position) < HALF_LENGTH + reach + 4.5);
    if (!near.length) return null;
    for (let d = 0.4; d <= reach + 0.4; d += 0.5) {
      // where its nose will be
      path.getPointAt(((car.s + HALF_LENGTH + d) % length) / length, point);
      for (const other of near) {
        const { position, rotation } = other.body;
        const [x, z] = [point.x - position.x, point.z - position.z];
        const [fx, fz] = [Math.sin(rotation.y), Math.cos(rotation.y)];
        const along = x * fx + z * fz;
        const aside = Math.abs(x * fz - z * fx);
        if (Math.abs(along) < HALF_LENGTH + 0.3 && aside < 2.05) return other;
      }
    }
    return null;
  }

  /** True when it would close the way with those beside it: it hangs back and leaves a gap. */
  private closesTheWay(car: Car) {
    if (!car.isAbreast) return false;
    const { position, rotation } = car.body;
    const [fx, fz] = [Math.sin(rotation.y), Math.cos(rotation.y)];
    let beside = 0;
    for (const other of this.cars) {
      if (other === car || !other.isAbreast || other.route === car.route) continue;
      const turn = other.body.rotation.y;
      if (fx * Math.sin(turn) + fz * Math.cos(turn) < 0.9) continue;
      const lead = (other.body.position.x - position.x) * fx + (other.body.position.z - position.z) * fz;
      // of two exactly level, one alone gives way
      if (lead < CLUSTER && (lead > 0 || (lead === 0 && other.cruise > car.cruise))) beside++;
    }
    return beside >= OPEN_WITH;
  }

  update(dt: number, viewer: THREE.Vector3) {
    this.signals.update(dt);
    for (const car of this.cars) {
      // past the fog they drive on unseen
      car.body.visible = car.body.position.distanceTo(viewer) < 135;
      const blocked = this.ahead(car) !== null;
      const other = this.carAhead(car);
      car.waited = other ? car.waited + dt : 0;
      // two that have each stopped for the other would stand for ever: the earlier one goes
      const isStuck = other !== null && car.waited > 12 && this.cars.indexOf(car) < this.cars.indexOf(other) && this.carAhead(other) === car;
      // she is in its way: a moment's patience, then the horn, and again if she stays
      car.held = blocked ? car.held + dt : Math.min(car.held, 0);
      if (car.held > 1.5) {
        playHorn(car.body.position);
        car.held = -4.5;
      }
      const mustStop = blocked || (other !== null && !isStuck);
      const hangsBack = !mustStop && this.closesTheWay(car);
      const wanted = mustStop ? 0 : this.lightLimit(car) * (hangsBack ? 0.6 : 1);
      // easing off to leave a gap takes no brakes
      const loss = hangsBack ? PULL : BRAKES;
      car.speed = wanted > car.speed ? Math.min(wanted, car.speed + PULL * dt) : Math.max(wanted, car.speed - loss * dt);
      if (car.speed === 0) continue;
      const heading = car.body.rotation.y;
      car.s = (car.s + car.speed * dt) % car.route.length;
      const { rolling } = car;
      this.move(car);
      if (!rolling) continue;
      const turned = Math.atan2(Math.sin(car.body.rotation.y - heading), Math.cos(car.body.rotation.y - heading));
      // the front wheels point the way the bend asks, given the length between the axles
      const lock = Math.atan((2.8 * turned) / (car.speed * dt));
      rolling.wheels.forEach((wheel, i) => {
        wheel.pivot.rotation.x += (car.speed * dt) / (rolling.radius * rolling.scale);
        if (i > 1) wheel.pivot.rotation.y = THREE.MathUtils.damp(wheel.pivot.rotation.y, lock, 10, dt);
      });
    }
  }
}
