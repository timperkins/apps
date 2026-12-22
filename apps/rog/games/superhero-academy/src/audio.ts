// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('superhero-academy-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('superhero-academy-muted', m ? '1' : '0');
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
  punch: () => {
    noise(0.12, 0.25, 900);
    tone(220, 90, 0.12, 'square', 0.08);
  },
  zap: () => tone(1400, 500, 0.12, 'sawtooth', 0.04),
  dash: () => tone(300, 1200, 0.2, 'triangle', 0.1),
  shield: () => {
    tone(400, 800, 0.3, 'sine', 0.15);
    tone(600, 1200, 0.3, 'sine', 0.1, 0.05);
  },
  ice: () => {
    tone(2000, 900, 0.35, 'triangle', 0.08);
    noise(0.3, 0.1, 5000);
  },
  thunder: () => {
    noise(0.9, 0.45, 600);
    tone(120, 40, 0.8, 'sawtooth', 0.12);
  },
  mega: () => [262, 330, 392, 523].forEach((f, i) => tone(f, f * 1.5, 0.18, 'square', 0.07, i * 0.07)),
  boom: () => noise(0.3, 0.2, 500),
  star: () => tone(1200, 1800, 0.08, 'triangle', 0.06),
  hurt: () => tone(400, 120, 0.25, 'square', 0.1),
  down: () => [400, 300, 200].forEach((f, i) => tone(f, f * 0.8, 0.2, 'triangle', 0.12, i * 0.15)),
  wave: () => [392, 523].forEach((f, i) => tone(f, f, 0.2, 'square', 0.08, i * 0.15)),
  stomp: () => {
    noise(0.5, 0.35, 300);
    tone(90, 30, 0.5, 'sine', 0.3);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
  level: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.2, 'square', 0.07, i * 0.1)),
};
