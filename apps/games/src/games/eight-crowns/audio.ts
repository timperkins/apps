// Eight Crowns sounds and music, made on the spot with Web Audio (no sound files).
// The music is a little medieval tune: a lute-like arpeggio in peace, drums and low horns in war, a jig at feasts.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const last = new Map<string, number>();

function ac() {
  if (!ctx) {
    try { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination); } catch { return null; }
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
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out ?? master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, low = 800, delay = 0, out?: AudioNode) {
  const a = ac();
  if (!a || !master) return;
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf;
  f.type = 'lowpass';
  f.frequency.value = low;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(out ?? master);
  src.start(a.currentTime + delay);
}

export function sound(name: string) {
  const t = performance.now();
  if (t - (last.get(name) ?? 0) < 45) return;
  last.set(name, t);
  switch (name) {
    case 'swing': noise(0.14, 0.18, 2400); break;
    case 'hit': tone(170, 0.1, 'triangle', 0.22, 0.5); noise(0.07, 0.18, 1000); break;
    case 'clang': tone(620, 0.25, 'square', 0.05, 0.98); tone(930, 0.2, 'triangle', 0.06); break;
    case 'bow': tone(330, 0.16, 'triangle', 0.12, 0.55); noise(0.05, 0.08, 3500); break;
    case 'magic': tone(880, 0.25, 'sine', 0.09, 1.6); tone(1320, 0.2, 'sine', 0.05, 1.4, 0.04); break;
    case 'note': tone([523, 587, 659, 784][Math.floor(Math.random() * 4)], 0.3, 'triangle', 0.12); break;
    case 'chop': noise(0.09, 0.3, 1400); tone(240, 0.06, 'square', 0.05, 0.6); break;
    case 'rock': noise(0.12, 0.35, 700); tone(120, 0.08, 'square', 0.06, 0.5); break;
    case 'coin': tone(988, 0.06, 'square', 0.04); tone(1319, 0.1, 'square', 0.04, 1, 0.06); break;
    case 'fell': noise(0.6, 0.3, 500); tone(90, 0.5, 'sawtooth', 0.08, 0.5); break;
    case 'build': [0, 0.12, 0.24].forEach((d) => { noise(0.08, 0.3, 900, d); tone(180, 0.06, 'square', 0.06, 0.6, d); }); [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'triangle', 0.08, 1, 0.4 + i * 0.08)); break;
    case 'shard': [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.6, 'sine', 0.1, 1, i * 0.09)); break;
    case 'lvl': [523, 659, 784, 1046, 1319].forEach((f, i) => tone(f, 0.25, 'square', 0.05, 1, i * 0.07)); break;
    case 'hurt': tone(220, 0.18, 'sawtooth', 0.1, 0.5); break;
    case 'down': tone(300, 0.7, 'sawtooth', 0.1, 0.3); break;
    case 'slam': noise(0.6, 0.6, 300); tone(55, 0.5, 'sine', 0.5, 0.6); break;
    case 'nova': noise(0.5, 0.25, 4000); tone(1200, 0.5, 'sine', 0.08, 0.4); break;
    case 'heal': [659, 880, 1109].forEach((f, i) => tone(f, 0.5, 'sine', 0.08, 1, i * 0.08)); break;
    case 'hymn': [392, 494, 587, 784].forEach((f, i) => tone(f, 0.5, 'triangle', 0.08, 1, i * 0.1)); break;
    case 'howl': tone(400, 0.9, 'sine', 0.12, 1.5); tone(600, 0.7, 'sine', 0.06, 1.3, 0.2); break;
    case 'dash': noise(0.25, 0.25, 3000); break;
    case 'horn': tone(146, 1.1, 'sawtooth', 0.09, 1); tone(220, 1.1, 'sawtooth', 0.06, 1, 0.05); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'square', 0.07, 1, i * 0.14)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, 1, i * 0.22)); break;
    case 'catch': tone(1046 + Math.random() * 300, 0.12, 'sine', 0.1); break;
    case 'flap': noise(0.18, 0.15, 600); break;
    case 'click': tone(660, 0.05, 'square', 0.03); break;
    case 'warn': tone(180, 0.35, 'square', 0.06, 1.3); break;
  }
}

// ---------- music ----------
export type Song = 'peace' | 'war' | 'feast' | 'boss' | 'sad' | '';
let song: Song = '';
let timer = 0;
let musicOn = (() => { try { return localStorage.getItem('eight-crowns-music') !== 'off'; } catch { return true; } })();
let beat = 0;
let bus: GainNode | null = null;

const N = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// a few bars each: [melody notes (midi, 0 = rest)], [bass notes]
const SONGS: Record<Exclude<Song, ''>, { tempo: number; mel: number[]; bass: number[]; drum?: boolean; wave: OscillatorType }> = {
  peace: { tempo: 0.26, wave: 'triangle', mel: [62, 69, 74, 69, 66, 69, 74, 69, 64, 67, 71, 67, 62, 66, 69, 66, 67, 71, 74, 71, 69, 73, 76, 73, 74, 0, 69, 0, 66, 0, 62, 0], bass: [50, 50, 47, 47, 43, 43, 45, 45] },
  war: { tempo: 0.2, wave: 'sawtooth', mel: [57, 0, 57, 60, 62, 0, 60, 57, 55, 0, 55, 57, 53, 0, 52, 0], bass: [45, 45, 43, 41], drum: true },
  feast: { tempo: 0.16, wave: 'square', mel: [67, 71, 74, 71, 67, 71, 74, 79, 76, 74, 72, 71, 69, 71, 72, 69, 67, 71, 74, 71, 72, 76, 79, 76, 74, 72, 71, 69, 67, 0, 67, 0], bass: [43, 43, 48, 48, 50, 50, 43, 43], drum: true },
  boss: { tempo: 0.22, wave: 'sawtooth', mel: [50, 53, 57, 56, 50, 53, 58, 57, 50, 53, 57, 61, 62, 0, 61, 0], bass: [38, 38, 34, 37], drum: true },
  sad: { tempo: 0.42, wave: 'sine', mel: [69, 0, 72, 71, 69, 0, 64, 0, 65, 0, 69, 67, 65, 64, 62, 0, 64, 0, 69, 0, 68, 0, 71, 0, 69, 0, 0, 0, 0, 0, 0, 0], bass: [45, 41, 38, 40] },
};

function tick() {
  if (!song || !musicOn) return;
  const s = SONGS[song];
  const a = ac();
  if (!a || !master) return;
  if (!bus) { bus = a.createGain(); bus.gain.value = 0.55; bus.connect(master); }
  const m = s.mel[beat % s.mel.length];
  if (m) tone(N(m), s.tempo * 1.8, s.wave, song === 'war' || song === 'boss' ? 0.025 : 0.04, 1, 0, bus);
  if (beat % 4 === 0) tone(N(s.bass[(beat / 4) % s.bass.length]), s.tempo * 3.8, 'triangle', 0.06, 1, 0, bus);
  if (s.drum) {
    if (beat % 4 === 0) { tone(70, 0.18, 'sine', 0.18, 0.5, 0, bus); }
    if (beat % 4 === 2) noise(0.08, song === 'feast' ? 0.1 : 0.16, 1800, 0, bus);
  }
  beat++;
}

export function playSong(s: Song) {
  if (s === song) return;
  song = s;
  beat = 0;
  clearInterval(timer);
  if (s) timer = window.setInterval(tick, SONGS[s].tempo * 1000);
}

export function musicEnabled() { return musicOn; }
export function setMusic(on: boolean) {
  musicOn = on;
  try { localStorage.setItem('eight-crowns-music', on ? 'on' : 'off'); } catch { /* private mode */ }
}
export function stopMusic() { clearInterval(timer); song = ''; }
