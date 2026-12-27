import type * as THREE from 'three';
import type { Interactable } from '../../../../core/interaction';
import type { Builder } from '../../../shared/builder';
import { createRandom } from '../../../shared/random';
import { AVENUE } from '../layout';
import { buildForecourt } from './forecourt';
import { createMaterials } from './materials';
import { buildShop } from './shop';

/** Where a station stands (along x, and how far north of z it goes) and what it is called. */
export interface Site {
  from: number;
  to: number;
  back: number;
  name: string;
}

/** What the station needs of her car. */
export interface Customer {
  reaches(pump: THREE.Vector3): boolean;
  readonly fuelling: 'wanted' | 'full' | null;
  /** The part of the tank that is empty, from 0 to 1. */
  readonly fuelMissing: number;
  refuel(): void;
}

export interface Station {
  actions(car: Customer): Interactable[];
  readonly isPaid: boolean;
  isCarAtPump(): boolean;
  /** Where one stands to talk across the counter. */
  readonly till: THREE.Vector3;
  update(dt: number, viewer: THREE.Vector3): void;
}

/** A gas station open all night, with its shop; by default the one in the gap of the avenue. */
export function buildGasStation(builder: Builder, z: number, site: Site = { ...AVENUE.station, name: 'VEYL' }): Station {
  const random = createRandom(211);
  const look = createMaterials(site.name, random);
  buildForecourt(builder, z, site, look, random);
  return buildShop(builder, z, site, look, random);
}
