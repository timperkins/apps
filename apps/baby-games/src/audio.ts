// All sound goes through one Web Audio graph. The clips were generated with ElevenLabs (see README).
import bubblesMusic from './assets/music-bubbles.mp3';
import shapesMusic from './assets/music-shapes.mp3';
import pop1 from './assets/pop-1.mp3';
import pop2 from './assets/pop-2.mp3';
import pop3 from './assets/pop-3.mp3';
import pop4 from './assets/pop-4.mp3';
import tap from './assets/tap.mp3';

const MUSIC = { bubbles: bubblesMusic, shapes: shapesMusic };
const POPS = [pop1, pop2, pop3, pop4];
const MUSIC_VOLUME = 0.8;
// Each music file repeats a little of its other end on both sides, so the loop is seamless even
// though MP3 decoders add slightly different amounts of padding.
const LOOP_MARGIN = 0.2;
const MUTE_KEY = 'baby-games:muted';

export type Track = keyof typeof MUSIC;

let ctx: AudioContext | null = null;
let master: GainNode;
let muted = readMuted();
let wanted: Track | null = null;
let playing: { track: Track; source: AudioBufferSourceNode; gain: GainNode } | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const ready = new Map<string, AudioBuffer>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export const isMuted = () => muted;

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Private browsing: the setting lasts for this visit only.
  }
  if (ctx) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.05);
}

/** Call from user gestures. Browsers only allow sound after one, and iOS can pause it again later. */
export function unlockAudio(): void {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    // Many pops can land at once under a flat palm; the limiter keeps that gentle.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 12;
    master.connect(limiter).connect(ctx.destination);
    for (const url of [...POPS, tap]) void load(url);
    if (wanted) void startMusic(wanted);
  }
  if (ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
});

function load(url: string): Promise<AudioBuffer | null> {
  let pending = buffers.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status} for ${url}`);
        return res.arrayBuffer();
      })
      .then((data) => ctx!.decodeAudioData(data))
      .then((buffer) => {
        ready.set(url, buffer);
        return buffer;
      })
      .catch((error) => {
        console.warn('Could not load sound', error);
        buffers.delete(url);
        return null;
      });
    buffers.set(url, pending);
  }
  return pending;
}

export function playMusic(track: Track | null): void {
  wanted = track;
  if (playing && playing.track !== track) {
    const { source, gain } = playing;
    playing = null;
    gain.gain.setTargetAtTime(0, ctx!.currentTime, 0.25);
    source.stop(ctx!.currentTime + 1.5);
  }
  if (track && ctx) void startMusic(track);
}

async function startMusic(track: Track): Promise<void> {
  const url = MUSIC[track];
  const buffer = await load(url);
  // Only one decoded track is kept: each is tens of megabytes.
  if (wanted !== track) {
    buffers.delete(url);
    ready.delete(url);
    return;
  }
  if (!buffer || !ctx || playing) return;
  for (const other of Object.values(MUSIC)) {
    if (other !== url) {
      buffers.delete(other);
      ready.delete(other);
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = LOOP_MARGIN;
  source.loopEnd = buffer.duration - LOOP_MARGIN;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(MUSIC_VOLUME, ctx.currentTime, 0.8);
  source.connect(gain).connect(master);
  source.start(0, LOOP_MARGIN);
  playing = { track, source, gain };
}

function play(url: string, volume: number, rate: number, delay = 0): void {
  const buffer = ready.get(url);
  if (!buffer || !ctx || ctx.state !== 'running') return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(master);
  source.start(ctx.currentTime + delay);
}

/** size runs from 0 (smallest bubble) to 1 (biggest); big bubbles pop lower. */
export function playPop(size: number): void {
  const url = POPS[Math.floor(Math.random() * POPS.length)];
  play(url, 0.28, 1.35 - size * 0.55 + Math.random() * 0.1);
}

// Harmonics of a soft, felt-like piano note. The upper ones let phone speakers, which cannot reach
// the lowest notes, still carry the tune.
const HARMONICS = [1, 0.42, 0.2, 0.09, 0.04];
const NOTE_GAP = 0.09;
let pianoWave: PeriodicWave | null = null;
let nextNoteAt = 0;

/** Plays a MIDI note. Notes asked for at the same moment are spread out, so they stay in order. */
export function playNote(midi: number): void {
  if (!ctx || ctx.state !== 'running') return;
  pianoWave ??= ctx.createPeriodicWave(
    new Float32Array(HARMONICS.length + 1),
    new Float32Array([0, ...HARMONICS]),
  );
  const at = Math.max(ctx.currentTime, nextNoteAt);
  nextNoteAt = at + NOTE_GAP;
  // Low notes ring longer, as on a piano.
  const ring = Math.min(2.6, Math.max(1.1, 1.8 * 2 ** ((60 - midi) / 24)));

  const osc = ctx.createOscillator();
  osc.setPeriodicWave(pianoWave);
  osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.setValueAtTime(4200, at);
  tone.frequency.exponentialRampToValueAtTime(700, at + ring);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.25, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, at + ring);
  osc.connect(tone).connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + ring);
}

// Steps of a major pentatonic scale, so any mix of shapes sounds pleasant together.
const SCALE = [0, 2, 4, 7, 9, 12, 14];

export function playTap(note: number, volume: number): void {
  play(tap, volume, 2 ** (SCALE[note % SCALE.length] / 12));
}
