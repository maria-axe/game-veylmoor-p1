import * as THREE from 'three';
import { playDing, playMotor, playSwitch } from '../../../../audio/sound-effects';
import type { Interactable } from '../../../../core/interaction';
import { FloorPanel } from '../../../../ui/floor-panel';
import type { Builder } from '../../../shared/builder';
import { Location } from '../../../shared/location';
import { ElevatorCabin } from './elevator-cabin';

/** From bottom to top: garage, seven floors and the rooftop. */
const FLOOR_NAMES = ['G', '1', '2', '3', '4', '5', '6', '7', 'L'];
type Area = 'corridor' | 'rooftop' | 'garage';
/** How far along z each area sits. */
export const AREA_OFFSETS: Record<Area, number> = { corridor: 0, rooftop: -40, garage: -80 };
export const CABIN_Z = -13.4;

const areaOf = (floor: string): Area => (floor === 'L' ? 'rooftop' : floor === 'G' ? 'garage' : 'corridor');

/**
 * With the doors shut, Carol is moved from one cabin to another without noticing:
 * corridor (floors 1 to 7), rooftop (L) and garage (G).
 */
export class Elevator extends Location {
  private floor = '7';
  private cabins: Record<Area, ElevatorCabin>;
  private panel: FloorPanel;
  private isOpen = false;
  private travel: { to: string; time: number; duration: number } | null = null;
  private viewer = new THREE.Vector3();
  private shift = 0;
  private floorListeners: ((floor: string) => void)[] = [];
  private departureListeners: ((floor: string) => void)[] = [];

  constructor(builder: Builder) {
    super(builder);
    const cabin = (area: Area) => new ElevatorCabin(builder, CABIN_Z + AREA_OFFSETS[area], FLOOR_NAMES);
    this.cabins = { corridor: cabin('corridor'), rooftop: cabin('rooftop'), garage: cabin('garage') };
    this.panel = new FloorPanel(FLOOR_NAMES, (floor) => this.travelTo(floor));
    for (const { z } of Object.values(this.cabins)) this.interactables.push(this.callButton(z), this.floorButtons(z));
    this.showFloor(this.floor);
  }

  get isOutdoors() {
    return areaOf(this.floor) === 'rooftop';
  }

  onFloorChange(listener: (floor: string) => void) {
    this.floorListeners.push(listener);
  }

  /** Called as the doors close, before the trip. */
  onDeparture(listener: (floor: string) => void) {
    this.departureListeners.push(listener);
  }

  /** A saved game taken up downstairs: the lift is there, shut, where she left it. */
  leaveAt(floor: string) {
    this.floor = floor;
    this.showFloor(floor);
    this.floorListeners.forEach((listener) => listener(floor));
  }

  /** How far Carol must be moved along z after changing areas; reading it clears it. */
  takeShift() {
    const shift = this.shift;
    this.shift = 0;
    return shift;
  }

  override update(dt: number, viewer: THREE.Vector3) {
    this.viewer = viewer;
    if (!this.isInside()) this.panel.close();
    if (this.travel) this.move(dt, this.travel);
    Object.values(this.cabins).forEach((cabin) => cabin.update(dt));
  }

  private move(dt: number, travel: { to: string; time: number; duration: number }) {
    travel.time += dt;
    const done = Math.min(travel.time / travel.duration, 1);
    const between = THREE.MathUtils.lerp(FLOOR_NAMES.indexOf(this.floor), FLOOR_NAMES.indexOf(travel.to), done);
    this.showFloor(FLOOR_NAMES[Math.round(between)]);
    if (done < 1) return;
    this.shift = AREA_OFFSETS[areaOf(travel.to)] - AREA_OFFSETS[areaOf(this.floor)];
    this.floor = travel.to;
    this.floorListeners.forEach((listener) => listener(this.floor));
    this.travel = null;
    playDing();
    this.setOpen(true);
  }

  private travelTo(floor: string) {
    if (this.travel || !this.isInside() || floor === this.floor) return;
    playSwitch(true);
    this.setOpen(false);
    this.departureListeners.forEach((listener) => listener(floor));
    const steps = Math.abs(FLOOR_NAMES.indexOf(floor) - FLOOR_NAMES.indexOf(this.floor));
    this.travel = { to: floor, time: 0, duration: 2 + steps * 0.6 };
    playMotor(this.travel.duration);
  }

  private isInside() {
    return this.viewer.x > 10.35;
  }

  private showFloor(name: string) {
    Object.values(this.cabins).forEach((cabin) => cabin.showFloor(name));
  }

  private setOpen(isOpen: boolean) {
    this.isOpen = isOpen;
    const current = this.cabins[areaOf(this.floor)];
    Object.values(this.cabins).forEach((cabin) => cabin.setOpen(isOpen && cabin === current));
  }

  private callButton(z: number): Interactable {
    return {
      position: new THREE.Vector3(9.97, 1.15, z + 0.84),
      prompt: () => (this.isOpen || this.travel || this.isInside() ? null : 'Chamar o elevador'),
      use: () => {
        playDing();
        this.setOpen(true);
      },
    };
  }

  private floorButtons(z: number): Interactable {
    return {
      position: new THREE.Vector3(10.75, 1.2, z + 0.98),
      prompt: () => (this.travel || !this.isInside() ? null : 'Escolher o andar'),
      use: () => this.panel.open(),
    };
  }
}
