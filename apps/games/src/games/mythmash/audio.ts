// Mythmash Academy sounds and music, made on the spot with Web Audio (no sound files).
// Each place has its own little tune: a gentle one at the academy, a mysterious one in the ruins, a bouncy one
// for the Tourney and a tense one for the siege.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
const last = new Map<string, number>();
let muted = localStorage.getItem('mythmash-mute') === '1';

function ac() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.11;
    musicGain.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('mythmash-mute', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 1;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, out?: AudioNode) {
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
  o.connect(g).connect(out ?? master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, low = 800, delay = 0) {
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
  src.connect(f).connect(g).connect(master!);
  src.start(a.currentTime + delay);
}

export function sound(name: string) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 45) return;
  last.set(name, t);
  if (!ac()) return;
  switch (name) {
    case 'swing': noise(0.13, 0.18, 2400); break;
    case 'whack': tone(170, 0.1, 'triangle', 0.22, 0.5); noise(0.08, 0.18, 1000); break;
    case 'bolt': tone(880, 0.18, 'sine', 0.08, 0.4); tone(1320, 0.12, 'triangle', 0.04, 0.5); break;
    case 'spark': tone(1500, 0.05, 'square', 0.03, 0.6); break;
    case 'note': [784, 988].forEach((f, i) => tone(f, 0.16, 'triangle', 0.07, 1, i * 0.05)); break;
    case 'arrow': tone(320, 0.16, 'triangle', 0.12, 0.55); noise(0.05, 0.07, 3500); break;
    case 'boom': noise(0.8, 0.6, 420); tone(70, 0.6, 'sine', 0.4, 0.5); break;
    case 'nova': noise(0.6, 0.4, 900); tone(220, 0.5, 'sawtooth', 0.08, 2.2); break;
    case 'heal': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'sine', 0.08, 1, i * 0.08)); break;
    case 'bash': tone(110, 0.25, 'square', 0.15, 0.5); noise(0.3, 0.35, 700); break;
    case 'dash': noise(0.25, 0.22, 3000); tone(600, 0.2, 'sine', 0.05, 3); break;
    case 'pounce': tone(260, 0.2, 'sawtooth', 0.1, 0.6); noise(0.12, 0.2, 1500); break;
    case 'build': [196, 262, 330].forEach((f, i) => tone(f, 0.1, 'square', 0.08, 1, i * 0.08)); noise(0.1, 0.15, 900, 0.2); break;
    case 'hurt': tone(220, 0.18, 'sawtooth', 0.11, 0.5); break;
    case 'ko': tone(330, 0.6, 'triangle', 0.12, 0.3); break;
    case 'enemyko': tone(200, 0.3, 'triangle', 0.1, 0.4); noise(0.3, 0.15, 600); break;
    case 'slam': noise(1, 0.7, 260); tone(50, 0.8, 'sine', 0.5, 0.6); break;
    case 'warn': tone(440, 0.15, 'square', 0.06); tone(440, 0.15, 'square', 0.06, 1, 0.3); break;
    case 'rune': [392, 587, 784].forEach((f, i) => tone(f, 0.6, 'sine', 0.1, 1, i * 0.12)); break;
    case 'door': noise(1.6, 0.4, 300); tone(55, 1.5, 'sawtooth', 0.12, 0.8); break;
    case 'calm': tone(660 + Math.random() * 220, 0.25, 'sine', 0.07); break;
    case 'tamed': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.35, 'triangle', 0.09, 1, i * 0.1)); break;
    case 'trophy': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', 0.08, 1, i * 0.12)); break;
    case 'level': [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, 1, i * 0.07)); break;
    case 'click': tone(900, 0.04, 'square', 0.04); break;
    case 'talk': tone(500 + Math.random() * 200, 0.04, 'triangle', 0.035); break;
    case 'poof': noise(0.3, 0.2, 1800); tone(500, 0.25, 'sine', 0.05, 2); break;
    case 'tick': tone(660, 0.12, 'sine', 0.12); break;
    case 'go': tone(990, 0.5, 'sine', 0.16); break;
    case 'jump': tone(300, 0.12, 'sine', 0.05, 1.8); break;
    case 'boing': tone(180, 0.35, 'sine', 0.14, 3.5); break;
    case 'heart': [880, 1175].forEach((f, i) => tone(f, 0.18, 'sine', 0.07, 1, i * 0.1)); break;
    case 'right': [659, 988].forEach((f, i) => tone(f, 0.18, 'triangle', 0.09, 1, i * 0.1)); break;
    case 'wrong': tone(220, 0.3, 'square', 0.06, 0.7); break;
    case 'combo': [659, 988, 1318].forEach((f, i) => tone(f, 0.2, 'square', 0.07, 1.2, i * 0.04)); noise(0.2, 0.25, 2200); break;
    case 'zap': noise(0.12, 0.2, 5000); tone(1200, 0.12, 'sawtooth', 0.05, 0.3); break;
    case 'frost': [1568, 1318, 1046].forEach((f, i) => tone(f, 0.35, 'sine', 0.07, 0.8, i * 0.05)); break;
    case 'well': tone(90, 1.6, 'sawtooth', 0.12, 2.5); break;
    case 'drum': [0, 0.14, 0.28, 0.36].forEach((d) => { tone(120, 0.16, 'sine', 0.35, 0.5, d); noise(0.05, 0.12, 900, d); }); break;
    case 'howl': tone(330, 0.7, 'sawtooth', 0.09, 1.6); tone(220, 0.7, 'triangle', 0.1, 1.5); break;
    case 'guard': tone(1500, 0.12, 'triangle', 0.09, 0.8); break;
    case 'win': [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.25, 'square', 0.07, 1, i * 0.12)); break;
  }
}

// ---------- music ----------
type Tune = { bpm: number; wave: OscillatorType; bass: number[]; mel: number[]; vol: number };
// semitones from A3 (220 Hz); -99 is a rest
const TUNES: Tune[] = [
  // the academy: warm and hopeful
  { bpm: 92, wave: 'triangle', vol: 1, bass: [3, 3, 10, 10, 8, 8, 5, 5], mel: [15, 19, 22, 19, 20, 19, 17, 15, 17, 15, 12, 15, 17, -99, 15, -99] },
  // the ruins: mysterious
  { bpm: 78, wave: 'sine', vol: 1.1, bass: [0, 0, 5, 5, 3, 3, -2, -2], mel: [12, 15, 19, 15, 17, 15, 12, 10, 12, -99, 7, 10, 12, -99, -99, -99] },
  // the Tourney: bouncy
  { bpm: 132, wave: 'square', vol: 0.55, bass: [5, 5, 12, 5, 10, 10, 12, 12], mel: [17, 21, 24, 21, 22, 21, 19, 17, 19, 21, 22, 24, 26, 24, 21, -99] },
  // the siege: tense
  { bpm: 112, wave: 'sawtooth', vol: 0.45, bass: [0, 0, 0, 1, 0, 0, -2, -1], mel: [12, -99, 15, 12, 13, -99, 12, 10, 12, -99, 15, 17, 18, 17, 15, 13] },
  // the Practice Grounds: playful
  { bpm: 120, wave: 'square', vol: 0.5, bass: [7, 7, 14, 7, 12, 12, 10, 10], mel: [19, 23, 26, 23, 24, -99, 23, 21, 19, 21, 23, 19, 16, -99, 19, -99] },
  // Beat Keeper: Maestro Zephyra's band (120 bpm, so a note every 0.25 s lines up with the song)
  { bpm: 120, wave: 'triangle', vol: 0.8, bass: [0, 0, 7, 7, 5, 5, 7, 7], mel: [12, 16, 19, 16, 17, 16, 14, 12, 14, 16, 17, 19, 21, 19, 16, 14] },
  // the Ember Hall: low and creeping, with a hopeful bit
  { bpm: 100, wave: 'triangle', vol: 0.9, bass: [0, 0, -4, -4, -2, -2, 0, 3], mel: [12, -99, 15, -99, 19, 18, 15, -99, 12, 10, 8, -99, 10, 12, -99, -99] },
];
let tuneTimer = 0;
let tuneIx = -1;
let beat = 0;

export function music(zone: number) {
  if (zone === tuneIx) return;
  tuneIx = zone;
  clearInterval(tuneTimer);
  beat = 0;
  if (zone < 0) return;
  const tune = TUNES[zone] ?? TUNES[0];
  const stepS = 60 / tune.bpm / 2;
  tuneTimer = window.setInterval(() => {
    const a = ac();
    if (!a || !musicGain || document.hidden) return;
    const b = beat++;
    const hz = (s: number) => 220 * 2 ** (s / 12);
    if (b % 2 === 0) {
      const bn = tune.bass[(b / 2) % tune.bass.length];
      tone(hz(bn - 12), stepS * 1.9, 'triangle', 0.5 * tune.vol, 0, 0, musicGain);
    }
    const m = tune.mel[b % tune.mel.length];
    if (m > -90) tone(hz(m), stepS * 1.6, tune.wave, 0.32 * tune.vol, 0, 0, musicGain);
    if (b % 8 === 4 && zone >= 2) noise(0.05, 0.05, 6000);
    if (zone === 5 && b % 2 === 0) noise(0.03, 0.08, 1800);
  }, stepS * 1000);
}
