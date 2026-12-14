// Zomby Defender sounds, made on the spot with Web Audio (no sound files).
let ctx: AudioContext | null = null;
const last = new Map<string, number>();

function ac() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, low = 800) {
  const a = ac();
  if (!a) return;
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf;
  f.type = 'lowpass';
  f.frequency.value = low;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export function sound(name: string) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 60) return;
  last.set(name, t);
  switch (name) {
    case 'swing': noise(0.12, 0.15, 2500); break;
    case 'crack': tone(180, 0.08, 'square', 0.06, 0.5); noise(0.08, 0.12, 1200); break;
    case 'bonk': tone(220, 0.12, 'triangle', 0.25, 0.5); break;
    case 'shot': noise(0.1, 0.25, 3000); break;
    case 'rocket': noise(0.4, 0.2, 900); break;
    case 'throw': tone(400, 0.15, 'sine', 0.1, 1.6); break;
    case 'boom': noise(0.8, 0.6, 400); tone(70, 0.6, 'sine', 0.4, 0.5); break;
    case 'coin': tone(900, 0.06, 'square', 0.05); tone(1350, 0.1, 'square', 0.05, 1, 0.06); break;
    case 'ko': tone(300, 0.5, 'sawtooth', 0.12, 0.3); break;
    case 'bell': tone(880, 0.6, 'sine', 0.2); tone(1320, 0.5, 'sine', 0.1, 1, 0.05); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 1, i * 0.12)); break;
    case 'mine': noise(0.06, 0.12, 1800); tone(140, 0.05, 'square', 0.04, 0.7); break;
    case 'pop': tone(500, 0.08, 'triangle', 0.15, 0.6); noise(0.1, 0.12, 1500); break;
    case 'eat': [0, 0.09, 0.18].forEach((d) => tone(260 + d * 400, 0.06, 'square', 0.05, 0.8, d)); break;
    case 'heal': [660, 880, 990].forEach((f, i) => tone(f, 0.2, 'sine', 0.1, 1, i * 0.07)); break;
    case 'blink': tone(1400, 0.25, 'sine', 0.12, 0.25); break;
    case 'slam': noise(0.6, 0.6, 250); tone(55, 0.5, 'sine', 0.4, 0.6); break;
    case 'groan': tone(110, 0.6, 'sawtooth', 0.08, 0.8); tone(116, 0.6, 'sawtooth', 0.06, 0.75); break;
    case 'power': [523, 784, 1046, 1568].forEach((f, i) => tone(f, 0.15, 'square', 0.06, 1, i * 0.06)); break;
    case 'zap': tone(1800, 0.07, 'square', 0.05, 0.4); break;
    case 'heart': tone(90, 0.2, 'sine', 0.3, 0.7); break;
    case 'lose': [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, 1, i * 0.18)); break;
  }
}
