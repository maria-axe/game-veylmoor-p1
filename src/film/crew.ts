import { loadFilmSounds, playSound, silenceFilm, type Heard } from '../audio/film-sounds';
import type { Carol } from '../player/carol';
import type { LightSource } from '../world/shared/light-pool';
import { Actor } from './actor';
import { Blanket } from './props/bedding';
import { ClawHands } from './props/claw-hands';
import { createGrandmother } from './props/grandmother';
import { createMist } from './props/mist';
import { createBook, createDarkness, createGlass, createStream } from './props/things';
import type { Spot } from './camera';
import type { Stage } from './stage';

/** Everything the scenes of the film share: who acts, the things she handles, the lights and the music. */
export interface Crew extends ReturnType<typeof createCrew> {}

export function createCrew(stage: Stage, carol: Carol) {
  const { builder } = stage;
  const actor = new Actor(carol);
  // taken from the pool of the house, so that the number of real lights stays the same
  const lamps: LightSource[] = [0, 1].map(() => builder.lights.add(0xffffff, 0, 6, [0, -50, 0]));
  for (const lamp of lamps) lamp.throwsShadows = false;
  let dread: Heard | null = null;
  const props = {
    blanket: new Blanket(builder),
    book: createBook(builder),
    glass: createGlass(builder),
    stream: createStream(builder),
    claws: new ClawHands(builder),
    darkness: createDarkness(builder, 1.98, 2.7),
    mist: createMist(builder),
    grandmother: createGrandmother(builder),
  };
  const things = [props.blanket, props.book, props.glass.group, props.stream, props.claws.group, props.darkness, props.mist.group, props.grandmother.group];
  for (const thing of things) thing.userData.isRoaming = true;
  return {
    stage,
    actor,
    props,
    loadSounds: loadFilmSounds,
    /** One of the two lamps the film brings: 0 is the main one, 1 the one from behind. */
    light(which: 0 | 1, [x, y, z]: Spot, color: number, intensity: number, distance = 6) {
      Object.assign(lamps[which], { color, intensity, distance });
      lamps[which].position.set(x, y, z);
      return lamps[which];
    },
    lightsOut() {
      for (const lamp of lamps) lamp.intensity = 0;
    },
    /** The low sound under everything; it goes on across the cuts. */
    dread(volume: number, seconds: number) {
      dread ??= playSound('dread', { volume: 0.001, isLoop: true });
      dread.to(volume, seconds);
    },
    /** Everything of the film leaves the world. */
    wrap() {
      silenceFilm();
      dread = null;
      for (const lamp of lamps) lamp.intensity = 0;
      for (const thing of things) thing.visible = false;
    },
  };
}
