import * as THREE from 'three';

const pause = () => new Promise((done) => setTimeout(done));

/** Sends the pictures to the graphics card a few at a time, so the screen keeps moving. */
async function uploadTextures(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const textures = new Set<THREE.Texture>();
  scene.traverse((object) => {
    for (const material of [(object as THREE.Mesh).material].flat()) {
      for (const value of Object.values(material ?? {})) {
        const texture = value as THREE.Texture | null;
        if (texture?.isTexture && texture.image && !texture.isRenderTargetTexture) textures.add(texture);
      }
    }
  });
  let count = 0;
  for (const texture of textures) {
    renderer.initTexture(texture);
    if (++count % 8 === 0) await pause();
  }
}

/**
 * Compiles the shaders all at once, without drawing: compiling while drawing is one at a
 * time. The screen and the mirrors (any render target) need different ones.
 */
export async function compileShaders(renderer: THREE.WebGLRenderer, scene: THREE.Scene, targets: (THREE.WebGLRenderTarget | null)[] = [null]) {
  const eye = new THREE.PerspectiveCamera();
  for (const target of targets) {
    // set again each time: other drawing may happen while we wait
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setRenderTarget(target);
    const compiled = renderer.compileAsync(scene, eye);
    renderer.setRenderTarget(null);
    await compiled;
  }
}

export async function prepareGraphics(renderer: THREE.WebGLRenderer, scene: THREE.Scene, targets: (THREE.WebGLRenderTarget | null)[]) {
  await uploadTextures(renderer, scene);
  await compileShaders(renderer, scene, targets);
}
