// All sounds are made with Web Audio; there are no sound files.

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;
let muted = localStorage.getItem('star-wars-muted') === '1';
let musicTimer = 0;

/** Browsers only allow sound after a tap or key press, so call this from one. */
export function wake(): void {
  if (!ctx) {
    ctx = new AudioContext();
    const squash = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.6;
    out.connect(squash).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') void ctx.resume();
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): void {
  muted = !muted;
  localStorage.setItem('star-wars-muted', muted ? '1' : '0');
  if (ctx) out.gain.value = muted ? 0 : 0.6;
}

function tone(type: OscillatorType, from: number, to: number, len: number, vol: number, delay = 0): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

function hiss(freq: number, to: number, len: number, vol: number, delay = 0, type: BiquadFilterType = 'lowpass'): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5);
  s.stop(t + len + 0.02);
}

/** A rude noise for the butt slam. */
function toot(delay: number, len: number): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(130, t);
  o.frequency.linearRampToValueAtTime(75, t + len * 0.6);
  o.frequency.linearRampToValueAtTime(115, t + len);
  const flap = ctx.createOscillator();
  flap.type = 'square';
  flap.frequency.setValueAtTime(34, t);
  flap.frequency.linearRampToValueAtTime(19, t + len);
  const depth = ctx.createGain();
  depth.gain.value = 0.16;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.17, t);
  g.gain.setValueAtTime(0.17, t + len * 0.85);
  g.gain.linearRampToValueAtTime(0, t + len);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 750;
  flap.connect(depth).connect(g.gain);
  o.connect(f).connect(g).connect(out);
  o.start(t);
  flap.start(t);
  o.stop(t + len);
  flap.stop(t + len);
}

// Many blocks can break in one frame; one crunch at a time is enough.
const last: Record<string, number> = {};
function limited(name: string, gap: number): boolean {
  const now = performance.now();
  if (now - (last[name] ?? -1e9) < gap) return false;
  last[name] = now;
  return true;
}

export const sfx = {
  laser: () => limited('laser', 70) && tone('sawtooth', 1500, 240, 0.15, 0.1),
  blob: () => tone('square', 300, 520, 0.14, 0.05),
  swing: () => {
    tone('sawtooth', 140, 330, 0.2, 0.08);
    hiss(900, 2600, 0.16, 0.12, 0, 'bandpass');
  },
  blade: () => {
    tone('sawtooth', 420, 180, 0.28, 0.07);
    hiss(2400, 800, 0.22, 0.1, 0, 'bandpass');
  },
  slice: () => hiss(3000, 900, 0.12, 0.2, 0, 'bandpass'),
  throw: () => tone('sine', 300, 720, 0.16, 0.13),
  missile: () => hiss(500, 2600, 0.5, 0.25, 0, 'bandpass'),
  deflect: () => tone('triangle', 1900, 900, 0.18, 0.2),
  jump: () => tone('sine', 260, 560, 0.15, 0.12),
  block: () => limited('block', 45) && hiss(1500, 180, 0.24, 0.32),
  crack: () => limited('crack', 60) && hiss(2600, 700, 0.07, 0.16),
  boom: () => {
    if (!limited('boom', 60)) return;
    hiss(1300, 60, 0.55, 0.55);
    tone('sine', 130, 34, 0.45, 0.45);
  },
  hurt: () => limited('hurt', 90) && tone('square', 330, 130, 0.13, 0.09),
  ko: () => {
    tone('square', 620, 90, 0.7, 0.13);
    tone('sine', 900, 120, 0.8, 0.15);
  },
  back: () => tone('triangle', 330, 660, 0.3, 0.12),
  heal: () => [523, 659, 880].forEach((f, i) => tone('triangle', f, f, 0.18, 0.18, i * 0.08)),
  botDown: () => {
    tone('square', 900, 90, 0.3, 0.09);
    hiss(1800, 200, 0.3, 0.25);
  },
  boing: () => {
    for (let i = 0; i < 4; i++) tone('triangle', 170 + i * 120, 420 + i * 190, 0.14, 0.22, i * 0.085);
  },
  whistle: () => tone('sine', 1500, 330, 0.8, 0.17),
  slam: () => {
    hiss(1000, 40, 1, 0.8);
    tone('sine', 110, 25, 0.8, 0.8);
    toot(0.22, 0.75);
  },
  upgrade: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.2, 0.09, i * 0.09)),
  pick: () => [440, 660].forEach((f, i) => tone('triangle', f, f, 0.14, 0.2, i * 0.07)),
  win: () => [392, 392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.26, 0.09, i * 0.14)),
  lose: () => [440, 392, 349, 262].forEach((f, i) => tone('triangle', f, f * 0.94, 0.4, 0.2, i * 0.26)),
};

// An original march: a marching bass with a brass-like tune on top.
const BASS = [98, 98, 117, 98, 131, 131, 117, 87];
const TUNE = [392, 0, 0, 466, 523, 0, 466, 392, 349, 0, 392, 0, 294, 0, 0, 0, 392, 0, 0, 466, 587, 0, 523, 466, 523, 0, 440, 0, 392, 0, 0, 0];

export function music(on: boolean): void {
  clearInterval(musicTimer);
  musicTimer = 0;
  if (!on) return;
  let step = 0;
  musicTimer = window.setInterval(() => {
    if (ctx?.state !== 'running' || document.hidden) return;
    if (step % 2 === 0) tone('triangle', BASS[(step >> 2) % BASS.length], BASS[(step >> 2) % BASS.length], 0.2, 0.15);
    if (step % 4 === 2) hiss(6000, 4000, 0.05, 0.05, 0, 'highpass');
    const n = TUNE[step % TUNE.length];
    // Every other round is only drums and bass, so the tune doesn't wear out.
    if (n && Math.floor(step / TUNE.length) % 2 === 0) tone('sawtooth', n, n, 0.26, 0.028);
    step++;
  }, 150);
}
