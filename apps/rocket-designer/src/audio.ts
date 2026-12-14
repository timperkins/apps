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
  snap: () => noise(0.12, 0.4, 6000, 1500),
  click: () => tone('square', 220, 110, 0.06, 0.12),
  whir: () => tone('sawtooth', 300 + Math.random() * 200, 250, 0.12, 0.03),
  ready: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.25, 0.15, i * 0.12));
  },
  plug: () => {
    tone('square', 180, 90, 0.1, 0.15);
    tone('sine', 880, 1200, 0.1, 0.1, 0.08);
  },
  beep: () => tone('square', 880, 880, 0.12, 0.08),
  boom: () => {
    noise(2.5, 1, 2500, 60);
    tone('sine', 120, 30, 1.5, 0.9);
    noise(3.5, 0.35, 800, 100, 0.3);
  },
  pop: () => {
    tone('sine', 400 + Math.random() * 600, 100, 0.2, 0.12);
    noise(0.3, 0.15, 4000, 500);
  },
  sad: () => tone('triangle', 330, 220, 0.25, 0.12),
};
