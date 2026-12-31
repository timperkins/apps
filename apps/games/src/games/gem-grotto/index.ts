// Gem Grotto: a match-3 puzzle (original code and art, all drawn in code).
// Swap two gems next to each other to line up 3 or more. Lines of 4 make Blaster gems, L and T shapes
// make Bomb gems, and lines of 5 make a Prism that clears every gem of one colour.
// 24 levels with a move limit, a score goal, ice to crack and gems to collect.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { together } from '../../net/together';

const GAME_ID = 'gem-grotto';
/** Playing with friends, a chain this long turns a gem on each friend's board into a Blaster. */
const GIFT_CHAIN = 3;
const SAVE_KEY = 'gem-grotto-save-v1';
const N = 8;
const COLORS = ['#ff4d6d', '#ffb02e', '#3ddc84', '#3fa9ff', '#b26bff', '#f2f2f2'];
const DARK = ['#a3122f', '#a8620a', '#14874a', '#145fa8', '#6a24b8', '#8c95a8'];
const NAMES = ['Ruby', 'Topaz', 'Emerald', 'Sapphire', 'Amethyst', 'Pearl'];

// Advanced mode: pick one of these after every level you beat
const CARDS: Card[] = [
  { id: 'moves', icon: '👣', name: 'More moves', note: 'Two more moves in every level.' },
  { id: 'score', icon: '💯', name: 'Shiny gems', note: 'Gems are worth 20% more.' },
  { id: 'lucky', icon: '🍀', name: 'Lucky cave', note: 'More new gems are special.', max: 4 },
  { id: 'prism', icon: '🌈', name: 'Prism start', note: 'Start every level with one more Prism.', max: 2 },
  { id: 'chain', icon: '⛓️', name: 'Chain master', note: 'Long chains give a move back.', max: 2 },
  { id: 'quake', icon: '🌋', name: 'Friendly quakes', note: 'Cave quakes come sooner and make more special gems.', max: 3 },
];

type Special = '' | 'h' | 'v' | 'bomb' | 'prism';
interface Gem { t: number; sp: Special; y: number; vy: number; pop: number; id: number }
interface Level { moves: number; target: number; colors: number; ice?: number[][]; collect?: [number, number][] }

// ---------- levels ----------
function icePattern(kind: number): number[][] {
  const g = Array.from({ length: N }, () => Array<number>(N).fill(0));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const center = Math.abs(r - 3.5) < 2 && Math.abs(c - 3.5) < 2;
    const ring = Math.max(Math.abs(r - 3.5), Math.abs(c - 3.5)) > 2.6;
    const checker = (r + c) % 2 === 0 && r > 1 && r < 6;
    const cross = r === 3 || r === 4 || c === 3 || c === 4;
    const bottom = r >= 5;
    const pick = [center, cross, bottom, ring, checker][kind % 5];
    if (pick) g[r][c] = kind >= 5 ? 2 : 1;
  }
  return g;
}

const LEVELS: Level[] = [];
for (let i = 0; i < 24; i++) {
  const lv: Level = {
    moves: 20 + (i % 4) * 2 + (i >= 12 ? 4 : 0),
    target: 2500 + i * 900,
    colors: i < 4 ? 5 : 6,
  };
  if (i >= 4 && i % 3 !== 2) lv.ice = icePattern(i - 4);
  if (i >= 6 && i % 3 !== 0) lv.collect = [[i % 6, 12 + i], [(i + 2) % 6, 10 + i]];
  if (i === 23) { lv.moves = 34; lv.target = 26000; }
  LEVELS.push(lv);
}

interface Save { unlocked: number; stars: number[]; best: number[] }
function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as Save | null;
    if (s && Array.isArray(s.stars)) return s;
  } catch { /* fresh */ }
  return { unlocked: 1, stars: [], best: [] };
}
function writeSave(s: Save) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* full */ } }

// ---------- sound ----------
function makeSfx() {
  let ac: AudioContext | null = null;
  let muted = localStorage.getItem('gem-grotto-muted') === '1';
  const tone = (f: number, len: number, type: OscillatorType = 'sine', vol = 0.15, slide = 0, delay = 0) => {
    if (muted) return;
    try {
      ac ??= new AudioContext();
      if (ac.state === 'suspended') void ac.resume();
      const t = ac.currentTime + delay;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
    } catch { /* no audio */ }
  };
  return {
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('gem-grotto-muted', muted ? '1' : '0'); return muted; },
    swap: () => tone(500, 0.08, 'triangle', 0.08, 300),
    bad: () => { tone(200, 0.12, 'square', 0.06); tone(150, 0.15, 'square', 0.06, 0, 0.1); },
    pop: (chain: number) => { const f = 520 * Math.pow(1.122, Math.min(chain, 12)); tone(f, 0.18, 'sine', 0.14); tone(f * 2, 0.1, 'triangle', 0.05); },
    special: () => { tone(300, 0.35, 'sawtooth', 0.06, 900); tone(900, 0.3, 'sine', 0.08, -500); },
    boom: () => { tone(120, 0.4, 'square', 0.1, -80); tone(60, 0.5, 'sine', 0.2, -30); },
    ice: () => tone(1800, 0.12, 'triangle', 0.06, -600),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, 0, i * 0.12)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, 0, i * 0.18)),
    close() { void ac?.close(); },
  };
}

// ---------- drawing a gem ----------
function gemPath(ctx: CanvasRenderingContext2D, t: number, r: number) {
  ctx.beginPath();
  if (t === 0) { // ruby: round
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  } else if (t === 1) { // topaz: triangle
    ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.88, r * 0.7); ctx.lineTo(-r * 0.88, r * 0.7); ctx.closePath();
  } else if (t === 2) { // emerald: octagon-cut square
    const a = r * 0.78, b = r * 0.38;
    ctx.moveTo(-b, -a); ctx.lineTo(b, -a); ctx.lineTo(a, -b); ctx.lineTo(a, b); ctx.lineTo(b, a); ctx.lineTo(-b, a); ctx.lineTo(-a, b); ctx.lineTo(-a, -b); ctx.closePath();
  } else if (t === 3) { // sapphire: diamond
    ctx.moveTo(0, -r * 0.92); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r * 0.92); ctx.lineTo(-r * 0.75, 0); ctx.closePath();
  } else if (t === 4) { // amethyst: hexagon
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); }
    ctx.closePath();
  } else { // pearl: star
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.42 : r * 0.9; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath();
  }
}

function drawGem(ctx: CanvasRenderingContext2D, g: Gem, x: number, y: number, size: number, time: number) {
  const r = size * 0.42 * (1 - g.pop);
  if (r <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  if (g.sp === 'prism') {
    const grad = ctx.createConicGradient ? ctx.createConicGradient(time * 2, 0, 0) : null;
    if (grad) COLORS.forEach((c, i) => grad.addColorStop(i / COLORS.length, c));
    if (grad) grad.addColorStop(1, COLORS[0]);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = grad ?? '#fff'; ctx.fill();
    ctx.lineWidth = size * 0.05; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
    ctx.restore();
    return;
  }
  gemPath(ctx, g.t, r);
  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.25, COLORS[g.t]);
  grad.addColorStop(1, DARK[g.t]);
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = Math.max(1.5, size * 0.035); ctx.strokeStyle = DARK[g.t]; ctx.stroke();
  // shine
  ctx.beginPath(); ctx.ellipse(-r * 0.25, -r * 0.35, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
  if (g.sp === 'h' || g.sp === 'v') {
    ctx.save();
    if (g.sp === 'v') ctx.rotate(Math.PI / 2);
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (const dy of [-r * 0.28, r * 0.12]) ctx.fillRect(-r * 0.7, dy, r * 1.4, r * 0.14);
    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    ctx.fillStyle = `rgba(255,255,255,${0.3 * pulse})`;
    ctx.fillRect(-r, -r * 0.08, r * 2, r * 0.16);
    ctx.restore();
  } else if (g.sp === 'bomb') {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.fillStyle = '#222'; ctx.fill();
    ctx.strokeStyle = '#ffdc5e'; ctx.lineWidth = size * 0.04;
    ctx.beginPath(); ctx.moveTo(r * 0.2, -r * 0.3); ctx.quadraticCurveTo(r * 0.5, -r * 0.7, r * 0.3, -r * 0.8); ctx.stroke();
    const s = 0.5 + 0.5 * Math.sin(time * 14);
    ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.82, r * 0.12 * (0.7 + s * 0.6), 0, Math.PI * 2); ctx.fillStyle = '#ffef8a'; ctx.fill();
  }
  ctx.restore();
}

// ---------- game ----------
const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Gem Grotto';
    root.innerHTML = `<div class="gg">
      <div class="gg-top">
        <button class="gg-btn" data-a="exit" title="Back to games">←</button>
        <div class="gg-hud" hidden>
          <div class="gg-stat"><small>Level</small><b data-h="level">1</b></div>
          <div class="gg-stat"><small>Moves</small><b data-h="moves">0</b></div>
          <div class="gg-stat gg-score"><small>Score</small><b data-h="score">0</b><div class="gg-bar"><i data-h="bar"></i><span class="s1"></span><span class="s2"></span><span class="s3"></span></div></div>
          <div class="gg-goals" data-h="goals"></div>
        </div>
        <button class="gg-btn" data-a="mute" title="Sound"></button>
        <button class="gg-btn" data-a="map" title="Levels" hidden>☰</button>
      </div>
      <canvas class="gg-canvas"></canvas>
      <div class="gg-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.gg')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.gg-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const overlay = root.querySelector<HTMLElement>('.gg-overlay')!;
    const hud = root.querySelector<HTMLElement>('.gg-hud')!;
    const h = (k: string) => root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;
    const muteBtn = root.querySelector<HTMLElement>('[data-a="mute"]')!;
    const mapBtn = root.querySelector<HTMLElement>('[data-a="map"]')!;
    const sfx = makeSfx();
    muteBtn.textContent = sfx.muted ? '🔇' : '🔊';

    const save = loadSave();
    let levelIdx = 0;
    let lv: Level = LEVELS[0];
    let board: (Gem | null)[][] = [];
    let ice: number[][] = [];
    let moves = 0, score = 0, chain = 0;
    /** Lost the same level a few times in a row? Each loss adds 2 moves to the next try, up to 8. */
    let losses = 0, lostOn = -1;
    const helpMoves = () => (lostOn === levelIdx ? Math.min(8, losses * 2) : 0);
    let collected: number[] = [];
    let phase: 'menu' | 'idle' | 'swap' | 'swapback' | 'clear' | 'fall' | 'over' = 'menu';
    let swapA: [number, number] = [0, 0], swapB: [number, number] = [0, 0], swapT = 0;
    let selected: [number, number] | null = null;
    let clearSet = new Set<number>();
    let clearT = 0;
    let pendingSpecials: { r: number; c: number; sp: Special; t: number }[] = [];
    let idleT = 0, hint: [number, number, number, number] | null = null;
    let nextId = 1;
    let shake = 0;
    const particles: { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }[] = [];
    const floaters: { x: number; y: number; text: string; life: number }[] = [];
    const beams: { r: number; c: number; dir: 'h' | 'v' | 'bomb'; life: number }[] = [];
    let banner: { text: string; life: number } | null = null;

    // layout
    let W = 0, H = 0, dpr = 1, cell = 40, ox = 0, oy = 0;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      W = rect.width; H = rect.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      cell = Math.floor(Math.min(W - 16, H - 16) / N);
      ox = Math.round((W - cell * N) / 2); oy = Math.round((H - cell * N) / 2);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const newGem = (t: number, sp: Special = ''): Gem => ({ t, sp, y: 0, vy: 0, pop: 0, id: nextId++ });
    const rnd = () => Math.floor(Math.random() * Math.max(3, lv.colors - (modOn('fewer') ? 1 : 0)));
    /** A falling gem: now and then it's already special. */
    const fresh = () => {
      const luck = perk('lucky') * 0.012 + (modOn('lucky') ? 0.12 : 0);
      return newGem(rnd(), Math.random() < luck ? (['h', 'v', 'bomb'] as const)[Math.floor(Math.random() * 3)] : '');
    };
    let quakeIn = 6;
    /** Advanced mode: every few moves the cave shakes and some gems turn special. */
    function useMove() {
      if (!modOn('moves')) moves--;
      if (!advanced() || --quakeIn > 0) return;
      quakeIn = 6 - perk('quake');
      shake = 0.5; sfx.boom();
      banner = { text: 'Cave quake!', life: 1.1 };
      for (let i = 0; i < 3 + perk('quake'); i++) {
        const r = Math.floor(Math.random() * N), c = Math.floor(Math.random() * N), g = board[r][c];
        if (g && !g.sp && !clearSet.has(key(r, c))) { g.sp = (['h', 'v', 'bomb'] as const)[Math.floor(Math.random() * 3)]; beams.push({ r, c, dir: 'bomb', life: 0.5 }); }
      }
    }

    function fillBoard() {
      board = Array.from({ length: N }, () => Array<Gem | null>(N).fill(null));
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        let t: number;
        do { t = rnd(); } while (
          (c >= 2 && board[r][c - 1]!.t === t && board[r][c - 2]!.t === t) ||
          (r >= 2 && board[r - 1][c]!.t === t && board[r - 2][c]!.t === t)
        );
        const g = newGem(t);
        g.y = -(N - r) * 1.2 - Math.random() * 0.4; // fall in from above
        board[r][c] = g;
      }
      if (!findMove()) fillBoard();
    }

    // ----- matching -----
    interface Run { cells: [number, number][]; dir: 'h' | 'v' }
    function findRuns(): Run[] {
      const runs: Run[] = [];
      const same = (a: Gem | null, b: Gem | null) => !!a && !!b && a.sp !== 'prism' && b.sp !== 'prism' && a.t === b.t;
      for (let r = 0; r < N; r++) {
        let s = 0;
        for (let c = 1; c <= N; c++) {
          if (c < N && same(board[r][c], board[r][s])) continue;
          if (c - s >= 3 && board[r][s] && board[r][s]!.sp !== 'prism') runs.push({ dir: 'h', cells: Array.from({ length: c - s }, (_, i) => [r, s + i] as [number, number]) });
          s = c;
        }
      }
      for (let c = 0; c < N; c++) {
        let s = 0;
        for (let r = 1; r <= N; r++) {
          if (r < N && same(board[r][c], board[s][c])) continue;
          if (r - s >= 3 && board[s][c] && board[s][c]!.sp !== 'prism') runs.push({ dir: 'v', cells: Array.from({ length: r - s }, (_, i) => [s + i, c] as [number, number]) });
          s = r;
        }
      }
      return runs;
    }

    function findMove(): [number, number, number, number] | null {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        if (board[r][c]?.sp === 'prism') return [r, c, r, c < N - 1 ? c + 1 : c - 1];
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const r2 = r + dr, c2 = c + dc;
          if (r2 >= N || c2 >= N) continue;
          swapCells(r, c, r2, c2);
          const ok = findRuns().length > 0;
          swapCells(r, c, r2, c2);
          if (ok) return [r, c, r2, c2];
        }
      }
      return null;
    }

    function swapCells(r1: number, c1: number, r2: number, c2: number) {
      const t = board[r1][c1]; board[r1][c1] = board[r2][c2]; board[r2][c2] = t;
    }

    const key = (r: number, c: number) => r * N + c;

    /** Adds a cell to the clear set and sets off any special gem in it. */
    function addClear(r: number, c: number, set: Set<number>, colorHint = -1) {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      const k = key(r, c);
      if (set.has(k)) return;
      const g = board[r][c];
      if (!g) return;
      set.add(k);
      if (g.sp === 'h') { beams.push({ r, c, dir: 'h', life: 0.4 }); sfx.special(); for (let i = 0; i < N; i++) addClear(r, i, set); }
      else if (g.sp === 'v') { beams.push({ r, c, dir: 'v', life: 0.4 }); sfx.special(); for (let i = 0; i < N; i++) addClear(i, c, set); }
      else if (g.sp === 'bomb') {
        beams.push({ r, c, dir: 'bomb', life: 0.5 }); sfx.boom(); shake = 0.3;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) addClear(r + dr, c + dc, set);
      } else if (g.sp === 'prism') {
        const t = colorHint >= 0 ? colorHint : mostCommonColor();
        sfx.special();
        for (let rr = 0; rr < N; rr++) for (let cc = 0; cc < N; cc++) if (board[rr][cc]?.t === t && board[rr][cc]?.sp !== 'prism') addClear(rr, cc, set);
      }
    }

    function mostCommonColor() {
      const n = Array<number>(6).fill(0);
      for (const row of board) for (const g of row) if (g && g.sp !== 'prism') n[g.t]++;
      return n.indexOf(Math.max(...n));
    }

    /** Looks for matches. Returns true if something will be cleared. */
    function resolveMatches(): boolean {
      const runs = findRuns();
      if (!runs.length) return false;
      const set = new Set<number>();
      pendingSpecials = [];
      const inRun = new Map<number, Run[]>();
      for (const run of runs) for (const [r, c] of run.cells) {
        const k = key(r, c);
        inRun.set(k, [...(inRun.get(k) ?? []), run]);
      }
      const used = new Set<Run>();
      // L and T shapes → bomb at the crossing
      for (const [k, rs] of inRun) {
        if (rs.length >= 2 && rs.some((x) => x.dir === 'h') && rs.some((x) => x.dir === 'v')) {
          const r = Math.floor(k / N), c = k % N;
          if (rs.every((x) => !used.has(x))) {
            const longest = Math.max(...rs.map((x) => x.cells.length));
            pendingSpecials.push({ r, c, sp: longest >= 5 ? 'prism' : 'bomb', t: board[r][c]!.t });
            rs.forEach((x) => used.add(x));
          }
        }
      }
      for (const run of runs) {
        if (used.has(run) || run.cells.length < 4) continue;
        const swapped = run.cells.find(([r, c]) => (r === swapA[0] && c === swapA[1]) || (r === swapB[0] && c === swapB[1]));
        const [r, c] = swapped ?? run.cells[Math.floor(run.cells.length / 2)];
        pendingSpecials.push({ r, c, sp: run.cells.length >= 5 ? 'prism' : run.dir === 'h' ? 'v' : 'h', t: board[r][c]!.t });
      }
      for (const run of runs) for (const [r, c] of run.cells) addClear(r, c, set);
      startClear(set);
      return true;
    }

    // friends play their own boards, and good chains help everyone
    const friends = together<{ l: number }>(root, { game: GAME_ID });
    friends.listen('blaster', (from) => {
      if (phase === 'menu' || phase === 'over') return;
      const plain: [number, number][] = [];
      board.forEach((row, r) => row.forEach((g, c) => { if (g && !g.sp && !clearSet.has(r * N + c)) plain.push([r, c]); }));
      const at = plain[Math.floor(Math.random() * plain.length)];
      if (!at) return;
      board[at[0]][at[1]]!.sp = Math.random() < 0.5 ? 'h' : 'v';
      floaters.push({ x: ox + (at[1] + 0.5) * cell, y: oy + (at[0] + 0.5) * cell, text: `Blaster from ${from.name}!`, life: 1.8 });
    });
    friends.listen<{ l: number }>('won', (from, d) => friends.say(`${from.name} beat level ${(Number(d?.l) || 0) + 1}! 💎`));

    function startClear(set: Set<number>) {
      chain++;
      clearSet = set;
      clearT = 0;
      phase = 'clear';
      sfx.pop(chain);
      const pts = Math.round((set.size * 60 * chain + pendingSpecials.length * 200) * (1 + perk('score') * 0.2) * (modOn('rich') ? 5 : 1));
      score += pts;
      friends.score(score);
      if (chain === GIFT_CHAIN) friends.send('blaster');
      gameEvent('score', pts);
      if (chain === 5 && perk('chain')) { moves += perk('chain'); floaters.push({ x: W / 2, y: H * 0.3, text: `+${perk('chain')} move!`, life: 1.4 }); }
      // centre of the cleared cells for the score popup
      let sx = 0, sy = 0;
      for (const k of set) { sx += k % N; sy += Math.floor(k / N); }
      floaters.push({ x: ox + (sx / set.size + 0.5) * cell, y: oy + (sy / set.size + 0.5) * cell, text: `+${pts}`, life: 1 });
      if (chain === 3) banner = { text: 'Sweet!', life: 1.1 };
      if (chain === 5) banner = { text: 'Dazzling!', life: 1.1 };
      if (chain === 7) banner = { text: 'GEMTASTIC!', life: 1.3 };
    }

    function finishClear() {
      let iceHit = false;
      for (const k of clearSet) {
        const r = Math.floor(k / N), c = k % N;
        const g = board[r][c];
        if (!g) continue;
        if (g.sp !== 'prism') collected[g.t] = (collected[g.t] ?? 0) + 1;
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 160;
          particles.push({ x: ox + (c + 0.5) * cell, y: oy + (r + 0.5) * cell, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.6 + Math.random() * 0.3, color: g.sp === 'prism' ? '#fff' : COLORS[g.t], size: cell * 0.08 });
        }
        board[r][c] = null;
        if (ice[r]?.[c]) { ice[r][c]--; iceHit = true; }
      }
      if (iceHit) sfx.ice();
      for (const s of pendingSpecials) if (!board[s.r][s.c]) board[s.r][s.c] = newGem(s.t, s.sp);
      pendingSpecials = [];
      // gravity
      for (let c = 0; c < N; c++) {
        let write = N - 1;
        for (let r = N - 1; r >= 0; r--) {
          const g = board[r][c];
          if (!g) continue;
          if (write !== r) { board[write][c] = g; board[r][c] = null; g.y -= write - r; }
          write--;
        }
        for (let r = write, n = 1; r >= 0; r--, n++) {
          const g = fresh();
          g.y = -(write + 1) - 0.3 * n;
          board[r][c] = g;
        }
      }
      phase = 'fall';
      updateHud();
    }

    // ----- input -----
    function cellAt(e: PointerEvent): [number, number] | null {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left - ox, y = e.clientY - rect.top - oy;
      const c = Math.floor(x / cell), r = Math.floor(y / cell);
      return r >= 0 && c >= 0 && r < N && c < N ? [r, c] : null;
    }
    let dragFrom: [number, number] | null = null, dragX = 0, dragY = 0;
    function onDown(e: PointerEvent) {
      if (phase !== 'idle') return;
      const p = cellAt(e);
      if (!p) { selected = null; return; }
      if (selected && Math.abs(selected[0] - p[0]) + Math.abs(selected[1] - p[1]) === 1) {
        trySwap(selected, p); selected = null; return;
      }
      selected = p; dragFrom = p; dragX = e.clientX; dragY = e.clientY;
    }
    function onMove(e: PointerEvent) {
      if (!dragFrom || phase !== 'idle') return;
      const dx = e.clientX - dragX, dy = e.clientY - dragY;
      if (Math.hypot(dx, dy) < cell * 0.35) return;
      const to: [number, number] = Math.abs(dx) > Math.abs(dy) ? [dragFrom[0], dragFrom[1] + Math.sign(dx)] : [dragFrom[0] + Math.sign(dy), dragFrom[1]];
      const from = dragFrom;
      dragFrom = null;
      if (to[0] < 0 || to[1] < 0 || to[0] >= N || to[1] >= N) return;
      selected = null;
      trySwap(from, to);
    }
    const onUp = () => { dragFrom = null; };

    function trySwap(a: [number, number], b: [number, number]) {
      swapA = a; swapB = b; swapT = 0; phase = 'swap'; hint = null; idleT = 0;
      sfx.swap();
    }

    function afterSwap() {
      const ga = board[swapA[0]][swapA[1]]!, gb = board[swapB[0]][swapB[1]]!;
      chain = 0;
      // prism swaps
      if (ga.sp === 'prism' || gb.sp === 'prism') {
        useMove();
        const set = new Set<number>();
        if (ga.sp === 'prism' && gb.sp === 'prism') {
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) set.add(key(r, c));
          shake = 0.6; sfx.boom();
        } else {
          const [pr, other] = ga.sp === 'prism' ? [swapA, gb] : [swapB, ga];
          set.add(key(pr[0], pr[1]));
          for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const g = board[r][c];
            if (g && g.sp !== 'prism' && g.t === other.t) {
              if (other.sp && other.sp !== 'prism' && !g.sp) g.sp = other.sp === 'bomb' ? 'bomb' : Math.random() < 0.5 ? 'h' : 'v';
              addClear(r, c, set);
            }
          }
          sfx.special();
        }
        pendingSpecials = [];
        startClear(set);
        updateHud();
        return;
      }
      // two specials swapped together: both go off
      if (ga.sp && gb.sp) {
        useMove();
        const set = new Set<number>();
        if ((ga.sp === 'bomb') !== (gb.sp === 'bomb')) {
          // bomb + blaster = 3 rows and 3 columns
          const [r, c] = swapB;
          for (let d = -1; d <= 1; d++) for (let i = 0; i < N; i++) { addClear(r + d, i, set); addClear(i, c + d, set); }
        } else {
          addClear(swapA[0], swapA[1], set);
          addClear(swapB[0], swapB[1], set);
          if (ga.sp === 'bomb') for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) addClear(swapB[0] + dr, swapB[1] + dc, set);
          else { for (let i = 0; i < N; i++) { addClear(swapB[0], i, set); addClear(i, swapB[1], set); } }
        }
        pendingSpecials = [];
        startClear(set);
        updateHud();
        return;
      }
      if (resolveMatches()) { useMove(); updateHud(); return; }
      sfx.bad();
      phase = 'swapback'; swapT = 0;
    }

    // ----- goals -----
    function goalsMet() {
      if (score < lv.target) return false;
      if (lv.ice && ice.some((row) => row.some((v) => v > 0))) return false;
      if (lv.collect && lv.collect.some(([t, n]) => (collected[t] ?? 0) < n)) return false;
      return true;
    }
    function starsFor(s: number) { return s >= lv.target * 2 ? 3 : s >= lv.target * 1.5 ? 2 : s >= lv.target ? 1 : 0; }

    function updateHud() {
      h('level').textContent = String(levelIdx + 1);
      h('moves').textContent = String(moves);
      h('moves').classList.toggle('low', moves <= 5);
      h('score').textContent = score.toLocaleString();
      (h('bar') as HTMLElement).style.width = `${Math.min(100, (score / (lv.target * 2)) * 100)}%`;
      const goals: string[] = [];
      goals.push(`<span class="${score >= lv.target ? 'done' : ''}">🎯 ${lv.target.toLocaleString()}</span>`);
      if (lv.ice) { const left = ice.flat().filter((v) => v > 0).length; goals.push(`<span class="${left ? '' : 'done'}">🧊 ${left}</span>`); }
      if (lv.collect) for (const [t, n] of lv.collect) {
        const left = Math.max(0, n - (collected[t] ?? 0));
        goals.push(`<span class="${left ? '' : 'done'}"><i style="background:${COLORS[t]}"></i>${left}</span>`);
      }
      h('goals').innerHTML = goals.join('');
    }

    function startLevel(i: number) {
      levelIdx = i; lv = LEVELS[i];
      friends.playing(true); friends.score(0);
      moves = lv.moves + perk('moves') * 2 + helpMoves() + (takeBoost('moves') ? 5 : 0); quakeIn = 6; score = 0; chain = 0; collected = []; selected = null; hint = null; idleT = 0;
      ice = lv.ice ? lv.ice.map((r) => [...r]) : Array.from({ length: N }, () => Array<number>(N).fill(0));
      particles.length = 0; floaters.length = 0; beams.length = 0;
      if (modOn('noice')) ice = ice.map((row) => row.map(() => 0));
      fillBoard();
      for (let k = 0; k < perk('prism') + (modOn('prism') ? 3 : 0); k++) { const g = board[Math.floor(Math.random() * N)][Math.floor(Math.random() * N)]; if (g) g.sp = 'prism'; }
      phase = 'fall';
      overlay.innerHTML = '';
      overlay.classList.remove('show');
      hud.hidden = false; mapBtn.hidden = false;
      updateHud();
      const goals = [`Score ${lv.target.toLocaleString()} points`];
      if (lv.ice) goals.push('crack all the ice');
      if (lv.collect) goals.push('collect ' + lv.collect.map(([t, n]) => `${n} ${NAMES[t]}`).join(' and '));
      banner = { text: `Level ${i + 1}`, life: 1.4 };
      floaters.push({ x: W / 2, y: H / 2 + 40, text: goals.join(', '), life: 2.2 });
    }

    function endLevel(won: boolean) {
      phase = 'over';
      selected = null;
      friends.playing(false);
      if (won) {
        losses = 0;
        // leftover moves become little blasters for bonus points
        const bonus = moves * 250;
        score += bonus;
        friends.score(score); friends.send('won', { l: levelIdx });
        const stars = starsFor(score);
        save.stars[levelIdx] = Math.max(save.stars[levelIdx] ?? 0, stars);
        save.best[levelIdx] = Math.max(save.best[levelIdx] ?? 0, score);
        save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIdx + 2));
        writeSave(save);
        recordBest(GAME_ID, 'Levels beaten', save.unlocked - 1 + (save.stars[LEVELS.length - 1] ? 1 : 0));
        recordBest(GAME_ID, 'Total stars', save.stars.reduce((a, b) => a + (b || 0), 0));
        recordBest(GAME_ID, 'Best score', score);
        recordStat(GAME_ID, 'Levels won');
        sfx.win();
        gameEvent('win');
        updateHud();
        showPanel(`<h2>Level ${levelIdx + 1} done!</h2>
          <div class="gg-stars">${[1, 2, 3].map((n) => `<span class="${n <= stars ? 'on' : ''}">★</span>`).join('')}</div>
          <p>Score <b>${score.toLocaleString()}</b>${bonus ? ` (moves bonus +${bonus.toLocaleString()})` : ''}</p>
          <div class="gg-row">
            <button class="gg-big alt" data-a="retry">Play again</button>
            ${levelIdx < LEVELS.length - 1 ? `<button class="gg-big" data-a="next">Next level →</button>` : `<button class="gg-big" data-a="map">All done! 🎉</button>`}
          </div>`);
        offerCards(`Level ${levelIdx + 1} done!`, CARDS);
      } else {
        recordStat(GAME_ID, 'Levels lost');
        if (lostOn !== levelIdx) { lostOn = levelIdx; losses = 0; }
        losses++;
        sfx.lose();
        const why: string[] = [];
        if (score < lv.target) why.push(`${(lv.target - score).toLocaleString()} more points`);
        if (lv.ice && ice.flat().some((v) => v > 0)) why.push('some ice left');
        if (lv.collect) for (const [t, n] of lv.collect) if ((collected[t] ?? 0) < n) why.push(`${n - (collected[t] ?? 0)} more ${NAMES[t]}`);
        showPanel(`<h2>Out of moves!</h2><p>So close: ${why.join(', ')}.</p><p>Next try: <b>+${helpMoves()} moves</b></p>
          <div class="gg-row"><button class="gg-big alt" data-a="map">Levels</button><button class="gg-big" data-a="retry">Try again</button></div>`);
      }
    }

    function showPanel(html: string) {
      overlay.innerHTML = `<div class="gg-panel">${html}</div>`;
      overlay.classList.add('show');
    }

    function showMap() {
      phase = 'menu';
      friends.playing(false);
      hud.hidden = true; mapBtn.hidden = true;
      const total = save.stars.reduce((a, b) => a + (b || 0), 0);
      overlay.innerHTML = `<div class="gg-panel gg-map">
        <h1>Gem Grotto</h1>
        <p class="gg-sub">Swap gems to make lines of 3. Lines of 4 make <b>Blasters</b>, L and T shapes make <b>Bombs</b>, 5 in a row makes a <b>Prism</b>.</p>
        <p class="gg-total">★ ${total} / ${LEVELS.length * 3}</p>
        <div class="gg-levels">${LEVELS.map((_, i) => {
          const locked = i + 1 > save.unlocked;
          const st = save.stars[i] ?? 0;
          return `<button class="gg-lv ${locked ? 'locked' : ''}" data-lv="${i}" ${locked ? 'disabled' : ''}>
            <b>${locked ? '🔒' : i + 1}</b><span>${locked ? '' : [1, 2, 3].map((n) => (n <= st ? '★' : '☆')).join('')}</span></button>`;
        }).join('')}</div>
      </div>`;
      overlay.classList.add('show');
    }

    // ----- loop -----
    let last = performance.now(), raf = 0, time = 0;
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; time += dt;
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }

    function update(dt: number) {
      if (phase === 'swap' || phase === 'swapback') {
        swapT += dt / 0.16;
        if (swapT >= 1) {
          swapCells(swapA[0], swapA[1], swapB[0], swapB[1]);
          if (phase === 'swap') afterSwap(); else phase = 'idle';
        }
      } else if (phase === 'clear') {
        clearT += dt / 0.22;
        for (const k of clearSet) { const g = board[Math.floor(k / N)][k % N]; if (g) g.pop = Math.min(1, clearT); }
        if (clearT >= 1) finishClear();
      } else if (phase === 'fall') {
        let moving = false;
        for (const row of board) for (const g of row) {
          if (!g || g.y >= 0) { if (g) g.vy = 0; continue; }
          g.vy += 40 * dt;
          g.y = Math.min(0, g.y + g.vy * dt);
          if (g.y < 0) moving = true;
        }
        if (!moving) {
          if (!resolveMatches()) {
            phase = 'idle'; chain = 0; idleT = 0;
            if (goalsMet()) endLevel(true);
            else if (moves <= 0) endLevel(false);
            else if (!findMove()) {
              banner = { text: 'Shuffle!', life: 1 };
              let tries = 0;
              do {
                const all = board.flat() as Gem[];
                for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
                for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { board[r][c] = all[r * N + c]; all[r * N + c].y = -0.5; }
              } while ((findRuns().length || !findMove()) && ++tries < 50);
              if (tries >= 50) fillBoard();
              phase = 'fall';
            }
          }
        }
      } else if (phase === 'idle') {
        idleT += dt;
        if (idleT > 6 && !hint) hint = findMove();
      }
      for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.life -= dt; }
      for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
      for (const f of floaters) { f.y -= 30 * dt; f.life -= dt; }
      for (let i = floaters.length - 1; i >= 0; i--) if (floaters[i].life <= 0) floaters.splice(i, 1);
      for (const b of beams) b.life -= dt;
      for (let i = beams.length - 1; i >= 0; i--) if (beams[i].life <= 0) beams.splice(i, 1);
      if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
      shake = Math.max(0, shake - dt);
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (phase === 'menu') return;
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 20, (Math.random() - 0.5) * shake * 20);
      // board background
      ctx.fillStyle = 'rgba(10,6,30,.55)';
      roundRect(ox - 6, oy - 6, cell * N + 12, cell * N + 12, 14); ctx.fill();
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        ctx.fillStyle = (r + c) % 2 ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.11)';
        ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
        const iv = ice[r]?.[c];
        if (iv) {
          ctx.fillStyle = iv > 1 ? 'rgba(170,225,255,.65)' : 'rgba(190,235,255,.4)';
          roundRect(ox + c * cell + 2, oy + r * cell + 2, cell - 4, cell - 4, 6); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(ox + c * cell + cell * 0.2, oy + r * cell + cell * 0.3); ctx.lineTo(ox + c * cell + cell * 0.45, oy + r * cell + cell * 0.15);
          if (iv > 1) { ctx.moveTo(ox + c * cell + cell * 0.6, oy + r * cell + cell * 0.85); ctx.lineTo(ox + c * cell + cell * 0.85, oy + r * cell + cell * 0.65); }
          ctx.stroke();
        }
      }
      if (selected) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        roundRect(ox + selected[1] * cell + 2, oy + selected[0] * cell + 2, cell - 4, cell - 4, 8); ctx.stroke();
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(ox, oy, cell * N, cell * N); ctx.clip();
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = board[r]?.[c];
        if (!g) continue;
        let x = ox + (c + 0.5) * cell, y = oy + (r + 0.5 + g.y) * cell;
        if (phase === 'swap' || phase === 'swapback') {
          const e = swapT < 0.5 ? 2 * swapT * swapT : 1 - Math.pow(-2 * swapT + 2, 2) / 2;
          if (r === swapA[0] && c === swapA[1]) { x += (swapB[1] - c) * cell * e; y += (swapB[0] - r) * cell * e; }
          if (r === swapB[0] && c === swapB[1]) { x += (swapA[1] - c) * cell * e; y += (swapA[0] - r) * cell * e; }
        }
        if (hint && ((hint[0] === r && hint[1] === c) || (hint[2] === r && hint[3] === c))) {
          const s = Math.sin(time * 6) * 0.06 * cell;
          y += s;
        }
        drawGem(ctx, g, x, y, cell, time);
      }
      ctx.restore();
      for (const b of beams) {
        const a = Math.max(0, b.life / 0.4);
        ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
        if (b.dir === 'h') ctx.fillRect(ox, oy + (b.r + 0.5) * cell - cell * 0.2 * a, cell * N, cell * 0.4 * a);
        else if (b.dir === 'v') ctx.fillRect(ox + (b.c + 0.5) * cell - cell * 0.2 * a, oy, cell * 0.4 * a, cell * N);
        else { ctx.beginPath(); ctx.arc(ox + (b.c + 0.5) * cell, oy + (b.r + 0.5) * cell, cell * (2.2 - a), 0, Math.PI * 2); ctx.fillStyle = `rgba(255,200,90,${a * 0.6})`; ctx.fill(); }
      }
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      for (const f of floaters) {
        ctx.globalAlpha = Math.min(1, f.life * 2);
        ctx.font = `900 ${Math.round(cell * (f.text.length > 12 ? 0.34 : 0.5))}px ui-rounded, system-ui, sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = '#2a1050'; ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = '#fff6b0'; ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      if (banner) {
        const s = 1 + Math.max(0, banner.life - 0.9) * 2;
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(s, s);
        ctx.globalAlpha = Math.min(1, banner.life * 2);
        ctx.font = `900 ${Math.round(cell * 0.95)}px ui-rounded, system-ui, sans-serif`;
        ctx.lineWidth = 8; ctx.strokeStyle = '#3a0f6a'; ctx.strokeText(banner.text, 0, 0);
        const grd = ctx.createLinearGradient(0, -cell * 0.5, 0, cell * 0.3);
        grd.addColorStop(0, '#fff7a8'); grd.addColorStop(1, '#ff9a3c');
        ctx.fillStyle = grd; ctx.fillText(banner.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    function roundRect(x: number, y: number, w: number, hh: number, r: number) {
      ctx.beginPath(); ctx.roundRect(x, y, w, hh, r);
    }

    // ----- events -----
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    wrap.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const lvBtn = t.closest<HTMLElement>('[data-lv]');
      if (lvBtn) { startLevel(Number(lvBtn.dataset.lv)); return; }
      const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'mute') muteBtn.textContent = sfx.toggle() ? '🔇' : '🔊';
      else if (a === 'map') showMap();
      else if (a === 'retry') startLevel(levelIdx);
      else if (a === 'next') startLevel(levelIdx + 1);
    });
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape') { if (phase === 'menu') onExit(); else showMap(); } };
    window.addEventListener('keydown', onKey);

    resize();
    showMap();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __gg?: unknown }).__gg = { get board() { return board; }, get phase() { return phase; }, startLevel, findMove, trySwap };

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      sfx.close();
    };
  },
};

export default game;
