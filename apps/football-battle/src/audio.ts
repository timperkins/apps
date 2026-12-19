// Little sound effects made with Web Audio, so there are no sound files to load.

let ctx: AudioContext | null = null;

/** Browsers only allow sound after a tap, so call this from one. */
export function unlockAudio(): void {
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
  if (!ctx) return;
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

function noise(dur: number, vol: number, fromHz: number, toHz: number, delay = 0): void {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(fromHz, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, toHz), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  tap: () => tone('sine', 660, 880, 0.08, 0.15),
  coin: () => {
    tone('square', 988, 988, 0.08, 0.08);
    tone('square', 1319, 1319, 0.25, 0.08, 0.08);
  },
  whistle: () => {
    tone('square', 2100, 2000, 0.18, 0.05);
    tone('square', 2300, 2250, 0.3, 0.05, 0.2);
  },
  hike: () => {
    tone('sawtooth', 180, 140, 0.12, 0.12);
    noise(0.1, 0.25, 3000, 800);
  },
  throw: () => noise(0.25, 0.25, 2500, 400),
  catch: () => tone('triangle', 300, 600, 0.1, 0.2),
  tackle: () => {
    noise(0.25, 0.6, 1200, 80);
    tone('sine', 140, 50, 0.25, 0.5);
  },
  juke: () => tone('sine', 500, 1200, 0.12, 0.1),
  drop: () => tone('triangle', 330, 200, 0.2, 0.12),
  cheer: () => {
    noise(2.2, 0.35, 3500, 900);
    [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.3, 0.12, i * 0.12));
  },
  boo: () => {
    noise(1.2, 0.2, 700, 200);
    tone('sawtooth', 160, 110, 0.8, 0.06);
  },
  kick: () => {
    tone('sine', 200, 60, 0.15, 0.5);
    noise(0.1, 0.4, 2000, 300);
  },
};
