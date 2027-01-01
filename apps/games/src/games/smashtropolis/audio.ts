// Made-up sound effects with Web Audio (no sound files): crashes, stomps, roars and booms. Plus one looping theme song (theme.mp3).
import { ownMusic } from '../../hub/ownmusic';
export type Sound =
  | 'punch' | 'stomp' | 'crash' | 'bigCrash' | 'crunch' | 'roar' | 'grow' | 'boom' | 'shoot' | 'missile'
  | 'hurt' | 'fire' | 'zap' | 'slam' | 'eat' | 'alarm' | 'win' | 'lose' | 'tap' | 'laser' | 'warn';

const MUTE_KEY = 'smashtropolis-muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  if (m) stopMusic(true);
  else if (musicWanted) startMusic();
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function unlockAudio() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.8;
      // a soft limiter so a big pile of crashes does not get painful
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      master.connect(comp).connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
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
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(25, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, vol: number, freq = 1200, delay = 0, slideTo = 0) {
  if (!ctx || !master || !noiseBuf) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

const lastPlayed: Partial<Record<Sound, number>> = {};

export function play(s: Sound) {
  if (muted || !ctx) return;
  // the same sound many times in one frame is just louder noise
  const now = ctx.currentTime;
  if ((lastPlayed[s] ?? -1) > now - 0.04) return;
  lastPlayed[s] = now;
  switch (s) {
    case 'punch': noise(0.12, 0.5, 1200, 0, 300); tone(150, 0.1, 'square', 0.1, -90); break;
    case 'stomp': noise(0.35, 0.8, 500, 0, 60); tone(70, 0.4, 'sine', 0.6, -40); break;
    case 'crash': noise(0.6, 0.45, 2500, 0, 200); noise(0.3, 0.3, 600, 0.12); tone(90, 0.3, 'triangle', 0.15, -50); break;
    case 'bigCrash': noise(1.3, 0.7, 3000, 0, 120); noise(0.6, 0.5, 700, 0.2, 100); tone(55, 0.9, 'sine', 0.5, -25); break;
    case 'crunch': noise(0.15, 0.35, 1800, 0, 400); tone(220, 0.06, 'square', 0.05, -150); break;
    case 'roar':
      tone(140, 0.9, 'sawtooth', 0.22, -70);
      tone(95, 1.0, 'sawtooth', 0.18, -40, 0.02);
      tone(210, 0.7, 'square', 0.06, -120, 0.05);
      noise(0.9, 0.35, 900, 0, 300);
      break;
    case 'grow':
      [262, 330, 392, 523, 659].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 0, i * 0.08));
      tone(80, 1.2, 'sawtooth', 0.15, 120);
      break;
    case 'boom': noise(0.9, 0.7, 1400, 0, 80); tone(60, 0.6, 'sine', 0.45, -30); break;
    case 'shoot': noise(0.15, 0.3, 3000, 0, 500); tone(300, 0.1, 'square', 0.05, -200); break;
    case 'missile': noise(0.5, 0.15, 4000, 0, 1500); tone(900, 0.4, 'sine', 0.04, -500); break;
    case 'hurt': tone(300, 0.2, 'sawtooth', 0.15, -180); noise(0.15, 0.25, 1500); break;
    case 'fire': noise(0.4, 0.3, 2200, 0, 900); tone(110, 0.3, 'sawtooth', 0.06, -30); break;
    case 'zap': tone(1600, 0.3, 'sawtooth', 0.08, -1300); noise(0.3, 0.35, 6000, 0, 1000); tone(80, 0.5, 'square', 0.15, -30); break;
    case 'slam': noise(1.2, 0.9, 900, 0, 50); tone(45, 1.0, 'sine', 0.7, -20); tone(90, 0.5, 'square', 0.12, -60); break;
    case 'eat': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, 0, i * 0.06)); break;
    case 'alarm': tone(700, 0.3, 'square', 0.06, 300); tone(700, 0.3, 'square', 0.06, 300, 0.35); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.28, 'square', 0.08, 0, i * 0.13)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.12, 0, i * 0.2)); break;
    case 'tap': tone(660, 0.06, 'square', 0.05); break;
    case 'laser': tone(1200, 0.6, 'sawtooth', 0.08, -700); noise(0.6, 0.2, 5000, 0, 2000); break;
    case 'warn': tone(1000, 0.12, 'square', 0.06); tone(1000, 0.12, 'square', 0.06, 0, 0.18); break;
  }
}

// ---- theme music: one looping mp3 ("Monster rising"), only during a round ----
// The track fades in and out by itself, so it loops cleanly. The file loads on first use, not with the page.
// a glob, so the game still builds (silently, with no music) if the file is missing
const themeUrl = Object.values(import.meta.glob<string>('./theme.mp3', { eager: true, query: '?url', import: 'default' }))[0];

const MUSIC_VOL = 0.45;
let musicBuf: Promise<AudioBuffer | null> | null = null;
let musicSrc: AudioBufferSourceNode | null = null;
let musicGain: GainNode | null = null;
let musicWanted = false;
let musicPlaying = false;

function loadMusic() {
  if (!musicBuf && ctx && themeUrl) {
    const c = ctx;
    musicBuf = fetch(themeUrl)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .catch(() => null);
  }
  return musicBuf;
}

export function startMusic() {
  musicWanted = true;
  ownMusic(true);
  if (muted || !ctx || musicPlaying) return;
  musicPlaying = true;
  void loadMusic()?.then((buf) => {
    if (!buf || !ctx || !musicWanted || muted || musicSrc) {
      if (!musicSrc) musicPlaying = false;
      return;
    }
    // straight to the speakers, past the sound-effects limiter, so big crashes do not pump the music
    musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    musicGain.gain.exponentialRampToValueAtTime(MUSIC_VOL, ctx.currentTime + 1.5);
    musicGain.connect(ctx.destination);
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = buf;
    musicSrc.loop = true;
    musicSrc.connect(musicGain);
    musicSrc.start();
  });
}

export function stopMusic(keepWanted = false) {
  musicWanted = keepWanted;
  if (!keepWanted) ownMusic(false);
  musicPlaying = false;
  if (musicSrc && musicGain && ctx) {
    const src = musicSrc;
    const g = musicGain;
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
    src.stop(ctx.currentTime + 1.2);
    src.onended = () => g.disconnect();
  }
  musicSrc = null;
  musicGain = null;
}

/** Quieter while the pause menu is open. */
export function duckMusic(on: boolean) {
  if (musicGain && ctx) musicGain.gain.setTargetAtTime(on ? MUSIC_VOL * 0.3 : MUSIC_VOL, ctx.currentTime, 0.2);
}
