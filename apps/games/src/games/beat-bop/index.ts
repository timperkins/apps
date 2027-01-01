// Beat Bop: a 4-lane rhythm game (original code, art and music; every song is made live with Web Audio).
// Notes slide down to the line. Hit D F J K (or the arrow keys, or tap the lanes) right as they land.
// The notes come from the song itself: melody notes become taps, so the chart always fits the music.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import { drawBlocky, lookOf } from '../../hub/blocky';
import { nameTag, together } from '../../net/together';
import { ownMusic } from '../../hub/ownmusic';
import { takeBoost } from '../../hub/boosts';
import { roundOver } from '../../hub/ocoins';

const GAME_ID = 'beat-bop';
/** Playing with friends, every this many hits in a row fills their groove a little. */
const HYPE_EVERY = 25;
const touchOnly = matchMedia('(pointer: coarse)').matches; // no letters on the lanes where there is no keyboard
const SAVE_KEY = 'beat-bop-best-v1';
const LANE_COLORS = ['#ff5fa2', '#ffcf3a', '#3ce0a0', '#4fb4ff'];
const KEYS: Record<string, number> = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const WINDOWS = { perfect: 0.05, great: 0.095, good: 0.14 };

// Advanced mode: pick one of these after every song you clear
const CARDS: Card[] = [
  { id: 'points', icon: '💯', name: 'Big notes', note: 'Every note is worth 20% more.' },
  { id: 'fever', icon: '🔥', name: 'Longer fever', note: 'Fever lasts 4 seconds longer.', max: 4 },
  { id: 'early', icon: '⚡', name: 'Quick fever', note: 'Fever needs 4 fewer notes in a row.', max: 4 },
  { id: 'save', icon: '🛟', name: 'Combo saver', note: 'Two misses a song don’t break your combo.', max: 3 },
  { id: 'gold', icon: '🌟', name: 'More gold', note: 'More golden notes.', max: 3 },
  { id: 'wide', icon: '🎯', name: 'Good ears', note: 'Hitting on time is a little easier.', max: 3 },
];
const FEVER_AT = 24, FEVER_TIME = 8;

type Diff = 'easy' | 'normal' | 'hard';
interface Song { id: string; title: string; vibe: string; bpm: number; root: number; seed: number; minor: boolean; prog: number[]; color: string; bars: number }
const SONGS: Song[] = [
  { id: 'bubble', title: 'Bubblegum Boogie', vibe: 'Bouncy and sweet', bpm: 104, root: 60, seed: 11, minor: false, prog: [0, 5, 3, 4], color: '#ff7ad9', bars: 24 },
  { id: 'neon', title: 'Neon Hopscotch', vibe: 'Glowy city night', bpm: 118, root: 57, seed: 42, minor: true, prog: [0, 5, 2, 6], color: '#4fb4ff', bars: 28 },
  { id: 'taco', title: 'Turbo Taco', vibe: 'Fast and spicy', bpm: 136, root: 62, seed: 7, minor: false, prog: [0, 3, 4, 3], color: '#ffb02e', bars: 32 },
  { id: 'robot', title: 'Robot Rumba', vibe: 'Beep boop dance', bpm: 124, root: 55, seed: 99, minor: true, prog: [0, 3, 5, 4], color: '#3ce0a0', bars: 28 },
  { id: 'comet', title: 'Comet Chase', vibe: 'Zoom past the stars', bpm: 150, root: 64, seed: 2024, minor: true, prog: [0, 6, 5, 4], color: '#b26bff', bars: 36 },
  { id: 'jelly', title: 'Jellyfish Jam', vibe: 'Slow and wobbly', bpm: 92, root: 58, seed: 314, minor: false, prog: [0, 4, 5, 3], color: '#5fe0ff', bars: 22 },
  { id: 'monster', title: 'Monster Mambo', vibe: 'Spooky but silly', bpm: 128, root: 52, seed: 666013, minor: true, prog: [0, 0, 5, 4], color: '#9be84a', bars: 30 },
  { id: 'dragon', title: 'Dragon Disco', vibe: 'The fastest one', bpm: 162, root: 59, seed: 8080, minor: true, prog: [0, 5, 6, 4], color: '#ff5a4a', bars: 40 },
];

// ---------- music + chart ----------
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Ev { t: number; kind: 'kick' | 'snare' | 'hat' | 'bass' | 'lead' | 'pad'; f: number; d: number }
interface Note { t: number; lane: number; hit: boolean; missed: boolean; judged?: string; /** Worth five (Advanced mode). */ gold?: boolean }

function buildSong(song: Song, diff: Diff) {
  const r = rng(song.seed);
  const scale = song.minor ? MINOR : MAJOR;
  const step = 60 / song.bpm / 4; // a 16th note
  const evs: Ev[] = [];
  const notes: Note[] = [];
  // melody rhythm patterns for one bar (16 steps); 1 = note
  const rhythms = [
    [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    [1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0],
  ];
  // two melodic phrases (2 bars each) reused in an A A B A shape so it sounds like a tune
  const makePhrase = () => {
    const bars: { step: number; deg: number; len: number }[][] = [];
    let deg = 4 + Math.floor(r() * 3);
    for (let b = 0; b < 2; b++) {
      const rh = rhythms[Math.floor(r() * rhythms.length)];
      const bar: { step: number; deg: number; len: number }[] = [];
      for (let s = 0; s < 16; s++) {
        if (!rh[s]) continue;
        let len = 1; while (s + len < 16 && !rh[s + len]) len++;
        deg += [-2, -1, -1, 1, 1, 2, 0, 3, -3][Math.floor(r() * 9)];
        deg = Math.max(0, Math.min(11, deg));
        bar.push({ step: s, deg, len });
      }
      bars.push(bar);
    }
    return bars;
  };
  const A = makePhrase(), B = makePhrase();
  const sections = [A, A, B, A];
  const introBars = 2;
  const kickPat = song.bpm > 130 ? [0, 4, 8, 12] : [0, 6, 8, 11];
  let laneSeq = 0;
  for (let bar = 0; bar < song.bars + introBars; bar++) {
    const t0 = bar * 16 * step;
    const chord = song.prog[bar % song.prog.length];
    const playing = bar >= introBars;
    const end = bar === song.bars + introBars - 1;
    // drums
    for (let s = 0; s < 16; s++) {
      const t = t0 + s * step;
      if (kickPat.includes(s)) evs.push({ t, kind: 'kick', f: 0, d: 0 });
      if (playing && (s === 4 || s === 12)) evs.push({ t, kind: 'snare', f: 0, d: 0 });
      if (s % 2 === 0 || (song.bpm > 120 && playing)) evs.push({ t, kind: 'hat', f: 0, d: 0 });
    }
    // bass + pad
    const rootNote = song.root - 24 + scale[chord % 7] + (chord >= 7 ? 12 : 0);
    for (let s = 0; s < 16; s += 2) evs.push({ t: t0 + s * step, kind: 'bass', f: midi(rootNote + (s % 8 === 6 ? 7 : 0)), d: step * 1.6 });
    if (playing) for (const off of [0, 2, 4]) {
      const deg = chord + off;
      evs.push({ t: t0, kind: 'pad', f: midi(song.root - 12 + scale[deg % 7] + Math.floor(deg / 7) * 12), d: step * 15 });
    }
    if (!playing) continue;
    const mb = bar - introBars;
    const phrase = sections[Math.floor(mb / 2) % 4];
    const melBar = end ? [{ step: 0, deg: 7, len: 16 }] : phrase[mb % 2];
    // shift the tune up a step on the second time through to keep it fresh
    const lift = Math.floor(mb / 8) % 2 ? 1 : 0;
    for (const n of melBar) {
      const deg = n.deg + lift;
      const m = song.root + scale[deg % 7] + Math.floor(deg / 7) * 12;
      const t = t0 + n.step * step;
      evs.push({ t, kind: 'lead', f: midi(m), d: Math.min(n.len, 4) * step * 0.9 });
      // chart: which melody notes become taps depends on difficulty
      const onBeat = n.step % 4 === 0, onEighth = n.step % 2 === 0;
      const take = diff === 'easy' ? onBeat && (n.step % 8 === 0 || mb % 2 === 1 || song.bpm < 110) : diff === 'normal' ? onEighth : true;
      if (!take) continue;
      // higher notes go to the right lanes, but keep moving so it never sits on one lane
      let lane = Math.max(0, Math.min(3, Math.floor((deg % 8) / 2)));
      if (notes.length && notes[notes.length - 1].lane === lane && r() < 0.5) lane = (lane + 1 + (laneSeq++ % 3)) % 4;
      notes.push({ t, lane, hit: false, missed: false });
      if (advanced() && diff !== 'hard' && n.step === 0 && mb % 4 === 0) notes.push({ t, lane: (lane + 2) % 4, hit: false, missed: false });
      if (diff === 'hard' && n.step === 0 && mb % 2 === 0) notes.push({ t, lane: (lane + 2) % 4, hit: false, missed: false });
    }
  }
  if (advanced()) for (const n of notes) n.gold = Math.random() < 0.08 + perk('gold') * 0.05;
  const length = (song.bars + introBars) * 16 * step + 1.5;
  return { evs: evs.sort((a, b) => a.t - b.t), notes, length, step };
}

// ---------- audio ----------
function makeSynth(ac: AudioContext, out: AudioNode) {
  const noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const env = (g: GainNode, t: number, v: number, d: number) => { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); };
  return function play(e: Ev, t: number) {
    const g = ac.createGain();
    g.connect(out);
    if (e.kind === 'kick') {
      const o = ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      env(g, t, 0.9, 0.22); o.connect(g); o.start(t); o.stop(t + 0.25);
    } else if (e.kind === 'snare' || e.kind === 'hat') {
      const s = ac.createBufferSource(); s.buffer = noiseBuf;
      const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = e.kind === 'hat' ? 7000 : 1500;
      env(g, t, e.kind === 'hat' ? 0.12 : 0.45, e.kind === 'hat' ? 0.04 : 0.15);
      s.connect(f).connect(g); s.start(t); s.stop(t + 0.2);
    } else {
      const o = ac.createOscillator();
      o.type = e.kind === 'bass' ? 'triangle' : e.kind === 'pad' ? 'sine' : 'square';
      o.frequency.setValueAtTime(e.f, t);
      const v = e.kind === 'bass' ? 0.35 : e.kind === 'pad' ? 0.06 : 0.09;
      if (e.kind === 'pad') { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.1); g.gain.linearRampToValueAtTime(0.0001, t + e.d); }
      else env(g, t, v, Math.max(0.08, e.d));
      if (e.kind === 'lead') {
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
        o.connect(lp).connect(g);
      } else o.connect(g);
      o.start(t); o.stop(t + e.d + 0.05);
    }
  };
}

interface Best { score: number; grade: string; fc: boolean }
function loadBest(): Record<string, Best> { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { return {}; } }

// ---------- game ----------
const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Beat Bop';
    root.innerHTML = `<div class="bb">
      <canvas class="bb-canvas"></canvas>
      <div class="bb-top">
        <button class="bb-btn" data-a="exit" title="Back to games">←</button>
        <div class="bb-hud" hidden><div><small>Score</small><b data-h="score">0</b></div><div><small>Combo</small><b data-h="combo">0</b></div><div class="bb-groove"><small>Groove</small><span><i data-h="groove"></i></span></div></div>
        <button class="bb-btn" data-a="pause" title="Pause" hidden>❚❚</button>
      </div>
      <div class="bb-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.bb')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.bb-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const overlay = root.querySelector<HTMLElement>('.bb-overlay')!;
    const hud = root.querySelector<HTMLElement>('.bb-hud')!;
    const pauseBtn = root.querySelector<HTMLElement>('[data-a="pause"]')!;
    const hEl = (k: string) => root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;

    let ac: AudioContext | null = null;
    let master: GainNode | null = null;
    let play: ((e: Ev, t: number) => void) | null = null;
    const best = loadBest();
    let diff: Diff = (localStorage.getItem('beat-bop-diff') as Diff) || 'normal';
    let song = SONGS[0];
    let chart: ReturnType<typeof buildSong> | null = null;
    let state: 'menu' | 'play' | 'paused' | 'done' = 'menu';
    let start = 0, evIdx = 0, score = 0, combo = 0, maxCombo = 0, groove = 0.6;
    let counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    let fever = 0, streak = 0, saves = 0;
    const wide = () => (1 + perk('wide') * 0.15) * (modOn('wide') ? 1.7 : 1);
    let speed = 1.6; // seconds a note takes to fall the whole way
    const pressed = [false, false, false, false];
    const laneFlash = [0, 0, 0, 0];
    const bursts: { lane: number; life: number; text: string; color: string }[] = [];
    const sparks: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
    let judgeText: { text: string; color: string; life: number } | null = null;
    let schedTimer = 0;

    function ensureAudio() {
      if (!ac) {
        ac = new AudioContext();
        master = ac.createGain(); master.gain.value = 0.7; master.connect(ac.destination);
        play = makeSynth(ac, master);
      }
      if (ac.state === 'suspended') void ac.resume();
    }
    const latency = () => (ac ? (ac.outputLatency || ac.baseLatency || 0) : 0);
    /** Bluetooth headphones play late. This many seconds is taken off, set on the menu. */
    let late = Math.max(-0.1, Math.min(0.4, Number(localStorage.getItem('beat-bop-late')) || 0));
    const songTime = () => (ac ? ac.currentTime - start - latency() - late : 0);

    function blip(f: number, d = 0.06, v = 0.06) {
      if (!ac || !master) return;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d);
      o.connect(g).connect(master); o.start(); o.stop(ac.currentTime + d + 0.02);
    }

    // a band of up to 8: everyone plays their own notes, and friends dance along at the bottom
    const friends = together<{ c: number }>(root, { game: GAME_ID });
    friends.listen('hype', (from) => {
      if (state !== 'play') return;
      groove = Math.min(1, groove + 0.1);
      judgeText = { text: `HYPE from ${from.name}!`, color: from.color, life: 0.8 };
      updateHud();
    });
    friends.listen<{ s: string; d: string }>('song', (from, d) => {
      const s = SONGS.find((x) => x.id === d?.s);
      if (s && state !== 'play') friends.say(`${from.name} is playing ${s.title}. Join in! 🎵`);
    });

    // layout
    let W = 0, H = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
    };
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const laneW = () => Math.min(110, (Math.min(W, 520) - 20) / 4);
    const laneX = (i: number) => W / 2 + (i - 2) * laneW();
    const hitY = () => H - Math.max(90, H * 0.16);

    function startSong(s: Song) {
      ensureAudio();
      song = s;
      chart = buildSong(s, diff);
      speed = (diff === 'easy' ? 2.0 : diff === 'normal' ? 1.6 : 1.25) * (modOn('sleepy') ? 1.6 : 1);
      fever = 0; streak = 0; saves = perk('save') * 2 + (takeBoost('life') ? 5 : 0);
      score = 0; combo = 0; maxCombo = 0; groove = 0.6; evIdx = 0;
      counts = { perfect: 0, great: 0, good: 0, miss: 0 };
      bursts.length = 0; sparks.length = 0; judgeText = null;
      start = ac!.currentTime + 2.2;
      state = 'play';
      friends.playing(true); friends.score(0);
      friends.send('song', { s: s.id, d: diff });
      overlay.classList.remove('show'); overlay.innerHTML = '';
      hud.hidden = false; pauseBtn.hidden = false;
      clearInterval(schedTimer);
      schedTimer = window.setInterval(schedule, 25);
      schedule();
      updateHud();
    }

    function schedule() {
      if (!ac || !chart || !play || state !== 'play') return;
      const ahead = ac.currentTime + 0.2;
      while (evIdx < chart.evs.length && start + chart.evs[evIdx].t < ahead) {
        const e = chart.evs[evIdx++];
        play(e, Math.max(ac.currentTime, start + e.t));
      }
    }

    function judge(lane: number) {
      if (state !== 'play' || !chart) return;
      pressed[lane] = true; laneFlash[lane] = 1;
      const now = songTime();
      let bestN: Note | null = null, bestD = Infinity;
      for (const n of chart.notes) {
        if (n.hit || n.missed || n.lane !== lane) continue;
        const d = Math.abs(n.t - now);
        if (d < bestD) { bestD = d; bestN = n; }
        if (n.t - now > WINDOWS.good * wide()) break;
      }
      bestD /= wide();
      if (!bestN || bestD > WINDOWS.good) { blip(180, 0.05, 0.03); return; }
      bestN.hit = true;
      const kind = bestD <= WINDOWS.perfect ? 'perfect' : bestD <= WINDOWS.great ? 'great' : 'good';
      counts[kind]++;
      combo++; maxCombo = Math.max(maxCombo, combo);
      if (combo % HYPE_EVERY === 0) friends.send('hype');
      const mult = 1 + Math.min(1, Math.floor(combo / 10) * 0.1);
      const pts = Math.round({ perfect: 300, great: 200, good: 100 }[kind] * mult * (bestN.gold ? 5 : 1) * (fever > 0 ? 2 : 1) * (1 + perk('points') * 0.2) * (modOn('rich') ? 5 : 1));
      score += pts;
      gameEvent('score', pts);
      // Advanced mode: a long streak starts a fever, where everything counts double
      if (advanced() && fever <= 0 && ++streak >= Math.max(8, FEVER_AT - perk('early') * 4)) { streak = 0; fever = FEVER_TIME + perk('fever') * 4; blip(1320, 0.3, 0.08); }
      groove = Math.min(1, groove + (kind === 'good' ? 0.01 : 0.025));
      const color = bestN.gold ? '#ffd23a' : kind === 'perfect' ? '#fff27a' : kind === 'great' ? '#7affc8' : '#9fd0ff';
      judgeText = { text: bestN.gold ? 'GOLD!' : kind === 'perfect' ? 'PERFECT!' : kind === 'great' ? 'GREAT' : 'GOOD', color, life: 0.5 };
      bursts.push({ lane, life: 0.35, text: '', color: LANE_COLORS[lane] });
      for (let i = 0; i < (kind === 'perfect' ? 14 : 8); i++) {
        const a = -Math.PI * Math.random();
        const sp = 120 + Math.random() * 240;
        sparks.push({ x: laneX(lane) + laneW() / 2, y: hitY(), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, color: LANE_COLORS[lane] });
      }
      updateHud();
    }

    function miss(n: Note) {
      n.missed = true; counts.miss++; streak = 0;
      if (saves > 0) saves--; else combo = 0;
      groove -= diff === 'easy' || modOn('nofail') ? 0 : diff === 'normal' ? 0.07 : 0.09;
      judgeText = { text: 'MISS', color: '#ff6b7a', life: 0.5 };
      updateHud();
      if (groove <= 0) fail();
    }

    function updateHud() {
      hEl('score').textContent = score.toLocaleString();
      hEl('combo').textContent = String(combo);
      hEl('groove').style.width = `${Math.max(0, groove) * 100}%`;
      hEl('groove').style.background = groove < 0.25 ? '#ff6b7a' : groove < 0.5 ? '#ffcf3a' : '#3ce0a0';
    }

    function accuracy() {
      const total = counts.perfect + counts.great + counts.good + counts.miss;
      return total ? (counts.perfect + counts.great * 0.7 + counts.good * 0.4) / total : 0;
    }
    function gradeOf(acc: number) { return acc >= 0.95 ? 'S' : acc >= 0.85 ? 'A' : acc >= 0.72 ? 'B' : acc >= 0.55 ? 'C' : 'D'; }

    function finish() {
      state = 'done';
      roundOver(true, diff === 'hard' ? 2 : diff === 'normal' ? 1 : 0);
      friends.playing(false);
      clearInterval(schedTimer);
      const acc = accuracy();
      const grade = gradeOf(acc);
      const fc = counts.miss === 0;
      const k = `${song.id}:${diff}`;
      const prev = best[k];
      const isBest = !prev || score > prev.score;
      if (isBest) best[k] = { score, grade, fc: fc || !!prev?.fc };
      else if (fc && !prev.fc) prev.fc = true;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(best)); } catch { /* full */ }
      recordStat(GAME_ID, 'Songs cleared');
      recordBest(GAME_ID, 'Best score', score);
      recordBest(GAME_ID, 'Best combo', maxCombo);
      if (fc) recordStat(GAME_ID, 'Full combos');
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => blip(f, 0.25, 0.08), i * 90));
      gameEvent('win');
      results(true, grade, acc, fc, isBest);
      offerCards('Song clear!', CARDS);
    }

    function fail() {
      state = 'done';
      roundOver(false, diff === 'hard' ? 2 : diff === 'normal' ? 1 : 0);
      friends.playing(false);
      clearInterval(schedTimer);
      master?.gain.setTargetAtTime(0, ac!.currentTime, 0.1);
      setTimeout(() => { if (master && ac) master.gain.setTargetAtTime(0.7, ac.currentTime, 0.05); }, 600);
      recordStat(GAME_ID, 'Songs failed');
      results(false, 'D', accuracy(), false, false);
    }

    function results(cleared: boolean, grade: string, acc: number, fc: boolean, isBest: boolean) {
      hud.hidden = true; pauseBtn.hidden = true;
      overlay.innerHTML = `<div class="bb-panel">
        <h2>${cleared ? 'Song clear!' : 'Groove lost!'}</h2>
        <p class="bb-song" style="color:${song.color}">${song.title} · ${diff}</p>
        ${cleared ? `<div class="bb-grade g${grade}">${grade}</div>` : `<p>The groove meter ran out. Try again, or pick Easy (you can't lose on Easy).</p>`}
        <p class="bb-score">${score.toLocaleString()} ${isBest ? '<span class="bb-new">NEW BEST</span>' : ''}</p>
        ${fc ? '<p class="bb-fc">★ FULL COMBO ★</p>' : ''}
        <div class="bb-counts"><span class="p">Perfect ${counts.perfect}</span><span class="g">Great ${counts.great}</span><span class="o">Good ${counts.good}</span><span class="m">Miss ${counts.miss}</span></div>
        <p>Best combo <b>${maxCombo}</b> · Accuracy <b>${Math.round(acc * 100)}%</b></p>
        <div class="bb-row"><button class="bb-big alt" data-a="menu">Songs</button><button class="bb-big" data-a="again">Play again</button></div>
      </div>`;
      overlay.classList.add('show');
    }

    function menu() {
      state = 'menu';
      friends.playing(false);
      clearInterval(schedTimer);
      if (ac?.state === 'suspended') void ac.resume();
      hud.hidden = true; pauseBtn.hidden = true;
      overlay.innerHTML = `<div class="bb-panel bb-menu">
        <h1>Beat Bop</h1>
        <p class="bb-sub"><span class="for-keys">Hit <kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd> (or the arrow keys)</span><span class="for-touch">Tap the lanes</span> as notes land on the line.</p>
        <div class="bb-diffs">${(['easy', 'normal', 'hard'] as Diff[]).map((d) => `<button data-diff="${d}" class="${d === diff ? 'on' : ''}">${d}</button>`).join('')}</div>
        <p class="bb-late">Sound late? (Bluetooth) <button data-late="-1" aria-label="Less">−</button> <b>${Math.round(late * 1000)} ms</b> <button data-late="1" aria-label="More">+</button></p>
        <div class="bb-songs">${SONGS.map((s, i) => {
          const b = best[`${s.id}:${diff}`];
          return `<button class="bb-songbtn" data-song="${i}" style="--c:${s.color}">
            <b>${s.title}</b><small>${s.vibe} · ${s.bpm} BPM</small>
            <span class="bb-best">${b ? `<i class="g${b.grade}">${b.grade}</i> ${b.score.toLocaleString()}${b.fc ? ' ★' : ''}` : 'Not played'}</span></button>`;
        }).join('')}</div>
      </div>`;
      overlay.classList.add('show');
    }

    function pause() {
      if (state === 'play') {
        state = 'paused';
        void ac?.suspend();
        overlay.innerHTML = `<div class="bb-panel"><h2>Paused</h2><div class="bb-row"><button class="bb-big alt" data-a="menu">Quit song</button><button class="bb-big" data-a="resume">Keep going</button></div></div>`;
        overlay.classList.add('show');
      }
    }
    function resume() {
      if (state !== 'paused') return;
      overlay.classList.remove('show');
      state = 'play';
      void ac?.resume();
    }

    // ----- loop -----
    let raf = 0, last = performance.now(), time = 0;
    function frame(now: number) {
      ownMusic(state === 'play' || state === 'paused');
      const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
      if (state === 'play' && chart) {
        const t = songTime();
        fever = Math.max(0, fever - dt);
        for (const n of chart.notes) {
          if (n.t - t > 0.2) break;
          if (modOn('god') && !n.hit && !n.missed && n.t <= t) { judge(n.lane); pressed[n.lane] = false; continue; }
          if (!n.hit && !n.missed && t - n.t > WINDOWS.good * wide()) miss(n);
        }
        if (state === 'play' && t > chart.length) finish();
      }
      for (let i = 0; i < 4; i++) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 5);
      for (const b of bursts) b.life -= dt;
      for (let i = bursts.length - 1; i >= 0; i--) if (bursts[i].life <= 0) bursts.splice(i, 1);
      for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 500 * dt; s.life -= dt; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
      if (state === 'play') { friends.score(score); friends.share({ c: combo }); }
      if (judgeText) { judgeText.life -= dt; if (judgeText.life <= 0) judgeText = null; }
      draw();
      raf = requestAnimationFrame(frame);
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = state === 'menu' ? time : songTime();
      const beat = chart ? t / (chart.step * 4) : time * 2;
      const pulse = Math.pow(1 - (((beat % 1) + 1) % 1), 3);
      // background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#1a0b3a'); bg.addColorStop(1, '#3a0f4a');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // pulsing rings
      ctx.save();
      ctx.globalAlpha = 0.25 + pulse * 0.25;
      for (let i = 0; i < 5; i++) {
        const rr = ((time * 60 + i * 120) % 600) + 40;
        ctx.strokeStyle = state === 'menu' ? '#b26bff' : song.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(W / 2, H * 0.35, rr, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
      // equaliser bars along the sides
      const bars = Math.ceil(W / 24);
      for (let i = 0; i < bars; i++) {
        const hh = (0.3 + 0.7 * Math.abs(Math.sin(i * 1.7 + beat * Math.PI))) * (40 + pulse * 40);
        ctx.fillStyle = `hsla(${(i * 12 + time * 40) % 360},90%,65%,.25)`;
        ctx.fillRect(i * 24 + 2, H - hh, 18, hh);
      }
      if (state === 'menu' || !chart) return;
      if (fever > 0) {
        // fever: spinning rainbow rays behind the lanes
        ctx.save();
        ctx.translate(W / 2, H * 0.45);
        ctx.rotate(time * 0.6);
        for (let i = 0; i < 12; i++) {
          ctx.fillStyle = `hsla(${(i * 30 + time * 160) % 360},95%,60%,.22)`;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, W + H, (i / 12) * Math.PI * 2, ((i + 0.55) / 12) * Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        ctx.font = '900 30px ui-rounded, system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = `hsl(${(time * 200) % 360},95%,70%)`;
        ctx.fillText('FEVER ×2', Math.max(90, laneX(0) - 110), H * 0.4);
      }
      const lw = laneW(), hy = hitY();
      const x0 = laneX(0);
      // highway
      ctx.fillStyle = 'rgba(8,4,24,.75)';
      ctx.fillRect(x0 - 6, 0, lw * 4 + 12, H);
      for (let i = 0; i < 4; i++) {
        const x = laneX(i);
        const g = ctx.createLinearGradient(0, 0, 0, hy);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, hexA(LANE_COLORS[i], 0.12 + laneFlash[i] * 0.35));
        ctx.fillStyle = g; ctx.fillRect(x + 2, 0, lw - 4, hy);
        ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, 0, 1, H);
      }
      // beat lines
      if (chart) {
        const spb = chart.step * 4;
        const firstBeat = Math.floor(t / spb);
        for (let b = firstBeat; b < firstBeat + 12; b++) {
          const y = hy - ((b * spb - t) / speed) * hy;
          if (y < 0 || y > hy) continue;
          ctx.fillStyle = b % 4 === 0 ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.06)';
          ctx.fillRect(x0, y, lw * 4, b % 4 === 0 ? 2 : 1);
        }
      }
      // hit line + receptors
      ctx.fillStyle = `rgba(255,255,255,${0.5 + pulse * 0.4})`;
      ctx.fillRect(x0, hy - 2, lw * 4, 4);
      for (let i = 0; i < 4; i++) {
        const cx = laneX(i) + lw / 2;
        ctx.beginPath(); ctx.arc(cx, hy, lw * 0.36, 0, Math.PI * 2);
        ctx.strokeStyle = LANE_COLORS[i]; ctx.lineWidth = 4; ctx.stroke();
        if (pressed[i] || laneFlash[i] > 0) { ctx.fillStyle = hexA(LANE_COLORS[i], 0.3 + laneFlash[i] * 0.5); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        ctx.font = `800 ${Math.round(lw * 0.2)}px ui-rounded, system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (!touchOnly) ctx.fillText('DFJK'[i], cx, hy + lw * 0.62);
      }
      // notes
      for (const n of chart.notes) {
        if (n.hit) continue;
        const dtn = n.t - t;
        if (dtn > speed) break;
        const y = hy - (dtn / speed) * hy;
        if (y > H + 40) continue;
        const cx = laneX(n.lane) + lw / 2;
        ctx.save();
        ctx.globalAlpha = n.missed ? 0.3 : 1;
        ctx.translate(cx, y);
        ctx.shadowColor = n.gold ? '#ffb02e' : LANE_COLORS[n.lane]; ctx.shadowBlur = n.gold ? 28 : 16;
        ctx.beginPath(); ctx.roundRect(-lw * 0.38, -lw * 0.16, lw * 0.76, lw * 0.32, lw * 0.16);
        ctx.fillStyle = n.gold ? '#ffd23a' : LANE_COLORS[n.lane]; ctx.fill();
        ctx.shadowBlur = 0;
        if (n.gold) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath(); ctx.roundRect(-lw * 0.3, -lw * 0.11, lw * 0.6, lw * 0.08, lw * 0.04); ctx.fill();
        ctx.restore();
      }
      // bursts and sparks
      for (const b of bursts) {
        const k = 1 - b.life / 0.35;
        ctx.beginPath(); ctx.arc(laneX(b.lane) + lw / 2, hy, lw * (0.36 + k * 0.5), 0, Math.PI * 2);
        ctx.strokeStyle = hexA(b.color, 1 - k); ctx.lineWidth = 6 * (1 - k); ctx.stroke();
      }
      for (const s of sparks) { ctx.fillStyle = hexA(s.color, Math.min(1, s.life * 2)); ctx.fillRect(s.x - 2.5, s.y - 2.5, 5, 5); }
      // judge text, combo, dancer
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (judgeText) {
        const s = 1 + Math.max(0, judgeText.life - 0.35) * 2;
        ctx.save(); ctx.translate(W / 2, hy - lw * 1.6); ctx.scale(s, s);
        ctx.font = `900 ${Math.round(lw * 0.42)}px ui-rounded, system-ui, sans-serif`;
        ctx.lineWidth = 6; ctx.strokeStyle = '#1a0b3a'; ctx.strokeText(judgeText.text, 0, 0);
        ctx.fillStyle = judgeText.color; ctx.fillText(judgeText.text, 0, 0);
        ctx.restore();
      }
      if (combo >= 5) {
        ctx.font = `900 ${Math.round(lw * 0.6 + pulse * 6)}px ui-rounded, system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,.18)';
        ctx.fillText(String(combo), W / 2, H * 0.32);
      }
      if (t < 0) {
        const n = Math.ceil(-t / (chart.step * 4));
        if (n <= 4) {
          ctx.font = `900 ${Math.round(lw * 1.1)}px ui-rounded, system-ui, sans-serif`;
          ctx.fillStyle = '#fff'; ctx.fillText(String(n), W / 2, H * 0.42);
        }
      }
      drawDancer(pulse, beat);
      drawBand(pulse, beat);
    }

    // Bop: a round little speaker buddy that dances beside the highway
    /** Friends dance under the hit line, bigger hops for bigger combos. */
    function drawBand(pulse: number, beat: number) {
      const band = friends.others().filter((o) => o.view);
      const gap = Math.min(80, (W - 60) / Math.max(1, band.length)), tall = Math.min(46, (H - hitY()) * 0.42);
      band.forEach((o, i) => {
        const hype = Math.min(1, o.view!.c / 30);
        const x = W / 2 + (i - (band.length - 1) / 2) * gap + Math.sin(beat * Math.PI + i) * 4;
        const y = H - 6 - pulse * (3 + hype * 12);
        drawBlocky(ctx, x, y, tall, lookOf(o.char));
        nameTag(ctx, { name: o.view!.c >= 10 ? `${o.name} ×${Math.round(o.view!.c)}` : o.name, color: o.color }, x, y - tall - 5, 11);
      });
    }

    function drawDancer(pulse: number, beat: number) {
      const lw = laneW();
      const side = W / 2 + lw * 2 + 70 < W - 50 ? W / 2 + lw * 2 + Math.min(140, (W / 2 - lw * 2) / 2) : -1;
      if (side < 0) return;
      const y = H * 0.55;
      const hype = Math.min(1, combo / 30);
      const sq = 1 - pulse * (0.08 + hype * 0.1);
      const sway = Math.sin(beat * Math.PI) * (6 + hype * 10);
      ctx.save();
      ctx.translate(side + sway, y);
      ctx.scale(1 / sq, sq);
      const R = 46;
      ctx.fillStyle = song.color;
      ctx.beginPath(); ctx.roundRect(-R, -R, R * 2, R * 2, 22); ctx.fill();
      ctx.fillStyle = '#1a0b3a';
      ctx.beginPath(); ctx.arc(0, 8, R * 0.52 + pulse * 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.arc(0, 8, R * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-15, -24, 7, 0, Math.PI * 2); ctx.arc(15, -24, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a0b3a';
      if (combo >= 20) { ctx.font = '900 14px sans-serif'; ctx.fillText('^', -15, -22); ctx.fillText('^', 15, -22); }
      else { ctx.beginPath(); ctx.arc(-14, -23, 3.5, 0, Math.PI * 2); ctx.arc(16, -23, 3.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      // music notes floating up when the combo is high
      if (hype > 0.3) {
        ctx.fillStyle = hexA('#ffffff', 0.6);
        ctx.font = '22px sans-serif';
        for (let i = 0; i < 3; i++) {
          const k = (time * 0.6 + i / 3) % 1;
          ctx.globalAlpha = 1 - k;
          ctx.fillText(i % 2 ? '♪' : '♫', side + 50 + Math.sin(k * 6 + i) * 12, y - 50 - k * 80);
        }
        ctx.globalAlpha = 1;
      }
    }

    // ----- input -----
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { if (state === 'play') pause(); else if (state === 'paused') resume(); else if (state === 'menu') onExit(); else menu(); return; }
      if (e.code === 'KeyP' || e.code === 'Space') { if (state === 'play') { e.preventDefault(); pause(); return; } if (state === 'paused') { e.preventDefault(); resume(); return; } }
      const lane = KEYS[e.code];
      if (lane === undefined || e.repeat) return;
      e.preventDefault();
      judge(lane);
    };
    const onKeyUp = (e: KeyboardEvent) => { const lane = KEYS[e.code]; if (lane !== undefined) pressed[lane] = false; };
    const touches = new Map<number, number>();
    canvas.addEventListener('pointerdown', (e) => {
      if (state !== 'play') return;
      const x = e.clientX - canvas.getBoundingClientRect().left;
      // the whole screen width counts, split into 4 columns around the highway
      const lw = laneW();
      let lane = Math.floor((x - laneX(0)) / lw);
      if (x < laneX(0)) lane = 0;
      if (x > laneX(4)) lane = 3;
      lane = Math.max(0, Math.min(3, lane));
      touches.set(e.pointerId, lane);
      judge(lane);
    });
    const onPointerUp = (e: PointerEvent) => { const l = touches.get(e.pointerId); if (l !== undefined) { pressed[l] = false; touches.delete(e.pointerId); } };
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const songBtn = el.closest<HTMLElement>('[data-song]');
      if (songBtn) { startSong(SONGS[Number(songBtn.dataset.song)]); return; }
      const d = el.closest<HTMLElement>('[data-diff]')?.dataset.diff as Diff | undefined;
      const lt = el.closest<HTMLElement>('[data-late]')?.dataset.late;
      if (lt) { late = Math.max(-0.1, Math.min(0.4, Math.round((late + Number(lt) * 0.02) * 100) / 100)); localStorage.setItem('beat-bop-late', String(late)); menu(); return; }
      if (d) { diff = d; localStorage.setItem('beat-bop-diff', d); menu(); return; }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'pause') pause();
      else if (a === 'resume') resume();
      else if (a === 'menu') { if (state === 'paused') void ac?.resume(); menu(); }
      else if (a === 'again') startSong(song);
    });
    const onBlur = () => pause();
    window.addEventListener('blur', onBlur);

    resize();
    menu();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __bb?: unknown }).__bb = { buildSong, SONGS, get state() { return state; }, get chart() { return chart; }, songTime, judge };

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      clearInterval(schedTimer);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
      void ac?.close();
    };
  },
};

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

export default game;
