import { settings } from '../menu/settings';

/** Chuva na cabana, gerada por código: chiado da chuva, água correndo na calha e pingos. */
export function createStorm() {
  let context: AudioContext | null = null;
  let master: GainNode;
  let dripTimer = 0;

  /** Ruído em repetição, filtrado numa faixa de frequências. */
  const noise = (buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number, volume: number) => {
    const source = context!.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context!.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context!.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start(0, Math.random() * buffer.duration);
    return filter;
  };

  /** Oscila devagar uma frequência, para a água não soar parada. */
  const wobble = (target: AudioParam, speed: number, depth: number) => {
    const oscillator = context!.createOscillator();
    oscillator.frequency.value = speed;
    const amount = context!.createGain();
    amount.gain.value = depth;
    oscillator.connect(amount).connect(target);
    oscillator.start();
  };

  let noiseBuffer: AudioBuffer;

  /** Um pingo: estalo curtíssimo de ruído, sem nota, para não soar como pio. */
  const drip = () => {
    const at = context!.currentTime;
    const source = context!.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context!.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900 + Math.random() * 1600;
    filter.Q.value = 1.2;
    const gain = context!.createGain();
    gain.gain.setValueAtTime(0.05 + Math.random() * 0.12, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.012 + Math.random() * 0.02);
    const pan = context!.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    source.connect(filter).connect(gain).connect(pan).connect(master);
    source.start(at, Math.random() * 3, 0.05);
    dripTimer = window.setTimeout(drip, 60 + Math.random() * 300);
  };

  return {
    /** O navegador só libera som depois de um clique ou toque. */
    start() {
      if (context) return;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = settings.volume;
      master.connect(context.destination);
      const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      noiseBuffer = buffer;
      noise(buffer, 'lowpass', 1800, 0.5, 0.09); // chuva ao redor
      noise(buffer, 'highpass', 5000, 0.5, 0.015); // chiado nas folhas
      wobble(noise(buffer, 'bandpass', 900, 7, 0.16).frequency, 5.3, 160); // água na calha
      wobble(noise(buffer, 'bandpass', 1500, 10, 0.08).frequency, 7.7, 260);
      drip();
    },
    thunder(delay: number) {
      if (!context) return;
      const at = context.currentTime + delay;
      const source = context.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(1.4, at + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 2.8);
      source.connect(filter).connect(gain).connect(master);
      source.start();
      source.stop(at + 2.9);
    },
    updateVolume() {
      if (context) master.gain.value = settings.volume;
    },
    stop() {
      clearTimeout(dripTimer);
      context?.close();
      context = null;
    },
  };
}
