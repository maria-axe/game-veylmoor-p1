import { soundOut } from './street-sounds';

/** The fire in the hearth, made here: a low breathing roar, small cracks and now and then a pop. */
function createFire(context: AudioContext) {
  // long enough that the ear does not catch it coming round
  const sound = context.createBuffer(1, context.sampleRate * 17, context.sampleRate);
  const data = sound.getChannelData(0);
  const rate = context.sampleRate;
  let low = 0;
  for (let i = 0; i < data.length; i++) {
    low = low * 0.985 + (Math.random() * 2 - 1) * 0.015;
    data[i] = low * (0.55 + 0.25 * Math.sin((i / data.length) * Math.PI * 2 * 11));
  }
  /** A burst of noise dying away fast: the shorter it is, the drier it sounds. */
  const crack = (from: number, seconds: number, loud: number, dull: number) => {
    let last = 0;
    for (let i = 0; i < seconds * rate && from + i < data.length; i++) {
      last += (Math.random() * 2 - 1 - last) * dull;
      data[from + i] += last * loud * Math.exp((-6 * i) / (seconds * rate));
    }
  };
  // they come in little flurries, as wood splits
  for (let at = 0; at < data.length; at += Math.floor(rate * (0.03 + Math.random() ** 2 * 0.5))) {
    const many = 1 + Math.floor(Math.random() ** 3 * 6);
    for (let i = 0; i < many; i++) crack(at + Math.floor(Math.random() * rate * 0.09), 0.002 + Math.random() * 0.01, 0.08 + Math.random() ** 3 * 0.5, 0.8);
    if (Math.random() < 0.05) crack(at, 0.05, 0.7, 0.25);
  }
  return sound;
}

let level: GainNode | null = null;

/** loud: 1 beside the hearth, 0 out of its hearing. Call every frame. */
export function hearFire(loud: number) {
  const out = soundOut();
  if (!out) return;
  const { context } = out;
  if (!level) {
    if (!loud) return;
    level = context.createGain();
    level.gain.value = 0;
    level.connect(out.out);
    const source = context.createBufferSource();
    source.buffer = createFire(context);
    source.loop = true;
    source.connect(level);
    source.start();
  }
  level.gain.setTargetAtTime(loud * 0.9, context.currentTime, 0.25);
}

/** A burst of filtered noise, delay seconds from now. */
function burst(delay: number, seconds: number, loud: number, type: BiquadFilterType, frequency: number, rise = 0.004) {
  const out = soundOut();
  if (!out) return;
  const { context } = out;
  const sound = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
  const data = sound.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = sound;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  const gain = context.createGain();
  const at = context.currentTime + delay;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(filter).connect(gain).connect(out.out);
  source.start(at);
}

/** Wood against wood: a dull knock and the bark scraping. */
export function dropLog(loud: number, delay = 0) {
  burst(delay, 0.13, loud * 0.9, 'lowpass', 320 + Math.random() * 90);
  burst(delay + 0.01, 0.05, loud * 0.35, 'bandpass', 900 + Math.random() * 400);
  burst(delay + 0.05, 0.16, loud * 0.12, 'bandpass', 2200, 0.03);
}

/** The scratch of a match and its head flaring up. */
export function strikeMatch() {
  burst(0, 0.32, 0.3, 'bandpass', 3800, 0.12);
  burst(0.28, 0.9, 0.35, 'bandpass', 1300, 0.05);
}
