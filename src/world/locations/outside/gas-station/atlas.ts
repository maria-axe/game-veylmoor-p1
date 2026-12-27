import * as THREE from 'three';
import { board, paint } from '../paint';

/** A piece of a picture: from left, bottom to right, top, as shares of it. */
export type Region = [number, number, number, number];

/** Gives a shape laid out from 0 to 1 the piece of a picture it is to show. */
export function show<T extends THREE.BufferGeometry>(shape: T, [u0, v0, u1, v1]: Region) {
  const { uv } = shape.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return shape;
}

const region = (size: number, x: number, y: number, w: number, h: number): Region => [x / size, 1 - (y + h) / size, (x + w) / size, 1 - y / size];

/** Invented makers: name, what it is, ground and ink. */
const PACKETS = [
  ['CRUNKLE', 'SEA SALT', '#c8901a', '#5a1408'],
  ['CRUNKLE', 'SOUR CREAM', '#1f6a46', '#f4ecd0'],
  ['SALTMARK', 'PRETZELS', '#173a6a', '#f2e6c4'],
  ['KOVA', 'HOT CHILI', '#8c1a14', '#ffd86a'],
  ['PINEBAR', 'OAT & HONEY', '#d8c9a0', '#4a2a10'],
  ['BRIXO', 'DARK COCOA', '#3a1c10', '#e8c078'],
  ['FERNWAY', 'TRAIL MIX', '#4a5a24', '#f0e8c8'],
  ['VELLA', 'BUTTER COOKIES', '#2a2462', '#f0d890'],
  ['LUMEN', 'CRACKERS', '#b8461a', '#fff0d0'],
  ['AMBERLY', 'TOMATO SOUP', '#a81e18', '#f4f0e0'],
  ['HOPWELL', 'BAKED BEANS', '#2a5060', '#f4e8b8'],
  ['QUILLO', 'FRUIT CHEWS', '#7a1e6a', '#ffe0f0'],
  ['NORVIK', 'INSTANT NOODLES', '#e0d4b0', '#9a1c14'],
  ['OAKMERE', 'GRANOLA', '#7a5a2a', '#fff4d8'],
  ['SUNDRIFT', 'MINT GUM', '#d8ece8', '#105a50'],
  ['TIDEWELL', 'TUNA', '#14466a', '#e8f4f8'],
];
const DRINKS = [
  ['GLACIA', '#d8ecf8', '#10508a'],
  ['FIZZA COLA', '#8a1410', '#fff0e0'],
  ['BERRIX', '#4a1450', '#ffd0f0'],
  ['ORCHARD', '#e08a10', '#3a1c04'],
  ['KVOLT', '#101210', '#b8ff30'],
  ['SENCHA', '#2a5a30', '#e8f8d0'],
  ['MOKA ICE', '#3a2416', '#f0d8b0'],
  ['CITRA', '#d8d020', '#184a10'],
];
const POSTERS = [
  ['HOT\nCOFFEE\n$2.50', '#4a2410'],
  ['ICE COLD\nDRINKS', '#10406a'],
  ['SNACKS\n2 FOR 1', '#6a1010'],
  ['ATM\nINSIDE', '#12351f'],
];

/** The labels of all that is for sale, drawn once. */
export function createLabels() {
  const texture = paint(1024, 1024, (draw) => {
    draw.textAlign = 'center';
    draw.textBaseline = 'middle';
    const fit = (text: string, x: number, y: number, size: number, wide: number, font = 'Arial, sans-serif') => {
      draw.font = `bold ${size}px ${font}`;
      draw.fillText(text, x, y, wide);
    };
    PACKETS.forEach(([brand, what, ground, ink], i) => {
      const [x, y] = [(i % 8) * 128, Math.floor(i / 8) * 160];
      draw.fillStyle = ground;
      draw.fillRect(x, y, 128, 160);
      // what is inside, heaped under the name
      for (let k = 0; k < 14; k++) {
        draw.fillStyle = `hsla(${28 + ((i * 47 + k * 13) % 30)}, 70%, ${42 + ((k * 7) % 28)}%, 0.9)`;
        draw.beginPath();
        draw.ellipse(x + 24 + ((k * 37) % 82), y + 100 + ((k * 23) % 34), 15, 9, k, 0, 7);
        draw.fill();
      }
      draw.fillStyle = ink;
      draw.fillRect(x + 8, y + 14, 112, 3);
      fit(brand, x + 64, y + 38, 30, 116, '"Arial Narrow", Impact, sans-serif');
      fit(what, x + 64, y + 64, 15, 112);
      draw.fillRect(x + 8, y + 78, 112, 3);
      fit('NET WT 7 OZ', x + 64, y + 148, 10, 80);
    });
    DRINKS.forEach(([brand, ground, ink], i) => {
      const x = i * 128;
      draw.fillStyle = ground;
      draw.fillRect(x, 320, 128, 64);
      draw.fillStyle = ink;
      draw.fillRect(x, 326, 128, 3);
      draw.fillRect(x, 375, 128, 3);
      fit(brand, x + 64, 350, 25, 110, '"Arial Narrow", Impact, sans-serif');
      fit('20 FL OZ', x + 64, 368, 9, 60);
    });
    // price tickets along the edge of a shelf
    draw.fillStyle = '#e8e6dc';
    draw.fillRect(0, 384, 1024, 40);
    for (let x = 6, i = 0; x < 1020; x += 86, i++) {
      draw.fillStyle = i % 4 === 2 ? '#e8c020' : '#ffffff';
      draw.fillRect(x, 388, 74, 32);
      draw.fillStyle = '#181818';
      fit(`$${1 + ((i * 7) % 5)}.${(i * 3) % 10}9`, x + 37, 401, 21, 70);
      for (let k = 0; k < 22; k++) draw.fillRect(x + 8 + k * 2.6, 412, (k * 5) % 3 ? 1 : 2, 7);
    }
  });
  return {
    material: new THREE.MeshStandardMaterial({ map: texture, roughness: 0.42, vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.1 }),
    packets: PACKETS.map((_, i) => region(1024, (i % 8) * 128, Math.floor(i / 8) * 160, 128, 160)),
    drinks: DRINKS.map((_, i) => region(1024, i * 128, 320, 128, 64)),
    prices: region(1024, 0, 384, 1024, 40),
  };
}

/** Every sign, poster and screen of the station, lit from within, in one picture. */
export function createSigns(name: string) {
  const layout = {
    mart: [0, 0, 1024, 88],
    fuel: [0, 88, 896, 64],
    one: [896, 88, 64, 64],
    two: [960, 88, 64, 64],
    open: [0, 152, 384, 80],
    pay: [384, 152, 352, 80],
    snacks: [736, 152, 192, 80],
    cold: [0, 232, 384, 64],
    grab: [384, 232, 384, 64],
    coffee: [0, 296, 384, 64],
    ice: [384, 296, 384, 64],
    magazines: [0, 360, 384, 64],
    poster0: [0, 424, 208, 256],
    poster1: [208, 424, 208, 256],
    poster2: [416, 424, 208, 256],
    poster3: [624, 424, 208, 256],
    screen: [832, 424, 128, 192],
    prices: [0, 680, 294, 344],
    logo: [300, 680, 320, 256],
  } as const;
  type Sign = keyof typeof layout;
  const texture = paint(1024, 1024, (draw) => {
    const place = (sign: Sign, picture: THREE.Texture) => {
      const [x, y, w, h] = layout[sign];
      draw.drawImage(picture.image as HTMLCanvasElement, x, y, w, h);
      picture.dispose();
    };
    const say = (sign: Sign, text: string, ground: string, ink: string, border = ink) => place(sign, board(text, layout[sign][2], layout[sign][3], ground, ink, border));
    say('mart', `${name}  MART`, '#f2f2ee', '#a8140e', '#f2f2ee');
    say('fuel', `${name}  FUEL`, '#f2f2ee', '#a8140e', '#f2f2ee');
    say('one', '1', '#a8140e', '#ffffff');
    say('two', '2', '#a8140e', '#ffffff');
    say('open', 'OPEN 24H', '#101418', '#3dffd0');
    say('pay', 'PAY HERE', '#a8140e', '#ffffff');
    say('snacks', 'SNACKS', '#a8140e', '#ffffff');
    say('cold', 'COLD DRINKS', '#10406a', '#ffffff');
    say('grab', 'GRAB & GO', '#f0b414', '#1a1205');
    say('coffee', 'FRESH COFFEE', '#2c1a0e', '#ffdfaa');
    say('ice', 'ICE CREAM', '#e8f4fa', '#14508a');
    say('magazines', 'MAGAZINES', '#1c2226', '#e8e8e0');
    POSTERS.forEach(([text, ground], i) => say(`poster${i}` as Sign, text, ground, '#fff2d8'));
    say('screen', 'PAY INSIDE\nTHEN PUMP\nREGULAR\n3.19', '#0c1612', '#7dffb0', '#0c1612');
    say('prices', 'REGULAR  3.19\nPLUS  3.49\nDIESEL  3.89\nSHOP  24H', '#101418', '#ffe9a0', '#c4241c');
    say('logo', `${name}\nFUEL`, '#c4241c', '#ffffff');
  });
  const regions = Object.fromEntries(Object.entries(layout).map(([sign, [x, y, w, h]]) => [sign, region(1024, x, y, w, h)])) as Record<Sign, Region>;
  return { material: new THREE.MeshStandardMaterial({ map: texture, roughness: 0.4, vertexColors: true, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.85, color: 0x404040 }), ...regions };
}
