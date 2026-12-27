import { soundOut } from './street-sounds';
import { isSpeaking } from './voice';

/** The radio of her car: one rock song, through the small loudspeakers of its doors. */

/** How loud it is, and what is left of that while somebody speaks. */
const [LOUD, UNDER_SPEECH] = [0.5, 0.35];
/** Seconds it crackles between stations before the song is found. */
const TUNING = 0.9;

let music: Promise<AudioBuffer> | null = null;
let isWanted = false;
/** How far into the song it was switched off with the engine. */
let reached = 0;
let playing: { source: AudioBufferSourceNode; level: GainNode; since: number } | null = null;

function load(context: AudioContext) {
  return (music ??= fetch('audio/car/radio.mp3')
    .then((response) => response.arrayBuffer())
    .then((file) => context.decodeAudioData(file)));
}

/** Fetches the song, some time before it is wanted. */
export function prepareRadio() {
  const sound = soundOut();
  if (sound) load(sound.context).catch((error) => {
    console.warn('Sound did not load', 'radio', error);
    music = null;
  });
}

/** The noise between two stations, sweeping past. */
function tune(context: AudioContext, out: AudioNode) {
  const noise = context.createBuffer(1, context.sampleRate * TUNING, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / 900));
  const source = context.createBufferSource();
  source.buffer = noise;
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.8;
  const now = context.currentTime;
  band.frequency.setValueAtTime(900, now);
  band.frequency.exponentialRampToValueAtTime(3800, now + TUNING);
  const level = context.createGain();
  level.gain.setValueAtTime(0.28, now);
  level.gain.linearRampToValueAtTime(0, now + TUNING);
  source.connect(band).connect(level).connect(out);
  source.start();
}

/** She turns the knob: it goes on playing whenever the engine runs, until the song ends. */
export function turnRadioOn() {
  const sound = soundOut();
  if (!sound || isWanted) return;
  tune(sound.context, sound.out);
  isWanted = true;
  reached = 0;
}

/** Off for good. */
export function turnRadioOff() {
  isWanted = false;
}

async function start(context: AudioContext, out: AudioNode) {
  const level = context.createGain();
  level.gain.value = 0;
  const source = context.createBufferSource();
  const mine = (playing = { source, level, since: Infinity });
  const song = await load(context);
  if (playing !== mine) return;
  // neither deep nor bright, as loudspeakers in a door are
  const [low, high] = (['highpass', 'lowpass'] as const).map((type, i) => {
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = [110, 7500][i];
    return filter;
  });
  source.buffer = song;
  source.connect(low).connect(high).connect(level).connect(out);
  const delay = reached ? 0.3 : TUNING * 0.6;
  mine.since = context.currentTime + delay - reached;
  source.start(context.currentTime + delay, reached);
  source.onended = () => {
    level.disconnect();
    if (playing !== mine) return;
    playing = null;
    isWanted = false;
  };
}

/** Call every frame. isPowered: her engine is running. */
export function hearRadio(isPowered: boolean) {
  const sound = soundOut();
  if (!sound || (!isWanted && !playing)) return;
  const { context, out } = sound;
  if (isWanted && isPowered && !playing) {
    start(context, out).catch((error) => {
      console.warn('Sound did not load', 'radio', error);
      playing = music = null;
      isWanted = false;
    });
  }
  if (!playing) return;
  if (isWanted && isPowered) return void playing.level.gain.setTargetAtTime(LOUD * (isSpeaking() ? UNDER_SPEECH : 1), context.currentTime, 0.25);
  const { source, level, since } = playing;
  playing = null;
  if (since === Infinity) return;
  reached = Math.max(0, context.currentTime - since);
  level.gain.setTargetAtTime(0, context.currentTime, 0.02);
  source.stop(context.currentTime + 0.15);
}
