// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('monster-truck-smash-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('monster-truck-smash-muted', m ? '1' : '0');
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
  crush: (big = false) => {
    noise(big ? 0.45 : 0.3, big ? 0.35 : 0.28, big ? 900 : 1600);
    tone(big ? 160 : 220, 50, big ? 0.35 : 0.22, 'square', 0.1);
  },
  glass: () => {
    for (let i = 0; i < 3; i++) tone(2400 + Math.random() * 1600, 1800, 0.08, 'triangle', 0.04, i * 0.03);
  },
  coin: () => {
    tone(988, 988, 0.06, 'square', 0.06);
    tone(1319, 1319, 0.12, 'square', 0.06, 0.06);
  },
  flip: () => [523, 784, 1047].forEach((f, i) => tone(f, f * 1.02, 0.14, 'triangle', 0.12, i * 0.08)),
  land: () => noise(0.18, 0.25, 500),
  crash: () => {
    noise(0.8, 0.4, 700);
    tone(180, 40, 0.6, 'sawtooth', 0.12);
  },
  nitro: () => {
    noise(0.5, 0.2, 3000);
    tone(200, 600, 0.4, 'sawtooth', 0.06);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  buy: () => [660, 880, 1320].forEach((f, i) => tone(f, f, 0.1, 'square', 0.07, i * 0.07)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};

/** A low engine hum whose pitch follows the truck's speed. */
let eng: { o: OscillatorNode; g: GainNode } | null = null;
export function engine(on: boolean, rev = 0) {
  if (!ctx) return;
  if (!on || muted) {
    if (eng) {
      eng.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      const e = eng;
      eng = null;
      setTimeout(() => e.o.stop(), 300);
    }
    return;
  }
  if (!eng) {
    const o = ctx.createOscillator(),
      g = ctx.createGain(),
      f = ctx.createBiquadFilter();
    o.type = 'sawtooth';
    f.type = 'lowpass';
    f.frequency.value = 500;
    g.gain.value = 0;
    o.connect(f).connect(g).connect(ctx.destination);
    o.start();
    eng = { o, g };
  }
  eng.o.frequency.setTargetAtTime(45 + rev * 75, ctx.currentTime, 0.08);
  eng.g.gain.setTargetAtTime(0.035 + rev * 0.03, ctx.currentTime, 0.08);
}
