// Tiny made-up sound effects (Web Audio beeps and noise), no files needed.
export type Sound = 'start' | 'blip' | 'tap' | 'bad' | 'win' | 'jump' | 'land' | 'tick' | 'crumble' | 'splash';

let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem('lava-leap-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('lava-leap-muted', m ? '1' : '0');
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

/** `n` nudges the pitch up for streaks (arrow 3 of 5 sounds higher than arrow 1). */
export function play(s: Sound, n = 0) {
  if (muted || !ctx) return;
  switch (s) {
    case 'start':
      tone(392, 0.12, 'square', 0.06);
      tone(523, 0.12, 'square', 0.06, 0, 0.1);
      tone(659, 0.2, 'square', 0.06, 0, 0.2);
      break;
    case 'blip':
      tone(500 + Math.min(n, 12) * 60, 0.08, 'square', 0.05);
      break;
    case 'tap':
      tone(300 + n * 500, 0.05, 'triangle', 0.08);
      break;
    case 'bad':
      tone(160, 0.25, 'sawtooth', 0.07, -60);
      break;
    case 'win':
      tone(660, 0.1, 'square', 0.06);
      tone(880, 0.16, 'square', 0.06, 0, 0.08);
      break;
    case 'jump':
      tone(250, 0.3, 'sine', 0.1, 500, 0.05);
      break;
    case 'land':
      noise(0.12, 0.2, 900);
      break;
    case 'tick':
      tone(1200, 0.04, 'square', 0.05);
      break;
    case 'crumble':
      noise(0.6, 0.3, 700);
      tone(500, 0.6, 'triangle', 0.08, -380);
      break;
    case 'splash':
      noise(0.9, 0.45, 2500);
      tone(120, 0.5, 'sine', 0.15, -60);
      break;
  }
}
