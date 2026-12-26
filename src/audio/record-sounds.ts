import { soundOut } from './street-sounds';

/** The records by the gramophone of the cabin, all from before 1926 (CREDITS.md); files under audio/cabin/. */
export type RecordName = 'traumerei' | 'moonlight' | 'nocturne' | 'valse';

/** The spring of the gramophone is weak: it turns slower than it should, so all of it sounds lower and sadder. */
const SPEED = 0.9;
/** How loud it is right beside it. */
const LOUDNESS = 1.5;
/** Seconds to reach that speed, and to run down once stopped. */
const WIND_UP = 1.6;
const RUN_DOWN = 1.3;

interface Player {
  context: AudioContext;
  /** Where the record goes in, through the horn. */
  horn: AudioNode;
  walls: BiquadFilterNode;
  level: GainNode;
  pan: StereoPannerNode;
  /** Sways the speed: the record is warped. */
  warp: GainNode;
  crackle: AudioBuffer;
}

let player: Player | null = null;
/** The last record heard: only one is kept, since a decoded one takes a lot of memory. */
let loaded: { name: RecordName; music: Promise<AudioBuffer> } | null = null;
let playing: { stop(): void } | null = null;

/** Dust in the groove, and one scratch that comes round with every turn. */
function createCrackle(context: AudioContext) {
  const rate = context.sampleRate;
  const turn = Math.floor(rate * (60 / 78 / SPEED));
  const turns = 7;
  const sound = context.createBuffer(1, turn * turns, rate);
  const data = sound.getChannelData(0);
  const tick = (from: number, loud: number) => {
    for (let i = 0; i < rate * 0.003 && from + i < data.length; i++) data[from + i] += (Math.random() * 2 - 1) * loud * Math.exp((-i / rate) * 1600);
  };
  for (let i = 0; i < turns; i++) {
    tick(i * turn, 0.35);
    tick(i * turn + Math.floor(rate * 0.021), 0.2);
  }
  for (let i = 0; i < 90; i++) tick(Math.floor(Math.random() * data.length), Math.random() ** 3 * 0.35);
  for (let i = 0; i < data.length; i++) data[i] += (Math.random() * 2 - 1) * 0.006;
  return sound;
}

/** An empty wooden house answering back. */
function createEcho(context: AudioContext) {
  const length = Math.floor(context.sampleRate * 1.8);
  const sound = context.createBuffer(2, length, context.sampleRate);
  for (const side of [0, 1]) {
    const data = sound.getChannelData(side);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last += (Math.random() * 2 - 1 - last) * 0.35;
      data[i] = last * Math.exp((-4.5 * i) / length);
    }
  }
  return sound;
}

function createPlayer(context: AudioContext, out: AudioNode): Player {
  const filter = (type: BiquadFilterType, frequency: number) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    return node;
  };
  const gain = (value: number) => {
    const node = context.createGain();
    node.gain.value = value;
    return node;
  };
  // a tin horn gives back neither the low notes nor the high ones, and honks a little between them
  const horn = filter('highpass', 190);
  const honk = filter('peaking', 1100);
  honk.gain.value = 5;
  const walls = filter('lowpass', 3600);
  const level = gain(0);
  const pan = context.createStereoPanner();
  const echo = context.createConvolver();
  echo.buffer = createEcho(context);
  // the softest passages are brought up, or they would be lost under the fire
  const even = context.createDynamicsCompressor();
  even.threshold.value = -32;
  even.ratio.value = 3;
  horn.connect(honk).connect(even).connect(walls);
  walls.connect(pan);
  walls.connect(echo).connect(gain(0.5)).connect(level);
  pan.connect(level).connect(out);

  const warp = gain(1);
  for (const [often, much] of [[0.55, 0.009], [0.13, 0.012]]) {
    const sway = context.createOscillator();
    sway.frequency.value = often;
    sway.connect(gain(much)).connect(warp);
    sway.start();
  }
  return { context, horn, walls, level, pan, warp, crackle: createCrackle(context) };
}

function load(context: AudioContext, name: RecordName) {
  if (loaded?.name === name) return loaded.music;
  const music = fetch(`audio/cabin/${name}.mp3`)
    .then((response) => response.arrayBuffer())
    .then((file) => context.decodeAudioData(file));
  loaded = { name, music };
  music.catch((error) => {
    console.warn('Sound did not load', name, error);
    loaded = null; // the next time it is tried again
  });
  return music;
}

/** Sets a record going; until it has loaded only the needle is heard. onEnd is called when it has played to its end, not when it is stopped. */
export function playRecord(name: RecordName, onEnd: () => void) {
  stopRecord();
  if (!player) return;
  const { context, horn, warp, crackle } = player;
  const sources: AudioBufferSourceNode[] = [];
  let isStopped = false;
  const start = (sound: AudioBuffer, isLoop: boolean) => {
    const source = context.createBufferSource();
    source.buffer = sound;
    source.loop = isLoop;
    source.playbackRate.setValueAtTime(0.25, context.currentTime);
    source.playbackRate.linearRampToValueAtTime(isLoop ? 1 : SPEED, context.currentTime + WIND_UP);
    warp.connect(source.playbackRate);
    source.connect(horn);
    source.onended = () => {
      source.disconnect();
      warp.disconnect(source.playbackRate);
    };
    source.start();
    sources.push(source);
    return source;
  };
  const stop = () => {
    isStopped = true;
    const now = context.currentTime;
    for (const source of sources) {
      source.playbackRate.cancelScheduledValues(now);
      source.playbackRate.setValueAtTime(source.playbackRate.value, now);
      source.playbackRate.linearRampToValueAtTime(0.05, now + RUN_DOWN);
      source.stop(now + RUN_DOWN);
    }
  };
  playing = { stop };
  start(crackle, true);
  void load(context, name).then((sound) => {
    if (isStopped) return;
    start(sound, false).addEventListener('ended', () => {
      if (isStopped) return;
      stopRecord();
      onEnd();
    });
  }, () => {});
}

/** It runs down, the notes sinking as it does. */
export function stopRecord() {
  playing?.stop();
  playing = null;
}

/**
 * loud: 1 beside it, 0 out of its hearing; clear: 1 in the same room, 0 through walls or a
 * floor; side: from -1, on her left, to 1. Call every frame while she is near.
 */
export function hearRecord(loud: number, clear: number, side: number) {
  const sound = soundOut();
  if (!sound) return;
  const { context } = sound;
  player ??= createPlayer(context, sound.out);
  const now = context.currentTime;
  player.level.gain.setTargetAtTime(loud * LOUDNESS, now, 0.2);
  player.walls.frequency.setTargetAtTime(450 + clear * 3150, now, 0.2);
  player.pan.pan.setTargetAtTime(side * 0.7, now, 0.1);
}
