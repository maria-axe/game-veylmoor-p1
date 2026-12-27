import { soundOut } from './street-sounds';
import { isSpeaking } from './voice';

/**
 * What is heard only inside: the fridges of the city shop and the old wood of the station in the woods. Both
 * are made here, and go straight out: no wall stands between them and her.
 */

/** Seconds of hum before it comes round again, its level beside the fridges, and samples a second: all of it is low. */
const [LOOP, HUM, RATE] = [4, 0.025, 8000];
/** Metres within which the fridges are as loud as they get. */
const BESIDE = 1.2;
/** What a motor on 60 Hz sounds: [Hz, share]. Each makes whole turns in LOOP; the near pairs beat. */
const PARTIALS = [[60, 0.5], [120, 1], [120.75, 0.45], [180, 0.35], [240, 0.5], [241.25, 0.2], [360, 0.22], [480, 0.12], [720, 0.04]];
/** Loudness of a creak over its length, and the seconds from one to the next. */
const [CREAK, SOONEST, LATEST] = [0.016, 12, 35];

/** The compressor and its fan, as one loop with no seam. */
export function makeHum(rate = RATE) {
  const data = new Float32Array(LOOP * rate);
  // how far a filter gets towards a new sample, to pass below that many Hz
  const passes = (hertz: number) => 1 - Math.exp((-2 * Math.PI * hertz) / rate);
  const [top, bottom] = [passes(720), passes(160)];
  for (const [frequency, share] of PARTIALS) {
    const start = Math.random() * 7;
    for (let i = 0; i < data.length; i++) data[i] += share * Math.sin(start + (2 * Math.PI * frequency * i) / rate);
  }
  // the fan: noise with its top and bottom taken off, the end of it faded into the start
  const seam = rate / 2;
  const air = new Float32Array(data.length + seam);
  let [low, lower] = [0, 0];
  for (let i = 0; i < air.length; i++) {
    low += top * (Math.random() * 2 - 1 - low);
    lower += bottom * (low - lower);
    air[i] = (low - lower) * 2.6;
  }
  for (let i = 0; i < seam; i++) air[i] = air[i] * Math.sqrt(i / seam) + air[data.length + i] * Math.sqrt(1 - i / seam);
  // never quite steady
  let square = 0;
  for (let i = 0; i < data.length; i++) {
    const turn = (2 * Math.PI * i) / data.length;
    data[i] = (data[i] + air[i]) * (1 + 0.1 * Math.sin(turn * 2) + 0.05 * Math.sin(turn * 5 + 2));
    square += data[i] * data[i];
  }
  const level = 1 / Math.sqrt(square / data.length);
  for (let i = 0; i < data.length; i++) data[i] *= level;
  return data;
}

/**
 * A board settling: wood that sticks and slips, a run of tiny catches quickening or slowing, ringing in the
 * board. pitch: 1 for a middling one. Soft at both ends, so that it is never a knock.
 */
export function makeCreak(rate: number, pitch: number) {
  const length = 0.35 + Math.random() * 0.8;
  const data = new Float32Array(Math.floor(length * rate));
  // catches a second, at its start and its end
  const [from, to] = [(55 + Math.random() * 85) * pitch, (55 + Math.random() * 85) * pitch];
  for (let at = 0; at < data.length; ) {
    const share = at / data.length;
    data[Math.floor(at)] = Math.sin(Math.PI * share) ** 2 * (0.5 + Math.random());
    at += (rate / (from + (to - from) * share)) * (0.85 + Math.random() * 0.3);
  }
  // the ways the board rings: [Hz, how long, share]
  const out = new Float32Array(data.length);
  for (const [frequency, ring, share] of [[310, 0.018, 1], [760, 0.011, 0.7], [1650, 0.005, 0.35]]) {
    const hertz = frequency * pitch * (0.85 + Math.random() * 0.3);
    const keep = Math.exp(-1 / (ring * rate));
    const twice = 2 * keep * Math.cos((2 * Math.PI * hertz) / rate);
    let [one, two] = [0, 0];
    for (let i = 0; i < data.length; i++) {
      [one, two] = [data[i] + twice * one - keep * keep * two, one];
      out[i] += share * (1 - keep) * one;
    }
  }
  let square = 0;
  for (const value of out) square += value * value;
  const level = CREAK / Math.sqrt(square / out.length || 1);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-0.2, Math.min(0.2, out[i] * level));
  return out;
}

function play(context: AudioContext, data: Float32Array, rate: number, out: AudioNode, side = 0) {
  const sound = context.createBuffer(1, data.length, rate);
  sound.getChannelData(0).set(data);
  const source = context.createBufferSource();
  source.buffer = sound;
  const level = context.createGain();
  const pan = context.createStereoPanner();
  pan.pan.value = side;
  source.connect(level).connect(pan).connect(out);
  return { source, level: level.gain, pan: pan.pan };
}

let hum: ReturnType<typeof play> | null = null;
let humData: Float32Array | null = null;
let set = 0;

/**
 * The fridges. inside: how far into the shop she is, 0 to 1; far: metres to them; side: where they are, -1
 * the left. Call every frame.
 */
export function hearFridges(inside: number, far: number, side: number) {
  const sound = soundOut();
  if (!sound || (!hum && !inside)) return;
  const { context, out } = sound;
  const now = context.currentTime;
  if (!inside) {
    // out of the shop it stops altogether
    hum!.level.setTargetAtTime(0, now, 0.1);
    hum!.source.stop(now + 0.6);
    hum = null;
    return;
  }
  if (!hum) {
    humData ??= makeHum();
    hum = play(context, humData, RATE, out);
    hum.level.value = 0;
    hum.source.loop = true;
    hum.source.start(0, Math.random() * LOOP);
    set = 0;
  }
  if (now - set < 0.05) return;
  set = now;
  // drawn back a little while somebody speaks
  const loud = HUM * inside * (BESIDE / Math.max(far, BESIDE)) * (isSpeaking() ? 0.6 : 1);
  hum.level.setTargetAtTime(loud, now, 0.12);
  hum.pan.setTargetAtTime(side * 0.6, now, 0.12);
}

/** Seconds inside still to pass before the next creak; how the last one was. */
let wait = 8;
let [lastPitch, lastSide] = [1, 1];

/** The old boards, only while she is among them. Call every frame. */
export function hearCreaks(dt: number, isInside: boolean) {
  if (!isInside || (wait -= dt) > 0) return;
  const sound = soundOut();
  if (!sound || isSpeaking()) return void (wait = 3);
  wait = SOONEST + Math.random() * (LATEST - SOONEST);
  // never like the one before: from the other side, and well higher or lower
  let pitch = lastPitch;
  while (Math.abs(pitch - lastPitch) < 0.15) pitch = 0.7 + Math.random() * 0.65;
  [lastPitch, lastSide] = [pitch, -lastSide];
  const { sampleRate } = sound.context;
  const creak = play(sound.context, makeCreak(sampleRate, pitch), sampleRate, sound.out, lastSide * (0.25 + Math.random() * 0.55));
  creak.level.value = 0.6 + Math.random() * 0.6;
  creak.source.start();
}
