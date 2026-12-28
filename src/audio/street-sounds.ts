import type * as THREE from 'three';
import { isPaused, onPause } from '../core/pause';
import { settings } from '../core/settings';
import { createWalls, type Muffle } from './indoors';
import { isSpeaking } from './voice';

/** Where she is, for whether the street is heard. */
export type Area = 'street' | 'garage' | 'indoors';

export interface PassingCar {
  position: THREE.Vector3;
  speed: number;
}

/** How many of the passing cars are heard at once: the closest ones. */
const VOICES = 3;

/** The files under audio/, without the .wav. */
const FILES = ['car/engine', 'car/ignition', 'car/door-open', 'car/door-close', 'house/door-open', 'house/door-close'] as const;
type Recording = (typeof FILES)[number];

let context: AudioContext | null = null;
/** When the levels were last set, on the clock of the sound. */
let streetSet = 0;
let carSet = 0;
let noise: AudioBuffer;
let master: GainNode;
/** All that comes from outdoors: heard in the street only. */
let outdoors: GainNode;
/** Between it and her: the walls of a building she has walked into. */
let walls: ReturnType<typeof createWalls>;
let city: GainNode;
let passing: Voice[] = [];
let own: Voice;
/** All of her own car, turned down while somebody speaks. */
let car: GainNode;
/** The rush of her tyres on the asphalt: the low drum of the rubber, and the air about them. */
let tyres: { rubber: Rush; air: Rush };
/** The last thing before the speakers: nothing comes out louder than it. */
let ceiling: AudioNode;
let ear: THREE.Camera | null = null;
/** When the engine of her car catches, on the clock of the sound. */
let caught = 0;
/** The recordings (public/audio/LICENSES.md), as they arrive. */
const recorded: Partial<Record<Recording, AudioBuffer>> = {};

/** One engine with its tyres. */
interface Voice {
  engine: AudioBufferSourceNode;
  hum: GainNode;
  road: GainNode;
  pan: StereoPannerNode;
  tone: BiquadFilterNode;
}

interface Rush {
  gain: GainNode;
  tone: BiquadFilterNode;
}

/** Bends whatever goes past knee so that it never passes top. */
function soften(knee: number, top: number) {
  const shaper = context!.createWaveShaper();
  const room = top - knee;
  shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1;
    return Math.abs(x) < knee ? x : Math.sign(x) * (knee + room * Math.tanh((Math.abs(x) - knee) / room));
  });
  return shaper;
}

/** Noise with more weight the lower it goes, long enough that its turning over is never noticed. */
function roar(seconds: number) {
  const length = Math.floor(context!.sampleRate * seconds);
  const seam = context!.sampleRate;
  const raw = new Float32Array(length + seam);
  let [a, b, c] = [0, 0, 0];
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    a = 0.99765 * a + white * 0.099046;
    b = 0.963 * b + white * 0.2965164;
    c = 0.57 * c + white * 1.0526913;
    raw[i] = (a + b + c + white * 0.1848) * 0.12;
  }
  const buffer = context!.createBuffer(1, length, context!.sampleRate);
  const data = buffer.getChannelData(0);
  data.set(raw.subarray(0, length));
  // the end fades into the start, so that the loop has no seam
  for (let i = 0; i < seam; i++) {
    const share = i / seam;
    data[i] = raw[i] * Math.sqrt(share) + raw[length + i] * Math.sqrt(1 - share);
  }
  return buffer;
}

/** One band of the rush, silent until the car rolls. */
function rush(buffer: AudioBuffer, pace: number, low: number, high: number): Rush {
  const source = context!.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = pace;
  const floor = context!.createBiquadFilter();
  floor.type = 'highpass';
  floor.frequency.value = low;
  const tone = context!.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = high;
  tone.Q.value = -3;
  const gain = context!.createGain();
  gain.gain.value = 0;
  source.connect(floor).connect(tone).connect(gain).connect(car);
  source.start(0, Math.random() * buffer.duration);
  return { gain, tone };
}

/** Looping noise through a filter, silent until something raises it. */
function hiss(type: BiquadFilterType, frequency: number, q: number, into: AudioNode) {
  const source = context!.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = context!.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const gain = context!.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(into);
  source.start(0, Math.random() * noise.duration);
  return gain;
}

function voice(into: AudioNode): Voice {
  const pan = context!.createStereoPanner();
  pan.connect(into);
  const hum = context!.createGain();
  hum.gain.value = 0;
  // takes the edge off the recording
  const tone = context!.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 1500;
  tone.connect(hum).connect(pan);
  const engine = context!.createBufferSource();
  engine.loop = true;
  engine.connect(tone);
  return { engine, tone, hum, road: hiss('lowpass', 450, 0.5, pan), pan };
}

/** The same way out, for the other places that are heard: null before the first touch. */
export const soundOut = () => (context ? { context, out: master } : null);

/** Browsers only allow sound after a touch: call on the "new game" click. */
export function unlockStreetSounds() {
  if (context) return;
  context = new AudioContext();
  noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  master = context.createGain();
  // evens out the peaks when several things are loud at once
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -10;
  // and what the compressor lets through is rounded off short of full scale
  ceiling = soften(0.7, 0.89);
  ceiling.connect(context.destination);
  master.connect(limit).connect(ceiling);
  outdoors = context.createGain();
  outdoors.gain.value = 0;
  walls = createWalls(context, master);
  outdoors.connect(walls.input);
  // the far hum of a city at night
  city = context.createGain();
  city.connect(outdoors);
  hiss('lowpass', 220, 0.5, city).gain.value = 0.22;
  passing = Array.from({ length: VOICES }, () => voice(outdoors));
  car = context.createGain();
  car.connect(master);
  // her engine alone has its low notes brought forward
  const body = context.createBiquadFilter();
  body.type = 'lowshelf';
  body.frequency.value = 220;
  body.gain.value = 8;
  const chest = context.createBiquadFilter();
  chest.type = 'peaking';
  chest.frequency.value = 180;
  chest.gain.value = 5;
  // driven into a soft ceiling: the overtones it grows are heard where deep notes are not
  const growl = soften(0.3, 0.7);
  // nothing sharp out of her engine: that is where noise turns into a hiss
  const soft = context.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 1100;
  body.connect(chest).connect(growl).connect(soft).connect(car);
  own = voice(body);
  own.tone.frequency.value = 650;
  const noisy = roar(11);
  // two paces, so that the two never come round together
  tyres = { rubber: rush(noisy, 0.89, 70, 300), air: rush(noisy, 1, 350, 900) };
  for (const name of FILES) {
    fetch(`audio/${name}.wav`)
      .then((response) => response.arrayBuffer())
      .then((file) => context!.decodeAudioData(file))
      .then((sound) => {
        recorded[name] = sound;
        if (name !== 'car/engine') return;
        for (const of of [...passing, own]) {
          of.engine.buffer = sound;
          of.engine.start();
        }
      })
      .catch((error) => console.warn('Sound did not load', name, error));
  }
  // a hidden tab stops drawing, and the engines would drone on as they were
  const rest = () => void (document.hidden || isPaused() ? context!.suspend() : context!.resume());
  document.addEventListener('visibilitychange', rest);
  onPause(rest);
}

/** Moves a level or a pitch towards a value without clicks. */
const ease = (param: AudioParam, value: number, seconds = 0.08) => param.setTargetAtTime(value, context!.currentTime, seconds);

/** pace: how fast the recording turns over, 1 as it was made. */
function run(of: Voice, pace: number, engine: number, road: number) {
  ease(of.engine.playbackRate, pace);
  ease(of.hum.gain, engine);
  ease(of.road.gain, road);
}

/** What the camera hears from: call once it is in place. */
export function listenFrom(camera: THREE.Camera) {
  ear = camera;
}

/** Which side of the view a sound comes from: -1 is the left, 1 the right. */
export function sideOf(position: THREE.Vector3) {
  if (!ear) return 0;
  const e = ear.matrixWorld.elements;
  const [x, z] = [position.x - ear.position.x, position.z - ear.position.z];
  return (x * e[0] + z * e[2]) / Math.max(Math.hypot(x, z), 1);
}

/** The city around and the cars going by. */
export function hearStreet(area: Area, cars: readonly PassingCar[], shelter: Muffle) {
  // twenty times a second is plenty, and far less work than every frame
  if (!context || !ear || context.currentTime - streetSet < 0.05) return;
  streetSet = context.currentTime;
  ease(master.gain, settings.volume, 0.05);
  ease(outdoors.gain, area === 'street' ? 1 : 0, 0.4);
  walls.hear(shelter);
  // the garage stays silent but for her own car
  const heard = area !== 'street' ? [] : cars
    .map((car) => ({ car, far: car.position.distanceTo(ear!.position) }))
    .sort((a, b) => a.far - b.far);
  passing.forEach((of, i) => {
    const near = heard[i];
    if (!near || near.far > 60) return run(of, 0.6, 0, 0);
    const { car, far } = near;
    const loud = (1 - far / 60) ** 1.4;
    const pace = car.speed / 7;
    // to the right or the left of where the camera looks
    ease(of.pan.pan, sideOf(car.position));
    run(of, 0.6 + pace * 0.4, loud * (0.14 + pace * 0.2), loud * pace * 0.17);
  });
}

/** Her own car: speed in metres a second. */
export function hearOwnCar(isRunning: boolean, speed: number) {
  if (!context || context.currentTime - carSet < 0.05) return;
  carSet = context.currentTime;
  const pace = Math.abs(speed);
  // the revs climb and drop back with each gear
  const gear = Math.min(3, Math.floor(pace / 5.5));
  const revs = 0.36 + gear * 0.1 + (pace - gear * 5.5) * 0.07;
  // full at town speed, and a third again by the fastest she can go
  const road = Math.min(1, pace / 14) + 0.35 * Math.min(1, Math.max(0, pace - 14) / 7);
  // heard setting off, not only at speed
  const moving = Math.min(1, pace / 3);
  // as it catches, the engine rises once and settles
  const since = context.currentTime - caught;
  const flare = since > 0 ? Math.min(1, since / 0.22) * Math.exp(-Math.max(0, since - 0.22) / 0.8) : 0;
  run(own, revs + flare * 0.3, isRunning && since > 0 ? 0.3 + moving * 0.2 + road * 0.2 + flare * 0.3 : 0, moving * 0.04 + road * 0.1);
  // the tyres: louder and brighter the faster she goes, and nothing at all standing still
  const rolling = moving * (0.4 + 0.6 * road);
  ease(tyres.rubber.gain.gain, rolling * 0.5, 0.15);
  ease(tyres.rubber.tone.frequency, 220 + road * 280, 0.15);
  ease(tyres.air.gain.gain, rolling * road ** 0.5 * 0.3, 0.15);
  ease(tyres.air.tone.frequency, 700 + road * 1300, 0.15);
  // out of the way of whoever is speaking, and slowly back
  const isTalk = isSpeaking();
  ease(car.gain, isTalk ? 0.5 : 1, isTalk ? 0.15 : 0.5);
}

/** Plays one of the recordings once. */
function once(name: keyof typeof recorded, volume: number, delay = 0, pace = 1, into: AudioNode = master) {
  const sound = recorded[name];
  if (!context || !sound) return;
  const source = context.createBufferSource();
  source.buffer = sound;
  source.playbackRate.value = pace;
  const gain = context.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(into);
  source.start(context.currentTime + delay);
}

/** The door takes a moment to get there before it bangs. */
export function playCarDoor(isOpening: boolean) {
  if (isOpening) once('car/door-open', 0.8);
  else once('car/door-close', 0.9, 0.15);
}

/** Every door of the house sounds the same. */
export function playHouseDoor(isOpening: boolean) {
  if (context) master.gain.setValueAtTime(settings.volume, context.currentTime);
  if (isOpening) once('house/door-open', 0.9);
  else once('house/door-close', 0.9, 0.25);
}

/** A low blow felt more than heard. */
function boom(from: number, to: number, volume: number, length: number, delay: number, into: AudioNode) {
  const at = context!.currentTime + delay;
  const oscillator = context!.createOscillator();
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = context!.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume + 0.0001, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(into);
  oscillator.start(at);
  oscillator.stop(at + length);
}

/** Her 4x4: a short turn of the starter, and a big engine catching at once. */
export function playIgnition() {
  if (!context) return;
  // driven hard into a soft ceiling: much louder without cracking, and the growl it adds
  // is heard even on small speakers, which give no real bass
  const drive = context.createWaveShaper();
  drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3));
  drive.oversample = '2x';
  const level = context.createGain();
  level.gain.value = settings.volume;
  drive.connect(level).connect(ceiling);
  // the top taken off and the bottom raised
  const deep = context.createBiquadFilter();
  deep.type = 'lowshelf';
  deep.frequency.value = 300;
  deep.gain.value = 16;
  const smooth = context.createBiquadFilter();
  smooth.type = 'lowpass';
  smooth.frequency.value = 750;
  deep.connect(smooth).connect(drive);
  // not slowed much, or it sounds flooded
  once('car/ignition', 1.3, 0, 0.72, deep);
  boom(80, 36, 0.9, 1.6, 0.95, drive);
  boom(52, 30, 0.6, 2, 1, drive);
  caught = context.currentTime + 1;
}

/** Two soft beeps from a car kept waiting, fainter the further off it is. */
export function playHorn(position: THREE.Vector3) {
  if (!context || !ear) return;
  const loud = Math.max(0, 1 - position.distanceTo(ear.position) / 40) * 0.09;
  for (const [delay, length] of [[0, 0.14], [0.24, 0.3]]) {
    const at = context.currentTime + delay;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.02);
    gain.gain.setValueAtTime(loud, at + length);
    gain.gain.linearRampToValueAtTime(0, at + length + 0.05);
    const soft = context.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 1400;
    soft.connect(gain).connect(outdoors);
    // the two notes of a car horn
    for (const note of [392, 494]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'triangle';
      oscillator.frequency.value = note;
      oscillator.connect(soft);
      oscillator.start(at);
      oscillator.stop(at + length + 0.06);
    }
  }
}
