// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('castle-siege-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('castle-siege-muted', m ? '1' : '0');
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
  place: () => tone(300, 200, 0.08, 'square', 0.06),
  pop: () => tone(500, 900, 0.08, 'triangle', 0.08),
  nope: () => tone(180, 120, 0.15, 'square', 0.06),
  stretch: () => tone(160, 260, 0.05, 'sawtooth', 0.025),
  thunk: () => {
    tone(140, 50, 0.25, 'square', 0.12);
    noise(0.15, 0.12, 600);
  },
  boom: (big = false) => {
    noise(big ? 1 : 0.6, big ? 0.5 : 0.35, big ? 900 : 1400);
    tone(big ? 120 : 180, 30, big ? 0.7 : 0.4, 'sine', 0.35);
  },
  thud: () => noise(0.2, 0.15, 400),
  crown: () => [784, 622, 523, 392].forEach((f, i) => tone(f, f * 0.98, 0.2, 'triangle', 0.12, i * 0.11)),
  turn: () => {
    tone(660, 660, 0.1, 'triangle', 0.1);
    tone(990, 990, 0.16, 'triangle', 0.1, 0.1);
  },
  beep: () => tone(880, 880, 0.08, 'square', 0.05),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
