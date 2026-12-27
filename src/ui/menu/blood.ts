/**
 * Blood running down the letters of the name. Each drop goes down the face of a letter by fits and starts,
 * leaves a wet trail behind it and hangs below the edge. It is kept as a height for every pixel and lit
 * from the side of the lamp by the door, so that it shines and darkens where it is thick.
 */

/** All measures are in heights of a letter (em), and in seconds. */
interface Drop {
  x: number;
  y: number;
  /** Half the width of its trail. */
  radius: number;
  /** How far down it gets. */
  end: number;
  late: number;
  speed: number;
  seed: number;
}

/** Room about the letters for what hangs from them. */
const SIDE = 0.2;
const BELOW = 1.35;
const PER_LETTER = 3;
const STEP = 1 / 60;
/** After this long every drop has stopped. */
const LASTS = 14;
/** Beyond this width it is drawn coarser than the screen, which nobody can tell. */
const MAX_WIDTH = 1500;

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const smooth = (low: number, high: number, v: number) => {
  const t = clamp((v - low) / (high - low));
  return t * t * (3 - 2 * t);
};
const hash = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};
/** Wanders from 0 to 1 without a jump. */
const wander = (at: number, seed: number) => {
  const whole = Math.floor(at);
  const t = at - whole;
  return hash(whole + seed) + (hash(whole + 1 + seed) - hash(whole + seed)) * t * t * (3 - 2 * t);
};

export function createBlood(title: HTMLElement, letters: HTMLElement[]) {
  const canvas = document.createElement('canvas');
  canvas.className = 'blood';
  title.append(canvas);
  const pen = canvas.getContext('2d')!;
  let em = 0;
  let width = 0;
  let height = 0;
  let trail = new Float32Array();
  let image: ImageData;
  let drops: Drop[] = [];
  let time = 0;

  /** Where the letters are, as pixels of the canvas: 1 inside. */
  function findLetters(scale: number, size: number) {
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    const ink = sheet.getContext('2d', { willReadFrequently: true })!;
    ink.font = `${size * scale}px ${getComputedStyle(title).fontFamily}`;
    ink.fontKerning = 'none';
    for (const letter of letters) {
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ink.measureText('M');
      const top = letter.offsetTop * scale + (letter.offsetHeight * scale - up - down) / 2;
      ink.fillText(letter.textContent!, letter.offsetLeft * scale + SIDE * em, top + up);
    }
    const pixels = ink.getImageData(0, 0, width, height).data;
    return (x: number, y: number) => pixels[(Math.round(y) * width + Math.round(x)) * 4 + 3] > 128;
  }

  /** Picks where it wells up: high on the strokes that go down a long way. */
  function placeDrops(isInk: (x: number, y: number) => boolean, scale: number) {
    drops = [];
    letters.forEach((letter, i) => {
      const from = letter.offsetLeft * scale + SIDE * em;
      const across = em * 0.82;
      const top = letter.offsetTop * scale;
      const places: { x: number; y: number; run: number }[] = [];
      for (let n = 0; n < 60; n++) {
        const x = from + hash(i * 97 + n * 3.1) * across;
        let y = top;
        while (y < top + em * 1.1 && !isInk(x, y)) y++;
        // not always at the very edge
        y += hash(i * 31 + n * 7.7) * em * 0.16;
        let run = 0;
        while (y + run < height - 1 && isInk(x, y + run)) run++;
        if (run > em * 0.07) places.push({ x, y, run });
      }
      places.sort((a, b) => b.run - a.run);
      const taken: number[] = [];
      for (const { x, y, run } of places) {
        if (taken.length === PER_LETTER) break;
        if (taken.some((other) => Math.abs(other - x) < em * 0.13)) continue;
        const seed = i * 17.3 + taken.length * 5.9;
        // one in each letter runs off it; the others mostly dry up on the way
        const isLong = taken.length === (i * 2) % PER_LETTER;
        const beyond = isLong ? 0.3 + hash(seed + 2) * 0.75 : -0.25 + hash(seed + 2) * 0.35;
        drops.push({
          x: x / em,
          y: y / em,
          radius: isLong ? 0.02 + hash(seed) * 0.012 : 0.011 + hash(seed) * 0.011,
          end: Math.min((y + run) / em + beyond, height / em - 0.08),
          late: hash(seed + 1) * 2.2 + (isLong ? 0 : 0.8),
          speed: isLong ? 0.42 : 0.26,
          seed: seed * 13,
        });
        taken.push(x);
      }
    });
  }

  function lay() {
    const size = parseFloat(getComputedStyle(title).fontSize);
    const wide = title.offsetWidth + 2 * SIDE * size;
    const scale = Math.min(devicePixelRatio, MAX_WIDTH / wide);
    em = size * scale;
    width = canvas.width = Math.round(wide * scale);
    height = canvas.height = Math.round((title.offsetHeight + BELOW * size) * scale);
    canvas.style.width = `${wide}px`;
    canvas.style.left = `${-SIDE * size}px`;
    trail = new Float32Array(width * height);
    image = pen.createImageData(width, height);
    time = 0;
    placeDrops(findLetters(scale, size), scale);
  }

  /** The way down of a drop is not quite straight. */
  const bend = (drop: Drop, y: number) => drop.x + (wander(y * 3.2, drop.seed) - 0.5) * 0.034 + (wander(y * 11, drop.seed + 40) - 0.5) * 0.007;

  /** Leaves a wet spot of the trail, as round as a bead lying on the wall. */
  function wet(x: number, y: number, radius: number, thick: number) {
    const reach = Math.ceil(radius);
    for (let py = Math.max(1, Math.floor(y - reach)); py <= Math.min(height - 2, y + reach); py++) {
      for (let px = Math.max(1, Math.floor(x - reach)); px <= Math.min(width - 2, x + reach); px++) {
        const far = ((px - x) ** 2 + (py - y) ** 2) / radius ** 2;
        if (far >= 1) continue;
        const i = py * width + px;
        trail[i] = Math.max(trail[i], Math.sqrt(1 - far) * radius * thick);
      }
    }
  }

  function advance(drop: Drop) {
    const since = time - drop.late;
    if (since < 0 || drop.y >= drop.end) return;
    // it swells before it lets go, sticks, slips, and tires towards the end
    const slips = 0.1 + 1.9 * wander(since * 2.6, drop.seed + 9) ** 2.2;
    const left = clamp((drop.end - drop.y) / 0.45, 0.05);
    const down = drop.speed * slips * left * smooth(0, 0.9, since) * STEP;
    const to = drop.y + down;
    for (let y = drop.y; y <= to; y += 0.5 / em) {
      const swell = 0.62 + 0.5 * wander(y * 7, drop.seed + 70);
      wet(bend(drop, y) * em, y * em, Math.max(0.8, drop.radius * swell * em), 0.62);
    }
    drop.y = to;
  }

  /** The bead at the lower end, fuller than the trail; it stretches as it runs. */
  function beadAt(px: number, py: number, beads: { x: number; y: number; r: number }[]) {
    let high = 0;
    for (const { x, y, r } of beads) {
      const dy = py - y;
      const far = ((px - x) / r) ** 2 + (dy / (dy < 0 ? r * 3.2 : r * 1.15)) ** 2;
      if (far < 1) high = Math.max(high, Math.sqrt(1 - far) * r * 1.15);
    }
    return high;
  }

  /** Lights the pixels about each drop, or all of them. */
  function draw(isWhole: boolean) {
    const beads = drops
      .filter((drop) => time > drop.late)
      .map((drop) => ({ x: bend(drop, drop.y) * em, y: drop.y * em, r: Math.max(1.1, drop.radius * em * 1.28 * smooth(0, 1.2, time - drop.late)) }));
    const boxes = isWhole ? [[1, 1, width - 2, height - 2]] : beads.map(({ x, y, r }) => [x - r * 2, y - r * 6 - em * 0.03, x + r * 2, y + r * 2]);
    const most = em * 0.034;
    for (const box of boxes) {
      const [x0, y0] = [Math.max(1, Math.floor(box[0])), Math.max(1, Math.floor(box[1]))];
      const [x1, y1] = [Math.min(width - 2, Math.ceil(box[2])), Math.min(height - 2, Math.ceil(box[3]))];
      if (x1 < x0 || y1 < y0) continue;
      const near = beads.filter(({ x, y, r }) => x + r * 2 > x0 && x - r * 2 < x1 && y + r * 2 > y0 && y - r * 5 < y1);
      const at = (px: number, py: number) => Math.max(trail[py * width + px], near.length ? beadAt(px, py, near) : 0);
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const here = at(px, py);
          const o = (py * width + px) * 4;
          if (here <= 0) {
            image.data[o + 3] = 0;
            continue;
          }
          // the slope tells which way the surface faces
          const [sx, sy] = [(at(px - 1, py) - at(px + 1, py)) * 0.5, (at(px, py - 1) - at(px, py + 1)) * 0.5];
          const length = Math.hypot(sx, sy, 1);
          const [nx, ny, nz] = [sx / length, sy / length, 1 / length];
          // the lamp stands low on the right, the moon above
          const lit = clamp(nx * 0.52 + ny * -0.42 + nz * 0.74);
          const shine = clamp(nx * 0.3 + ny * -0.3 + nz * 0.906) ** 70 * 0.62 + clamp(nx * -0.42 + ny * -0.35 + nz * 0.84) ** 40 * 0.12;
          const thick = clamp(here / most);
          const tone = (0.42 + 0.7 * lit) * (1 - 0.62 * thick);
          image.data[o] = 142 * tone + 235 * shine;
          image.data[o + 1] = 9 * tone + 190 * shine;
          image.data[o + 2] = 8 * tone + 170 * shine;
          image.data[o + 3] = 255 * smooth(0, 1.1, here) * (0.86 + 0.14 * thick);
        }
      }
      pen.putImageData(image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
  }

  function runTo(seconds: number) {
    const until = Math.min(seconds, LASTS);
    while (time + STEP <= until) {
      time += STEP;
      drops.forEach(advance);
    }
  }

  lay();
  addEventListener('resize', () => {
    const reached = time;
    lay();
    runTo(reached);
    draw(true);
  });

  return {
    /** Lets it run; since: tells how many seconds ago it began, below zero before that. Resolves when all has stopped. */
    run: (since: () => number) => new Promise<void>((done) => {
      let isFirst = true;
      const next = () => {
        if (!canvas.offsetParent) return done();
        const seconds = since();
        if (seconds > 0) {
          // held up for long, it catches up at once
          const jumps = seconds - time > 0.4;
          runTo(seconds);
          draw(isFirst || jumps);
          isFirst = false;
        }
        if (time < LASTS - STEP * 2) requestAnimationFrame(next);
        else done();
      };
      requestAnimationFrame(next);
    }),
  };
}
