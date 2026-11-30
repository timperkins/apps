// Tiny made-up sound effects (Web Audio beeps and noise), no files needed.
export type Sound = 'punch' | 'bigHit' | 'jump' | 'ko' | 'special' | 'count' | 'go' | 'crumble' | 'warn' | 'pickup' | 'win' | 'lose' | 'tap' | 'fire' | 'freeze' | 'blink';

const MUTE_KEY = 'monster-brawl-muted';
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

export function play(s: Sound) {
  if (muted || !ctx) return;
  switch (s) {
    case 'punch': noise(0.08, 0.35, 900); tone(160, 0.08, 'square', 0.08, -80); break;
    case 'bigHit': noise(0.18, 0.5, 700); tone(120, 0.2, 'sawtooth', 0.12, -70); break;
    case 'jump': tone(330, 0.12, 'square', 0.05, 330); break;
    case 'ko': tone(700, 0.5, 'sawtooth', 0.1, -600); noise(0.4, 0.3, 500, 0.05); break;
    case 'special': tone(500, 0.15, 'triangle', 0.1, 400); break;
    case 'fire': noise(0.25, 0.3, 2000); tone(220, 0.2, 'sawtooth', 0.06, -100); break;
    case 'freeze': tone(1400, 0.3, 'sine', 0.08, -600); tone(1800, 0.25, 'sine', 0.05, -900, 0.05); break;
    case 'blink': tone(300, 0.15, 'sine', 0.1, 900); break;
    case 'count': tone(520, 0.15, 'square', 0.08); break;
    case 'go': tone(780, 0.35, 'square', 0.1); tone(1040, 0.35, 'square', 0.06, 0, 0.05); break;
    case 'crumble': noise(0.3, 0.12, 400); break;
    case 'warn': tone(440, 0.2, 'square', 0.07); tone(440, 0.2, 'square', 0.07, 0, 0.3); break;
    case 'pickup': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, 'triangle', 0.08, 0, i * 0.06)); break;
    case 'win': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, 0, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.18)); break;
    case 'tap': tone(660, 0.05, 'square', 0.04); break;
  }
}
