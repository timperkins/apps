// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('skate-park-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('skate-park-muted', m ? '1' : '0');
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
  pop: () => {
    noise(0.05, 0.35, 3000);
    tone(260, 520, 0.08, 'square', 0.05);
  },
  land: () => {
    noise(0.12, 0.3, 500);
    tone(140, 70, 0.12, 'sine', 0.15);
  },
  grind: () => noise(0.18, 0.08, 4500),
  flip: () => tone(500, 1100, 0.12, 'triangle', 0.08),
  grab: () => tone(330, 660, 0.14, 'sine', 0.1),
  spin: () => tone(300, 900, 0.18, 'sawtooth', 0.05),
  star: () => {
    tone(1047, 1047, 0.08, 'triangle', 0.1);
    tone(1568, 1568, 0.12, 'triangle', 0.1, 0.07);
  },
  bail: () => {
    noise(0.45, 0.35, 900);
    tone(220, 60, 0.4, 'sawtooth', 0.08);
  },
  bank: (big = false) =>
    (big ? [523, 659, 784, 1047, 1319] : [659, 988]).forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.1, i * 0.07)),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  whistle: () => {
    tone(1800, 1700, 0.25, 'sine', 0.12);
    tone(1800, 1600, 0.4, 'sine', 0.12, 0.3);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
