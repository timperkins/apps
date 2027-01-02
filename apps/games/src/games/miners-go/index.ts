// Miners Go (Tim's handwritten page): blast the mine wall with TNT, carry the rocks to the right ore processing line,
// sell what comes out (processed ore sells for more than raw), polish ores for statues in the museum, buy deeper mines
// and better TNT, and try to reach a 1 with 100 zeros. Original code and art, drawn on a canvas.
import { drawBlocky, folk, lookOf, myLook, seedOf, gait } from '../../hub/blocky';
import './style.css';
import type { GameModule } from '../types';
import { nameTag, together } from '../../net/together';
import { recordBest, recordStat } from '../../hub/account';
import { giftBox } from '../../net/gifts';
import { onBoost } from '../../hub/boosts';
import {
  ORES, N_ORES, ORE_WEIGHT, STATION_EMOJI, stationName, STAGE_MULT, STAGE_NAME, POLISHED, stationCost, TNT_TYPES, MAKER_SPEED,
  MAKER_STORE, BACKPACK, BOOTS, HELPER_COST, MINE_NAMES, N_MINES, MINE_COLORS, mineMult, mineCost, STATUE_SAME, VISITOR_EVERY, TICKET,
  GOAL, STEP_PRIZE, STEP_ZEROS, stepAt, fmt, money, statuePay, miniPerMin, MINI_STORE, HELPER_TNT_COST, helperTntKind, miniRocks,
} from './data';

const GAME_ID = 'miners-go';
const SAVE_KEY = 'miners-go-v1';
const INK = '#2a1e14';

// ---------- the map (world units)
const WW = 1200, WH = 920, WALL = 170;
const SPOTS = [100, 255, 410, 790, 945, 1100];
const SPOT_Y = WALL - 4;
const MAKER = { x: 70, y: 255 };
const MINI_MAKER = { x: 215, y: 262 }; // the helpers' tiny TNT maker
const MINI_FUSE = 2.2; // seconds from a helper lighting mini TNT to the boom
const STARTER = { x: 600, y: 270 };
const rowY = (i: number) => 360 + i * 60;
const HOP_X = 140, BELT_X0 = 180, BELT_X1 = 840, CRATE_X = 890;
const STATION_X = [265, 380, 495, 610, 725];
const SELL = { x: 1065, y: 380 };
const SHOP = { x: 1065, y: 515 };
const MUSEUM = { x: 945, y: 650, w: 240, h: 230 };
const DOOR = { x: 1065, y: 625 };
const BELT_SPEED = 110;
const FUSE_SPEED = 320;

// ---------- save
interface Line { lvl: number; crate: number[] } // lvl -1 = not bought yet
interface Statue { ore: number; worth: number } // ore -1 = one of each (rainbow)
interface Save {
  money: number; earned: number; mine: number; tnt: number; maker: number; store: number; pack: number; boots: number; helpers: number;
  helperTnt: number; miniStock: number;
  lines: Line[]; bag: Record<string, number>; carry: number[]; tntHeld: number; tntStock: number; statues: Statue[];
  ground: { x: number; y: number; ore: number }[]; keepPolished: boolean; muted: boolean; won: boolean; seenHelp: boolean; blasts: number; /** Small goals passed. */ steps: number;
}
function freshSave(): Save {
  return {
    money: 0, earned: 0, mine: 0, tnt: 0, maker: 0, store: 0, pack: 0, boots: 0, helpers: 0, helperTnt: 0, miniStock: 0,
    lines: ORES.map((_, i) => ({ lvl: i === 0 ? 0 : -1, crate: [0, 0, 0, 0, 0] })), bag: {}, carry: [], tntHeld: 0, tntStock: 2,
    statues: [], ground: [], keepPolished: true, muted: false, won: false, seenHelp: false, blasts: 0, steps: 0,
  };
}
function loadSave(): Save {
  const f = freshSave();
  try {
    const s = { ...f, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') } as Save;
    if (!Array.isArray(s.lines) || s.lines.length !== N_ORES) s.lines = f.lines;
    return s;
  } catch { return f; }
}

// ---------- sounds
function makeSfx(save: Save) {
  let ac: AudioContext | null = null;
  const ctx = () => { ac ??= new AudioContext(); if (ac.state === 'suspended') void ac.resume(); return ac; };
  const tone = (f: number, d: number, type: OscillatorType = 'sine', v = 0.08, slide = 0, delay = 0) => {
    if (save.muted) return;
    try {
      const a = ctx(), t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
    } catch { /* no audio */ }
  };
  const noise = (d: number, v: number, freq: number) => {
    if (save.muted) return;
    try {
      const a = ctx(), n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = v;
      src.connect(f).connect(g).connect(a.destination); src.start();
    } catch { /* no audio */ }
  };
  return {
    boom: () => { noise(1.1, 0.5, 700); tone(70, 0.6, 'sine', 0.3, -40); },
    pop: () => { noise(0.45, 0.22, 1100); tone(120, 0.3, 'sine', 0.15, -50); },
    hiss: () => noise(0.12, 0.05, 3000),
    pick: () => tone(420 + Math.random() * 120, 0.06, 'square', 0.03, 200),
    drop: () => tone(260, 0.08, 'triangle', 0.06, -100),
    cash: () => { tone(1200, 0.07, 'square', 0.04); tone(1600, 0.12, 'square', 0.04, 0, 0.06); },
    buy: () => [523, 659, 784].forEach((f, i) => tone(f, 0.15, 'triangle', 0.08, 0, i * 0.07)),
    no: () => tone(150, 0.2, 'sawtooth', 0.05, -40),
    place: () => tone(200, 0.1, 'triangle', 0.08, 60),
    light: () => { tone(900, 0.1, 'square', 0.04, -500); noise(0.3, 0.08, 4000); },
    win: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.1)),
    close() { void ac?.close(); },
  };
}

// ---------- little helpers
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const bagKey = (ore: number, lvl: number) => `${ore}:${lvl}`;

interface Rock { x: number; y: number; ore: number; fly?: { x0: number; y0: number; t: number; dur: number; h: number }; claimed?: boolean }
interface BeltItem { ore: number; x: number; lvl: number }
interface Placed { spot: number; d: number; done: boolean }
interface Fuse { pts: { x: number; y: number }[]; tnts: Placed[]; len: number; burning: boolean; s: number }
interface Part { x: number; y: number; vx: number; vy: number; t: number; max: number; c: string; r: number }
interface Pop { x: number; y: number; t: number; text: string; c: string }
interface Visitor { x: number; y: number; t: number; shirt: string; skin: string }
interface Helper {
  x: number; y: number; carry: number[]; target: Rock | null; dest: { x: number; y: number; kind: 'hop' | 'sell'; ore: number } | null; step: number;
  // mini TNT job: fetch it from the tiny maker, place it on a crack, light it and walk away
  blast: { phase: 'fetch' | 'place' | 'away'; spot: number; x: number; y: number } | null; mini: boolean;
}
interface Mini { spot: number; t: number }
type Act = { kind: 'spot'; i: number } | { kind: 'starter' } | { kind: 'maker' } | { kind: 'hop'; i: number } | { kind: 'line'; i: number } | { kind: 'crate'; i: number } | { kind: 'sell' } | { kind: 'shop' } | { kind: 'museum' };

// drawing bits
function rockShape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ore: number, seed: number) {
  const o = ORES[ore];
  ctx.beginPath();
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2, rr = r * (0.78 + 0.22 * Math.abs(Math.sin(seed * 7.3 + k * 2.1)));
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.8;
    if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = ore === 0 ? '#a3a3a8' : '#8c8a90'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
  if (ore > 0) {
    ctx.fillStyle = o.color;
    for (let k = 0; k < 3; k++) {
      const a = seed * 3 + k * 2.2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.3, r * 0.26, 0, 7); ctx.fill();
    }
  } else {
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - r * 0.3, y - r * 0.2); ctx.lineTo(x + r * 0.1, y + r * 0.1); ctx.stroke();
  }
}
function oreItem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ore: number, lvl: number, t: number) {
  const o = ORES[ore];
  if (lvl < 1) { rockShape(ctx, x, y, r * (lvl === 0 ? 0.75 : 1), ore, ore + 1); return; }
  ctx.lineWidth = 1.4; ctx.strokeStyle = INK; ctx.fillStyle = o.color;
  if ([4, 5, 6].includes(ore) && lvl >= 2) { // cut gem
    ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.2); ctx.lineTo(x - r * 0.5, y - r * 0.7); ctx.lineTo(x + r * 0.5, y - r * 0.7); ctx.lineTo(x + r, y - r * 0.2); ctx.lineTo(x, y + r * 0.9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y - r * 0.2); ctx.lineTo(x, y + r * 0.6); ctx.lineTo(x - r * 0.1, y - r * 0.2); ctx.fill();
  } else if (lvl >= 2) { // ingot / bar
    ctx.beginPath(); ctx.moveTo(x - r, y + r * 0.5); ctx.lineTo(x - r * 0.65, y - r * 0.45); ctx.lineTo(x + r * 0.65, y - r * 0.45); ctx.lineTo(x + r, y + r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - r * 0.55, y - r * 0.3, r * 1.1, r * 0.2);
  } else { // washed nugget
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.8, r * 0.6, 0, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (lvl >= POLISHED) { // sparkle
    const s = 3 + Math.sin(t * 6 + ore) * 1.5;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(x + r * 0.6, y - r - s); ctx.lineTo(x + r * 0.6 + 1.5, y - r); ctx.lineTo(x + r * 0.6, y - r + s); ctx.lineTo(x + r * 0.6 - 1.5, y - r); ctx.fill();
  }
}
function person(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, t: number, shirt: string, skin: string, hat: 'hard' | 'none' | 'helper', s = 1) {
  const { x, y } = p, g = gait(p, x, y, t, 56 * s);
  const who = hat === 'hard' ? myLook() : { ...folk(seedOf(shirt + skin)), shirt, skin };
  drawBlocky(ctx, x, y + 1, 56 * s, hat === 'none' ? who : { ...who, hat: hat === 'hard' ? '#ffcc22' : '#ff8a22', hatKind: 'cap' }, { walk: g, look: g.side * g.amount * 0.8, back: g.back });
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Miners Go';
    const save = loadSave();
    const sfx = makeSfx(save);
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };

    root.innerHTML = `<div class="mg">
      <canvas></canvas>
      <div class="mg-hud">
        <div class="mg-top"><span class="mg-pill mg-money" data-h="money"></span><span class="mg-pill" data-h="mine"></span>
          <span class="mg-pill" data-h="carry"></span><span class="mg-gap"></span>
          <button data-a="shop" title="Shop (B)">🛒</button><button data-a="museum" title="Museum">🏛️</button><button data-a="help" title="How to play">❓</button><button data-a="mute"></button></div>
        <div class="mg-goal"><div class="mg-goal-bar"><i data-h="goalbar"></i></div><span data-h="goal"></span></div>
        <div class="mg-hint" data-h="hint"></div>
      </div>
      <div class="mg-toast" data-toast hidden></div>
      <div class="mg-ov" data-ov><div class="mg-card" data-card></div></div>
    </div>`;
    const wrap = root.firstElementChild as HTMLElement;
    const cv = wrap.querySelector('canvas')!;
    const ctx = cv.getContext('2d')!;
    const $ = (h: string) => wrap.querySelector<HTMLElement>(`[data-h="${h}"]`)!;
    const toastEl = wrap.querySelector<HTMLElement>('[data-toast]')!;
    const ov = wrap.querySelector<HTMLElement>('[data-ov]')!;
    const card = wrap.querySelector<HTMLElement>('[data-card]')!;
    const muteBtn = wrap.querySelector<HTMLElement>('[data-a="mute"]')!;
    muteBtn.textContent = save.muted ? '🔇' : '🔊';
    let toastT = 0;
    const toast = (s: string) => { toastEl.innerHTML = s; toastEl.hidden = false; toastEl.style.opacity = '1'; toastT = 3; };

    let W = 0, H = 0, dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = wrap.clientWidth; H = wrap.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
    const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

    // ---------- live state
    const me = { x: 600, y: 230, face: 1, moving: false, stun: 0, walkT: 0 };
    let target: { x: number; y: number; act: Act | null } | null = null;
    const keys = new Set<string>();
    const rocks: Rock[] = save.ground.map((g) => ({ ...g }));
    const belts: BeltItem[][] = ORES.map(() => []);
    const hopper: number[] = ORES.map(() => 0); // ores waiting to go on the belt
    const hopT: number[] = ORES.map(() => 0);
    let fuse: Fuse | null = null; // the one you're holding
    const burning: Fuse[] = [];
    const spotBusy = SPOTS.map(() => false);
    const parts: Part[] = [];
    const pops: Pop[] = [];
    const visitors: Visitor[] = [];
    const helpers: Helper[] = [];
    const minis: Mini[] = []; // lit mini TNT on the wall
    let miniT = 0;
    let makerT = 0, visitorT = 0, shake = 0, flash = 0, time = 0, saveT = 0;
    let camX = 0, camY = 0, scale = 1;
    let wallCache: HTMLCanvasElement | null = null, wallKey = '';

    const unlocked = (i: number) => save.lines[i].lvl >= 0;
    const mult = () => mineMult(save.mine);
    const value = (ore: number, lvl: number) => ORES[ore].raw * (lvl < 0 ? 1 : STAGE_MULT[lvl]) * mult();
    const packCap = () => BACKPACK[save.pack].n;
    const storeCap = () => MAKER_STORE[save.store].n;
    const visitorPays = () => TICKET * mult() + save.statues.reduce((a, s) => a + s.worth, 0);
    const syncHelpers = () => { while (helpers.length < save.helpers) helpers.push({ x: 600, y: 300, carry: [], target: null, dest: null, step: 0, blast: null, mini: false }); };
    const helperTnt = () => TNT_TYPES[helperTntKind(save.tnt, save.helperTnt)];
    syncHelpers();

    onBoost('cash', () => earn(Math.max(100, visitorPays() * 50, Math.min(save.money * 0.5, 1e90)), 480, 200));
    function earn(n: number, x: number, y: number, c = '#7dff6a') {
      save.money += n; save.earned += n;
      pops.push({ x, y, t: 1.3, text: '+' + money(n), c });
      if (!save.won && save.money >= stepAt(save.steps + 1)) {
        while (save.money >= stepAt(save.steps + 1)) save.steps++;
        const prize = stepAt(save.steps) * STEP_PRIZE;
        save.money += prize; save.earned += prize;
        sfx.win(); burst(x, y, 40, ['#ffd23f', '#7dff6a', '#5ab8ff', '#ff6fa8'], 380, 6);
        toast(`🏅 <b>${save.steps * STEP_ZEROS} zeros!</b> A prize of ${money(prize)}. Next stop: ${money(stepAt(save.steps + 1))}`);
      }
      if (!save.won && save.money >= GOAL) {
        save.won = true; sfx.win(); persist();
        showCard(`<h2>🎉 You did it! 🎉</h2><p>You have <b>${money(save.money)}</b>.</p><p>That's a <b>1 with 100 zeros</b> (a googol)! You are the richest miner in the universe.</p><p class="mg-zeros">1${'0'.repeat(100)}</p><button class="mg-btn" data-a="close">Keep mining!</button>`);
      }
    }
    function burst(x: number, y: number, n: number, colors: string[], speed = 260, size = 5) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = Math.random() * speed;
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, t: 0, max: rnd(0.4, 1), c: colors[i % colors.length], r: rnd(size * 0.5, size * 1.4) });
      }
      if (parts.length > 600) parts.splice(0, parts.length - 600);
    }

    // ---------- the mine wall (drawn once per mine / new ore line)
    function wall(): HTMLCanvasElement {
      const key = `${save.mine}|${save.lines.map((l) => (l.lvl >= 0 ? 1 : 0)).join('')}`;
      if (wallCache && key === wallKey) return wallCache;
      wallKey = key;
      const c = wallCache ?? document.createElement('canvas');
      c.width = WW * 2; c.height = (WALL + 20) * 2;
      const g = c.getContext('2d')!;
      g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, WW, WALL + 20);
      const [c1, c2] = MINE_COLORS[save.mine % MINE_COLORS.length];
      const gr = g.createLinearGradient(0, 0, 0, WALL);
      gr.addColorStop(0, c2); gr.addColorStop(1, c1);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(WW, 0); g.lineTo(WW, WALL - 10);
      for (let x = WW; x >= 0; x -= 30) g.lineTo(x, WALL - 6 + Math.sin(x * 0.13) * 6 + Math.sin(x * 0.041) * 5);
      g.closePath(); g.fill();
      let seed = 1 + save.mine * 97;
      const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 180; i++) { // boulders in the wall
        const x = r() * WW, y = r() * (WALL - 20), s = 8 + r() * 22;
        g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + r() * 0.08})`;
        g.beginPath(); g.ellipse(x, y, s, s * 0.7, r() * 3, 0, 7); g.fill();
      }
      const open = ORES.map((_, i) => i).filter((i) => i > 0 && save.lines[i].lvl >= 0);
      for (let i = 0; i < 70 + open.length * 25; i++) { // ore specks you can see (only ores you have a line for)
        const x = r() * WW, y = 8 + r() * (WALL - 30);
        const ore = open.length && r() < 0.6 ? open[Math.floor(r() * open.length)] : -1;
        if (ore < 0) continue;
        g.fillStyle = ORES[ore].color; g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1;
        g.beginPath(); g.arc(x, y, 2 + r() * 3, 0, 7); g.fill(); g.stroke();
      }
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2;
      for (let i = 0; i < 25; i++) { const x = r() * WW, y = r() * WALL; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 30 - 15, y + 10 + r() * 15); g.lineTo(x + r() * 30 - 15, y + 25 + r() * 15); g.stroke(); }
      // wooden supports
      for (const x of [20, 340, 640, 860, 1180]) {
        g.fillStyle = '#7a4e24'; g.strokeStyle = INK; g.lineWidth = 2;
        g.fillRect(x - 6, 30, 12, WALL - 30); g.strokeRect(x - 6, 30, 12, WALL - 30);
      }
      g.fillStyle = '#7a4e24'; g.fillRect(0, 26, WW, 10); g.strokeRect(-2, 26, WW + 4, 10);
      // mine sign
      g.fillStyle = '#e8c890'; g.beginPath(); g.roundRect(WW / 2 - 130, 44, 260, 46, 8); g.fill(); g.stroke();
      g.fillStyle = INK; g.font = '900 22px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(`⛏️ ${MINE_NAMES[save.mine]}`, WW / 2, 74);
      wallCache = c;
      return c;
    }

    // ---------- actions
    function placeTnt(i: number) {
      if (spotBusy[i]) { toast('There\'s already TNT there!'); return; }
      if (save.tntHeld <= 0) { toast('You need TNT! Grab some from the 🧨 <b>TNT Maker</b> (top left).'); sfx.no(); return; }
      save.tntHeld--; spotBusy[i] = true; sfx.place();
      const p = { x: SPOTS[i], y: SPOT_Y + 14 };
      if (!fuse) fuse = { pts: [p], tnts: [{ spot: i, d: 0, done: false }], len: 0, burning: false, s: 0 };
      else {
        const last = fuse.pts[fuse.pts.length - 1];
        fuse.len += dist(last.x, last.y, p.x, p.y); fuse.pts.push(p);
        fuse.tnts.push({ spot: i, d: fuse.len, done: false });
      }
      toast(fuse.tnts.length > 1 ? `${fuse.tnts.length} TNT on one string! Take the string to the <b>STARTER</b>.` : 'Now take the string to the <b>STARTER</b> 🔴 (or place more TNT first).');
    }
    function lightFuse() {
      if (!fuse) { toast('Place TNT on a crack in the mine wall first, then bring its string here.'); return; }
      const last = fuse.pts[fuse.pts.length - 1];
      fuse.len += dist(last.x, last.y, STARTER.x, STARTER.y - 10); fuse.pts.push({ x: STARTER.x, y: STARTER.y - 10 });
      fuse.burning = true; fuse.s = fuse.len; burning.push(fuse); fuse = null;
      sfx.light(); toast('🔥 The string is on fire! Stand back!');
    }
    // Friends walk around your mine, and when one of them blows up TNT a small blast shakes rocks loose here too.
    interface Seen { x: number; y: number; m: number }
    const friends = together<Seen>(root, { game: GAME_ID, format: money });
    friends.playing(true);
    const counted = (list: number[], ore: number) => list.reduce((a, o) => a + (o === ore ? 1 : 0), 0);
    /** An ore you carry, drawn as a little rock. */
    const oreIcon = (i: number) => `<svg viewBox="0 0 36 36"><path d="M7 27l-3-9 7-10 13-2 8 10-3 12z" fill="${ORES[i].color}" stroke="${ORES[i].dark}" stroke-width="3" stroke-linejoin="round"/></svg>`;
    const stopGifts = giftBox(friends, root, {
      money: 'dollars', fmt: money, have: () => save.money, addMoney: (n) => { save.money = Math.max(0, save.money + n); },
      things: [
        { id: 'tnt', name: 'TNT', icon: '🧨', own: () => save.tntHeld, add: (n) => { save.tntHeld = Math.max(0, save.tntHeld + n); } },
        ...ORES.map((o, i) => ({
          id: `rock${i}`, name: `${o.name} rock`, icon: oreIcon(i), own: () => counted(save.carry, i),
          add: (n: number) => { for (let k = 0; k < n; k++) save.carry.push(i); for (let k = 0; k > n; k--) { const at = save.carry.lastIndexOf(i); if (at >= 0) save.carry.splice(at, 1); } },
          full: (n: number) => (save.carry.length + n > packCap() ? 'has a full backpack' : ''),
        })),
        ...ORES.flatMap((o, i) => STAGE_NAME.map((stage, lvl) => ({
          id: `ore${i}-${lvl}`, name: `${stage} ${o.name}`, icon: STATION_EMOJI[lvl], own: () => save.bag[bagKey(i, lvl)] ?? 0,
          add: (n: number) => { const k = bagKey(i, lvl), now = Math.max(0, (save.bag[k] ?? 0) + n); if (now) save.bag[k] = now; else delete save.bag[k]; },
        }))),
        ...[...ORES.map((o, i) => ({ i, name: `${o.name} statue` })), { i: -1, name: 'Rainbow statue' }].map(({ i, name }) => ({
          id: `statue${i}`, name, icon: '🗿', own: () => save.statues.filter((s) => s.ore === i).length,
          add: (n: number) => {
            // a statue is worth more in a deeper mine, so it pays what one made in your own mine would
            for (let k = 0; k < n; k++) save.statues.push({ ore: i, worth: statuePay(i) * mult() });
            for (let k = 0; k > n; k--) { const low = save.statues.filter((s) => s.ore === i).sort((a, b) => a.worth - b.worth)[0]; if (low) save.statues.splice(save.statues.indexOf(low), 1); }
          },
          // a present of a hundred at a time at most, so the museum never has to draw thousands
          full: (n: number) => (n > 100 || save.statues.length + n > 2000 ? 'has a full museum' : ''),
        })),
      ],
      upgrades: [{ id: 'tnt', name: 'Better TNT' }, { id: 'maker', name: 'Faster TNT Maker' }, { id: 'store', name: 'Bigger TNT box' }, { id: 'pack', name: 'Bigger backpack' }, { id: 'boots', name: 'Fast boots' },
        { id: 'helpers', name: 'Helpers' }, { id: 'helperTnt', name: 'Helper TNT' }, ...ORES.map((o, i) => ({ id: `line${i}`, name: `${o.name} line` }))],
      hasUpgrade: (id) => (id.startsWith('line') ? save.lines[Number(id.slice(4))].lvl + 1 : save[id as 'tnt' | 'maker' | 'store' | 'pack' | 'boots' | 'helpers' | 'helperTnt']),
      facts: () => [['⛏️ Mine', `${save.mine + 1}: ${MINE_NAMES[save.mine]}`], ['🗿 Statues', String(save.statues.length)], ['Money made ever', money(save.earned)]],
      changed: () => { hud(); persist(); },
    });
    const startEarned = save.earned;
    friends.listen<number>('boom', (from, s) => {
      const spot = SPOTS[Number(s)] === undefined ? 0 : Number(s);
      const was = spotBusy[spot];
      explode(spot, true);
      spotBusy[spot] = was;
      pops.push({ x: SPOTS[spot], y: SPOT_Y - 20, t: 1.4, text: `${from.name}: BOOM!`, c: from.color });
    });

    function explode(spot: number, mini = false) {
      const x = SPOTS[spot], y = SPOT_Y + 10;
      spotBusy[spot] = false;
      if (mini) { sfx.pop(); shake = Math.max(shake, 5); flash = Math.max(flash, 0.12); }
      else { sfx.boom(); shake = 14; flash = 0.35; }
      burst(x, y, mini ? 25 : 50, ['#ffdf4a', '#ff8a22', '#ff4a22', '#fff6c0'], mini ? 220 : 320, mini ? 4 : 6);
      burst(x, y, mini ? 14 : 30, ['#8a8a90', '#6a5a4a', '#5a5a60'], mini ? 160 : 220, 5);
      const n = mini ? miniRocks(save.tnt, save.helperTnt) : TNT_TYPES[save.tnt].rocks + Math.floor(Math.random() * 2);
      const open = ORES.map((_, i) => i).filter((i) => unlocked(i));
      const w = ORE_WEIGHT.map((v, i) => v * (i === 0 ? 1 : 1 + save.mine * 0.12 * i));
      for (let k = 0; k < n; k++) {
        let pick = 0;
        let roll = Math.random() * w.reduce((a, b) => a + b, 0);
        for (let i = 0; i < N_ORES; i++) { roll -= w[i]; if (roll <= 0) { pick = i; break; } }
        // Tim: "you don't see the ores till you get the processor line for it", so those come out as stone
        if (!open.includes(pick)) pick = 0;
        if (rocks.length >= 160) break;
        const tx = clamp(x + rnd(-120, 120), 25, WW - 25), ty = rnd(WALL + 30, 300);
        rocks.push({ x: tx, y: ty, ore: pick, fly: { x0: x, y0: y - 10, t: 0, dur: rnd(0.45, 0.8), h: rnd(60, 130) } });
      }
      if (dist(me.x, me.y, x, y) < (mini ? 70 : 115)) {
        me.stun = mini ? 0.6 : 1.1; const a = Math.atan2(me.y - y, me.x - x); me.x += Math.cos(a) * 60; me.y += Math.sin(a) * 60; clampMe();
        pops.push({ x: me.x, y: me.y - 70, t: 1.2, text: 'OUCH! 😵', c: '#ffdf4a' });
      }
      if (!mini) { friends.send('boom', spot); save.blasts++; recordStat(GAME_ID, 'Blasts'); }
    }
    function feedHopper(i: number, from: number[]) {
      if (!unlocked(i)) return 0;
      let n = 0;
      for (let k = from.length - 1; k >= 0; k--) if (from[k] === i) { from.splice(k, 1); n++; }
      if (n) { hopper[i] += n; sfx.drop(); }
      return n;
    }
    function collectCrate(i: number) {
      const c = save.lines[i].crate;
      let n = 0;
      c.forEach((v, lvl) => { if (v > 0) { save.bag[bagKey(i, lvl)] = (save.bag[bagKey(i, lvl)] ?? 0) + v; n += v; c[lvl] = 0; } });
      if (n) { sfx.pick(); pops.push({ x: CRATE_X, y: rowY(i) - 20, t: 1, text: `+${n} ${ORES[i].name}`, c: ORES[i].color }); }
    }
    function sellAll(fromHelper = false) {
      let total = 0;
      if (!fromHelper) {
        for (const ore of save.carry) total += value(ore, -1);
        save.carry = [];
        for (const [k, n] of Object.entries(save.bag)) {
          const [ore, lvl] = k.split(':').map(Number);
          if (save.keepPolished && lvl === POLISHED) continue;
          total += value(ore, lvl) * n; delete save.bag[k];
        }
      }
      if (total > 0) { earn(total, SELL.x, SELL.y - 60); sfx.cash(); }
      return total;
    }
    function doAct(a: Act) {
      switch (a.kind) {
        case 'spot': placeTnt(a.i); break;
        case 'starter': lightFuse(); break;
        case 'maker': grabTnt(true); break;
        case 'hop': if (!unlocked(a.i)) openLine(a.i); else if (!feedHopper(a.i, save.carry)) toast(save.carry.length ? `This is the <b>${ORES[a.i].name}</b> line. Bring ${ORES[a.i].name.toLowerCase()} rocks here!` : `Pick up ${ORES[a.i].name.toLowerCase()} rocks and bring them here.`); break;
        case 'line': openLine(a.i); break;
        case 'crate': collectCrate(a.i); break;
        case 'sell': if (!sellAll()) toast(Object.keys(save.bag).length ? 'You\'re keeping your ✨ polished ores for the museum. (Change it in 🏛️)' : 'Bring rocks or processed ores here to sell them.'); break;
        case 'shop': openShop(); break;
        case 'museum': openMuseum(); break;
      }
    }
    function grabTnt(loud: boolean) {
      if (save.tntStock <= 0) { if (loud) toast('The TNT Maker is still making TNT (1 every ' + MAKER_SPEED[save.maker].s + ' seconds).'); return; }
      save.tntHeld += save.tntStock;
      pops.push({ x: MAKER.x, y: MAKER.y - 60, t: 1, text: `+${save.tntStock} 🧨`, c: '#ff6a4a' });
      save.tntStock = 0; sfx.pick();
    }

    // things you can tap or press E on
    function actsAll(): { x: number; y: number; r: number; act: Act }[] {
      const out: { x: number; y: number; r: number; act: Act }[] = [];
      SPOTS.forEach((x, i) => out.push({ x, y: SPOT_Y + 22, r: 46, act: { kind: 'spot', i } }));
      out.push({ x: STARTER.x, y: STARTER.y + 8, r: 40, act: { kind: 'starter' } });
      out.push({ x: MAKER.x, y: MAKER.y + 10, r: 48, act: { kind: 'maker' } });
      for (let i = 0; i < N_ORES; i++) {
        out.push({ x: HOP_X, y: rowY(i), r: 32, act: { kind: 'hop', i } });
        out.push({ x: (BELT_X0 + BELT_X1) / 2, y: rowY(i), r: 0, act: { kind: 'line', i } });
        out.push({ x: CRATE_X, y: rowY(i), r: 30, act: { kind: 'crate', i } });
      }
      out.push({ x: SELL.x, y: SELL.y + 30, r: 52, act: { kind: 'sell' } });
      out.push({ x: SHOP.x, y: SHOP.y + 30, r: 46, act: { kind: 'shop' } });
      out.push({ x: DOOR.x, y: DOOR.y, r: 50, act: { kind: 'museum' } });
      return out;
    }
    function actAt(wx: number, wy: number): { x: number; y: number; act: Act } | null {
      for (let i = 0; i < N_ORES; i++) { // whole line strip opens the line card
        if (Math.abs(wy - rowY(i)) < 26 && wx > BELT_X0 + 10 && wx < BELT_X1 - 10) return { x: clamp(wx, BELT_X0, BELT_X1), y: rowY(i) + 34, act: { kind: 'line', i } };
      }
      if (wx > MUSEUM.x && wx < MUSEUM.x + MUSEUM.w && wy > MUSEUM.y - 30 && wy < MUSEUM.y + MUSEUM.h) return { x: DOOR.x, y: DOOR.y, act: { kind: 'museum' } };
      let best: { x: number; y: number; act: Act } | null = null, bd = 1e9;
      for (const a of actsAll()) {
        if (!a.r) continue;
        const d = dist(wx, wy, a.x, a.y);
        if (d < a.r + 12 && d < bd) { bd = d; best = { x: a.x, y: a.y, act: a.act }; }
      }
      return best;
    }
    function nearest(): { act: Act; x: number; y: number; label: string } | null {
      let best: { act: Act; x: number; y: number; label: string } | null = null, bd = 1e9;
      for (const a of actsAll()) {
        if (!a.r) continue;
        const d = dist(me.x, me.y, a.x, a.y);
        if (d > a.r + 14 || d >= bd) continue;
        const lbl = labelFor(a.act);
        if (!lbl) continue;
        bd = d; best = { act: a.act, x: a.x, y: a.y, label: lbl };
      }
      return best;
    }
    function labelFor(a: Act): string {
      switch (a.kind) {
        case 'spot': return spotBusy[a.i] ? '' : save.tntHeld > 0 ? 'Place TNT' : '';
        case 'starter': return fuse ? 'Light it!' : '';
        case 'hop': return unlocked(a.i) ? '' : `Buy ${ORES[a.i].name} line`;
        case 'shop': return 'Shop';
        case 'museum': return 'Museum';
        default: return '';
      }
    }

    // ---------- cards (shop, line, museum)
    let cardKind = '';
    let shopTab = 'lines';
    function showCard(html: string, kind = 'msg') { card.innerHTML = html; ov.classList.add('show'); cardKind = kind; }
    function closeCard() { ov.classList.remove('show'); cardKind = ''; }
    function buyBtn(a: string, cost: number, label = 'Buy') {
      return `<button class="mg-btn sm" data-a="${a}" ${save.money < cost ? 'disabled' : ''}>${label} ${money(cost)}</button>`;
    }
    function lineHtml(i: number) {
      const o = ORES[i], l = save.lines[i];
      if (l.lvl < 0) {
        const prevOk = i === 0 || unlocked(i - 1);
        return `<div class="mg-row"><span class="mg-ore" style="--c:${o.color}"></span><b>${o.name} line</b><small>${prevOk ? `Raw ${o.name.toLowerCase()} sells for ${money(value(i, -1))}. You can't see ${o.name.toLowerCase()} in the mine until you buy its line!` : `Buy the ${ORES[i - 1].name} line first.`}</small>
          ${prevOk ? buyBtn(`line:${i}`, o.unlock) : '<button class="mg-btn sm" disabled>🔒</button>'}</div>`;
      }
      const st = [0, 1, 2, 3, 4].map((k) => `<span class="mg-st ${k <= l.lvl ? 'on' : ''}" title="${stationName(i, k)}">${STATION_EMOJI[k]}</span>`).join('');
      const next = l.lvl + 1;
      return `<div class="mg-row"><span class="mg-ore" style="--c:${o.color}"></span><b>${o.name}</b><span class="mg-sts">${st}</span>
        <small>${STAGE_NAME[l.lvl]} ${o.name.toLowerCase()} sells for <b>${money(value(i, l.lvl))}</b> (raw ${money(value(i, -1))})</small>
        ${next <= 4 ? buyBtn(`up:${i}`, stationCost(i, next), `${STATION_EMOJI[next]} ${stationName(i, next)}`) : '<span class="mg-done">✨ Fully polished!</span>'}</div>`;
    }
    function openLine(i: number) {
      showCard(`<h2>${ORES[i].name} processing line</h2>
        <p>Rocks go in the hopper on the left, ride the belt through each machine, and come out in the crate on the right. Every machine makes the ore worth more. The last upgrade is <b>✨ polishing</b>, and only polished ores can go in the museum.</p>
        ${lineHtml(i)}<div class="mg-row-c"><button class="mg-btn alt" data-a="close">Close</button></div>`, `line:${i}`);
    }
    function upRow(icon: string, name: string, now: string, a: string, cost: number | null, next: string) {
      return `<div class="mg-row"><span class="mg-ic">${icon}</span><b>${name}</b><small>${now}${cost !== null ? ` → <b>${next}</b>` : ''}</small>${cost !== null ? buyBtn(a, cost) : '<span class="mg-done">MAX</span>'}</div>`;
    }
    function helperTntRow() {
      const h = save.helpers, u = save.helperTnt;
      if (!h) return `<div class="mg-row"><span class="mg-ic">🧨</span><b>Helper TNT</b><small>Your first helper comes with a <b>tiny TNT maker</b> (${miniPerMin(1)} mini TNT a minute). Helpers place it and blow it up for you!</small><span class="mg-done">👷 first</span></div>`;
      const now = helperTnt(), nextKind = TNT_TYPES[helperTntKind(save.tnt, u + 1)];
      const canUp = u < HELPER_TNT_COST.length && nextKind !== now;
      return upRow('🧨', 'Helper TNT', `Helpers use mini ${now.name}: ${miniRocks(save.tnt, u)} rocks a blast, ${miniPerMin(h)} a minute`, 'htnt', canUp ? HELPER_TNT_COST[u] : null, canUp ? `mini ${nextKind.name}: ${miniRocks(save.tnt, u + 1)} rocks` : '');
    }
    function openShop() {
      const tabs = [['lines', '🏭 Lines'], ['tnt', '🧨 TNT'], ['gear', '🎒 Gear'], ['mines', '⛏️ Mines']];
      let body = '';
      if (shopTab === 'lines') body = ORES.map((_, i) => lineHtml(i)).join('');
      if (shopTab === 'tnt') {
        const t = save.tnt, m = save.maker, s = save.store;
        body = upRow('🧨', 'Better TNT', `${TNT_TYPES[t].name}: ${TNT_TYPES[t].rocks} rocks a blast`, 'tnt', t + 1 < TNT_TYPES.length ? TNT_TYPES[t + 1].cost : null, t + 1 < TNT_TYPES.length ? `${TNT_TYPES[t + 1].name}: ${TNT_TYPES[t + 1].rocks} rocks` : '')
          + upRow('⏱️', 'Faster TNT Maker', `1 TNT every ${MAKER_SPEED[m].s}s`, 'maker', m + 1 < MAKER_SPEED.length ? MAKER_SPEED[m + 1].cost : null, m + 1 < MAKER_SPEED.length ? `every ${MAKER_SPEED[m + 1].s}s` : '')
          + upRow('📦', 'TNT Storage', `holds ${MAKER_STORE[s].n}`, 'store', s + 1 < MAKER_STORE.length ? MAKER_STORE[s + 1].cost : null, s + 1 < MAKER_STORE.length ? `holds ${MAKER_STORE[s + 1].n}` : '');
      }
      if (shopTab === 'gear') {
        const p = save.pack, b = save.boots, h = save.helpers;
        body = upRow('🎒', 'Backpack', `carry ${BACKPACK[p].n} rocks`, 'pack', p + 1 < BACKPACK.length ? BACKPACK[p + 1].cost : null, p + 1 < BACKPACK.length ? `carry ${BACKPACK[p + 1].n}` : '')
          + upRow('👢', 'Running Boots', `speed ${BOOTS[b].v}`, 'boots', b + 1 < BOOTS.length ? BOOTS[b + 1].cost : null, b + 1 < BOOTS.length ? `speed ${BOOTS[b + 1].v}` : '')
          + upRow('👷', 'Helper Miners', `${h} helpers (they blast mini TNT and carry rocks to the right line)`, 'helper', h < HELPER_COST.length ? HELPER_COST[h] : null, `${h + 1} helpers`)
          + helperTntRow();
      }
      if (shopTab === 'mines') {
        body = `<p class="mg-small">Every new mine makes all ores worth <b>100,000×</b> more, and rare ores show up more often.</p>`;
        for (let k = 0; k < N_MINES; k++) {
          if (k > save.mine + 2) break;
          const own = k <= save.mine;
          body += `<div class="mg-row ${k === save.mine ? 'mg-here' : ''}"><span class="mg-ic">⛏️</span><b>${k + 1}. ${MINE_NAMES[k]}</b><small>ores ×${fmt(mineMult(k))}</small>
            ${own ? `<span class="mg-done">${k === save.mine ? 'You are here' : 'Done'}</span>` : k === save.mine + 1 ? buyBtn(`mine:${k}`, mineCost(k)) : '<span class="mg-done">🔒</span>'}</div>`;
        }
        if (save.mine + 3 < N_MINES) body += `<p class="mg-small">${N_MINES - save.mine - 3} more mines after that...</p>`;
      }
      showCard(`<h2>🛒 Shop <span class="mg-cash">${money(save.money)}</span></h2>
        <div class="mg-tabs">${tabs.map(([id, l]) => `<button data-a="tab:${id}" class="${id === shopTab ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="mg-list">${body}</div><div class="mg-row-c"><button class="mg-btn alt" data-a="close">Close</button></div>`, 'shop');
    }
    function polishedOf(i: number) { return save.bag[bagKey(i, POLISHED)] ?? 0; }
    function openMuseum() {
      const each = ORES.every((_, i) => polishedOf(i) >= 1);
      const rows = ORES.map((o, i) => `<div class="mg-row"><span class="mg-ore" style="--c:${o.color}"></span><b>${o.name}</b><small>✨ ${polishedOf(i)} polished · pays ${money(statuePay(i) * mult())} a visitor</small>
        <button class="mg-btn sm" data-a="statue:${i}" ${polishedOf(i) >= STATUE_SAME ? '' : 'disabled'}>Build (${STATUE_SAME})</button></div>`).join('');
      showCard(`<h2>🏛️ Museum</h2>
        <p>Give <b>${STATUE_SAME} polished ores</b> of one kind, or <b>1 polished ore of each kind</b>, to build a statue. A visitor comes every <b>2 seconds</b>, buys a ticket and pays for every statue. <b>Better ores make better statues</b> (a uranium statue pays 3,000× a stone one), and statues built in deeper mines are worth more.</p>
        <p><b>${save.statues.length}</b> statues · each visitor pays <b>${money(visitorPays())}</b></p>
        <div class="mg-list">${rows}<div class="mg-row"><span class="mg-ore rainbow"></span><b>Rainbow statue</b><small>1 polished of each of the 8 ores · pays ${money(statuePay(-1) * mult())} a visitor</small><button class="mg-btn sm" data-a="statue:-1" ${each ? '' : 'disabled'}>Build</button></div></div>
        <label class="mg-check"><input type="checkbox" data-a="keep" ${save.keepPolished ? 'checked' : ''}> Keep polished ores for the museum (don't sell them)</label>
        <div class="mg-row-c"><button class="mg-btn alt" data-a="close">Close</button></div>`, 'museum');
    }
    function helpCard() {
      showCard(`<h2>⛏️ Miners Go!</h2>
        <ol class="mg-steps">
          <li>Grab 🧨 TNT from the <b>TNT Maker</b> (top left). It makes 1 every 4 seconds.</li>
          <li>Tap a <b>crack in the mine wall</b> to place the TNT. You're now holding its string!</li>
          <li>Walk the string to the 🔴 <b>STARTER</b>. The string catches fire, and when the fire reaches the TNT... <b>BOOM!</b></li>
          <li>Pick up the rocks and put them in the <b>right ore line</b> (stone in the Stone line, iron in the Iron line...).</li>
          <li>Grab what comes out of the crates and <b>$ SELL</b> it. Raw rocks sell too, but processed ore is worth more!</li>
          <li>Buy new lines, machines, better TNT and deeper mines in the 🛒 <b>Shop</b>. Polish ores to build statues in the 🏛️ <b>Museum</b> (better ores make better statues).</li>
          <li>👷 <b>Helpers</b> come with a tiny TNT maker. They blow up the wall with mini TNT and carry the rocks for you.</li>
        </ol>
        <p>🏆 Goal: get <b>$1 with 100 zeros</b>!</p>
        <p class="mg-small"><span class="for-keys">Move: click where to go, or WASD / arrows. E or Space uses what you're next to. B opens the shop.</span><span class="for-touch">Tap where you want to go, or the thing you want to use.</span></p>
        <div class="mg-row-c"><button class="mg-btn" data-a="close">Let's mine!</button></div>`, 'help');
    }
    function refreshCard() {
      if (cardKind === 'shop') openShop();
      else if (cardKind === 'museum') openMuseum();
      else if (cardKind.startsWith('line:')) openLine(Number(cardKind.slice(5)));
    }
    function pay(cost: number) {
      if (save.money < cost) { sfx.no(); toast('Not enough money yet!'); return false; }
      save.money -= cost; sfx.buy(); return true;
    }
    card.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (!el) return;
      const [a, v] = (el.dataset.a ?? '').split(':');
      const n = Number(v);
      if (a === 'close') { closeCard(); return; }
      if (a === 'keep') { save.keepPolished = (el as HTMLInputElement).checked; persist(); return; }
      if (a === 'tab') { shopTab = v; openShop(); return; }
      if (a === 'line' && pay(ORES[n].unlock)) { save.lines[n].lvl = 0; toast(`🎉 ${ORES[n].name} line built! Now you'll find ${ORES[n].name.toLowerCase()} in the mine.`); }
      if (a === 'up' && save.lines[n].lvl < 4 && pay(stationCost(n, save.lines[n].lvl + 1))) {
        save.lines[n].lvl++;
        if (save.lines[n].lvl === POLISHED) toast(`✨ ${ORES[n].name} gets polished now! Polished ores can go in the 🏛️ museum.`);
      }
      if (a === 'tnt' && save.tnt + 1 < TNT_TYPES.length && pay(TNT_TYPES[save.tnt + 1].cost)) save.tnt++;
      if (a === 'maker' && save.maker + 1 < MAKER_SPEED.length && pay(MAKER_SPEED[save.maker + 1].cost)) save.maker++;
      if (a === 'store' && save.store + 1 < MAKER_STORE.length && pay(MAKER_STORE[save.store + 1].cost)) save.store++;
      if (a === 'pack' && save.pack + 1 < BACKPACK.length && pay(BACKPACK[save.pack + 1].cost)) save.pack++;
      if (a === 'boots' && save.boots + 1 < BOOTS.length && pay(BOOTS[save.boots + 1].cost)) save.boots++;
      if (a === 'helper' && save.helpers < HELPER_COST.length && pay(HELPER_COST[save.helpers])) {
        save.helpers++; syncHelpers();
        toast(save.helpers === 1 ? '👷 Your helper brought a <b>tiny TNT maker</b>! Helpers grab mini TNT and blow up the wall for you.' : `👷 ${save.helpers} helpers! The tiny TNT maker now makes ${miniPerMin(save.helpers)} mini TNT a minute.`);
      }
      if (a === 'htnt' && save.helpers > 0 && save.helperTnt < HELPER_TNT_COST.length && pay(HELPER_TNT_COST[save.helperTnt])) {
        save.helperTnt++; toast(`🧨 Helpers now use <b>mini ${helperTnt().name}</b>: ${miniRocks(save.tnt, save.helperTnt)} rocks a blast.`);
      }
      if (a === 'mine' && n === save.mine + 1 && pay(mineCost(n))) {
        save.mine = n; recordBest(GAME_ID, 'Best mine', n + 1);
        toast(`⛏️ Welcome to <b>${MINE_NAMES[n]}</b>! Every ore is worth ×${fmt(mineMult(n))}.`);
      }
      if (a === 'statue') {
        if (n === -1 && ORES.every((_, i) => polishedOf(i) >= 1)) ORES.forEach((_, i) => { save.bag[bagKey(i, POLISHED)]--; });
        else if (n >= 0 && polishedOf(n) >= STATUE_SAME) save.bag[bagKey(n, POLISHED)] -= STATUE_SAME;
        else return;
        save.statues.push({ ore: n, worth: statuePay(n) * mult() });
        sfx.win(); recordBest(GAME_ID, 'Statues built', save.statues.length);
        toast('🗿 A new statue! Visitors are coming.');
      }
      persist(); refreshCard();
    });
    ov.addEventListener('click', (e) => { if (e.target === ov) closeCard(); });

    wrap.querySelector('.mg-top')!.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'shop') openShop();
      if (a === 'museum') openMuseum();
      if (a === 'help') helpCard();
      if (a === 'mute') { save.muted = !save.muted; muteBtn.textContent = save.muted ? '🔇' : '🔊'; persist(); }
    });

    // ---------- input
    const toWorld = (cx: number, cy: number) => {
      const b = cv.getBoundingClientRect();
      return { x: (cx - b.left) / scale + camX, y: (cy - b.top) / scale + camY };
    };
    cv.addEventListener('pointerdown', (e) => {
      const w = toWorld(e.clientX, e.clientY);
      const hit = actAt(w.x, w.y);
      if (hit) {
        // stand just in front of it (below things on the wall, beside the hoppers)
        let sx = hit.x, sy = hit.y;
        if (hit.act.kind === 'hop') sx = HOP_X - 6;
        if (hit.act.kind === 'crate') sx = CRATE_X + 6;
        target = { x: sx, y: sy, act: hit.act };
      } else target = { x: w.x, y: w.y, act: null };
    });
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); target = null; e.preventDefault(); }
      if ((k === 'e' || k === ' ' || k === 'enter') && !ov.classList.contains('show')) { e.preventDefault(); const n = nearest(); if (n) doAct(n.act); }
      if (k === 'b') { if (cardKind === 'shop') closeCard(); else openShop(); }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    function clampMe() { me.x = clamp(me.x, 20, WW - 20); me.y = clamp(me.y, WALL + 24, WH - 12); }

    // ---------- update
    function update(dt: number) {
      time += dt;
      // TNT maker
      if (save.tntStock < storeCap()) { makerT += dt; if (makerT >= MAKER_SPEED[save.maker].s) { makerT = 0; save.tntStock++; } } else makerT = 0;
      // the helpers' tiny TNT maker
      if (save.helpers > 0 && save.miniStock < MINI_STORE) { miniT += dt; if (miniT >= 60 / miniPerMin(save.helpers)) { miniT = 0; save.miniStock++; } } else miniT = 0;
      // lit mini TNT on the wall
      for (let i = minis.length - 1; i >= 0; i--) {
        const m = minis[i];
        m.t -= dt;
        if (Math.random() < dt * 25) parts.push({ x: SPOTS[m.spot] + 4, y: SPOT_Y - 20, vx: rnd(-30, 30), vy: rnd(-70, -20), t: 0, max: 0.25, c: Math.random() < 0.5 ? '#ffdf4a' : '#ff6a22', r: rnd(1.2, 2.4) });
        if (m.t <= 0) { minis.splice(i, 1); explode(m.spot, true); }
      }

      // moving
      if (me.stun > 0) me.stun -= dt;
      else {
        let dx = 0, dy = 0;
        if (keys.has('a') || keys.has('arrowleft')) dx--;
        if (keys.has('d') || keys.has('arrowright')) dx++;
        if (keys.has('w') || keys.has('arrowup')) dy--;
        if (keys.has('s') || keys.has('arrowdown')) dy++;
        const sp = BOOTS[save.boots].v;
        if (dx || dy) { const l = Math.hypot(dx, dy); me.x += (dx / l) * sp * dt; me.y += (dy / l) * sp * dt; }
        else if (target) {
          const tx = clamp(target.x, 20, WW - 20), ty = clamp(target.y, WALL + 24, WH - 12);
          const d = dist(me.x, me.y, tx, ty);
          if (d < 6 || (target.act && d < 26)) { const a = target.act; target = null; if (a) doAct(a); }
          else { dx = (tx - me.x) / d; dy = (ty - me.y) / d; me.x += dx * Math.min(d, sp * dt); me.y += dy * Math.min(d, sp * dt); }
        }
        me.moving = !!(dx || dy);
        if (dx) me.face = dx > 0 ? 1 : -1;
        if (me.moving) me.walkT += dt;
        clampMe();
      }
      // the string trails behind you
      if (fuse) {
        const last = fuse.pts[fuse.pts.length - 1];
        const d = dist(last.x, last.y, me.x, me.y - 20);
        if (d > 14) { fuse.pts.push({ x: me.x, y: me.y - 20 }); fuse.len += d; }
      }
      // burning strings
      for (let f = burning.length - 1; f >= 0; f--) {
        const b = burning[f];
        b.s -= FUSE_SPEED * dt;
        if (Math.random() < dt * 20) sfx.hiss();
        const sp = pointAt(b, b.s);
        parts.push({ x: sp.x, y: sp.y, vx: rnd(-40, 40), vy: rnd(-80, -20), t: 0, max: 0.3, c: Math.random() < 0.5 ? '#ffdf4a' : '#ff6a22', r: rnd(1.5, 3) });
        for (const t of b.tnts) if (!t.done && b.s <= t.d) { t.done = true; explode(t.spot); }
        if (b.s <= 0) burning.splice(f, 1);
      }
      // auto pickups
      if (me.stun <= 0) {
        for (let i = rocks.length - 1; i >= 0; i--) {
          const r = rocks[i];
          if (r.fly || save.carry.length >= packCap()) continue;
          if (dist(me.x, me.y, r.x, r.y) < 28) { save.carry.push(r.ore); rocks.splice(i, 1); sfx.pick(); }
        }
        if (dist(me.x, me.y, MAKER.x, MAKER.y + 10) < 50) grabTnt(false);
        for (let i = 0; i < N_ORES; i++) {
          if (dist(me.x, me.y, HOP_X, rowY(i)) < 40) feedHopper(i, save.carry);
          if (dist(me.x, me.y, CRATE_X, rowY(i)) < 38) collectCrate(i);
        }
        if (dist(me.x, me.y, SELL.x, SELL.y + 30) < 52) sellAll();
        if (fuse && dist(me.x, me.y, STARTER.x, STARTER.y + 8) < 40) lightFuse();
      }
      // flying rocks
      for (const r of rocks) if (r.fly) { r.fly.t += dt; if (r.fly.t >= r.fly.dur) r.fly = undefined; }
      // lines
      for (let i = 0; i < N_ORES; i++) {
        const l = save.lines[i];
        if (l.lvl < 0) continue;
        hopT[i] -= dt;
        if (hopper[i] > 0 && hopT[i] <= 0) { hopper[i]--; belts[i].push({ ore: i, x: BELT_X0, lvl: -1 }); hopT[i] = 0.3; }
        const items = belts[i];
        for (let k = items.length - 1; k >= 0; k--) {
          const it = items[k];
          const was = it.x;
          it.x += BELT_SPEED * dt;
          for (let s = 0; s <= l.lvl; s++) if (was < STATION_X[s] && it.x >= STATION_X[s]) it.lvl = s;
          if (it.x >= BELT_X1) { l.crate[Math.max(0, it.lvl)]++; items.splice(k, 1); }
        }
      }
      // helpers
      updateHelpers(dt);
      // museum visitors (Tim: 1 person per 2 sec, $10 per statue)
      // They come even before the first statue, so there's always idle income.
      visitorT += dt;
      if (visitorT >= VISITOR_EVERY) {
        visitorT = 0;
        const shirts = ['#4a8aff', '#ff5a8a', '#5ad86a', '#ffb02a', '#a86aff', '#2ac8c8'];
        visitors.push({ x: WW + 20, y: DOOR.y - 8 + rnd(-6, 6), t: 0, shirt: shirts[Math.floor(Math.random() * shirts.length)], skin: ['#f1c9a0', '#c88a5a', '#8a5a3a', '#ffe0c0'][Math.floor(Math.random() * 4)] });
        earn(visitorPays(), DOOR.x + 40, MUSEUM.y - 40, '#ffe06a');
      }
      for (let i = visitors.length - 1; i >= 0; i--) { const v = visitors[i]; v.t += dt; v.x -= 140 * dt; if (v.x < DOOR.x) visitors.splice(i, 1); }
      // effects
      for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.vx *= 0.98; if (p.t > p.max) parts.splice(i, 1); }
      for (let i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; pops[i].y -= 30 * dt; if (pops[i].t <= 0) pops.splice(i, 1); }
      shake = Math.max(0, shake - dt * 40); flash = Math.max(0, flash - dt);
      if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.hidden = true; else if (toastT < 0.4) toastEl.style.opacity = String(toastT / 0.4); }
      saveT += dt; if (saveT > 5) { saveT = 0; persist(); }
    }
    function pointAt(f: Fuse, s: number) {
      let acc = 0;
      for (let i = 1; i < f.pts.length; i++) {
        const a = f.pts[i - 1], b = f.pts[i], d = dist(a.x, a.y, b.x, b.y);
        if (acc + d >= s) { const k = d ? (s - acc) / d : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, i }; }
        acc += d;
      }
      const l = f.pts[f.pts.length - 1];
      return { x: l.x, y: l.y, i: f.pts.length - 1 };
    }
    /** A free crack for a helper's mini TNT: nothing on it, no other helper going there, and not right next to you. */
    function freeSpot(h: Helper): number {
      let best = -1, bd = 1e9;
      SPOTS.forEach((x, i) => {
        if (spotBusy[i] || helpers.some((o) => o !== h && o.blast?.spot === i)) return;
        if (dist(me.x, me.y, x, SPOT_Y + 10) < 140) return;
        const d = dist(h.x, h.y, x, SPOT_Y);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    }
    function goPlace(h: Helper, spot: number) { h.blast = { phase: 'place', spot, x: SPOTS[spot], y: SPOT_Y + 22 }; }
    function updateHelpers(dt: number) {
      for (const h of helpers) {
        h.step += dt;
        let tx: number | null = null, ty = 0;
        if (h.blast) { tx = h.blast.x; ty = h.blast.y; }
        else if (h.dest) { tx = h.dest.x; ty = h.dest.y; }
        else if (h.target) {
          if (!rocks.includes(h.target)) h.target = null;
          else { tx = h.target.x; ty = h.target.y; }
        }
        if (!h.dest && !h.target && !h.blast) {
          const freeRocks = rocks.some((r) => !r.claimed && !r.fly);
          if (h.carry.length >= 4 || (h.carry.length && !freeRocks)) {
            const ore = h.carry[0];
            h.dest = unlocked(ore) ? { x: HOP_X - 4, y: rowY(ore), kind: 'hop', ore } : { x: SELL.x, y: SELL.y + 30, kind: 'sell', ore };
          } else if (freeRocks) {
            let best: Rock | null = null, bd = 1e9;
            for (const r of rocks) { if (r.claimed || r.fly) continue; const d = dist(h.x, h.y, r.x, r.y); if (d < bd) { bd = d; best = r; } }
            if (best) { best.claimed = true; h.target = best; }
          } else if (h.mini || save.miniStock > 0) {
            // Tim's page: helpers take mini TNT, place it and blow it up
            const spot = freeSpot(h);
            if (spot >= 0) {
              if (h.mini) goPlace(h, spot);
              else h.blast = { phase: 'fetch', spot, x: MINI_MAKER.x + rnd(-14, 14), y: MINI_MAKER.y + 34 };
            }
          }
          continue;
        }
        if (tx === null) continue;
        const d = dist(h.x, h.y, tx, ty);
        if (d < 8) {
          if (h.blast) {
            const b = h.blast;
            if (b.phase === 'fetch') {
              if (save.miniStock > 0) { save.miniStock--; h.mini = true; sfx.pick(); }
              if (h.mini) { const spot = spotBusy[b.spot] ? freeSpot(h) : b.spot; if (spot >= 0) goPlace(h, spot); else h.blast = null; } else h.blast = null;
            } else if (b.phase === 'place') {
              if (spotBusy[b.spot]) { const spot = freeSpot(h); if (spot >= 0) goPlace(h, spot); else h.blast = null; }
              else {
                spotBusy[b.spot] = true; h.mini = false; minis.push({ spot: b.spot, t: MINI_FUSE }); sfx.place();
                pops.push({ x: b.x, y: b.y - 70, t: 0.9, text: 'Fire in the hole!', c: '#ffb04a' });
                const side = b.x < WW / 2 ? 1 : -1; // run away from the wall
                h.blast = { phase: 'away', spot: b.spot, x: clamp(b.x + side * 70, 30, WW - 30), y: SPOT_Y + 150 };
              }
            } else h.blast = null;
          } else if (h.target) { const i = rocks.indexOf(h.target); if (i >= 0) { h.carry.push(h.target.ore); rocks.splice(i, 1); } h.target = null; }
          else if (h.dest) {
            if (h.dest.kind === 'hop') feedHopper(h.dest.ore, h.carry);
            else { let tot = 0; for (let k = h.carry.length - 1; k >= 0; k--) if (!unlocked(h.carry[k])) { tot += value(h.carry[k], -1); h.carry.splice(k, 1); } if (tot) earn(tot, SELL.x, SELL.y - 60); }
            h.dest = null;
          }
        } else { const sp = h.blast?.phase === 'away' ? 190 : 150; h.x += ((tx - h.x) / d) * Math.min(d, sp * dt); h.y += ((ty - h.y) / d) * Math.min(d, sp * dt); }
      }
    }

    // ---------- draw
    function draw() {
      const fit = Math.min(W / WW, H / WH);
      scale = Math.max(fit, Math.min(Math.min(W, H) / 600, 1.1), Math.min(H / WH, W / 420));
      const vw = W / scale, vh = H / scale;
      const wantX = vw >= WW ? (WW - vw) / 2 : clamp(me.x - vw / 2, 0, WW - vw);
      const wantY = vh >= WH ? (WH - vh) / 2 : clamp(me.y - vh / 2, 0, WH - vh);
      camX += (wantX - camX) * 0.15; camY += (wantY - camY) * 0.15;
      if (Math.abs(wantX - camX) > 600) camX = wantX;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#1a120c'; ctx.fillRect(0, 0, W, H);
      const sx = shake ? rnd(-shake, shake) : 0, sy = shake ? rnd(-shake, shake) : 0;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (-camX * scale + sx), dpr * (-camY * scale + sy));

      // ground
      ctx.fillStyle = '#c9a26b'; ctx.fillRect(0, 0, WW, WH);
      ctx.fillStyle = '#b8915c'; for (let i = 0; i < 60; i++) { const x = (i * 211) % WW, y = WALL + ((i * 137) % (WH - WALL)); ctx.beginPath(); ctx.ellipse(x, y, 14, 5, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#a9a39a'; ctx.beginPath(); ctx.roundRect(100, 312, 830, 490, 14); ctx.fill(); // factory floor
      ctx.strokeStyle = '#8a847a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.07)'; for (let x = 120; x < 930; x += 40) { ctx.beginPath(); ctx.moveTo(x, 324); ctx.lineTo(x, 800); ctx.stroke(); }

      ctx.drawImage(wall(), 0, 0, WW, WALL + 20);
      // cracks / blast spots
      SPOTS.forEach((x, i) => {
        ctx.fillStyle = '#20160e'; ctx.beginPath(); ctx.moveTo(x - 30, SPOT_Y + 8); ctx.quadraticCurveTo(x - 26, SPOT_Y - 40, x, SPOT_Y - 44); ctx.quadraticCurveTo(x + 26, SPOT_Y - 40, x + 30, SPOT_Y + 8); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#5a4026'; ctx.lineWidth = 3; ctx.stroke();
        const m = minis.find((v) => v.spot === i);
        if (m) { tntStick(x, SPOT_Y - 2, 0.5); label(`${Math.ceil(m.t)}`, x, SPOT_Y - 30, '#ffdf4a', 13); }
        else if (spotBusy[i]) tntStick(x, SPOT_Y - 6, 1);
        else if (save.tntHeld > 0) { ctx.strokeStyle = `rgba(255,230,90,${0.5 + Math.sin(time * 5) * 0.3})`; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(x, SPOT_Y - 12, 34, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      });

      drawMaker(); drawMiniMaker(); drawStarter(); drawLines(); drawSell(); drawShop(); drawMuseum();

      // rocks
      for (const r of rocks) {
        if (r.fly) {
          const k = r.fly.t / r.fly.dur, x = r.fly.x0 + (r.x - r.fly.x0) * k, y = r.fly.y0 + (r.y - r.fly.y0) * k - Math.sin(k * Math.PI) * r.fly.h;
          rockShape(ctx, x, y, 10, r.ore, r.x);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(r.x, r.y + 7, 11, 4, 0, 0, 7); ctx.fill();
          rockShape(ctx, r.x, r.y, 10, r.ore, r.x);
        }
      }
      // strings
      const strings = [...burning, ...(fuse ? [fuse] : [])];
      for (const f of strings) {
        ctx.strokeStyle = '#f4ead0'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        const end = f.burning ? pointAt(f, f.s) : null;
        ctx.beginPath(); ctx.moveTo(f.pts[0].x, f.pts[0].y);
        const upto = end ? end.i : f.pts.length;
        for (let i = 1; i < upto; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
        if (end) ctx.lineTo(end.x, end.y); else ctx.lineTo(me.x + me.face * 10, me.y - 26);
        ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#f4ead0'; ctx.lineWidth = 2.6; ctx.stroke();
        if (end) { // burnt part + spark
          ctx.beginPath(); ctx.moveTo(end.x, end.y); for (let i = end.i; i < f.pts.length; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
          ctx.strokeStyle = 'rgba(30,20,10,.5)'; ctx.lineWidth = 2; ctx.stroke();
          ctx.fillStyle = '#fff6a0'; ctx.beginPath(); ctx.arc(end.x, end.y, 5 + Math.sin(time * 40) * 2, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,140,30,.4)'; ctx.beginPath(); ctx.arc(end.x, end.y, 12, 0, 7); ctx.fill();
        }
      }
      // helpers + you + visitors
      for (const h of helpers) {
        person(ctx, h, time, '#ff8a22', '#e8b890', 'helper', 0.85);
        h.carry.forEach((o, k) => rockShape(ctx, h.x - 6 + (k % 2) * 12, h.y - 58 - Math.floor(k / 2) * 10, 6, o, k));
        if (h.mini) tntStick(h.x + 12, h.y - 24, 0.32);
      }
      for (const v of visitors) person(ctx, v, time, v.shirt, v.skin, 'none', 0.8);
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        const g = gait('miner' + o.id, v.x, v.y, time, 56);
        drawBlocky(ctx, v.x, v.y + 1, 56, { ...lookOf(o.char), hat: '#ffcc22', hatKind: 'cap' }, { walk: g, look: g.side * g.amount * 0.8, back: g.back });
        nameTag(ctx, o, v.x, v.y - 64, 13);
      }
      person(ctx, me, time, '#3a7ad8', '#f1c9a0', 'hard');
      if (me.stun > 0) { ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💫', me.x + Math.sin(time * 10) * 8, me.y - 70); }
      // what you carry
      const c = save.carry;
      const show = Math.min(c.length, 8);
      for (let k = 0; k < show; k++) rockShape(ctx, me.x - 9 + (k % 2) * 18, me.y - 68 - Math.floor(k / 2) * 13, 8, c[c.length - show + k], k + 1);
      if (c.length > 8) label(`×${c.length}`, me.x + 26, me.y - 76, '#fff', 13);
      if (save.tntHeld > 0) { tntStick(me.x - 18 * me.face, me.y - 26, 0.55); if (save.tntHeld > 1) label(`${save.tntHeld}`, me.x - 30 * me.face, me.y - 40, '#fff', 12); }

      // particles + pops
      for (const p of parts) { ctx.globalAlpha = 1 - p.t / p.max; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (const p of pops) { ctx.globalAlpha = Math.min(1, p.t * 2); label(p.text, p.x, p.y, p.c, 18); }
      ctx.globalAlpha = 1;
      // what E will do
      const n = !ov.classList.contains('show') ? nearest() : null;
      if (n) label(`${'ontouchstart' in window ? '' : '[E] '}${n.label}`, n.x, n.y - 46, '#fff', 15);
      if (target && !target.act) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(target.x, target.y, 12, 5, 0, 0, 7); ctx.stroke(); }

      if (flash > 0) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = `rgba(255,240,200,${flash})`; ctx.fillRect(0, 0, W, H); }
    }
    function label(t: string, x: number, y: number, c: string, size: number) {
      ctx.font = `900 ${size}px ui-rounded, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,12,6,.85)'; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y);
      ctx.textBaseline = 'alphabetic';
    }
    function tntStick(x: number, y: number, s: number) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      for (const dx of [-9, 0, 9]) { ctx.fillStyle = '#e8302a'; ctx.beginPath(); ctx.roundRect(dx - 4.5, -16, 9, 30, 3); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(-14, -4, 28, 5);
      ctx.fillStyle = '#fff'; ctx.font = '900 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TNT', 0, 10);
      ctx.restore();
    }
    function drawMaker() {
      const { x, y } = MAKER;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillStyle = '#5a6a7a'; ctx.beginPath(); ctx.roundRect(x - 44, y - 50, 88, 70, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3a4a5a'; ctx.fillRect(x + 16, y - 78, 16, 30); ctx.strokeRect(x + 16, y - 78, 16, 30);
      if (save.tntStock < storeCap()) for (let i = 0; i < 3; i++) { const k = (time * 0.6 + i / 3) % 1; ctx.fillStyle = `rgba(220,220,220,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(x + 24 + Math.sin(k * 6) * 5, y - 82 - k * 40, 6 + k * 10, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#ffcc22'; ctx.font = '900 12px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TNT MAKER', x, y - 32);
      const prog = save.tntStock >= storeCap() ? 1 : makerT / MAKER_SPEED[save.maker].s;
      ctx.fillStyle = '#22282e'; ctx.fillRect(x - 34, y - 24, 68, 8); ctx.fillStyle = '#ff6a3a'; ctx.fillRect(x - 34, y - 24, 68 * prog, 8);
      for (let i = 0; i < Math.min(save.tntStock, 6); i++) tntStick(x - 26 + (i % 3) * 26, y + 2 + Math.floor(i / 3) * -4, 0.42);
      label(`${save.tntStock}/${storeCap()}`, x, y + 30, '#fff', 13);
    }
    function drawMiniMaker() {
      if (!save.helpers) return;
      const { x, y } = MINI_MAKER;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillStyle = '#ff8a22'; ctx.beginPath(); ctx.roundRect(x - 26, y - 26, 52, 40, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5a3a1a'; ctx.fillRect(x + 8, y - 40, 9, 15); ctx.strokeRect(x + 8, y - 40, 9, 15);
      if (save.miniStock < MINI_STORE) { const k = (time * 0.8) % 1; ctx.fillStyle = `rgba(220,220,220,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(x + 12, y - 44 - k * 24, 4 + k * 6, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.font = '900 8px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MINI TNT', x, y - 14);
      const prog = save.miniStock >= MINI_STORE ? 1 : miniT / (60 / miniPerMin(save.helpers));
      ctx.fillStyle = '#22282e'; ctx.fillRect(x - 20, y - 10, 40, 5); ctx.fillStyle = '#ffdf4a'; ctx.fillRect(x - 20, y - 10, 40 * prog, 5);
      for (let i = 0; i < Math.min(save.miniStock, 4); i++) tntStick(x - 15 + i * 10, y + 4, 0.24);
      label(`${save.miniStock}/${MINI_STORE}`, x, y + 24, '#fff', 11);
    }
    function drawStarter() {
      const { x, y } = STARTER;
      const pressed = burning.length > 0;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillStyle = '#7a4e24'; ctx.beginPath(); ctx.roundRect(x - 26, y - 14, 52, 32, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#555'; ctx.fillRect(x - 3, y - 40 + (pressed ? 14 : 0), 6, 28); ctx.strokeRect(x - 3, y - 40 + (pressed ? 14 : 0), 6, 28);
      ctx.fillStyle = '#e8302a'; ctx.beginPath(); ctx.roundRect(x - 18, y - 46 + (pressed ? 14 : 0), 36, 9, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffdf8a'; ctx.font = '900 10px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('STARTER', x, y + 8);
      if (fuse) { ctx.strokeStyle = `rgba(255,80,60,${0.5 + Math.sin(time * 6) * 0.4})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 6, 40, 0, 7); ctx.stroke(); }
    }
    function drawLines() {
      for (let i = 0; i < N_ORES; i++) {
        const y = rowY(i), o = ORES[i], l = save.lines[i];
        const on = l.lvl >= 0;
        ctx.globalAlpha = on ? 1 : 0.55;
        // belt
        ctx.fillStyle = '#3a3a40'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(BELT_X0, y - 12, BELT_X1 - BELT_X0, 24, 10); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#55555e'; ctx.lineWidth = 2;
        const off = on ? (time * BELT_SPEED) % 20 : 0;
        for (let x = BELT_X0 + 8 + off; x < BELT_X1 - 6; x += 20) { ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10); ctx.stroke(); }
        // stations
        for (let s = 0; s < 5; s++) {
          const x = STATION_X[s], has = s <= l.lvl;
          ctx.globalAlpha = has ? 1 : on ? 0.35 : 0.2;
          ctx.fillStyle = has ? ['#7a8a9a', '#5a9ad8', '#d86a3a', '#9a6ad8', '#f0d060'][s] : '#888';
          ctx.strokeStyle = INK; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(x - 22, y - 24, 44, 22, 5); ctx.fill(); ctx.stroke();
          ctx.fillRect(x - 22, y + 6, 6, 16); ctx.fillRect(x + 16, y + 6, 6, 16);
          ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(has ? STATION_EMOJI[s] : '🔒', x, y - 8);
          if (has && on && belts[i].length) { // busy machine wiggles
            ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - 18, y - 24 + Math.abs(Math.sin(time * 10 + s)) * 4, 36, 3);
          }
        }
        ctx.globalAlpha = on ? 1 : 0.85;
        // hopper
        ctx.fillStyle = o.color; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(HOP_X - 32, y - 22); ctx.lineTo(HOP_X + 32, y - 22); ctx.lineTo(HOP_X + 18, y + 14); ctx.lineTo(HOP_X - 18, y + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = o.dark; ctx.fillRect(HOP_X - 26, y - 20, 52, 6);
        label(on ? o.name : `🔒 ${money(o.unlock)}`, HOP_X, y + 1, on ? '#fff' : '#ffe08a', on ? 12 : 11);
        if (hopper[i] > 0) label(`${hopper[i]}`, HOP_X + 34, y - 18, '#fff', 11);
        // crate
        ctx.globalAlpha = on ? 1 : 0.4;
        ctx.fillStyle = '#b07a3a'; ctx.beginPath(); ctx.roundRect(CRATE_X - 26, y - 20, 52, 40, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#7a4e24'; ctx.beginPath(); ctx.moveTo(CRATE_X - 26, y); ctx.lineTo(CRATE_X + 26, y); ctx.moveTo(CRATE_X - 26, y - 20); ctx.lineTo(CRATE_X + 26, y + 20); ctx.stroke();
        const inCrate = l.crate.reduce((a, b) => a + b, 0);
        if (inCrate) { oreItem(ctx, CRATE_X, y - 22, 9, i, Math.max(...l.crate.map((v, k) => (v ? k : 0))), time); label(`${inCrate}`, CRATE_X + 24, y - 22, '#fff', 13); }
        ctx.globalAlpha = 1;
        for (const it of belts[i]) oreItem(ctx, it.x, y - 2, 9, it.ore, it.lvl, time);
      }
      label('Rocks in the hopper → machines → crate. Tap a line to upgrade it.', 515, 323, '#fff', 12);
    }
    function drawSell() {
      const { x, y } = SELL;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillStyle = '#7a4e24'; ctx.fillRect(x - 56, y - 60, 6, 70); ctx.fillRect(x + 50, y - 60, 6, 70);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#3ab84a'; ctx.beginPath(); ctx.moveTo(x - 62 + i * 21, y - 62); ctx.lineTo(x - 41 + i * 21, y - 62); ctx.lineTo(x - 41 + i * 21, y - 44); ctx.quadraticCurveTo(x - 51 + i * 21, y - 36, x - 62 + i * 21, y - 44); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#c8945a'; ctx.beginPath(); ctx.roundRect(x - 60, y - 6, 120, 30, 4); ctx.fill(); ctx.stroke();
      label('$ SELL', x, y + 10, '#7dff6a', 18);
    }
    function drawShop() {
      const { x, y } = SHOP;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillStyle = '#7a4e24'; ctx.fillRect(x - 4, y - 10, 8, 50); ctx.strokeRect(x - 4, y - 10, 8, 50);
      ctx.fillStyle = '#e8c890'; ctx.beginPath(); ctx.roundRect(x - 52, y - 40, 104, 40, 6); ctx.fill(); ctx.stroke();
      ctx.font = '900 18px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.fillText('🛒 SHOP', x, y - 14);
    }
    function drawMuseum() {
      const { x, y, w, h } = MUSEUM;
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.fillStyle = '#e8e0d0'; ctx.fillRect(x, y + 20, w, h - 20); ctx.strokeRect(x, y + 20, w, h - 20);
      ctx.fillStyle = '#d8ccb4'; ctx.beginPath(); ctx.moveTo(x - 10, y + 22); ctx.lineTo(x + w / 2, y - 20); ctx.lineTo(x + w + 10, y + 22); ctx.closePath(); ctx.fill(); ctx.stroke();
      label('MUSEUM', x + w / 2, y + 8, '#ffe08a', 14);
      ctx.fillStyle = '#4a3020'; ctx.beginPath(); ctx.roundRect(DOOR.x - 16, y + 24, 32, 36, [14, 14, 0, 0]); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 6; i++) { const cx = x + 18 + i * 41; if (Math.abs(cx - DOOR.x) < 24) continue; ctx.fillStyle = '#f4f0e8'; ctx.fillRect(cx - 5, y + 24, 10, 36); ctx.strokeRect(cx - 5, y + 24, 10, 36); }
      // statues inside, shown through the big hall
      ctx.fillStyle = '#c8bca4'; ctx.fillRect(x + 8, y + 70, w - 16, h - 80); ctx.strokeRect(x + 8, y + 70, w - 16, h - 80);
      const st = save.statues;
      const per = 6, shown = st.slice(-18);
      shown.forEach((s, k) => {
        const cx = x + 28 + (k % per) * 37, cy = y + 120 + Math.floor(k / per) * 50;
        ctx.fillStyle = '#8a8478'; ctx.fillRect(cx - 12, cy, 24, 10); ctx.strokeRect(cx - 12, cy, 24, 10);
        const col = s.ore < 0 ? `hsl(${(time * 60 + k * 40) % 360},80%,65%)` : ORES[s.ore].color;
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy - 26, 6, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(cx - 7, cy - 20, 14, 20, 3); ctx.fill(); ctx.stroke();
        if (s.ore >= 0 && Math.sin(time * 3 + k) > 0.7) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + 6, cy - 30, 1.8, 0, 7); ctx.fill(); }
      });
      if (!st.length) { label('No statues yet', x + w / 2, y + 140, '#fff', 13); label('Bring polished ores!', x + w / 2, y + 160, '#fff', 12); }
      else label(`${st.length} statue${st.length > 1 ? 's' : ''} · ${money(visitorPays())} a visitor`, x + w / 2, y + h - 18, '#ffe08a', 12);
    }

    // ---------- HUD
    function hint(): string {
      if (fuse) return '🔴 Take the string to the STARTER to light it!';
      if (burning.length) return '🔥 Stand back!';
      if (save.carry.length) {
        const wrong = save.carry.filter((o) => !unlocked(o));
        return wrong.length === save.carry.length ? '$ Sell your rocks, or buy that ore\'s line in the 🛒 shop.' : '➡️ Put each rock in its matching ore line (left side), or $ sell them raw.';
      }
      if (rocks.some((r) => !r.fly)) return '🪨 Pick up the rocks!';
      const crates = save.lines.some((l) => l.crate.some((v) => v > 0));
      if (crates) return '📦 Grab the ores from the crates (right side), then $ SELL them.';
      if (Object.keys(save.bag).some((k) => save.bag[k] > 0 && (!save.keepPolished || !k.endsWith(':4')))) return '$ Sell your ores at the SELL stand!';
      if (save.tntHeld > 0) return '🧨 Tap a crack in the mine wall to place TNT.';
      return '🧨 Grab TNT from the TNT Maker (top left).';
    }
    let hudT = 0;
    function hud() {
      $('money').textContent = money(save.money);
      $('mine').textContent = `⛏️ ${MINE_NAMES[save.mine]}`;
      const bagN = Object.values(save.bag).reduce((a, b) => a + b, 0);
      $('carry').textContent = `🧨 ${save.tntHeld}  🪨 ${save.carry.length}/${packCap()}${bagN ? `  💰 ${bagN}` : ''}`;
      // the bar fills up for the next small goal
      const pct = save.won ? 100 : Math.max(0, Math.min(100, ((Math.log10(Math.max(1, save.money)) - save.steps * STEP_ZEROS) / STEP_ZEROS) * 100));
      ($('goalbar') as HTMLElement).style.width = `${pct}%`;
      const zeros = save.money >= 1 ? Math.floor(Math.log10(save.money)) : 0;
      $('goal').textContent = save.won ? '🏆 You reached a googol!' : `Next prize at ${money(stepAt(save.steps + 1))} · ${zeros} of 100 zeros`;
      $('hint').textContent = hint();
    }

    let raf = 0, last = performance.now();
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      update(dt); draw();
      friends.score(save.earned - startEarned);
      friends.share({ x: Math.round(me.x), y: Math.round(me.y), m: me.moving ? 1 : 0 });
      hudT -= dt; if (hudT <= 0) { hudT = 0.15; hud(); }
      raf = requestAnimationFrame(frame);
    }

    // finish anything that was mid-belt when the game was closed
    function packUp() {
      save.ground = rocks.slice(0, 160).map((r) => ({ x: r.x, y: r.y, ore: r.ore }));
      for (const h of helpers) { save.carry.push(...h.carry.splice(0)); }
    }
    const onSave = () => { packUp(); persist(); };
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);
    const autoSave = setInterval(() => { save.ground = rocks.slice(0, 160).map((r) => ({ x: r.x, y: r.y, ore: r.ore })); }, 4000);

    if (!save.seenHelp) { save.seenHelp = true; helpCard(); }
    hud();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __mg?: unknown }).__mg = { save, me, rocks, explode, helpers, minis, get fuse() { return fuse; } };
    void onExit;

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(autoSave);
      stopGifts();
      friends.close();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onSave);
      window.removeEventListener('games:save', onSave);
      // ores still on the belts land in their crates
      belts.forEach((items, i) => { save.lines[i].crate[Math.max(0, save.lines[i].lvl)] += items.length + hopper[i]; });
      // TNT on the wall goes back in your pocket
      save.tntHeld += spotBusy.filter(Boolean).length - minis.length;
      // mini TNT on the wall or in a helper's hand goes back in the tiny maker
      save.miniStock = Math.min(MINI_STORE, save.miniStock + minis.length + helpers.filter((h) => h.mini).length);
      onSave();
      sfx.close();
    };
  },
};

export default game;
