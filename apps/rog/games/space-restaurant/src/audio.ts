// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem('space-restaurant:muted') === '1';
} catch {
  // no storage
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('space-restaurant:muted', m ? '1' : '0');
  } catch {
    // fine
  }
}

/** Call from a tap so phones let sound play. */
export function unlockAudio() {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    // no audio
  }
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
  pick: () => tone(660, 990, 0.08, 'triangle', 0.08),
  drop: () => tone(300, 180, 0.12, 'sine', 0.12),
  zap: () => {
    tone(1200, 200, 0.25, 'sawtooth', 0.05);
    noise(0.2, 0.08, 3000);
  },
  ding: () => {
    tone(1320, 1320, 0.25, 'sine', 0.12);
    tone(1760, 1760, 0.3, 'sine', 0.08, 0.1);
  },
  burn: () => noise(0.5, 0.2, 900),
  coins: () => [988, 1319, 1760].forEach((f, i) => tone(f, f, 0.12, 'square', 0.05, i * 0.07)),
  wrong: () => tone(220, 110, 0.35, 'sawtooth', 0.09),
  arrive: () => {
    tone(400, 800, 0.15, 'sine', 0.08);
    tone(800, 600, 0.15, 'sine', 0.06, 0.12);
  },
  walk: () => tone(500, 120, 0.5, 'triangle', 0.1),
  trash: () => noise(0.15, 0.12, 600),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.12, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.1, i * 0.18)),
};
