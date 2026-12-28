/**
 * Blood on the letters of a word. It wells up and soaks part of a letter, and drops run from there by fits and starts,
 * leave a thin film behind them, fuller at its rims, and hang below the edge. It is kept as a height for every pixel:
 * the light that goes through it is soaked up by the thickness, clear red where it is thin and nearly black where it
 * hangs, and its wet surface mirrors the lamp by the door and the night. The planks of the buttons are painted alike.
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

const smooth = (low: number, high: number, v: number) => {
  const t = clamp((v - low) / (high - low));
  return t * t * (3 - 2 * t);
};
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
/** How strongly it soaks up red, green and blue, and the colour it has of its own, for a height of 1: a hanging drop. */
const SOAKS = [4.2, 30, 32];
const OWN = [0.125, 0.0024, 0.0022];
/** The light that comes off the letters, and off the dark behind them. */
const LETTER = [0.5, 0.45, 0.38];
const DARK = [0.006, 0.005, 0.006];
/** How finely heights and light are told apart in the tables below. */
const LEVELS = 512;

/** The colour, before what it mirrors, for each height up to 1.5 over something of that colour. */
const through = (under: number[]) => Float32Array.from({ length: LEVELS * 3 }, (_, i) => {
  const high = (Math.floor(i / 3) / LEVELS) * 1.5;
  const c = i % 3;
  const own = (1 - Math.exp(-7 * high)) * Math.exp(-3.1 * high) + 0.05 * clamp((high - 0.5) * 2);
  return under[c] * 0.9 * Math.exp(-SOAKS[c] * high) + OWN[c] * own;
});
/** From light to what the screen is given. */
const SCREEN = Uint8Array.from({ length: LEVELS * 4 }, (_, i) => 255 * (i / (LEVELS * 4 - 1)) ** (1 / 2.2));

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

const onLetter = through(LETTER);
const onDark = through(DARK);
/** The colours of what it mirrors. */
const LAMP = [1, 0.82, 0.62];
const NIGHT = [0.55, 0.7, 1];

/** Goes from 0 to 1 and back over a sheet, without a jump. */
const patch = (x: number, y: number, seed: number) => {
  const row = Math.floor(y);
  const t = y - row;
  const [above, below] = [wander(x, seed + row * 57.3), wander(x, seed + (row + 1) * 57.3)];
  return above + (below - above) * t * t * (3 - 2 * t);
};

/** Each letter by itself, for createBlood. */
export function splitLetters(word: HTMLElement) {
  const letters = document.createElement('span');
  letters.className = 'letters';
  letters.ariaHidden = 'true';
  letters.append(...[...word.textContent!].map((text) => Object.assign(document.createElement('span'), { textContent: text })));
  word.setAttribute('aria-label', word.textContent!);
  word.replaceChildren(letters);
  return [...letters.children] as HTMLElement[];
}

export function createBlood(title: HTMLElement, letters: HTMLElement[]) {
  const canvas = document.createElement('canvas');
  canvas.className = 'blood';
  title.append(canvas);
  const pen = canvas.getContext('2d')!;
  let em = 0;
  let width = 0;
  let height = 0;
  let trail = new Float32Array();
  /** Where the letters are: 1 inside. */
  let ink = new Uint8Array();
  /** What wells up on the letters: how high it gets there, and after how many seconds. */
  let stain = new Float32Array();
  let stainAt = new Float32Array();
  let image: ImageData;
  let drops: Drop[] = [];
  /** Where it wells up, and between which moments. */
  let soaked: { box: number[]; from: number; until: number }[] = [];
  let time = 0;

  function findLetters(scale: number, size: number) {
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    const print = sheet.getContext('2d', { willReadFrequently: true })!;
    print.font = `${size * scale}px ${getComputedStyle(title).fontFamily}`;
    print.fontKerning = 'none';
    for (const letter of letters) {
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = print.measureText('M');
      const top = letter.offsetTop * scale + (letter.offsetHeight * scale - up - down) / 2;
      // drawn as capitals, whatever the page says
      print.fillText(letter.textContent!.toUpperCase(), letter.offsetLeft * scale + SIDE * em, top + up);
    }
    const pixels = print.getImageData(0, 0, width, height).data;
    ink = Uint8Array.from({ length: width * height }, (_, i) => Number(pixels[i * 4 + 3] > 128));
  }

  /** Picks where it wells up: high on the strokes that go down a long way. */
  function placeDrops(scale: number) {
    drops = [];
    const isInk = (x: number, y: number) => ink[Math.round(y) * width + Math.round(x)] === 1;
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
          radius: isLong ? 0.021 + hash(seed) * 0.011 : 0.01 + hash(seed) * 0.011,
          end: Math.min((y + run) / em + beyond, height / em - 0.08),
          late: hash(seed + 1) * 2.2 + (isLong ? 0 : 0.8),
          speed: isLong ? 0.42 : 0.26,
          seed: seed * 13,
        });
        taken.push(x);
        soak(x, y + em * 0.02, em * (isLong ? 0.15 : 0.085) * (0.8 + hash(seed + 6) * 0.5), drops.at(-1)!.late, seed);
      }
    });
  }

  /** Blood that has come out over a part of a letter, with a ragged edge and a few specks about it. */
  function soak(x: number, y: number, radius: number, late: number, seed: number) {
    const reach = Math.ceil(radius * 2.6);
    const cell = radius * 0.42;
    for (let py = Math.max(1, Math.floor(y - reach)); py <= Math.min(height - 2, y + reach); py++) {
      for (let px = Math.max(1, Math.floor(x - reach)); px <= Math.min(width - 2, x + reach); px++) {
        const i = py * width + px;
        if (!ink[i]) continue;
        const [dx, dy] = [(px - x) / radius, (py - y) / radius];
        const rough = patch(px / cell, py / cell, seed) * 0.62 + patch(px / cell * 2.7, py / cell * 2.7, seed + 5) * 0.38;
        const fine = patch(px / cell * 6, py / cell * 6, seed + 11);
        // it goes further down than up
        const far = Math.hypot(dx, dy < 0 ? dy * 1.25 : dy * 0.72) + (rough - 0.5) * 1.5;
        const inside = 1 - far;
        const speck = far < 2.2 && fine > 0.8 + 0.07 * far ? (fine - 0.8) * 2.4 : 0;
        const high = inside > 0 ? smooth(0, 0.3, inside) * (0.13 + 0.62 * rough * rough + 0.14 * smooth(0.35, 0.1, inside)) : speck;
        if (high <= 0 || high <= stain[i]) continue;
        stain[i] = high;
        stainAt[i] = Math.max(0.02, late - 0.5 + clamp(far, 0, 2) * 1.5);
      }
    }
    soaked.push({ box: [x - reach, y - reach, x + reach, y + reach], from: late - 0.5, until: late + 2.8 });
  }

  function lay() {
    const size = parseFloat(getComputedStyle(title).fontSize);
    const wide = title.offsetWidth + 2 * SIDE * size;
    // finer than a plain screen, for smooth edges
    const scale = Math.min(Math.max(devicePixelRatio, 1.6), MAX_WIDTH / wide);
    em = size * scale;
    width = canvas.width = Math.round(wide * scale);
    height = canvas.height = Math.round((title.offsetHeight + BELOW * size) * scale);
    canvas.style.width = `${wide}px`;
    canvas.style.left = `${-SIDE * size}px`;
    trail = new Float32Array(width * height);
    image = pen.createImageData(width, height);
    time = 0;
    stain = new Float32Array(width * height);
    stainAt = new Float32Array(width * height);
    soaked = [];
    findLetters(scale, size);
    placeDrops(scale);
  }

  /** How high a hanging drop stands, in pixels. */
  const most = () => em * 0.034;

  /** The way down of a drop is not quite straight. */
  const bend = (drop: Drop, y: number) => drop.x + (wander(y * 3.2, drop.seed) - 0.5) * 0.034 + (wander(y * 11, drop.seed + 40) - 0.5) * 0.007;

  /** Leaves a line of the film a drop draws behind it: flat, and a little fuller at its rims. */
  function wet(x: number, y: number, radius: number, fresh: number) {
    const row = Math.round(y);
    if (row < 1 || row > height - 2) return;
    for (let px = Math.max(1, Math.floor(x - radius)); px <= Math.min(width - 2, Math.ceil(x + radius)); px++) {
      const off = Math.abs(px - x) / radius;
      if (off >= 1) continue;
      const i = row * width + px;
      trail[i] = Math.max(trail[i], Math.sqrt(1 - off ** 4) * (0.17 + 0.15 * off ** 3) * fresh * most());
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
      const swell = 0.42 + 0.62 * wander(y * 7, drop.seed + 70);
      wet(bend(drop, y) * em, y * em, Math.max(0.8, drop.radius * swell * em), 0.75 + 0.8 * wander(y * 9, drop.seed + 23));
    }
    drop.y = to;
  }

  /** The bead at the lower end, fuller than the trail; it stretches as it runs. */
  function beadAt(px: number, py: number, beads: { x: number; y: number; r: number }[]) {
    let high = 0;
    for (const { x, y, r } of beads) {
      const dy = py - y;
      const far = ((px - x) / r) ** 2 + (dy / (dy < 0 ? r * 4.4 : r * 1.15)) ** 2;
      if (far < 1) high = Math.max(high, Math.sqrt(1 - far) * Math.min(r * 1.15, most()));
    }
    return high;
  }

  /** Lights the pixels about each drop, or all of them. */
  function draw(isWhole: boolean) {
    const beads = drops
      .filter((drop) => time > drop.late)
      .map((drop) => ({ x: bend(drop, drop.y) * em, y: drop.y * em, r: Math.max(1.1, drop.radius * em * 1.12 * smooth(0, 1.2, time - drop.late)) }));
    const boxes = isWhole
      ? [[1, 1, width - 2, height - 2]]
      : [...beads.map(({ x, y, r }) => [x - r * 2, y - r * 6 - em * 0.03, x + r * 2, y + r * 2]), ...soaked.filter(({ from, until }) => time > from && time < until).map(({ box }) => box)];
    const tall = most();
    for (const box of boxes) {
      const [x0, y0] = [Math.max(1, Math.floor(box[0])), Math.max(1, Math.floor(box[1]))];
      const [x1, y1] = [Math.min(width - 2, Math.ceil(box[2])), Math.min(height - 2, Math.ceil(box[3]))];
      if (x1 < x0 || y1 < y0) continue;
      const near = beads.filter(({ x, y, r }) => x + r * 2 > x0 && x - r * 2 < x1 && y + r * 2 > y0 && y - r * 5 < y1);
      const at = (px: number, py: number) => {
        const i = py * width + px;
        const rises = stain[i] && time > stainAt[i] ? stain[i] * tall * smooth(0, 0.7, time - stainAt[i]) : 0;
        return Math.max(trail[i], rises, near.length ? beadAt(px, py, near) : 0);
      };
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const here = at(px, py);
          const o = (py * width + px) * 4;
          if (here <= 0) {
            image.data[o + 3] = 0;
            continue;
          }
          // the slope tells which way the surface faces
          const [sx, sy] = [(at(px - 1, py) - at(px + 1, py)) * 0.55, (at(px, py - 1) - at(px, py + 1)) * 0.55];
          const length = Math.hypot(sx, sy, 1);
          const [nx, ny, nz] = [sx / length, sy / length, 1 / length];
          const high = here / tall;
          // the lamp stands to the right, small and warm; the night above is wide and cold
          const isWet = smooth(0.05, 0.22, high);
          const toLamp = clamp(nx * 0.432 - ny * 0.349 + nz * 0.831);
          const lamp = (toLamp ** 220 * 0.75 + toLamp ** 26 * 0.05) * isWet;
          const night = (clamp(nx * -0.384 - ny * 0.512 + nz * 0.768) ** 60 * 0.035 + 0.02 * (1 - nz) ** 2) * isWet;
          const under = ink[py * width + px] ? onLetter : onDark;
          const level = Math.min(LEVELS - 1, Math.floor((high / 1.5) * LEVELS)) * 3;
          for (let c = 0; c < 3; c++) image.data[o + c] = SCREEN[Math.floor(clamp(under[level + c] + lamp * LAMP[c] + night * NIGHT[c]) * (LEVELS * 4 - 1))];
          image.data[o + 3] = 255 * smooth(0, 0.12, high);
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

  if (canvas.offsetParent) lay();
  addEventListener('resize', () => {
    // out of sight there is nothing to measure
    if (!canvas.offsetParent) return;
    const reached = time;
    lay();
    runTo(reached);
    draw(true);
  });

  return {
    /** All that will have run, at once; the word must be in sight. */
    fill() {
      lay();
      runTo(LASTS);
      draw(true);
    },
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
