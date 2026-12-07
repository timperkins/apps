// Little made-up sound effects with Web Audio, no files.
const MUTE_KEY = 'booty-man-muted';
let ctx: AudioContext | null = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';
const lastAt = new Map<string, number>();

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

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq = 1200, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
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

export function play(s: string) {
  if (muted || !ctx) return;
  // Don't stack the same sound many times in one moment.
  const now = performance.now();
  if (now - (lastAt.get(s) ?? 0) < 45) return;
  lastAt.set(s, now);
  switch (s) {
    case 'zap': tone(880, 0.12, 'square', 0.04, 600); break;
    case 'zap2': tone(660, 0.12, 'sawtooth', 0.035, 900); break;
    case 'bonk': noise(0.08, 0.12, 700); tone(220, 0.08, 'triangle', 0.08, -80); break;
    case 'hit': tone(320, 0.06, 'square', 0.04, -120); break;
    case 'pop': tone(500, 0.1, 'triangle', 0.08, 500); noise(0.08, 0.05, 2000); break;
    case 'hurt': tone(240, 0.22, 'sawtooth', 0.07, -140); break;
    case 'down': tone(400, 0.5, 'triangle', 0.08, -320); break;
    case 'coin': tone(1320, 0.07, 'square', 0.04); tone(1760, 0.1, 'square', 0.04, 0, 0.06); break;
    case 'mp': tone(700 + Math.random() * 200, 0.08, 'sine', 0.06, 300); break;
    case 'ready': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, 0, i * 0.07)); break;
    case 'special': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'sine', 0.08, 0, i * 0.06)); break;
    case 'poof': noise(0.4, 0.08, 3000); tone(900, 0.3, 'sine', 0.05, -700); break;
    case 'heal': tone(660, 0.12, 'sine', 0.07, 200); tone(990, 0.15, 'sine', 0.06, 0, 0.1); break;
    case 'shield': tone(1200, 0.2, 'sine', 0.06, -600); break;
    case 'roar': tone(90, 0.7, 'sawtooth', 0.12, 40); noise(0.6, 0.1, 400); break;
    case 'thud': noise(0.3, 0.2, 300); tone(70, 0.3, 'sine', 0.15, -30); break;
    case 'bubble': tone(500, 0.1, 'sine', 0.05, 400); break;
    case 'throw': noise(0.15, 0.06, 1500); break;
    case 'fire': noise(0.3, 0.1, 900); break;
    case 'dark': tone(200, 0.18, 'sawtooth', 0.04, 200); break;
    case 'teleport': tone(300, 0.3, 'sine', 0.06, 900); break;
    case 'beam': tone(150, 1.2, 'sawtooth', 0.05, 80); break;
    case 'click': tone(1000, 0.04, 'square', 0.06); break;
    case 'fanfare': [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.05, 0, i * 0.1)); break;
    case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, 0, i * 0.12)); break;
    case 'place': tone(523, 0.15, 'triangle', 0.06); tone(784, 0.25, 'triangle', 0.06, 0, 0.12); break;
    case 'tap': tone(700, 0.04, 'square', 0.04); break;
    case 'slash': noise(0.12, 0.1, 2600); tone(900, 0.12, 'sine', 0.05, -500); break;
    case 'powerup': [660, 880, 1320].forEach((f, i) => tone(f, 0.1, 'triangle', 0.07, 0, i * 0.05)); break;
    case 'fling': tone(200, 0.9, 'sine', 0.09, 1400); noise(0.8, 0.07, 1800); break;
    case 'land': noise(0.25, 0.12, 500); tone(120, 0.2, 'sine', 0.1, -40); break;
    case 'chest': [392, 523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, 0, i * 0.08)); break;
    case 'buy': tone(880, 0.08, 'square', 0.05); tone(1320, 0.14, 'square', 0.05, 0, 0.08); break;
    case 'no': tone(200, 0.15, 'square', 0.05, -50); break;
    case 'talk': tone(400 + Math.random() * 300, 0.03, 'square', 0.02); break;
  }
}
