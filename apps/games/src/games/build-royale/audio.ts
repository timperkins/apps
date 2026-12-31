// Build Royale sounds, made on the spot with Web Audio (no sound files).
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
    case 'pistol': noise(0.09, 0.25, 2600); tone(180, 0.05, 'square', 0.06, 0.5); break;
    case 'gun': noise(0.06, 0.18, 3000); tone(140, 0.04, 'square', 0.04, 0.5); break;
    case 'shotgun': noise(0.3, 0.4, 1400); tone(90, 0.15, 'square', 0.1, 0.5); break;
    case 'sniper': noise(0.35, 0.4, 4200); tone(220, 0.25, 'sawtooth', 0.08, 0.3); break;
    case 'flame': noise(0.14, 0.09, 600); break;
    case 'chest': [392, 523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.09, 1, i * 0.06)); break;
    case 'pick': tone(660, 0.06, 'square', 0.05); tone(990, 0.08, 'square', 0.05, 1, 0.05); break;
    case 'empty': tone(900, 0.03, 'square', 0.05); break;
    case 'tick2': tone(520, 0.03, 'square', 0.03); break;
    case 'tick': tone(660, 0.12, 'sine', 0.12); break;
    case 'go': tone(990, 0.4, 'sine', 0.16); break;
    case 'swing': noise(0.14, 0.16, 2200); break;
    case 'whack': tone(160, 0.1, 'triangle', 0.25, 0.5); noise(0.08, 0.2, 900); break;
    case 'place': tone(240, 0.07, 'triangle', 0.2, 1.5); noise(0.05, 0.12, 1800); break;
    case 'crack': noise(0.28, 0.3, 1500); tone(130, 0.14, 'square', 0.07, 0.5); break;
    case 'edit': tone(700, 0.05, 'triangle', 0.1); tone(930, 0.07, 'triangle', 0.1, 1, 0.05); break;
    case 'slide': noise(0.55, 0.2, 1100); break;
    case 'climb': noise(0.16, 0.12, 1000); break;
    case 'twang': tone(320, 0.18, 'triangle', 0.14, 0.55); noise(0.05, 0.08, 3500); break;
    case 'rocket': noise(0.45, 0.22, 900); break;
    case 'plop': tone(520, 0.12, 'sine', 0.22, 0.3); tone(260, 0.12, 'sine', 0.18, 2.2, 0.09); break;
    case 'clog': [0, 0.09, 0.18].forEach((d, i) => tone(330 - i * 70, 0.12, 'sine', 0.22, 0.45, d)); noise(0.2, 0.12, 500); break;
    case 'boom': noise(0.9, 0.7, 380); tone(60, 0.7, 'sine', 0.45, 0.5); break;
    case 'hurt': tone(200, 0.18, 'sawtooth', 0.12, 0.5); break;
    case 'ko': tone(300, 0.6, 'sawtooth', 0.12, 0.3); break;
    case 'smg': noise(0.05, 0.14, 3600); tone(210, 0.03, 'square', 0.03, 0.6); break;
    case 'laser': tone(1250, 0.09, 'sawtooth', 0.05, 0.35); break;
    case 'freeze': tone(1900, 0.08, 'sine', 0.05, 1.4); noise(0.06, 0.05, 7000); break;
    case 'thump': tone(190, 0.16, 'sine', 0.25, 0.45); noise(0.08, 0.12, 900); break;
    case 'reload': tone(420, 0.04, 'square', 0.05); noise(0.05, 0.1, 2500); tone(640, 0.05, 'square', 0.05, 1, 0.12); break;
    case 'heal': [440, 554, 659].forEach((f, i) => tone(f, 0.16, 'sine', 0.1, 1, i * 0.07)); break;
    case 'revive': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'sine', 0.12, 1, i * 0.08)); break;
    case 'boing': tone(170, 0.35, 'sine', 0.25, 3.2); break;
    case 'jump': noise(0.5, 0.16, 1400); break;
    case 'wave': noise(1.8, 0.5, 700); tone(70, 1.2, 'sine', 0.3, 2.4); break;
    case 'roar': noise(1.5, 0.3, 420); break;
    case 'roarfar': noise(1.5, 0.11, 300); break;
    case 'pop': tone(520, 0.09, 'triangle', 0.16, 1.7); break;
    case 'hit': tone(1150, 0.05, 'triangle', 0.13); break;
    case 'head': tone(1500, 0.07, 'triangle', 0.16); tone(2000, 0.08, 'triangle', 0.1, 1, 0.04); break;
    case 'out': [660, 880, 1175].forEach((f, i) => tone(f, 0.12, 'square', 0.06, 1, i * 0.06)); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 1, i * 0.12)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, 1, i * 0.2)); break;
  }
}
