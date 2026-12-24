import type { Doorway, RoomArea } from '../../shared/room-visibility';

export const APARTMENT_ROOMS: RoomArea[] = [
  { name: 'bedroom', x: [-2.7, 2.7], z: [-2.6, 2.9] },
  { name: 'hallway', x: [-0.5, 1.9], z: [-7.3, -2.6] },
  { name: 'bathroom', x: [-3.5, -0.5], z: [-5.7, -2.8] },
  { name: 'kitchen', x: [1.9, 5.5], z: [-7.3, -2.8] },
  { name: 'living', x: [-3.1, 5.5], z: [-12.3, -7.3] },
];

export function apartmentDoorways(isBedroomDoorOpen: () => boolean): Doorway[] {
  return [
    { between: ['bedroom', 'hallway'], x: [0, 1.2], y: [0, 2.2], z: [-2.7, -2.5], isOpen: isBedroomDoorOpen },
    { between: ['hallway', 'bathroom'], x: [-0.62, -0.38], y: [0, 2.2], z: [-4.6, -3.6] },
    { between: ['hallway', 'kitchen'], x: [1.8, 2.0], y: [0, 2.3], z: [-5.4, -4] },
    { between: ['hallway', 'living'], x: [-0.4, 1.8], y: [0, 2.35], z: [-7.4, -7.2] },
  ];
}
