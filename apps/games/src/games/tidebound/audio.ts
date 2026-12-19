// Tidebound's sounds and its sea shanty, made on the spot with Web Audio (no sound files).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const last = new Map<string, number>();

function ac() {
  if (!ctx) {
    try { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination); } catch { return null; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, out?: AudioNode) {
  const a = ac();
  if (!a || !master) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out ?? master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, vol: number, freq = 800, type: BiquadFilterType = 'lowpass', delay = 0) {
  const a = ac();
  if (!a || !master) return;
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf;
  f.type = type; f.frequency.value = freq;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(a.currentTime + delay);
}

export type Sound = 'cannon' | 'splash' | 'hit' | 'coin' | 'bell' | 'pearl' | 'ghost' | 'roar' | 'bubble' | 'reel' | 'catch' | 'beep' | 'go' | 'win' | 'hurt' | 'swing' | 'lever' | 'door' | 'boom' | 'buy' | 'creak' | 'thunder' | 'chest' | 'talk' | 'bite';

export function sound(s: Sound, vol = 1) {
  const now = performance.now();
  if ((last.get(s) ?? 0) > now - 45) return;
  last.set(s, now);
  const v = (x: number) => x * vol;
  switch (s) {
    case 'cannon': noise(0.7, v(0.9), 380); tone(70, 0.4, 'sine', v(0.6), 0.5); break;
    case 'boom': noise(0.9, v(0.7), 600); tone(55, 0.6, 'sine', v(0.5), 0.6); break;
    case 'splash': noise(0.5, v(0.35), 2200, 'bandpass'); break;
    case 'hit': tone(220, 0.08, 'square', v(0.12), 0.6); noise(0.08, v(0.25), 3000); break;
    case 'swing': noise(0.15, v(0.18), 4000, 'highpass'); break;
    case 'coin': tone(1320, 0.08, 'triangle', v(0.15)); tone(1760, 0.12, 'triangle', v(0.15), 0, 0.07); break;
    case 'bell': for (const [f, d] of [[880, 0], [660, 0.18]]) tone(f, 1.2, 'sine', v(0.18), 0, d); break;
    case 'pearl': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.9, 'sine', v(0.16), 0, i * 0.11)); break;
    case 'ghost': tone(300, 1.6, 'sine', v(0.08), 0.5); tone(305, 1.6, 'sine', v(0.08), 0.48); break;
    case 'roar': noise(2.2, v(0.8), 240); tone(48, 2, 'sawtooth', v(0.25), 0.7); break;
    case 'bubble': tone(500 + Math.random() * 400, 0.1, 'sine', v(0.08), 1.8); break;
    case 'reel': tone(1800, 0.03, 'square', v(0.04)); break;
    case 'catch': noise(0.4, v(0.3), 1800, 'bandpass'); [660, 880, 1100].forEach((f, i) => tone(f, 0.25, 'triangle', v(0.14), 0, 0.1 + i * 0.08)); break;
    case 'beep': tone(660, 0.18, 'square', v(0.1)); break;
    case 'go': tone(990, 0.4, 'square', v(0.12)); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', v(0.16), 0, i * 0.12)); break;
    case 'hurt': tone(160, 0.2, 'sawtooth', v(0.14), 0.6); break;
    case 'lever': tone(180, 0.15, 'square', v(0.1), 0.7); noise(0.3, v(0.2), 500); break;
    case 'door': noise(2.5, v(0.5), 300); tone(60, 2.5, 'sine', v(0.3)); break;
    case 'buy': tone(880, 0.1, 'triangle', v(0.14)); tone(1320, 0.2, 'triangle', v(0.14), 0, 0.08); break;
    case 'creak': tone(120 + Math.random() * 60, 0.5, 'sawtooth', v(0.03), 1.3); break;
    case 'thunder': noise(2.5, v(0.7), 200); break;
    case 'chest': tone(392, 0.15, 'triangle', v(0.14)); tone(523, 0.15, 'triangle', v(0.14), 0, 0.1); tone(784, 0.4, 'triangle', v(0.16), 0, 0.2); break;
    case 'talk': tone(320 + Math.random() * 120, 0.05, 'triangle', v(0.05)); break;
    case 'bite': noise(0.12, v(0.35), 1400); break;
  }
}

// ---------- the sea: waves and a shanty ----------
let seaSrc: AudioBufferSourceNode | null = null, seaGain: GainNode | null = null, seaFilter: BiquadFilterNode | null = null;
let musicOn = true, musicTimer = 0, musicGain: GainNode | null = null, bar = 0;

export function startSea() {
  const a = ac();
  if (!a || !master || seaSrc) return;
  const n = a.sampleRate * 4, buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < n; i++) { b = b * 0.98 + (Math.random() * 2 - 1) * 0.02; d[i] = b * 6; }
  seaSrc = a.createBufferSource(); seaSrc.buffer = buf; seaSrc.loop = true;
  seaFilter = a.createBiquadFilter(); seaFilter.type = 'lowpass'; seaFilter.frequency.value = 600;
  seaGain = a.createGain(); seaGain.gain.value = 0.25;
  seaSrc.connect(seaFilter).connect(seaGain).connect(master);
  seaSrc.start();
  musicGain = a.createGain(); musicGain.gain.value = 0.5; musicGain.connect(master);
  musicTimer = window.setInterval(playBar, 2400);
}

/** How the sea sounds: louder in a storm, muffled underwater. */
export function setSea(storm: number, under: boolean, t: number) {
  if (!seaGain || !seaFilter) return;
  seaGain.gain.value = (0.18 + storm * 0.5) * (0.75 + 0.25 * Math.sin(t * 0.7));
  seaFilter.frequency.value = under ? 260 : 500 + storm * 900;
  if (musicGain) musicGain.gain.value = musicOn ? (under ? 0.25 : 0.5) * (1 - storm * 0.5) : 0;
}

export function toggleMusic() { musicOn = !musicOn; return musicOn; }
export const musicIsOn = () => musicOn;

// A gentle original shanty in D minor: four chords, a melody that wanders, a drum on the downbeat.
const CHORDS = [[146.8, 174.6, 220], [116.5, 146.8, 174.6], [130.8, 164.8, 196], [110, 138.6, 164.8]];
const MELODY = [
  [587, 659, 698, 659, 587, 523],
  [587, 523, 466, 440, 466, 523],
  [523, 587, 659, 587, 523, 440],
  [440, 466, 523, 554, 587, 0],
];
function playBar() {
  if (!musicOn || !ctx || !musicGain) return;
  const i = bar % 4;
  for (const f of CHORDS[i]) tone(f, 2.3, 'triangle', 0.035, 0, 0, musicGain);
  tone(CHORDS[i][0] / 2, 0.5, 'sine', 0.09, 0.8, 0, musicGain);
  tone(CHORDS[i][0] / 2, 0.4, 'sine', 0.06, 0.8, 1.2, musicGain);
  const mel = MELODY[(i + Math.floor(bar / 4)) % 4];
  mel.forEach((f, k) => { if (f && (bar % 8 > 1)) tone(f, 0.5, 'sine', 0.05, 0, k * 0.4, musicGain!); });
  bar++;
}

export function stopSea() {
  try { seaSrc?.stop(); } catch { /* already stopped */ }
  seaSrc = null;
  clearInterval(musicTimer);
}
