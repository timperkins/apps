// Waddle Road: an endless hop-across-the-lanes game (original code and art, drawn in code).
// Help a duckling waddle as far as it can: dodge cars and trains, hop across rivers on logs and lily pads,
// and grab bread crumbs to buy hats. Don't dawdle: the hawk swoops on ducks that fall behind.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { takeBoost } from '../../hub/boosts';
import { nameTag, seeded, together } from '../../net/together';

const GAME_ID = 'waddle-road';
const SAVE_KEY = 'waddle-road-save-v1';
const COLS = 11;

// Advanced mode: pick one of these every 25 rows
const CARDS: Card[] = [
  { id: 'feather', icon: '🪶', name: 'Lucky feather', note: 'Get back up one more time.', max: 3 },
  { id: 'slow', icon: '🚦', name: 'Slow traffic', note: 'Cars and trucks drive slower.', max: 4 },
  { id: 'ring', icon: '🛟', name: 'Swim ring', note: 'Falling in the water is fine, three more times.', max: 3 },
  { id: 'crumbs', icon: '🍞', name: 'Fresh bread', note: 'Every crumb is worth two more.' },
  { id: 'magnet', icon: '🧲', name: 'Crumb magnet', note: 'Crumbs near you fly to you.', max: 2 },
  { id: 'hawk', icon: '🦅', name: 'Sleepy hawk', note: 'The hawk gives you more time.', max: 3 },
];

type RowKind = 'grass' | 'road' | 'river' | 'rail';
interface Mover { x: number; len: number; color: string; pad?: boolean }
interface Row {
  kind: RowKind;
  trees: Set<number>;
  crumbs: Set<number>;
  dir: number; speed: number;
  movers: Mover[];
  gap: number; next: number; // spawn timing
  pads: boolean; // a river row of still lily pads
  train?: { x: number; warn: number; wait: number };
}

const HATS = [
  { id: 'none', name: 'Just Duck', price: 0 },
  { id: 'cap', name: 'Ball Cap', price: 25 },
  { id: 'bow', name: 'Pink Bow', price: 40 },
  { id: 'crown', name: 'Tiny Crown', price: 80 },
  { id: 'top', name: 'Top Hat', price: 120 },
  { id: 'wizard', name: 'Wizard Hat', price: 200 },
  { id: 'shades', name: 'Cool Shades', price: 300 },
];
const CAR_COLORS = ['#ff5f5f', '#4fb4ff', '#ffcf3a', '#b26bff', '#3ddc84', '#ff8a3c', '#f2f2f2'];

interface Save { best: number; crumbs: number; owned: string[]; hat: string }
function loadSave(): Save {
  try { return { best: 0, crumbs: 0, owned: ['none'], hat: 'none', ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return { best: 0, crumbs: 0, owned: ['none'], hat: 'none' }; }
}

function makeSfx() {
  let ac: AudioContext | null = null;
  let muted = localStorage.getItem('waddle-road-muted') === '1';
  const tone = (f: number, d: number, type: OscillatorType = 'sine', v = 0.1, slide = 0, delay = 0) => {
    if (muted) return;
    try {
      ac ??= new AudioContext();
      if (ac.state === 'suspended') void ac.resume();
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
    } catch { /* no audio */ }
  };
  return {
    get muted() { return muted; },
    toggle() { muted = !muted; localStorage.setItem('waddle-road-muted', muted ? '1' : '0'); return muted; },
    hop: () => tone(520 + Math.random() * 80, 0.07, 'triangle', 0.06, 200),
    quack: () => { tone(380, 0.12, 'sawtooth', 0.07, -120); tone(360, 0.14, 'sawtooth', 0.06, -140, 0.14); },
    crumb: () => { tone(1200, 0.06, 'sine', 0.08); tone(1600, 0.08, 'sine', 0.06, 0, 0.05); },
    splash: () => tone(300, 0.4, 'sine', 0.15, -250),
    honk: () => { tone(330, 0.15, 'square', 0.04); tone(415, 0.15, 'square', 0.04, 0, 0.17); },
    ding: () => tone(1500, 0.08, 'square', 0.03),
    hawk: () => tone(1800, 0.5, 'sawtooth', 0.05, -1200),
    buy: () => [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 'triangle', 0.1, 0, i * 0.08)),
    close() { void ac?.close(); },
  };
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Waddle Road';
    root.innerHTML = `<div class="wr">
      <canvas class="wr-canvas"></canvas>
      <div class="wr-top">
        <button class="wr-btn" data-a="exit" title="Back to games">←</button>
        <div class="wr-score" data-h="score"></div>
        <div class="wr-crumbs">🍞 <b data-h="crumbs">0</b></div>
        <button class="wr-btn" data-a="mute" title="Sound"></button>
      </div>
      <div class="wr-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.wr')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.wr-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const overlay = root.querySelector<HTMLElement>('.wr-overlay')!;
    const h = (k: string) => root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;
    const muteBtn = root.querySelector<HTMLElement>('[data-a="mute"]')!;
    const sfx = makeSfx();
    muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
    const save = loadSave();

    let rows: Row[] = [];
    let state: 'menu' | 'play' | 'dead' = 'menu';
    const duck = { r: 0, x: 5, fr: 0, fx: 5, t: 1, face: 0 as 0 | 1 | 2 | 3, onLog: null as Mover | null, dead: '' as '' | 'car' | 'water' | 'hawk' | 'train', deadT: 0 };
    let lucky = false, featherUsed = 0, ringUsed = 0, safe = 0, nextCard = 25;
    let maxRow = 0, camR = 0, creep = 0, runCrumbs = 0;
    let hawkMissed = false;
    let hawk: { x: number; y: number; t: number } | null = null;
    const ripples: { r: number; x: number; t: number }[] = [];
    let feathers: { x: number; y: number; vx: number; vy: number; life: number }[] = [];

    let W = 0, H = 0, dpr = 1, cell = 40, ox = 0;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      cell = Math.min(W / COLS, 64, H / 9);
      ox = (W - cell * COLS) / 2;
    };
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const baseY = () => H - cell * 2.6; // screen y of the camera row
    const rowY = (r: number) => baseY() - (r - camR) * cell;

    // ---------- world generation ----------
    // Everyone playing together crosses the same road: each row is made from the round's seed.
    let seed = 0;
    let rng: () => number = Math.random;
    interface Seen { r: number; x: number; f: number; h: string; d: number }
    const friends = together<Seen>(root, { game: GAME_ID, unit: ' 🐾', mix: (a, b, f) => ({ ...b, r: a.r + (b.r - a.r) * f, x: a.x + (b.x - a.x) * f }) });
    friends.listen('quack', (from) => { if (state === 'play') { quacks.push({ who: from.id, t: 1.2 }); sfx.quack(); } });
    let quacks: { who: number; t: number }[] = [];

    function makeRow(i: number): Row {
      rng = seeded(seed, i);
      const row: Row = { kind: 'grass', trees: new Set(), crumbs: new Set(), dir: 1, speed: 0, movers: [], gap: 0, next: 0, pads: false };
      const d = Math.min(1, i / 160); // 0 → 1 difficulty
      if (i < 4) {
        if (i === 0) for (const c of [0, 1, 9, 10]) row.trees.add(c);
        return row;
      }
      // keep the same kind in little chunks so roads come as 2-4 lane highways
      const prev = rows[i - 1];
      const roll = rng();
      let kind: RowKind;
      if (prev && prev.kind !== 'grass' && rng() < 0.55 && !(prev.kind === 'rail' && rng() < 0.6)) kind = prev.kind;
      else kind = roll < 0.34 - d * 0.1 ? 'grass' : roll < 0.68 ? 'road' : roll < 0.88 ? 'river' : 'rail';
      // a breather after at most 4 lanes of the same thing
      let run = 0;
      while (run < 5 && rows[i - 1 - run]?.kind === kind && kind !== 'grass') run++;
      if (run >= (kind === 'road' ? 4 : 3)) kind = 'grass';
      row.kind = kind;
      row.dir = rng() < 0.5 ? 1 : -1;
      if (prev && prev.kind === kind && kind !== 'grass') row.dir = -prev.dir; // alternate lane directions
      if (kind === 'grass') {
        const n = Math.floor(rng() * 4) + 1;
        for (let k = 0; k < n; k++) row.trees.add(Math.floor(rng() * COLS));
        // never wall off a whole row
        if (row.trees.size >= COLS - 1) row.trees.clear();
        if (rng() < 0.35) { const c = Math.floor(rng() * COLS); if (!row.trees.has(c)) row.crumbs.add(c); }
      } else if (kind === 'road') {
        row.speed = (1.4 + rng() * 1.6) * (1 + d * 0.9) * (advanced() ? 1.12 : 1);
        const truck = rng() < 0.3;
        row.gap = (truck ? 4.5 : 3.2) + rng() * 3 - d * 1.2;
        const len = truck ? 2.4 : 1.3;
        const color = CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)];
        for (let x = -3 + rng() * row.gap; x < COLS + 3; x += row.gap + rng() * 2) row.movers.push({ x, len, color });
        if (rng() < 0.25) { const c = Math.floor(rng() * COLS); row.crumbs.add(c); }
      } else if (kind === 'river') {
        row.pads = rng() < 0.3 && prev?.kind !== 'river';
        if (row.pads) {
          // still lily pads, at least 3, one always near the middle
          const cols = new Set<number>([4 + Math.floor(rng() * 3)]);
          while (cols.size < 4) cols.add(Math.floor(rng() * COLS));
          for (const c of cols) row.movers.push({ x: c, len: 1, color: '#3ca04a', pad: true });
        } else {
          row.speed = (0.9 + rng() * 1.2) * (1 + d * 0.5);
          const len = 2 + Math.floor(rng() * 3 - d * 1.2);
          row.gap = 1.6 + rng() * 1.5 + d;
          for (let x = -4 + rng() * 2; x < COLS + 4; x += Math.max(2, len) + row.gap) row.movers.push({ x, len: Math.max(2, len), color: '#8a5a32' });
        }
      } else {
        row.train = { x: -100, warn: 0, wait: 2 + rng() * 4 };
      }
      return row;
    }
    function ensureRows(upTo: number) { while (rows.length <= upTo) rows.push(makeRow(rows.length)); }

    function reset() {
      rows = [];
      seed = friends.seed();
      friends.playing(true);
      friends.score(0);
      ensureRows(30);
      Object.assign(duck, { r: 0, x: 5, fr: 0, fx: 5, t: 1, face: 0, onLog: null, dead: '', deadT: 0 });
      maxRow = 0; camR = 0; creep = 0; runCrumbs = 0; hawk = null; hawkMissed = false;
      featherUsed = ringUsed = safe = 0; nextCard = 25; resetPerks(); lucky = takeBoost('life'); feathers = []; ripples.length = 0;
      state = 'play';
      overlay.classList.remove('show');
      hud();
    }

    function hud() {
      h('score').textContent = state === 'menu' ? '' : String(maxRow);
      h('crumbs').textContent = String(save.crumbs);
    }

    // ---------- moving ----------
    function hop(dr: number, dc: number) {
      if (state !== 'play' || duck.dead || duck.t < 1) return;
      duck.face = dr > 0 ? 0 : dr < 0 ? 2 : dc > 0 ? 1 : 3;
      const nr = duck.r + dr;
      if (nr < 0 || nr < maxRow - 12) return;
      // round to a column when stepping onto solid ground
      let nx = duck.x + dc;
      ensureRows(nr + 30);
      const target = rows[nr];
      if (target.kind !== 'river') nx = Math.round(nx);
      if (nx < 0 || nx > COLS - 1) return;
      if (target.kind === 'grass' && target.trees.has(Math.round(nx))) return;
      duck.fr = duck.r; duck.fx = duck.x; duck.t = 0;
      duck.r = nr; duck.x = nx;
      duck.onLog = null;
      sfx.hop();
      if (nr > maxRow) {
        maxRow = nr; hud();
        gameEvent('score');
        if (maxRow >= nextCard) { nextCard += 25; offerCards(`${maxRow} rows!`, CARDS); }
      }
    }

    function eatCrumb(r: number, c: number) {
      const n = (advanced() && r % 5 === 0 ? 5 : 1) * (1 + perk('crumbs') * 2) * (modOn('rich') ? 5 : 1);
      rows[r].crumbs.delete(c); save.crumbs += n; runCrumbs += n; sfx.crumb(); hud();
      gameEvent('coin', n);
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ }
    }

    /** True when a mod, a card or a lucky feather keeps the duckling going. */
    function saved(how: 'car' | 'water' | 'hawk' | 'train') {
      if (how === 'hawk') {
        if (modOn('god') || modOn('nohawk')) return true;
        // the first swoop of a walk misses, so stopping to think once is fine
        if (!hawkMissed) {
          hawkMissed = true;
          camR = creep = duck.r - 1;
          sfx.hawk();
          for (let i = 0; i < 14; i++) feathers.push({ x: duck.x + 0.5, y: duck.r, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, life: 1.4 });
          friends.say('🦅 The hawk missed! It won\'t miss next time.');
          return true;
        }
      }
      else if (modOn('god') || safe > 0 || (how === 'water' && modOn('float'))) return true;
      if (how === 'water' && ringUsed < perk('ring') * 3) { ringUsed++; sfx.splash(); return true; }
      if (featherUsed < perk('feather')) featherUsed++; else if (lucky) lucky = false; else return false;
      safe = 2.5;
      if (how === 'hawk') camR = creep = duck.r - 1;
      sfx.buy();
      for (let i = 0; i < 14; i++) feathers.push({ x: duck.x + 0.5, y: duck.r, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, life: 1.4 });
      return true;
    }

    function landed() {
      const row = rows[duck.r];
      const c = Math.round(duck.x);
      if (row.crumbs.has(c)) {
        eatCrumb(duck.r, c);
      }
      if (row.kind === 'river') {
        const log = row.movers.find((m) => duck.x + 0.5 > m.x + 0.05 && duck.x + 0.5 < m.x + m.len - 0.05);
        if (!log) { die('water'); return; }
        duck.onLog = log;
        if (log.pad) duck.x = log.x;
        ripples.push({ r: duck.r, x: duck.x + 0.5, t: 0 });
      }
    }

    function die(how: 'car' | 'water' | 'hawk' | 'train') {
      if (duck.dead || saved(how)) return;
      duck.dead = how; duck.deadT = 0;
      if (how === 'water') { sfx.splash(); ripples.push({ r: duck.r, x: duck.x + 0.5, t: 0 }); }
      else if (how === 'hawk') sfx.hawk();
      else { sfx.quack(); for (let i = 0; i < 14; i++) feathers.push({ x: duck.x + 0.5, y: duck.r, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, life: 1.2 }); }
      setTimeout(gameOver, 1100);
    }

    function gameOver() {
      state = 'dead';
      friends.playing(false);
      const isBest = maxRow > save.best;
      save.best = Math.max(save.best, maxRow);
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ }
      recordBest(GAME_ID, 'Farthest', maxRow);
      recordStat(GAME_ID, 'Waddles', 1);
      if (runCrumbs) recordStat(GAME_ID, 'Crumbs collected', runCrumbs);
      const why = { car: 'Bonk! A car got you.', water: 'Splash! Ducklings can\'t swim this fast.', hawk: 'The hawk swooped! Keep moving.', train: 'Choo choo! Watch for the red lights.', '': '' }[duck.dead];
      overlay.innerHTML = `<div class="wr-panel">
        <h2>${maxRow}</h2><p>${why}</p>
        ${isBest ? '<p class="wr-new">🏆 New best!</p>' : `<p>Best: ${save.best}</p>`}
        <p>🍞 +${runCrumbs} crumbs</p>
        <div class="wr-row"><button class="wr-big alt" data-a="menu">Hats</button><button class="wr-big" data-a="play">Waddle again</button></div>
      </div>`;
      overlay.classList.add('show');
    }

    function menu() {
      state = 'menu';
      friends.playing(false);
      hud();
      overlay.innerHTML = `<div class="wr-panel wr-menu">
        <h1>Waddle Road</h1>
        <p>Hop as far as you can! <kbd>↑</kbd> <kbd>←</kbd> <kbd>→</kbd> <kbd>↓</kbd> or tap and swipe. Ride logs, dodge cars and trains, and don't fall behind.</p>
        <p>Best: <b>${save.best}</b> · 🍞 <b>${save.crumbs}</b></p>
        <div class="wr-hats">${HATS.map((ht) => {
          const owned = save.owned.includes(ht.id);
          return `<button data-hat="${ht.id}" class="${save.hat === ht.id ? 'on' : ''} ${owned ? '' : 'locked'}"><canvas width="64" height="64" data-preview="${ht.id}"></canvas><b>${ht.name}</b><small>${owned ? (save.hat === ht.id ? 'Wearing' : 'Wear') : `🍞 ${ht.price}`}</small></button>`;
        }).join('')}</div>
        <button class="wr-big" data-a="play">Start waddling</button>
      </div>`;
      overlay.classList.add('show');
      overlay.querySelectorAll<HTMLCanvasElement>('[data-preview]').forEach((cv) => {
        const c2 = cv.getContext('2d')!;
        drawDuck(c2, 32, 36, 44, 0, cv.dataset.preview!, 0);
      });
    }

    // ---------- update ----------
    function update(dt: number) {
      if (state !== 'play') return;
      safe = Math.max(0, safe - dt);
      const carSpeed = (modOn('sleepy') ? 0.45 : 1) * Math.pow(0.88, perk('slow'));
      // movers
      for (let i = Math.max(0, Math.floor(camR) - 4); i < Math.min(rows.length, camR + 20); i++) {
        const row = rows[i];
        if (row.kind === 'road' || (row.kind === 'river' && !row.pads)) {
          for (const m of row.movers) {
            m.x += row.dir * row.speed * dt * (row.kind === 'road' ? carSpeed : 1);
            const span = COLS + 8;
            if (row.dir > 0 && m.x > COLS + 4) m.x -= span + m.len;
            if (row.dir < 0 && m.x + m.len < -4) m.x += span + m.len;
          }
        } else if (row.kind === 'rail' && row.train) {
          const tr = row.train;
          if (tr.wait > 0) {
            tr.wait -= dt;
            if (tr.wait <= 0) { tr.warn = 1.3; if (Math.abs(i - duck.r) < 6) sfx.ding(); }
          } else if (tr.warn > 0) {
            tr.warn -= dt;
            if (tr.warn <= 0) tr.x = row.dir > 0 ? -16 : COLS + 2;
          } else {
            tr.x += row.dir * 26 * dt;
            if ((row.dir > 0 && tr.x > COLS + 2) || (row.dir < 0 && tr.x < -18)) { tr.x = -100; tr.wait = 3 + Math.random() * 5; }
          }
        }
      }
      // duck
      if (!duck.dead) {
        if (duck.t < 1) {
          duck.t = Math.min(1, duck.t + dt / 0.12);
          if (duck.t >= 1) landed();
        }
        const row = rows[duck.r];
        if (duck.t >= 1 && duck.onLog && !duck.onLog.pad && row.kind === 'river') {
          duck.x += row.dir * row.speed * dt;
          if (duck.x < -0.4 || duck.x > COLS - 0.6) { die('water'); if (!duck.dead) duck.x = Math.max(0, Math.min(COLS - 1, duck.x)); }
        }
        // collisions (check during hops too, against the row we're entering)
        const dx = duck.x + 0.5;
        if (row.kind === 'road' && duck.t > 0.5) {
          for (const m of row.movers) if (dx + 0.3 > m.x && dx - 0.3 < m.x + m.len) { die('car'); break; }
          if (!duck.dead && row.movers.some((m) => Math.abs(m.x + m.len / 2 - dx) < 3 && Math.random() < 0.002)) sfx.honk();
        }
        if (row.kind === 'rail' && row.train && row.train.x > -50 && duck.t > 0.5) {
          if (dx + 0.3 > row.train.x && dx - 0.3 < row.train.x + 16) die('train');
        }
        // camera creeps forward; ducks left behind get the hawk
        const reach = modOn('magnet') ? 3 : perk('magnet') * 1.3;
        if (reach) for (let r = Math.max(0, duck.r - 3); r <= duck.r + 3; r++) for (const c of [...rows[r].crumbs]) if (Math.hypot(r - duck.r, c - duck.x) <= reach) eatCrumb(r, c);
        const noHawk = modOn('god') || modOn('nohawk');
        creep += dt * (maxRow > 3 ? 0.18 + Math.min(0.62, maxRow / 200) : 0) * (advanced() ? 1.15 : 1) * Math.pow(0.8, perk('hawk'));
        if (noHawk) { creep = Math.min(creep, duck.r - 2); camR = Math.min(camR, duck.r); }
        const want = Math.max(duck.r - 1, camR);
        camR += (want - camR) * Math.min(1, dt * 4);
        camR = Math.max(camR, creep);
        creep = Math.max(creep, camR - 2.5); // running ahead doesn't buy endless rest
        if (duck.r < camR - 2.2) { die('hawk'); hawk = { x: duck.x + 0.5, y: duck.r + 6, t: 0 }; }
      } else duck.deadT += dt;
      if (hawk) { hawk.t += dt; hawk.y -= dt * 8; if (hawk.y < duck.r) hawk.y = duck.r; }
      for (const f of feathers) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy -= 4 * dt; f.life -= dt; }
      feathers = feathers.filter((f) => f.life > 0);
      for (const rp of ripples) rp.t += dt;
      while (ripples.length && ripples[0].t > 1) ripples.shift();
      ensureRows(Math.ceil(camR) + 30);
    }

    // ---------- drawing ----------
    function drawDuck(c: CanvasRenderingContext2D, x: number, y: number, s: number, face: number, hat: string, lift: number) {
      c.save();
      c.translate(x, y);
      c.fillStyle = 'rgba(0,0,0,.2)';
      c.beginPath(); c.ellipse(0, s * 0.28, s * 0.3 * (1 - lift * 0.4), s * 0.1, 0, 0, Math.PI * 2); c.fill();
      c.translate(0, -lift * s * 0.35);
      const flip = face === 3 ? -1 : 1;
      c.scale(flip, 1);
      // body
      c.fillStyle = '#ffd93a';
      c.beginPath(); c.ellipse(0, s * 0.08, s * 0.3, s * 0.24, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffc61a';
      c.beginPath(); c.ellipse(-s * 0.08, s * 0.1, s * 0.14, s * 0.1, -0.3, 0, Math.PI * 2); c.fill(); // wing
      // head
      const hx = face === 1 || face === 3 ? s * 0.12 : 0, hy = face === 2 ? -s * 0.1 : -s * 0.18;
      c.fillStyle = '#ffe14a';
      c.beginPath(); c.arc(hx, hy, s * 0.19, 0, Math.PI * 2); c.fill();
      if (face !== 2) {
        // beak and eyes
        c.fillStyle = '#ff8a1a';
        if (face === 0) { c.beginPath(); c.ellipse(hx, hy + s * 0.08, s * 0.09, s * 0.05, 0, 0, Math.PI * 2); c.fill(); }
        else { c.beginPath(); c.moveTo(hx + s * 0.16, hy); c.lineTo(hx + s * 0.3, hy + s * 0.03); c.lineTo(hx + s * 0.16, hy + s * 0.07); c.closePath(); c.fill(); }
        c.fillStyle = '#2a1a10';
        if (face === 0) { c.beginPath(); c.arc(hx - s * 0.07, hy - s * 0.03, s * 0.03, 0, Math.PI * 2); c.arc(hx + s * 0.07, hy - s * 0.03, s * 0.03, 0, Math.PI * 2); c.fill(); }
        else { c.beginPath(); c.arc(hx + s * 0.08, hy - s * 0.04, s * 0.03, 0, Math.PI * 2); c.fill(); }
      }
      // hat
      const ty = hy - s * 0.16;
      if (hat === 'cap') { c.fillStyle = '#ff4d4d'; c.beginPath(); c.arc(hx, ty + s * 0.04, s * 0.13, Math.PI, 0); c.fill(); c.fillRect(hx, ty + s * 0.02, s * 0.2, s * 0.04); }
      else if (hat === 'bow') { c.fillStyle = '#ff7ad9'; c.beginPath(); c.moveTo(hx, ty + s * 0.03); c.lineTo(hx - s * 0.12, ty - s * 0.05); c.lineTo(hx - s * 0.12, ty + s * 0.1); c.closePath(); c.moveTo(hx, ty + s * 0.03); c.lineTo(hx + s * 0.12, ty - s * 0.05); c.lineTo(hx + s * 0.12, ty + s * 0.1); c.closePath(); c.fill(); c.beginPath(); c.arc(hx, ty + s * 0.03, s * 0.035, 0, Math.PI * 2); c.fill(); }
      else if (hat === 'crown') { c.fillStyle = '#ffcf3a'; c.strokeStyle = '#b8860b'; c.lineWidth = 1; c.beginPath(); c.moveTo(hx - s * 0.11, ty + s * 0.05); c.lineTo(hx - s * 0.11, ty - s * 0.06); c.lineTo(hx - s * 0.05, ty); c.lineTo(hx, ty - s * 0.09); c.lineTo(hx + s * 0.05, ty); c.lineTo(hx + s * 0.11, ty - s * 0.06); c.lineTo(hx + s * 0.11, ty + s * 0.05); c.closePath(); c.fill(); c.stroke(); }
      else if (hat === 'top') { c.fillStyle = '#222'; c.fillRect(hx - s * 0.15, ty + s * 0.02, s * 0.3, s * 0.04); c.fillRect(hx - s * 0.09, ty - s * 0.16, s * 0.18, s * 0.19); c.fillStyle = '#ff4d4d'; c.fillRect(hx - s * 0.09, ty - s * 0.02, s * 0.18, s * 0.03); }
      else if (hat === 'wizard') { c.fillStyle = '#5a3fd0'; c.beginPath(); c.moveTo(hx - s * 0.15, ty + s * 0.05); c.lineTo(hx + s * 0.15, ty + s * 0.05); c.lineTo(hx + s * 0.04, ty - s * 0.28); c.closePath(); c.fill(); c.fillStyle = '#ffe16a'; c.beginPath(); c.arc(hx, ty - s * 0.06, s * 0.025, 0, Math.PI * 2); c.arc(hx + s * 0.05, ty - s * 0.15, s * 0.02, 0, Math.PI * 2); c.fill(); }
      else if (hat === 'shades' && face !== 2) { c.fillStyle = '#111'; const ey = hy - s * 0.04; if (face === 0) { c.fillRect(hx - s * 0.13, ey - s * 0.035, s * 0.11, s * 0.07); c.fillRect(hx + s * 0.02, ey - s * 0.035, s * 0.11, s * 0.07); c.fillRect(hx - s * 0.03, ey - s * 0.02, s * 0.06, s * 0.02); } else c.fillRect(hx + s * 0.02, ey - s * 0.035, s * 0.13, s * 0.07); }
      c.restore();
    }

    function draw(time: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#6cc04a'; ctx.fillRect(0, 0, W, H);
      const first = Math.floor(camR - (H - baseY()) / cell) - 1;
      const last = Math.ceil(camR + baseY() / cell) + 1;
      ensureRows(last + 2);
      for (let i = last; i >= Math.max(0, first); i--) {
        const row = rows[i];
        const y = rowY(i);
        if (row.kind === 'grass') {
          ctx.fillStyle = i % 2 ? '#7fcf55' : '#74c64c'; ctx.fillRect(0, y, W, cell);
        } else if (row.kind === 'road') {
          ctx.fillStyle = '#4a4a58'; ctx.fillRect(0, y, W, cell);
          if (rows[i + 1]?.kind === 'road') { ctx.fillStyle = 'rgba(255,255,255,.5)'; for (let x = ox; x < W; x += cell) ctx.fillRect(x + cell * 0.2, y - 1, cell * 0.5, 2); }
        } else if (row.kind === 'river') {
          ctx.fillStyle = '#3fa9ff'; ctx.fillRect(0, y, W, cell);
          ctx.fillStyle = 'rgba(255,255,255,.18)';
          for (let x = ((time * 20 * (row.dir || 1)) % 40) - 40 + (i * 13) % 40; x < W; x += 40) ctx.fillRect(x, y + cell * 0.45, 14, 2);
        } else {
          ctx.fillStyle = '#8a7a6a'; ctx.fillRect(0, y, W, cell);
          ctx.fillStyle = '#6a4a2a'; for (let x = 0; x < W; x += cell * 0.45) ctx.fillRect(x, y + cell * 0.12, cell * 0.18, cell * 0.76);
          ctx.fillStyle = '#c8ccd4'; ctx.fillRect(0, y + cell * 0.28, W, cell * 0.08); ctx.fillRect(0, y + cell * 0.64, W, cell * 0.08);
        }
      }
      // darken outside the play columns
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, ox, H); ctx.fillRect(ox + COLS * cell, 0, W, H);
      // things on rows, back to front
      for (let i = last; i >= Math.max(0, first); i--) {
        const row = rows[i];
        const y = rowY(i);
        if (row.kind === 'grass') {
          for (const c of row.trees) {
            const x = ox + c * cell;
            ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x + cell / 2, y + cell * 0.8, cell * 0.36, cell * 0.12, 0, 0, Math.PI * 2); ctx.fill();
            if ((c + i) % 3 === 0) { // bush
              ctx.fillStyle = '#2f8a3a'; ctx.beginPath(); ctx.arc(x + cell * 0.35, y + cell * 0.55, cell * 0.25, 0, Math.PI * 2); ctx.arc(x + cell * 0.65, y + cell * 0.55, cell * 0.25, 0, Math.PI * 2); ctx.arc(x + cell * 0.5, y + cell * 0.38, cell * 0.25, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#ff5f7a'; ctx.beginPath(); ctx.arc(x + cell * 0.4, y + cell * 0.4, cell * 0.05, 0, Math.PI * 2); ctx.arc(x + cell * 0.62, y + cell * 0.55, cell * 0.05, 0, Math.PI * 2); ctx.fill();
            } else { // tree
              ctx.fillStyle = '#7a4a22'; ctx.fillRect(x + cell * 0.42, y + cell * 0.45, cell * 0.16, cell * 0.35);
              ctx.fillStyle = '#2a7a34'; ctx.beginPath(); ctx.arc(x + cell / 2, y + cell * 0.3, cell * 0.38, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = '#3f9a44'; ctx.beginPath(); ctx.arc(x + cell * 0.4, y + cell * 0.2, cell * 0.2, 0, Math.PI * 2); ctx.fill();
            }
          }
        } else if (row.kind === 'road') {
          for (const m of row.movers) {
            const x = ox + m.x * cell, w = m.len * cell;
            ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.roundRect(x + 3, y + cell * 0.2, w, cell * 0.7, 8); ctx.fill();
            ctx.fillStyle = m.color; ctx.beginPath(); ctx.roundRect(x, y + cell * 0.12, w, cell * 0.68, cell * 0.16); ctx.fill();
            ctx.fillStyle = 'rgba(180,230,255,.9)';
            const front = row.dir > 0 ? x + w - cell * 0.45 : x + cell * 0.15;
            ctx.beginPath(); ctx.roundRect(front, y + cell * 0.2, cell * 0.3, cell * 0.52, 4); ctx.fill();
            if (m.len > 2) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(row.dir > 0 ? x + cell * 0.15 : x + cell * 0.6, y + cell * 0.2, w - cell * 0.75, cell * 0.52); }
            ctx.fillStyle = '#fff6a0'; const hx = row.dir > 0 ? x + w - 4 : x; ctx.fillRect(hx, y + cell * 0.18, 4, cell * 0.12); ctx.fillRect(hx, y + cell * 0.62, 4, cell * 0.12);
          }
        } else if (row.kind === 'river') {
          for (const m of row.movers) {
            const x = ox + m.x * cell, w = m.len * cell;
            if (m.pad) {
              const rot = (m.x * 1.7 + i) % (Math.PI * 2);
              ctx.fillStyle = '#3ca04a'; ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.4, rot + 0.12, rot + Math.PI * 2 - 0.12); ctx.lineTo(x + cell / 2, y + cell / 2); ctx.fill();
              ctx.strokeStyle = '#2f8a3a'; ctx.lineWidth = 1.5;
              for (let k = 1; k < 5; k++) { const a = rot + (k * Math.PI * 2) / 5; ctx.beginPath(); ctx.moveTo(x + cell / 2, y + cell / 2); ctx.lineTo(x + cell / 2 + Math.cos(a) * cell * 0.3, y + cell / 2 + Math.sin(a) * cell * 0.3); ctx.stroke(); }
              ctx.fillStyle = '#ff9ad0'; ctx.beginPath(); ctx.arc(x + cell * 0.65, y + cell * 0.35, cell * 0.07, 0, Math.PI * 2); ctx.fill();
            } else {
              ctx.fillStyle = '#6a4220'; ctx.beginPath(); ctx.roundRect(x, y + cell * 0.14, w, cell * 0.72, cell * 0.3); ctx.fill();
              ctx.fillStyle = '#9a6a3a'; ctx.beginPath(); ctx.roundRect(x + 3, y + cell * 0.18, w - 6, cell * 0.5, cell * 0.25); ctx.fill();
              ctx.strokeStyle = '#6a4220'; ctx.lineWidth = 2;
              for (let k = 1; k < m.len; k++) { ctx.beginPath(); ctx.moveTo(x + k * cell, y + cell * 0.25); ctx.lineTo(x + k * cell - 6, y + cell * 0.6); ctx.stroke(); }
            }
          }
        } else if (row.train) {
          const tr = row.train;
          // warning lights at both edges
          const on = tr.warn > 0 && Math.floor(time * 8) % 2 === 0;
          for (const lx of [ox - cell * 0.4, ox + COLS * cell + cell * 0.1]) {
            ctx.fillStyle = '#333'; ctx.fillRect(lx + cell * 0.12, y - cell * 0.2, cell * 0.06, cell * 0.9);
            ctx.fillStyle = on ? '#ff3030' : '#5a1a1a'; ctx.beginPath(); ctx.arc(lx + cell * 0.15, y - cell * 0.2, cell * 0.14, 0, Math.PI * 2); ctx.fill();
          }
          if (tr.x > -50) {
            for (let k = 0; k < 4; k++) {
              const x = ox + (tr.x + k * 4) * cell;
              ctx.fillStyle = k === (row.dir > 0 ? 3 : 0) ? '#d03a3a' : '#3a6ad0';
              ctx.beginPath(); ctx.roundRect(x + 2, y + cell * 0.06, cell * 3.8, cell * 0.8, 6); ctx.fill();
              ctx.fillStyle = 'rgba(200,240,255,.85)';
              for (let wv = 0; wv < 3; wv++) ctx.fillRect(x + cell * (0.4 + wv * 1.15), y + cell * 0.2, cell * 0.7, cell * 0.3);
            }
          }
        }
        // crumbs
        for (const c of row.crumbs) {
          const x = ox + (c + 0.5) * cell, yy = y + cell / 2 + Math.sin(time * 4 + c) * 3;
          const golden = advanced() && i % 5 === 0; // worth five
          if (golden) { ctx.fillStyle = 'rgba(255,225,74,.4)'; ctx.beginPath(); ctx.arc(x, yy, cell * (0.3 + Math.sin(time * 6) * 0.04), 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = golden ? '#ffc61a' : '#e8b060'; ctx.beginPath(); ctx.ellipse(x, yy, cell * 0.17, cell * 0.12, 0.3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f8dca0'; ctx.beginPath(); ctx.ellipse(x - 2, yy - 2, cell * 0.1, cell * 0.06, 0.3, 0, Math.PI * 2); ctx.fill();
        }
        // ripples
        for (const rp of ripples) if (rp.r === i) {
          ctx.strokeStyle = `rgba(255,255,255,${1 - rp.t})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(ox + rp.x * cell, y + cell / 2, cell * (0.2 + rp.t * 0.5), cell * (0.1 + rp.t * 0.2), 0, 0, Math.PI * 2); ctx.stroke();
        }
        // the duck, drawn with its row so things in front cover it
        const dRow = duck.t < 1 ? (duck.t < 0.5 ? duck.fr : duck.r) : duck.r;
        if (i === dRow && state !== 'menu') {
          const e = duck.t;
          const r = duck.fr + (duck.r - duck.fr) * e, xx = duck.fx + (duck.x - duck.fx) * e;
          const sx = ox + (xx + 0.5) * cell, sy = rowY(r) + cell * 0.5;
          if (duck.dead === 'water') {
            if (duck.deadT < 0.4) drawDuck(ctx, sx, sy + duck.deadT * cell, cell, duck.face, save.hat, 0);
          } else if (duck.dead === 'car' || duck.dead === 'train') {
            ctx.save(); ctx.translate(sx, sy); ctx.scale(1.3, 0.35); drawDuck(ctx, 0, 0, cell, 0, save.hat, 0); ctx.restore();
          } else if (duck.dead === 'hawk' && hawk && hawk.y <= duck.r + 0.1) {
            // carried away
          } else {
            if (safe > 0 || modOn('god')) { ctx.fillStyle = `rgba(160,240,255,${0.3 + Math.sin(time * 9) * 0.1})`; ctx.beginPath(); ctx.arc(sx, sy, cell * 0.5, 0, Math.PI * 2); ctx.fill(); }
            drawDuck(ctx, sx, sy, cell, duck.face, save.hat, Math.sin(e * Math.PI));
          }
        }
      }
      // friends on the same road, and arrows for the ones off the screen
      if (state !== 'menu') {
        for (const o of friends.others()) {
          const v = o.view;
          if (!v) continue;
          const sx = ox + (v.x + 0.5) * cell, sy = rowY(v.r) + cell * 0.5;
          if (sy < 60) nameTag(ctx, { name: `▲ ${o.name} ${Math.round(v.r)}`, color: o.color }, Math.max(60, Math.min(W - 60, sx)), 84, 13);
          else if (sy > H) nameTag(ctx, { name: `▼ ${o.name} ${Math.round(v.r)}`, color: o.color }, Math.max(60, Math.min(W - 60, sx)), H - 10, 13);
          else {
            // their logs float by at other times than yours, so a friend on a river brings a piece of log along
            if (!v.d && rows[Math.round(v.r)]?.kind === 'river') { ctx.fillStyle = '#9a6a3a'; ctx.beginPath(); ctx.roundRect(sx - cell * 0.5, sy - cell * 0.3, cell, cell * 0.66, cell * 0.25); ctx.fill(); }
            ctx.globalAlpha = 0.85;
            if (v.d) { ctx.save(); ctx.translate(sx, sy); ctx.scale(1.3, 0.35); drawDuck(ctx, 0, 0, cell, 0, v.h, 0); ctx.restore(); }
            else drawDuck(ctx, sx, sy, cell, v.f, v.h, Math.sin((v.r - Math.floor(v.r)) * Math.PI));
            ctx.globalAlpha = 1;
            const q = quacks.find((k) => k.who === o.id);
            nameTag(ctx, { name: q ? `${o.name}: QUACK!` : o.name, color: o.color }, sx, sy - cell * 0.62 - (o.id % 4) * 12, q ? 15 : 12);
          }
        }
      }
      // feathers
      ctx.fillStyle = '#fff6c0';
      for (const f of feathers) {
        ctx.globalAlpha = Math.min(1, f.life);
        ctx.beginPath(); ctx.ellipse(ox + f.x * cell, rowY(f.y) + cell / 2, 5, 2.5, f.life * 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // hawk
      if (hawk) {
        const hx = ox + hawk.x * cell, hy = rowY(hawk.y) + cell * 0.3 - (hawk.y <= duck.r ? hawk.t * 200 - 150 : 0);
        ctx.save(); ctx.translate(hx, hy);
        const flap = Math.sin(hawk.t * 20) * 0.4;
        ctx.fillStyle = '#6a4a2a';
        ctx.beginPath(); ctx.ellipse(0, 0, cell * 0.25, cell * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(flap); ctx.beginPath(); ctx.ellipse(cell * 0.6, 0, cell * 0.6, cell * 0.16, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
        ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.arc(0, -cell * 0.35, cell * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffcf3a'; ctx.beginPath(); ctx.moveTo(-cell * 0.05, -cell * 0.45); ctx.lineTo(cell * 0.05, -cell * 0.45); ctx.lineTo(0, -cell * 0.58); ctx.fill();
        if (hawk.y <= duck.r + 0.1) drawDuck(ctx, 0, cell * 0.45, cell * 0.8, 0, save.hat, 0);
        ctx.restore();
      }
      // shadow warning when the hawk is near
      if (state === 'play' && !duck.dead && duck.r < camR - 1) {
        ctx.fillStyle = `rgba(0,0,0,${0.15 + Math.sin(time * 10) * 0.08})`;
        ctx.fillRect(0, H - cell * 1.2, W, cell * 1.2);
      }
    }

    let raf = 0, last = performance.now(), time = 0;
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
      update(dt);
      quacks = quacks.filter((q) => (q.t -= dt) > 0);
      if (state === 'play') {
        const e = duck.t;
        friends.score(maxRow);
        friends.share({ r: +(duck.fr + (duck.r - duck.fr) * e).toFixed(2), x: +(duck.fx + (duck.x - duck.fx) * e).toFixed(2), f: duck.face, h: save.hat, d: duck.dead ? 1 : 0 });
      }
      draw(time);
      raf = requestAnimationFrame(frame);
    }

    // ---------- input ----------
    const onKey = (e: KeyboardEvent) => {
      const m: Record<string, [number, number]> = { ArrowUp: [1, 0], KeyW: [1, 0], Space: [1, 0], ArrowDown: [-1, 0], KeyS: [-1, 0], ArrowLeft: [0, -1], KeyA: [0, -1], ArrowRight: [0, 1], KeyD: [0, 1] };
      const d = m[e.code];
      if (d) {
        e.preventDefault();
        if (state === 'play') hop(d[0], d[1]);
        else if (e.code === 'Space' && overlay.classList.contains('show')) reset();
        return;
      }
      if (e.code === 'KeyQ' && state === 'play' && !e.repeat) { sfx.quack(); friends.send('quack'); }
      if (e.code === 'Escape') { if (state === 'menu') onExit(); else menu(); }
    };
    window.addEventListener('keydown', onKey);
    let sx = 0, sy = 0, down = false;
    canvas.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; down = true; });
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) < 20) hop(1, 0);
      else if (Math.abs(dx) > Math.abs(dy)) hop(0, Math.sign(dx));
      else hop(-Math.sign(dy), 0);
    };
    window.addEventListener('pointerup', onUp);
    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const hatBtn = el.closest<HTMLElement>('[data-hat]');
      if (hatBtn) {
        const ht = HATS.find((x) => x.id === hatBtn.dataset.hat)!;
        if (!save.owned.includes(ht.id)) {
          if (save.crumbs < ht.price) { hatBtn.classList.add('shake'); setTimeout(() => hatBtn.classList.remove('shake'), 400); return; }
          save.crumbs -= ht.price; save.owned.push(ht.id); sfx.buy();
          recordStat(GAME_ID, 'Hats bought');
        }
        save.hat = ht.id;
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ }
        menu();
        return;
      }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'mute') muteBtn.textContent = sfx.toggle() ? '🔇' : '🔊';
      else if (a === 'play') reset();
      else if (a === 'menu') menu();
    });

    resize();
    rows = []; ensureRows(30);
    menu();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __wr?: unknown }).__wr = { hop, reset, friends, get duck() { return duck; }, get rows() { return rows; }, get state() { return state; } };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerup', onUp);
      sfx.close();
      friends.close();
    };
  },
};

export default game;
