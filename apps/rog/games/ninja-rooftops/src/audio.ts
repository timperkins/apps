// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('ninja-rooftops-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('ninja-rooftops-muted', m ? '1' : '0');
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
  jump: () => tone(380, 720, 0.12, 'square', 0.07),
  airJump: () => tone(600, 1300, 0.16, 'triangle', 0.1),
  wallJump: () => {
    noise(0.06, 0.15, 3000);
    tone(500, 1000, 0.12, 'square', 0.07);
  },
  land: () => noise(0.08, 0.12, 500),
  whoosh: () => noise(0.18, 0.18, 4000),
  hit: () => {
    noise(0.2, 0.25, 1500);
    tone(400, 90, 0.3, 'sawtooth', 0.08);
  },
  fall: () => tone(700, 80, 0.6, 'triangle', 0.12),
  checkpoint: () => {
    tone(660, 660, 0.1, 'triangle', 0.1);
    tone(990, 990, 0.16, 'triangle', 0.1, 0.09);
  },
  beep: (hi = false) => tone(hi ? 880 : 520, hi ? 880 : 520, hi ? 0.35 : 0.15, 'square', 0.08),
  gong: (win: boolean) => {
    tone(110, 104, 2.2, 'sine', 0.3);
    tone(223, 220, 1.6, 'sine', 0.12);
    tone(331, 327, 1.2, 'triangle', 0.06);
    if (win) [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.1, 0.4 + i * 0.12));
  },
};
