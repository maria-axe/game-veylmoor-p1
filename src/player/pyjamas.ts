import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPhotoMaterial } from '../world/shared/materials';
import type { Pieces } from './carol-body';

const [BLUE, NAVY, CREAM] = [0x60748f, 0x36435a, 0xd8cdbd];
/** Each cloth: its colour, that of its edges, how often its weave repeats and how rough it feels. */
const CLOTHS = {
  top: { weave: 'linen', repeat: 2, cloth: BLUE, trim: CREAM, relief: 0.9 },
  shorts: { weave: 'linen', repeat: 1, cloth: NAVY, trim: CREAM, relief: 0.9 },
  slippers: { weave: 'wool', repeat: 1, cloth: CREAM, trim: 0x8d7f70, relief: 1 },
} as const;
type Cloth = keyof typeof CLOTHS;

/** What she sleeps in: a strappy top, shorts and slippers, worn in place of her clothes, and the skin that these leave bare. */
export class Pyjamas {
  private isWorn = true;

  private constructor(private pieces: Pieces, private bare: Record<'legs' | 'arms', THREE.SkinnedMesh>, private cloths: Record<Cloth, THREE.SkinnedMesh>) {
    this.setClothes(false);
  }

  static async load(pieces: Pieces) {
    const { scene } = await new GLTFLoader().loadAsync('models/carol/pyjamas.glb');
    const { skin } = pieces;
    const sew = (name: string, material: THREE.Material) => {
      // they follow the bones she already has
      const mesh = new THREE.SkinnedMesh((scene.getObjectByName(name) as THREE.Mesh).geometry, material);
      mesh.name = `pyjama-${name}`;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      skin.parent!.add(mesh);
      mesh.bind(skin.skeleton, skin.bindMatrix);
      return mesh;
    };
    const cloths = Object.fromEntries((Object.keys(CLOTHS) as Cloth[]).map((name) => {
      const mesh = sew(name, createCloth(name));
      dye(mesh.geometry, name);
      if (name === 'slippers') growPile(mesh.geometry);
      mesh.geometry.deleteAttribute('_cloth');
      return [name, mesh];
    })) as Record<Cloth, THREE.SkinnedMesh>;
    const bare = (name: string) => sew(name, skin.material as THREE.Material);
    return new Pyjamas(pieces, { legs: bare('legs'), arms: bare('arms') }, cloths);
  }

  /** Changes her into them, or back into her clothes with these at hand. */
  wear(isWorn: boolean) {
    this.isWorn = isWorn;
    this.setClothes(!isWorn);
    for (const mesh of [...Object.values(this.bare), ...Object.values(this.cloths)]) mesh.visible = isWorn;
  }

  /** In bed her slippers wait on the floor. */
  setInBed(isInBed: boolean) {
    this.cloths.slippers.visible = this.isWorn && !isInBed;
  }

  /** Through her own eyes only her right arm is drawn, the first in its piece. */
  setSeen(isSeen: boolean) {
    if (!this.isWorn) return;
    const { geometry } = this.bare.arms;
    geometry.setDrawRange(0, isSeen ? Infinity : geometry.index!.count / 2);
    this.bare.legs.visible = this.cloths.top.visible = this.cloths.shorts.visible = isSeen;
    if (!isSeen) this.cloths.slippers.visible = false;
  }

  takeOff() {
    this.setClothes(true);
    for (const mesh of [...Object.values(this.bare), ...Object.values(this.cloths)]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    for (const { material } of Object.values(this.cloths)) (material as THREE.Material).dispose();
  }

  private setClothes(isDressed: boolean) {
    for (const name of ['shirt', 'pants', 'shoes'] as const) this.pieces[name].visible = isDressed;
  }
}

function createCloth(name: Cloth) {
  const { weave, repeat, relief } = CLOTHS[name];
  const material = createPhotoMaterial(weave, repeat, repeat);
  // the weave only: the pictures have a colour of their own
  material.map = null;
  material.normalScale.setScalar(relief);
  if (name === 'slippers') Object.assign(material, { map: createPile(), alphaTest: 0.5 });
  return Object.assign(material, { vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.6 });
}

/** The hairs of a plush seen from above: how high each one stands. */
function createPile() {
  const size = 256;
  const heights = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) heights[i * 4 + 3] = 40 + 215 * Math.random();
  const pile = new THREE.DataTexture(heights, size, size);
  Object.assign(pile, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return pile;
}

/** The file tells how far each point belongs to the trimming (x) and how long the pile is there, in centimetres (y). */
function dye(geometry: THREE.BufferGeometry, name: Cloth) {
  const { _cloth: told } = geometry.attributes;
  const [cloth, edge, color] = [new THREE.Color(CLOTHS[name].cloth), new THREE.Color(CLOTHS[name].trim), new THREE.Color()];
  const colors = Array.from({ length: told.count }, (_, i) => [...color.lerpColors(cloth, edge, told.getX(i)).toArray(), 1]).flat();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
}

/** Plush: the same surface over and over, each a little farther out and with only the longer hairs left. */
function growPile(geometry: THREE.BufferGeometry, layers = 8) {
  const { _cloth: told, position, normal, color } = geometry.attributes;
  const count = position.count;
  const index = [...geometry.index!.array];
  const hairy: number[] = [];
  for (let t = 0; t < index.length; t += 3) if ([0, 1, 2].some((k) => told.getY(index[t + k]) > 0)) hairy.push(index[t], index[t + 1], index[t + 2]);
  for (const [name, old] of Object.entries(geometry.attributes)) {
    const array = new (old.array.constructor as Float32ArrayConstructor)(old.array.length * (layers + 1));
    for (let layer = 0; layer <= layers; layer++) array.set(old.array as Float32Array, layer * old.array.length);
    geometry.setAttribute(name, new THREE.BufferAttribute(array, old.itemSize, old.normalized));
  }
  const grown = geometry.attributes;
  const [at, out, shade] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  for (let i = 0; i < count * (layers + 1); i++) {
    const [root, height] = [i % count, Math.floor(i / count) / layers];
    out.fromBufferAttribute(normal, root);
    out.y -= 0.35 * height; // the hairs hang a little
    at.fromBufferAttribute(position, root).addScaledVector(out, told.getY(root) * 0.01 * height);
    grown.position.setXYZ(i, at.x, at.y, at.z);
    // dark between the hairs; what stays of a layer is where the pile is higher than half over this last number
    shade.fromBufferAttribute(color as THREE.BufferAttribute, root).multiplyScalar(0.6 + 0.4 * height);
    grown.color.setXYZW(i, shade.r, shade.g, shade.b, height ? 0.5 / height : 4);
  }
  for (let layer = 1; layer <= layers; layer++) for (const i of hairy) index.push(i + layer * count);
  geometry.setIndex(index);
}
