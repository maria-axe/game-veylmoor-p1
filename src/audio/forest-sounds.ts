import { createWalls, type Muffle } from './indoors';
import { soundOut } from './street-sounds';

/** The night in the woods (CREDITS.md): wind in the leaves, crickets and, now and then, an owl. */
const FILES = ['wind', 'crickets', 'owl'] as const;

interface Forest {
  level: GainNode;
  /** Those of the building she is in. */
  walls: ReturnType<typeof createWalls>;
  wind: GainNode;
  leaves: GainNode;
  crickets: GainNode;
  owl?: AudioBuffer;
}

let forest: Forest | null = null;
/** When the levels were last set and when the owl calls next, on the clock of the sound. */
let set = 0;
let hoot = 0;

function start(context: AudioContext, out: AudioNode): Forest {
  const gain = (into: AudioNode, value = 0) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(into);
    return node;
  };
  const walls = createWalls(context, out);
  const level = gain(walls.input);
  const made: Forest = { level, walls, wind: gain(level, 0.8), leaves: gain(level), crickets: gain(level, 0.5) };
  // the rustle is the same wind with its low notes taken away, coming and going on its own
  const rustle = context.createBiquadFilter();
  rustle.type = 'highpass';
  rustle.frequency.value = 900;
  rustle.connect(made.leaves);
  for (const name of FILES) {
    fetch(`audio/forest/${name}.wav`)
      .then((response) => response.arrayBuffer())
      .then((file) => context.decodeAudioData(file))
      .then((sound) => {
        if (name === 'owl') return void (made.owl = sound);
        const play = (into: AudioNode, from: number) => {
          const source = context.createBufferSource();
          source.buffer = sound;
          source.loop = true;
          source.connect(into);
          source.start(0, from);
        };
        play(made[name], 0);
        if (name === 'wind') play(rustle, sound.duration / 2);
      })
      .catch((error) => console.warn('Sound did not load', name, error));
  }
  return made;
}

/**
 * loud: 1 out in the open, less shut in the car, 0 away from the woods. walls: what a building
 * about her takes of it. Call every frame.
 */
export function hearForest(loud: number, walls: Muffle) {
  const sound = soundOut();
  if (!sound) return;
  const { context, out } = sound;
  // nothing is fetched until she is out there
  if (!forest) {
    if (!loud) return;
    forest = start(context, out);
    hoot = context.currentTime + 12;
  }
  forest.walls.hear(walls);
  if (context.currentTime - set < 0.2) return;
  set = context.currentTime;
  const now = context.currentTime;
  forest.level.gain.setTargetAtTime(loud * 2.6, now, 0.8);
  // gusts: two slow swells out of step, so they never repeat alike
  const gust = Math.max(0, Math.sin(now * 0.37) + Math.sin(now * 0.23 + 2)) / 2;
  forest.wind.gain.setTargetAtTime(0.65 + gust * 0.5, now, 0.6);
  forest.leaves.gain.setTargetAtTime(gust * gust * 0.9, now, 0.4);
  if (now < hoot || !forest.owl) return;
  hoot = now + 25 + Math.random() * 35;
  if (loud < 0.3) return;
  const source = context.createBufferSource();
  source.buffer = forest.owl;
  const pan = context.createStereoPanner();
  pan.pan.value = Math.random() * 1.4 - 0.7;
  const far = context.createGain();
  far.gain.value = 0.35;
  source.connect(far).connect(pan).connect(forest.level);
  source.start();
}
