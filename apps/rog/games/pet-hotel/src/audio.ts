// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('pet-hotel-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('pet-hotel-muted', m ? '1' : '0');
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
  arrive: () => {
    tone(1320, 1320, 0.08, 'triangle', 0.08);
    tone(1046, 1046, 0.14, 'triangle', 0.08, 0.09);
  },
  checkin: () => tone(500, 900, 0.12, 'sine', 0.14),
  food: () => [0, 0.1, 0.2].forEach(d => tone(300, 200, 0.06, 'square', 0.05, d)),
  bath: () => [0, 0.08, 0.17, 0.27].forEach((d, i) => tone(600 + i * 150, 1200 + i * 150, 0.07, 'sine', 0.1, d)),
  play: () => tone(250, 700, 0.15, 'triangle', 0.12),
  nap: () => tone(400, 200, 0.6, 'sine', 0.08),
  wrong: () => tone(220, 140, 0.22, 'sawtooth', 0.07),
  paid: () => {
    tone(988, 988, 0.08, 'square', 0.06);
    tone(1319, 1319, 0.25, 'square', 0.06, 0.08);
  },
  grumpy: () => tone(330, 110, 0.4, 'sawtooth', 0.08),
  clean: () => noise(0.25, 0.12, 3000),
  buy: () => [523, 659, 784].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.12, i * 0.07)),
  nope: () => tone(180, 160, 0.15, 'square', 0.06),
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
};
