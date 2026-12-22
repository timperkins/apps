// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('robot-arena-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('robot-arena-muted', m ? '1' : '0');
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
  hit: () => noise(0.08, 0.12, 3000),
  boom: () => {
    noise(0.6, 0.35, 900);
    tone(160, 40, 0.5, 'sine', 0.25);
  },
  ko: () => {
    noise(0.5, 0.3, 1600);
    [600, 450, 300].forEach((f, i) => tone(f, f * 0.8, 0.14, 'square', 0.08, i * 0.1));
  },
  block: () => tone(1400, 1600, 0.08, 'triangle', 0.08),
  wall: () => {
    tone(220, 90, 0.15, 'square', 0.1);
    noise(0.1, 0.12, 2000);
  },
  flip: () => tone(180, 700, 0.22, 'sine', 0.2),
  laser: () => tone(1500, 300, 0.1, 'sawtooth', 0.05),
  rocket: () => noise(0.35, 0.12, 600),
  smash: () => {
    tone(120, 50, 0.25, 'square', 0.18);
    noise(0.15, 0.2, 900);
  },
  fell: () => tone(900, 120, 0.9, 'sine', 0.15),
  gadget: () => tone(500, 1000, 0.15, 'triangle', 0.1),
  click: () => tone(700, 700, 0.05, 'square', 0.05),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
