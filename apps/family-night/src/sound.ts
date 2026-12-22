// Every sound is made here with Web Audio, so there are no files to load.
let ctx: AudioContext | null = null;
let muted = localStorage.getItem('family-night-muted') === '1';

export const isMuted = () => muted;
export function toggleMute(): boolean {
  muted = !muted;
  localStorage.setItem('family-night-muted', muted ? '1' : '0');
  return muted;
}

/** Browsers only allow sound after a tap, so call this from the button. */
export function unlock(): void {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    // No sound on this device.
  }
}

function tone(type: OscillatorType, from: number, to: number, len: number, vol: number, delay = 0): void {
  if (muted || ctx?.state !== 'running') return;
  const at = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(ctx.destination);
  o.start(at);
  o.stop(at + len + 0.02);
}

function noise(len: number, vol: number, freq: number): void {
  if (muted || ctx?.state !== 'running') return;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start();
}

export const push = () => tone('sine', 220, 90, 0.18, 0.4);
export const creak = () => tone('sawtooth', 90 + Math.random() * 50, 150 + Math.random() * 60, 0.13, 0.035);
export const grunt = () => tone('sawtooth', 130, 85, 0.4, 0.09);
export const clunk = () => {
  tone('sine', 150, 45, 0.35, 0.6);
  noise(0.12, 0.5, 700);
};
export const drum = () => noise(0.09, 0.35, 260);
export const tick = () => tone('square', 900, 700, 0.03, 0.05);
export const fanfare = () => {
  [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.16, 0.25, i * 0.13));
  [523, 659, 784, 1047].forEach((f) => tone('triangle', f, f, 0.9, 0.14, 0.42));
};
