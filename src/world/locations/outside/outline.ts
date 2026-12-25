import * as THREE from 'three';

/** Lines on the ground, as points (x, z): z is kept in the y of each point. */
export type Line = THREE.Vector2[];

/**
 * A rectangle with its corners rounded by the radii given, going NW, NE, SE, SW (north is -z).
 * The first point is not repeated at the end.
 */
export function outline(x0: number, x1: number, z0: number, z1: number, radii: [number, number, number, number]): Line {
  const corners: [number, number, number, number][] = [
    [x0, z0, 1, 1],
    [x1, z0, -1, 1],
    [x1, z1, -1, -1],
    [x0, z1, 1, -1],
  ];
  return corners.flatMap(([x, z, dx, dz], i) => {
    const radius = radii[i];
    if (!radius) return [new THREE.Vector2(x, z)];
    const [cx, cz] = [x + dx * radius, z + dz * radius];
    return Array.from({ length: 15 }, (_, step) => {
      const angle = Math.PI * (1 + i / 2 + step / 28);
      return new THREE.Vector2(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
    });
  });
}

export const closed = (line: Line): Line => [...line, line[0].clone()];

export const lengthOf = (line: Line) => line.slice(1).reduce((sum, point, i) => sum + point.distanceTo(line[i]), 0);

/** To the outside of an outline gone round NW, NE, SE, SW: to the right of the way it goes, on the map. */
export const outward = (from: THREE.Vector2, to: THREE.Vector2) => new THREE.Vector2(to.y - from.y, from.x - to.x).normalize();

/** The point that far along the line, and which way is out there. */
export function pointAlong(line: Line, along: number) {
  let left = along;
  for (let i = 1; ; i++) {
    const length = line[i].distanceTo(line[i - 1]);
    if (left <= length || i === line.length - 1) {
      return { point: line[i - 1].clone().lerp(line[i], length ? left / length : 0), out: outward(line[i - 1], line[i]) };
    }
    left -= length;
  }
}

/** The stretch of a line between two distances along it. */
export function stretch(line: Line, from: number, to: number): Line {
  const part = [pointAlong(line, from).point];
  let at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    at += line[i].distanceTo(line[i - 1]);
    if (at > from + 0.05 && at < to - 0.05) part.push(line[i]);
  }
  part.push(pointAlong(line, to).point);
  return part;
}

/** The same line moved inwards by depth, corner for corner. */
export function inset(line: Line, depth: number): Line {
  return line.map((point, i) => {
    const before = i > 0 ? outward(line[i - 1], point) : outward(point, line[i + 1]);
    const after = i < line.length - 1 ? outward(point, line[i + 1]) : before;
    const middle = before.clone().add(after).normalize();
    return point.clone().addScaledVector(middle, -depth / Math.max(0.5, middle.dot(before)));
  });
}

/** A flat piece lying at height 0, facing up; holes are cut out of it. */
export function flat(line: Line, ...holes: Line[]) {
  // the shape is drawn upright and then laid down, which turns y into -z
  const up = (points: Line) => points.map((point) => new THREE.Vector2(point.x, -point.y));
  const shape = new THREE.Shape(up(line));
  shape.holes.push(...holes.map((hole) => new THREE.Path(up(hole))));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/**
 * A closed outline cut open where its western side runs from -gap to gap: it then starts
 * just north of the opening and ends just south of it.
 */
export function openWest(line: Line, west: number, gap: number): Line {
  // the west side may already be bending away where the opening begins
  const xAt = (z: number) => {
    for (let i = 0; i < line.length; i++) {
      const [a, b] = [line[i], line[(i + 1) % line.length]];
      if (a.x < west + 10 && (a.y - z) * (b.y - z) <= 0 && a.y !== b.y) return a.x + ((b.x - a.x) * (z - a.y)) / (b.y - a.y);
    }
    return west;
  };
  const kept = line.filter((point) => point.x > west + 10 || Math.abs(point.y) > gap);
  // gone round from the north edge of the opening to its south edge
  const first = kept.findIndex((point, i) => point.y < 0 && kept[(i + kept.length - 1) % kept.length].y > 0 && point.x < west + 10);
  const turned = first > 0 ? [...kept.slice(first), ...kept.slice(0, first)] : kept;
  return [new THREE.Vector2(xAt(-gap), -gap), ...turned, new THREE.Vector2(xAt(gap), gap)];
}
