// Tim's handwritten page: music for picking a game and for each kind of game. Tim liked both samples of every idea:
// "play one then go in a transition to the other, then repeat". So each place has two tracks that take turns forever,
// each one fading into the next. Which games get which pair comes from the game's kind in launcher/rows.ts,
// whether or not the picker shows the kinds.
import { ROWS } from '../launcher/rows';
import { onOwnMusic, ownMusic, ownMusicPlaying } from './ownmusic';

export type MusicPlace = 'picker' | 'war' | 'clicker' | 'peace' | 'party';

const FILES = import.meta.glob<string>('./music/*.mp3', { eager: true, query: '?url', import: 'default' });
const track = (name: string) => FILES[`./music/${name}.mp3`];

const PAIRS: Record<MusicPlace, [string, string]> = {
  picker: [track('picker-1'), track('picker-2')],
  war: [track('war-1'), track('war-2')],
  clicker: [track('clicker-1'), track('clicker-2')],
  peace: [track('peace-1'), track('peace-2')],
  party: [track('party-1'), track('party-2')],
};

/** The rows that have music. Adventure, Run & race and Puzzle don't have any yet. */
const ROW_MUSIC: Record<string, MusicPlace> = {
  '👆 Clicker': 'clicker', // Tim: the same as Auto clicker
  '⚔️ War': 'war',
  '🤖 Auto clicker': 'clicker',
  '🌷 Peace': 'peace',
  '🎲 Party & quick': 'party',
};

/**
 * Games that never get the row's music: Musitions is for making music. Other games with their own music say when it's playing with ownMusic() in ownmusic.ts.
 */
const NO_MUSIC = new Set(['musitions']);

/** Which music a game gets, or null for none. */
export function musicFor(id: string): MusicPlace | null {
  if (NO_MUSIC.has(id)) return null;
  const row = ROWS.find((r) => r.ids.includes(id));
  return (row && ROW_MUSIC[row.label]) ?? null;
}

// ---------- on / off, kept per device ----------

const KEY = 'hub.music';
export const musicOn = () => localStorage.getItem(KEY) !== 'off';
export function setMusicOn(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  if (on) unlock();
  start();
}

// ---------- playing ----------

/** The picker is "real quiet", and in games the music stays under the game's own sounds. */
const VOLUME: Record<MusicPlace, number> = { picker: 1, war: 0.5, clicker: 0.5, peace: 0.5, party: 0.5 };
/** Seconds one track takes to blend into the other (Tim: "like half a second"). */
const FADE = 0.5;

let ctx: AudioContext | null = null;
let place: MusicPlace | null = null;
let retryAt = 0;
let playing: { place: MusicPlace; out: GainNode; stop: () => void } | null = null;

async function load(c: AudioContext, url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`music ${res.status}`);
  return c.decodeAudioData(await res.arrayBuffer());
}

function play(c: AudioContext, where: MusicPlace) {
  const out = c.createGain();
  out.gain.value = VOLUME[where];
  out.connect(c.destination);
  const sources = new Set<AudioBufferSourceNode>();
  let stopped = false;

  /** Plays track n from time `at`, and lines up the one after next: the other track is already playing by then. */
  const turn = (bufs: AudioBuffer[], n: number, at: number) => {
    const buf = bufs[n % 2];
    const begin = Math.max(at, c.currentTime + 0.05);
    const end = begin + buf.duration;
    const src = c.createBufferSource();
    const g = c.createGain();
    src.buffer = buf;
    src.connect(g).connect(out);
    g.gain.setValueAtTime(0, begin);
    g.gain.linearRampToValueAtTime(1, begin + FADE);
    g.gain.setValueAtTime(1, end - FADE);
    g.gain.linearRampToValueAtTime(0, end);
    src.start(begin);
    sources.add(src);
    const next = end - FADE;
    src.onended = () => {
      sources.delete(src);
      g.disconnect();
      if (!stopped) turn(bufs, n + 2, next + bufs[(n + 1) % 2].duration - FADE);
    };
    if (n === 0) turn(bufs, 1, next);
  };
  const fail = (err: unknown) => {
    console.warn('[hub] music failed', err);
    retryAt = Date.now() + 5000; // the next tap after that tries again
    if (playing?.out === out) { playing.stop(); playing = null; }
  };
  // Only this pair is kept in memory, and it's let go when the music changes.
  Promise.all(PAIRS[where].map((url) => load(c, url))).then((bufs) => { if (!stopped) turn(bufs, 0, 0); }).catch(fail);

  return {
    place: where,
    out,
    stop: () => {
      stopped = true;
      const t = c.currentTime;
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + FADE);
      for (const s of sources) s.stop(t + FADE + 0.05);
      setTimeout(() => out.disconnect(), 1000);
    },
  };
}

function start() {
  const want = musicOn() && !ownMusicPlaying() ? place : null;
  if (playing && playing.place !== want) { playing.stop(); playing = null; }
  // Browsers only allow sound after a tap or a key, so nothing loads before that.
  if (want && !playing && ctx?.state === 'running' && Date.now() >= retryAt) playing = play(ctx, want);
}

/** On every tap and key: iPhones and iPads can stop the sound at any time (a call, another app), and only a tap brings it back. */
function unlock() {
  if (!musicOn() || document.hidden) return;
  if (ctx?.state === 'running') {
    if (!playing) start();
    return;
  }
  try {
    ctx ??= new AudioContext();
    void ctx.resume().then(start).catch(() => { /* not allowed yet: the next tap tries again */ });
  } catch { /* no Web Audio here */ }
}

/** Changes the music to go with the screen that's open (null for none). */
export function setMusic(where: MusicPlace | null) {
  place = where;
  ownMusic(false); // the last game's music is gone with it
  start();
}

const heard = new WeakSet<Document>();
function listen(doc: Document) {
  if (heard.has(doc)) return;
  heard.add(doc);
  for (const type of ['pointerup', 'click', 'keydown', 'touchend']) doc.addEventListener(type, unlock, true);
}

export function startMusic() {
  listen(document);
  // Some games (Lifetime, Pet Simulator...) run in their own frame, and taps in there never reach this page: listen inside too.
  setInterval(() => {
    for (const f of document.querySelectorAll('iframe')) {
      try {
        if (f.contentDocument) listen(f.contentDocument);
      } catch { /* another site's frame */ }
    }
  }, 1000);
  // When a game's own music stops, wait a moment in case it's only between two songs.
  let wait = 0;
  onOwnMusic(() => {
    clearTimeout(wait);
    if (ownMusicPlaying()) start();
    else wait = window.setTimeout(start, 1200);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx?.suspend();
    else if (ctx) unlock();
  });
}
