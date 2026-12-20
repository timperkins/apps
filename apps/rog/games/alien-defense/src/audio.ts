// Little synth sounds, no files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('alien-defense-muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('alien-defense-muted', m ? '1' : '0');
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
  zap: () => tone(1400, 500, 0.06, 'square', 0.025),
  tower: () => tone(900, 300, 0.1, 'sawtooth', 0.04),
  pop: () => {
    noise(0.18, 0.12, 1800);
    tone(500, 120, 0.15, 'square', 0.06);
  },
  boom: () => {
    noise(0.6, 0.3, 900);
    tone(160, 40, 0.5, 'sawtooth', 0.1);
  },
  hurt: () => {
    noise(0.3, 0.2, 500);
    tone(220, 90, 0.3, 'square', 0.08);
  },
  buy: () => {
    tone(660, 990, 0.08, 'triangle', 0.1);
    tone(990, 1320, 0.1, 'triangle', 0.1, 0.07);
  },
  no: () => tone(220, 180, 0.15, 'square', 0.06),
  wave: () => [392, 523, 659].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.1, i * 0.1)),
  lose: () => [523, 440, 349, 262].forEach((f, i) => tone(f, f * 0.98, 0.3, 'triangle', 0.12, i * 0.18)),
};
