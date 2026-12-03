// Made-up sound effects for Shadowpaw (Web Audio beeps and noise, no files).
export type Sound =
  | 'step'
  | 'gem'
  | 'treasure'
  | 'card'
  | 'door'
  | 'huh'
  | 'spotted'
  | 'busted'
  | 'win'
  | 'smoke'
  | 'squeak'
  | 'zap'
  | 'click'
  | 'switch'
  | 'star'
  | 'nope'
  | 'hide';

const MUTE_KEY = 'shadowpaw-muted';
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
  if (m) stopSiren();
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
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, delay = 0, type: BiquadFilterType = 'lowpass') {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export function play(s: Sound) {
  if (muted || !ctx) return;
  switch (s) {
    case 'step':
      noise(0.05, 0.12, 900);
      break;
    case 'gem':
      tone(1320, 0.08, 'square', 0.06);
      tone(1760, 0.14, 'square', 0.06, 0, 0.06);
      break;
    case 'treasure':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, 0, i * 0.08));
      tone(2093, 0.5, 'sine', 0.06, 0, 0.42);
      break;
    case 'card':
      tone(880, 0.07, 'square', 0.06);
      tone(1175, 0.1, 'square', 0.06, 0, 0.07);
      break;
    case 'door':
      noise(0.35, 0.15, 500);
      tone(180, 0.3, 'sawtooth', 0.05, 120);
      break;
    case 'huh':
      tone(420, 0.18, 'triangle', 0.1, 220);
      break;
    case 'spotted':
      tone(880, 0.12, 'square', 0.1);
      tone(1175, 0.25, 'square', 0.1, 0, 0.1);
      break;
    case 'busted':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'sawtooth', 0.09, 0, i * 0.17));
      break;
    case 'win':
      [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.13, 0, i * 0.11));
      break;
    case 'smoke':
      noise(0.9, 0.3, 1400);
      tone(140, 0.4, 'sine', 0.1, -60);
      break;
    case 'squeak':
      tone(1500, 0.12, 'sine', 0.12, 700);
      tone(1900, 0.16, 'sine', 0.1, -500, 0.12);
      break;
    case 'zap':
      tone(1800, 0.3, 'sawtooth', 0.06, -1500);
      noise(0.3, 0.12, 4000, 0, 'highpass');
      break;
    case 'click':
      tone(660, 0.05, 'square', 0.05);
      break;
    case 'switch':
      tone(300, 0.06, 'square', 0.08);
      tone(200, 0.2, 'square', 0.06, -80, 0.06);
      break;
    case 'star':
      tone(1047, 0.12, 'triangle', 0.12);
      tone(1568, 0.25, 'triangle', 0.1, 0, 0.08);
      break;
    case 'nope':
      tone(200, 0.15, 'square', 0.07);
      break;
    case 'hide':
      noise(0.15, 0.1, 2400, 0, 'bandpass');
      break;
  }
}

// The alarm siren: a wobbling tone that keeps going until stopSiren().
let siren: { o: OscillatorNode; lfo: OscillatorNode; g: GainNode } | null = null;
export function startSiren() {
  if (muted || !ctx || siren) return;
  const o = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lg = ctx.createGain();
  const g = ctx.createGain();
  o.type = 'square';
  o.frequency.value = 700;
  lfo.frequency.value = 2.2;
  lg.gain.value = 220;
  lfo.connect(lg).connect(o.frequency);
  g.gain.value = 0.035;
  o.connect(g).connect(ctx.destination);
  o.start();
  lfo.start();
  siren = { o, lfo, g };
}
export function stopSiren() {
  if (!siren || !ctx) return;
  const s = siren;
  siren = null;
  s.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
  s.o.stop(ctx.currentTime + 0.3);
  s.lfo.stop(ctx.currentTime + 0.3);
}
