// Tiny sound effects made with Web Audio, so there are no sound files to load.

let ctx: AudioContext | null = null;
let muted = localStorage.getItem('dino.muted') === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  if (m) stopMusic();
  localStorage.setItem('dino.muted', m ? '1' : '0');
}

const track = new Audio('/t-rex-approaching.mp3');
track.preload = 'auto';
let primed = false;
/** "T-rex approaching": booms that get closer, snare drums, trumpets, and a giant roar 23.7 seconds in. Says if it's really playing. */
export async function playMusic(volume = 1): Promise<boolean> {
  if (muted) return false;
  primed = true;
  track.muted = false;
  track.currentTime = 0;
  track.volume = volume;
  try {
    await track.play();
    return true;
  } catch {
    return false;
  }
}
/** Where the music is, in seconds, or null when it isn't playing. */
export const musicTime = (): number | null => (track.paused || track.ended ? null : track.currentTime);
export function stopMusic(): void {
  track.pause();
}

/** Browsers only allow sound after a tap or key press, so call this from one. */
export function unlockAudio(): void {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  // iPhones only let the boss start the music later if it was started once by a tap
  if (!primed) {
    primed = true;
    track.muted = true;
    track.play().then(
      () => {
        if (!track.muted) return; // the real music has started since
        track.pause();
        track.muted = false;
      },
      () => (primed = false),
    );
  }
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol: number, delay = 0): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, freq: number): void {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start();
}

export const sfx = {
  chomp: () => {
    tone('square', 320, 90, 0.09, 0.12);
    noise(0.08, 0.25, 1800);
  },
  roar: () => {
    tone('sawtooth', 170, 55, 0.7, 0.22);
    tone('sawtooth', 120, 45, 0.75, 0.15, 0.03);
    noise(0.6, 0.35, 700);
  },
  poof: () => noise(0.25, 0.3, 2500),
  pickup: () => tone('sine', 520, 780, 0.08, 0.12),
  coin: () => {
    tone('sine', 988, 988, 0.08, 0.15);
    tone('sine', 1319, 1319, 0.18, 0.15, 0.08);
  },
  buy: () => {
    tone('triangle', 523, 523, 0.1, 0.18);
    tone('triangle', 659, 659, 0.1, 0.18, 0.1);
    tone('triangle', 784, 784, 0.22, 0.18, 0.2);
  },
  hurt: () => tone('triangle', 200, 80, 0.15, 0.2),
  nope: () => tone('square', 160, 140, 0.15, 0.08),
  /** The giant roar: long, low and rough. */
  bigRoar: () => {
    tone('sawtooth', 240, 38, 1.7, 0.3);
    tone('sawtooth', 150, 30, 1.8, 0.26, 0.05);
    tone('square', 85, 28, 1.6, 0.16, 0.1);
    noise(1.7, 0.6, 900);
  },
  ready: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.16, 0.18, i * 0.09)),
  egg: () => {
    tone('sine', 440, 660, 0.12, 0.16);
    tone('sine', 660, 990, 0.16, 0.14, 0.1);
  },
  hatch: () => {
    noise(0.08, 0.3, 4000);
    tone('triangle', 700, 1300, 0.14, 0.16, 0.1);
    tone('triangle', 900, 1600, 0.18, 0.14, 0.26);
  },
  squeak: () => tone('sawtooth', 620, 300, 0.22, 0.07),
  rumble: () => {
    tone('sine', 55, 32, 2.6, 0.4);
    noise(2.8, 0.5, 180);
  },
  boom: () => {
    tone('sine', 110, 28, 0.9, 0.35);
    noise(0.9, 0.5, 420);
  },
  splat: () => noise(0.22, 0.16, 900),
  magic: () => [523, 587, 659, 784, 880, 1047, 1175, 1319].forEach((f, i) => tone('sine', f, f * 1.01, 0.25, 0.1, i * 0.07)),
  /** A giant footstep, 0 far away to 1 right here. */
  step: (hard = 1) => {
    tone('sine', 95, 26, 0.7, 0.15 + 0.4 * hard);
    noise(0.5, 0.1 + 0.6 * hard, 140 + 500 * hard);
  },
  /** Something is awake out there. */
  night: () => {
    tone('sine', 420, 640, 0.7, 0.09);
    tone('sine', 640, 300, 1.1, 0.09, 0.6);
    tone('sawtooth', 900, 500, 0.3, 0.03, 1.5);
  },
  wings: () => [0, 0.22, 0.44].forEach((d) => tone('sine', 170, 70, 0.18, 0.16, d)),
  chirp: () => [0, 0.14, 0.3].forEach((d, i) => tone('sine', 2300 + i * 260, 3100 - i * 200, 0.09, 0.035, d)),
  flap: () => [0, 1, 2, 3, 4, 5].forEach((i) => setTimeout(() => noise(0.07, 0.12, 1500), i * 85)),
  heal: () => tone('sine', 660, 880, 0.12, 0.05),
};
