// Castle Wars (first called Stack & Siege) sounds, made from Web Audio tones and noise (no files).
export type Sound = 'place' | 'remove' | 'cannon' | 'catapult' | 'mortar' | 'thud' | 'crack' | 'boom' | 'king' | 'win' | 'lose' | 'click' | 'coin' | 'fanfare';

const KEY = 'stack-siege-muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* private mode */ }
const last: Partial<Record<Sound, number>> = {};

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.8;
  try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* ignore */ }
}
export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ctx.destination);
    } catch { return; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}
export function closeAudio() {
  void ctx?.close();
  ctx = null;
  master = null;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(dur: number, vol: number, filter: number, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filter;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(master);
  s.start(t);
}

export function play(s: Sound, vol = 1) {
  if (!ctx || muted) return;
  const now = performance.now();
  if ((last[s] ?? 0) > now - 45) return;
  last[s] = now;
  switch (s) {
    case 'place': tone(420, 0.08, 'square', 0.12 * vol, 120); noise(0.05, 0.15 * vol, 1500); break;
    case 'remove': tone(380, 0.1, 'square', 0.1 * vol, -200); break;
    case 'click': tone(700, 0.05, 'triangle', 0.15 * vol); break;
    case 'coin': tone(988, 0.08, 'square', 0.1 * vol); tone(1319, 0.18, 'square', 0.1 * vol, 0, 0.07); break;
    case 'cannon': noise(0.45, 0.6 * vol, 700); tone(90, 0.3, 'sine', 0.5 * vol, -50); break;
    case 'catapult': tone(200, 0.2, 'sawtooth', 0.12 * vol, -120); noise(0.15, 0.2 * vol, 2500); break;
    case 'mortar': noise(0.3, 0.5 * vol, 500); tone(140, 0.25, 'sine', 0.4 * vol, -80); break;
    case 'thud': noise(0.15, 0.35 * vol, 400); tone(70, 0.12, 'sine', 0.3 * vol); break;
    case 'crack': noise(0.25, 0.4 * vol, 2600); tone(160, 0.15, 'square', 0.06 * vol, -100); break;
    case 'boom': noise(0.9, 0.9 * vol, 500); tone(60, 0.7, 'sine', 0.7 * vol, -30); break;
    case 'king': tone(523, 0.15, 'square', 0.12); tone(392, 0.15, 'square', 0.12, 0, 0.15); tone(262, 0.5, 'square', 0.12, -60, 0.3); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'square', 0.1, 0, i * 0.13)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, 0, i * 0.18)); break;
    case 'fanfare': [392, 523, 659, 523, 784].forEach((f, i) => tone(f, 0.22, 'square', 0.08, 0, i * 0.12)); break;
  }
}
