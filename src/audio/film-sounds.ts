import { settings } from '../core/settings';
import { soundOut } from './street-sounds';

/** The sounds of the opening film (public/audio/LICENSES.md). */
const FILES = [
  'dread', 'swell', 'grab', 'heart', 'static', 'creak', 'book-fall', 'book-place', 'cloth', 'water', 'gulp', 'gasp', 'scream', 'burst', 'scare', 'breath',
  'step-0', 'step-1', 'step-2', 'step-3',
] as const;
/** The night in the woods is the same that the forest of the game has. */
const NIGHT = ['wind', 'crickets', 'owl'] as const;
export type FilmSound = (typeof FILES | typeof NIGHT)[number] | `step-${number}`;

interface Play {
  volume?: number;
  pace?: number;
  /** -1 is the left, 1 the right. */
  side?: number;
  isLoop?: boolean;
  /** Seconds it takes to come in. */
  rise?: number;
}

/** Something that is being heard. */
export interface Heard {
  /** Goes to another volume over some seconds. */
  to(volume: number, seconds: number): void;
  stop(seconds?: number): void;
}

const silent: Heard = { to() {}, stop() {} };
const sounds = new Map<string, AudioBuffer>();
const heard = new Set<Heard>();
let loading: Promise<unknown> | null = null;

/** Fetches them all. Call after the first touch. */
export function loadFilmSounds() {
  const context = soundOut()?.context;
  if (!context) return Promise.resolve();
  return (loading ??= Promise.all(
    [...FILES.map((name) => [name, `film/${name}.mp3`]), ...NIGHT.map((name) => [name, `forest/${name}.wav`])].map(([name, file]) =>
      fetch(`audio/${file}`)
        .then((response) => response.arrayBuffer())
        .then((file) => context.decodeAudioData(file))
        .then((sound) => sounds.set(name, sound))
        .catch((error) => console.warn('Sound did not load', name, error)),
    ),
  ));
}

export function playSound(name: FilmSound, { volume = 1, pace = 1, side = 0, isLoop = false, rise = 0 }: Play = {}): Heard {
  const out = soundOut();
  const sound = sounds.get(name);
  if (!out || !sound) return silent;
  const { context } = out;
  const source = context.createBufferSource();
  source.buffer = sound;
  source.loop = isLoop;
  source.playbackRate.value = pace;
  const gain = context.createGain();
  const level = volume * settings.volume;
  gain.gain.value = rise ? 0 : level;
  if (rise) gain.gain.linearRampToValueAtTime(level, context.currentTime + rise);
  const pan = context.createStereoPanner();
  pan.pan.value = side;
  // straight out: the other way out is turned up and down by the street
  source.connect(gain).connect(pan).connect(context.destination);
  source.start();
  const to = (value: number, seconds: number) => {
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(value * settings.volume, now + Math.max(0.02, seconds));
  };
  const handle: Heard = {
    to,
    stop(seconds = 0.05) {
      to(0, seconds);
      source.stop(context.currentTime + seconds + 0.05);
    },
  };
  heard.add(handle);
  source.onended = () => heard.delete(handle);
  return handle;
}

export function silenceFilm(seconds = 1.5) {
  for (const sound of heard) sound.stop(seconds);
}
