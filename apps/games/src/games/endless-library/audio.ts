// The Endless Library's sounds, made on the spot with Web Audio (no sound files): page flips, ink pops, quill
// swishes, chimes when someone is freed, and a little fanfare when a chapter is saved.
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
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq = 800, type: BiquadFilterType = 'lowpass', delay = 0) {
  const a = ac();
  if (!a) return;
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf;
  f.type = type;
  f.frequency.value = freq;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

const chord = (fs: number[], gap: number, dur: number, type: OscillatorType = 'triangle', vol = 0.08) => fs.forEach((f, i) => tone(f, dur, type, vol, 1, i * gap));

export function sound(name: string) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 45) return;
  last.set(name, t);
  switch (name) {
    case 'swing': noise(0.16, 0.14, 2600, 'bandpass'); break;
    case 'hit': tone(220, 0.08, 'triangle', 0.18, 0.6); noise(0.06, 0.14, 1200); break;
    case 'shoot': tone(640, 0.14, 'sine', 0.1, 1.8); noise(0.08, 0.05, 3000, 'highpass'); break;
    case 'pop': tone(500, 0.1, 'sine', 0.16, 2.2); noise(0.1, 0.1, 900); break;
    case 'boom': noise(0.7, 0.5, 420); tone(70, 0.5, 'sine', 0.35, 0.5); break;
    case 'ice': noise(0.5, 0.25, 4000, 'highpass'); tone(1200, 0.4, 'sine', 0.06, 0.5); break;
    case 'coin': tone(1180, 0.05, 'sine', 0.06); tone(1580, 0.09, 'sine', 0.06, 1, 0.05); break;
    case 'buy': chord([523, 659, 784, 1046], 0.06, 0.14, 'square', 0.05); break;
    case 'hurt': tone(240, 0.16, 'sawtooth', 0.1, 0.55); break;
    case 'ko': noise(0.5, 0.2, 2400, 'bandpass'); tone(420, 0.6, 'triangle', 0.1, 0.4); break;
    case 'page': noise(0.18, 0.12, 3200, 'bandpass'); noise(0.12, 0.08, 1800, 'bandpass', 0.08); break;
    case 'free': chord([784, 988, 1175, 1568], 0.08, 0.5, 'sine', 0.08); break;
    case 'burst': chord([392, 523, 659, 784, 1046], 0.03, 0.6, 'triangle', 0.08); noise(0.5, 0.15, 1500); break;
    case 'heal': chord([660, 880], 0.07, 0.3, 'sine', 0.06); break;
    case 'plant': tone(300, 0.1, 'triangle', 0.1, 1.5); noise(0.15, 0.08, 600); break;
    case 'cp': tone(880, 0.12, 'square', 0.05); tone(1320, 0.12, 'square', 0.05, 1, 0.07); break;
    case 'neigh': tone(700, 0.35, 'sawtooth', 0.04, 0.7); tone(900, 0.2, 'sawtooth', 0.03, 0.6, 0.2); break;
    case 'boss': chord([147, 175, 220, 147], 0.25, 0.5, 'sawtooth', 0.07); break;
    case 'drum': [0, 0.3, 0.6].forEach((d) => { tone(80, 0.25, 'sine', 0.35, 0.5, d); noise(0.12, 0.2, 300, 'lowpass', d); }); break;
    case 'chapter': chord([523, 659, 784, 1046, 1318], 0.12, 0.6, 'triangle', 0.08); break;
    case 'spell': chord([440, 660, 880], 0.05, 0.25, 'triangle', 0.08); noise(0.2, 0.06, 3000, 'highpass'); break;
    case 'piano': chord([196, 233, 277, 330, 392, 415], 0.01, 0.9, 'triangle', 0.1); noise(0.4, 0.4, 500); break;
    case 'quack': tone(420, 0.12, 'sawtooth', 0.09, 0.7); tone(380, 0.1, 'square', 0.04, 0.7, 0.03); break;
    case 'zap': noise(0.12, 0.18, 5000, 'highpass'); tone(1400, 0.12, 'sawtooth', 0.05, 0.2); break;
    case 'win': chord([523, 659, 784, 1046], 0.12, 0.3, 'square', 0.06); break;
    case 'lose': chord([392, 330, 262, 196], 0.2, 0.4, 'triangle', 0.12); break;
  }
}
