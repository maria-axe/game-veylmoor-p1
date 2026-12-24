import * as THREE from 'three';

const DROPS = 900;
const PHOTO_ASPECT = 1920 / 1280;
/** Posições na foto, de 0 a 1, a partir do canto de cima à esquerda. */
const CABIN_X = 0.42;
const LIGHTS = [
  { x: 0.373, y: 0.719, size: 0.13 }, // janela
  { x: 0.494, y: 0.728, size: 0.1 }, // porta
];

/** Trilha de terra pintada em perspectiva: larga embaixo, estreita até a cabana. */
function trail() {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const path = new THREE.CubicBezierCurve(
    new THREE.Vector2(0.5, 1.03),
    new THREE.Vector2(0.58, 0.9),
    new THREE.Vector2(0.37, 0.86),
    new THREE.Vector2(0.405, 0.785),
  );
  const dot = (x: number, y: number, rx: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  // milhares de manchas de terra, pedrinhas e folhas
  for (let i = 0; i < 9000; i++) {
    const t = Math.random();
    const center = path.getPoint(t);
    const width = 115 * (1 - t) ** 1.6 + 7;
    const across = (Math.random() + Math.random() - 1) * width;
    const near = 1 - Math.abs(across) / width;
    const light = 22 + Math.random() * 30;
    dot(center.x * 960 + across, center.y * 640 + (Math.random() - 0.5) * 8, (1.5 + Math.random() * 7) * (1 - t * 0.7), `hsla(${35 + Math.random() * 30}, 14%, ${light}%, ${near * 0.3})`);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Capa: foto da cabana com chuva, neblina, luzes tremendo e relâmpagos por cima. */
export function createCover(onLightning: () => void) {
  const scene = new THREE.Scene();
  // A tela vai de -0.5 a 0.5 na altura e de -aspect/2 a aspect/2 na largura
  const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 10);
  camera.position.z = 5;

  const photo = new THREE.TextureLoader().load('img/capa.jpg');
  photo.colorSpace = THREE.SRGBColorSpace;
  const background = new THREE.MeshBasicMaterial({ map: photo });
  const picture = new THREE.Group();
  picture.add(new THREE.Mesh(new THREE.PlaneGeometry(PHOTO_ASPECT, 1), background));
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(PHOTO_ASPECT, 1),
    new THREE.MeshBasicMaterial({ map: trail(), transparent: true, opacity: 0.75, depthTest: false }),
  );
  picture.add(path);
  scene.add(picture);

  const dot = softDot();
  const sprite = (color: number, opacity: number, blending: THREE.Blending = THREE.NormalBlending) =>
    new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, opacity, blending, transparent: true, depthTest: false }));

  // Brilho das luzes, preso à foto
  const lights = LIGHTS.map(({ x, y, size }) => {
    const glow = sprite(0xffa441, 0.3, THREE.AdditiveBlending);
    glow.position.set((x - 0.5) * PHOTO_ASPECT, 0.5 - y, 0.1);
    glow.scale.setScalar(size);
    picture.add(glow);
    return glow;
  });

  // Neblina rasteira que passa devagar
  const mist = Array.from({ length: 16 }, () => {
    const s = sprite(0x8a9686, 0.05 + Math.random() * 0.05);
    s.position.set((Math.random() - 0.5) * 2.4, -0.3 + Math.random() * 0.2, 1);
    s.scale.set(0.7 + Math.random() * 0.6, 0.14 + Math.random() * 0.12, 1);
    scene.add(s);
    return { s, speed: 0.01 + Math.random() * 0.025 };
  });

  // Chuva fina: cada gota é um risco curto
  const rain = new Float32Array(DROPS * 6);
  const placeDrop = (i: number, y: number) => {
    const x = (Math.random() - 0.5) * 2.6;
    const length = 0.015 + Math.random() * 0.025;
    rain.set([x, y, 2, x + length * 0.15, y + length, 2], i * 6);
  };
  for (let i = 0; i < DROPS; i++) placeDrop(i, Math.random() - 0.5);
  const rainGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rain, 3));
  const drops = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xc4d0c8, transparent: true, opacity: 0.16, depthTest: false }));
  drops.frustumCulled = false;
  scene.add(drops);

  let aspect = 1;
  let time = 0;
  let nextFlash = 3;
  let flash = 0;

  return {
    render(renderer: THREE.WebGLRenderer) {
      renderer.render(scene, camera);
    },
    resize(value: number) {
      aspect = value;
      camera.left = -aspect / 2;
      camera.right = aspect / 2;
      camera.updateProjectionMatrix();
    },
    update(dt: number) {
      time += dt;

      // A foto preenche a tela e se aproxima bem devagar; em pé, centraliza a cabana
      const zoom = Math.max(1, aspect / PHOTO_ASPECT) * (1.04 + Math.sin(time * 0.08) * 0.03);
      const room = Math.max(0, (PHOTO_ASPECT * zoom - aspect) / 2);
      picture.scale.set(zoom, zoom, 1);
      picture.position.x = THREE.MathUtils.clamp((0.5 - CABIN_X) * PHOTO_ASPECT * zoom, -room, room);

      // Em tela muito larga, sobe a foto para mostrar a base da cabana e a trilha
      picture.position.y = ((zoom - 1) / 2) * 0.85;

      for (let i = 0; i < DROPS; i++) {
        rain[i * 6 + 1] -= 1.3 * dt;
        rain[i * 6 + 4] -= 1.3 * dt;
        if (rain[i * 6 + 1] < -0.55) placeDrop(i, 0.5 + Math.random() * 0.1);
      }
      rainGeometry.attributes.position.needsUpdate = true;

      for (const { s, speed } of mist) {
        s.position.x += speed * dt;
        if (s.position.x > 1.3) s.position.x = -1.3;
      }

      const flicker = Math.sin(time * 9) * 0.05 + Math.sin(time * 23) * 0.03;
      for (const glow of lights) glow.material.opacity = 0.28 + flicker;

      if (time > nextFlash) {
        nextFlash = time + 6 + Math.random() * 8;
        flash = 1;
        onLightning();
      }
      flash = Math.max(0, flash - dt * 2.2);
      const strength = flash * (0.6 + 0.4 * Math.sin(flash * 30)); // pisca
      // 1.25 clareia um pouco a foto; o relâmpago multiplica por cima
      path.material.color.setScalar(1 + strength * 2);
      background.color.setRGB(1.25 + strength * 2.2, 1.25 + strength * 2.4, 1.25 + strength * 2.8);
    },
  };
}
