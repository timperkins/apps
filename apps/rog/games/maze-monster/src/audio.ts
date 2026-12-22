// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('maze-monster-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('maze-monster-muted', m ? '1' : '0');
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
  key: (last = false) => {
    tone(880, 1320, 0.1, 'triangle', 0.12);
    tone(1320, 1760, 0.14, 'triangle', 0.12, 0.08);
    if (last) tone(1760, 2200, 0.25, 'triangle', 0.12, 0.18);
  },
  boots: () => tone(300, 1500, 0.3, 'sawtooth', 0.07),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  /** A heartbeat that gets louder the closer the monster is (0 to 1). */
  beat: (near: number) => {
    tone(90, 50, 0.12, 'sine', 0.15 + 0.3 * near);
    tone(80, 45, 0.12, 'sine', 0.1 + 0.25 * near, 0.16);
  },
  roar: () => {
    tone(140, 60, 0.8, 'sawtooth', 0.12);
    tone(110, 50, 0.8, 'square', 0.06);
    noise(0.6, 0.12, 600);
  },
  caught: () => {
    noise(0.5, 0.3, 1500);
    tone(400, 60, 0.6, 'sawtooth', 0.12);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
