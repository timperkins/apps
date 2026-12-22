// Soft, synthesised sounds for the zen backgrounds (Web Audio, no sound files). Everything is
// quiet by default and starts only after a tap, as browsers require.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('bubbles:muted') === '1';
const noiseCache = new Map<string, AudioBuffer>();

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  localStorage.setItem('bubbles:muted', value ? '1' : '0');
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.2);
}

/** The shared audio context, created and resumed on a user gesture. */
export function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

function noise(kind: 'pink' | 'brown'): AudioBuffer {
  const a = audio()!;
  const key = kind;
  const cached = noiseCache.get(key);
  if (cached) return cached;
  const length = a.ctx.sampleRate * 4;
  const buffer = a.ctx.createBuffer(1, length, a.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (kind === 'pink') {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.2;
    } else {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
  }
  noiseCache.set(key, buffer);
  return buffer;
}

/** A looping filtered noise bed. Returns its gain and filter so a scene can swell it. */
export function noiseBed(kind: 'pink' | 'brown', filter: BiquadFilterType, freq: number, level: number) {
  const a = audio();
  if (!a) return null;
  const src = a.ctx.createBufferSource();
  src.buffer = noise(kind);
  src.loop = true;
  const f = a.ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const gain = a.ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(level, a.ctx.currentTime, 1.2);
  src.connect(f).connect(gain).connect(a.out);
  src.start();
  return {
    gain,
    filter: f,
    ctx: a.ctx,
    stop() {
      gain.gain.setTargetAtTime(0, a.ctx.currentTime, 0.4);
      setTimeout(() => src.stop(), 1500);
    },
  };
}

/** A water drop: a sine that falls in pitch. */
export function plop(size = 1) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = 'sine';
  const start = 700 + Math.random() * 500;
  osc.frequency.setValueAtTime(start / Math.sqrt(size), t);
  osc.frequency.exponentialRampToValueAtTime((start / 3.2) / Math.sqrt(size), t + 0.16);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.22 * Math.min(size, 1.4), t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  osc.connect(gain).connect(a.out);
  osc.start(t);
  osc.stop(t + 0.4);
}

/** A tiny raindrop tick. */
export function drip() {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  const f = 1800 + Math.random() * 2200;
  osc.frequency.setValueAtTime(f, t);
  osc.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.05);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.025, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  osc.connect(gain).connect(a.out);
  osc.start(t);
  osc.stop(t + 0.1);
}

/** A soft splash of foam. */
export function splash() {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  const src = a.ctx.createBufferSource();
  src.buffer = noise('pink');
  const f = a.ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(2600, t);
  f.frequency.exponentialRampToValueAtTime(700, t + 0.8);
  f.Q.value = 0.7;
  const gain = a.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.35, t + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
  src.connect(f).connect(gain).connect(a.out);
  src.start(t, Math.random() * 3);
  src.stop(t + 1.2);
}

/** Pentatonic notes for the chimes, low to high. */
export const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];

/** A wind-chime bell: a few inharmonic partials ringing down. */
export function chime(freq: number, level = 0.1) {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  for (const [ratio, amp, decay] of [
    [1, 1, 3.2],
    [2.76, 0.45, 1.6],
    [5.4, 0.2, 0.8],
  ] as const) {
    const osc = a.ctx.createOscillator();
    const gain = a.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq * ratio;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level * amp, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(gain).connect(a.out);
    osc.start(t);
    osc.stop(t + decay + 0.1);
  }
}
