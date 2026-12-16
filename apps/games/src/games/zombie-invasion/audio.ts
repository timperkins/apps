// Zombie Invasion sounds, made on the spot with Web Audio (no sound files).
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
  if (t - (last.get(name) ?? 0) < 50) return;
  last.set(name, t);
  switch (name) {
    case 'swing': noise(0.14, 0.16, 2200); break;
    case 'whack': tone(160, 0.1, 'triangle', 0.25, 0.5); noise(0.08, 0.2, 900); break;
    case 'twang': tone(320, 0.18, 'triangle', 0.14, 0.55); noise(0.05, 0.08, 3500); break;
    case 'turret': noise(0.06, 0.12, 3200); tone(120, 0.04, 'square', 0.04, 0.6); break;
    case 'rocket': noise(0.45, 0.22, 900); break;
    case 'boom': noise(0.9, 0.7, 380); tone(60, 0.7, 'sine', 0.45, 0.5); break;
    case 'coin': tone(900, 0.05, 'square', 0.04); tone(1350, 0.08, 'square', 0.04, 1, 0.05); break;
    case 'buy': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.06, 1, i * 0.06)); break;
    case 'place': tone(140, 0.12, 'square', 0.1, 0.6); noise(0.12, 0.15, 700); break;
    case 'break': noise(0.4, 0.35, 600); tone(90, 0.3, 'sawtooth', 0.1, 0.5); break;
    case 'hurt': tone(200, 0.18, 'sawtooth', 0.12, 0.5); break;
    case 'ko': tone(300, 0.6, 'sawtooth', 0.12, 0.3); break;
    case 'bell': tone(440, 0.8, 'sine', 0.18); tone(466, 0.8, 'sine', 0.1, 1, 0.02); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 1, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, 1, i * 0.2)); break;
    case 'groan': { const f = 70 + Math.random() * 40; tone(f, 0.9, 'sawtooth', 0.05, 0.8); tone(f * 1.06, 0.9, 'sawtooth', 0.04, 0.75); break; }
    case 'giant': tone(45, 1.4, 'sawtooth', 0.12, 0.7); tone(48, 1.4, 'sawtooth', 0.1, 0.65); break;
  }
}
