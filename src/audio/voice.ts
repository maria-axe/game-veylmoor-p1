import { isPaused, later, onPause } from '../core/pause';
import { settings } from '../core/settings';
import type { Expression, Mood } from '../player/expressions';
import lines from '../story/lines.json';
import { showSubtitle } from '../ui/hud';

export type LineId = keyof typeof lines;

/** How loud each line is over time, for the mouth of who says it: so many values a second, from 0 to 1. */
const PER_SECOND = 40;
const loudness = new Map<LineId, Float32Array>();

async function measure(id: LineId) {
  if (loudness.has(id)) return;
  loudness.set(id, new Float32Array());
  const file = await (await fetch(lines[id].audio)).arrayBuffer();
  const sound = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(file);
  const samples = sound.getChannelData(0);
  const size = Math.floor(sound.sampleRate / PER_SECOND);
  const values = Float32Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => Math.sqrt(samples.subarray(i * size, (i + 1) * size).reduce((sum, v) => sum + v * v, 0) / size));
  const loudest = Math.max(...values, 1e-4);
  loudness.set(id, values.map((v) => Math.min(1, Math.max(0, v / loudest - 0.06) * 1.7)));
}

/** Whether it is said by an attendant, to her face. */
const isAttendants = (id: LineId) => lines[id].speaker === 'Attendant';
/** Only what Carol says to somebody, not what she thinks. */
const isAloud = (id: LineId) => 'isAloud' in lines[id];

/** How far a mouth is open for the line being said, from 0 to 1; shut if it is not one of theirs. */
function mouthFor(isTheirs: (id: LineId) => boolean) {
  if (!speaking || !isTheirs(speaking)) return 0;
  return loudness.get(speaking)?.[Math.floor(players.get(speaking)!.currentTime * PER_SECOND)] ?? 0;
}
export const carolVoice = () => mouthFor(isAloud);
export const attendantVoice = () => mouthFor(isAttendants);

/** What her face says with the line she is saying or thinking. */
export function carolMood(): Expression | null {
  const line = speaking && lines[speaking];
  return line && 'mood' in line ? { mood: line.mood as Mood, share: 0.85 } : null;
}

const players = new Map<LineId, HTMLAudioElement>(
  Object.entries(lines).map(([id, line]) => {
    const player = new Audio();
    player.preload = 'none';
    player.src = line.audio;
    return [id as LineId, player];
  }),
);

/** Has every line sent for, once nothing more urgent is on its way. */
export function fetchVoices() {
  for (const player of players.values()) player.preload = 'auto';
}

/** Phones only allow audio after a touch: call on the start click. */
export function unlockAudio() {
  for (const player of players.values()) {
    player.muted = true;
    player.play().then(() => {
      player.pause();
      player.currentTime = 0;
      player.muted = false;
    }, () => (player.muted = false));
  }
}

/** Lines waiting their turn: nobody speaks over anybody. */
const waiting: LineId[] = [];
let speaking: LineId | null = null;
let after: (() => void) | null = null;

onPause((paused) => {
  const player = speaking && players.get(speaking)!;
  if (!player || player.ended) return;
  if (paused) player.pause();
  else player.play().catch(() => {});
});

/** True while a line is being said or thought. */
export const isSpeaking = () => speaking !== null;

/** Runs once everything asked for has been said. */
export function whenQuiet(then: () => void) {
  if (speaking) after = then;
  else then();
}

export function say(id: LineId) {
  if (speaking === id || waiting.includes(id)) return;
  waiting.push(id);
  if (!speaking) next();
}

function next() {
  speaking = waiting.shift() ?? null;
  if (!speaking) {
    const then = after;
    after = null;
    return then?.();
  }
  const line = lines[speaking];
  const player = players.get(speaking)!;
  if (isAloud(speaking) || isAttendants(speaking)) measure(speaking).catch((error) => console.warn('No movement for this line', error));
  showSubtitle(line.pt, line.seconds);
  player.volume = settings.volume;
  player.currentTime = 0;
  let isOver = false;
  // once only, whether the sound ends, fails, or the browser never says
  const done = () => {
    if (isOver) return;
    isOver = true;
    stopWaiting();
    player.removeEventListener('ended', done);
    later(next, 0.35);
  };
  const stopWaiting = later(done, line.seconds + 1.5);
  player.addEventListener('ended', done);
  player.play().catch((error) => {
    // the game was paused before it could start
    if (isPaused()) return;
    console.warn('Audio did not play', error);
    done();
  });
}
