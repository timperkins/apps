// Tiny sound effects made with Web Audio, so there are no sound files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('dino.muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  localStorage.setItem('dino.muted', m ? '1' : '0');
}

/** Browsers only allow sound after a tap or key press, so call this from one. */
export function unlockAudio(): void {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number): void {
  if (!ctx || muted) return;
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
  src.start();
}

export const sfx = {
  chomp: () => {
    tone('square', 320, 90, 0.09, 0.12);
    noise(0.08, 0.25, 1800);
  },
  roar: () => {
    tone('sawtooth', 170, 55, 0.7, 0.22);
    tone('sawtooth', 120, 45, 0.75, 0.15, 0.03);
    noise(0.6, 0.35, 700);
  },
  poof: () => noise(0.25, 0.3, 2500),
  pickup: () => tone('sine', 520, 780, 0.08, 0.12),
  coin: () => {
    tone('sine', 988, 988, 0.08, 0.15);
    tone('sine', 1319, 1319, 0.18, 0.15, 0.08);
  },
  buy: () => {
    tone('triangle', 523, 523, 0.1, 0.18);
    tone('triangle', 659, 659, 0.1, 0.18, 0.1);
    tone('triangle', 784, 784, 0.22, 0.18, 0.2);
  },
  hurt: () => tone('triangle', 200, 80, 0.15, 0.2),
  nope: () => tone('square', 160, 140, 0.15, 0.08),
  heal: () => tone('sine', 660, 880, 0.12, 0.05),
};
