// Small synthesized sound effects (no audio files).
let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const setMuted = (m: boolean) => void (muted = m);
export const isMuted = () => muted;

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number) {
  const a = ac();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export function sfx(name: string) {
  switch (name) {
    case 'scoop':
      tone(180 + Math.random() * 60, 0.09, 'sine', 0.12, 140);
      noise(0.06, 0.05, 900);
      break;
    case 'buy':
      tone(520, 0.08, 'triangle', 0.1);
      tone(780, 0.14, 'triangle', 0.1, 0, 0.08);
      break;
    case 'upgrade':
      [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 'triangle', 0.09, 0, i * 0.07));
      break;
    case 'bomb':
      noise(0.5, 0.35, 900);
      [700, 1000, 1400].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.06));
      break;
    case 'frenzy':
      [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'sawtooth', 0.06, 0, i * 0.07));
      break;
    case 'whoosh':
      noise(0.6, 0.12, 500);
      break;
    case 'erupt':
      noise(1.6, 0.7, 350);
      tone(70, 1.4, 'sawtooth', 0.25, -30);
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, 0, 0.6 + i * 0.12));
      break;
    case 'nope':
      tone(200, 0.12, 'square', 0.05, -60);
      break;
  }
}
