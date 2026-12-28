import { isTouchDevice, settings } from '../../core/settings';
import song from '../../story/song.json';
import { createBlood } from './blood';
import { takeReturn } from './return';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

/** When the letters of the name start to fall, on the last word of the song and as the camera stops before the door, and what follows it, in seconds. */
const NAME = 37.2;
const BETWEEN_LETTERS = 0.3;
const FALL = 2.2;
const BLOOD = NAME + 7 * BETWEEN_LETTERS + FALL * 0.8;
const BUTTONS = BLOOD + 2;
/** Where the loop of the house takes over from the last picture of the film. */
const HOUSE_FROM = 1.5;
/** How long the rest waits for the film at most, in seconds. */
const PATIENCE = 4;
/** What is heard on the menu once the song is over: the woods at night, and how loud. */
const NIGHT = [
  ['audio/forest/wind.wav', 0.5],
  ['audio/forest/crickets.wav', 0.25],
] as const;

/** Straight to the menu: back from the game, or, while developing, with ?film= and ?start=. */
const isSkipped = takeReturn() || (import.meta.env.DEV && /[?&](film|start)=/.test(location.search));

/**
 * The film before the menu, recorded in the game's own woods, and the menu it comes to rest on:
 * the door of the cabin, where the name is written, bleeds and brings the buttons with it.
 * All of it is laid out at once as animations of the browser, which go on by themselves while
 * the page is held up building the world behind it.
 */
export function createIntro() {
  const screen = find('#intro');
  const begin = find('#begin');
  const film = find<HTMLVideoElement>('#intro-film');
  const house = find<HTMLVideoElement>('#intro-house');
  const lines = find('#song-lines');
  const menu = find('#menu');
  const nav = find('#menu nav');
  const letters = [...document.querySelectorAll<HTMLElement>('h1 .letters span')];
  const blood = createBlood(find('h1'), letters);
  const music = new Audio(song.audio);
  music.preload = 'auto';
  const night = NIGHT.map(([file, loud]) => {
    const sound = new Audio();
    sound.preload = 'none';
    sound.src = file;
    sound.loop = true;
    return { sound, loud };
  });
  /** How much of the menu's sound is left as the game takes over, from 1 to 0. */
  let left = 1;
  /** How much of the song is left once the film is skipped, from 1 to 0. */
  let sung = 1;
  /** How far the night has come up after the song, from 0 to 1. */
  let risen = 0;
  // phones get smaller pictures, which are quicker to arrive
  const size = isTouchDevice() ? '-phone' : '';
  film.src = `video/intro${size}.mp4`;
  house.addEventListener('loadedmetadata', () => (house.currentTime = HOUSE_FROM), { once: true });

  /** What leads to the menu, and the words of the song: all of it can be skipped. */
  let arrival: Animation[] = [];
  let words: Animation[] = [];
  let hasBegun = false;
  let hasArrived = false;
  /** When it was skipped, or 0. */
  let skipped = 0;
  /** When the first screen was left: the touch that did it does not skip the film as well. */
  let begunAt = 0;
  /** When the first picture was seen, had the film never had to wait since. */
  let shownAt = 0;
  /** Since when the film has been waiting for more of itself, or 0. */
  let heldAt = 0;
  let hasStarted!: () => void;
  const started = new Promise<void>((done) => (hasStarted = done));
  let isCleared!: () => void;
  const cleared = new Promise<void>((done) => (isCleared = done));
  /** The film comes first; all the rest is kept from slowing it down until this. */
  const clear = () => {
    if (!house.src) house.src = `video/house${size}.mp4`;
    isCleared();
  };
  film.addEventListener('canplay', clear, { once: true });
  film.addEventListener('error', clear, { once: true });
  // some phones fetch nothing of a film before a touch
  setTimeout(clear, PATIENCE * 1000);
  let hasRested!: () => void;
  const rested = new Promise<void>((done) => (hasRested = done));

  const appear = (element: HTMLElement, at: number, seconds: number, from: Keyframe = { opacity: 0 }, to: Keyframe = { opacity: 1 }) =>
    element.animate([from, to], { delay: at * 1000, duration: seconds * 1000, fill: 'both', easing: 'ease-out' });

  /** A letter comes down as lightly as ash, swinging less and less; side: the way it swings first. */
  const fall = (letter: HTMLElement, at: number, side: number) =>
    letter.animate(
      Array.from({ length: 25 }, (_, i) => {
        const share = i / 24;
        const left = (1 - share) ** 2;
        const swing = side * Math.cos(share * Math.PI * 2.5) * (1 - share) ** 1.4;
        return { transform: `translate(${0.3 * swing}em, ${-17 * left}vh) rotate(${11 * swing}deg)`, opacity: Math.min(1, share * 2.4), filter: `blur(${5 * left}px)` };
      }),
      { delay: at * 1000, duration: FALL * 1000, fill: 'both' },
    );

  function writeName() {
    arrival = [
      appear(menu, NAME - 1, 2),
      ...letters.map((letter, i) => fall(letter, NAME + i * BETWEEN_LETTERS, i % 2 ? 1 : -1)),
      ...[...nav.children].map((button, i) => appear(button as HTMLElement, BUTTONS + i * 0.14, 0.8)),
    ];
    shownAt = performance.now();
    blood.run(() => (skipped ? performance.now() - skipped : (heldAt || performance.now()) - shownAt - BLOOD * 1000) / 1000).then(hasRested);
    // the menu can be used as soon as its buttons are there, while the blood still runs
    arrival.at(-1)!.finished.then(arrive, () => {});
  }

  function sing() {
    words = song.lines.map(({ pt, from, to }) => {
      const line = document.createElement('p');
      line.textContent = pt;
      lines.append(line);
      const length = to - from + 0.6;
      return line.animate([{ opacity: 0 }, { opacity: 1, offset: 0.4 / length }, { opacity: 1, offset: 1 - 0.6 / length }, { opacity: 0 }], { delay: from * 1000, duration: length * 1000, fill: 'both' });
    });
    music.play().catch(() => {});
  }

  /** The film has run out of pictures, on a slow line: the song, its words and the name wait with it. */
  function hold() {
    if (skipped || heldAt || !arrival.length || film.ended) return;
    heldAt = performance.now();
    music.pause();
    for (const animation of [...arrival, ...words]) if (animation.playState === 'running') animation.pause();
  }

  function goOn() {
    if (!heldAt) return;
    shownAt += performance.now() - heldAt;
    heldAt = 0;
    if (skipped) return;
    if (!music.ended) music.play().catch(() => {});
    for (const animation of [...arrival, ...words]) if (animation.playState === 'paused') animation.play();
  }

  /** The menu may be used. */
  function arrive() {
    if (hasArrived) return;
    hasArrived = true;
    screen.classList.add('arrived');
    menu.inert = false;
    removeEventListener('keydown', skip);
    screen.removeEventListener('click', skip);
  }

  function skip() {
    if (performance.now() - begunAt < 500) return;
    if (!arrival.length) writeName();
    clear();
    arrival.forEach((animation) => animation.finish());
    skipped = performance.now();
    film.pause();
    showHouse();
    arrive();
    // the song goes with the film, and the woods are heard at once
    dropWords();
    fade(0.8, (share) => (sung = 1 - share), () => music.pause());
    hearNight(1.5);
  }

  /** The house goes on breathing where the film ended: its mist drifts and its trees sway. */
  function showHouse() {
    house.play().then(() => house.classList.add('seen'), () => {});
  }

  function setVolumes() {
    music.volume = settings.volume * left * sung;
    for (const { sound, loud } of night) sound.volume = settings.volume * loud * left * risen;
  }

  /** Moves a level over some seconds: step gets how far along it is, from 0 to 1. */
  function fade(seconds: number, step: (share: number) => void, then?: () => void) {
    const start = performance.now();
    const next = () => {
      const share = Math.min(1, (performance.now() - start) / (seconds * 1000));
      step(share);
      setVolumes();
      if (share < 1) requestAnimationFrame(next);
      else then?.();
    };
    next();
  }

  function hearNight(seconds: number) {
    if (left < 1) return;
    for (const { sound } of night) sound.play().catch(() => {});
    fade(seconds, (share) => (risen = share));
  }

  function dropWords() {
    words.forEach((animation) => animation.cancel());
    lines.replaceChildren();
  }

  function silence() {
    music.pause();
    for (const { sound } of night) sound.pause();
  }

  function updateSettings() {
    setVolumes();
    lines.hidden = !settings.subtitles;
  }

  async function play() {
    if (hasBegun) return;
    hasBegun = true;
    begin.hidden = true;
    begunAt = performance.now();
    addEventListener('keydown', skip);
    screen.addEventListener('click', skip);
    screen.classList.add('playing');
    // heard for a moment, so that phones let it be heard later: it waits for the film, as its words and the name do
    music.play().catch(() => {});
    music.pause();
    // without the film the menu still comes, over black
    await film.play().catch(() => {});
    if (!skipped) {
      music.currentTime = 0;
      writeName();
      sing();
    }
    // lets the first picture out before the page is held up
    setTimeout(hasStarted, 400);
  }

  const touches = isTouchDevice();
  begin.firstElementChild!.textContent = touches ? 'Tap to begin' : 'Click to begin';
  find('#skip').textContent = touches ? 'Tap to skip' : 'Click to skip';
  updateSettings();
  film.addEventListener('waiting', hold);
  film.addEventListener('playing', goOn);
  film.addEventListener('ended', showHouse);
  music.addEventListener('ended', () => hearNight(4));
  // the click goes on to the page, which fills the screen with it (main.ts)
  begin.addEventListener('click', play);
  if (isSkipped) {
    clear();
    begin.hidden = true;
    showHouse();
    arrive();
    const began = performance.now();
    blood.run(() => (performance.now() - began) / 1000).then(hasRested);
    hearNight(1.5);
    // where the browser wants a touch before any sound
    addEventListener('click', () => left === 1 && night.forEach(({ sound }) => sound.play().catch(() => {})), { once: true });
    // lets the first picture out before the page is held up
    setTimeout(hasStarted, 400);
  } else {
    // it begins by itself where the browser lets a page be heard at once, and waits for a touch where it does not
    music.play().then(play, () => begin.classList.add('asks'));
  }

  return {
    /** Resolves once the film is running, or was skipped: from then on the page may be held up. */
    started,
    /** Resolves once the film has enough to begin with, or was skipped: from then on other things may be fetched. */
    cleared,
    /** Resolves once the name has done bleeding and only the house still moves. */
    rested,
    updateSettings,
    /** The sound of the menu dies away. */
    hush() {
      dropWords();
      fade(1.5, (share) => (left = 1 - share), silence);
    },
    /** Lets go of it all: the game has taken over. */
    close() {
      screen.hidden = true;
      silence();
      for (const video of [film, house]) {
        video.removeAttribute('src');
        video.load();
      }
    },
  };
}
