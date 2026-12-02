// Tower Defence sounds: little Web Audio beeps and noise, no files needed.
import type { Sfx } from './sim';

let ctx: AudioContext | null = null;
let muted = false;
const KEY = 'tower-defence-muted';
try {
  muted = localStorage.getItem(KEY) === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? '1' : '0');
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

function noise(dur: number, vol: number, freq: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, freq / 6), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

// Don't let fast towers play the same sound hundreds of times a second.
const last: Partial<Record<Sfx, number>> = {};
const GAP: Partial<Record<Sfx, number>> = { shoot: 0.07, zap: 0.1, laser: 0.12, pop: 0.05, boom: 0.1, frost: 0.2, flame: 0.15, orb: 0.1, steal: 0.15 };

export function play(s: Sfx) {
  if (muted || !ctx) return;
  const now = ctx.currentTime;
  if (now - (last[s] ?? -1) < (GAP[s] ?? 0)) return;
  last[s] = now;
  switch (s) {
    case 'shoot':
      tone(720 + Math.random() * 120, 0.05, 'square', 0.025, -300);
      break;
    case 'zap':
      noise(0.12, 0.06, 6000);
      tone(1400, 0.1, 'sawtooth', 0.025, -900);
      break;
    case 'laser':
      tone(1500, 0.2, 'sawtooth', 0.03, -1200);
      break;
    case 'boom':
      noise(0.25, 0.12, 900);
      break;
    case 'bigboom':
      noise(0.7, 0.3, 700);
      tone(90, 0.5, 'sine', 0.2, -50);
      break;
    case 'steal':
      tone(500, 0.12, 'triangle', 0.06, -250);
      tone(330, 0.16, 'triangle', 0.06, -150, 0.1);
      break;
    case 'pop':
      tone(420 + Math.random() * 200, 0.07, 'triangle', 0.06, 300);
      break;
    case 'build':
      noise(0.08, 0.1, 1500);
      tone(330, 0.08, 'square', 0.04, 0, 0.04);
      tone(495, 0.1, 'square', 0.04, 0, 0.1);
      break;
    case 'sell':
      tone(880, 0.06, 'square', 0.04);
      tone(1320, 0.1, 'square', 0.04, 0, 0.06);
      break;
    case 'orb':
      tone(990, 0.08, 'sine', 0.06);
      tone(1480, 0.12, 'sine', 0.05, 0, 0.06);
      break;
    case 'escape':
      tone(300, 0.3, 'sawtooth', 0.06, -180);
      break;
    case 'wave':
      tone(392, 0.12, 'square', 0.05);
      tone(523, 0.12, 'square', 0.05, 0, 0.12);
      tone(392, 0.2, 'square', 0.05, 0, 0.24);
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.05, 0, i * 0.14));
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, i * 0.2));
      break;
    case 'frost':
      noise(0.25, 0.04, 8000);
      break;
    case 'flame':
      noise(0.2, 0.04, 1200);
      break;
  }
}
