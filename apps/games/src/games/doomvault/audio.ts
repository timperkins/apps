// Made-up sound effects for Doomvault (Web Audio beeps and noise), no files needed.
export type Sound =
  | 'slash' | 'shoot' | 'zap' | 'hit' | 'kill' | 'hurt' | 'dash' | 'coin' | 'pickup' | 'chest'
  | 'level' | 'stairs' | 'boom' | 'special' | 'boss' | 'roar' | 'win' | 'lose' | 'click' | 'heal';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem('doomvault-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('doomvault-muted', m ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, vol: number, freq: number, delay = 0, q = 1) {
  if (!ctx || !master) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

// Rate-limit so 30 hits in one frame don't blow your ears out.
const lastPlayed: Partial<Record<Sound, number>> = {};
const GAP: Partial<Record<Sound, number>> = { hit: 0.045, kill: 0.05, coin: 0.04, shoot: 0.05, zap: 0.05, slash: 0.05 };

export function play(s: Sound) {
  if (muted || !ctx) return;
  const now = ctx.currentTime;
  const gap = GAP[s] ?? 0.02;
  if ((lastPlayed[s] ?? -1) > now - gap) return;
  lastPlayed[s] = now;
  switch (s) {
    case 'slash': noise(0.12, 0.35, 2200, 0, 0.7); tone(420, 0.08, 'triangle', 0.08, -200); break;
    case 'shoot': tone(900, 0.09, 'square', 0.06, -500); break;
    case 'zap': tone(1400, 0.12, 'sawtooth', 0.06, -1100); noise(0.06, 0.12, 4000); break;
    case 'hit': noise(0.07, 0.3, 900, 0, 1.5); tone(180, 0.06, 'square', 0.08, -80); break;
    case 'kill': noise(0.2, 0.3, 500); tone(300, 0.16, 'square', 0.08, -220); break;
    case 'hurt': tone(220, 0.25, 'sawtooth', 0.18, -140); noise(0.15, 0.3, 400); break;
    case 'dash': noise(0.18, 0.25, 1400, 0, 0.5); break;
    case 'coin': tone(1320, 0.06, 'square', 0.05); tone(1760, 0.1, 'square', 0.05, 0, 0.05); break;
    case 'pickup': tone(660, 0.08, 'triangle', 0.12); tone(990, 0.12, 'triangle', 0.12, 0, 0.06); break;
    case 'heal': [523, 659, 784].forEach((f, i) => tone(f, 0.15, 'sine', 0.12, 0, i * 0.06)); break;
    case 'chest': [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, 0, i * 0.07)); break;
    case 'level': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.2, 'square', 0.07, 0, i * 0.08)); break;
    case 'stairs': [784, 659, 523, 392, 262].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, 0, i * 0.08)); break;
    case 'boom': noise(0.6, 0.6, 140, 0, 0.6); tone(90, 0.5, 'sine', 0.4, -60); break;
    case 'special': tone(200, 0.4, 'sawtooth', 0.12, 900); noise(0.4, 0.3, 1800, 0.05); break;
    case 'boss': [110, 104, 98, 82].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.14, 0, i * 0.3)); break;
    case 'roar': noise(0.9, 0.5, 260, 0, 0.8); tone(70, 0.9, 'sawtooth', 0.2, 40); break;
    case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 0, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.14, 0, i * 0.2)); break;
    case 'click': tone(800, 0.05, 'square', 0.06); break;
  }
}
