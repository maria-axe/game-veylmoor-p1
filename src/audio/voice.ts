import { settings } from '../core/settings';
import lines from '../story/lines.json';
import { showSubtitle } from '../ui/hud';

export type LineId = keyof typeof lines;

const players = new Map<LineId, HTMLAudioElement>(
  Object.entries(lines).map(([id, line]) => [id as LineId, new Audio(line.audio)]),
);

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
  showSubtitle(line.pt, line.seconds);
  player.volume = settings.volume;
  player.currentTime = 0;
  let isOver = false;
  // once only, whether the sound ends, fails, or the browser never says
  const done = () => {
    if (isOver) return;
    isOver = true;
    clearTimeout(limit);
    player.removeEventListener('ended', done);
    setTimeout(next, 350);
  };
  const limit = setTimeout(done, (line.seconds + 1.5) * 1000);
  player.addEventListener('ended', done);
  player.play().catch((error) => {
    console.warn('Audio did not play', error);
    done();
  });
}
