import * as THREE from 'three';

/*
 * Hair does not shine as a smooth surface does, but along its strands: a faint white glint near the roots
 * and, a little lower, a broader one in the colour of the hair (Kajiya and Kay; Scheuermann, 2004).
 */

const SHINE = /* glsl */ `
varying vec3 vFlow;
float hairShift = 0.0;
float glint( vec3 flow, vec3 halfway, float sharpness ) {
  float along = dot( flow, halfway );
  return smoothstep( - 1.0, 0.0, along ) * pow( max( 0.0, 1.0 - along * along ), sharpness * 0.5 );
}
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
  float facing = dot( geometryNormal, directLight.direction );
  // light goes a little way round and through it
  vec3 light = directLight.color * saturate( facing * 0.88 + 0.12 );
  reflectedLight.directDiffuse += light * BRDF_Lambert( material.diffuseColor );
  vec3 halfway = normalize( directLight.direction + geometryViewDir );
  vec3 flow = normalize( vFlow );
  float lit = saturate( facing * 1.6 );
  // the dark roots, one over the other, hardly glint
  vec3 near = vec3( 0.007 ) * smoothstep( 0.0, 0.04, material.diffuseColor.r ) * glint( normalize( flow + geometryNormal * ( hairShift - 0.1 ) ), halfway, 40.0 );
  vec3 far = material.diffuseColor * 0.26 * glint( normalize( flow + geometryNormal * ( hairShift + 0.16 ) ), halfway, 8.0 );
  reflectedLight.directSpecular += directLight.color * lit * ( near + far );
}
`;

/** Hair of any piece whose geometry says which way it flows (`flow`). */
export function createHairMaterial(options: THREE.MeshPhongMaterialParameters) {
  const material = new THREE.MeshPhongMaterial({ specular: 0, ...options });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute vec3 flow;\nvarying vec3 vFlow;\n#include <common>')
      .replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
        vFlow = flow;
        #ifdef USE_SKINNING
          vFlow = ( skinMatrix * vec4( vFlow, 0.0 ) ).xyz;
        #endif
        vFlow = ( modelViewMatrix * vec4( vFlow, 0.0 ) ).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_phong_pars_fragment>', `#include <lights_phong_pars_fragment>\n${SHINE}\n#undef RE_Direct\n#define RE_Direct RE_Direct_Hair`)
      // lit by the way each lock was told to face, whichever side of it is seen
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n  normal *= faceDirection;\n#endif')
      // each strand catches it a little higher or lower than the next
      .replace('#include <lights_phong_fragment>', '#include <lights_phong_fragment>\n#ifdef USE_MAP\n  hairShift = ( texture2D( map, vMapUv ).g - 0.5 ) * 0.34;\n#endif');
  };
  return material;
}

/** Adds to `flow` the way a ribbon of paired points runs, from its first point to the last of all. */
export function flowAlong(position: number[], first: number, flow: number[]) {
  const last = position.length / 3 / 2 - 1;
  const way = new THREE.Vector3();
  for (let row = first / 2; row <= last; row++) {
    const [a, b] = [Math.max(first / 2, row - 1) * 6, Math.min(last, row + 1) * 6];
    way.set(position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]).normalize();
    for (let k = 0; k < 2; k++) flow.push(way.x, way.y, way.z);
  }
}

/** The way hair lying on the head flows at each of its points: from the parting out and down. */
export function flowFromParting(geometry: THREE.BufferGeometry, part: number) {
  const { position, normal } = geometry.attributes;
  const flow = new Float32Array(position.count * 3);
  const [way, out] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < position.count; i++) {
    out.fromBufferAttribute(normal as THREE.BufferAttribute, i);
    way.set(Math.sign(position.getX(i) - part) * 0.8, -1, -0.25);
    way.addScaledVector(out, -way.dot(out)).normalize().toArray(flow, i * 3);
  }
  geometry.setAttribute('flow', new THREE.BufferAttribute(flow, 3));
}
