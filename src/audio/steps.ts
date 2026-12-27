import type { Underfoot } from '../world/shared/ground';
import { soundOut } from './street-sounds';

/** Real steps, left and right by turns (public/audio/LICENSES.md): how many takes, and how loud at a walk and at a run. */
const KINDS: Record<Underfoot, { takes: number; walk: number; run: number }> = {
  grass: { takes: 6, walk: 0.55, run: 0.85 },
  wood: { takes: 8, walk: 0.34, run: 0.52 },
};

const loaded: Partial<Record<Underfoot, AudioBuffer[]>> = {};
let next = 0;

function load(context: AudioContext, kind: Underfoot) {
  const takes: AudioBuffer[] = [];
  for (let i = 0; i < KINDS[kind].takes; i++) {
    fetch(`audio/forest/${kind}-${i}.mp3`)
      .then((response) => response.arrayBuffer())
      .then((data) => context.decodeAudioData(data))
      .then((sound) => (takes[i] = sound))
      .catch((error) => console.warn('Sound did not load', kind, error));
  }
  return takes;
}

/** One foot of hers coming down, never twice quite alike. */
export function step(kind: Underfoot, isRunning: boolean) {
  const sound = soundOut();
  if (!sound) return;
  const { context, out } = sound;
  // nothing is fetched until she walks out there, and then both, as the one leads to the other
  for (const each of Object.keys(KINDS) as Underfoot[]) loaded[each] ??= load(context, each);
  const { takes, walk, run } = KINDS[kind];
  // the other foot, and now and then another pair of steps than the one in turn
  next = (next + (Math.random() < 0.3 ? 3 : 1)) % takes;
  const take = loaded[kind]![next];
  if (!take) return;
  const source = context.createBufferSource();
  source.buffer = take;
  source.playbackRate.value = (isRunning ? 1.06 : 0.96) + (Math.random() - 0.5) * 0.14;
  const level = context.createGain();
  level.gain.value = (isRunning ? run : walk) * (0.8 + Math.random() * 0.4);
  source.connect(level).connect(out);
  source.start();
}
