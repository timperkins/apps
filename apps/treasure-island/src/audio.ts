// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('treasure-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('treasure-muted', m ? '1' : '0');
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
  dig: () => {
    noise(0.12, 0.18, 900);
    setTimeout(() => noise(0.12, 0.18, 800), 250);
    setTimeout(() => noise(0.12, 0.18, 700), 500);
  },
  thud: () => tone(160, 70, 0.18, 'sine', 0.2),
  coin: () => {
    tone(988, 988, 0.07, 'square', 0.06);
    tone(1319, 1319, 0.18, 'square', 0.06, 0.07);
  },
  found: (big = false) =>
    (big ? [523, 659, 784, 1047, 1319, 1568] : [659, 784, 1047, 1319]).forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.13, i * 0.09)),
  hit: () => {
    noise(0.3, 0.25, 1500);
    tone(400, 90, 0.4, 'sawtooth', 0.1);
  },
  arr: () => tone(180, 110, 0.35, 'sawtooth', 0.06),
  bank: () => {
    tone(1568, 1568, 0.08, 'square', 0.07);
    tone(2093, 2093, 0.3, 'square', 0.07, 0.08);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.3 : 0.12, 'square', 0.07),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
