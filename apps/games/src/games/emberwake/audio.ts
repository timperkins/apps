// Emberwake sounds, made on the spot with Web Audio (no sound files).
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

let musicOn = false;
/** A soft music box tune, made of the same tones: a gentle one by day, a lower one at night. */
let musicTimer = 0;
export function music(kind: 'day' | 'night' | 'off') {
  clearInterval(musicTimer);
  musicOn = kind !== 'off';
  if (!musicOn) return;
  const day = [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1046, 988, 784, 659, 587];
  const night = [220, 262, 330, 262, 247, 294, 349, 294, 220, 262, 196, 247, 220, 165, 196, 220];
  const notes = kind === 'day' ? day : night;
  let i = 0;
  musicTimer = window.setInterval(() => {
    if (document.hidden) return;
    const f = notes[i++ % notes.length];
    tone(f, kind === 'day' ? 0.5 : 0.7, kind === 'day' ? 'sine' : 'triangle', kind === 'day' ? 0.025 : 0.03);
    if (i % 4 === 1) tone(f / 2, 1.2, 'sine', 0.02);
  }, kind === 'day' ? 420 : 520);
}

export function sound(name: string) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 50) return;
  last.set(name, t);
  switch (name) {
    case 'swing': noise(0.14, 0.16, 2200); break;
    case 'whack': tone(160, 0.1, 'triangle', 0.22, 0.5); noise(0.08, 0.18, 900); break;
    case 'twang': tone(320, 0.18, 'triangle', 0.12, 0.55); noise(0.05, 0.08, 3500); break;
    case 'orb': tone(660, 0.25, 'sine', 0.1, 1.6); break;
    case 'note': tone([523, 587, 659, 784, 880][Math.floor(Math.random() * 5)], 0.25, 'triangle', 0.1); break;
    case 'click': tone(1200, 0.03, 'square', 0.04); break;
    case 'burst': noise(0.35, 0.25, 1400); tone(880, 0.3, 'sine', 0.08, 0.5); break;
    case 'ko': tone(520, 0.25, 'sine', 0.08, 2); noise(0.3, 0.1, 3000); break;
    case 'hurt': tone(200, 0.18, 'sawtooth', 0.1, 0.5); break;
    case 'down': [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, 1, i * 0.15)); break;
    case 'jump': tone(300, 0.1, 'sine', 0.05, 1.6); break;
    case 'glide': noise(0.5, 0.07, 600); break;
    case 'land': noise(0.12, 0.12, 400); break;
    case 'splash': noise(0.4, 0.2, 1800); break;
    case 'climb': noise(0.08, 0.06, 1200); break;
    case 'plant': tone(392, 0.12, 'triangle', 0.08); tone(523, 0.12, 'triangle', 0.08, 1, 0.08); break;
    case 'harvest': [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.08, 1, i * 0.07)); break;
    case 'cook': noise(0.6, 0.12, 900); [659, 784, 988].forEach((f, i) => tone(f, 0.2, 'sine', 0.07, 1, 0.2 + i * 0.1)); break;
    case 'build': tone(140, 0.12, 'square', 0.1, 0.6); noise(0.2, 0.15, 700); tone(180, 0.1, 'square', 0.08, 0.6, 0.15); break;
    case 'ember': tone(1100, 0.05, 'sine', 0.04); tone(1500, 0.08, 'sine', 0.04, 1, 0.04); break;
    case 'level': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'square', 0.05, 1, i * 0.08)); break;
    case 'horn': tone(110, 1.6, 'sawtooth', 0.08, 0.9); tone(147, 1.4, 'sawtooth', 0.05, 0.9, 0.3); break;
    case 'dawn': [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.6, 'sine', 0.07, 1, i * 0.15)); break;
    case 'shrine': [262, 392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.9, 'sine', 0.07, 1, i * 0.12)); noise(1, 0.08, 500); break;
    case 'roar': tone(80, 1.8, 'sawtooth', 0.14, 0.6); noise(1.6, 0.25, 300); break;
    case 'slam': noise(0.5, 0.35, 300); tone(60, 0.4, 'sine', 0.3, 0.5); break;
    case 'shard': tone(1400, 0.3, 'sine', 0.05, 0.3); noise(0.3, 0.15, 2500); break;
    case 'nova': noise(0.5, 0.25, 2000); tone(440, 0.5, 'sine', 0.1, 2); break;
    case 'song': [659, 784, 988, 1175].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, 1, i * 0.1)); break;
    case 'howl': tone(300, 1.1, 'triangle', 0.1, 1.8); break;
    case 'wall': tone(200, 0.3, 'square', 0.08, 0.8); noise(0.2, 0.12, 800); break;
    case 'ring': tone(880, 0.12, 'sine', 0.1); tone(1320, 0.18, 'sine', 0.08, 1, 0.08); break;
    case 'go': tone(660, 0.3, 'square', 0.08); break;
    case 'talk': tone(600 + Math.random() * 200, 0.05, 'triangle', 0.04); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', 0.07, 1, i * 0.12)); break;
  }
}
