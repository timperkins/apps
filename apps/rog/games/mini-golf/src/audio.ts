// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('mini-golf-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('mini-golf-muted', m ? '1' : '0');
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
  hit: (p: number) => {
    noise(0.05, 0.25 + 0.3 * p, 3000);
    tone(500 + 400 * p, 200, 0.08, 'triangle', 0.12);
  },
  wall: (p: number) => tone(260 + 200 * p, 140, 0.06, 'square', Math.min(0.1, 0.02 + 0.08 * p)),
  bumper: () => tone(300, 1100, 0.15, 'sine', 0.18),
  cup: () => {
    tone(900, 700, 0.06, 'triangle', 0.15);
    tone(700, 500, 0.08, 'triangle', 0.12, 0.08);
    tone(500, 300, 0.1, 'triangle', 0.1, 0.17);
  },
  sizzle: () => {
    noise(0.6, 0.3, 2500);
    tone(300, 60, 0.5, 'sawtooth', 0.08);
  },
  splash: () => noise(0.5, 0.3, 900),
  boost: () => tone(300, 1200, 0.25, 'sawtooth', 0.07),
  loop: () => tone(200, 1600, 0.5, 'triangle', 0.12),
  warp: () => {
    tone(1500, 200, 0.3, 'sine', 0.12);
    tone(200, 1500, 0.3, 'sine', 0.1, 0.25);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
