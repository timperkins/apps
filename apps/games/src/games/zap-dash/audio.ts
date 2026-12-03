// Zap Dash sounds: little synth blips and a chiptune loop, all made with Web Audio (no files).
export type Sound =
  | 'jump'
  | 'walljump'
  | 'dash'
  | 'land'
  | 'bolt'
  | 'star'
  | 'stomp'
  | 'zap'
  | 'hurt'
  | 'spring'
  | 'bump'
  | 'check'
  | 'crumble'
  | 'shoot'
  | 'heart'
  | 'win'
  | 'boss'
  | 'bosshit'
  | 'quake'
  | 'select';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem('zap-dash-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.02);
  try {
    localStorage.setItem('zap-dash-muted', m ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.22;
    musicGain.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, out?: AudioNode) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out ?? master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, freq / 8), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

let lastBolt = 0;
let boltStep = 0;

export function play(s: Sound) {
  if (!ctx || muted) return;
  switch (s) {
    case 'jump':
      tone(330, 0.16, 'square', 0.12, 440);
      break;
    case 'walljump':
      tone(420, 0.14, 'square', 0.12, 500);
      noise(0.06, 0.08, 3000);
      break;
    case 'dash':
      noise(0.22, 0.22, 6000);
      tone(900, 0.2, 'sawtooth', 0.08, -600);
      tone(1400, 0.12, 'square', 0.05, 800);
      break;
    case 'land':
      noise(0.07, 0.1, 900);
      break;
    case 'bolt': {
      // quick bolts climb in pitch
      const now = ctx.currentTime;
      boltStep = now - lastBolt < 0.4 ? Math.min(boltStep + 1, 10) : 0;
      lastBolt = now;
      const f = 990 * Math.pow(2, boltStep / 12);
      tone(f, 0.08, 'square', 0.08);
      tone(f * 1.5, 0.12, 'square', 0.07, 0, 0.05);
      break;
    }
    case 'star':
      [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, 0, i * 0.06));
      break;
    case 'stomp':
      tone(240, 0.12, 'square', 0.16, -150);
      noise(0.1, 0.15, 1500);
      break;
    case 'zap':
      tone(1200, 0.18, 'sawtooth', 0.12, -1000);
      noise(0.15, 0.18, 5000);
      break;
    case 'hurt':
      tone(300, 0.3, 'sawtooth', 0.15, -220);
      tone(220, 0.3, 'square', 0.1, -150, 0.05);
      break;
    case 'spring':
      tone(200, 0.3, 'triangle', 0.18, 900);
      tone(300, 0.25, 'square', 0.06, 1200);
      break;
    case 'bump':
      tone(160, 0.08, 'square', 0.14, -40);
      break;
    case 'check':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.1, 0, i * 0.08));
      break;
    case 'crumble':
      noise(0.25, 0.14, 700);
      break;
    case 'shoot':
      tone(500, 0.15, 'square', 0.07, -300);
      break;
    case 'heart':
      [660, 880, 1320].forEach((f, i) => tone(f, 0.2, 'triangle', 0.14, 0, i * 0.07));
      break;
    case 'win':
      [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.22, 'square', 0.1, 0, i * 0.1));
      [262, 330, 392, 523].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, 0, i * 0.2));
      break;
    case 'boss':
      [110, 104, 98, 92].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.16, 0, i * 0.25));
      break;
    case 'bosshit':
      tone(180, 0.4, 'sawtooth', 0.2, -120);
      noise(0.3, 0.25, 2000);
      break;
    case 'quake':
      noise(0.5, 0.35, 400);
      tone(70, 0.4, 'sine', 0.3, -30);
      break;
    case 'select':
      tone(660, 0.07, 'square', 0.1);
      tone(990, 0.09, 'square', 0.08, 0, 0.05);
      break;
  }
}

// ---- music: a tiny step sequencer, one tune per world ----
type Tune = { bpm: number; bass: number[]; lead: number[]; wave: OscillatorType };
// MIDI notes, 0 = rest. 16 steps a bar, 2 bars.
const TUNES: Record<string, Tune> = {
  hills: {
    bpm: 138,
    wave: 'square',
    bass: [48, 0, 55, 0, 52, 0, 55, 0, 53, 0, 57, 0, 55, 0, 59, 0, 48, 0, 55, 0, 52, 0, 55, 0, 50, 0, 55, 0, 43, 0, 47, 0],
    lead: [72, 0, 76, 79, 0, 76, 74, 0, 77, 0, 81, 0, 79, 0, 0, 0, 72, 0, 76, 79, 0, 84, 83, 0, 81, 79, 77, 0, 74, 0, 0, 0],
  },
  caves: {
    bpm: 118,
    wave: 'triangle',
    bass: [45, 0, 0, 45, 0, 0, 52, 0, 41, 0, 0, 41, 0, 0, 48, 0, 43, 0, 0, 43, 0, 0, 50, 0, 40, 0, 0, 40, 0, 44, 0, 0],
    lead: [69, 0, 72, 0, 76, 0, 74, 72, 0, 0, 69, 0, 72, 0, 0, 0, 67, 0, 71, 0, 74, 0, 72, 71, 0, 0, 68, 0, 71, 0, 0, 0],
  },
  magma: {
    bpm: 150,
    wave: 'sawtooth',
    bass: [40, 40, 0, 40, 43, 0, 40, 0, 46, 0, 45, 0, 43, 0, 42, 0, 40, 40, 0, 40, 43, 0, 40, 0, 47, 0, 46, 0, 45, 43, 42, 0],
    lead: [64, 0, 67, 0, 70, 0, 69, 67, 0, 64, 0, 0, 62, 0, 64, 0, 64, 0, 67, 0, 70, 72, 71, 70, 69, 0, 67, 0, 64, 0, 0, 0],
  },
  sky: {
    bpm: 144,
    wave: 'square',
    bass: [50, 0, 57, 0, 50, 0, 57, 0, 46, 0, 53, 0, 46, 0, 53, 0, 48, 0, 55, 0, 48, 0, 55, 0, 45, 0, 52, 0, 45, 0, 49, 0],
    lead: [74, 0, 78, 81, 0, 78, 81, 86, 0, 84, 82, 0, 81, 0, 77, 0, 79, 0, 76, 79, 0, 84, 0, 83, 81, 0, 76, 0, 73, 0, 0, 0],
  },
  boss: {
    bpm: 164,
    wave: 'sawtooth',
    bass: [38, 38, 50, 38, 38, 49, 38, 38, 48, 38, 38, 47, 38, 46, 45, 44, 38, 38, 50, 38, 38, 49, 38, 38, 41, 41, 53, 41, 43, 43, 55, 43],
    lead: [74, 0, 73, 0, 74, 0, 77, 0, 76, 0, 74, 0, 73, 0, 70, 0, 74, 0, 73, 0, 74, 0, 81, 0, 79, 77, 76, 74, 73, 0, 0, 0],
  },
};

let musicTimer = 0;
let tune: Tune | null = null;
let step = 0;
let nextTime = 0;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export function startMusic(name: string) {
  stopMusic();
  if (!ctx) return;
  tune = TUNES[name] ?? TUNES.hills;
  step = 0;
  nextTime = ctx.currentTime + 0.1;
  musicTimer = window.setInterval(schedule, 50);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = 0;
  tune = null;
}
function schedule() {
  if (!ctx || !tune || !musicGain) return;
  const stepDur = 60 / tune.bpm / 4;
  while (nextTime < ctx.currentTime + 0.2) {
    const i = step % tune.bass.length;
    const d = nextTime - ctx.currentTime;
    if (!muted) {
      if (tune.bass[i]) tone(midi(tune.bass[i]), stepDur * 1.6, 'triangle', 0.5, 0, d, musicGain);
      if (tune.lead[i]) tone(midi(tune.lead[i]), stepDur * 1.8, tune.wave, 0.16, 0, d, musicGain);
      if (i % 4 === 0) {
        // kick-ish thump
        tone(120, 0.1, 'sine', 0.5, -80, d, musicGain);
      }
    }
    step++;
    nextTime += stepDur;
  }
}
