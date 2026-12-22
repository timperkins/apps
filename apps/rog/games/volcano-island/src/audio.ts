// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('volcano-island-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('volcano-island-muted', m ? '1' : '0');
}

/** Call from a tap so phones let sound play. */
export function unlockAudio() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType, vol = 0.15, delay = 0) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.2, lp = 1200) {
  if (muted || !ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  s.buffer = buf;
  f.type = 'lowpass';
  f.frequency.value = lp;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start();
}

export const sfx = {
  chop: () => {
    noise(0.08, 0.25, 1800);
    tone(220, 140, 0.08, 'square', 0.06);
  },
  pick: () => tone(700, 1000, 0.08, 'triangle', 0.08),
  give: () => [392, 523].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.1, i * 0.08)),
  build: () => [0, 0.12, 0.24].forEach(d => (noise(0.06, 0.25, 1500), tone(180, 120, 0.08, 'square', 0.07, d))),
  done: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.12, i * 0.1)),
  whistle: () => tone(1400, 500, BOMB_WHISTLE, 'sine', 0.05),
  thud: (v = 1) => {
    noise(0.4, 0.35 * v, 500);
    tone(120, 40, 0.35, 'sine', 0.25 * v);
  },
  ouch: () => tone(500, 180, 0.3, 'sawtooth', 0.08),
  rumble: () => {
    noise(1.2, 0.35, 220);
    tone(60, 35, 1.1, 'sine', 0.25);
  },
  boom: () => {
    noise(2.5, 0.6, 400);
    tone(90, 25, 2.2, 'sawtooth', 0.25);
  },
  sail: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.12, i * 0.14)),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
};

const BOMB_WHISTLE = 1.5;
