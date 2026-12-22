// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('haunted-house-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('haunted-house-muted', m ? '1' : '0');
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
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3));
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
  hide: () => {
    tone(300, 160, 0.18, 'triangle', 0.12);
    noise(0.12, 0.08, 900);
  },
  out: () => tone(200, 380, 0.14, 'triangle', 0.1),
  search: () => {
    // a creaky door
    tone(140, 210, 0.5, 'sawtooth', 0.05);
    tone(150, 120, 0.4, 'sawtooth', 0.04, 0.25);
  },
  candy: () => {
    tone(990, 1320, 0.08, 'square', 0.06);
    tone(1320, 1760, 0.1, 'square', 0.05, 0.07);
  },
  boo: () => {
    tone(420, 160, 0.9, 'sine', 0.22);
    tone(430, 170, 0.9, 'triangle', 0.12, 0.02);
    noise(0.5, 0.12, 600);
  },
  caughtFar: () => tone(330, 140, 0.5, 'sine', 0.12),
  heart: (vol = 0.25) => {
    tone(70, 45, 0.12, 'sine', vol);
    tone(70, 45, 0.12, 'sine', vol * 0.8, 0.18);
  },
  thunder: () => {
    noise(1.6, 0.35, 260);
    noise(0.9, 0.2, 500, 0.15);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.07),
  start: () => {
    // a spooky rising wail
    tone(220, 440, 1.2, 'sine', 0.12);
    tone(233, 466, 1.2, 'sine', 0.08, 0.05);
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.3, 'triangle', 0.12, i * 0.16)),
};
