// Small synthesized sound effects (no audio files).
let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const setMuted = (m: boolean) => void (muted = m);
export const isMuted = () => muted;

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  swing: () => noise(0.12, 0.25, 2400),
  hit: () => {
    tone(180, 0.1, 'square', 0.12, -80);
    noise(0.08, 0.3, 1200);
  },
  burst: () => {
    tone(880, 0.25, 'sine', 0.15, 900);
    tone(1320, 0.3, 'triangle', 0.08, 600, 0.04);
  },
  hurt: () => tone(320, 0.25, 'sawtooth', 0.15, -200),
  bowDraw: () => tone(200, 0.3, 'triangle', 0.05, 120),
  bowShoot: () => noise(0.15, 0.25, 3000),
  pickup: () => {
    tone(660, 0.08, 'square', 0.08);
    tone(990, 0.12, 'square', 0.08, 0, 0.07);
  },
  suspect: () => tone(500, 0.15, 'triangle', 0.08, 120),
  alert: () => {
    tone(700, 0.08, 'square', 0.12);
    tone(1050, 0.16, 'square', 0.12, 0, 0.08);
  },
  quest: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, 0, i * 0.1));
  },
  heart: () => {
    [784, 988, 1175].forEach((f, i) => tone(f, 0.2, 'sine', 0.12, 0, i * 0.08));
  },
  break: () => {
    noise(0.3, 0.35, 900);
    tone(240, 0.3, 'square', 0.08, -160);
  },
  roar: () => {
    noise(1.2, 0.5, 400);
    tone(90, 1.2, 'sawtooth', 0.18, -40);
  },
  crash: () => {
    noise(1.0, 0.7, 700);
    tone(70, 0.9, 'sawtooth', 0.2, -30);
  },
  thunder: () => noise(1.4, 0.5, 300),
  fire: () => noise(0.4, 0.2, 800),
  win: () => {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, 0, i * 0.16));
  },
  drain: () => tone(400, 0.12, 'sine', 0.08, -150),
  growl: () => {
    noise(0.9, 0.35, 220);
    tone(70, 0.9, 'sawtooth', 0.12, -25);
  },
  chop: () => {
    noise(0.1, 0.35, 700);
    tone(140, 0.08, 'square', 0.08, -40);
  },
  fell: () => {
    noise(0.6, 0.4, 500);
    tone(110, 0.5, 'triangle', 0.1, -60, 0.1);
  },
  pull: () => {
    tone(300, 0.6, 'sine', 0.15, 900);
    noise(0.5, 0.2, 2000, 0.1);
  },
};
