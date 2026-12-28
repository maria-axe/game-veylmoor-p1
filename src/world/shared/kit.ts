import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Random = () => number;
export type Turn = [number, number, number];

/**
 * Gathers every still piece by material and draws each material once. Places are given as x across,
 * y up and at, the distance from the middle of the road.
 */
export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  constructor(readonly random: Random = Math.random) {}

  add(material: THREE.Material, shape: THREE.BufferGeometry, x = 0, y = 0, at = 0, turn: Turn = [0, 0, 0], colour: THREE.ColorRepresentation = 0xffffff) {
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
    for (const name of Object.keys(part.attributes)) if (!['position', 'normal', 'uv'].includes(name)) part.deleteAttribute(name);
    part.clearGroups();
    const { r, g, b } = new THREE.Color(colour);
    const count = part.attributes.position.count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([r, g, b], i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    part.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1)));
    let list = this.parts.get(material);
    if (!list) this.parts.set(material, (list = []));
    list.push(part);
  }

  /** A box whose picture does not matter. */
  box(material: THREE.Material, size: [number, number, number], x: number, y: number, at: number, colour?: THREE.ColorRepresentation, turn?: Turn) {
    this.add(material, new THREE.BoxGeometry(...size), x, y, at, turn, colour);
  }

  /** A round bar from one radius to another. */
  rod(material: THREE.Material, top: number, bottom: number, length: number, x: number, y: number, at: number, colour?: THREE.ColorRepresentation, turn?: Turn, sides = 8) {
    this.add(material, new THREE.CylinderGeometry(top, bottom, length, sides), x, y, at, turn, colour);
  }

  /** A shape turned on a lathe, from points of [radius, height]. */
  turned(material: THREE.Material, outline: [number, number][], x: number, y: number, at: number, colour?: THREE.ColorRepresentation, sides = 10) {
    this.add(material, new THREE.LatheGeometry(outline.map(([radius, height]) => new THREE.Vector2(radius, height)), sides), x, y, at, [0, this.random() * 6, 0], colour);
  }

  /** Everything gathered, one mesh for each material. */
  build(parent: THREE.Object3D) {
    for (const [material, shapes] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
      mesh.receiveShadow = true;
      mesh.castShadow = !material.transparent;
      parent.add(mesh);
    }
    this.parts.clear();
  }
}
