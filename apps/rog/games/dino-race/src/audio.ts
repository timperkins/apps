// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('dino-race-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('dino-race-muted', m ? '1' : '0');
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
  jump: () => tone(300, 620, 0.13, 'square', 0.07),
  thud: () => noise(0.08, 0.12, 400),
  bonk: () => {
    tone(220, 70, 0.25, 'square', 0.12);
    noise(0.15, 0.2, 900);
  },
  splash: () => {
    noise(0.6, 0.3, 3000);
    tone(500, 120, 0.4, 'sine', 0.1);
  },
  squelch: () => tone(180, 90, 0.18, 'sawtooth', 0.05),
  fruit: () => {
    tone(880, 1320, 0.08, 'triangle', 0.09);
    tone(1320, 1760, 0.1, 'triangle', 0.09, 0.06);
  },
  boost: () => tone(300, 1400, 0.35, 'sawtooth', 0.06),
  roar: () => {
    tone(160, 60, 0.7, 'sawtooth', 0.18);
    tone(110, 45, 0.8, 'square', 0.1);
    noise(0.7, 0.25, 700);
  },
  smash: () => noise(0.2, 0.25, 1500),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
