import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { letPageIn } from '../core/let-page-in';
import type { Progress } from '../core/progress';
import { Moonlight } from './shared/moonlight';
import type { Stage } from '../film/stage';
import { objective } from '../story/objective';
import { APARTMENT_ROOMS, apartmentDoorways } from './locations/apartment/apartment-rooms';
import { Bathroom } from './locations/apartment/bathroom/bathroom';
import { Bedroom } from './locations/apartment/bedroom/bedroom';
import { Hallway } from './locations/apartment/hallway/hallway';
import { Kitchen } from './locations/apartment/kitchen/kitchen';
import { LivingRoom } from './locations/apartment/living-room/living-room';
import { Corridor } from './locations/building/corridor/corridor';
import { AREA_OFFSETS, CABIN_Z, Elevator } from './locations/building/elevator/elevator';
import type { Carol } from '../player/carol';
import { isAskedFor, saveCheckpoint, type Checkpoint } from '../core/save';
import { groundHeight, HILL } from './shared/ground';
import { AVENUE } from './locations/outside/layout';
import { Garage } from './locations/building/garage/garage';
import { HALF } from './locations/building/garage/size';
import { Rooftop } from './locations/building/rooftop/rooftop';
import { Forest } from './locations/forest/forest';
import { isStreet, Street } from './locations/outside/street';
import { Builder } from './shared/builder';
import { bringBack, leaveOut, seeEverything } from './shared/layers';
import type { Location } from './shared/location';
import { breathe, createShaderCompiler, drawByParts, drawWhole, uploadTextures } from './shared/prepare-graphics';
import { skipHidden } from './shared/skip-hidden';
import { RoomVisibility } from './shared/room-visibility';

/**
 * Leaves part of the game out of the drawing while she is away from it. Down in the garage and the streets the camera sees far, and the walls hide nothing from the
 * graphics card: the apartment, corridor and rooftop behind them are left out of the drawing.
 * They move to a layer the camera does not draw, so whatever shows or hides them still works.
 * Lights stay: their number must not change.
 */
function leftOut(scene: THREE.Scene, skip: THREE.Object3D[], isBehind: (box: THREE.Box3) => boolean) {
  const left: THREE.Object3D[] = [];
  let isOut = false;
  return (out: boolean) => {
    if (out === isOut) return;
    isOut = out;
    if (!out) {
      return void left.splice(0).forEach((object) => {
        bringBack(object);
        object.matrixAutoUpdate = true;
      });
    }
    const box = new THREE.Box3();
    const collect = (object: THREE.Object3D) => {
      // the things of the film come and go everywhere
      if (skip.includes(object) || object.userData.isRoaming) return;
      // never Carol, whose skinned shapes are measured where the file left them and not
      // where she stands
      const still = (object as THREE.Mesh).isMesh && !(object as THREE.SkinnedMesh).isSkinnedMesh;
      if (still && isBehind(box.setFromObject(object))) {
        leaveOut(object);
        // nothing moves there meanwhile: thousands of places need not be worked out every frame
        object.matrixAutoUpdate = false;
        left.push(object);
      }
      object.children.forEach(collect);
    };
    collect(scene);
  };
}

/** The light there is everywhere, and how much of it is left inside the cabin. */
const NIGHT = 1.4;
const PITCH_DARK = 0.3;

/**
 * Assembles every place. Places never build one another: they are connected here. Between one and the next the page
 * gets its turn, so that the intro behind which this goes on still answers to a click.
 */
export async function createWorld(scene: THREE.Scene, world: RAPIER.World, progress: Progress) {
  const builder = new Builder(scene, world);
  const night = new THREE.HemisphereLight(0x8090bc, 0x2a2018, NIGHT);
  scene.add(night);
  const moon = new Moonlight(scene);

  // the apartment is built room by room, so each one can be left out of the drawing
  let bedroom!: Bedroom;
  const rooms = new RoomVisibility(scene, APARTMENT_ROOMS, apartmentDoorways(() => bedroom.isDoorOpen), builder.mirrors);
  builder.onArrival = (room, object) => rooms.add(room, object);
  bedroom = builder.build('bedroom', () => new Bedroom(builder));
  const apartment = [
    bedroom,
    builder.build('hallway', () => new Hallway(builder)),
    builder.build('bathroom', () => new Bathroom(builder)),
    builder.build('kitchen', () => new Kitchen(builder)),
    builder.build('living', () => new LivingRoom(builder)),
  ];

  const [living] = apartment.slice(-1) as [LivingRoom];

  await letPageIn();
  const corridor = new Corridor(builder);
  const elevator = new Elevator(builder);
  elevator.onFloorChange((floor) => corridor.showFloor(floor));
  const locations: Location[] = [...apartment, corridor, elevator];
  const interactables = locations.flatMap((location) => location.interactables);

  // built with the rest, behind the loading screen: building them during a lift ride froze
  // the game, since every new light makes the graphics card start all over again
  const streetZ = CABIN_Z + AREA_OFFSETS.garage;
  const rooftop = new Rooftop(builder, CABIN_Z + AREA_OFFSETS.rooftop);
  await letPageIn();
  // the garage door opens onto the street
  const garage = new Garage(builder, streetZ);
  await letPageIn();
  const street = new Street(builder, streetZ);
  await letPageIn();
  const forest = new Forest(builder, streetZ, garage.carolCar);
  const far = [rooftop, garage, street, forest];
  const haze = new THREE.Color(0x141a20);
  // about the cabin the night turns to the pale green mist of the game's cover
  const mist = new THREE.Color(0x2a352c);
  /** The air of the dream. */
  const murk = new THREE.Color(0x0b0f13);
  const air = new THREE.Color();
  let dark: THREE.Color | undefined;
  let sky: THREE.Scene['background'] | undefined;
  /** How dark the film wants it, from 0 to 1. */
  let gloom = 0;
  locations.push(...far);
  interactables.push(...far.flatMap((location) => location.interactables));
  interactables.push(...street.station.actions(garage.carolCar));

  /** Waits for every model, including the ones placed on top of others. */
  const loadModels = async () => {
    let count = 0;
    let arrived = 0;
    const arrive = () => progress.set('models', (0.7 * ++arrived) / builder.loading.length);
    while (count < builder.loading.length) {
      const known = count;
      count = builder.loading.length;
      for (const model of builder.loading.slice(known)) model.then(arrive, () => {});
      await Promise.all(builder.loading);
    }
  };

  const ready = loadModels().then(async () => {
    rooms.merge();
    await letPageIn();
    forest.settle();
  });
  // all of it on the near side of the garage
  const leaveOutBuilding = leftOut(scene, street.parts, (box) => box.min.z > streetZ + 15);
  // and the other way about: from the house the mirrors would draw the garage, far as it is
  const leaveOutGarage = leftOut(scene, street.parts, (box) => box.max.z < streetZ + HALF + 1);
  // far down the avenue the fog has long swallowed her building and all in it
  const leaveOutFarOff = leftOut(scene, street.parts, (box) => box.min.x > -8.5 && box.min.z <= streetZ + 15);

  const rehearse = async (renderer: THREE.WebGLRenderer) => {
    const eye = seeEverything(new THREE.PerspectiveCamera(80, 1, 0.1, 200));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    eye.position.set(0, 2, 1);
    drawWhole(renderer, scene, eye);
    for (const mirror of builder.mirrors) {
      await breathe(renderer);
      mirror.visible = true;
      eye.position.set(0, 0, 1.2).applyQuaternion(mirror.quaternion).add(mirror.position);
      eye.lookAt(mirror.position);
      renderer.render(scene, eye);
    }
  };

  return {
    interactables,
    get gadget() {
      return garage.carolCar.trunk.flashlight;
    },
    /** What the opening film may move about in the world. */
    stage: {
      builder,
      television: living.television,
      setBedroomDoor: (isOpen: boolean) => bedroom.setDoor(isOpen),
      poseBedroomDoor: (angle: number) => bedroom.poseDoor(angle),
      dream: (door: number | null) => forest.dream(door),
      setGloom: (share: number) => void (gloom = share),
    } satisfies Stage,
    /** Takes a saved game up again; carol is put beside the car, or in it. */
    resume(from: Checkpoint, carol: Carol) {
      const car = garage.carolCar;
      elevator.leaveAt('G');
      if (from === 'garage') return carol.teleport(4.2, streetZ + HALF - 2.45, Math.PI / 2);
      if (from === 'town') {
        const { from: west, to: east } = AVENUE.station;
        car.park((west + east) / 2 - 6, streetZ - AVENUE.half - 1.5, -Math.PI / 2, isAskedFor('talk') ? 0.3 : 1);
      } else forest.resume(from);
      // beside the driver's door first, so that the world about the car is the one drawn
      carol.teleport(car.position.x, car.position.z, Math.PI / 2);
      if (isAskedFor('talk') && from === 'town') return carol.teleport(street.station.till.x - 0.35, street.station.till.z, -Math.PI / 2);
      if (isAskedFor('talk') && from === 'station') return carol.teleport(forest.till.x, forest.till.z + 0.35, 0);
      carol.sit(car.seatOfDriver);
    },
    walls: builder.walls,
    /** Her car, as it is drawn. */
    get car() {
      return garage.carolCar.drawn;
    },
    /** What to do next, from where she is and how things stand. */
    objective(viewer: THREE.Vector3) {
      const { station } = street;
      const state = garage.carolCar.state(viewer);
      if (state.isInCar) saveCheckpoint('garage');
      if (viewer.z < -60 && state.isCarAtStation && state.fuelMissing < 0.05) saveCheckpoint('town');
      return objective({
        isOnForestRoad: forest.isAt(viewer),
        isAtOldStation: forest.isAtStation(viewer),
        hasTalked: forest.hasTalked,
        ...state,
        firewood: forest.firewood,
        things: forest.things,
        isAtCabin: forest.isAtCabin(viewer),
        isByCabin: forest.isByCabin(viewer),
        isUpTheHill: viewer.x < HILL.top,
        isPastTurn: viewer.x < HILL.foot - 6 && groundHeight(viewer.x, viewer.z) === 0,
        isDownstairs: viewer.z < -60,
        isFuelPaid: station.isPaid,
        isCarAtPump: station.isCarAtPump(),
        ...(forest.isAt(viewer) && forest.pumps),
      });
    },
    /** Resolves when all the furniture has arrived. */
    ready,

    /**
     * Gets pictures and shaders ready and draws all there is once, little by little.
     * dressed: resolves once all has arrived and looks as it will.
     * calm: resolves once no film runs, or nobody watches it: each shader stops the pictures on the screen for a moment, which a film does not bear.
     */
    async prepare(renderer: THREE.WebGLRenderer, isHurried: () => boolean, dressed: Promise<unknown>, calm: Promise<unknown>) {
      const shaders = createShaderCompiler(renderer, scene, isHurried, (share) => progress.set('shaders', share));
      // those of what is there already go first, while the rest arrives
      const compiled = calm.then(async () => {
        shaders.send(0.7, 'busy');
        await dressed;
        shaders.send(1, 'free');
        await shaders.finish();
      });
      await dressed;
      progress.set('models', 1);
      // the card does one thing after the other: in a hurry each waits its turn, and the bar can tell how far it is
      if (isHurried()) await compiled;
      await uploadTextures(renderer, scene, isHurried, (share) => progress.set('pictures', share));
      await compiled;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      await drawByParts(renderer, scene, seeEverything(new THREE.PerspectiveCamera(80, 1, 0.1, 200)), isHurried, (share) => progress.set('drawing', share));
    },

    /** Draws it all as it will be, behind the menu, so that there is less to wait for later. */
    warmUp: rehearse,

    /** Draws everything and each mirror just before the game shows, so nothing stutters the first time. Needed even after warmUp: the driver keeps some of its work for then. */
    async rehearse(renderer: THREE.WebGLRenderer) {
      await rehearse(renderer);
      skipHidden();
    },

    /** Hides the rooms, and the woods or the inside of the cabin, that do not show. Call once the camera is in place. */
    cull(camera: THREE.PerspectiveCamera) {
      rooms.update(camera);
      forest.cull(camera);
    },

    /** Returns how far Carol must be moved along z when the elevator changes areas. */
    update(dt: number, viewer: THREE.Vector3) {
      for (const location of locations) location.update(dt, viewer);
      moon.update(viewer, forest.isAt(viewer), forest.isDream, forest.gloom(viewer));
      builder.lights.update(viewer, dt);
      // outdoors the fog starts further away, so the rooftop and sky can be seen
      const fog = scene.fog as THREE.Fog;
      const inStreet = isStreet(viewer, streetZ);
      leaveOutBuilding(viewer.z < -60);
      leaveOutGarage(viewer.z > -40);
      leaveOutFarOff(viewer.z < -60 && viewer.z > streetZ - 700 && viewer.x < -165);
      fog.near = inStreet ? 35 : elevator.isOutdoors ? 12 : 6;
      fog.far = inStreet ? 140 : elevator.isOutdoors ? 40 : 18;
      // walking up to the garage door, the street beyond it comes out of the dark
      if (!inStreet && viewer.z < -60) {
        const near = THREE.MathUtils.smoothstep(-viewer.x, -4, 7);
        fog.near = THREE.MathUtils.lerp(12, 35, near);
        fog.far = THREE.MathUtils.lerp(36, 140, near);
      }
      // out in the forest the fog is grey and close, and there is no city in the sky
      dark ??= fog.color.clone();
      if (sky === undefined) sky = scene.background;
      const isInForest = forest.isAt(viewer);
      air.lerpColors(haze, mist, THREE.MathUtils.smoothstep(-viewer.x, 1190, 1240));
      fog.color.copy(isInForest ? air : dark);
      scene.background = isInForest ? air : sky;
      if (isInForest) {
        // the mist draws back over the lake, so that it shows how far it goes
        const open = THREE.MathUtils.smoothstep(-viewer.x, 1270, 1315);
        fog.near = THREE.MathUtils.lerp(6, 35, open);
        fog.far = THREE.MathUtils.lerp(75, 300, open);
        if (forest.isDream) {
          // the dream has no depth to it: beyond the house there is only murk
          fog.near = 3;
          fog.far = 44;
          fog.color.copy(murk);
          air.copy(murk);
        }
      }
      // her eyes take a moment to get used to the dark of the cabin
      night.intensity = THREE.MathUtils.damp(night.intensity, THREE.MathUtils.lerp(NIGHT, PITCH_DARK, Math.max(gloom, forest.gloom(viewer))), 2.5, dt);
      street.mist(fog.color);
      forest.mist(fog.color);
      return elevator.takeShift();
    },
  };
}
