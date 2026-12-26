// Puttpocalypse: 18 holes of total mini golf chaos across three crazy worlds.
// Drag back from anywhere and let go to putt. Portals, bumpers, windmills, sliding
// blocks, boost pads, black holes, lava and a cup that won't sit still.
import './style.css';
import type { GameModule } from '../types';
import { isMuted, play, setMuted, unlockAudio, type Sound } from './audio';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { BACKWARDS, HOLES as FORWARDS, WORLDS, worldOf, type World } from './holes';
import {
  CUP_R,
  H,
  PORTAL_R,
  R,
  TUNE,
  W,
  createSim,
  inPoly,
  inZone,
  cupAt,
  moverAt,
  portalEnds,
  shoot,
  spinAngle,
  step,
  type HoleDef,
  type Pt,
  type Sim,
  type Zone,
} from './physics';

const ID = 'puttpocalypse';
const BACK_KEY = 'puttpocalypse-backwards';
const MAX_STROKES = 10;
const DT = 1 / 120;
const PULL_MAX = 130; // world units of drag for a full-power putt
const PORTAL_COLORS = ['#38b6ff', '#ff8a1f', '#c86bff', '#5dff8a'];

type Phase = 'title' | 'aim' | 'roll' | 'sunk' | 'card' | 'done';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dot' | 'ring' | 'confetti' | 'spark';
  rot: number;
}
interface Pop {
  text: string;
  x: number;
  y: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

/** What friends see of your ball: which hole, where, how many strokes, and 1 once it is in the cup. */
interface Seen { h: number; x: number; y: number; s: number; k: number }

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const CONFETTI = ['#ff3b5c', '#ffd23a', '#38b6ff', '#5dff8a', '#c86bff', '#ff8a1f', '#ffffff'];

function readJSON<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

export function resultName(strokes: number, par: number): { text: string; color: string } {
  if (strokes === 1) return { text: 'HOLE IN ONE!!', color: '#ffd23a' };
  const d = strokes - par;
  if (d <= -3) return { text: 'ALBATROSS!', color: '#ff6bf0' };
  if (d === -2) return { text: 'EAGLE!', color: '#5ff0ff' };
  if (d === -1) return { text: 'BIRDIE!', color: '#5dff8a' };
  if (d === 0) return { text: 'PAR', color: '#ffffff' };
  if (d === 1) return { text: 'Bogey', color: '#ffb37a' };
  if (d === 2) return { text: 'Double Bogey', color: '#ff8a7a' };
  return { text: `+${d}`, color: '#ff6b6b' };
}

/** Advanced mode's power cards. */
const CARDS: Card[] = [
  { id: 'cup', icon: '🕳️', name: 'Bigger cup', note: 'Every cup is a quarter wider.', max: 4 },
  { id: 'pull', icon: '🧲', name: 'Cup magnet', note: 'The cup pulls your ball in from farther away.', max: 3 },
  { id: 'splash', icon: '🛟', name: 'Life ring', note: 'One more splash on every hole costs you nothing.', max: 3 },
  { id: 'soft', icon: '🧤', name: 'Soft cup', note: 'The cup catches balls that are 30% faster.', max: 4 },
  { id: 'line', icon: '🔭', name: 'Golf glasses', note: 'See farther along your ball’s path.', max: 3 },
  { id: 'star', icon: '⭐', name: 'Star catcher', note: 'Grab gold stars from farther away.', max: 3 },
];

const PAR_TOTAL = FORWARDS.reduce((a, h) => a + h.par, 0);
const fmtVsPar = (n: number) => (n === 0 ? 'E' : n > 0 ? `+${n}` : `${n}`);

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="pp">
      <canvas class="pp-canvas"></canvas>
      <div class="pp-hud" hidden>
        <div class="pp-hole"></div>
        <div class="pp-strokes"></div>
      </div>
      <div class="pp-top">
        <button data-b="mute" title="Sound"></button>
        <button data-b="exit" title="Back to games">✕</button>
      </div>
      <div class="pp-banner" hidden></div>
      <div class="pp-hint" hidden>Drag back from anywhere, then let go to putt!</div>
      <div class="pp-overlay"></div>
    </div>`;
    const wrap = root.querySelector<HTMLElement>('.pp')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.pp-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const hud = root.querySelector<HTMLElement>('.pp-hud')!;
    const holeEl = root.querySelector<HTMLElement>('.pp-hole')!;
    const strokesEl = root.querySelector<HTMLElement>('.pp-strokes')!;
    const banner = root.querySelector<HTMLElement>('.pp-banner')!;
    const hint = root.querySelector<HTMLElement>('.pp-hint')!;
    const overlay = root.querySelector<HTMLElement>('.pp-overlay')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;

    let phase: Phase = 'title';
    /** The backwards course: the same 18 holes flipped, with its own best round and its own saved round. */
    let back = localStorage.getItem(BACK_KEY) === '1';
    let HOLES = back ? BACKWARDS : FORWARDS;
    const saveKey = () => `puttpocalypse-save${back ? '-back' : ''}`;
    const bestKey = () => `puttpocalypse-best${back ? '-back' : ''}`;
    /** The hole's number for friends: the backwards ones come after the first 18. */
    const netHole = () => holeIdx + (back ? 18 : 0);
    let holeIdx = 0;
    let strokes = 0;
    let scores: number[] = [];
    let sim: Sim = createSim(HOLES[0]);
    let sunkT = 0;
    let rollT = 0;
    let clock = 0;
    let shake = 0;
    let flash = 0;
    let flashColor = '#fff';
    let bumperHit: number[] = [];
    let portalHit: number[] = [];
    let spinHit: number[] = [];
    let trail: Pt[] = [];
    const bits: Bit[] = [];
    const pops: Pop[] = [];
    let drag: { id: number; sx: number; sy: number; x: number; y: number } | null = null;
    let shotsEver = Number(readJSON<number>('puttpocalypse-shots', 0)) || 0;
    let stopped = false;
    // Advanced mode: gold stars to collect and a gopher to bonk
    let stars3: { x: number; y: number; got: boolean }[] = [];
    let gopher: { x: number; y: number; up: number; hit: boolean } | null = null;
    let splashes = 0;
    let bonus = false; // got a stroke back on this hole, so a 1 isn't a real hole in one
    const strokeBack = () => { bonus = true; strokes = Math.max(1, strokes - 1); };

    function tune() {
      TUNE.cup = (modOn('bigcup') ? 2.2 : 1) * (1 + 0.25 * perk('cup'));
      TUNE.pull = (modOn('magnet') ? 95 : 0) + 22 * perk('pull');
      TUNE.sink = (modOn('magnet') || modOn('bigcup') ? 1.8 : 1) * (1 + 0.3 * perk('soft'));
      TUNE.power = modOn('mega') ? 1.6 : 1;
      TUNE.ghost = modOn('ghost');
    }
    /** A free spot on the grass of this hole. */
    function freeSpot(far: number): Pt | null {
      const def = HOLES[holeIdx];
      for (let k = 0; k < 200; k++) {
        const x = rand(20, W - 20), y = rand(20, H - 20);
        const ok = (px: number, py: number) => inPoly(def.bounds, px, py) && !(def.walls ?? []).some((w) => inPoly(w, px, py)) && !(def.hazard ?? []).some((z) => inZone(z, px, py));
        if (![[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]].every(([a, b]) => ok(x + a, y + b))) continue;
        if (Math.hypot(x - def.tee[0], y - def.tee[1]) < far || Math.hypot(x - def.cup[0], y - def.cup[1]) < 40) continue;
        if (stars3.some((s) => Math.hypot(s.x - x, s.y - y) < 60)) continue;
        return [x, y];
      }
      return null;
    }

    const showMute = () => (muteBtn.textContent = isMuted() ? '🔇' : '🔊');
    showMute();

    // background stars (in 0..1 screen space)
    const stars = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: rand(0.4, 1.6),
      tw: rand(0, Math.PI * 2),
    }));

    // ---------- canvas size and the world-to-screen mapping ----------
    let dpr = 1;
    let scale = 1;
    let ox = 0;
    let oy = 0;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const top = 58 * dpr;
      const bottom = 8 * dpr;
      scale = Math.min(canvas.width / (W - 30), (canvas.height - top - bottom) / (H - 50));
      ox = (canvas.width - W * scale) / 2;
      oy = top + (canvas.height - top - bottom - H * scale) / 2;
    }
    resize();
    addEventListener('resize', resize);
    const toWorld = (cx: number, cy: number): Pt => {
      const r = canvas.getBoundingClientRect();
      return [((cx - r.left) * dpr - ox) / scale, ((cy - r.top) * dpr - oy) / scale];
    };

    // ---------- effects ----------
    function burst(x: number, y: number, n: number, colors: readonly string[], speed: number, kind: Bit['kind'] = 'dot', size = 3) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(speed * 0.3, speed);
        const max = rand(0.4, 0.9) * (kind === 'confetti' ? 2.6 : 1);
        bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, size: rand(size * 0.6, size * 1.3), color: pick(colors), kind, rot: rand(0, 6) });
      }
    }
    function ring(x: number, y: number, color: string, size = 30) {
      bits.push({ x, y, vx: 0, vy: 0, life: 0.45, max: 0.45, size, color, kind: 'ring', rot: 0 });
    }
    function pop(text: string, x: number, y: number, color = '#fff', size = 22, max = 1.2) {
      pops.push({ text, x, y, life: max, max, color, size });
    }
    function sfx(s: Sound, v = 1) {
      play(s, v);
    }

    // ---------- holes ----------
    function hudText() {
      const def = HOLES[holeIdx];
      const total = scores.reduce((a, b) => a + b, 0);
      const parSoFar = HOLES.slice(0, scores.length).reduce((a, h) => a + h.par, 0);
      holeEl.innerHTML = `<b>HOLE ${holeIdx + 1}</b><span>/18</span> · Par ${def.par}`;
      strokesEl.innerHTML = `Strokes <b>${strokes}</b> · Total <b>${fmtVsPar(total - parSoFar)}</b>${stars3.length ? ` · ${stars3.map((s) => (s.got ? '⭐' : '☆')).join('')}` : ''}`;
    }

    // Friends putt on the same holes at the same time. A rolling ball knocks a friend's resting ball away.
    let shoved = false; // a friend knocked your ball, so a splash now is free
    let bonkCd = 0;
    const friends = together<Seen>(root, {
      game: ID, unit: ' ⛳',
      mix: (a, b, f) => (a.h !== b.h || Math.hypot(b.x - a.x, b.y - a.y) > 90 ? b : { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    friends.listen<{ h: number; x: number; y: number }>('bonk', (from, d) => {
      if (!d || d.h !== netHole() || phase !== 'aim' || !sim.rest || strokes < 1) return;
      const v = Math.hypot(Number(d.x) || 0, Number(d.y) || 0) || 1, cap = Math.min(1, 260 / v);
      sim.lastX = sim.x; sim.lastY = sim.y;
      sim.vx = (Number(d.x) || 0) * cap; sim.vy = (Number(d.y) || 0) * cap; sim.rest = false;
      shoved = true;
      drag = null;
      sfx('wall', 0.6);
      pop(`BONK! ${from.name}`, sim.x, sim.y - 16, from.color, 16, 1);
    });
    friends.listen<{ h: number; n: number }>('sank', (from, d) => {
      const n = Number(d?.n) || 0;
      if (d && d.h >= 0 && d.h < 36) friends.say(n === 1 ? `🏌️ HOLE IN ONE for ${from.name} on hole ${(d.h % 18) + 1}!` : `${from.name} finished hole ${(d.h % 18) + 1} in ${n}`);
    });
    function meetFriends(dt: number) {
      bonkCd -= dt;
      const v = Math.hypot(sim.vx, sim.vy);
      if (phase !== 'roll' || v < 40 || bonkCd > 0) return;
      for (const o of friends.others()) {
        const b = o.view;
        if (!b || b.h !== netHole() || b.k || b.s < 1) continue;
        const dx = b.x - sim.x, dy = b.y - sim.y, d = Math.hypot(dx, dy) || 1;
        const into = (sim.vx * dx + sim.vy * dy) / d;
        if (d > R * 2.2 || into <= 0) continue;
        bonkCd = 0.4;
        friends.send('bonk', { h: netHole(), x: Math.round((dx / d) * into), y: Math.round((dy / d) * into) });
        sim.vx -= (dx / d) * into; sim.vy -= (dy / d) * into;
        sfx('wall', 0.6);
        pop('BONK!', sim.x, sim.y - 16, '#ffd23a', 16, 0.7);
      }
    }
    function drawFriends() {
      if (phase === 'title') return;
      for (const o of friends.others()) {
        const b = o.view;
        if (!b || b.h !== netHole() || b.k) continue;
        ctx.globalAlpha = b.s < 1 ? 0.35 : 0.9;
        ctx.fillStyle = o.color; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.globalAlpha = 1;
        if (b.s >= 1) nameTag(ctx, o, b.x, b.y - R - 5, 11);
      }
    }

    function startHole(i: number) {
      friends.playing(true);
      friends.score(scores.filter((s) => s !== undefined).length);
      shoved = false;
      holeIdx = i;
      strokes = 0;
      sim = createSim(HOLES[i]);
      bumperHit = (HOLES[i].bumpers ?? []).map(() => 0);
      portalHit = portalEnds(HOLES[i]).map(() => 0);
      spinHit = (HOLES[i].spinners ?? []).map(() => 0);
      trail = [];
      sunkT = 0;
      bits.length = 0;
      pops.length = 0;
      phase = 'aim';
      overlay.innerHTML = '';
      overlay.className = 'pp-overlay';
      hud.hidden = false;
      hint.hidden = shotsEver > 2;
      splashes = 0;
      bonus = false;
      stars3 = [];
      gopher = null;
      if (advanced()) for (let k = 0; k < 3; k++) { const p = freeSpot(70); if (p) stars3.push({ x: p[0], y: p[1], got: false }); }
      hudText();
      const def = HOLES[i];
      const w = worldOf(i);
      const newWorld = i % 6 === 0;
      banner.innerHTML = `${newWorld ? `<div class="pp-world">WORLD ${i / 6 + 1}: ${w.name.toUpperCase()}</div>` : ''}
        <div class="pp-bnum">HOLE ${i + 1}</div>
        <div class="pp-bname">${def.name}</div>
        <div class="pp-bpar">PAR ${def.par}</div>`;
      banner.hidden = false;
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
    }

    function newRound() {
      resetPerks();
      scores = [];
      writeJSON(saveKey(), { scores });
      startHole(0);
    }

    function finishHole(n: number) {
      scores[holeIdx] = n;
      friends.score(scores.filter((s) => s !== undefined).length);
      friends.send('sank', { h: netHole(), n });
      writeJSON(saveKey(), { scores });
      if (n === 1 && !bonus) recordStat(ID, 'Holes in one');
      if (n <= HOLES[holeIdx].par) gameEvent('win');
      phase = 'card';
      showCard();
      if (holeIdx % 2 === 1 && holeIdx < HOLES.length - 1) offerCards(`${holeIdx + 1} holes done!`, CARDS);
    }

    // ---------- overlays ----------
    function scorecard(highlight: number) {
      const cells = HOLES.map((h, i) => {
        const s = scores[i];
        const cls = s === undefined ? '' : s === 1 ? 'ace' : s < h.par ? 'under' : s === h.par ? 'even' : 'over';
        return `<div class="pp-cell ${cls} ${i === highlight ? 'now' : ''}"><i>${i + 1}</i><b>${s ?? '·'}</b><small>${h.par}</small></div>`;
      }).join('');
      return `<div class="pp-card">${cells}</div>`;
    }

    function showTitle() {
      phase = 'title';
      friends.playing(false);
      hud.hidden = true;
      hint.hidden = true;
      banner.hidden = true;
      const save = readJSON<{ scores: number[] } | null>(saveKey(), null);
      const canResume = save && save.scores.length > 0 && save.scores.length < HOLES.length;
      const best = readJSON<number | null>(bestKey(), null);
      overlay.className = 'pp-overlay dim';
      overlay.innerHTML = `
        <div class="pp-panel pp-title">
          <div class="pp-logo"><span>PUTT</span><span>POCALYPSE</span></div>
          <p class="pp-sub">18 holes of total mini golf chaos!</p>
          <div class="pp-worlds">${WORLDS.map((w, i) => `<span style="--c:${w.flag}">${i + 1}. ${w.name}</span>`).join('')}</div>
          <div class="pp-courses"><button data-b="front" class="${back ? '' : 'on'}">Normal</button><button data-b="back" class="${back ? 'on' : ''}">🔄 Backwards</button></div>
          ${back ? '<p class="pp-how">Every hole is flipped, and everything that moves is faster!</p>' : ''}
          ${canResume ? `<button class="pp-btn big" data-b="resume">▶ Continue (hole ${save!.scores.length + 1})</button>` : ''}
          <button class="pp-btn ${canResume ? '' : 'big'}" data-b="new">${canResume ? 'New round' : '▶ Play'}</button>
          <p class="pp-best">${best ? `Best round: <b>${best}</b> strokes (${fmtVsPar(best - PAR_TOTAL)})` : 'Par for the course is ' + PAR_TOTAL}</p>
          <p class="pp-how">Drag back and let go to putt. Bumpers bounce, portals teleport, and the ${'<b>water, lava and space holes</b>'} cost you a stroke!</p>
        </div>`;
      // show hole 1 behind the title
      sim = createSim(HOLES[0]);
      holeIdx = 0;
      bumperHit = (HOLES[0].bumpers ?? []).map(() => 0);
      portalHit = [];
      spinHit = [];
    }

    function showCard() {
      const def = HOLES[holeIdx];
      const n = scores[holeIdx];
      const r = resultName(n, def.par);
      const last = holeIdx === HOLES.length - 1;
      overlay.className = 'pp-overlay';
      overlay.innerHTML = `
        <div class="pp-panel pp-result">
          <div class="pp-rname" style="color:${r.color}">${r.text}</div>
          <div class="pp-rinfo">Hole ${holeIdx + 1} · ${def.name}<br><b>${n}</b> stroke${n === 1 ? '' : 's'} (par ${def.par})</div>
          ${scorecard(holeIdx)}
          <button class="pp-btn big" data-b="next">${last ? '🏆 Final score' : 'Next hole ▶'}</button>
        </div>`;
    }

    function showDone() {
      phase = 'done';
      friends.playing(false);
      hud.hidden = true;
      hint.hidden = true;
      const total = scores.reduce((a, b) => a + b, 0);
      const aces = scores.filter((s) => s === 1).length;
      const prev = readJSON<number | null>(bestKey(), null);
      const newBest = prev === null || total < prev;
      if (newBest) writeJSON(bestKey(), total);
      writeJSON(saveKey(), null);
      recordStat(ID, 'Rounds played');
      recordBest(ID, 'Most holes in one in a round', aces);
      recordBest(ID, 'Best round (strokes under par)', PAR_TOTAL - total);
      const vs = total - PAR_TOTAL;
      const msg = vs <= -10 ? 'GOLF LEGEND!' : vs <= 0 ? 'AMAZING!' : vs <= 10 ? 'Nice round!' : 'You survived!';
      overlay.className = 'pp-overlay dim';
      overlay.innerHTML = `
        <div class="pp-panel pp-result">
          <div class="pp-rname" style="color:#ffd23a">${msg}</div>
          <div class="pp-rinfo">You finished all 18 holes in <b>${total}</b> strokes (${fmtVsPar(vs)})<br>
          ${aces ? `⛳ ${aces} hole${aces === 1 ? '' : 's'} in one! ` : ''}${newBest ? '🏆 New best round!' : `Best: ${prev}`}</div>
          ${scorecard(-1)}
          <button class="pp-btn big" data-b="again">Play again</button>
          <button class="pp-btn" data-b="exit">Back to games</button>
        </div>`;
      sfx('cheer');
      for (let i = 0; i < 6; i++) setTimeout(() => !stopped && burst(rand(60, 300), rand(100, 400), 40, CONFETTI, 420, 'confetti', 5), i * 250);
    }

    overlay.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (!b) return;
      unlockAudio();
      sfx('click');
      if (b === 'front' || b === 'back') {
        back = b === 'back';
        HOLES = back ? BACKWARDS : FORWARDS;
        try { localStorage.setItem(BACK_KEY, back ? '1' : '0'); } catch { /* full */ }
        showTitle();
      } else if (b === 'new' || b === 'again') newRound();
      else if (b === 'resume') {
        scores = readJSON<{ scores: number[] }>(saveKey(), { scores: [] }).scores;
        startHole(scores.length);
      } else if (b === 'next') {
        if (holeIdx === HOLES.length - 1) showDone();
        else startHole(holeIdx + 1);
      } else if (b === 'exit') onExit();
    });
    root.querySelector('.pp-top')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (b === 'mute') {
        setMuted(!isMuted());
        showMute();
      } else if (b === 'exit') onExit();
    });

    // ---------- aiming ----------
    function aimInfo() {
      if (!drag) return null;
      const [sx, sy] = toWorld(drag.sx, drag.sy);
      const [x, y] = toWorld(drag.x, drag.y);
      const px = sx - x;
      const py = sy - y;
      const len = Math.hypot(px, py);
      return { angle: Math.atan2(py, px), power: Math.min(1, len / PULL_MAX), len };
    }

    canvas.addEventListener('pointerdown', (e) => {
      unlockAudio();
      // One-tap brakes: tap while the ball rolls to stop it
      if (phase === 'roll' && modOn('brakes') && !sim.rest && rollT > 0.15) { sim.vx = sim.vy = 0; pop('SCREECH!', sim.x, sim.y - 14, '#ffd23a', 15, 0.7); }
      if (phase !== 'aim' || drag || !sim.rest) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    const release = (e: PointerEvent, cancel: boolean) => {
      if (!drag || e.pointerId !== drag.id) return;
      const a = aimInfo();
      drag = null;
      if (cancel || !a || a.power < 0.05 || phase !== 'aim' || !sim.rest) return;
      shoved = false;
      shoot(sim, a.angle, a.power);
      strokes++;
      shotsEver++;
      writeJSON('puttpocalypse-shots', shotsEver);
      hint.hidden = true;
      rollT = 0;
      phase = 'roll';
      hudText();
      sfx('putt', 0.4 + a.power * 0.6);
      burst(sim.x, sim.y, 8, ['#ffffff', '#d8ffd0'], 90, 'dot', 2);
      if (advanced() && Math.random() < 0.6) { const p = freeSpot(50); if (p) gopher = { x: p[0], y: p[1], up: 0, hit: false }; }
    };
    canvas.addEventListener('pointerup', (e) => release(e, false));
    canvas.addEventListener('pointercancel', (e) => release(e, true));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        drag = null;
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted(!isMuted());
        showMute();
      }
    };
    addEventListener('keydown', onKey);

    // ---------- simulation events ----------
    function handleEvents() {
      const w = worldOf(holeIdx);
      for (const ev of sim.events) {
        switch (ev.type) {
          case 'wall':
            sfx('wall', ev.power / 700);
            if (ev.power > 250) burst(ev.x, ev.y, 5, [w.wallHi, '#fff'], 120, 'spark', 2);
            if (ev.power > 500) shake = Math.max(shake, 3);
            break;
          case 'spin':
            sfx('spin', ev.power / 500);
            spinHit[ev.i] = 1;
            burst(ev.x, ev.y, 8, ['#fff', '#ffd23a'], 180, 'spark', 2);
            shake = Math.max(shake, 4);
            break;
          case 'bumper':
            sfx('bumper');
            bumperHit[ev.i] = 1;
            ring(ev.x, ev.y, '#ff6bd0', 26);
            burst(ev.x, ev.y, 10, ['#ff6bd0', '#ffd23a', '#fff'], 220, 'spark', 2.5);
            shake = Math.max(shake, 5);
            if (Math.random() < 0.35) pop(pick(['BOING!', 'BONK!', 'POW!', 'ZAP!']), ev.x, ev.y - 16, '#ffd23a', 16, 0.7);
            break;
          case 'portal': {
            portalHit[ev.i] = 1;
            const col = PORTAL_COLORS[Math.floor(ev.i / 2) % PORTAL_COLORS.length];
            ring(ev.x, ev.y, col, 34);
            burst(ev.x, ev.y, 14, [col, '#fff'], 160, 'spark', 2.5);
            if (ev.power) sfx('portal');
            trail = [];
            break;
          }
          case 'boost':
            sfx('boost');
            burst(ev.x, ev.y, 10, ['#5dff8a', '#fff'], 140, 'spark', 2);
            break;
          case 'hazard': {
            const kind = w.hazard;
            sfx(kind);
            const cols = kind === 'water' ? ['#7fd6ff', '#ffffff', '#3a8fff'] : kind === 'lava' ? ['#ff7a1a', '#ffd23a', '#ff3b1a', '#444'] : ['#c86bff', '#ffffff', '#5ff0ff'];
            burst(ev.x, ev.y, 26, cols, 200, 'dot', 3.5);
            ring(ev.x, ev.y, cols[0], 40);
            pop(modOn('god') || shoved || splashes < perk('splash') ? `${w.hazardName} Free!` : `${w.hazardName} +1`, ev.x, ev.y - 10, cols[0], 20, 1.4);
            if (!modOn('god') && !shoved && ++splashes > perk('splash')) strokes++;
            shake = 6;
            trail = [];
            hudText();
            break;
          }
          case 'out':
            pop('Oops!', ev.x, ev.y - 10, '#fff', 18);
            trail = [];
            break;
          case 'lip':
            sfx('lip');
            pop('Too fast!', ev.x, ev.y - 14, '#ffb37a', 15, 0.8);
            break;
          case 'sink': {
            const n = strokes;
            const def = HOLES[holeIdx];
            const r = resultName(n, def.par);
            const ace = n === 1;
            sfx(ace ? 'ace' : 'sink');
            sunkT = 0.0001;
            phase = 'sunk';
            burst(ev.x, ev.y, ace ? 120 : n <= def.par ? 60 : 24, CONFETTI, ace ? 520 : 320, 'confetti', 4.5);
            ring(ev.x, ev.y, '#fff', 40);
            pop(r.text, W / 2, H / 2 - 40, r.color, ace ? 46 : 36, 2);
            if (ace) {
              flash = 1;
              flashColor = '#fff6c0';
              shake = 12;
              for (let i = 1; i <= 4; i++) setTimeout(() => !stopped && burst(rand(60, 300), rand(120, 520), 40, CONFETTI, 400, 'confetti', 5), i * 220);
            }
            setTimeout(() => {
              if (!stopped && phase === 'sunk') finishHole(n);
            }, ace ? 2200 : 1500);
            break;
          }
        }
      }
      sim.events.length = 0;
    }

    // ---------- update ----------
    let acc = 0;
    /** Advanced mode: stars and the gopher. Three stars or a bonked gopher take a stroke off. */
    function treats() {
      for (const s of stars3) {
        if (s.got || Math.hypot(s.x - sim.x, s.y - sim.y) > 15 + 9 * perk('star')) continue;
        s.got = true;
        sfx('boost');
        gameEvent('coin');
        burst(s.x, s.y, 16, ['#ffd23a', '#fff6c0'], 200, 'spark', 2.5);
        if (stars3.every((q) => q.got)) { strokeBack(); pop('3 stars! −1 stroke', s.x, s.y - 18, '#ffd23a', 20, 1.6); }
        hudText();
      }
      if (gopher && !gopher.hit && gopher.up > 0.3 && Math.hypot(gopher.x - sim.x, gopher.y - sim.y) < 18) {
        gopher.hit = true;
        strokeBack();
        sfx('bumper');
        gameEvent('ko');
        pop('GOPHER BONK! −1', gopher.x, gopher.y - 18, '#5dff8a', 20, 1.6);
        burst(gopher.x, gopher.y, 20, ['#a8703a', '#ffd23a', '#fff'], 240, 'spark', 3);
        hudText();
      }
    }
    function update(dt: number) {
      clock += dt;
      tune();
      if (gopher) {
        gopher.up += (gopher.hit || phase !== 'roll' ? -3 : 3) * dt;
        gopher.up = Math.min(1, gopher.up);
        if (gopher.up < 0) gopher = null;
      }
      acc += dt;
      while (acc >= DT) {
        acc -= DT;
        step(sim, DT);
        if (phase === 'roll') treats();
        if (phase === 'title') sim.events.length = 0;
        else handleEvents();
      }
      if (phase === 'roll') {
        rollT += dt;
        if (!sim.rest) {
          const last = trail[trail.length - 1];
          if (!last || Math.hypot(last[0] - sim.x, last[1] - sim.y) > 3) trail.push([sim.x, sim.y]);
          if (trail.length > 18) trail.shift();
        }
        if (rollT > 25 && !sim.sunk) {
          sim.vx = sim.vy = 0;
          sim.rest = true;
        }
        if (sim.rest && !sim.sunk && rollT > 0.1) {
          trail = [];
          if (strokes >= MAX_STROKES) {
            pop('Out of strokes!', sim.x, sim.y - 16, '#ff8a7a', 18, 1.5);
            phase = 'sunk';
            setTimeout(() => !stopped && finishHole(MAX_STROKES), 1200);
          } else {
            phase = 'aim';
          }
        }
      } else if (phase === 'aim' && !sim.rest) {
        // something (a slider or a windmill) knocked the resting ball: let it roll
        phase = 'roll';
        rollT = 0;
      }
      if (sunkT > 0) sunkT += dt;
      shake = Math.max(0, shake - dt * 30);
      flash = Math.max(0, flash - dt * 1.8);
      for (let i = 0; i < bumperHit.length; i++) bumperHit[i] = Math.max(0, bumperHit[i] - dt * 4);
      for (let i = 0; i < portalHit.length; i++) portalHit[i] = Math.max(0, portalHit[i] - dt * 3);
      for (let i = 0; i < spinHit.length; i++) spinHit[i] = Math.max(0, spinHit[i] - dt * 4);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt;
        if (b.life <= 0) {
          bits.splice(i, 1);
          continue;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const drag2 = b.kind === 'confetti' ? 1.8 : 3;
        b.vx *= Math.exp(-drag2 * dt);
        b.vy *= Math.exp(-drag2 * dt);
        if (b.kind === 'confetti') b.vy += 160 * dt;
        b.rot += dt * 8;
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        pops[i].life -= dt;
        pops[i].y -= dt * 18;
        if (pops[i].life <= 0) pops.splice(i, 1);
      }
    }

    // ---------- drawing ----------
    function path(p: Pt[]) {
      ctx.beginPath();
      p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    }
    function zonePath(z: Zone) {
      ctx.beginPath();
      if ('r' in z) ctx.arc(z.cx, z.cy, z.r, 0, Math.PI * 2);
      else ctx.rect(z.x, z.y, z.w, z.h);
    }

    function drawSky(w: World) {
      const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
      g.addColorStop(0, w.sky[0]);
      g.addColorStop(1, w.sky[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const s of stars) {
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(clock * 2 + s.tw);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(s.x * canvas.width, s.y * canvas.height, s.r * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // a big planet in the corner
      const pr = Math.min(canvas.width, canvas.height) * 0.22;
      const px = canvas.width * 0.92;
      const py = canvas.height * 0.88;
      const pg = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
      pg.addColorStop(0, w.wallHi);
      pg.addColorStop(1, w.sky[1]);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawHazard(z: Zone, w: World) {
      ctx.save();
      zonePath(z);
      ctx.clip();
      if (w.hazard === 'water') {
        ctx.fillStyle = '#2a7fe0';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.lineWidth = 2;
        for (let y = -20; y < H; y += 14) {
          ctx.beginPath();
          for (let x = 0; x <= W; x += 8) {
            const yy = y + Math.sin(x * 0.08 + clock * 2.5 + y) * 3;
            if (x) ctx.lineTo(x, yy);
            else ctx.moveTo(x, yy);
          }
          ctx.stroke();
        }
      } else if (w.hazard === 'lava') {
        ctx.fillStyle = '#e8400f';
        ctx.fill();
        for (let i = 0; i < 18; i++) {
          const bx = (i * 73.3) % W;
          const by = (i * 131.7) % H;
          const r = 6 + 5 * Math.sin(clock * 2 + i);
          const gg = ctx.createRadialGradient(bx, by, 0, bx, by, 30);
          gg.addColorStop(0, 'rgba(255,220,60,.9)');
          gg.addColorStop(1, 'rgba(255,120,20,0)');
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(bx, by, 30, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,240,150,.6)';
          ctx.beginPath();
          ctx.arc(bx + Math.sin(clock + i) * 6, by, Math.max(1, r * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#020108';
        ctx.fill();
        const cx = 'r' in z ? z.cx : z.x + z.w / 2;
        const cy = 'r' in z ? z.cy : z.y + z.h / 2;
        ctx.translate(cx, cy);
        ctx.rotate(clock * 1.5);
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = ['#c86bff', '#5ff0ff', '#ff6bd0'][i];
          ctx.globalAlpha = 0.6;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let a = 0; a < 9; a += 0.2) {
            const rr = a * 3.5;
            const x = Math.cos(a + (i * Math.PI * 2) / 3) * rr;
            const y = Math.sin(a + (i * Math.PI * 2) / 3) * rr;
            if (a) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      ctx.save();
      zonePath(z);
      ctx.strokeStyle = w.hazard === 'lava' ? '#ffb02a' : w.hazard === 'water' ? '#bfe9ff' : '#8a5cff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    function drawCourse(def: HoleDef, w: World) {
      // drop shadow
      ctx.save();
      ctx.translate(0, 8);
      path(def.bounds);
      ctx.fillStyle = 'rgba(0,0,0,.4)';
      ctx.fill();
      ctx.restore();

      // turf with stripes
      ctx.save();
      path(def.bounds);
      ctx.clip();
      ctx.fillStyle = w.turf[0];
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = w.turf[1];
      for (let y = 0; y < H; y += 40) ctx.fillRect(0, y, W, 20);

      for (const z of def.sand ?? []) {
        zonePath(z);
        ctx.fillStyle = '#e8cf8a';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(160,120,60,.35)';
        for (let i = 0; i < 60; i++) ctx.fillRect(((i * 37.1) % W) + 0, (i * 53.7) % H, 2, 2);
        for (let i = 0; i < 400; i++) {
          const x = (i * 17.3) % W;
          const y = (i * 29.9) % H;
          ctx.fillRect(x, y, 1.5, 1.5);
        }
        ctx.restore();
      }
      for (const z of def.ice ?? []) {
        zonePath(z);
        ctx.fillStyle = 'rgba(210,245,255,.75)';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,.7)';
        ctx.lineWidth = 3;
        const off = (clock * 20) % 80;
        for (let x = -H; x < W + H; x += 80) {
          ctx.beginPath();
          ctx.moveTo(x + off, 0);
          ctx.lineTo(x + off - H, H);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const b of def.boosts ?? []) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = 'rgba(20,40,30,.55)';
        ctx.fill();
        ctx.clip();
        ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
        ctx.rotate((b.dir * Math.PI) / 180);
        const span = Math.max(b.w, b.h);
        const off = (clock * 60) % 22;
        ctx.strokeStyle = '#5dff8a';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        for (let x = -span; x < span; x += 22) {
          const a = 0.35 + 0.65 * ((x + span) / (2 * span));
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.moveTo(x + off - 6, -9);
          ctx.lineTo(x + off + 3, 0);
          ctx.lineTo(x + off - 6, 9);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const wl of def.wells ?? []) {
        const pull = wl.strength > 0;
        ctx.strokeStyle = pull ? '#c86bff' : '#ff6b6b';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) {
          let f = (clock * 0.5 + i / 4) % 1;
          if (pull) f = 1 - f;
          ctx.globalAlpha = Math.sin(f * Math.PI) * 0.55;
          ctx.beginPath();
          ctx.arc(wl.x, wl.y, f * wl.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      for (const z of def.hazard ?? []) drawHazard(z, w);

      // the cup and flag
      const [cx, cy] = cupAt(def, sim.t);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, CUP_R * TUNE.cup + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d0a10';
      ctx.beginPath();
      ctx.arc(cx, cy, CUP_R * TUNE.cup, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // walls round the outside
      path(def.bounds);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = w.wall;
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.strokeStyle = w.wallHi;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (const wall of def.walls ?? []) {
        ctx.save();
        ctx.translate(0, 4);
        path(wall);
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.fill();
        ctx.restore();
        path(wall);
        ctx.fillStyle = w.wall;
        ctx.fill();
        ctx.strokeStyle = w.wallHi;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // portals
      const ends = portalEnds(def);
      ends.forEach(([px, py], i) => {
        const col = PORTAL_COLORS[Math.floor(i / 2) % PORTAL_COLORS.length];
        const hit = portalHit[i] ?? 0;
        const g = ctx.createRadialGradient(px, py, 0, px, py, PORTAL_R + 6);
        g.addColorStop(0, '#000');
        g.addColorStop(0.6, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, PORTAL_R + 6 + hit * 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(clock * (i % 2 ? -3 : 3));
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(0, 0, PORTAL_R - 2, (k * Math.PI * 2) / 3, (k * Math.PI * 2) / 3 + 1.2);
          ctx.stroke();
        }
        ctx.restore();
      });

      // bumpers
      (def.bumpers ?? []).forEach((b, i) => {
        const hit = bumperHit[i] ?? 0;
        const r = b.r * (1 + hit * 0.25);
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.beginPath();
        ctx.arc(b.x, b.y + 4, b.r, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, r * 0.1, b.x, b.y, r);
        g.addColorStop(0, hit > 0.1 ? '#fff' : '#ff9ad8');
        g.addColorStop(1, '#d81b7a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hit > 0.1 ? '#ffd23a' : '#ffe0f2';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#ffd23a';
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      });

      // sliding blocks
      for (const m of def.movers ?? []) {
        const p = moverAt(m, sim.t);
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(p.x, p.y + 4, m.w, m.h);
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y, m.w, m.h);
        ctx.fillStyle = '#ffd23a';
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = '#222';
        for (let x = -m.h; x < m.w + m.h; x += 14) {
          ctx.beginPath();
          ctx.moveTo(p.x + x, p.y + m.h);
          ctx.lineTo(p.x + x + 7, p.y + m.h);
          ctx.lineTo(p.x + x + 7 + m.h, p.y);
          ctx.lineTo(p.x + x + m.h, p.y);
          ctx.fill();
        }
        ctx.restore();
        ctx.strokeStyle = '#3a2a00';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, m.w, m.h);
      }

      // spinners (windmill arms)
      (def.spinners ?? []).forEach((sp, si) => {
        const a0 = spinAngle(sp, sim.t);
        const hit = spinHit[si] ?? 0;
        ctx.lineCap = 'round';
        for (let k = 0; k < sp.arms; k++) {
          const a = a0 + (k * Math.PI * 2) / sp.arms;
          const bx = sp.x + Math.cos(a) * sp.len;
          const by = sp.y + Math.sin(a) * sp.len;
          ctx.strokeStyle = 'rgba(0,0,0,.35)';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y + 4);
          ctx.lineTo(bx, by + 4);
          ctx.stroke();
          ctx.strokeStyle = hit > 0.1 ? '#fff' : '#e8eef5';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.strokeStyle = k % 2 ? '#38b6ff' : '#ff3b5c';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sp.x + Math.cos(a) * 10, sp.y + Math.sin(a) * 10);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffd23a';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7a5a00';
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      // flag on top of everything on the course (it waves)
      ctx.strokeStyle = '#eee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 34);
      ctx.stroke();
      ctx.fillStyle = w.flag;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 34);
      for (let i = 0; i <= 6; i++) {
        const x = cx + i * 3.4;
        ctx.lineTo(x, cy - 34 + Math.sin(clock * 6 - i * 0.8) * 1.6 * (i / 6));
      }
      for (let i = 6; i >= 0; i--) {
        const x = cx + i * 3.4;
        ctx.lineTo(x, cy - 22 + Math.sin(clock * 6 - i * 0.8) * 1.6 * (i / 6));
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawTreats() {
      for (const s of stars3) {
        if (s.got) continue;
        const y = s.y + Math.sin(clock * 3 + s.x) * 2, k = 9 + Math.sin(clock * 5 + s.y);
        ctx.fillStyle = 'rgba(255, 220, 90, .25)';
        ctx.beginPath(); ctx.arc(s.x, y, k + 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? k * 0.45 : k;
          ctx.lineTo(s.x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffd23a'; ctx.fill();
        ctx.strokeStyle = '#a86a00'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      if (gopher) {
        const { x, y } = gopher, up = Math.max(0, gopher.up);
        ctx.fillStyle = '#3a2412';
        ctx.beginPath(); ctx.ellipse(x, y + 8, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.beginPath(); ctx.rect(x - 20, y - 40, 40, 48); ctx.clip();
        ctx.translate(x, y + 24 * (1 - up));
        ctx.fillStyle = '#a8703a'; ctx.strokeStyle = '#4a2c12'; ctx.lineWidth = 1.5;
        for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 7, -12, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.beginPath(); ctx.roundRect(-10, -13, 20, 26, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e8c49a'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(-2.5, 1, 5, 4);
        ctx.fillStyle = '#1a1010';
        for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 4, -6, 1.7, 0, Math.PI * 2); ctx.fill(); }
        ctx.beginPath(); ctx.arc(0, -2, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    function drawBall() {
      if (sim.sunk && sunkT > 0.35) return;
      const shrink = sim.sunk ? Math.max(0, 1 - sunkT / 0.35) : 1;
      // trail
      for (let i = 0; i < trail.length; i++) {
        const f = (i + 1) / trail.length;
        ctx.fillStyle = `rgba(255,255,255,${f * 0.35})`;
        ctx.beginPath();
        ctx.arc(trail[i][0], trail[i][1], R * f * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath();
      ctx.ellipse(sim.x + 2, sim.y + 4, R * shrink, R * 0.7 * shrink, 0, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(sim.x - 2.5, sim.y - 2.5, 1, sim.x, sim.y, R * shrink);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, '#c9d2dc');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sim.x, sim.y, R * shrink, 0, Math.PI * 2);
      ctx.fill();
      // a glow ring when it's your turn
      if (phase === 'aim' && sim.rest && !drag) {
        ctx.strokeStyle = `rgba(255,255,255,${0.4 + 0.3 * Math.sin(clock * 5)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sim.x, sim.y, R + 5 + Math.sin(clock * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawAim() {
      const a = aimInfo();
      if (!a || phase !== 'aim') return;
      const p = a.power;
      const col = `hsl(${120 - 120 * p}, 95%, 55%)`;
      const dx = Math.cos(a.angle);
      const dy = Math.sin(a.angle);
      // rubber band behind the ball
      const back = Math.min(a.len, PULL_MAX) * 0.6;
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sim.x, sim.y);
      ctx.lineTo(sim.x - dx * back, sim.y - dy * back);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath();
      ctx.arc(sim.x - dx * back, sim.y - dy * back, 4, 0, Math.PI * 2);
      ctx.fill();
      // dotted aim line
      const len = 30 + p * 170;
      ctx.fillStyle = col;
      for (let d = R + 6; d < len; d += 9) {
        const f = 1 - d / (len + 20);
        ctx.globalAlpha = 0.35 + 0.65 * f;
        ctx.beginPath();
        ctx.arc(sim.x + dx * d, sim.y + dy * d, 2.6 * f + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Aim assist and Golf glasses: roll a pretend ball to show where the real one will go
      const ahead = modOn('aim') ? 4 : 0.5 * perk('line');
      if (ahead) {
        const ghost: Sim = { ...sim, events: [] };
        shoot(ghost, a.angle, p);
        ctx.fillStyle = '#fff';
        for (let i = 1; i <= ahead * 120 && !ghost.rest; i++) {
          step(ghost, DT);
          ghost.events.length = 0;
          if (i % 6) continue;
          ctx.globalAlpha = 0.75 * (1 - i / (ahead * 130));
          ctx.beginPath(); ctx.arc(ghost.x, ghost.y, 2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // arrow head
      const hx = sim.x + dx * len;
      const hy = sim.y + dy * len;
      ctx.beginPath();
      ctx.moveTo(hx + dx * 10, hy + dy * 10);
      ctx.lineTo(hx - dy * 7, hy + dx * 7);
      ctx.lineTo(hx + dy * 7, hy - dx * 7);
      ctx.closePath();
      ctx.fill();
      // power ring round the ball
      ctx.strokeStyle = 'rgba(0,0,0,.4)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sim.x, sim.y, R + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sim.x, sim.y, R + 9, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
      ctx.stroke();
      ctx.font = '900 13px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,.7)';
      ctx.lineWidth = 3;
      const tx = sim.x - dx * 30;
      const ty = sim.y - dy * 30 + 4;
      ctx.strokeText(`${Math.round(p * 100)}%`, tx, ty);
      ctx.fillText(`${Math.round(p * 100)}%`, tx, ty);
    }

    function drawFx() {
      for (const b of bits) {
        const f = b.life / b.max;
        ctx.globalAlpha = Math.min(1, f * 1.5);
        if (b.kind === 'ring') {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 3 * f;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.size * (1 - f) + 4, 0, Math.PI * 2);
          ctx.stroke();
        } else if (b.kind === 'confetti') {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rot);
          ctx.fillStyle = b.color;
          ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2 + Math.abs(Math.sin(b.rot)) * b.size * 0.5);
          ctx.restore();
        } else if (b.kind === 'spark') {
          ctx.strokeStyle = b.color;
          ctx.lineWidth = b.size * 0.7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - b.vx * 0.04, b.y - b.vy * 0.04);
          ctx.stroke();
        } else {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.size * (0.5 + 0.5 * f), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      for (const p of pops) {
        const f = p.life / p.max;
        const grow = f > 0.85 ? 1 + (f - 0.85) * 3 : 1;
        ctx.globalAlpha = Math.min(1, f * 2.5);
        ctx.font = `900 ${p.size * grow}px ui-rounded, system-ui, sans-serif`;
        ctx.lineWidth = Math.max(3, p.size / 6);
        ctx.strokeStyle = 'rgba(20,10,30,.85)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
    }

    function draw() {
      const w = worldOf(holeIdx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawSky(w);
      const sx = shake ? rand(-shake, shake) * dpr : 0;
      const sy = shake ? rand(-shake, shake) * dpr : 0;
      ctx.setTransform(scale, 0, 0, scale, ox + sx, oy + sy);
      drawCourse(sim.def, w);
      drawTreats();
      drawFriends();
      drawBall();
      drawAim();
      drawFx();
      if (flash > 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = flash * 0.6;
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
    }

    // ---------- main loop ----------
    let raf = 0;
    let lastT = performance.now();
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      update(dt);
      if (phase !== 'title' && phase !== 'done') {
        meetFriends(dt);
        friends.share({ h: netHole(), x: Math.round(sim.x), y: Math.round(sim.y), s: strokes, k: sim.sunk ? 1 : 0 });
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    showTitle();
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      friends.close();
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      removeEventListener('resize', resize);
      root.innerHTML = '';
    };
  },
};
export default game;
