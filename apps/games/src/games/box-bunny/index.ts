// Box Bunny: a box-pushing puzzle (original code and art). Push every carrot crate onto a basket.
// The bunny can push one crate at a time and can't pull, so think before you hop! Undo and restart
// are always there. Beat a level in par moves (the fewest possible) for 3 carrots.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import { roundOver } from '../../hub/ocoins';
import { takeBoost } from '../../hub/boosts';
import { nameTag, together } from '../../net/together';
import { LEVELS } from './levels';

const GAME_ID = 'box-bunny';
/** What friends see of you: your level and where your bunny is. */
interface Seen { l: number; r: number; c: number; f: number }
// Advanced mode: pick one of these after every garden you solve
const CARDS: Card[] = [
  { id: 'strong', icon: '💪', name: 'Strong paws', note: 'Push two crates at once, two more times in every garden.', max: 4 },
  { id: 'hop', icon: '🦘', name: 'Big hop', note: 'Hop right over a crate, two more times in every garden.', max: 4 },
  { id: 'carrot', icon: '🥕', name: 'Sweet carrots', note: 'Golden carrots take one more move off.', max: 3 },
  { id: 'more', icon: '✨', name: 'Carrot patch', note: 'One more golden carrot in every garden.', max: 4 },
];
const SAVE_KEY = 'box-bunny-save-v1';
type Dir = [number, number];
const DIRS: Record<string, Dir> = {
  ArrowUp: [-1, 0], KeyW: [-1, 0], ArrowDown: [1, 0], KeyS: [1, 0], ArrowLeft: [0, -1], KeyA: [0, -1], ArrowRight: [0, 1], KeyD: [0, 1],
};

interface Save { best: (number | null)[] }
function loadSave(): Save { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s?.best) return s; } catch { /* new */ } return { best: [] }; }

function makeSfx() {
  let ac: AudioContext | null = null;
  let muted = localStorage.getItem('box-bunny-muted') === '1';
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
    toggle() { muted = !muted; localStorage.setItem('box-bunny-muted', muted ? '1' : '0'); return muted; },
    hop: () => tone(700, 0.06, 'sine', 0.05, 300),
    push: () => tone(140, 0.12, 'triangle', 0.12, -40),
    bump: () => tone(110, 0.08, 'square', 0.04),
    basket: () => { tone(880, 0.12, 'triangle', 0.1); tone(1320, 0.18, 'triangle', 0.08, 0, 0.08); },
    undo: () => tone(500, 0.08, 'sine', 0.05, -200),
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.1)),
    close() { void ac?.close(); },
  };
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Box Bunny';
    root.innerHTML = `<div class="bn">
      <div class="bn-top">
        <button class="bn-btn" data-a="exit" title="Back to games">←</button>
        <div class="bn-hud" hidden><b data-h="name"></b><span>Moves <b data-h="moves">0</b> <small data-h="par"></small></span></div>
        <button class="bn-btn" data-a="hop" title="Hop over the next crate (H)" hidden></button>
        <button class="bn-btn" data-a="undo" title="Undo (Z)" hidden>↶</button>
        <button class="bn-btn" data-a="restart" title="Restart (R)" hidden>⟲</button>
        <button class="bn-btn" data-a="mute" title="Sound"></button>
        <button class="bn-btn" data-a="map" title="Levels" hidden>☰</button>
      </div>
      <canvas class="bn-canvas"></canvas>
      <div class="bn-pad" hidden><button data-d="up">▲</button><button data-d="left">◀</button><button data-d="down">▼</button><button data-d="right">▶</button></div>
      <div class="bn-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.bn')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.bn-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const overlay = root.querySelector<HTMLElement>('.bn-overlay')!;
    const pad = root.querySelector<HTMLElement>('.bn-pad')!;
    const h = (k: string) => root.querySelector<HTMLElement>(`[data-h="${k}"]`)!;
    const btn = (a: string) => root.querySelector<HTMLElement>(`[data-a="${a}"]`)!;
    const sfx = makeSfx();
    btn('mute').textContent = sfx.muted ? '🔇' : '🔊';
    const save = loadSave();
    const isTouch = matchMedia('(pointer: coarse)').matches;

    let levelIdx = 0;
    let rows = 0, cols = 0;
    let walls: boolean[][] = [], goals: boolean[][] = [], outside: boolean[][] = [];
    let crates: { r: number; c: number; dr: number; dc: number; t: number }[] = [];
    let bunny = { r: 0, c: 0, fr: 0, fc: 0, t: 1, face: 1, squash: 0 };
    let moves = 0;
    let strong = 0, hops = 0, ghost = false;
    /** Advanced mode: golden carrots that take moves off your count. */
    let carrots: { r: number; c: number }[] = [];
    let history: { /** A second crate, pushed along with the first. */ crate2?: number; strong: number; hops: number; br: number; bc: number; crate: number; moves: number }[] = [];
    let state: 'menu' | 'play' | 'won' = 'menu';
    let hearts: { x: number; y: number; life: number }[] = [];
    let confetti: { x: number; y: number; vx: number; vy: number; life: number; color: string; rot: number }[] = [];

    // Friends hop around the same garden as see-through bunnies. Everybody pushes their own crates.
    let solvedHere = 0;
    const friends = together<Seen>(root, {
      game: GAME_ID, unit: ' 🥕',
      mix: (a, b, f) => (a.l === b.l ? { ...b, r: a.r + (b.r - a.r) * f, c: a.c + (b.c - a.c) * f } : b),
    });
    friends.listen<{ l: number; m: number }>('solved', (from, d) => {
      const lv = LEVELS[Number(d?.l)];
      if (!lv) return;
      friends.say(`${from.name} solved ${lv.name} in ${Number(d.m) || 0} moves! 🥕`);
      for (let i = 0; i < 20; i++) confetti.push({ x: W / 2, y: 0, vx: (Math.random() - 0.5) * 500, vy: Math.random() * 100, life: 1.4, color: from.color, rot: 0 });
    });

    // layout
    let W = 0, H = 0, dpr = 1, tile = 40, ox = 0, oy = 0;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      layout();
    };
    function layout() {
      if (!rows) return;
      tile = Math.floor(Math.min((W - 20) / cols, (H - 20) / rows, 84));
      ox = Math.round((W - tile * cols) / 2); oy = Math.round((H - tile * rows) / 2);
    }
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    function load(i: number) {
      levelIdx = i;
      friends.playing(true);
      const map = LEVELS[i].map;
      rows = map.length; cols = Math.max(...map.map((r) => r.length));
      walls = []; goals = []; outside = []; crates = [];
      for (let r = 0; r < rows; r++) {
        walls.push([]); goals.push([]); outside.push([]);
        for (let c = 0; c < cols; c++) {
          const ch = map[r][c] ?? '_';
          walls[r][c] = ch === '#';
          outside[r][c] = ch === '_';
          goals[r][c] = ch === '.' || ch === '*' || ch === '+';
          if (ch === '$' || ch === '*') crates.push({ r, c, dr: 0, dc: 0, t: 1 });
          if (ch === '@' || ch === '+') bunny = { r, c, fr: r, fc: c, t: 1, face: 1, squash: 0 };
        }
      }
      // floor that the bunny can't ever reach (outside the hedge) is drawn as grass too, so mark it
      moves = 0; history = []; hearts = []; confetti = [];
      strong = perk('strong') * 2 + (takeBoost('push') ? 2 : 0); hops = perk('hop') * 2;
      carrots = [];
      if (advanced()) {
        const free = reachable().filter((q) => !goals[q.r][q.c] && (q.r !== bunny.r || q.c !== bunny.c)).sort(() => Math.random() - 0.5);
        carrots = free.slice(0, 2 + perk('more'));
      }
      state = 'play';
      overlay.classList.remove('show');
      for (const k of ['undo', 'restart', 'map']) btn(k).hidden = false;
      h('name').parentElement!.hidden = false;
      pad.hidden = !isTouch;
      h('name').textContent = `${i + 1}. ${LEVELS[i].name}`;
      layout();
      hud();
    }

    /** Every spot the bunny can hop to right now. */
    function reachable() {
      const seen = new Set([`${bunny.r},${bunny.c}`]), list = [{ r: bunny.r, c: bunny.c }];
      for (let i = 0; i < list.length; i++) for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const r = list[i].r + dr, c = list[i].c + dc, k = `${r},${c}`;
        if (seen.has(k) || walls[r]?.[c] !== false || crateAt(r, c) >= 0) continue;
        seen.add(k); list.push({ r, c });
      }
      return list;
    }

    function hud() {
      btn('undo').classList.toggle('glow', crates.some((_, i) => stuck(i)));
      h('moves').textContent = String(moves);
      h('par').textContent = `(par ${LEVELS[levelIdx].par})${strong ? ` 💪${strong}` : ''}`;
      const canHop = modOn('ghost') || hops > 0;
      if (!canHop) ghost = false;
      btn('hop').hidden = state === 'menu' || !canHop;
      btn('hop').textContent = `🦘${modOn('ghost') ? '' : hops}`;
      btn('hop').style.outline = ghost ? '3px solid #ffd34d' : '';
    }

    const crateAt = (r: number, c: number) => crates.findIndex((k) => k.r === r && k.c === c);

    /** A crate in a corner can never come out again. */
    function stuck(i: number) {
      const { r, c } = crates[i], wall = (a: number, b: number) => walls[a]?.[b] !== false;
      return !goals[r][c] && (wall(r - 1, c) || wall(r + 1, c)) && (wall(r, c - 1) || wall(r, c + 1));
    }

    function move(d: Dir) {
      if (state !== 'play') return;
      const [dr, dc] = d;
      if (dc) bunny.face = dc;
      const was = { strong, hops };
      let nr = bunny.r + dr, nc = bunny.c + dc;
      if (walls[nr]?.[nc] !== false) { sfx.bump(); bunny.squash = 0.6; return; }
      let ci = crateAt(nr, nc);
      const wr = nr + dr, wc = nc + dc;
      if (ci >= 0 && walls[wr]?.[wc] === false && crateAt(wr, wc) < 0 && ghost && (modOn('ghost') || hops > 0)) {
        // big hop: over the crate instead of pushing it (tap the hop button or press H first)
        if (!modOn('ghost')) hops--;
        ghost = false;
        nr = wr; nc = wc; ci = -1;
      }
      if (ci >= 0) {
        const tr = nr + dr, tc = nc + dc;
        const open = (r: number, c: number) => walls[r]?.[c] === false && crateAt(r, c) < 0;
        const next = crateAt(tr, tc);
        let c2: number | undefined;
        if (!open(tr, tc)) {
          if (next >= 0 && open(tr + dr, tc + dc) && (modOn('strong') || strong > 0)) {
            // strong paws: two crates in one go
            if (!modOn('strong')) strong--;
            c2 = next;
            const k2 = crates[next];
            k2.dr = k2.r; k2.dc = k2.c; k2.t = 0;
            k2.r += dr; k2.c += dc;
            if (goals[k2.r][k2.c]) { sfx.basket(); hearts.push({ x: k2.c, y: k2.r, life: 1 }); }
          } else { sfx.bump(); bunny.squash = 0.6; return; }
        }
        history.push({ br: bunny.r, bc: bunny.c, crate: ci, crate2: c2, moves, ...was });
        const k = crates[ci];
        k.dr = k.r; k.dc = k.c; k.t = 0;
        k.r = tr; k.c = tc;
        sfx.push();
        if (goals[tr][tc]) { sfx.basket(); hearts.push({ x: tc, y: tr, life: 1 }); }
      } else {
        history.push({ br: bunny.r, bc: bunny.c, crate: -1, moves, ...was });
        sfx.hop();
      }
      bunny.fr = bunny.r; bunny.fc = bunny.c; bunny.t = 0;
      bunny.r = nr; bunny.c = nc;
      moves++;
      const got = carrots.findIndex((k) => k.r === nr && k.c === nc);
      if (got >= 0) {
        carrots.splice(got, 1);
        moves = Math.max(0, moves - 3 - perk('carrot'));
        gameEvent('coin');
        sfx.basket(); hearts.push({ x: nc, y: nr, life: 1 });
      }
      hud();
      if (crates.every((k) => goals[k.r][k.c])) win();
      else if (ci >= 0 && stuck(ci) && !(modOn('ghost') || hops > 0)) { sfx.bump(); friends.say('That crate is stuck in a corner. Tap ↶ to undo!'); }
    }

    function undo() {
      if (state !== 'play') return;
      const u = history.pop();
      if (!u) return;
      if (u.crate >= 0) {
        const k = crates[u.crate];
        const dr = bunny.r - u.br, dc = bunny.c - u.bc;
        k.dr = k.r; k.dc = k.c; k.t = 0;
        k.r -= dr; k.c -= dc;
        if (u.crate2 !== undefined) { const k2 = crates[u.crate2]; k2.dr = k2.r; k2.dc = k2.c; k2.t = 0; k2.r -= dr; k2.c -= dc; }
      }
      bunny.fr = bunny.r; bunny.fc = bunny.c; bunny.t = 0;
      bunny.r = u.br; bunny.c = u.bc;
      moves = u.moves;
      strong = u.strong; hops = u.hops;
      sfx.undo();
      hud();
    }

    function starsFor(m: number, par: number) { return m <= par ? 3 : m <= Math.ceil(par * 1.5) ? 2 : 1; }

    function win() {
      state = 'won';
      gameEvent('win');
      friends.score(++solvedHere);
      friends.send('solved', { l: levelIdx, m: moves });
      const par = LEVELS[levelIdx].par;
      const stars = starsFor(moves, par);
      const prev = save.best[levelIdx];
      if (prev == null || moves < prev) save.best[levelIdx] = moves;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ }
      const solved = save.best.filter((b) => b != null).length;
      roundOver(true);
      recordBest(GAME_ID, 'Levels solved', solved);
      recordBest(GAME_ID, 'Carrots', totalStars());
      recordStat(GAME_ID, 'Crates pushed', history.filter((x) => x.crate >= 0).length);
      sfx.win();
      for (let i = 0; i < 80; i++) confetti.push({ x: W / 2, y: H / 2, vx: (Math.random() - 0.5) * 700, vy: -Math.random() * 600 - 100, life: 2, color: ['#ff8a3c', '#3ddc84', '#ffd84a', '#ff7ad9', '#5ad1ff'][i % 5], rot: Math.random() * 6 });
      setTimeout(() => {
        if (state !== 'won') return;
        panel(`<h2>Basket full! 🥕</h2>
          <div class="bn-stars">${[1, 2, 3].map((n) => `<span class="${n <= stars ? 'on' : ''}">🥕</span>`).join('')}</div>
          <p>${moves} moves${moves <= par ? ' (par! the fewest possible)' : ` · par is ${par}`}</p>
          <div class="bn-row"><button class="bn-big alt" data-a="restart">Try for fewer</button>
          ${levelIdx < LEVELS.length - 1 ? `<button class="bn-big" data-a="next">Next level →</button>` : `<button class="bn-big" data-a="map">You did them all! 🎉</button>`}</div>`);
        offerCards('Garden solved!', CARDS);
      }, 700);
    }

    function totalStars() {
      return save.best.reduce<number>((a, b, i) => a + (b == null ? 0 : starsFor(b, LEVELS[i].par)), 0);
    }

    function panel(html: string) { overlay.innerHTML = `<div class="bn-panel">${html}</div>`; overlay.classList.add('show'); }

    function menu() {
      state = 'menu';
      friends.playing(false);
      for (const k of ['undo', 'restart', 'map', 'hop']) btn(k).hidden = true;
      h('name').parentElement!.hidden = true;
      pad.hidden = true;
      // a level unlocks once the one before it is solved; the first 3 are always open
      panel(`<h1>Box Bunny</h1>
        <p>Push every carrot crate onto a basket. You can only push, never pull! <br><kbd>←↑↓→</kbd> or swipe to hop, <kbd>Z</kbd> undo, <kbd>R</kbd> restart.</p>
        <p class="bn-total">🥕 ${totalStars()} / ${LEVELS.length * 3}</p>
        <div class="bn-levels">${LEVELS.map((L, i) => {
          const open = modOn('allopen') || i < 3 || save.best[i - 1] != null || save.best[i] != null;
          const b = save.best[i];
          return `<button data-lv="${i}" ${open ? '' : 'disabled'} title="${L.name}"><b>${open ? i + 1 : '🔒'}</b><small>${b != null ? '🥕'.repeat(starsFor(b, L.par)) : open ? L.name : ''}</small></button>`;
        }).join('')}</div>`);
    }

    // ---------- drawing ----------
    function drawCrate(x: number, y: number, s: number, onGoal: boolean) {
      const p = s * 0.1;
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.ellipse(x + s / 2, y + s * 0.9, s * 0.4, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = onGoal ? '#e0a050' : '#c98a4a';
      ctx.beginPath(); ctx.roundRect(x + p, y + p, s - p * 2, s - p * 2, s * 0.08); ctx.fill();
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = Math.max(2, s * 0.05);
      ctx.strokeRect(x + p * 1.6, y + p * 1.6, s - p * 3.2, s - p * 3.2);
      ctx.beginPath(); ctx.moveTo(x + p * 1.6, y + p * 1.6); ctx.lineTo(x + s - p * 1.6, y + s - p * 1.6); ctx.stroke();
      // carrot sticking out of the top
      ctx.save(); ctx.translate(x + s * 0.62, y + p * 1.2); ctx.rotate(0.35);
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(-s * 0.07, 0); ctx.lineTo(s * 0.07, 0); ctx.lineTo(0, s * 0.18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3ca04a'; ctx.beginPath(); ctx.ellipse(-s * 0.03, -s * 0.05, s * 0.03, s * 0.08, -0.4, 0, Math.PI * 2); ctx.ellipse(s * 0.03, -s * 0.05, s * 0.03, s * 0.08, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (onGoal) {
        ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `900 ${s * 0.32}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✓', x + s / 2, y + s * 0.55);
      }
    }

    function drawBunny(x: number, y: number, s: number, hop: number, time: number, face = bunny.face, sq = bunny.squash) {
      ctx.save();
      ctx.translate(x + s / 2, y + s * 0.88);
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.3 * (1 - hop * 0.3), s * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(0, -hop * s * 0.25);
      ctx.scale(face * (1 + sq * 0.15), 1 - sq * 0.15);
      // ears
      const wiggle = Math.sin(time * 3) * 0.08;
      for (const [ex, rot] of [[-0.1, -0.15 + wiggle], [0.1, 0.2 - wiggle]] as const) {
        ctx.save(); ctx.translate(ex * s, -s * 0.52); ctx.rotate(rot);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, -s * 0.16, s * 0.07, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffb3c8'; ctx.beginPath(); ctx.ellipse(0, -s * 0.15, s * 0.035, s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // body + head
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(-s * 0.04, -s * 0.18, s * 0.26, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 0.1, -s * 0.42, s * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-s * 0.3, -s * 0.2, s * 0.08, 0, Math.PI * 2); ctx.fill(); // tail
      ctx.strokeStyle = '#d8d0e0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(-s * 0.04, -s * 0.18, s * 0.26, s * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
      // face
      ctx.fillStyle = '#2a1a2a'; ctx.beginPath(); ctx.arc(s * 0.17, -s * 0.46, s * 0.03, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8fb0'; ctx.beginPath(); ctx.arc(s * 0.27, -s * 0.4, s * 0.025, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,140,170,.4)'; ctx.beginPath(); ctx.arc(s * 0.14, -s * 0.37, s * 0.04, 0, Math.PI * 2); ctx.fill();
      // feet
      ctx.fillStyle = '#f0e8f4';
      ctx.beginPath(); ctx.ellipse(s * 0.08, -s * 0.02, s * 0.09, s * 0.04, 0, 0, Math.PI * 2); ctx.ellipse(-s * 0.14, -s * 0.02, s * 0.09, s * 0.04, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function draw(time: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#9fe3ff'); sky.addColorStop(1, '#c8f2b0');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // drifting clouds
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 0; i < 4; i++) {
        const cx = ((time * 12 + i * 260) % (W + 200)) - 100, cy = 40 + i * 70;
        ctx.beginPath(); ctx.ellipse(cx, cy, 50, 16, 0, 0, Math.PI * 2); ctx.ellipse(cx + 30, cy - 10, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (state === 'menu' || !rows) return;
      // ground
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (outside[r][c]) continue;
        const x = ox + c * tile, y = oy + r * tile;
        if (walls[r][c]) continue;
        ctx.fillStyle = (r + c) % 2 ? '#8fd16a' : '#86c862';
        ctx.fillRect(x, y, tile, tile);
        if (goals[r][c]) {
          // woven basket
          ctx.fillStyle = '#b07a3a';
          ctx.beginPath(); ctx.ellipse(x + tile / 2, y + tile / 2, tile * 0.36, tile * 0.3, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#7a4a1a';
          ctx.beginPath(); ctx.ellipse(x + tile / 2, y + tile / 2, tile * 0.26, tile * 0.2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#d8a860'; ctx.lineWidth = 1.5;
          for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + tile / 2 + k * tile * 0.12, y + tile * 0.22); ctx.lineTo(x + tile / 2 + k * tile * 0.12, y + tile * 0.32); ctx.stroke(); }
        }
      }
      // hedges (walls)
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (!walls[r][c]) continue;
        const x = ox + c * tile, y = oy + r * tile;
        ctx.fillStyle = '#2f7a3a';
        ctx.beginPath(); ctx.roundRect(x + 1, y + 1, tile - 2, tile - 2, tile * 0.25); ctx.fill();
        ctx.fillStyle = '#3f9a4a';
        for (const [dx, dy, rr] of [[0.3, 0.3, 0.2], [0.68, 0.35, 0.18], [0.45, 0.65, 0.22], [0.75, 0.72, 0.14]]) {
          ctx.beginPath(); ctx.arc(x + dx * tile, y + dy * tile, rr * tile, 0, Math.PI * 2); ctx.fill();
        }
        if ((r * 7 + c * 3) % 5 === 0) { ctx.fillStyle = '#ff7ad9'; ctx.beginPath(); ctx.arc(x + tile * 0.7, y + tile * 0.3, tile * 0.06, 0, Math.PI * 2); ctx.fill(); }
      }
      for (const k of carrots) {
        const x = ox + (k.c + 0.5) * tile, y = oy + (k.r + 0.5) * tile + Math.sin(time * 4 + k.c) * tile * 0.05;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(0.5);
        ctx.shadowColor = '#ffe14a'; ctx.shadowBlur = tile * 0.35;
        ctx.fillStyle = '#ffc61a'; ctx.beginPath(); ctx.moveTo(-tile * 0.12, -tile * 0.14); ctx.lineTo(tile * 0.12, -tile * 0.14); ctx.lineTo(0, tile * 0.28); ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#3ca04a'; for (const a of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.ellipse(a * tile * 0.12, -tile * 0.22, tile * 0.04, tile * 0.1, a, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      // crates and bunny, drawn top to bottom so they overlap nicely
      const items: { y: number; draw: () => void }[] = [];
      for (const k of crates) {
        const e = easeOut(k.t);
        const r = k.dr + (k.r - k.dr) * e, c = k.dc + (k.c - k.dc) * e;
        items.push({ y: r, draw: () => drawCrate(ox + c * tile, oy + r * tile, tile, goals[k.r][k.c] && k.t >= 1) });
      }
      const be = easeOut(bunny.t);
      const br = bunny.fr + (bunny.r - bunny.fr) * be, bc = bunny.fc + (bunny.c - bunny.fc) * be;
      items.push({ y: br + 0.01, draw: () => drawBunny(ox + bc * tile, oy + br * tile, tile, Math.sin(Math.min(1, bunny.t) * Math.PI), time) });
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || v.l !== levelIdx) continue;
        const x = ox + v.c * tile, y = oy + v.r * tile;
        const near = Math.abs(v.c - bc) + Math.abs(v.r - br) < 0.6;
        items.push({ y: v.r, draw: () => {
          ctx.save(); ctx.globalAlpha = near ? 0.25 : 0.6;
          drawBunny(x, y, tile, 0, time, v.f, 0);
          ctx.restore();
          nameTag(ctx, o, x + tile / 2, y - tile * 0.12, Math.max(10, tile * 0.2));
        } });
      }
      items.sort((a, b) => a.y - b.y).forEach((i) => i.draw());
      // hearts over filled baskets
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const ht of hearts) {
        ctx.globalAlpha = ht.life; ctx.font = `${tile * 0.4}px sans-serif`;
        ctx.fillText('💛', ox + (ht.x + 0.5) * tile, oy + (ht.y + 0.2 - (1 - ht.life) * 0.8) * tile);
      }
      ctx.globalAlpha = 1;
      for (const p of confetti) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillStyle = p.color; ctx.fillRect(-5, -3, 10, 6); ctx.restore();
      }
    }
    const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, t), 3);

    let raf = 0, last = performance.now(), time = 0;
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
      bunny.t = Math.min(1, bunny.t + dt / 0.13);
      bunny.squash = Math.max(0, bunny.squash - dt * 4);
      for (const k of crates) k.t = Math.min(1, k.t + dt / 0.13);
      for (const ht of hearts) ht.life -= dt;
      hearts = hearts.filter((x) => x.life > 0);
      for (const p of confetti) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; p.rot += dt * 6; p.life -= dt * 0.7; }
      confetti = confetti.filter((p) => p.life > 0);
      if (queued && bunny.t >= 0.7) { const d = queued; queued = null; move(d); }
      if (state !== 'menu') {
        const e = easeOut(bunny.t);
        friends.share({ l: levelIdx, r: +(bunny.fr + (bunny.r - bunny.fr) * e).toFixed(2), c: +(bunny.fc + (bunny.c - bunny.fc) * e).toFixed(2), f: bunny.face });
      }
      draw(time);
      raf = requestAnimationFrame(frame);
    }

    // ---------- input ----------
    let queued: Dir | null = null;
    const tryMove = (d: Dir) => { if (bunny.t < 0.7) queued = d; else move(d); };
    const onKey = (e: KeyboardEvent) => {
      const d = DIRS[e.code];
      if (d) { e.preventDefault(); tryMove(d); return; }
      if (e.code === 'KeyH' && state === 'play') { ghost = !ghost; hud(); }
      else if (e.code === 'KeyZ' || e.code === 'Backspace') { e.preventDefault(); undo(); }
      else if (e.code === 'KeyR' && state === 'play') load(levelIdx);
      else if (e.code === 'Escape') { if (state === 'menu') onExit(); else menu(); }
      else if ((e.code === 'Enter' || e.code === 'Space') && state === 'won' && levelIdx < LEVELS.length - 1) load(levelIdx + 1);
    };
    window.addEventListener('keydown', onKey);
    let sx = 0, sy = 0, swiping = false;
    canvas.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; swiping = true; });
    canvas.addEventListener('pointermove', (e) => {
      if (!swiping) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) < 28) return;
      tryMove(Math.abs(dx) > Math.abs(dy) ? [0, Math.sign(dx)] : [Math.sign(dy), 0]);
      sx = e.clientX; sy = e.clientY;
    });
    const endSwipe = () => { swiping = false; };
    window.addEventListener('pointerup', endSwipe);
    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const lv = el.closest<HTMLElement>('[data-lv]');
      if (lv) { load(Number(lv.dataset.lv)); return; }
      const d = el.closest<HTMLElement>('[data-d]')?.dataset.d;
      if (d) { tryMove({ up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[d] as Dir); return; }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'exit') onExit();
      else if (a === 'mute') btn('mute').textContent = sfx.toggle() ? '🔇' : '🔊';
      else if (a === 'undo') undo();
      else if (a === 'hop') { ghost = !ghost; hud(); }
      else if (a === 'restart') load(levelIdx);
      else if (a === 'map') menu();
      else if (a === 'next') load(levelIdx + 1);
    });

    resize();
    menu();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __bn?: unknown }).__bn = { load, move, get state() { return state; }, get moves() { return moves; } };

    return () => {
      cancelAnimationFrame(raf);
      friends.close();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerup', endSwipe);
      sfx.close();
    };
  },
};

export default game;
