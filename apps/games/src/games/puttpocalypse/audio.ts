// Made-up sound effects with Web Audio (beeps, sweeps and noise), so there are no sound files.
export type Sound =
  | 'putt'
  | 'wall'
  | 'bumper'
  | 'portal'
  | 'water'
  | 'lava'
  | 'void'
  | 'sink'
  | 'ace'
  | 'boost'
  | 'lip'
  | 'spin'
  | 'click'
  | 'cheer';

let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem('puttpocalypse-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('puttpocalypse-muted', m ? '1' : '0');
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
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, delay = 0, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

const lastAt: Partial<Record<Sound, number>> = {};

/** vol 0..1 scales the loudness (e.g. how hard the ball hit a wall). */
export function play(s: Sound, vol = 1) {
  if (muted || !ctx) return;
  const now = ctx.currentTime;
  if ((s === 'wall' || s === 'spin') && now - (lastAt[s] ?? 0) < 0.05) return;
  lastAt[s] = now;
  const v = Math.max(0.15, Math.min(1, vol));
  switch (s) {
    case 'putt':
      tone(180, 0.08, 'triangle', 0.35 * v, -80);
      noise(0.05, 0.4 * v, 2500, 0, 2);
      break;
    case 'wall':
      tone(320, 0.05, 'square', 0.08 * v, -120);
      noise(0.04, 0.25 * v, 1400);
      break;
    case 'bumper':
      tone(520, 0.18, 'sine', 0.3, 500);
      tone(780, 0.12, 'triangle', 0.15, 300, 0.02);
      break;
    case 'portal':
      tone(200, 0.35, 'sawtooth', 0.1, 1400);
      tone(400, 0.3, 'sine', 0.15, 1600, 0.05);
      break;
    case 'water':
      noise(0.5, 0.5, 600, 0, 0.7);
      tone(300, 0.25, 'sine', 0.2, -200, 0.05);
      break;
    case 'lava':
      noise(0.7, 0.55, 900, 0, 0.5);
      tone(120, 0.5, 'sawtooth', 0.12, -60);
      break;
    case 'void':
      tone(600, 0.8, 'sine', 0.25, -560);
      tone(900, 0.6, 'triangle', 0.1, -850, 0.1);
      break;
    case 'sink':
      tone(300, 0.08, 'triangle', 0.3, -100);
      [660, 880, 1100].forEach((f, i) => tone(f, 0.18, 'sine', 0.22, 0, 0.1 + i * 0.09));
      break;
    case 'ace':
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'square', 0.12, 0, i * 0.11));
      noise(1.2, 0.18, 3000, 0.3, 0.4);
      break;
    case 'boost':
      tone(220, 0.25, 'sawtooth', 0.12, 900);
      break;
    case 'lip':
      tone(700, 0.1, 'sine', 0.2, -300);
      tone(500, 0.12, 'sine', 0.15, -200, 0.08);
      break;
    case 'spin':
      tone(140, 0.12, 'square', 0.15 * v, -40);
      noise(0.08, 0.3 * v, 800);
      break;
    case 'click':
      tone(880, 0.05, 'triangle', 0.15);
      break;
    case 'cheer':
      noise(1.4, 0.25, 1800, 0, 0.3);
      [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, 0, i * 0.12));
      break;
  }
}
