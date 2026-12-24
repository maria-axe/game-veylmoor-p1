import { settings } from '../menu/settings';

let context: AudioContext | null = null;
let noise: AudioBuffer;

/** Chamar no clique de "Novo jogo": o navegador só libera som depois de um toque. */
export function unlockClick() {
  if (context) return;
  context = new AudioContext();
  noise = context.createBuffer(1, context.sampleRate * 0.1, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

/** Estalo de interruptor: a batida seca da tecla e, logo depois, a mola assentando. */
export function playSwitch(on: boolean) {
  if (!context) return;
  const burst = (delay: number, type: BiquadFilterType, frequency: number, volume: number, length: number) => {
    const at = context!.currentTime + delay;
    const source = context!.createBufferSource();
    source.buffer = noise;
    const filter = context!.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 1.5;
    const gain = context!.createGain();
    gain.gain.setValueAtTime(volume * settings.volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(context!.destination);
    source.start(at, 0, length);
  };
  const pitch = on ? 1 : 0.8; // apagar soa um pouco mais grave
  burst(0, 'bandpass', 2600 * pitch, 0.9, 0.018);
  burst(0, 'lowpass', 420 * pitch, 0.8, 0.045);
  burst(0.038, 'bandpass', 4200 * pitch, 0.35, 0.012);
}

/** Nota que vai sumindo: o "ding" do elevador. */
function tone(type: OscillatorType, frequency: number, volume: number, length: number, delay = 0) {
  if (!context) return;
  const at = context.currentTime + delay;
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume * settings.volume + 0.0001, at + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

export function playDing() {
  tone('sine', 880, 0.18, 1.1);
  tone('sine', 660, 0.14, 1.3, 0.22);
}

/** Zumbido grave do motor enquanto o elevador anda. */
export function playMotor(seconds: number) {
  tone('sawtooth', 52, 0.035, seconds);
  tone('sine', 104, 0.08, seconds);
}
