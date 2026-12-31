// Trade Winds: sail a little ship between 8 island ports, buy goods cheap and sell them where they're wanted,
// take delivery jobs, blast pirates and grow from a dinghy to the Golden Flagship (original code, places and art,
// all drawn in code). Rise from Deckhand to Legend of the Seas, sink Pirate Queen Morwenna, and buy the Golden Lighthouse.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { nameTag, together } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { onBoost, pile } from '../../hub/boosts';

/** Advanced mode's power cards. They last until you leave the game. */
const CARDS: Card[] = [
  { id: 'dmg', icon: '💥', name: 'Hot cannonballs', note: 'Your cannons hit 20% harder.' },
  { id: 'load', icon: '⏱️', name: 'Quick crew', note: 'Load your cannons 12% faster.' },
  { id: 'guns', icon: '🔱', name: 'One more cannon', note: 'One more cannonball on each side.', max: 3 },
  { id: 'sail', icon: '💨', name: 'Good wind', note: 'Sail 8% faster.' },
  { id: 'plank', icon: '🔨', name: 'Ship’s carpenter', note: 'Your ship fixes itself bit by bit.', max: 4 },
  { id: 'haggle', icon: '🗣️', name: 'Smooth talker', note: 'Sell everything for 6% more.' },
  { id: 'hook', icon: '🪝', name: 'Long hook', note: 'Grab crates from farther away.', max: 3 },
];

const GAME_ID = 'trade-winds';
const SAVE_KEY = 'trade-winds-v1';
const INK = '#1a1a2a';
const WORLD_W = 4200, WORLD_H = 3000;
const LIGHTHOUSE = 50000;

type GId = 'fish' | 'fruit' | 'spice' | 'tea' | 'cocoa' | 'silk' | 'gems' | 'pearls';
const GOODS: { id: GId; name: string; e: string; base: number }[] = [
  { id: 'fish', name: 'Fish', e: '🐟', base: 10 },
  { id: 'fruit', name: 'Fruit', e: '🍍', base: 14 },
  { id: 'spice', name: 'Spices', e: '🌶️', base: 38 },
  { id: 'tea', name: 'Tea', e: '🍵', base: 52 },
  { id: 'cocoa', name: 'Cocoa', e: '🍫', base: 68 },
  { id: 'silk', name: 'Silk', e: '🧵', base: 90 },
  { id: 'gems', name: 'Gems', e: '💎', base: 160 },
  { id: 'pearls', name: 'Pearls', e: '🦪', base: 220 },
];
const GOOD = Object.fromEntries(GOODS.map((g) => [g.id, g])) as Record<GId, (typeof GOODS)[number]>;

interface Port { id: string; name: string; x: number; y: number; r: number; makes: GId[]; wants: GId[]; color: string; roof: string }
const PORTS: Port[] = [
  { id: 'pebble', name: 'Pebble Harbor', x: 900, y: 1500, r: 150, makes: ['fish', 'fruit'], wants: ['silk', 'cocoa'], color: '#5ab84a', roof: '#d84a3a' },
  { id: 'spice', name: 'Spice Cove', x: 1700, y: 900, r: 130, makes: ['spice'], wants: ['fish', 'tea'], color: '#c8a84a', roof: '#e07a1a' },
  { id: 'teacup', name: 'Teacup Isle', x: 2500, y: 600, r: 120, makes: ['tea'], wants: ['cocoa', 'gems'], color: '#6ac86a', roof: '#3a8ad8' },
  { id: 'silk', name: 'Silkwind Bay', x: 3400, y: 900, r: 140, makes: ['silk'], wants: ['spice', 'pearls'], color: '#8ad86a', roof: '#c84ab8' },
  { id: 'gem', name: 'Gemrock Port', x: 3500, y: 2100, r: 150, makes: ['gems'], wants: ['fruit', 'fish'], color: '#8a8a9a', roof: '#6a4ad8' },
  { id: 'cocoa', name: 'Cocoa Keys', x: 2300, y: 2400, r: 130, makes: ['cocoa', 'fruit'], wants: ['silk', 'tea'], color: '#4ab84a', roof: '#8a4a2a' },
  { id: 'pearl', name: 'Pearl Lagoon', x: 1200, y: 2500, r: 120, makes: ['pearls'], wants: ['gems', 'spice'], color: '#e8d48a', roof: '#ff8ab8' },
  { id: 'frost', name: 'Frostfjord', x: 500, y: 500, r: 140, makes: ['fish', 'gems'], wants: ['cocoa', 'tea', 'fruit'], color: '#e8f0ff', roof: '#4a6ab8' },
];
const SKULL = { x: 3900, y: 2750, r: 110 }; // Pirate Queen's reef

interface ShipDef { id: number; name: string; cargo: number; hp: number; speed: number; guns: number; price: number; sail: string }
const SHIPS: ShipDef[] = [
  { id: 0, name: 'Dinghy', cargo: 10, hp: 60, speed: 150, guns: 1, price: 0, sail: '#fff8e0' },
  { id: 1, name: 'Sloop', cargo: 22, hp: 110, speed: 175, guns: 2, price: 1500, sail: '#ffe0a0' },
  { id: 2, name: 'Brig', cargo: 40, hp: 180, speed: 180, guns: 3, price: 5000, sail: '#ffd0d0' },
  { id: 3, name: 'Frigate', cargo: 70, hp: 280, speed: 200, guns: 4, price: 14000, sail: '#d0e8ff' },
  { id: 4, name: 'Galleon', cargo: 120, hp: 420, speed: 190, guns: 6, price: 35000, sail: '#f0d0ff' },
  { id: 5, name: 'Golden Flagship', cargo: 200, hp: 650, speed: 225, guns: 8, price: 90000, sail: '#ffe86a' },
];
const RANKS: [number, string][] = [[0, 'Deckhand'], [2000, 'Sailor'], [8000, 'Captain'], [25000, 'Commodore'], [60000, 'Admiral'], [150000, 'Legend of the Seas']];
type UpId = 'armor' | 'sails' | 'cannon' | 'hold';
const UPS: { id: UpId; name: string; e: string; desc: string; base: number }[] = [
  { id: 'armor', name: 'Iron Plates', e: '🛡️', desc: '+15% hull', base: 300 },
  { id: 'sails', name: 'Silk Sails', e: '⛵', desc: '+7% speed', base: 350 },
  { id: 'cannon', name: 'Big Cannons', e: '💥', desc: '+20% cannon damage', base: 400 },
  { id: 'hold', name: 'Bigger Hold', e: '📦', desc: '+15% cargo space', base: 300 },
];

interface Job { good: GId; qty: number; to: string; pay: number }
interface Save {
  gold: number; ship: number; hp: number; cargo: Partial<Record<GId, number>>; paid: Partial<Record<GId, number>>; x: number; y: number; ang: number; day: number;
  port: string; earned: number; sunk: number; queen: boolean; lighthouse: boolean; jobs: Job[]; ups: Partial<Record<UpId, number>>; muted: boolean;
  prices: Record<string, Partial<Record<GId, number>>>; visited: string[]; trips: number;
}
function freshSave(): Save {
  return { gold: 150, ship: 0, hp: 60, cargo: {}, paid: {}, x: 1080, y: 1500, ang: 0, day: 1, port: 'pebble', earned: 0, sunk: 0, queen: false, lighthouse: false, jobs: [], ups: {}, muted: false, prices: {}, visited: ['pebble'], trips: 0 };
}
function loadSave(): Save {
  try { return { ...freshSave(), ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return freshSave(); }
}

function makeSfx(save: Save) {
  let ac: AudioContext | null = null;
  const tone = (f: number, d: number, type: OscillatorType = 'sine', v = 0.08, slide = 0, delay = 0) => {
    if (save.muted) return;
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
    boom: () => { tone(110, 0.35, 'sawtooth', 0.1, -60); tone(60, 0.4, 'square', 0.06, -20); },
    hit: () => tone(200, 0.2, 'square', 0.07, -120),
    splash: () => tone(500, 0.2, 'sine', 0.04, -350),
    cast: () => { tone(900, 0.25, 'sine', 0.04, -500); tone(300, 0.15, 'sine', 0.04, -150, 0.25); },
    bite: () => { tone(700, 0.08, 'triangle', 0.07); tone(900, 0.1, 'triangle', 0.07, 0, 0.1); },
    coin: () => { tone(1200, 0.07, 'square', 0.04); tone(1600, 0.09, 'square', 0.04, 0, 0.06); },
    bell: () => { tone(880, 0.6, 'sine', 0.07); tone(1320, 0.6, 'sine', 0.04, 0, 0.02); },
    sink: () => [300, 240, 180, 120].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, -40, i * 0.12)),
    win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.12)),
    close() { void ac?.close(); },
  };
}

function hash(x: number, y: number) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, s: number, hull: string, sail: string, tier: number, flag: string, sails = 1, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
  const L = 26 + tier * 5, Wd = 11 + tier * 1.6;
  // wake
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.moveTo(-L, -Wd * 0.6); ctx.lineTo(-L - 20 * sails, -Wd - 6 * sails); ctx.lineTo(-L - 20 * sails, Wd + 6 * sails); ctx.lineTo(-L, Wd * 0.6); ctx.fill();
  // hull
  ctx.beginPath(); ctx.moveTo(L + 8, 0); ctx.quadraticCurveTo(L, -Wd, 0, -Wd); ctx.lineTo(-L, -Wd * 0.8); ctx.lineTo(-L, Wd * 0.8); ctx.lineTo(0, Wd); ctx.quadraticCurveTo(L, Wd, L + 8, 0);
  ctx.fillStyle = hull; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(L - 2, 0); ctx.quadraticCurveTo(L - 6, -Wd + 3, 0, -Wd + 3); ctx.lineTo(-L + 3, -Wd * 0.8 + 3); ctx.lineTo(-L + 3, Wd * 0.8 - 3); ctx.lineTo(0, Wd - 3); ctx.quadraticCurveTo(L - 6, Wd - 3, L - 2, 0);
  ctx.fillStyle = '#c8945a'; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 1; for (let i = -L + 8; i < L - 4; i += 6) { ctx.beginPath(); ctx.moveTo(i, -Wd + 4); ctx.lineTo(i, Wd - 4); ctx.stroke(); }
  // cannons along the sides
  ctx.fillStyle = '#2a2a3a';
  const guns = Math.min(4, Math.ceil((tier + 1) / 1.5));
  for (let i = 0; i < guns; i++) { const gx = -L * 0.5 + (i * L) / Math.max(1, guns); ctx.fillRect(gx - 2, -Wd - 3, 5, 4); ctx.fillRect(gx - 2, Wd - 1, 5, 4); }
  // masts and sails (seen from above: a curved sail across the ship)
  const masts = tier >= 3 ? 3 : tier >= 1 ? 2 : 1;
  for (let m = 0; m < masts; m++) {
    const mx = masts === 1 ? 2 : -L * 0.45 + (m * L * 0.95) / (masts - 1);
    const bulge = 3 + 9 * sails + Math.sin(t * 3 + m) * 0.8;
    ctx.beginPath(); ctx.moveTo(mx, -Wd - 6); ctx.quadraticCurveTo(mx + bulge * 1.6, 0, mx, Wd + 6); ctx.lineTo(mx - 3, Wd + 6); ctx.quadraticCurveTo(mx - 3 + bulge * 1.2, 0, mx - 3, -Wd - 6); ctx.closePath();
    ctx.fillStyle = sail; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
    ctx.beginPath(); ctx.arc(mx - 1, 0, 2.5, 0, 7); ctx.fillStyle = '#6a4a2a'; ctx.fill();
  }
  // flag
  ctx.fillStyle = flag; ctx.beginPath(); ctx.moveTo(-L + 2, -2); ctx.lineTo(-L - 10, -6 + Math.sin(t * 8) * 2); ctx.lineTo(-L - 10, 2 + Math.sin(t * 8) * 2); ctx.lineTo(-L + 2, 2); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
}

interface Pirate { x: number; y: number; ang: number; sp: number; hp: number; max: number; lvl: number; cd: number; flash: number; queen: boolean; wander: number; sunk: number; gold?: boolean }
interface Ball { x: number; y: number; vx: number; vy: number; life: number; dmg: number; mine: boolean; done?: boolean }
interface Crate { x: number; y: number; gold: number; good?: GId; qty?: number; life: number }
interface Fx { x: number; y: number; life: number; kind: 'splash' | 'boom' | 'txt'; s?: string; c?: string }

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Trade Winds';
    const save = loadSave();
    const sfx = makeSfx(save);
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };

    root.innerHTML = `<div class="tw">
      <canvas class="tw-cv"></canvas>
      <div class="tw-hud" data-hud></div>
      <button class="tw-dock" data-a="dock" hidden></button>
      <div class="tw-pad l" data-pad hidden><button data-k="left">◀</button><button data-k="right">▶</button></div>
      <div class="tw-pad r" data-pad hidden><button data-k="down">⚓</button><button data-k="up">⛵</button><button data-k="fire">💥</button></div>
      <div class="tw-ov" data-ov><div class="tw-panel" data-panel></div></div>
      <div class="tw-toast" data-toast hidden></div>
    </div>`;
    const wrap = root.firstElementChild as HTMLElement;
    const cv = wrap.querySelector('canvas')!;
    const ctx = cv.getContext('2d')!;
    const hud = wrap.querySelector<HTMLElement>('[data-hud]')!;
    const dockBtn = wrap.querySelector<HTMLElement>('[data-a="dock"]')!;
    const ov = wrap.querySelector<HTMLElement>('[data-ov]')!;
    const panel = wrap.querySelector<HTMLElement>('[data-panel]')!;
    const toastEl = wrap.querySelector<HTMLElement>('[data-toast]')!;
    const pads = wrap.querySelectorAll<HTMLElement>('[data-pad]');
    const fireBtn = wrap.querySelector<HTMLElement>('[data-k="fire"]');
    let toastT = 0;
    const toast = (s: string) => { toastEl.innerHTML = s; toastEl.hidden = false; toastEl.style.opacity = '1'; toastT = 3; };
    if (matchMedia('(pointer: coarse)').matches) pads.forEach((p) => (p.hidden = false));

    let W = 0, H = 0, dpr = 1, zoom = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = wrap.clientWidth; H = wrap.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); zoom = Math.max(0.7, Math.min(1.1, Math.min(W, H) / 700)); };
    const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

    const ship = () => SHIPS[save.ship];
    const upl = (id: UpId) => save.ups[id] ?? 0;
    const maxHp = () => Math.round(ship().hp * (1 + 0.15 * upl('armor')));
    const maxCargo = () => Math.round(ship().cargo * (1 + 0.15 * upl('hold')) * (modOn('hold') ? 5 : 1));
    const speedMax = () => ship().speed * (1 + 0.07 * upl('sails')) * (1 + 0.08 * perk('sail')) * (modOn('wind') ? 2 : 1) * (inStorm(px, py) ? 1.4 : 1) * (convoy ? 1.25 : 1);
    const money = (n: number) => Math.round(n * (modOn('rich') ? 5 : 1));
    const cargoUsed = () => Object.values(save.cargo).reduce((a, b) => a + (b ?? 0), 0);
    const rank = () => { let r = RANKS[0][1]; for (const [n, s] of RANKS) if (save.earned >= n) r = s; return r; };
    const rankIdx = () => RANKS.findIndex(([, s]) => s === rank());
    const portById = (id: string) => PORTS.find((p) => p.id === id)!;

    // ---------- prices
    function basePrice(p: Port, g: GId) {
      const b = GOOD[g].base;
      return p.makes.includes(g) ? b * 0.55 : p.wants.includes(g) ? b * 1.65 : b * (1 + 0.15 * Math.sin(hash(p.x, GOODS.findIndex((x) => x.id === g)) * 20));
    }
    function price(p: Port, g: GId) {
      const m = save.prices[p.id]?.[g] ?? 1;
      return Math.max(2, Math.round(basePrice(p, g) * m));
    }
    function newDay() {
      save.day++;
      for (const p of PORTS) {
        const pr = (save.prices[p.id] ??= {});
        for (const g of GOODS) {
          const cur = pr[g.id] ?? 1;
          // drift back toward normal, plus a little random wobble
          pr[g.id] = Math.max(0.6, Math.min(1.5, cur + (1 - cur) * 0.35 + (Math.random() - 0.5) * 0.18));
        }
      }
      // every third day a port throws a festival and pays a fortune for something it doesn't make
      if (save.day % 3 === 0) {
        const p = PORTS[(Math.random() * PORTS.length) | 0], able = GOODS.filter((x) => !p.makes.includes(x.id)), g = able[(Math.random() * able.length) | 0].id;
        (save.prices[p.id] ??= {})[g] = 2.6;
        toast(`🎉 Festival at ${p.name}! They'll pay ${price(p, g)} each for ${GOOD[g].e} ${GOOD[g].name}. Hurry, it won't last!`);
      } else if (save.day % 5 === 0) { const p = PORTS[(Math.random() * PORTS.length) | 0], g = p.wants[(Math.random() * p.wants.length) | 0]; (save.prices[p.id] ??= {})[g] = 1.45; toast(`📰 News: ${p.name} really needs ${GOOD[g].e} ${GOOD[g].name}!`); }
    }

    // ---------- the sea
    let px = save.x, py = save.y, ang = save.ang, sp = 0, sails = 0, hp = Math.min(save.hp, maxHp()), fireCd = 0, invuln = 0;
    let pirates: Pirate[] = [], balls: Ball[] = [], crates: Crate[] = [], fxs: Fx[] = [];
    let dayT = 0, docked = false;
    // Advanced mode: a wandering thunderstorm, golden galleons, and a power card each time your earnings grow by half
    let storm: { x: number; y: number; vx: number; vy: number; life: number; cd: number } | null = null, stormIn = 25, goldIn = 40;
    let bolts: { x: number; y: number; t: number }[] = []; // counts down from 1.2, strikes at 0
    let nextCard = Math.max(400, save.earned * 1.5);
    const STORM_R = 420;
    const inStorm = (x: number, y: number) => !!storm && Math.hypot(storm.x - x, storm.y - y) < STORM_R;
    resetPerks();
    function weather(dt: number) {
      if (!advanced()) { storm = null; bolts = []; return; }
      if (perk('plank')) hp = Math.min(maxHp(), hp + maxHp() * 0.006 * perk('plank') * dt);
      if (!storm && (stormIn -= dt) <= 0) {
        const a = Math.random() * Math.PI * 2, b = a + Math.PI + (Math.random() - 0.5) * 0.7;
        storm = { x: px + Math.cos(a) * 1000, y: py + Math.sin(a) * 1000, vx: Math.cos(b) * 62, vy: Math.sin(b) * 62, life: 45, cd: 1 };
        toast('⛈️ A thunderstorm is coming! Its wind makes you fast, but dodge the lightning.');
      }
      if (storm) {
        storm.x += storm.vx * dt; storm.y += storm.vy * dt; storm.life -= dt; storm.cd -= dt;
        if (storm.cd <= 0) {
          storm.cd = 0.45 + Math.random() * 0.5;
          // some bolts are meant for you, if you're under the cloud
          const mine = inStorm(px, py) && Math.random() < 0.45, a = Math.random() * 7, d = Math.sqrt(Math.random()) * STORM_R;
          bolts.push(mine ? { x: px + Math.cos(ang) * sp * 0.8, y: py + Math.sin(ang) * sp * 0.8, t: 1.2 } : { x: storm.x + Math.cos(a) * d, y: storm.y + Math.sin(a) * d, t: 1.2 });
        }
        if (storm.life <= 0) { storm = null; stormIn = 50 + Math.random() * 40; }
      }
      for (const b of bolts) {
        const was = b.t; b.t -= dt;
        if (was > 0 && b.t <= 0) {
          if (Math.hypot(b.x - px, b.y - py) < 900) sfx.boom();
          if (Math.hypot(b.x - px, b.y - py) < 58) hurtMe(maxHp() * 0.12);
          for (const p of pirates) if (!p.sunk && Math.hypot(b.x - p.x, b.y - p.y) < 62) { p.hp -= 45 + p.max * 0.1; p.flash = 0.2; if (p.hp <= 0) sinkPirate(p); }
        }
      }
      bolts = bolts.filter((b) => b.t > -0.25);
      if ((goldIn -= dt) <= 0) {
        goldIn = 80 + Math.random() * 50;
        spawnPirate();
        const g = pirates[pirates.length - 1];
        g.gold = true; g.hp = g.max = g.max * 2;
        const a = Math.random() * 7, x = px + Math.cos(a) * 800, y = py + Math.sin(a) * 800;
        if (x > 100 && y > 100 && x < WORLD_W - 100 && y < WORLD_H - 100 && !islandPush(x, y, 60)) { g.x = x; g.y = y; }
        toast('✨ A golden galleon is close by! It’s full of treasure.');
      }
      if (save.earned >= nextCard) { nextCard = save.earned * 1.5; offerCards(`🪙 ${save.earned.toLocaleString()} earned!`, CARDS); }
    }
    // fishing: Space casts a line when no pirate is close, and Space again when the bobber dips reels in a catch
    let line: { x: number; y: number; t: number; wait: number } | null = null;
    let fishPress = false;
    const BITE = modOn('bite') ? 30 : 1.1;
    const biteWait = () => (modOn('bite') ? 0.4 : 1.5 + Math.random() * 3);
    const pirateNear = () => pirates.some((p) => !p.sunk && Math.hypot(p.x - px, p.y - py) < 520);
    let keys = new Set<string>();
    const near = () => PORTS.find((p) => Math.hypot(p.x - px, p.y - py) < p.r + 90);
    const dangerAt = (x: number, y: number) => Math.min(5, Math.hypot(x - 900, y - 1500) / 800);

    function spawnPirate(queen = false) {
      let x = 0, y = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = 150 + Math.random() * (WORLD_W - 300); y = 150 + Math.random() * (WORLD_H - 300);
        if (Math.hypot(x - px, y - py) > 700 && !PORTS.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 250) && Math.hypot(x - 900, y - 1500) > 600) break;
      }
      if (queen) { x = SKULL.x - 200; y = SKULL.y - 150; }
      const lvl = queen ? 8 : Math.max(1, Math.round(dangerAt(x, y) + Math.random() * 1.2 + rankIdx() * 0.4));
      const max = queen ? 2200 : 25 + lvl * 22;
      pirates.push({ x, y, ang: Math.random() * 7, sp: 0, hp: max, max, lvl, cd: 2, flash: 0, queen, wander: Math.random() * 7, sunk: 0 });
    }
    function islandPush(x: number, y: number, r: number) {
      for (const p of PORTS) {
        const d = Math.hypot(x - p.x, y - p.y), min = p.r * 0.82 + r;
        if (d < min) return { nx: (x - p.x) / d, ny: (y - p.y) / d, depth: min - d };
      }
      const d = Math.hypot(x - SKULL.x, y - SKULL.y), min = SKULL.r * 0.8 + r;
      if (d < min) return { nx: (x - SKULL.x) / d, ny: (y - SKULL.y) / d, depth: min - d };
      return null;
    }
    function fire(fromX: number, fromY: number, a: number, guns: number, dmg: number, mine: boolean, spread = 1) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < guns; i++) {
          const off = (i - (guns - 1) / 2) * 10;
          const bx = fromX + Math.cos(a) * off, by = fromY + Math.sin(a) * off;
          const da = a + side * Math.PI / 2 + (Math.random() - 0.5) * 0.12 * spread;
          balls.push({ x: bx, y: by, vx: Math.cos(da) * 420, vy: Math.sin(da) * 420, life: 0.75, dmg, mine });
        }
      }
      sfx.boom();
      fxs.push({ x: fromX, y: fromY, life: 0.4, kind: 'boom' });
    }
    // Friends sail the same sea. Side by side you catch more wind, and pirate gold is shared with ships close by.
    let convoy = false;
    const friends = together<{ x: number; y: number; a: number; s: number; t: number; d: number }>(root, {
      game: GAME_ID, unit: ' 🪙', onChange: () => friends.playing(true),
      mix: (a, b, f) => {
        if (Math.hypot(b.x - a.x, b.y - a.y) > 400) return b;
        let da = b.a - a.a; da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2;
        return { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, a: a.a + da * f };
      },
    });
    friends.playing(true);
    onBoost('cash', () => { save.gold += pile(150, save.earned); persist(); renderHud(); });
    friends.listen<{ x: number; y: number; g: number }>('sunk', (from, d) => {
      const gold = Math.min(6000, Math.max(0, Math.round(Number(d?.g) || 0)));
      if (!gold || Math.hypot(d.x - px, d.y - py) > 900) return;
      save.gold += gold; save.earned += gold; sfx.coin(); persist(); renderHud();
      friends.say(`🏴‍☠️ ${from.name} sank a pirate next to you! +🪙${gold}`);
    });
    function meetFriends() {
      friends.score(save.earned);
      friends.share({ x: Math.round(px), y: Math.round(py), a: Math.round(ang * 100) / 100, s: Math.round(sails * 10) / 10, t: save.ship, d: docked ? 1 : 0 });
      const near = !docked && friends.others().some((o) => o.view && !o.view.d && Math.hypot(o.view.x - px, o.view.y - py) < 280);
      if (near && !convoy) fxs.push({ x: px, y: py - 46, life: 1.6, kind: 'txt', s: '💨 Sailing together: faster!', c: '#d8ffff' });
      convoy = near;
    }
    function drawFriends(t: number) {
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        const tier = Math.max(0, Math.min(SHIPS.length - 1, Math.round(v.t)));
        if (!v.d) drawShip(ctx, v.x, v.y, v.a, 1.35, '#8a5a3a', SHIPS[tier].sail, tier, o.color, v.s, t);
        nameTag(ctx, { name: v.d ? `⚓ ${o.name}` : o.name, color: o.color }, v.x, v.y - 44, 14);
      }
    }

    function sinkPirate(p: Pirate) {
      p.sunk = 1.5; save.sunk++; sfx.sink(); gameEvent('ko');
      const gold = money(p.queen ? 10000 : (30 + p.lvl * 40 + ((Math.random() * 40) | 0)) * (p.gold ? 8 : 1));
      crates.push({ x: p.x, y: p.y, gold, life: 40 });
      friends.send('sunk', { x: Math.round(p.x), y: Math.round(p.y), g: Math.round(gold / 2) });
      if (Math.random() < 0.6 || p.queen) { const g = GOODS[Math.min(7, ((Math.random() * (2 + p.lvl)) | 0))].id; crates.push({ x: p.x + 30, y: p.y + 20, gold: 0, good: g, qty: 2 + p.lvl * 2, life: 40 }); }
      recordStat(GAME_ID, 'Pirates sunk');
      if (p.queen) {
        save.queen = true; sfx.win(); persist();
        recordStat(GAME_ID, 'Pirate Queen sunk');
        showPanel(`<h2>🏴‍☠️ You sank Pirate Queen Morwenna!</h2><p>Her flagship, the <b>Salty Grin</b>, sinks into Skull Reef. The seas are safe... mostly!</p><p>Grab her treasure chest: <b>🪙 10,000</b>!</p><button class="tw-big" data-a="close">Yo ho ho!</button>`);
      }
    }
    function fishAction() {
      if (docked || ov.classList.contains('show')) return;
      if (!line) {
        if (cargoUsed() >= maxCargo()) { toast('📦 Your hold is full! Sell some cargo first.'); return; }
        const side = ang + Math.PI / 2;
        line = { x: px + Math.cos(side) * 80, y: py + Math.sin(side) * 80, t: 0, wait: biteWait() };
        sails = 0; sfx.cast();
        return;
      }
      const biting = line.t >= line.wait && line.t <= line.wait + BITE;
      if (!biting) { line = null; toast('🎣 Too early! Wait for the bobber to dip, then press Space.'); return; }
      catchFish(line.x, line.y);
      line.t = 0; line.wait = biteWait();
    }
    function catchFish(x: number, y: number) {
      const room = maxCargo() - cargoUsed();
      const say = (s: string, c = '#fff') => fxs.push({ x, y: y - 30, life: 1.4, kind: 'txt', s, c });
      const r = Math.random();
      if (r < 0.03) {
        const gold = Math.round(80 + Math.random() * 120 + 60 * save.ship);
        save.gold += gold; save.earned += gold; sfx.win(); say(`Treasure chest! +🪙${gold}`, '#ffd84a');
        recordStat(GAME_ID, 'Treasure fished up');
      } else if (r < 0.08) {
        save.gold += 5; save.earned += 5; sfx.coin(); say('🥾 An old boot! +🪙5', '#ffd84a');
      } else if (r < 0.14) {
        if (room < 1) { line = null; toast('📦 Your hold is full! Sell some cargo first.'); return; }
        save.cargo.pearls = (save.cargo.pearls ?? 0) + 1; sfx.coin(); say('+1 🦪 A pearl!');
      } else {
        let n = 1 + Math.floor(Math.random() * 3) + Math.floor(save.ship / 2);
        const big = Math.random() < 0.12;
        if (big) n *= 3;
        n = Math.min(n, room);
        if (n < 1) { line = null; toast('📦 Your hold is full! Sell some cargo first.'); return; }
        save.cargo.fish = (save.cargo.fish ?? 0) + n; sfx.coin(); say(`${big ? 'Whopper! ' : ''}+${n} 🐟`);
        recordStat(GAME_ID, 'Fish caught', n);
      }
      persist();
    }
    function hurtMe(d: number) {
      if (invuln > 0 || modOn('god')) return;
      hp -= d; invuln = 0.15; sfx.hit();
      fxs.push({ x: px, y: py - 20, life: 1, kind: 'txt', s: `-${Math.round(d)}`, c: '#ff4a4a' });
      if (hp <= 0) sunkMe();
    }
    function sunkMe() {
      sfx.sink();
      const lost = Math.round(save.gold * 0.25);
      save.gold -= lost; save.cargo = {}; save.paid = {};
      const home = portById(save.port);
      px = home.x + home.r + 70; py = home.y; ang = 0; sp = 0; sails = 0; hp = maxHp();
      pirates = pirates.filter((p) => Math.hypot(p.x - px, p.y - py) > 900);
      persist();
      showPanel(`<h2>💦 Your ship sank!</h2><p>A friendly fishing boat towed you back to <b>${home.name}</b>.</p><p>You lost your cargo and 🪙 ${lost}.</p><p><small>Tip: run from pirates you can't beat. Pirates get tougher far from Pebble Harbor.</small></p><button class="tw-big" data-a="close">Back to sea</button>`);
    }

    function step(dt: number) {
      dayT += dt;
      weather(dt);
      if (dayT > 45) { dayT = 0; newDay(); }
      // steering
      const left = keys.has('ArrowLeft') || keys.has('KeyA') || held.has('left'), right = keys.has('ArrowRight') || keys.has('KeyD') || held.has('right');
      const up = keys.has('ArrowUp') || keys.has('KeyW') || held.has('up'), down = keys.has('ArrowDown') || keys.has('KeyS') || held.has('down');
      if (up) sails = Math.min(1, sails + dt * 1.2);
      if (down) sails = Math.max(0, sails - dt * 1.5);
      const turn = 1.9 - save.ship * 0.12;
      if (left) ang -= turn * dt * (0.4 + 0.6 * Math.min(1, sp / 80 + 0.3));
      if (right) ang += turn * dt * (0.4 + 0.6 * Math.min(1, sp / 80 + 0.3));
      if (touchTarget) {
        const ta = Math.atan2(touchTarget.y - py, touchTarget.x - px);
        let da = ta - ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        ang += Math.max(-turn * dt, Math.min(turn * dt, da));
        sails = Math.min(1, sails + dt * 1.5);
      }
      const target = speedMax() * sails;
      sp += (target - sp) * Math.min(1, dt * 0.8);
      px += Math.cos(ang) * sp * dt; py += Math.sin(ang) * sp * dt;
      px = Math.max(40, Math.min(WORLD_W - 40, px)); py = Math.max(40, Math.min(WORLD_H - 40, py));
      const push = islandPush(px, py, 22);
      if (push) { px += push.nx * push.depth; py += push.ny * push.depth; if (sp > 90) { hurtMe(5); toast('💥 Bonk! Watch out for the rocks!'); } sp *= 0.3; }
      fireCd = Math.max(0, fireCd - dt); invuln = Math.max(0, invuln - dt);
      const fighting = pirateNear();
      if (fireBtn && fireBtn.textContent !== (fighting ? '💥' : '🎣')) fireBtn.textContent = fighting ? '💥' : '🎣';
      if (fighting && line) { line = null; toast('🏴‍☠️ Pirates! You reel in your line.'); }
      if (fishPress && !fighting) fishAction();
      fishPress = false;
      if (line) {
        line.t += dt;
        if (up || touchTarget || Math.hypot(line.x - px, line.y - py) > 240) { line = null; toast('🎣 You reeled in your line.'); }
        else if (line.t >= line.wait && line.t - dt < line.wait) { sfx.bite(); fxs.push({ x: line.x, y: line.y, life: 0.5, kind: 'splash' }); }
        else if (line.t > line.wait + BITE) { line.t = 0; line.wait = biteWait(); fxs.push({ x: line.x, y: line.y - 20, life: 1, kind: 'txt', s: 'It got away!', c: '#fff' }); }
      }
      if (fighting && (keys.has('Space') || held.has('fire')) && fireCd <= 0) { fire(px, py, ang, Math.min(4, ship().guns) + perk('guns'), 12 * (1 + 0.2 * upl('cannon')) * (1 + save.ship * 0.25) * (1 + 0.2 * perk('dmg')) * (modOn('mega') ? 4 : 1), true); fireCd = 1.3 * Math.pow(0.88, perk('load')) * (modOn('quick') ? 0.35 : 1); }
      // pirates
      const wanted = Math.min(9, 3 + Math.floor(save.day / 4) + rankIdx());
      if (pirates.filter((p) => !p.queen && !p.sunk).length < wanted && Math.random() < dt * 0.3) spawnPirate();
      if (rankIdx() >= 3 && !save.queen && !pirates.some((p) => p.queen)) { spawnPirate(true); toast('🏴‍☠️ Pirate Queen Morwenna has been seen near Skull Reef (far south-east)!'); }
      for (const p of pirates) {
        if (p.sunk) { p.sunk -= dt; continue; }
        p.flash = Math.max(0, p.flash - dt);
        const slow = modOn('sleepy') ? 0.5 : 1;
        const dx = px - p.x, dy = py - p.y, d = Math.hypot(dx, dy);
        let ta = p.wander, spd = 60 + p.lvl * 8;
        const sight = p.queen ? 700 : 420 + p.lvl * 30;
        if (d < sight && !docked) {
          // come alongside: aim a bit to the side of the player
          const toMe = Math.atan2(dy, dx);
          ta = d > 200 ? toMe : toMe + Math.PI / 2;
          spd = (p.queen ? 130 : 95 + p.lvl * 12) * (d > 200 ? 1 : 0.7);
          p.cd -= dt * slow;
          // fire when the player is off to one side
          let rel = toMe - p.ang; while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
          if (p.cd <= 0 && d < 330 && Math.abs(Math.abs(rel) - Math.PI / 2) < 0.6) {
            p.cd = p.queen ? 1.4 : Math.max(1.6, 3.2 - p.lvl * 0.25);
            fire(p.x, p.y, p.ang, p.queen ? 5 : Math.min(4, 1 + Math.floor(p.lvl / 2)), (p.queen ? 14 : 3 + p.lvl * 1.8), false, 1.5);
          }
        } else { p.wander += (Math.random() - 0.5) * dt; }
        let da = ta - p.ang; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        p.ang += Math.max(-1.4 * dt, Math.min(1.4 * dt, da));
        p.sp += (spd - p.sp) * dt;
        p.x += Math.cos(p.ang) * p.sp * slow * dt; p.y += Math.sin(p.ang) * p.sp * slow * dt;
        const pp = islandPush(p.x, p.y, 24); if (pp) { p.x += pp.nx * pp.depth; p.y += pp.ny * pp.depth; p.wander += 1; }
        if (p.x < 60 || p.x > WORLD_W - 60 || p.y < 60 || p.y > WORLD_H - 60) { p.wander = Math.atan2(WORLD_H / 2 - p.y, WORLD_W / 2 - p.x); p.x = Math.max(60, Math.min(WORLD_W - 60, p.x)); p.y = Math.max(60, Math.min(WORLD_H - 60, p.y)); }
        // ram
        if (d < 40) { hurtMe(dt * 20); p.hp -= dt * 20; }
      }
      pirates = pirates.filter((p) => !(p.sunk < 0 && p.hp <= 0));
      // cannonballs
      for (const b of balls) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.mine) {
          for (const p of pirates) if (!p.sunk && Math.hypot(p.x - b.x, p.y - b.y) < (p.queen ? 46 : 30)) {
            p.hp -= b.dmg; p.flash = 0.15; b.done = true; sfx.hit();
            fxs.push({ x: b.x, y: b.y, life: 0.4, kind: 'boom' }, { x: p.x, y: p.y - 30, life: 1, kind: 'txt', s: `-${Math.round(b.dmg)}`, c: '#ffd84a' });
            if (p.hp <= 0) sinkPirate(p);
            break;
          }
        } else if (Math.hypot(px - b.x, py - b.y) < 26) { b.done = true; hurtMe(b.dmg); fxs.push({ x: b.x, y: b.y, life: 0.4, kind: 'boom' }); }
        if (b.life <= 0 && !b.done) { fxs.push({ x: b.x, y: b.y, life: 0.5, kind: 'splash' }); b.done = true; }
      }
      balls = balls.filter((b) => !b.done);
      // crates
      for (const c of crates) {
        c.life -= dt;
        const reach = (modOn('magnet') ? 600 : 0) + 70 * perk('hook'), cd = Math.hypot(c.x - px, c.y - py);
        if (cd < reach && cd > 1 && (c.gold || cargoUsed() < maxCargo())) { const v = Math.min(cd, 380 * dt); c.x += ((px - c.x) / cd) * v; c.y += ((py - c.y) / cd) * v; }
        if (Math.hypot(c.x - px, c.y - py) < 40) {
          if (c.gold) { save.gold += c.gold; save.earned += c.gold; fxs.push({ x: px, y: py - 30, life: 1.2, kind: 'txt', s: `+🪙${c.gold}`, c: '#ffd84a' }); sfx.coin(); c.gold = 0; }
          if (c.good && c.qty) {
            const room = maxCargo() - cargoUsed(), n = Math.min(room, c.qty);
            if (n > 0) { save.cargo[c.good] = (save.cargo[c.good] ?? 0) + n; c.qty -= n; fxs.push({ x: px, y: py - 50, life: 1.2, kind: 'txt', s: `+${n} ${GOOD[c.good].e}`, c: '#fff' }); sfx.coin(); }
          }
          if (!c.gold && !(c.qty && c.good)) c.life = 0;
        }
      }
      crates = crates.filter((c) => c.life > 0);
      // floating treasure every so often
      if (Math.random() < dt * 0.02 && crates.length < 8) {
        const a = Math.random() * 7, x = px + Math.cos(a) * 600, y = py + Math.sin(a) * 600;
        if (x > 50 && y > 50 && x < WORLD_W - 50 && y < WORLD_H - 50 && !islandPush(x, y, 30)) crates.push({ x, y, gold: 20 + ((Math.random() * 60) | 0), life: 60 });
      }
      for (const f of fxs) f.life -= dt;
      fxs = fxs.filter((f) => f.life > 0);
      const n = near();
      const showDock = !!n && sp < 120;
      dockBtn.hidden = !showDock;
      if (showDock) dockBtn.textContent = `⚓ Dock at ${n!.name}${matchMedia('(pointer: coarse)').matches ? '' : ' (E)'}`;
    }

    // ---------- ports
    let tab: 'market' | 'yard' | 'tavern' = 'market';
    let here: Port | null = null;
    function dock() {
      const p = near();
      if (!p) return;
      here = p; docked = true; sp = 0; sails = 0; touchTarget = null; tab = 'market';
      save.port = p.id; save.x = px; save.y = py;
      if (!save.visited.includes(p.id)) { save.visited.push(p.id); toast(`🗺️ New port found: ${p.name}!`); recordBest(GAME_ID, 'Ports found', save.visited.length); }
      // finish jobs for this port
      for (const j of [...save.jobs]) if (j.to === p.id && (save.cargo[j.good] ?? 0) >= j.qty) {
        const pay = money(j.pay); save.cargo[j.good]! -= j.qty; save.gold += pay; save.earned += pay; save.jobs.splice(save.jobs.indexOf(j), 1);
        toast(`📜 Job done! +🪙 ${pay.toLocaleString()}`); sfx.coin(); recordStat(GAME_ID, 'Jobs done');
      }
      sfx.bell(); persist(); portScreen();
    }
    function undock() {
      docked = false; here = null; hideOv();
      const p = portById(save.port);
      const a = Math.atan2(py - p.y, px - p.x);
      px = p.x + Math.cos(a) * (p.r + 70); py = p.y + Math.sin(a) * (p.r + 70); ang = a;
      persist();
    }
    function jobOffers(p: Port): Job[] {
      // the same offers all day at a port
      const out: Job[] = [];
      for (let i = 0; i < 3; i++) {
        const h = hash(save.day * 31 + i, PORTS.indexOf(p) * 17);
        const to = PORTS.filter((q) => q.id !== p.id)[Math.floor(h * (PORTS.length - 1))];
        const g = GOODS[Math.floor(hash(save.day + i, 99 + PORTS.indexOf(p)) * Math.min(8, 3 + rankIdx() * 1.2))].id;
        const qty = Math.max(3, Math.round(maxCargo() * (0.25 + 0.35 * hash(i, save.day))));
        const dist = Math.hypot(to.x - p.x, to.y - p.y);
        out.push({ good: g, qty, to: to.id, pay: Math.round(GOOD[g].base * qty * 1.15 + dist * 0.35 + 40) });
      }
      return out;
    }
    function portScreen() {
      const p = here!;
      const tabs = `<div class="tw-tabs">${(['market', 'yard', 'tavern'] as const).map((k) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${{ market: '⚖️ Market', yard: '🔨 Shipyard', tavern: '🍺 Tavern' }[k]}</button>`).join('')}</div>`;
      let body = '';
      if (tab === 'market') {
        body = `<p>📦 Cargo <b>${cargoUsed()}/${maxCargo()}</b> · 🪙 <b>${save.gold.toLocaleString()}</b></p><table class="tw-table"><tr><th>Good</th><th>Price</th><th>You have</th><th>Buy</th><th>Sell</th></tr>${GOODS.map((g) => {
          const pr = price(p, g.id), have = save.cargo[g.id] ?? 0, paid = save.paid[g.id];
          const cls = p.makes.includes(g.id) ? 'tw-cheap' : p.wants.includes(g.id) ? 'tw-dear' : '';
          const tag = p.makes.includes(g.id) ? ' 🏷️ cheap here' : p.wants.includes(g.id) ? ' ⭐ wanted' : '';
          return `<tr><td>${g.e} ${g.name}<br><small class="${cls}">${tag}</small></td><td class="${cls}">🪙 ${pr}</td><td>${have}${have && paid ? `<br><small>paid ~${paid}</small>` : ''}</td>
            <td><button class="tw-b" data-buy="${g.id}" data-n="1" ${save.gold < pr || cargoUsed() >= maxCargo() ? 'disabled' : ''}>+1</button><button class="tw-b" data-buy="${g.id}" data-n="max" ${save.gold < pr || cargoUsed() >= maxCargo() ? 'disabled' : ''}>Max</button></td>
            <td><button class="tw-b sell" data-sell="${g.id}" data-n="1" ${have ? '' : 'disabled'}>-1</button><button class="tw-b sell" data-sell="${g.id}" data-n="all" ${have ? '' : 'disabled'}>All</button></td></tr>`;
        }).join('')}</table><p><small>Buy where it's 🏷️ cheap, sell where it's ⭐ wanted. Prices change every day, and go up when you buy lots.</small></p>`;
      } else if (tab === 'yard') {
        const rep = maxHp() - Math.round(hp), repCost = Math.ceil(rep * 1.5);
        body = `<p>🚢 <b>${ship().name}</b> · ❤️ ${Math.round(hp)}/${maxHp()} · 📦 ${maxCargo()} · 💥 ${ship().guns} cannons</p>
          <button class="tw-big" data-a="repair" ${rep <= 0 || save.gold < 1 ? 'disabled' : ''}>🔧 Repair (${rep > 0 ? `🪙 ${Math.min(repCost, save.gold)}` : 'all fixed'})</button>
          <h2>Upgrades</h2><div class="tw-ships">${UPS.map((u) => { const l = upl(u.id), c = Math.round(u.base * Math.pow(1.9, l)); return `<div class="tw-ship"><b>${u.e} ${u.name} ${l}/5</b><small>${u.desc}</small>${l >= 5 ? '<b>MAX</b>' : `<button class="tw-b" data-up="${u.id}" ${save.gold < c ? 'disabled' : ''}>🪙 ${c.toLocaleString()}</button>`}</div>`; }).join('')}</div>
          <h2>New ships</h2><div class="tw-ships">${SHIPS.map((s) => `<div class="tw-ship ${s.id === save.ship ? 'on' : ''}"><canvas width="240" height="140" data-ship="${s.id}"></canvas><b>${s.name}</b><small>📦 ${s.cargo} · ❤️ ${s.hp} · 💥 ${s.guns} · 💨 ${s.speed}</small>
            ${s.id === save.ship ? '<b>⚓ Yours</b>' : s.id < save.ship ? '<small>Sold</small>' : `<button class="tw-b" data-shipbuy="${s.id}" ${save.gold < s.price - tradeIn() ? 'disabled' : ''}>🪙 ${(s.price - tradeIn()).toLocaleString()}</button>`}</div>`).join('')}</div>
          <p><small>Upgrades carry over to your next ship. Your old ship trades in for half its price.</small></p>
          ${p.id === 'pebble' ? `<h2>🗼 The Golden Lighthouse</h2><p>${save.lighthouse ? 'It\'s yours! It shines over all the seas. 🌟' : `Buy the famous Golden Lighthouse for <b>🪙 ${LIGHTHOUSE.toLocaleString()}</b> and become the greatest trader ever!`}</p>${save.lighthouse ? '' : `<button class="tw-big" data-a="lighthouse" ${save.gold < LIGHTHOUSE ? 'disabled' : ''}>Buy it!</button>`}` : ''}`;
      } else {
        const offers = jobOffers(p).filter((o) => !save.jobs.some((j) => j.to === o.to && j.good === o.good && j.qty === o.qty));
        body = `<p>The tavern is noisy and smells like fish pie.</p><h2>📜 Your jobs (${save.jobs.length}/3)</h2>${save.jobs.length ? save.jobs.map((j, i) => `<div class="tw-job"><div class="q">Bring <b>${j.qty} ${GOOD[j.good].e} ${GOOD[j.good].name}</b> to <b>${portById(j.to).name}</b><br><small>Pay: 🪙 ${j.pay.toLocaleString()} · you have ${save.cargo[j.good] ?? 0}</small></div><button class="tw-b sell" data-drop="${i}">Drop</button></div>`).join('') : '<p><small>No jobs yet.</small></p>'}
          <h2>Jobs on the board</h2>${offers.map((o) => `<div class="tw-job"><div class="q">Bring <b>${o.qty} ${GOOD[o.good].e} ${GOOD[o.good].name}</b> to <b>${portById(o.to).name}</b><br><small>Pay: 🪙 ${o.pay.toLocaleString()}</small></div><button class="tw-b" data-take='${JSON.stringify(o)}' ${save.jobs.length >= 3 ? 'disabled' : ''}>Take</button></div>`).join('')}
          <h2>🗣️ Gossip</h2><p>"${gossip(p)}"</p>
          <p>Rank: <b>${rank()}</b> · Earned 🪙 ${save.earned.toLocaleString()}${rankIdx() < RANKS.length - 1 ? ` · next rank at 🪙 ${RANKS[rankIdx() + 1][0].toLocaleString()}` : ''} · Pirates sunk: ${save.sunk} · Day ${save.day}</p>`;
      }
      showPanel(`<h2>⚓ ${p.name}</h2>${tabs}${body}<button class="tw-big" data-a="sail">⛵ Set sail</button>`);
    }
    const tradeIn = () => Math.round(ship().price / 2);
    function gossip(p: Port) {
      const lines = [
        ...PORTS.filter((q) => q.id !== p.id).map((q) => `They say ${q.name} pays lots for ${q.wants.map((g) => GOOD[g].name).join(' and ')}.`),
        ...PORTS.filter((q) => q.id !== p.id).map((q) => `You can get cheap ${q.makes.map((g) => GOOD[g].name).join(' and ')} at ${q.name}.`),
        'Pirates are meaner the farther you sail from Pebble Harbor.',
        save.queen ? 'Did you hear? Somebody sank the Pirate Queen!' : 'The Pirate Queen only shows herself to famous captains... Commodores and up.',
        'A bigger ship carries more cargo. More cargo, more gold!',
        'Floating barrels sometimes have gold in them.',
      ];
      return lines[Math.floor(hash(save.day, PORTS.indexOf(p)) * lines.length)];
    }

    // ---------- drawing
    function draw(t: number) {
      meetFriends();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#2a8ad8'; ctx.fillRect(0, 0, W, H);
      const cx = px - W / 2 / zoom, cy = py - H / 2 / zoom;
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -cx * zoom * dpr, -cy * zoom * dpr);
      // deep water gets darker far from home, and little waves
      const deep = ctx.createRadialGradient(900, 1500, 500, 900, 1500, 3800);
      deep.addColorStop(0, 'rgba(10,30,90,0)'); deep.addColorStop(1, 'rgba(10,30,90,.38)');
      ctx.fillStyle = deep; ctx.fillRect(cx - 10, cy - 10, W / zoom + 20, H / zoom + 20);
      const x0 = Math.floor(cx / 120) * 120, y0 = Math.floor(cy / 120) * 120;
      for (let x = x0; x < cx + W / zoom + 120; x += 120) for (let y = y0; y < cy + H / zoom + 120; y += 120) {
        const h = hash(x / 120, y / 120);
        if (h < 0.5) { ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2.5; const wx = x + h * 100, wy = y + hash(y, x) * 100 + Math.sin(t + h * 9) * 4; ctx.beginPath(); ctx.arc(wx, wy, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.arc(wx + 14, wy, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      }
      // world edge
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([20, 20]); ctx.lineWidth = 4; ctx.strokeRect(0, 0, WORLD_W, WORLD_H); ctx.setLineDash([]);
      // islands
      for (const p of PORTS) island(p.x, p.y, p.r, p.color, t, p);
      island(SKULL.x, SKULL.y, SKULL.r, '#5a5a5a', t, null);
      // crates
      for (const c of crates) {
        ctx.save(); ctx.translate(c.x, c.y + Math.sin(t * 2 + c.x) * 3); ctx.rotate(Math.sin(t + c.y) * 0.2);
        if (c.good) { ctx.fillStyle = '#b8844a'; ctx.fillRect(-12, -12, 24, 24); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(-12, -12, 24, 24); ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(12, 12); ctx.moveTo(12, -12); ctx.lineTo(-12, 12); ctx.stroke(); }
        else { ctx.beginPath(); ctx.ellipse(0, 0, 13, 16, 0, 0, 7); ctx.fillStyle = '#a8703a'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#5a5a6a'; ctx.fillRect(-13, -6, 26, 3); ctx.fillRect(-13, 4, 26, 3); ctx.fillStyle = '#ffd84a'; ctx.font = '12px serif'; ctx.textAlign = 'center'; ctx.fillText('🪙', 0, 4); }
        ctx.restore();
      }
      // ships
      for (const p of pirates) {
        if (p.sunk > 0) { ctx.globalAlpha = p.sunk / 1.5; }
        drawShip(ctx, p.x, p.y, p.ang, (p.queen ? 1.6 : 0.9 + p.lvl * 0.06) * 1.3, p.flash > 0 ? '#ffffff' : p.gold ? '#e8b020' : p.queen ? '#4a1a3a' : '#3a2a2a', p.queen ? '#2a1a2a' : p.gold ? '#ffe68a' : '#4a4a4a', p.queen ? 5 : Math.min(4, Math.floor(p.lvl / 2)), '#111', 1, t);
        ctx.globalAlpha = 1;
        if (!p.sunk) {
          ctx.font = 'bold 16px serif'; ctx.textAlign = 'center'; ctx.fillText('🏴‍☠️', p.x, p.y - 34 * (p.queen ? 1.6 : 1));
          const bw = p.queen ? 90 : 46;
          ctx.fillStyle = INK; ctx.fillRect(p.x - bw / 2 - 2, p.y + 30 * (p.queen ? 1.6 : 1), bw + 4, 8); ctx.fillStyle = '#ff4a4a'; ctx.fillRect(p.x - bw / 2, p.y + 32 * (p.queen ? 1.6 : 1), bw * Math.max(0, p.hp / p.max), 4);
          ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.fillText(p.queen ? 'Pirate Queen Morwenna' : `Lv ${p.lvl}`, p.x, p.y + 50 * (p.queen ? 1.6 : 1));
        }
      }
      drawFriends(t);
      if (!docked) drawShip(ctx, px, py, ang, 1.35, invuln > 0 ? '#ffaaaa' : '#8a5a3a', ship().sail, save.ship, '#d83a3a', sails, t);
      if (line && !docked) {
        const biting = line.t >= line.wait && line.t <= line.wait + BITE;
        const bob = biting ? 4 + Math.sin(t * 30) * 2 : Math.sin(t * 3) * 2;
        const rx = px + Math.cos(ang + Math.PI / 2) * 22, ry = py + Math.sin(ang + Math.PI / 2) * 22;
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo((rx + line.x) / 2, (ry + line.y) / 2 + 18, line.x, line.y + bob); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(line.x, line.y + 4, 12 + Math.sin(t * 2) * 2, 5, 0, 0, 7); ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = INK;
        ctx.beginPath(); ctx.arc(line.x, line.y + bob, 7, Math.PI, 0); ctx.fillStyle = '#e8403a'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(line.x, line.y + bob, 7, 0, Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
        if (biting) {
          ctx.font = '900 22px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = INK;
          ctx.strokeText('❗ SPACE!', line.x, line.y - 18); ctx.fillStyle = '#ffd84a'; ctx.fillText('❗ SPACE!', line.x, line.y - 18);
        }
      }
      for (const b of balls) { ctx.beginPath(); ctx.arc(b.x, b.y, 4.5, 0, 7); ctx.fillStyle = '#1a1a1a'; ctx.fill(); }
      for (const f of fxs) {
        if (f.kind === 'splash') { ctx.strokeStyle = `rgba(255,255,255,${f.life * 2})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, (0.5 - f.life) * 30 + 4, 0, 7); ctx.stroke(); }
        else if (f.kind === 'boom') { ctx.fillStyle = `rgba(255,${150 + f.life * 200},60,${f.life * 2})`; ctx.beginPath(); ctx.arc(f.x, f.y, (0.4 - f.life) * 50 + 6, 0, 7); ctx.fill(); }
        else { ctx.font = '900 18px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = Math.min(1, f.life * 2); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(f.s!, f.x, f.y - (1 - f.life) * 30); ctx.fillStyle = f.c!; ctx.fillText(f.s!, f.x, f.y - (1 - f.life) * 30); ctx.globalAlpha = 1; }
      }
      if (storm) {
        const s = storm;
        const cloud = ctx.createRadialGradient(s.x, s.y, STORM_R * 0.3, s.x, s.y, STORM_R);
        cloud.addColorStop(0, 'rgba(20,24,50,.5)'); cloud.addColorStop(0.85, 'rgba(20,24,50,.36)'); cloud.addColorStop(1, 'rgba(20,24,50,0)');
        ctx.fillStyle = cloud; ctx.beginPath(); ctx.arc(s.x, s.y, STORM_R, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(190,215,255,.5)'; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i < 70; i++) {
          const a = hash(i, 3) * 7, d = Math.sqrt(hash(i, 9)) * STORM_R * 0.95, f = (t * 2.4 + hash(i, 5)) % 1;
          const x = s.x + Math.cos(a) * d - f * 14, y = s.y + Math.sin(a) * d + f * 46;
          ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16);
        }
        ctx.stroke();
      }
      for (const b of bolts) {
        if (b.t > 0) {
          ctx.strokeStyle = `rgba(255,230,90,${0.5 + 0.4 * Math.sin(t * 25)})`; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(b.x, b.y, 58, 0, 7); ctx.stroke();
          ctx.fillStyle = 'rgba(255,230,90,.22)'; ctx.beginPath(); ctx.arc(b.x, b.y, 58 * (1 - b.t / 1.2), 0, 7); ctx.fill();
        } else {
          ctx.strokeStyle = '#fffbd0'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(b.x + 60, b.y - 420);
          for (let i = 1; i < 6; i++) ctx.lineTo(b.x + 60 - i * 10 + (i % 2 ? 26 : -26), b.y - 420 + i * 70);
          ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      // screen space: minimap and health
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const mw = Math.min(170, W * 0.3), mh = mw * WORLD_H / WORLD_W, mx = W - mw - 10, my = H - mh - (pads[0].hidden ? 10 : 90);
      ctx.fillStyle = 'rgba(20,60,120,.75)'; ctx.fillRect(mx, my, mw, mh); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(mx, my, mw, mh);
      for (const p of PORTS) { ctx.fillStyle = save.visited.includes(p.id) ? p.color : '#888'; ctx.beginPath(); ctx.arc(mx + p.x / WORLD_W * mw, my + p.y / WORLD_H * mh, 5, 0, 7); ctx.fill(); }
      if (save.jobs.length) for (const j of save.jobs) { const q = portById(j.to); ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx + q.x / WORLD_W * mw, my + q.y / WORLD_H * mh, 8, 0, 7); ctx.stroke(); }
      for (const p of pirates) if (!p.sunk) { ctx.fillStyle = p.queen ? '#ff4aff' : '#ff4a4a'; ctx.fillRect(mx + p.x / WORLD_W * mw - 2, my + p.y / WORLD_H * mh - 2, 4, 4); }
      for (const o of friends.others()) if (o.view) { ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(mx + o.view.x / WORLD_W * mw, my + o.view.y / WORLD_H * mh, 4, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx + px / WORLD_W * mw, my + py / WORLD_H * mh, 4, 0, 7); ctx.fill();
      // hull bar
      const hx = 12, hy = H - (pads[0].hidden ? 34 : 100);
      ctx.fillStyle = INK; ctx.fillRect(hx - 2, hy - 2, 164, 20); ctx.fillStyle = '#ff4a5a'; ctx.fillRect(hx, hy, 160 * Math.max(0, hp / maxHp()), 16);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(`Hull ${Math.round(Math.max(0, hp))}/${maxHp()}`, hx + 6, hy + 8);
      ctx.fillStyle = INK; ctx.fillRect(hx - 2, hy - 24, 84, 16); ctx.fillStyle = '#fff8e0'; ctx.fillRect(hx, hy - 22, 80 * sails, 12); ctx.fillStyle = INK; ctx.fillText('⛵ sails', hx + 4, hy - 16);
      // compass arrow toward a job's port
      if (save.jobs.length && !docked) {
        const q = portById(save.jobs[0].to), a = Math.atan2(q.y - py, q.x - px), dd = Math.hypot(q.x - px, q.y - py);
        if (dd > 400) { ctx.save(); ctx.translate(W / 2 + Math.cos(a) * 90, H / 2 + Math.sin(a) * 90); ctx.rotate(a); ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
      }
    }
    function island(x: number, y: number, r: number, color: string, t: number, p: Port | null) {
      // shallow water ring, sand, grass
      ctx.fillStyle = 'rgba(120,220,230,.6)'; blobPath(x, y, r * 1.25, 1); ctx.fill();
      ctx.fillStyle = '#f0d890'; blobPath(x, y, r * 1.0, 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = color; blobPath(x, y, r * 0.78, 3); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
      if (!p) { // skull reef
        ctx.font = `${r * 0.7}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💀', x, y);
        return;
      }
      // palm trees and houses
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + hash(x, i) * 2, d = r * (0.25 + 0.4 * hash(i, y));
        const tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
        if (i < 2) palm(tx, ty, t + i);
        else house(tx, ty, p.roof);
      }
      // dock
      ctx.fillStyle = '#8a5a2a'; ctx.fillRect(x + r * 0.85, y - 6, r * 0.45, 12); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x + r * 0.85, y - 6, r * 0.45, 12);
      ctx.font = 'bold 18px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(p.name, x, y - r - 18); ctx.fillStyle = '#fff'; ctx.fillText(p.name, x, y - r - 18);
      ctx.font = '15px serif'; ctx.fillText(p.makes.map((g) => GOOD[g].e).join(''), x, y + r + 16);
    }
    function blobPath(x: number, y: number, r: number, seed: number) {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, rr = r * (0.9 + 0.12 * Math.sin(a * 3 + x * 0.01 + seed) + 0.06 * Math.sin(a * 7 + y)); const X = x + Math.cos(a) * rr, Y = y + Math.sin(a) * rr; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }
      ctx.closePath();
    }
    function palm(x: number, y: number, t: number) {
      ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.quadraticCurveTo(x + 5, y, x + 2, y - 10); ctx.stroke();
      ctx.fillStyle = '#2a9a3a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.sin(t) * 0.1; ctx.beginPath(); ctx.ellipse(x + 2 + Math.cos(a) * 10, y - 10 + Math.sin(a) * 10, 11, 4, a, 0, 7); ctx.fill(); ctx.stroke(); }
    }
    function house(x: number, y: number, roof: string) {
      ctx.fillStyle = '#fff4dc'; ctx.fillRect(x - 10, y - 6, 20, 16); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x - 10, y - 6, 20, 16);
      ctx.beginPath(); ctx.moveTo(x - 13, y - 6); ctx.lineTo(x, y - 17); ctx.lineTo(x + 13, y - 6); ctx.closePath(); ctx.fillStyle = roof; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x - 3, y + 2, 6, 8);
    }
    function renderHud() {
      hud.innerHTML = `<span class="tw-pill">🪙 ${save.gold.toLocaleString()}</span><span class="tw-pill">📦 ${cargoUsed()}/${maxCargo()}</span><span class="tw-pill">🎖️ ${rank()}</span><span class="tw-pill">☀️ Day ${save.day}</span>${save.jobs.length ? `<span class="tw-pill">📜 ${save.jobs.length}</span>` : ''}<span class="sp"></span><button data-a="cargo">🎒</button><button data-a="mute">${save.muted ? '🔇' : '🔊'}</button>`;
    }

    // ---------- overlays
    function showPanel(html: string) { panel.innerHTML = html; ov.classList.add('show'); }
    function hideOv() { ov.classList.remove('show'); }
    function intro() {
      showPanel(`<h1>⛵ Trade Winds</h1><p>Ahoy, ${save.trips ? 'welcome back' : 'new captain'}! You have a little dinghy and 🪙 ${save.gold.toLocaleString()}.</p>
        <p>Buy goods where they're <b>cheap</b> 🏷️ and sell them where they're <b>wanted</b> ⭐. Take jobs at taverns. Sink pirates 🏴‍☠️ for treasure. Buy bigger ships!</p>
        <p>🎯 Become a <b>Commodore</b> to face Pirate Queen Morwenna, then buy the <b>Golden Lighthouse</b> (🪙 50,000) in Pebble Harbor.</p>
        <p><small>${matchMedia('(pointer: coarse)').matches ? 'Tap the sea to sail there, or use ◀ ▶ to steer · ⛵ go faster · ⚓ slow down · 🎣 fish (it turns into 💥 cannons when pirates are close)' : '⬆️ raise sails · ⬇️ lower sails · ⬅️➡️ steer · Space: fish 🎣 (or fire cannons when pirates are close) · E dock'}</small></p>
        <button class="tw-big" data-a="close">⛵ Set sail!</button>`);
    }
    function cargoScreen() {
      const list = GOODS.filter((g) => save.cargo[g.id]);
      showPanel(`<h2>🎒 Cargo hold ${cargoUsed()}/${maxCargo()}</h2>${list.length ? list.map((g) => `<p>${g.e} ${g.name}: <b>${save.cargo[g.id]}</b>${save.paid[g.id] ? ` <small>(paid ~🪙 ${save.paid[g.id]} each)</small>` : ''}</p>`).join('') : '<p>Empty! Buy goods at a port.</p>'}
        <h2>📜 Jobs</h2>${save.jobs.length ? save.jobs.map((j) => `<p>Bring ${j.qty} ${GOOD[j.good].e} to <b>${portById(j.to).name}</b> for 🪙 ${j.pay.toLocaleString()}</p>`).join('') : '<p><small>Take jobs at a tavern.</small></p>'}
        <h2>🗺️ Ports found ${save.visited.length}/${PORTS.length}</h2><p>${PORTS.map((p) => save.visited.includes(p.id) ? `<b>${p.name}</b> makes ${p.makes.map((g) => GOOD[g].e).join('')}, wants ${p.wants.map((g) => GOOD[g].e).join('')}` : '❓ ???').join('<br>')}</p>
        <p>🎖️ ${rank()} · 🏴‍☠️ ${save.sunk} pirates sunk${save.queen ? ' · 👑 Pirate Queen sunk' : ''}${save.lighthouse ? ' · 🗼 Golden Lighthouse' : ''}</p>
        <button class="tw-big" data-a="close">Close</button>`);
    }

    // ---------- loop
    let raf = 0, lastT = 0, hudT = 0, saveT = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now;
      if (toastT > 0) { toastT -= dt; if (toastT < 0.4) toastEl.style.opacity = '0'; if (toastT <= 0) toastEl.hidden = true; }
      if (!ov.classList.contains('show') && !docked) step(dt);
      hudT -= dt; if (hudT <= 0) { hudT = 0.5; renderHud(); }
      saveT += dt; if (saveT > 8 && !docked) { saveT = 0; save.x = px; save.y = py; save.ang = ang; save.hp = hp; persist(); }
      draw(now / 1000);
      panel.querySelectorAll<HTMLCanvasElement>('[data-ship]').forEach((c) => { const pc = c.getContext('2d')!; pc.clearRect(0, 0, 240, 140); const s = SHIPS[+c.dataset.ship!]; drawShip(pc, 120, 70, 0, 2.2 - s.id * 0.2, '#8a5a3a', s.sail, s.id, '#d83a3a', 1, now / 1000); });
    };

    // ---------- input
    const held = new Set<string>();
    let touchTarget: { x: number; y: number } | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.type === 'keyup') { keys.delete(e.code); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Space' && !e.repeat && !keys.has('Space')) fishPress = true;
      keys.add(e.code);
      if (e.code === 'KeyE' && !docked && !ov.classList.contains('show')) dock();
      if (e.code === 'Escape' && ov.classList.contains('show') && !docked) hideOv();
    };
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); held.clear(); };
    window.addEventListener('blur', onBlur);
    wrap.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => {
      const k = b.dataset.k!;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); held.add(k); touchTarget = null; if (k === 'fire') fishPress = true; });
      const off = () => held.delete(k);
      b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    });
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const b = wrap.getBoundingClientRect();
      touchTarget = { x: px + (e.clientX - b.left - W / 2) / zoom, y: py + (e.clientY - b.top - H / 2) / zoom };
    });
    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const tb = el.closest<HTMLElement>('[data-tab]');
      if (tb) { tab = tb.dataset.tab as typeof tab; portScreen(); return; }
      const by = el.closest<HTMLElement>('[data-buy]');
      if (by && here) {
        const g = by.dataset.buy as GId; let n = by.dataset.n === 'max' ? 999 : 1; let spent = 0, got = 0;
        while (n-- > 0 && cargoUsed() < maxCargo()) { const pr = price(here, g); if (save.gold < pr) break; save.gold -= pr; spent += pr; got++; save.cargo[g] = (save.cargo[g] ?? 0) + 1; const pm = (save.prices[here.id] ??= {}); pm[g] = Math.min(2, (pm[g] ?? 1) * 1.02); }
        if (got) { const had = (save.cargo[g] ?? 0) - got; save.paid[g] = Math.round(((save.paid[g] ?? 0) * had + spent) / (had + got)); sfx.coin(); }
        persist(); portScreen(); return;
      }
      const se = el.closest<HTMLElement>('[data-sell]');
      if (se && here) {
        const g = se.dataset.sell as GId; let n = se.dataset.n === 'all' ? (save.cargo[g] ?? 0) : 1; let got = 0;
        while (n-- > 0 && (save.cargo[g] ?? 0) > 0) { const pr = money(price(here, g) * (1 + 0.06 * perk('haggle'))); save.gold += pr; got += pr; save.cargo[g]!--; const pm = (save.prices[here.id] ??= {}); pm[g] = Math.max(0.4, (pm[g] ?? 1) * 0.975); }
        const profit = got - (save.paid[g] ?? 0) * 0;
        if (got) { save.earned += got; sfx.coin(); recordStat(GAME_ID, 'Gold from trading', got); recordBest(GAME_ID, 'Most gold', save.gold); }
        if (!save.cargo[g]) { delete save.cargo[g]; delete save.paid[g]; }
        void profit;
        persist(); portScreen(); return;
      }
      const up = el.closest<HTMLElement>('[data-up]');
      if (up && here) { const u = UPS.find((x) => x.id === up.dataset.up)!, l = upl(u.id), c = Math.round(u.base * Math.pow(1.9, l)); if (l < 5 && save.gold >= c) { save.gold -= c; save.ups[u.id] = l + 1; sfx.bell(); if (u.id === 'armor') hp += ship().hp * 0.15; persist(); portScreen(); } return; }
      const sb = el.closest<HTMLElement>('[data-shipbuy]');
      if (sb && here) {
        const s = SHIPS[+sb.dataset.shipbuy!], c = s.price - tradeIn();
        if (save.gold < c) return;
        if (cargoUsed() > Math.round(s.cargo * (1 + 0.15 * upl('hold')))) { toast('Sell some cargo first!'); return; }
        save.gold -= c; save.ship = s.id; hp = maxHp(); sfx.win(); recordBest(GAME_ID, 'Best ship', s.id + 1);
        toast(`🎉 Your new ${s.name} is ready!`); persist(); portScreen(); return;
      }
      const tk = el.closest<HTMLElement>('[data-take]');
      if (tk && save.jobs.length < 3) { save.jobs.push(JSON.parse(tk.dataset.take!) as Job); sfx.coin(); persist(); portScreen(); return; }
      const dr = el.closest<HTMLElement>('[data-drop]');
      if (dr) { save.jobs.splice(+dr.dataset.drop!, 1); persist(); portScreen(); return; }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'dock') dock();
      else if (a === 'sail') undock();
      else if (a === 'close') hideOv();
      else if (a === 'cargo') cargoScreen();
      else if (a === 'mute') { save.muted = !save.muted; persist(); renderHud(); }
      else if (a === 'repair' && here) { const rep = maxHp() - hp, c = Math.min(save.gold, Math.ceil(rep * 1.5)); hp = Math.min(maxHp(), hp + c / 1.5); save.gold -= c; save.hp = hp; sfx.bell(); persist(); portScreen(); }
      else if (a === 'lighthouse' && here && save.gold >= LIGHTHOUSE && !save.lighthouse) {
        save.gold -= LIGHTHOUSE; save.lighthouse = true; sfx.win(); persist(); recordStat(GAME_ID, 'Golden Lighthouse');
        showPanel(`<h1>🗼 You did it!</h1><p>The <b>Golden Lighthouse</b> is yours! Its light shines across all eight ports, and every sailor knows your name.</p><p>You are a <b>${rank()}</b> after ${save.day} days, with ${save.sunk} pirates sunk.</p><p>Keep sailing: can you buy the Golden Flagship and become a Legend of the Seas?</p><button class="tw-big" data-a="sail">⛵ Keep sailing</button>`);
      }
    });
    const onSave = () => { if (!docked) { save.x = px; save.y = py; save.ang = ang; } save.hp = hp; persist(); };
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);

    if (!Object.keys(save.prices).length) for (const p of PORTS) { save.prices[p.id] = {}; for (const g of GOODS) save.prices[p.id][g.id] = 0.9 + Math.random() * 0.2; }
    if (islandPush(px, py, 22)) { const p = portById(save.port); px = p.x + p.r + 70; py = p.y; }
    for (let i = 0; i < 3; i++) spawnPirate();
    renderHud();
    intro();
    save.trips++; // after the hello, so a first visit isn't called "back"
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __tw?: unknown }).__tw = { save, dock, get state() { return { px, py, hp, pirates: pirates.length, sunk: save.sunk }; }, get pirates() { return pirates; }, get line() { return line; }, clearPirates: () => { pirates = []; }, tp: (x: number, y: number) => { px = x; py = y; } };
    void onExit;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onSave);
      window.removeEventListener('games:save', onSave);
      onSave();
      friends.close();
      sfx.close();
    };
  },
};

export default game;
