// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('bake-off-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('bake-off-muted', m ? '1' : '0');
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
  pop: () => tone(500, 900, 0.09, 'sine', 0.15),
  oops: () => tone(220, 110, 0.22, 'square', 0.08),
  stir: () => noise(0.12, 0.12, 900),
  oven: () => tone(140, 160, 0.5, 'sawtooth', 0.05),
  ding: () => {
    tone(1320, 1320, 0.5, 'sine', 0.15);
    tone(1760, 1760, 0.6, 'sine', 0.08, 0.05);
  },
  meh: () => tone(440, 330, 0.3, 'triangle', 0.1),
  burnt: () => {
    noise(0.6, 0.25, 1800);
    tone(200, 70, 0.5, 'sawtooth', 0.08);
  },
  splat: () => noise(0.15, 0.15, 500),
  plop: () => tone(700 + Math.random() * 300, 1200, 0.07, 'sine', 0.12),
  tick: () => tone(880, 880, 0.08, 'square', 0.06),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  buzzer: () => tone(180, 160, 0.6, 'square', 0.1),
  serve: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.12, i * 0.1)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
