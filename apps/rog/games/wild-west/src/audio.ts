// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('wild-west-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('wild-west-muted', m ? '1' : '0');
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

function noise(dur: number, vol = 0.2, lp = 1200, hp = 0) {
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
  let out: AudioNode = s.connect(f);
  if (hp) {
    const h = ctx.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = hp;
    out = out.connect(h);
  }
  out.connect(g).connect(ctx.destination);
  s.start();
}

export const sfx = {
  tick: () => tone(700, 700, 0.06, 'square', 0.05),
  /** The bell that means DRAW! */
  draw: () => {
    tone(1320, 1300, 0.5, 'triangle', 0.18);
    tone(1980, 1950, 0.4, 'sine', 0.08);
  },
  squirt: () => noise(0.35, 0.25, 4000, 900),
  splash: () => noise(0.45, 0.3, 1800),
  moo: () => tone(180, 120, 0.7, 'sawtooth', 0.09),
  oops: () => tone(400, 150, 0.35, 'square', 0.08),
  coin: (big = false) => {
    tone(big ? 1046 : 988, big ? 1046 : 988, 0.07, 'square', 0.06);
    tone(big ? 1568 : 1318, big ? 1568 : 1318, 0.2, 'square', 0.06, 0.07);
  },
  hiss: () => noise(0.5, 0.2, 9000, 3000),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
