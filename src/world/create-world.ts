import { pumpActions } from './locations/outside/gas-station';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { Reflector } from 'three/addons/objects/Reflector.js';
import { APARTMENT_ROOMS, apartmentDoorways } from './locations/apartment/apartment-rooms';
import { Bathroom } from './locations/apartment/bathroom/bathroom';
import { Bedroom } from './locations/apartment/bedroom/bedroom';
import { Hallway } from './locations/apartment/hallway/hallway';
import { Kitchen } from './locations/apartment/kitchen/kitchen';
import { LivingRoom } from './locations/apartment/living-room/living-room';
import { Corridor } from './locations/building/corridor/corridor';
import { AREA_OFFSETS, CABIN_Z, Elevator } from './locations/building/elevator/elevator';
import { Garage } from './locations/building/garage/garage';
import { Rooftop } from './locations/building/rooftop/rooftop';
import { isStreet, Street } from './locations/outside/street';
import { Builder } from './shared/builder';
import type { Location } from './shared/location';
import { prepareGraphics } from './shared/prepare-graphics';
import { RoomVisibility } from './shared/room-visibility';

/**
 * Down in the garage and the streets the camera sees far, and the walls hide nothing from the
 * graphics card: the apartment, corridor and rooftop behind them are left out of the drawing.
 * They move to a layer the camera does not draw, so whatever shows or hides them still works.
 * Lights stay: their number must not change.
 */
function buildingBehind(scene: THREE.Scene, street: THREE.Object3D[], streetZ: number) {
  const left: THREE.Object3D[] = [];
  let isOut = false;
  return (out: boolean) => {
    if (out === isOut) return;
    isOut = out;
    if (!out) return void left.splice(0).forEach((object) => object.layers.set(0));
    const box = new THREE.Box3();
    const collect = (object: THREE.Object3D) => {
      if (street.includes(object)) return;
      // all of it on the near side of the garage; never Carol, whose skinned shapes are
      // measured where the file left them and not where she stands
      const still = (object as THREE.Mesh).isMesh && !(object as THREE.SkinnedMesh).isSkinnedMesh;
      if (still && box.setFromObject(object).min.z > streetZ + 15) {
        object.layers.set(1);
        left.push(object);
      }
      object.children.forEach(collect);
    };
    collect(scene);
  };
}

/** Assembles every place. Places never build one another: they are connected here. */
export function createWorld(scene: THREE.Scene, world: RAPIER.World) {
  const builder = new Builder(scene, world);
  scene.add(new THREE.HemisphereLight(0x8090bc, 0x2a2018, 1.4));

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

  const corridor = new Corridor(builder);
  const elevator = new Elevator(builder);
  elevator.onFloorChange((floor) => corridor.showFloor(floor));
  const locations: Location[] = [...apartment, corridor, elevator];
  const interactables = locations.flatMap((location) => location.interactables);

  // built with the rest, behind the loading screen: building them during a lift ride froze
  // the game, since every new light makes the graphics card start all over again
  const streetZ = CABIN_Z + AREA_OFFSETS.garage;
  const rooftop = new Rooftop(builder, CABIN_Z + AREA_OFFSETS.rooftop);
  // the garage door opens onto the street
  const garage = new Garage(builder, streetZ);
  const street = new Street(builder, streetZ);
  garage.carolCar.isWet = (at) => street.isWet(at);
  const far = [rooftop, garage, street];
  locations.push(...far);
  interactables.push(...far.flatMap((location) => location.interactables));
  interactables.push(...pumpActions(streetZ, garage.carolCar));

  /** Waits for every model, including the ones placed on top of others. */
  const loadModels = async () => {
    let count = 0;
    while (count < builder.loading.length) {
      count = builder.loading.length;
      await Promise.all(builder.loading);
    }
  };

  const ready = loadModels().then(() => rooms.merge());
  const leaveOutBuilding = buildingBehind(scene, street.parts, streetZ);
  let prepared: Promise<void> | undefined;
  /** Gets textures and shaders ready, without drawing. Safe to call while the menu shows. */
  const prepare = (renderer: THREE.WebGLRenderer) => {
    const mirrorTarget = (builder.mirrors[0] as Reflector).getRenderTarget();
    return (prepared ??= ready.then(() => prepareGraphics(renderer, scene, [null, mirrorTarget])));
  };

  return {
    interactables,
    prepare,
    walls: builder.walls,
    /** Resolves when all the furniture has arrived. */
    ready,

    /** Draws everything and each mirror once, so nothing stutters the first time. */
    async warmUp(renderer: THREE.WebGLRenderer) {
      const eye = new THREE.PerspectiveCamera(80, 1, 0.1, 200);
      await prepare(renderer);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // one frame without culling sends every texture and shape to the graphics card
      const culled: THREE.Object3D[] = [];
      scene.traverse((object) => {
        if (object.frustumCulled) culled.push(object);
        object.frustumCulled = false;
      });
      eye.position.set(0, 2, 1);
      renderer.render(scene, eye);
      culled.forEach((object) => (object.frustumCulled = true));
      for (const mirror of builder.mirrors) {
        mirror.visible = true;
        eye.position.set(0, 0, 1.2).applyQuaternion(mirror.quaternion).add(mirror.position);
        eye.lookAt(mirror.position);
        renderer.render(scene, eye);
      }
    },

    /** Hides the rooms that do not show. Call once the camera is in place. */
    cull: (camera: THREE.PerspectiveCamera) => rooms.update(camera),

    /** Returns how far Carol must be moved along z when the elevator changes areas. */
    update(dt: number, viewer: THREE.Vector3) {
      for (const location of locations) location.update(dt, viewer);
      builder.lights.update(viewer);
      // outdoors the fog starts further away, so the rooftop and sky can be seen
      const fog = scene.fog as THREE.Fog;
      const inStreet = isStreet(viewer, streetZ);
      leaveOutBuilding(viewer.z < -60);
      fog.near = inStreet ? 35 : elevator.isOutdoors ? 12 : 6;
      fog.far = inStreet ? 140 : elevator.isOutdoors ? 40 : 18;
      // walking up to the garage door, the street beyond it comes out of the dark
      if (!inStreet && viewer.z < -60) {
        const near = THREE.MathUtils.smoothstep(-viewer.x, -4, 7);
        fog.near = THREE.MathUtils.lerp(12, 35, near);
        fog.far = THREE.MathUtils.lerp(36, 140, near);
      }
      return elevator.takeShift();
    },
  };
}
