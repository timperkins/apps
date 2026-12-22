// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('penguin-slide-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('penguin-slide-muted', m ? '1' : '0');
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
  jump: () => tone(420, 820, 0.14, 'square', 0.07),
  land: () => noise(0.15, 0.12, 900),
  fish: () => tone(990, 1480, 0.09, 'triangle', 0.1),
  gold: () => [660, 880, 1100, 1320, 1760].forEach((f, i) => tone(f, f * 1.05, 0.1, 'triangle', 0.1, i * 0.06)),
  bonk: () => {
    tone(180, 60, 0.25, 'square', 0.12);
    noise(0.15, 0.15, 600);
  },
  splash: () => {
    noise(0.6, 0.3, 1800);
    tone(500, 120, 0.4, 'sine', 0.12);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
