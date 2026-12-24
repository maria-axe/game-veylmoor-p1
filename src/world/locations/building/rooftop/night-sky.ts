import * as THREE from 'three';
import { drawTexture } from '../../../shared/art';
import { createRandom } from '../../../shared/random';

/** Stars and the city lights on the horizon. */
function createSkyTexture() {
  const random = createRandom(41);
  return drawTexture(2048, 1024, (ctx) => {
    const night = ctx.createLinearGradient(0, 0, 0, 560);
    night.addColorStop(0, '#02050e');
    night.addColorStop(0.75, '#101c38');
    night.addColorStop(1, '#4a3038');
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, 2048, 1024);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(225,232,255,${0.2 + random() * 0.8})`;
      const size = random() ** 4 * 2.4 + 0.7;
      ctx.fillRect(random() * 2048, random() * 440, size, size);
    }
    for (let x = 0; x < 2048; ) {
      const width = 24 + random() * 60;
      const top = 470 + random() * 75;
      ctx.fillStyle = '#05080f';
      ctx.fillRect(x, top, width, 1024 - top);
      for (let wy = top + 6; wy < 600; wy += 9) {
        for (let wx = x + 4; wx < x + width - 5; wx += 8) {
          if (random() > 0.86) {
            ctx.fillStyle = random() > 0.4 ? '#ffc56a' : '#b9cdf5';
            ctx.fillRect(wx, wy, 3, 4);
          }
        }
      }
      x += width;
    }
  });
}

/** Sky dome and moon around the rooftop. */
export function createNightSky(scene: THREE.Scene, z: number) {
  const dome = new THREE.MeshBasicMaterial({ map: createSkyTexture(), side: THREE.BackSide, fog: false, toneMapped: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(24, 48, 24), dome);
  sky.position.set(2, -1, z);
  scene.add(sky);
  const surface = new THREE.TextureLoader().load('textures/moon.jpg');
  surface.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 32, 24), new THREE.MeshBasicMaterial({ map: surface, fog: false, toneMapped: false }));
  moon.position.set(-14, 9, z - 14);
  moon.rotation.y = Math.PI / 4;
  scene.add(moon);
}
