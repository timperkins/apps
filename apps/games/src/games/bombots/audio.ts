// Made-up Bombots sounds (Web Audio tones and noise), no files needed. Plus a little looping tune.
import { ownMusic } from '../../hub/ownmusic';
export type Sound =
  | 'launch'
  | 'wood'
  | 'ice'
  | 'stone'
  | 'pop'
  | 'boom'
  | 'split'
  | 'zoom'
  | 'grow'
  | 'thud'
  | 'win'
  | 'lose'
  | 'star'
  | 'click'
  | 'stretch';

const KEY = 'bombots-muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem(KEY) === '1';
} catch {
  /* private mode */
}
let lastPlay: Partial<Record<Sound, number>> = {};

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 1;
  try {
    localStorage.setItem(KEY, m ? '1' : '0');
  } catch {
    /* ignore */
  }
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

export function closeAudio() {
  stopMusic();
  void ctx?.close();
  ctx = null;
  master = null;
  lastPlay = {};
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

function noise(dur: number, vol: number, freq: number, delay = 0, type: BiquadFilterType = 'lowpass') {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, freq / 6), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

/** `v` (0..1) is how loud/big the event was. */
export function play(s: Sound, v = 1) {
  if (muted || !ctx) return;
  // don't stack 30 identical crunches in one frame
  const now = ctx.currentTime;
  if ((lastPlay[s] ?? -1) > now - 0.045) return;
  lastPlay[s] = now;
  const vol = Math.max(0.15, Math.min(1, v));
  switch (s) {
    case 'launch':
      noise(0.35, 0.35 * vol, 1800);
      tone(140, 0.3, 'sine', 0.25 * vol, -80);
      break;
    case 'stretch':
      tone(200 + v * 300, 0.05, 'triangle', 0.03);
      break;
    case 'wood':
      noise(0.18, 0.28 * vol, 900);
      tone(220 + Math.random() * 60, 0.12, 'triangle', 0.08 * vol, -90);
      break;
    case 'ice':
      noise(0.25, 0.2 * vol, 6000, 0, 'highpass');
      tone(1800 + Math.random() * 600, 0.15, 'sine', 0.05 * vol, 600);
      tone(2600 + Math.random() * 600, 0.1, 'sine', 0.04 * vol, 0, 0.04);
      break;
    case 'stone':
      noise(0.3, 0.35 * vol, 500);
      tone(90, 0.25, 'sine', 0.15 * vol, -40);
      break;
    case 'pop':
      tone(500, 0.12, 'square', 0.07, 700);
      tone(900, 0.1, 'sine', 0.07, -400, 0.06);
      noise(0.1, 0.15, 3000);
      break;
    case 'boom':
      noise(1.1, 0.6 * vol, 1400);
      tone(80, 0.8, 'sine', 0.4 * vol, -50);
      tone(50, 1, 'triangle', 0.25 * vol, -20, 0.05);
      break;
    case 'split':
      tone(700, 0.08, 'square', 0.05, 400);
      tone(900, 0.08, 'square', 0.05, 400, 0.05);
      tone(1100, 0.1, 'square', 0.05, 400, 0.1);
      break;
    case 'zoom':
      tone(200, 0.4, 'sawtooth', 0.08, 1400);
      noise(0.4, 0.2, 4000, 0, 'bandpass');
      break;
    case 'grow':
      tone(120, 0.45, 'square', 0.08, -60);
      tone(160, 0.45, 'sawtooth', 0.05, -80);
      break;
    case 'thud':
      noise(0.12, 0.2 * vol, 400);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'square', 0.06, 0, i * 0.12));
      tone(1319, 0.5, 'triangle', 0.08, 0, 0.5);
      break;
    case 'lose':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, -20, i * 0.2));
      break;
    case 'star':
      tone(880 * v, 0.2, 'square', 0.06, 200);
      tone(1320 * v, 0.25, 'sine', 0.05, 0, 0.06);
      break;
    case 'click':
      tone(600, 0.05, 'square', 0.04);
      break;
  }
}

// ---------- background tune: a bouncy little loop made from the same beeps ----------
let musicTimer = 0;
let musicStep = 0;
const BASS = [131, 131, 196, 196, 175, 175, 147, 196];
const LEAD = [523, 0, 659, 784, 0, 659, 587, 0, 523, 0, 440, 523, 0, 587, 494, 0];
export function startMusic() {
  if (musicTimer || !ctx) return;
  musicStep = 0;
  ownMusic(true);
  musicTimer = window.setInterval(() => {
    if (!ctx || muted) return;
    const i = musicStep++;
    if (i % 2 === 0) tone(BASS[(i >> 2) % BASS.length], 0.2, 'triangle', 0.17);
    const l = LEAD[i % LEAD.length];
    if (l && (i >> 4) % 2 === 1) tone(l, 0.12, 'square', 0.06);
    if (i % 4 === 2) noise(0.05, 0.07, 6000, 0, 'highpass');
  }, 160);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  ownMusic(false);
  musicTimer = 0;
}
