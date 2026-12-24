import { createMaterial } from '../../../shared/materials';

export const createRooftopMaterials = () => ({
  stone: createMaterial({ color: 0xb9b2a4, roughness: 0.7 }),
  white: createMaterial({ color: 0xe2ded5, roughness: 0.6 }),
  cushion: createMaterial({ color: 0x2f5f66, roughness: 0.9 }),
  metal: createMaterial({ color: 0x2a2c30, metalness: 0.7, roughness: 0.4 }),
});

export type RooftopMaterials = ReturnType<typeof createRooftopMaterials>;
