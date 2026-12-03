// Made-up sound effects with Web Audio, no sound files needed.
export type Sound = 'splash' | 'hook' | 'zap' | 'reel' | 'coin' | 'buy' | 'tap' | 'snap' | 'giant' | 'caught' | 'new' | 'deny' | 'win' | 'bubble' | 'tension';

const MUTE_KEY = 'leviathan-lure-muted';
let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, delay = 0, slideTo?: number) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.1, freq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export function play(s: Sound) {
  if (!ctx || muted) return;
  switch (s) {
    case 'splash': noise(0.5, 0.25, 900); tone(300, 0.3, 'sine', 0.06, 0, 80); break;
    case 'hook': tone(660, 0.08, 'triangle', 0.1); tone(990, 0.12, 'triangle', 0.08, 0.06); break;
    case 'zap': tone(1400, 0.25, 'sawtooth', 0.06, 0, 120); noise(0.2, 0.12, 4000); break;
    case 'reel': for (let i = 0; i < 5; i++) tone(500 + i * 60, 0.04, 'square', 0.03, i * 0.04); break;
    case 'coin': tone(1320, 0.06, 'square', 0.04); tone(1760, 0.12, 'square', 0.04, 0.05); break;
    case 'buy': tone(523, 0.08, 'triangle', 0.08); tone(659, 0.08, 'triangle', 0.08, 0.07); tone(784, 0.16, 'triangle', 0.08, 0.14); break;
    case 'tap': tone(700, 0.04, 'triangle', 0.05); break;
    case 'snap': noise(0.25, 0.3, 3000); tone(200, 0.3, 'sawtooth', 0.08, 0, 60); break;
    case 'giant': tone(70, 1.2, 'sawtooth', 0.1, 0, 40); tone(110, 1, 'sine', 0.12, 0.1, 50); break;
    case 'caught': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.09, i * 0.1)); break;
    case 'new': [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.14, 'square', 0.04, i * 0.07)); break;
    case 'deny': tone(200, 0.15, 'square', 0.05); tone(150, 0.2, 'square', 0.05, 0.12); break;
    case 'win': [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, i * 0.14)); break;
    case 'bubble': tone(400 + Math.random() * 400, 0.08, 'sine', 0.04, 0, 900); break;
    case 'tension': tone(120 + Math.random() * 30, 0.06, 'square', 0.025); break;
  }
}
