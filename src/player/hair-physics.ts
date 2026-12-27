import * as THREE from 'three';

/*
 * Her loose hair moves on a few chains of weighted points across the back of her head. The first
 * point of each is held by the skull; the others carry their own momentum, are drawn back to the
 * way the hair hangs, and keep their distance from one another. The locks follow the chains.
 */

export const CHAINS = 7;
export const LINKS = 5;
const STEP = 1 / 60;

export interface HairRest {
  /** Where each point of each chain lies on the model as made, chain by chain. */
  points: THREE.Vector3[];
  /** How much each follows the chest; the rest is the head. */
  chest: number[];
}

/** Adds the movement to the hair's shader and runs it each time the hair is drawn. */
export function moveHair(piece: THREE.SkinnedMesh, material: THREE.Material, rest: HairRest, head: number, chest: number) {
  const offsets = rest.points.map(() => new THREE.Vector3());
  const motion = { uOffsets: { value: offsets }, uTime: { value: 0 }, uStir: { value: 0 } };
  const before = material.onBeforeCompile.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, motion);
    const head = `attribute vec2 strand;\nuniform vec3 uOffsets[${CHAINS * LINKS}];\nuniform float uTime;\nuniform float uStir;
    vec3 bendOf(int chain, int link, float t) {
      int at = chain * ${LINKS};
      vec3 a = uOffsets[at + max(link - 1, 0)], b = uOffsets[at + link], c = uOffsets[at + link + 1], d = uOffsets[at + min(link + 2, ${LINKS - 1})];
      return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
    }\n`;
    shader.vertexShader =
      head +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // between the two nearest chains and the two nearest points of each
        int chain = int(min(floor(strand.x), ${CHAINS - 2}.0));
        int link = int(min(floor(strand.y), ${LINKS - 2}.0));
        float across = strand.x - float(chain);
        float along = strand.y - float(link);
        // rounded from one point to the next, or the hair would break in angles
        across = across * across * (3.0 - 2.0 * across);
        transformed += mix(bendOf(chain, link, along), bendOf(chain + 1, link, along), across);
        // and a light ripple through the tips while she moves
        transformed.x += sin(uTime * 6.0 - position.y * 18.0 + position.x * 25.0) * 0.006 * uStir * strand.y / ${LINKS - 1}.0;`,
      );
  };

  const points = rest.points.map(() => ({ now: new THREE.Vector3(), before: new THREE.Vector3() }));
  const targets = rest.points.map(() => new THREE.Vector3());
  const toWorld = [new THREE.Matrix4(), new THREE.Matrix4()];
  const back = [new THREE.Matrix3(), new THREE.Matrix3()];
  const point = new THREE.Vector3();
  let last = 0;
  let owed = 0;

  piece.onBeforeRender = () => {
    const now = performance.now() / 1000;
    const passed = Math.min(0.1, now - last);
    if (passed < 0.004) return;
    last = now;
    const { bones, boneInverses } = piece.skeleton;
    [head, chest].forEach((bone, i) => {
      toWorld[i].multiplyMatrices(piece.matrixWorld, piece.bindMatrixInverse).multiply(bones[bone].matrixWorld).multiply(boneInverses[bone]).multiply(piece.bindMatrix);
      back[i].setFromMatrix4(toWorld[i]).invert();
    });
    rest.points.forEach((from, i) => {
      targets[i].copy(from).applyMatrix4(toWorld[0]).lerp(point.copy(from).applyMatrix4(toWorld[1]), rest.chest[i]);
    });
    // at the start, or carried somewhere else: the hair simply hangs
    if (points[0].now.distanceTo(targets[0]) > 0.5) points.forEach((p, i) => p.before.copy(p.now.copy(targets[i])));

    for (owed += passed; owed >= STEP; owed -= STEP) {
      for (let chain = 0; chain < CHAINS; chain++) {
        for (let link = 0; link < LINKS; link++) {
          const i = chain * LINKS + link;
          const p = points[i];
          if (link === 0) {
            p.before.copy(p.now.copy(targets[i]));
            continue;
          }
          // momentum, a little lost to the air, then drawn back: less the nearer the tip
          point.copy(p.now).sub(p.before).multiplyScalar(0.91);
          p.before.copy(p.now);
          p.now.add(point).lerp(targets[i], 0.11 - link * 0.02);
          const length = targets[i].distanceTo(targets[i - 1]);
          p.now.sub(points[i - 1].now).setLength(length).add(points[i - 1].now);
        }
      }
    }

    points.forEach((p, i) => {
      offsets[i].copy(p.now).sub(targets[i]).applyMatrix3(back[rest.chest[i] > 0.5 ? 1 : 0]);
      // near the skull it hardly leaves it
      offsets[i].clampLength(0, [0, 0.016, 0.042, 0.07, 0.095][i % LINKS]);
      // her back is behind it: it may swing out, not in
      offsets[i].z = Math.min(offsets[i].z, 0.008);
    });
    const speed = points[LINKS - 1].now.distanceTo(points[LINKS - 1].before) / STEP;
    motion.uStir.value += (Math.min(1, speed / 1.5) - motion.uStir.value) * (1 - Math.exp(-4 * passed));
    motion.uTime.value = now;
  };
}
