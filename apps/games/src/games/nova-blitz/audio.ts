// Nova Blitz sounds: all made with Web Audio (beeps, noise and a little synth loop), no files.
import { ownMusic } from '../../hub/ownmusic';
export type Sound =
  | 'shoot'
  | 'laser'
  | 'missile'
  | 'hit'
  | 'boom'
  | 'bigboom'
  | 'power'
  | 'shield'
  | 'bomb'
  | 'hurt'
  | 'warn'
  | 'warp'
  | 'blip'
  | 'coin'
  | 'over'
  | 'beam';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
try {
  muted = localStorage.getItem('nova-blitz-muted') === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.02);
  try {
    localStorage.setItem('nova-blitz-muted', m ? '1' : '0');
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
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.45;
    musicGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function closeAudio() {
  stopMusic();
  if (ctx) void ctx.close();
  ctx = null;
  master = null;
  musicGain = null;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, out?: AudioNode) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(25, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out ?? master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number, delay = 0, q = 0.8, endFreq = 0) {
  if (!ctx || !master || !noiseBuf) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

// Don't stack the same sound dozens of times in one frame.
const lastPlayed: Partial<Record<Sound, number>> = {};
const GAP: Partial<Record<Sound, number>> = { shoot: 0.07, hit: 0.04, boom: 0.05, laser: 0.09, missile: 0.08, coin: 0.04, beam: 0.15 };

export function play(s: Sound) {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const gap = GAP[s] ?? 0;
  if (gap && now - (lastPlayed[s] ?? -1) < gap) return;
  lastPlayed[s] = now;
  switch (s) {
    case 'shoot':
      tone(880, 0.06, 'square', 0.035, -500);
      break;
    case 'laser':
      tone(1400, 0.08, 'sawtooth', 0.03, -900);
      break;
    case 'missile':
      noise(0.12, 0.05, 2400, 0, 2, 600);
      break;
    case 'hit':
      tone(300 + Math.random() * 120, 0.04, 'square', 0.03, -150);
      break;
    case 'boom':
      noise(0.35, 0.22, 1800, 0, 0.7, 120);
      tone(140, 0.25, 'sine', 0.12, -90);
      break;
    case 'bigboom':
      noise(1.2, 0.4, 2500, 0, 0.6, 60);
      tone(90, 1.0, 'sine', 0.3, -60);
      tone(60, 1.3, 'triangle', 0.2, -30, 0.1);
      noise(0.8, 0.25, 1200, 0.25, 0.6, 80);
      break;
    case 'power':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.05));
      break;
    case 'shield':
      tone(400, 0.4, 'sine', 0.1, 600);
      tone(600, 0.4, 'triangle', 0.06, 900, 0.05);
      break;
    case 'coin':
      tone(1320, 0.05, 'square', 0.03);
      tone(1760, 0.08, 'square', 0.03, 0, 0.04);
      break;
    case 'bomb':
      tone(60, 1.2, 'sawtooth', 0.25, -30);
      noise(1.5, 0.4, 4000, 0, 0.5, 80);
      tone(1200, 0.6, 'sine', 0.1, -1100);
      break;
    case 'hurt':
      tone(220, 0.3, 'sawtooth', 0.15, -160);
      noise(0.3, 0.2, 1000);
      break;
    case 'warn':
      for (let i = 0; i < 3; i++) {
        tone(440, 0.28, 'square', 0.07, 0, i * 0.6);
        tone(330, 0.28, 'square', 0.07, 0, i * 0.6 + 0.3);
      }
      break;
    case 'warp':
      tone(80, 2.2, 'sawtooth', 0.08, 1600);
      noise(2.2, 0.1, 400, 0, 2, 6000);
      break;
    case 'beam':
      tone(90, 0.5, 'sawtooth', 0.09, 30);
      break;
    case 'blip':
      tone(660, 0.06, 'square', 0.04);
      break;
    case 'over':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.22));
      break;
  }
}

// ---- music: a driving synth loop, scheduled a little ahead ----
let musicTimer = 0;
let nextNote = 0;
let step = 0;
let intense = false;
const BASS = [0, 0, 12, 0, 10, 0, 7, 0, 0, 0, 12, 0, 15, 12, 10, 7];
const ROOTS = [45, 45, 41, 43]; // A, A, F, G (midi)
const LEAD = [12, -1, 15, -1, 19, -1, 17, 15, 12, -1, 10, -1, 12, -1, -1, -1];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function setIntense(on: boolean) {
  intense = on;
}

export function startMusic() {
  if (!ctx || musicTimer) return;
  nextNote = ctx.currentTime + 0.05;
  step = 0;
  musicTimer = window.setInterval(schedule, 50);
  ownMusic(true);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  ownMusic(false);
  musicTimer = 0;
}

function schedule() {
  if (!ctx || !musicGain) return;
  const spb = intense ? 0.105 : 0.125; // seconds per 16th
  while (nextNote < ctx.currentTime + 0.2) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const root = ROOTS[bar];
    const delay = nextNote - ctx.currentTime;
    tone(mtof(root + BASS[s] - 12), spb * 0.9, 'sawtooth', 0.22, 0, delay, musicGain);
    if (s % 4 === 0) {
      // kick
      tone(120, 0.15, 'sine', 0.5, -80, delay, musicGain);
    }
    if (s % 8 === 4) noise(0.12, 0.18, 6000, delay, 0.5, 2000);
    if (s % 2 === 1) noise(0.03, 0.05, 9000, delay, 0.5);
    if (intense || Math.floor(step / 64) % 2 === 1) {
      const l = LEAD[s];
      if (l >= 0) tone(mtof(root + l + 12), spb * 1.8, 'square', 0.08, 0, delay, musicGain);
    }
    nextNote += spb;
    step++;
  }
}
