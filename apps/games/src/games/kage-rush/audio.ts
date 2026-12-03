// Kage Rush sounds: made-up Web Audio effects and a little looping beat. No sound files.
export type Sound =
  | 'jump' | 'djump' | 'land' | 'slide' | 'dash' | 'slash' | 'kill' | 'hurt' | 'coin' | 'power'
  | 'fever' | 'wall' | 'break' | 'rescue' | 'over' | 'buy' | 'click' | 'deflect' | 'slam' | 'zone';

const MUTE_KEY = 'kage-rush-muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}

let sfxOn = true;
/** The title-screen demo run stays quiet. */
export const setSfx = (on: boolean) => (sfxOn = on);
export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (master) master.gain.value = m ? 0 : 1;
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, vol: number, freq: number, delay = 0, type: BiquadFilterType = 'lowpass') {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (type === 'lowpass') f.frequency.exponentialRampToValueAtTime(Math.max(60, freq / 6), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** `n` nudges the pitch for streaks (coin 8 in a row sounds higher than coin 1). */
export function play(s: Sound, n = 0) {
  if (muted || !ctx || !sfxOn) return;
  switch (s) {
    case 'jump':
      tone(320, 0.14, 'square', 0.04, 260);
      break;
    case 'djump':
      tone(420, 0.16, 'square', 0.04, 420);
      noise(0.12, 0.06, 3000, 0, 'highpass');
      break;
    case 'land':
      noise(0.08, 0.1, 700);
      break;
    case 'slide':
      noise(0.3, 0.07, 2500, 0, 'bandpass');
      break;
    case 'dash':
      noise(0.25, 0.16, 5000);
      tone(200, 0.2, 'sawtooth', 0.04, 600);
      break;
    case 'slash':
      noise(0.14, 0.14, 6000, 0, 'highpass');
      tone(1400, 0.08, 'triangle', 0.03, -800);
      break;
    case 'kill':
      noise(0.2, 0.18, 1800);
      tone(660 + Math.min(n, 10) * 70, 0.12, 'square', 0.05, 300);
      break;
    case 'hurt':
      tone(220, 0.3, 'sawtooth', 0.08, -140);
      noise(0.25, 0.2, 900);
      break;
    case 'coin': {
      const f = 990 * Math.pow(1.06, Math.min(n, 14));
      tone(f, 0.06, 'square', 0.03);
      tone(f * 1.5, 0.09, 'square', 0.03, 0, 0.05);
      break;
    }
    case 'power':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, 0, i * 0.06));
      break;
    case 'fever':
      [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'sawtooth', 0.04, 0, i * 0.05));
      noise(0.6, 0.12, 4000);
      break;
    case 'wall':
      tone(300, 0.25, 'triangle', 0.05, 500);
      break;
    case 'break':
      noise(0.3, 0.22, 1400);
      tone(140, 0.2, 'square', 0.05, -60);
      break;
    case 'rescue':
      tone(200, 0.4, 'sine', 0.08, 700);
      noise(0.3, 0.08, 3000, 0.05, 'highpass');
      break;
    case 'over':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, 0, i * 0.16));
      break;
    case 'buy':
      [660, 880, 1320].forEach((f, i) => tone(f, 0.1, 'square', 0.05, 0, i * 0.07));
      break;
    case 'click':
      tone(700, 0.04, 'square', 0.04);
      break;
    case 'deflect':
      tone(2200, 0.15, 'triangle', 0.06, -600);
      tone(3300, 0.1, 'sine', 0.04);
      break;
    case 'slam':
      noise(0.4, 0.3, 500);
      tone(90, 0.3, 'sine', 0.2, -40);
      break;
    case 'zone':
      [262, 392, 523, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.05, 0, i * 0.09));
      break;
  }
}

// --- the beat: a lookahead scheduler for a short minor-pentatonic loop ---
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
let musicTimer: number | null = null;
let nextTime = 0;
let step = 0;
let musicRoot = 110;
let musicFever = false;

export function setMusicMood(root: number, fever: boolean) {
  musicRoot = root;
  musicFever = fever;
}

function schedule() {
  if (!ctx || !master) return;
  const stepLen = musicFever ? 0.1 : 0.125;
  while (nextTime < ctx.currentTime + 0.2) {
    const t = nextTime - ctx.currentTime;
    const s = step % 32;
    if (!muted && t >= 0) {
      if (s % 4 === 0) {
        // kick
        tone(120, 0.12, 'sine', 0.16, -80, t);
      }
      if (s % 8 === 4) noise(0.1, 0.07, 2500, t, 'highpass'); // snare-ish
      if (s % 2 === 1) noise(0.03, 0.025, 8000, t, 'highpass'); // hat
      const bassNotes = [0, 0, 7, 5];
      if (s % 4 === 0 || s % 8 === 6) {
        const b = bassNotes[Math.floor(s / 8)];
        tone(musicRoot * Math.pow(2, b / 12), 0.18, 'triangle', 0.07, 0, t);
      }
      const melody = [4, -1, 3, -1, 2, 4, -1, 5, 4, -1, 2, -1, 1, -1, 0, -1];
      const m = melody[s % 16];
      if (m >= 0 && (s < 16 || musicFever || s % 3 !== 0)) {
        const semis = SCALE[(m + (s >= 16 ? 1 : 0)) % SCALE.length];
        tone(musicRoot * 4 * Math.pow(2, semis / 12), 0.09, musicFever ? 'sawtooth' : 'square', 0.018, 0, t);
      }
    }
    nextTime += stepLen;
    step++;
  }
}

export function startMusic() {
  if (!ctx || musicTimer !== null) return;
  nextTime = ctx.currentTime + 0.05;
  step = 0;
  musicTimer = window.setInterval(schedule, 50);
}

export function stopMusic() {
  if (musicTimer !== null) window.clearInterval(musicTimer);
  musicTimer = null;
}
