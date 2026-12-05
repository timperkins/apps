// Citys: little sound effects made with Web Audio (no files).
export type Sfx = 'hoe' | 'plant' | 'pick' | 'coin' | 'shake' | 'talk' | 'heart' | 'door' | 'faint' | 'sleep' | 'nope';

let ctx: AudioContext | null = null;
const KEY = 'citys-sound-off';
let off = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();

export const isSoundOff = () => off;
export function setSoundOff(v: boolean) {
  off = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* private mode */ }
}
export function unlockAudio() {
  if (!ctx) { try { ctx = new AudioContext(); } catch { return; } }
  if (ctx.state === 'suspended') void ctx.resume();
}
export function stopAudio() {
  void ctx?.close();
  ctx = null;
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'triangle', vol = 0.15, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function sfx(s: Sfx) {
  if (off || !ctx) return;
  switch (s) {
    case 'hoe': tone(140, 0, 0.12, 'square', 0.08, -60); tone(90, 0.05, 0.1, 'triangle', 0.1); break;
    case 'plant': tone(520, 0, 0.08); tone(780, 0.07, 0.1); break;
    case 'pick': tone(660, 0, 0.07); tone(990, 0.06, 0.12); break;
    case 'coin': tone(988, 0, 0.08, 'square', 0.06); tone(1318, 0.07, 0.18, 'square', 0.06); break;
    case 'shake': for (let i = 0; i < 4; i++) tone(300 + Math.random() * 200, i * 0.04, 0.05, 'sawtooth', 0.03); break;
    case 'talk': for (let i = 0; i < 3; i++) tone(420 + Math.random() * 160, i * 0.07, 0.06, 'square', 0.04); break;
    case 'heart': [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.2, 'triangle', 0.12)); break;
    case 'door': tone(200, 0, 0.1, 'triangle', 0.1, 80); break;
    case 'faint': tone(400, 0, 0.8, 'sine', 0.15, -300); break;
    case 'sleep': [392, 330, 262].forEach((f, i) => tone(f, i * 0.25, 0.4, 'sine', 0.1)); break;
    case 'nope': tone(180, 0, 0.15, 'square', 0.05); break;
  }
}
