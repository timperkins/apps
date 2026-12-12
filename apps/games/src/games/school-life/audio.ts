// Small made-up sounds (no audio files): the school bell, punches, lockers, coins and zombies.
let ctx: AudioContext | null = null;
let muted = false;
const KEY = 'school-life-muted';
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* ignore */ }

function ac(): AudioContext | null {
  if (muted) return null;
  if (!ctx) { try { ctx = new AudioContext(); } catch { return null; } }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
export const isMuted = () => muted;
export function setMuted(m: boolean) { muted = m; try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* ignore */ } }

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur: number, vol: number, freq: number, delay = 0) {
  const a = ac();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

export function sfx(name: string) {
  switch (name) {
    case 'bell': for (let i = 0; i < 8; i++) tone(i % 2 ? 1180 : 1320, 0.12, 'square', 0.035, 0, i * 0.11); break;
    case 'punch': noise(0.12, 0.35, 900); tone(120, 0.12, 'sine', 0.2, -60); break;
    case 'woosh': noise(0.15, 0.12, 2400); break;
    case 'swing': noise(0.2, 0.18, 1800); break;
    case 'bonk': tone(520, 0.12, 'triangle', 0.2, -300); noise(0.06, 0.2, 2000); break;
    case 'bite': tone(90, 0.2, 'sawtooth', 0.12, -30); noise(0.1, 0.2, 600); break;
    case 'groan': tone(110, 0.8, 'sawtooth', 0.05, -40); tone(116, 0.8, 'sawtooth', 0.04, -50); break;
    case 'locker': noise(0.08, 0.3, 1400); tone(240, 0.1, 'square', 0.05, -80, 0.03); break;
    case 'coin': tone(988, 0.08, 'square', 0.06); tone(1319, 0.16, 'square', 0.06, 0, 0.08); break;
    case 'cash': tone(1568, 0.06, 'square', 0.05); tone(2093, 0.12, 'square', 0.05, 0, 0.06); noise(0.05, 0.1, 5000, 0.1); break;
    case 'eat': for (let i = 0; i < 3; i++) noise(0.05, 0.2, 1200, i * 0.12); break;
    case 'heal': tone(523, 0.1, 'sine', 0.1); tone(659, 0.1, 'sine', 0.1, 0, 0.1); tone(784, 0.2, 'sine', 0.1, 0, 0.2); break;
    case 'whistle': tone(2400, 0.4, 'sine', 0.08, 200); break;
    case 'lift': tone(180, 0.15, 'triangle', 0.1, 60); break;
    case 'splash': noise(0.3, 0.15, 3000); break;
    case 'dig': noise(0.12, 0.35, 700); tone(300, 0.06, 'square', 0.05, -100); break;
    case 'throw': noise(0.12, 0.15, 2000); break;
    case 'catch': tone(400, 0.06, 'triangle', 0.12); break;
    case 'yay': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, 'triangle', 0.09, 0, i * 0.09)); break;
    case 'right': tone(784, 0.08, 'triangle', 0.1); tone(1047, 0.14, 'triangle', 0.1, 0, 0.08); break;
    case 'wrong': tone(220, 0.25, 'sawtooth', 0.06, -60); break;
    case 'tick': tone(1600, 0.03, 'square', 0.03); break;
    case 'pad0': tone(330, 0.3, 'triangle', 0.12); break;
    case 'pad1': tone(392, 0.3, 'triangle', 0.12); break;
    case 'pad2': tone(494, 0.3, 'triangle', 0.12); break;
    case 'pad3': tone(587, 0.3, 'triangle', 0.12); break;
    case 'cheer': for (let i = 0; i < 6; i++) noise(0.4, 0.06, 1500 + i * 300, i * 0.05); [523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, 0.1 + i * 0.12)); break;
    case 'wedding': [523, 523, 523, 523, 698, 659, 587, 523].forEach((f, i) => tone(f, 0.35, 'sine', 0.07, 0, i * 0.4)); break;
  }
}
