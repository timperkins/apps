// Arcadia Drift sounds and chiptune music, made in code with Web Audio (no audio files).
import type { ZoneId } from './data';
import { ownMusic } from '../../hub/ownmusic';

const KEY = 'arcadia-drift-muted';
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem(KEY) === '1';

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  localStorage.setItem(KEY, muted ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : 1;
  return muted;
}

function ctx(): AudioContext | null {
  try {
    if (!ac) {
      ac = new AudioContext();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') void ac.resume();
    return ac;
  } catch {
    return null;
  }
}

/** Call from a tap or key press: browsers keep sound locked until then. */
export const unlock = () => void ctx();

function tone(freq: number, len: number, type: OscillatorType = 'square', vol = 0.06, at = 0, slide = 0) {
  const a = ctx();
  if (!a || !master || muted) return;
  const t0 = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + len);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + len + 0.02);
}

function noise(len: number, vol = 0.08, at = 0, hi = 2000) {
  const a = ctx();
  if (!a || !master || muted) return;
  const n = Math.floor(a.sampleRate * len);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = hi;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(a.currentTime + at);
}

let lastHit = 0;
export const sfx = {
  swing: () => noise(0.08, 0.05, 0, 3500),
  shoot: () => tone(880, 0.07, 'square', 0.03, 0, -500),
  laser: () => tone(1400, 0.05, 'sawtooth', 0.02, 0, -900),
  hit: () => { const n = performance.now(); if (n - lastHit < 40) return; lastHit = n; tone(220, 0.06, 'square', 0.04, 0, -120); },
  block: () => noise(0.06, 0.05, 0, 900),
  break: () => { noise(0.18, 0.09, 0, 1200); tone(160, 0.12, 'triangle', 0.05, 0, -80); },
  die: () => { tone(500, 0.12, 'square', 0.05, 0, -380); noise(0.15, 0.05, 0.02, 2500); },
  boom: () => { noise(0.45, 0.16, 0, 700); tone(90, 0.4, 'sine', 0.12, 0, -50); },
  ticket: () => tone(1320, 0.06, 'square', 0.025, 0, 300),
  cube: () => { tone(660, 0.06, 'triangle', 0.05); tone(990, 0.08, 'triangle', 0.05, 0.05); },
  key: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'square', 0.05, i * 0.08)),
  heal: () => [392, 523, 659].forEach((f, i) => tone(f, 0.22, 'sine', 0.06, i * 0.07)),
  hurt: () => tone(180, 0.18, 'sawtooth', 0.06, 0, -100),
  down: () => [400, 300, 200].forEach((f, i) => tone(f, 0.18, 'square', 0.05, i * 0.12)),
  up: () => [330, 440, 660].forEach((f, i) => tone(f, 0.12, 'square', 0.05, i * 0.07)),
  special: () => { tone(300, 0.25, 'sawtooth', 0.05, 0, 600); noise(0.2, 0.04, 0, 4000); },
  zap: () => { tone(1800, 0.15, 'sawtooth', 0.04, 0, -1500); noise(0.1, 0.04); },
  beep: (go: boolean) => tone(go ? 1046 : 523, go ? 0.4 : 0.18, 'square', 0.07),
  lap: () => [784, 988].forEach((f, i) => tone(f, 0.12, 'square', 0.05, i * 0.09)),
  win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.2, 'square', 0.06, i * 0.11)),
  talk: () => tone(600 + Math.random() * 300, 0.04, 'square', 0.025),
  page: () => tone(740, 0.05, 'triangle', 0.05),
  warp: () => tone(200, 1.2, 'sine', 0.06, 0, 1600),
  buy: () => [660, 880, 1320].forEach((f, i) => tone(f, 0.1, 'square', 0.05, i * 0.06)),
  nope: () => tone(160, 0.2, 'square', 0.05),
  paddle: () => tone(520, 0.05, 'square', 0.04),
  brick: () => tone(880 + Math.random() * 200, 0.05, 'square', 0.035),
  launch: () => tone(400, 0.12, 'triangle', 0.05, 0, 500),
  lost: () => tone(300, 0.25, 'triangle', 0.05, 0, -220),
  jump: () => tone(330, 0.1, 'square', 0.035, 0, 380),
  spring: () => tone(220, 0.3, 'sine', 0.07, 0, 900),
  wave: () => [262, 262, 392].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.06, i * 0.18)),
};

// ---------- music: a little looping tracker per world ----------

type Song = { bpm: number; lead: number[]; bass: number[]; wave: OscillatorType; leadVol: number };
const n = (s: number) => (s ? 440 * Math.pow(2, (s - 69) / 12) : 0);
// MIDI note numbers, 0 = rest. 16 steps per bar.
const SONGS: Record<ZoneId | 'cozy', Song> = {
  hub: {
    bpm: 96, wave: 'triangle', leadVol: 0.035,
    lead: [72, 0, 76, 0, 79, 0, 76, 0, 74, 0, 77, 0, 81, 0, 77, 0, 72, 0, 76, 0, 79, 0, 84, 0, 83, 0, 79, 0, 76, 0, 74, 0],
    bass: [48, 0, 0, 0, 55, 0, 0, 0, 50, 0, 0, 0, 57, 0, 0, 0, 48, 0, 0, 0, 55, 0, 0, 0, 43, 0, 0, 0, 47, 0, 0, 0],
  },
  cozy: {
    bpm: 84, wave: 'sine', leadVol: 0.04,
    lead: [76, 0, 79, 81, 79, 0, 76, 0, 74, 0, 76, 0, 72, 0, 0, 0, 77, 0, 81, 84, 81, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0],
    bass: [48, 0, 55, 0, 52, 0, 55, 0, 53, 0, 57, 0, 52, 0, 55, 0, 50, 0, 57, 0, 53, 0, 57, 0, 55, 0, 59, 0, 48, 0, 55, 0],
  },
  blockdeep: {
    bpm: 110, wave: 'square', leadVol: 0.025,
    lead: [69, 0, 72, 0, 76, 0, 72, 0, 74, 0, 0, 72, 69, 0, 0, 0, 67, 0, 71, 0, 74, 0, 71, 0, 72, 0, 0, 71, 69, 0, 64, 0],
    bass: [45, 0, 45, 0, 45, 0, 45, 0, 41, 0, 41, 0, 41, 0, 41, 0, 43, 0, 43, 0, 43, 0, 43, 0, 40, 0, 40, 0, 44, 0, 44, 0],
  },
  tower: {
    bpm: 140, wave: 'sawtooth', leadVol: 0.022,
    lead: [76, 76, 0, 79, 0, 76, 0, 74, 72, 0, 74, 0, 76, 0, 0, 0, 77, 77, 0, 81, 0, 77, 0, 76, 74, 0, 76, 0, 79, 0, 83, 0],
    bass: [40, 52, 40, 52, 40, 52, 40, 52, 36, 48, 36, 48, 36, 48, 36, 48, 41, 53, 41, 53, 41, 53, 41, 53, 43, 55, 43, 55, 43, 55, 43, 55],
  },
  snake: {
    bpm: 128, wave: 'square', leadVol: 0.026,
    lead: [74, 0, 74, 77, 0, 74, 0, 72, 70, 0, 70, 74, 0, 70, 0, 69, 67, 0, 67, 70, 0, 67, 0, 69, 70, 0, 72, 0, 74, 0, 0, 0],
    bass: [38, 0, 38, 38, 0, 38, 0, 38, 34, 0, 34, 34, 0, 34, 0, 34, 31, 0, 31, 31, 0, 31, 0, 31, 33, 0, 33, 33, 0, 33, 0, 33],
  },
  breaker: {
    bpm: 120, wave: 'square', leadVol: 0.024,
    lead: [72, 0, 79, 0, 76, 0, 79, 0, 74, 0, 79, 0, 77, 0, 76, 74, 72, 0, 79, 0, 76, 0, 84, 0, 83, 0, 79, 0, 77, 76, 74, 0],
    bass: [36, 0, 48, 0, 43, 0, 48, 0, 41, 0, 53, 0, 43, 0, 55, 0, 36, 0, 48, 0, 45, 0, 52, 0, 41, 0, 43, 0, 43, 0, 47, 0],
  },
};

let timer = 0;
let song: Song | null = null;
let stepN = 0;
let nextAt = 0;

export function music(which: ZoneId | 'cozy' | null) {
  const want = which ? SONGS[which] : null;
  if (want === song) return;
  song = want;
  ownMusic(!!want);
  stepN = 0;
  clearInterval(timer);
  if (!song) return;
  const a = ctx();
  if (!a) return;
  nextAt = a.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (!song || !ac || !master) return;
    const stepLen = 60 / song.bpm / 4;
    while (nextAt < ac.currentTime + 0.2) {
      if (!muted && ac.state === 'running') {
        const i = stepN % song.lead.length;
        const at = nextAt - ac.currentTime;
        if (song.lead[i]) tone(n(song.lead[i]), stepLen * 1.8, song.wave, song.leadVol * 2.5, at);
        if (song.bass[i]) tone(n(song.bass[i]), stepLen * 2.5, 'triangle', 0.12, at);
        if (i % 4 === 0 && (song !== SONGS.hub && song !== SONGS.cozy)) noise(0.05, 0.03, at, 6000);
      }
      nextAt += stepLen;
      stepN++;
    }
  }, 50);
}
