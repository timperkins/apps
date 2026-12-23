// Tim's handwritten page: music for picking a game and for each kind of game. Tim liked both samples of every idea:
// "play one then go in a transition to the other, then repeat". So each place has two tracks that take turns forever,
// each one fading into the next. Which games get which pair comes from the rows on the game picker (launcher/rows.ts).
import { ROWS } from '../launcher/rows';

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

/** The rows that have music. Clicker, Adventure, Run & race and Puzzle don't have any yet. */
const ROW_MUSIC: Record<string, MusicPlace> = {
  '⚔️ War': 'war',
  '🤖 Auto clicker': 'clicker',
  '🌷 Peace': 'peace',
  '🎲 Party & quick': 'party',
};

/** Games that already play their own music, so two songs never play on top of each other. */
const OWN_MUSIC = new Set([
  'smashtropolis', 'nova-blitz', 'space-defender', 'bombots', 'emberwild',
  'sprout-hollow', 'purrista', 'fold-and-float', 'musitions', 'beat-bop', 'arcadia-drift',
]);

/** Which music a game gets, or null for none. */
export function musicFor(id: string): MusicPlace | null {
  if (OWN_MUSIC.has(id)) return null;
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
const VOLUME: Record<MusicPlace, number> = { picker: 0.6, war: 0.4, clicker: 0.35, peace: 0.35, party: 0.35 };
/** Seconds a track takes to fade away at its end, and how far into that the next one starts coming in. */
const FADE = 3;
const NEXT_AT = 1.25;

let ctx: AudioContext | null = null;
let place: MusicPlace | null = null;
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
    g.gain.linearRampToValueAtTime(1, begin + FADE - NEXT_AT);
    g.gain.setValueAtTime(1, end - FADE);
    g.gain.linearRampToValueAtTime(0, end);
    src.start(begin);
    sources.add(src);
    const next = end - FADE + NEXT_AT;
    src.onended = () => {
      sources.delete(src);
      g.disconnect();
      if (!stopped) turn(bufs, n + 2, next + bufs[(n + 1) % 2].duration - FADE + NEXT_AT);
    };
    if (n === 0) turn(bufs, 1, next);
  };
  const fail = (err: unknown) => {
    console.warn('[hub] music failed', err);
    if (playing?.out === out) { playing.stop(); playing = null; } // tries again on the next screen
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
      out.gain.linearRampToValueAtTime(0, t + 0.8);
      for (const s of sources) s.stop(t + 0.85);
      setTimeout(() => out.disconnect(), 1200);
    },
  };
}

function start() {
  const want = musicOn() ? place : null;
  if (playing && playing.place !== want) { playing.stop(); playing = null; }
  // Browsers only allow sound after a tap or a key, so nothing loads before that.
  if (want && !playing && ctx?.state === 'running') playing = play(ctx, want);
}

function unlock() {
  if (!musicOn() || document.hidden) return;
  if (ctx?.state === 'running') return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume().then(start).catch(() => { /* not allowed yet: the next tap tries again */ });
  } catch { /* no Web Audio here */ }
}

/** Changes the music to go with the screen that's open (null for none). */
export function setMusic(where: MusicPlace | null) {
  place = where;
  start();
}

export function startMusic() {
  for (const type of ['pointerup', 'click', 'keydown', 'touchend']) window.addEventListener(type, unlock, true);
  // Tapping into a game that runs in its own frame only shows up here as the page losing focus.
  window.addEventListener('blur', () => setTimeout(unlock, 0));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx?.suspend();
    else if (ctx) unlock();
  });
}
