import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { Bathroom } from './locations/apartment/bathroom/bathroom';
import { Bedroom } from './locations/apartment/bedroom/bedroom';
import { Hallway } from './locations/apartment/hallway/hallway';
import { Kitchen } from './locations/apartment/kitchen/kitchen';
import { LivingRoom } from './locations/apartment/living-room/living-room';
import { Corridor } from './locations/building/corridor/corridor';
import { AREA_OFFSETS, CABIN_Z, Elevator } from './locations/building/elevator/elevator';
import { Garage } from './locations/building/garage/garage';
import { Rooftop } from './locations/building/rooftop/rooftop';
import { Builder } from './shared/builder';

/** Assembles every place. Places never build one another: they are connected here. */
export function createWorld(scene: THREE.Scene, world: RAPIER.World) {
  const builder = new Builder(scene, world);
  scene.add(new THREE.HemisphereLight(0x8090bc, 0x2a2018, 1.4));

  const corridor = new Corridor(builder);
  const elevator = new Elevator(builder);
  elevator.onFloorChange((floor) => corridor.showFloor(floor));
  const locations = [
    new Bedroom(builder),
    new Hallway(builder),
    new Bathroom(builder),
    new Kitchen(builder),
    new LivingRoom(builder),
    corridor,
    elevator,
    new Rooftop(builder, CABIN_Z + AREA_OFFSETS.rooftop),
    new Garage(builder, CABIN_Z + AREA_OFFSETS.garage),
  ];

  /** Waits for every model, including the ones placed on top of others. */
  const loadModels = async () => {
    let count = 0;
    while (count < builder.loading.length) {
      count = builder.loading.length;
      await Promise.all(builder.loading);
    }
  };

  return {
    interactables: locations.flatMap((location) => location.interactables),
    walls: builder.walls,
    /** Resolves when all the furniture has arrived. */
    ready: loadModels(),

    /** Draws everything and each mirror once, so nothing stutters the first time. */
    warmUp(renderer: THREE.WebGLRenderer) {
      const eye = new THREE.PerspectiveCamera(80, 1, 0.1, 200);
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

    /** Returns how far Carol must be moved along z when the elevator changes areas. */
    update(dt: number, viewer: THREE.Vector3) {
      for (const location of locations) location.update(dt, viewer);
      builder.lights.update(viewer);
      // outdoors the fog starts further away, so the rooftop and sky can be seen
      const fog = scene.fog as THREE.Fog;
      fog.near = elevator.isOutdoors ? 12 : 6;
      fog.far = elevator.isOutdoors ? 40 : 18;
      return elevator.takeShift();
    },
  };
}
