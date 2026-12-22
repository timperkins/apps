// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('zombie-farm-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('zombie-farm-muted', m ? '1' : '0');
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

function noise(dur: number, vol = 0.2, lp = 1200, delay = 0) {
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
  s.start(ctx.currentTime + delay);
}

export const sfx = {
  plant: () => tone(300, 180, 0.12, 'triangle', 0.12),
  water: () => noise(0.35, 0.12, 3000),
  harvest: () => {
    tone(880, 880, 0.08, 'square', 0.06);
    tone(1320, 1320, 0.14, 'square', 0.06, 0.07);
  },
  whack: () => {
    noise(0.08, 0.25, 900);
    tone(220, 90, 0.1, 'square', 0.08);
  },
  kill: () => tone(260, 60, 0.35, 'sawtooth', 0.08),
  build: () => {
    noise(0.06, 0.2, 600);
    noise(0.06, 0.2, 600, 0.1);
  },
  shoot: () => tone(500, 140, 0.15, 'sine', 0.12),
  bite: () => noise(0.12, 0.12, 500),
  chomp: () => {
    noise(0.1, 0.15, 800);
    noise(0.1, 0.15, 800, 0.15);
  },
  down: () => tone(500, 90, 0.6, 'triangle', 0.15),
  ouch: () => tone(700, 300, 0.15, 'square', 0.08),
  house: () => tone(120, 80, 0.2, 'square', 0.07),
  groan: () => tone(140 + Math.random() * 40, 90, 0.9, 'sawtooth', 0.04),
  nope: () => tone(200, 160, 0.1, 'square', 0.05),
  night: () => [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.45, 'triangle', 0.1, i * 0.22)),
  dawn: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.18, 'square', 0.06, i * 0.09)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.12, i * 0.14)),
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, f * 0.9, 0.4, 'sawtooth', 0.06, i * 0.3)),
};
