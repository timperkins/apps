// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('snowball-fort-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('snowball-fort-muted', m ? '1' : '0');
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
  throw: () => noise(0.12, 0.08, 3000),
  hit: () => {
    noise(0.18, 0.3, 900);
    tone(220, 90, 0.2, 'square', 0.08);
  },
  ouch: () => {
    noise(0.25, 0.35, 700);
    tone(500, 160, 0.3, 'sawtooth', 0.1);
  },
  chip: () => noise(0.12, 0.18, 1600),
  crunch: () => {
    noise(0.35, 0.35, 1100);
    tone(160, 60, 0.3, 'triangle', 0.12);
  },
  place: () => tone(300, 420, 0.08, 'triangle', 0.1),
  out: () => [660, 520, 390, 260].forEach((f, i) => tone(f, f * 0.95, 0.14, 'square', 0.07, i * 0.1)),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  whistle: () => {
    tone(1800, 2100, 0.18, 'sine', 0.12);
    tone(1800, 2100, 0.3, 'sine', 0.12, 0.22);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.97, 0.25, 'triangle', 0.1, i * 0.18)),
};
