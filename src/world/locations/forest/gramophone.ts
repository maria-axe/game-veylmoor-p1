import * as THREE from 'three';
import { hearRecord, playRecord, type RecordName, stopRecord } from '../../../audio/record-sounds';
import type { Interactable } from '../../../core/interaction';
import type { Builder, Vec3 } from '../../shared/builder';
import { createMaterial } from '../../shared/materials';
import { mergeStatic } from '../../shared/merge-static';
import { paint } from '../outside/paint';
import { dusty } from './dust';

/** Radians a second: 78 turns a minute, a little short of it. */
const SPIN = (78 / 60) * Math.PI * 2 * 0.9;

/** What she finds to play: the title she reads, and the colour and year on the label. */
const RECORDS: { name: RecordName; title: string; label: string; year: string }[] = [
  { name: 'traumerei', title: 'Träumerei', label: '#7a2a1c', year: '1909' },
  { name: 'moonlight', title: 'Sonata ao Luar', label: '#1f2f4a', year: '1922' },
  { name: 'nocturne', title: 'Noturno', label: '#2a2a28', year: '1916' },
  { name: 'valse', title: 'Valsa Triste', label: '#24402c', year: '1915' },
];

/** An old wind-up gramophone with a brass horn. She can set its record going, stop it,
 * and put on another of those leaning by it. */
export class Gramophone implements Interactable {
  readonly position: THREE.Vector3;
  private record = new THREE.Group();
  /** The records beside it: acting on them puts the next one on. */
  readonly others: Interactable;
  private looks: THREE.Texture[] = [];
  private disc!: THREE.MeshStandardMaterial;
  private current = 0;
  private spin = 0;
  isPlaying = false;
  /** Set each frame: from the floor above it is out of her reach. */
  isInReach = true;

  /** It stands with its back to +z; lift is how high the group it is in stands. */
  constructor(builder: Builder, group: THREE.Group, [x, y, z]: Vec3, lift: number) {
    this.position = new THREE.Vector3(x, y + lift + 0.9, z - 0.36);
    this.others = {
      position: new THREE.Vector3(x + 0.55, y + lift + 0.2, z - 0.3),
      prompt: () => (this.isInReach ? `Trocar de disco (${RECORDS[this.next].title})` : null),
      use: () => this.change(),
    };
    const player = builder.group([x, y, z], Math.PI, group);
    this.build(builder, player);
    mergeStatic(player);
  }

  prompt() {
    if (!this.isInReach) return null;
    return this.isPlaying ? 'Desligar a vitrola' : 'Ligar a vitrola';
  }

  use() {
    this.isPlaying = !this.isPlaying;
    if (this.isPlaying) this.play();
    else stopRecord();
  }

  private get next() {
    return (this.current + 1) % RECORDS.length;
  }

  private play() {
    this.isPlaying = true;
    playRecord(RECORDS[this.current].name, () => (this.isPlaying = false));
  }

  /** Whatever was on is taken off, and the next one starts. */
  private change() {
    this.current = this.next;
    this.disc.map = this.looks[this.current];
    this.play();
  }

  /** loud and clear: how well it is heard from where she is, both from 0 to 1; side: -1 on her left, 1 on her right. */
  update(dt: number, loud: number, clear: number, side: number) {
    hearRecord(loud, clear, side);
    this.spin = THREE.MathUtils.damp(this.spin, this.isPlaying ? SPIN : 0, 2.5, dt);
    this.record.rotation.y -= this.spin * dt;
  }

  private build(builder: Builder, player: THREE.Group) {
    const { random } = builder;
    const linen = dusty(createMaterial({ color: 0x8d877a, roughness: 1, side: THREE.DoubleSide }));
    const shellac = createMaterial({ color: 0x0a0908, roughness: 0.35 });
    const add = (host: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: Vec3) => {
      const mesh = builder.mesh(geometry, material, position, host);
      mesh.castShadow = false;
      return mesh;
    };
    const box = (host: THREE.Object3D, size: Vec3, material: THREE.Material, position: Vec3) => add(host, new THREE.BoxGeometry(...size), material, position);
    const turned = (host: THREE.Object3D, profile: [number, number][], material: THREE.Material, position: Vec3, sides = 20) =>
      add(host, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), material, position);

    const dark = createMaterial({ color: 0x1c0f07, roughness: 0.45 });
    const walnut = createMaterial({ color: 0x4a2a14, roughness: 0.4 });
    const gilt = createMaterial({ color: 0xc29a48, metalness: 0.65, roughness: 0.32, side: THREE.DoubleSide });
    const rounded = (size: Vec3, material: THREE.Material, position: Vec3, radius: number) => {
      const mesh = builder.roundedBox(size, material, position, radius, player);
      mesh.castShadow = false;
      return mesh;
    };
    // a table on turned legs
    rounded([0.78, 0.05, 0.6], walnut, [0, 0.62, 0], 0.012);
    box(player, [0.68, 0.09, 0.5], dark, [0, 0.55, 0]);
    rounded([0.66, 0.03, 0.48], dark, [0, 0.16, 0], 0.01);
    for (const dx of [-0.31, 0.31]) {
      for (const dz of [-0.22, 0.22]) turned(player, [[0, 0], [0.022, 0], [0.034, 0.05], [0.018, 0.1], [0.028, 0.17], [0.017, 0.24], [0.033, 0.4], [0.02, 0.5], [0.032, 0.6], [0, 0.6]], walnut, [dx, 0, dz], 10);
    }
    // the case: a plinth, the sides with an inlaid panel, a moulded lid and brass corners
    rounded([0.5, 0.04, 0.5], dark, [0, 0.665, 0], 0.012);
    rounded([0.45, 0.14, 0.45], walnut, [0, 0.75, 0], 0.01);
    rounded([0.49, 0.03, 0.49], dark, [0, 0.832, 0], 0.01);
    box(player, [0.34, 0.085, 0.006], dark, [0, 0.75, 0.227]);
    box(player, [0.3, 0.06, 0.006], walnut, [0, 0.75, 0.23]);
    add(player, new THREE.CircleGeometry(0.018, 16), gilt, [0, 0.75, 0.235]);
    for (const dx of [-0.215, 0.215]) for (const dz of [-0.215, 0.215]) box(player, [0.03, 0.15, 0.03], gilt, [dx, 0.75, dz]);
    // the turntable and a grooved record
    this.looks = RECORDS.map(({ label, year }) => paint(256, 256, (draw) => {
      draw.fillStyle = '#0b0a09';
      draw.fillRect(0, 0, 256, 256);
      for (let r = 46; r < 126; r += 3) {
        draw.strokeStyle = `rgba(150, 140, 125, ${0.08 + random() * 0.14})`;
        draw.beginPath();
        draw.arc(128, 128, r, 0, Math.PI * 2);
        draw.stroke();
      }
      draw.fillStyle = label;
      draw.beginPath();
      draw.arc(128, 128, 42, 0, Math.PI * 2);
      draw.fill();
      draw.strokeStyle = draw.fillStyle = '#c9a95c';
      draw.beginPath();
      draw.arc(128, 128, 36, 0, Math.PI * 2);
      draw.stroke();
      draw.font = '13px serif';
      draw.textAlign = 'center';
      draw.fillText('Victrola', 128, 114);
      draw.fillText(year, 128, 152);
    }));
    this.disc = new THREE.MeshStandardMaterial({ map: this.looks[0], roughness: 0.35 });
    add(player, new THREE.CylinderGeometry(0.185, 0.185, 0.012, 40), gilt, [0, 0.853, 0.02]);
    this.record.position.set(0, 0.861, 0.02);
    this.record.userData.isDynamic = true;
    player.add(this.record);
    add(this.record, new THREE.CircleGeometry(0.178, 48).rotateX(-Math.PI / 2), this.disc, [0, 0, 0]);
    add(player, new THREE.CylinderGeometry(0.006, 0.006, 0.035, 8), gilt, [0, 0.875, 0.02]);
    const tube = (points: Vec3[], radius: number) => add(player, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, radius, 10), gilt, [0, 0, 0]);
    // the arm and its sound box resting on the record
    tube([[0.19, 0.85, -0.17], [0.19, 0.93, -0.17], [0.16, 0.945, -0.06], [0.11, 0.895, 0.05]], 0.011);
    add(player, new THREE.CylinderGeometry(0.032, 0.032, 0.02, 20).rotateZ(Math.PI / 2), gilt, [0.11, 0.893, 0.055]);
    // the crank on its side
    tube([[0.225, 0.75, 0.02], [0.29, 0.75, 0.02], [0.3, 0.72, 0.02], [0.3, 0.66, 0.02], [0.33, 0.66, 0.02]], 0.008);
    add(player, new THREE.CylinderGeometry(0.018, 0.018, 0.055, 12).rotateZ(Math.PI / 2), dark, [0.35, 0.66, 0.02]);
    // the horn: a swan neck from the back, opening into ribbed petals
    tube([[-0.14, 0.85, -0.19], [-0.14, 1.08, -0.21], [-0.08, 1.24, -0.17], [0, 1.3, -0.08]], 0.028);
    const flare = [[0.028, 0], [0.04, 0.1], [0.062, 0.19], [0.1, 0.27], [0.16, 0.33], [0.24, 0.37], [0.31, 0.385]].map(([r, h]) => new THREE.Vector2(r, h));
    const petals = new THREE.LatheGeometry(flare, 96);
    const points = petals.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const [px, py, pz] = [points.getX(i), points.getY(i), points.getZ(i)];
      const open = py / 0.385;
      const rib = Math.abs(Math.sin(Math.atan2(pz, px) * 5));
      const swell = 1 + (rib - 0.6) * 0.16 * open;
      points.setXYZ(i, px * swell, py + (rib - 0.6) * 0.035 * open ** 3, pz * swell);
    }
    petals.computeVertexNormals();
    const horn = add(player, petals, gilt, [0, 1.3, -0.08]);
    horn.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, new THREE.Vector3(0, 0.32, 1).normalize());
    // records leaning against a leg
    for (let i = 0; i < 4; i++) add(player, new THREE.CylinderGeometry(0.15, 0.15, 0.006, 32).rotateX(Math.PI / 2), i % 2 ? shellac : linen, [-0.46 - i * 0.012, 0.15, 0.02 * i]).rotation.set(0, Math.PI / 2, 0);
  }
}
