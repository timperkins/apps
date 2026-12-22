// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('tiny-cars-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('tiny-cars-muted', m ? '1' : '0');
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
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  lap: () => {
    tone(660, 660, 0.1, 'triangle', 0.12);
    tone(990, 990, 0.16, 'triangle', 0.12, 0.1);
  },
  boost: () => tone(300, 1400, 0.35, 'sawtooth', 0.07),
  slip: () => tone(900, 300, 0.4, 'sine', 0.12),
  slow: () => noise(0.3, 0.12, 400),
  bump: () => {
    noise(0.15, 0.25, 900);
    tone(160, 70, 0.15, 'square', 0.08);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};

// A little buzzing toy motor that rises with your speed.
let eng: { o: OscillatorNode; g: GainNode } | null = null;
export const engine = {
  start() {
    if (!ctx || eng) return;
    const o = ctx.createOscillator(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 70;
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.value = 0;
    o.connect(f).connect(g).connect(ctx.destination);
    o.start();
    eng = { o, g };
  },
  /** speed 0 to 1. */
  set(speed: number, on: boolean) {
    if (!eng || !ctx) return;
    const t = ctx.currentTime;
    eng.o.frequency.setTargetAtTime(70 + speed * 230, t, 0.05);
    eng.g.gain.setTargetAtTime(muted || !on ? 0 : 0.025 + speed * 0.03, t, 0.08);
  },
  stop() {
    if (!eng) return;
    const e = eng;
    eng = null;
    try {
      e.g.gain.value = 0;
      e.o.stop();
    } catch {
      /* already stopped */
    }
  },
};
