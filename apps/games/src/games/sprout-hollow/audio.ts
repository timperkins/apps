// Sprout Hollow sounds: soft made-up music and little effects, all from Web Audio (no files).
import { ownMusic } from '../../hub/ownmusic';
export type Sound = 'plant' | 'water' | 'pick' | 'lucky' | 'unlock' | 'place' | 'dig' | 'chime' | 'tap' | 'grow';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** The notes are soft, so this turns them up enough to hear on a phone. */
const MUSIC_VOL = 4;
let musicBus: GainNode | null = null;
let fxBus: GainNode | null = null;
let echoIn: GainNode | null = null;
let musicTimer = 0;
let nextBeat = 0;
let beat = 0;
let nightAmount = 0;

const read = (k: string) => {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
let musicOff = read('sprout-hollow-music-off');
let soundOff = read('sprout-hollow-sound-off');
const save = (k: string, v: boolean) => {
  try {
    localStorage.setItem(k, v ? '1' : '0');
  } catch {
    /* private mode */
  }
};

export const isMusicOff = () => musicOff;
export const isSoundOff = () => soundOff;
export function setMusicOff(v: boolean) {
  musicOff = v;
  save('sprout-hollow-music-off', v);
  if (musicBus && ctx) musicBus.gain.setTargetAtTime(v ? 0 : MUSIC_VOL, ctx.currentTime, 0.4);
}
export function setSoundOff(v: boolean) {
  soundOff = v;
  save('sprout-hollow-sound-off', v);
  if (fxBus && ctx) fxBus.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.05);
}
/** 0 in the day, 1 at night: the music gets lower and softer at night. */
export function setNight(n: number) {
  nightAmount = n;
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = musicOff ? 0 : MUSIC_VOL;
    musicBus.connect(master);
    fxBus = ctx.createGain();
    fxBus.gain.value = soundOff ? 0 : 1;
    fxBus.connect(master);
    // a soft echo makes everything dreamy
    echoIn = ctx.createGain();
    echoIn.gain.value = 0.35;
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    echoIn.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  if (!musicTimer) {
    nextBeat = ctx.currentTime + 0.2;
    musicTimer = window.setInterval(scheduleMusic, 120);
    ownMusic(true); // even with its music turned off: that means quiet
  }
}

export function stopAudio() {
  if (musicTimer) clearInterval(musicTimer);
  ownMusic(false);
  musicTimer = 0;
  if (ctx) void ctx.close();
  ctx = master = musicBus = fxBus = echoIn = null;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function note(bus: GainNode, freq: number, t: number, dur: number, vol: number, type: OscillatorType, attack = 0.01, echo = false) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(bus);
  if (echo && echoIn) g.connect(echoIn);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// Four gentle chords (F, Dm, Bb, C) with a pentatonic tune over the top.
const CHORDS = [
  [53, 57, 60, 64],
  [50, 53, 57, 60],
  [46, 50, 53, 57],
  [48, 52, 55, 60],
];
const SCALE = [65, 67, 69, 72, 74, 77, 79, 81];
const BEAT = 0.6; // seconds
let lastStep = 3;

function scheduleMusic() {
  if (!ctx || !musicBus) return;
  while (nextBeat < ctx.currentTime + 0.4) {
    const t = nextBeat;
    const bar = Math.floor(beat / 8) % CHORDS.length;
    const drop = nightAmount > 0.5 ? -12 : 0;
    if (beat % 8 === 0) {
      // a slow, warm pad
      for (const n of CHORDS[bar]) note(musicBus, midi(n), t, BEAT * 8.4, 0.022 * (1 - nightAmount * 0.3), 'triangle', 1.6);
      note(musicBus, midi(CHORDS[bar][0] - 12), t, BEAT * 8, 0.03, 'sine', 0.8);
    }
    // little music-box notes, wandering up and down the scale
    const chance = beat % 2 === 0 ? 0.55 : 0.22;
    if (Math.random() < chance * (1 - nightAmount * 0.35)) {
      lastStep = Math.max(0, Math.min(SCALE.length - 1, lastStep + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
      note(musicBus, midi(SCALE[lastStep] + drop), t, 1.4, 0.05, 'sine', 0.005, true);
      note(musicBus, midi(SCALE[lastStep] + drop + 12), t, 0.5, 0.008, 'sine', 0.005);
    }
    nextBeat += BEAT;
    beat++;
  }
}

function noise(t: number, dur: number, vol: number, freq: number) {
  if (!ctx || !fxBus) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(fxBus);
  src.start(t);
}

export function play(s: Sound) {
  if (!ctx || !fxBus || soundOff) return;
  const t = ctx.currentTime;
  const bus = fxBus;
  switch (s) {
    case 'plant':
      note(bus, 520, t, 0.12, 0.08, 'sine');
      note(bus, 780, t + 0.05, 0.12, 0.05, 'sine');
      break;
    case 'water':
      noise(t, 0.35, 0.12, 1800);
      note(bus, 900 + Math.random() * 300, t + 0.05, 0.1, 0.03, 'sine');
      break;
    case 'pick': {
      const base = 72 + [0, 2, 4, 7][Math.floor(Math.random() * 4)];
      note(bus, midi(base), t, 0.5, 0.08, 'sine', 0.005, true);
      note(bus, midi(base + 7), t + 0.07, 0.5, 0.06, 'sine', 0.005, true);
      break;
    }
    case 'lucky':
      [72, 76, 79, 84, 88].forEach((n, i) => note(bus, midi(n), t + i * 0.07, 0.6, 0.06, 'sine', 0.005, true));
      break;
    case 'unlock':
      [67, 72, 76, 79, 84].forEach((n, i) => note(bus, midi(n), t + i * 0.09, 0.8, 0.07, 'triangle', 0.005, true));
      break;
    case 'place':
      note(bus, 180, t, 0.15, 0.12, 'sine');
      noise(t, 0.08, 0.06, 600);
      break;
    case 'dig':
      noise(t, 0.18, 0.14, 400);
      break;
    case 'chime': {
      const n = SCALE[Math.floor(Math.random() * SCALE.length)] + 12;
      note(bus, midi(n), t, 2.2, 0.035, 'sine', 0.003, true);
      note(bus, midi(n) * 2.76, t, 0.8, 0.008, 'sine', 0.003);
      break;
    }
    case 'tap':
      note(bus, 660, t, 0.06, 0.04, 'sine');
      break;
    case 'grow':
      note(bus, midi(84 + Math.floor(Math.random() * 3) * 2), t, 0.25, 0.015, 'sine', 0.005);
      break;
  }
}
