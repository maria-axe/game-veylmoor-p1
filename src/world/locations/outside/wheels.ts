import * as THREE from 'three';

/** A wheel cut out of a car: turn pivot about x to roll it. */
interface Wheel {
  pivot: THREE.Group;
}

export interface Wheels {
  wheels: Wheel[];
  /** In the units of the car's file. */
  radius: number;
}

/**
 * The traffic cars are one piece each. This cuts their four wheels out into pieces of their own,
 * which share the car's points and texture, so that they can roll.
 */
export function splitWheels(mesh: THREE.Mesh, radius: number): Wheels {
  const geometry = mesh.geometry;
  const at = geometry.attributes.position;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const outer = box.max.x * 0.55;

  // the lowest points at the sides are where the tyres touch the ground, at each end
  const axle = (end: number) => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < at.count; i++) {
      if (at.getZ(i) * end < 0.3 || Math.abs(at.getX(i)) < outer || at.getY(i) > box.min.y + 0.02) continue;
      sum += at.getZ(i);
      count++;
    }
    return sum / Math.max(1, count);
  };
  const axles = [axle(-1), axle(1)];

  const centres = axles.flatMap((z) => [-1, 1].map((side) => ({ side, y: box.min.y + radius, z })));
  const index = geometry.index!;
  const parts: number[][] = [[], [], [], [], []];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const wheel = centres.findIndex(({ side, y, z }) =>
      corners.every((v) => at.getX(v) * side > outer && Math.hypot(at.getY(v) - y, at.getZ(v) - z) < radius),
    );
    parts[wheel < 0 ? 4 : wheel].push(...corners);
  }
  const piece = (indices: number[]) => {
    const part = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
    part.setIndex(indices);
    return part;
  };

  const wheels = centres.map(({ side, y, z }, i) => {
    const x = side * (box.max.x + outer) * 0.5;
    const pivot = new THREE.Group();
    // steering first, then rolling about the turned axle
    pivot.rotation.order = 'YXZ';
    pivot.position.set(x, y, z);
    const tyre = new THREE.Mesh(piece(parts[i]), mesh.material);
    tyre.position.set(-x, -y, -z);
    pivot.add(tyre);
    mesh.add(pivot);
    return { pivot };
  });
  mesh.geometry = piece(parts[4]);
  return { wheels, radius };
}
