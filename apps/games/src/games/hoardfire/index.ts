// Hoardfire: a dragon hoard idle game (original code and art). Tap the hoard to grab gold, hatch dragons
// that gather gold every second, buy upgrades, and watch the pile grow. Treasure chests fly by for bonuses.
// When the run slows down, fly to a new mountain: start over, but with Ancient Scales that boost everything.
import './style.css';
import type { GameModule } from '../types';
import { clickTeam } from '../../net/clickteam';
import { recordBest } from '../../hub/account';
import { drawBlocky, lookOf } from '../../hub/blocky';
import { getCharacter } from '../../hub/character';
import { advanced, gameEvent, modOn, offerCards, onMods, perk, resetPerks, type Card } from '../../hub/mods/state';
import { onBoost } from '../../hub/boosts';
import {
  BASE_IDLE, DRAGONS, SCALE_BONUS, UPGRADES, WIN_GOLD, fmt, maxAffordable, priceOf, priceOfMany, scalesFor, type Upgrade,
} from './data';
import { ICONS, dragonIcon, drawDragon } from './art';

const GAME_ID = 'hoardfire';
const SAVE_KEY = 'hoardfire-save-v1';
const MUTE_KEY = 'hoardfire-muted';
const N = DRAGONS.length;
/** Gold your dragons gather while you're away: half speed, up to 8 hours. */
const AWAY_RATE = 0.5;
const AWAY_MAX = 8 * 3600;
// Advanced mode: pick one of these every time you gather ten times as much gold as before
const CARDS: Card[] = [
  { id: 'gold', icon: '🐲', name: 'Hungry dragons', note: 'All dragons gather 50% more.' },
  { id: 'tap', icon: '👆', name: 'Golden finger', note: 'Taps give twice as much.' },
  { id: 'chest', icon: '🧳', name: 'Treasure map', note: 'Chests fly by more often.', max: 4 },
  { id: 'fury', icon: '🔥', name: 'Longer fury', note: 'Dragon Fury lasts 15 seconds longer.', max: 4 },
  { id: 'auto', icon: '🤖', name: 'Tapping imp', note: 'Taps the hoard for you, twice a second.', max: 4 },
  { id: 'guard', icon: '🛡️', name: 'Guard dog', note: 'Robbers take longer and drop more gold.', max: 3 },
];
const FURY_MULT = 7;
const FURY_TIME = 20;

interface SaveData {
  v: 1;
  gold: number;
  earned: number; // this mountain
  lifetime: number; // all mountains
  clicks: number;
  owned: number[];
  ups: string[];
  scales: number;
  moves: number; // mountains flown to
  time: number; // seconds played
  won: boolean;
  ride: number; // the kind of dragon you're riding, or -1
  t: number; // when it was saved (Date.now)
}

function fresh(): SaveData {
  return { v: 1, gold: 0, earned: 0, lifetime: 0, clicks: 0, owned: DRAGONS.map(() => 0), ups: [], scales: 0, moves: 0, time: 0, won: false, ride: -1, t: Date.now() };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as Partial<SaveData>;
    const s = fresh();
    const num = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : def);
    s.gold = num(d.gold);
    // less than you have is fine: presents from friends don't count as gathered (or they'd earn scales)
    s.earned = num(d.earned);
    s.lifetime = Math.max(num(d.lifetime), s.earned);
    s.clicks = Math.floor(num(d.clicks));
    if (Array.isArray(d.owned)) s.owned = DRAGONS.map((_, i) => Math.floor(num(d.owned![i])));
    if (Array.isArray(d.ups)) s.ups = d.ups.filter((id) => UPGRADES.some((u) => u.id === id));
    s.scales = Math.floor(num(d.scales));
    s.moves = Math.floor(num(d.moves));
    s.time = num(d.time);
    s.won = d.won === true;
    if (typeof d.ride === 'number' && DRAGONS[d.ride]) s.ride = d.ride;
    s.t = num(d.t, Date.now());
    return s;
  } catch {
    return fresh();
  }
}

// ---------- sound: tiny Web Audio blips, no files ----------
let actx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  /* private mode */
}
function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.05, slide = 0, delay = 0) {
  if (muted) return;
  try {
    actx ??= new AudioContext();
    if (actx.state === 'suspended') void actx.resume();
    const t = actx.currentTime + delay;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch {
    /* no audio */
  }
}
const sfx = {
  coin: () => tone(1200 + Math.random() * 300, 0.07, 'square', 0.03, 400),
  buy: () => { tone(520, 0.08, 'triangle', 0.08); tone(780, 0.12, 'triangle', 0.08, 0, 0.07); },
  up: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.1, 'triangle', 0.07, 0, i * 0.06)),
  nope: () => tone(160, 0.12, 'sawtooth', 0.04, -60),
  chest: () => [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.12, 'square', 0.04, 0, i * 0.05)),
  roar: () => { tone(110, 0.7, 'sawtooth', 0.08, -60); tone(165, 0.6, 'sawtooth', 0.05, -80, 0.05); },
};

interface Flyer { d: number; a: number; speed: number; rx: number; ry: number; cy: number; flap: number; flapSpeed: number; drop: number }
interface Coin { x: number; y: number; vx: number; vy: number; life: number; r: number; spin: number }
interface Floater { x: number; y: number; text: string; life: number; size: number; color: string }
interface Chest { x: number; y: number; t: number; dir: number }

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="hf">
      <div class="hf-stage">
        <canvas class="hf-canvas"></canvas>
        <div class="hf-count"><div class="hf-logo">HOARDFIRE</div><b>0</b><span>gold</span><small></small></div>
        <div class="hf-top">
          <button data-b="menu" title="Stats">☰</button>
          <button data-b="mute" title="Sound"></button>
          <button data-b="exit" title="Back to games">✕</button>
        </div>
        <div class="hf-fury" hidden></div>
        <div class="hf-toast" hidden></div>
      </div>
      <div class="hf-panel">
        <div class="hf-tabs">
          <button data-tab="dragons" class="on">Dragons</button>
          <button data-tab="ups">Upgrades <i class="hf-badge" hidden></i></button>
          <button data-tab="mountain">⛰️ <i class="hf-badge gold" hidden>!</i></button>
        </div>
        <div class="hf-amt">Hatch <button data-n="1" class="on">×1</button><button data-n="10">×10</button><button data-n="100">×100</button><button data-n="0">Max</button></div>
        <div class="hf-hint for-keys">Shift-click buys as many as you can</div>
        <div class="hf-list hf-dragons"></div>
        <div class="hf-list hf-ups" hidden></div>
        <div class="hf-list hf-mountain" hidden></div>
      </div>
      <div class="hf-modal" hidden></div>
    </div>`;
    const stage = root.querySelector<HTMLDivElement>('.hf-stage')!;
    const cv = root.querySelector<HTMLCanvasElement>('.hf-canvas')!;
    const ctx = cv.getContext('2d')!;
    const countEl = root.querySelector<HTMLElement>('.hf-count b')!;
    const rateEl = root.querySelector<HTMLElement>('.hf-count small')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;
    const furyEl = root.querySelector<HTMLDivElement>('.hf-fury')!;
    const toastEl = root.querySelector<HTMLDivElement>('.hf-toast')!;
    const amtEl = root.querySelector<HTMLDivElement>('.hf-amt')!;
    const hintEl = root.querySelector<HTMLDivElement>('.hf-hint')!;
    const dragonsEl = root.querySelector<HTMLDivElement>('.hf-dragons')!;
    const upsEl = root.querySelector<HTMLDivElement>('.hf-ups')!;
    const mtnEl = root.querySelector<HTMLDivElement>('.hf-mountain')!;
    const upsBadge = root.querySelector<HTMLElement>('[data-tab="ups"] .hf-badge')!;
    const mtnBadge = root.querySelector<HTMLElement>('[data-tab="mountain"] .hf-badge')!;
    const modal = root.querySelector<HTMLDivElement>('.hf-modal')!;

    let S = load();
    let tab: 'dragons' | 'ups' | 'mountain' = 'dragons';
    let buyN = 1; // 0 = max
    let stopped = false;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let fury = 0; // seconds of Dragon Fury left
    let robber: { x: number; dir: number; hp: number; max: number; t: number; hit: number } | null = null;
    let robberIn = 30, autoT = 0, nextCard = 0;
    resetPerks();
    let chest: Chest | null = null;
    let chestIn = 25 + Math.random() * 20;

    // ---------- the numbers ----------
    const eachGps = new Array<number>(N).fill(0);
    let gpsBase = 0; // without fury
    let dragonGps = 0; // the part your dragons gather
    let clickBase = 1;
    let clickPct = 0;
    let chestMult = 1;
    const has = (id: string) => S.ups.includes(id);
    function recompute() {
      const dragonMult = new Array<number>(N).fill(1);
      let global = 1, click = 1;
      clickPct = 0;
      chestMult = 1;
      for (const u of UPGRADES) {
        if (!has(u.id)) continue;
        const e = u.effect;
        if (e.t === 'dragon') dragonMult[DRAGONS.findIndex((d) => d.id === e.id)] *= e.mult;
        else if (e.t === 'click') click *= e.mult;
        else if (e.t === 'clickPct') clickPct += e.pct;
        else if (e.t === 'global') global += e.pct / 100;
        else if (e.t === 'chest') chestMult = 2;
      }
      const scale = (1 + S.scales * SCALE_BONUS) * (1 + perk('gold') * 0.5) * (modOn('rich') ? 5 : 1);
      dragonGps = 0;
      for (let i = 0; i < N; i++) {
        eachGps[i] = DRAGONS[i].gps * dragonMult[i] * global * scale;
        dragonGps += eachGps[i] * S.owned[i];
      }
      gpsBase = BASE_IDLE * global * scale + dragonGps;
      clickBase = click * scale;
      makeFlyers();
    }
    const gps = () => gpsBase * (fury > 0 ? FURY_MULT : 1);
    const clickValue = () => (clickBase + (gpsBase * clickPct) / 100) * (fury > 0 ? FURY_MULT : 1) * Math.pow(2, perk('tap')) * (modOn('mega') ? 4 : 1);
    function addGold(n: number) {
      S.gold += n;
      S.earned += n;
      S.lifetime += n;
    }
    // friends' taps add gold here too, and a team meter pays everyone
    const team = clickTeam({ game: GAME_ID, stage: root.querySelector<HTMLElement>('.hf-stage')!, made: () => S.lifetime, perSec: () => gps(), perTap: () => clickValue(), earn: addGold, fmt: (n) => fmt(n),
      gifts: {
        money: 'gold', fmt: (n) => fmt(n, true), have: () => S.gold, addMoney: (n) => { S.gold = Math.max(0, S.gold + n); }, perSec: () => gps(),
        things: DRAGONS.map((d, i) => ({ id: d.id, name: d.name, icon: dragonIcon(d), own: () => S.owned[i], add: (n) => { S.owned[i] = Math.max(0, S.owned[i] + n); } })),
        upgrades: UPGRADES, hasUpgrade: (id) => S.ups.includes(id),
        facts: () => [['⛰️ Mountains flown to', fmt(S.moves)], ['🐉 Ancient Scales', fmt(S.scales)], ['Gold gathered ever', fmt(S.lifetime, true)]],
        changed: () => { recompute(); refreshUI(true); save(); },
      },
    });
    onBoost('cash', () => addGold(Math.max(100, gps() * 300, clickValue() * 100)));
    const scalesGain = () => Math.max(0, scalesFor(S.lifetime) - S.scales);

    function save() {
      S.t = Date.now();
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(S));
      } catch {
        /* full or private */
      }
    }

    // ---------- toast ----------
    let toastT = 0;
    function toast(html: string, secs = 3.5) {
      toastEl.innerHTML = html;
      toastEl.hidden = false;
      toastT = secs;
    }

    // ---------- the cave ----------
    let W = 0, H = 0, dpr = 1;
    const flyers: Flyer[] = [];
    // Tim: "you can click a dragon, to have it go on that dragon"
    let mount: Flyer | null = null;
    const meLook = lookOf(getCharacter());
    const coins: Coin[] = [];
    const floaters: Floater[] = [];
    let squash = 0;
    let rand = mulberry(7);
    // fixed spots for the coins and gems in the pile and the rocks of the cave, so it doesn't flicker
    const pileDots = Array.from({ length: 160 }, () => ({ x: rand() * 2 - 1, y: rand(), r: 0.6 + rand() * 0.6, gem: rand() < 0.12, hue: Math.floor(rand() * 4) }));
    const stalac = Array.from({ length: 14 }, (_, i) => ({ x: (i + rand() * 0.8) / 14, w: 0.03 + rand() * 0.05, h: 0.06 + rand() * 0.16 }));
    const sparkles = Array.from({ length: 22 }, () => ({ x: rand() * 2 - 1, y: rand(), p: rand() * 6 }));
    const torches = [0.12, 0.88];

    function makeFlyers() {
      // one flyer per dragon owned, a few of each kind at most, so the cave stays busy but not slow
      const want: number[] = S.owned.map((n, i) => Math.min(n, i === 0 ? 5 : 3));
      for (let i = flyers.length - 1; i >= 0; i--) {
        const f = flyers[i];
        if (want[f.d] > 0) want[f.d]--;
        else flyers.splice(i, 1);
      }
      for (let d = 0; d < N; d++) {
        for (let k = 0; k < want[d]; k++) {
          flyers.push({
            d,
            a: Math.random() * Math.PI * 2,
            speed: (0.35 + Math.random() * 0.4) * (Math.random() < 0.5 ? -1 : 1) / (0.6 + DRAGONS[d].size * 0.5),
            rx: 0.18 + Math.random() * 0.26,
            ry: 0.06 + Math.random() * 0.1,
            cy: 0.28 + Math.random() * 0.22,
            flap: Math.random() * 6,
            flapSpeed: 7 + Math.random() * 4,
            drop: 1 + Math.random() * 3,
          });
        }
      }
      flyers.sort((a, b) => DRAGONS[a.d].size - DRAGONS[b.d].size);
      if (!mount || !flyers.includes(mount)) mount = flyers.find((f) => f.d === S.ride) ?? null;
    }

    function layout() {
      const r = stage.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }

    /** Where the hoard sits and how big it is (it grows with your gold). */
    function pile() {
      const grow = Math.min(1, Math.log10(S.gold + 10) / 13);
      const base = H * 0.9;
      const w = Math.min(W * 0.46, H * 0.55) * (0.55 + grow * 0.6);
      const h = Math.min(H * 0.45, w * (0.35 + grow * 0.35));
      return { cx: W / 2, base, w, h, top: base - h };
    }

    function drawCave() {
      const c = ctx;
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1a1024');
      g.addColorStop(0.6, '#2c1a2e');
      g.addColorStop(1, '#3a2418');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      const p = pile();
      // warm glow from the gold
      const glow = c.createRadialGradient(p.cx, p.base - p.h * 0.4, 10, p.cx, p.base - p.h * 0.4, p.w * 1.6);
      glow.addColorStop(0, `rgba(255,190,60,${0.35 + Math.sin(time * 2) * 0.03})`);
      glow.addColorStop(1, 'rgba(255,150,40,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H);
      if (fury > 0) {
        c.fillStyle = `rgba(255,60,20,${0.12 + Math.sin(time * 10) * 0.05})`;
        c.fillRect(0, 0, W, H);
      }
      // stalactites
      c.fillStyle = '#120a18';
      for (const s of stalac) {
        c.beginPath();
        c.moveTo((s.x - s.w) * W, 0);
        c.lineTo(s.x * W, s.h * H);
        c.lineTo((s.x + s.w) * W, 0);
        c.fill();
      }
      // floor
      c.fillStyle = '#2a1810';
      c.beginPath();
      c.moveTo(0, H);
      c.lineTo(0, H * 0.86);
      c.quadraticCurveTo(W * 0.5, H * 0.82, W, H * 0.86);
      c.lineTo(W, H);
      c.fill();
      // torches
      for (const tx of torches) {
        const x = tx * W, y = H * 0.42;
        c.fillStyle = '#5a3a20';
        c.fillRect(x - 3, y, 6, 22);
        const fl = Math.sin(time * 13 + tx * 9) * 2;
        const tg = c.createRadialGradient(x, y - 6, 2, x, y - 6, 60);
        tg.addColorStop(0, 'rgba(255,170,60,.35)');
        tg.addColorStop(1, 'rgba(255,120,30,0)');
        c.fillStyle = tg;
        c.fillRect(x - 60, y - 66, 120, 120);
        c.fillStyle = '#ff7a1a';
        c.beginPath();
        c.ellipse(x, y - 6 + fl * 0.3, 6, 11 + fl, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffe27a';
        c.beginPath();
        c.ellipse(x, y - 3, 3, 6, 0, 0, Math.PI * 2);
        c.fill();
      }
    }

    function drawPile() {
      const c = ctx;
      const p = pile();
      const sq = 1 + squash * 0.06;
      c.save();
      c.translate(p.cx, p.base);
      c.scale(sq, 2 - sq);
      const mound = (w: number, h: number, col: string) => {
        c.beginPath();
        c.moveTo(-w, 0);
        c.bezierCurveTo(-w * 0.6, -h * 0.2, -w * 0.45, -h, 0, -h);
        c.bezierCurveTo(w * 0.45, -h, w * 0.6, -h * 0.2, w, 0);
        c.closePath();
        c.fillStyle = col;
        c.fill();
      };
      const gg = c.createLinearGradient(0, -p.h, 0, 0);
      gg.addColorStop(0, '#ffe680');
      gg.addColorStop(0.5, '#ffc22e');
      gg.addColorStop(1, '#c78510');
      mound(p.w, p.h, gg as unknown as string);
      c.strokeStyle = '#6b4108';
      c.lineWidth = 2.5;
      c.stroke();
      mound(p.w * 0.55, p.h * 0.75, 'rgba(255,240,170,.25)');
      // coins and gems in the pile
      const r = Math.max(3, p.w * 0.035);
      for (const d of pileDots) {
        const y = -d.y * p.h * 0.92;
        const halfW = p.w * Math.pow(1 - d.y, 0.6) * 0.92;
        const x = d.x * halfW;
        if (d.gem) {
          const cols = ['#ff4f6a', '#4fb8ff', '#5ae07a', '#c77dff'];
          c.fillStyle = cols[d.hue];
          c.beginPath();
          c.moveTo(x, y - r * 1.2);
          c.lineTo(x + r, y);
          c.lineTo(x, y + r * 1.1);
          c.lineTo(x - r, y);
          c.closePath();
          c.fill();
          c.strokeStyle = 'rgba(40,20,10,.6)';
          c.lineWidth = 1;
          c.stroke();
        } else {
          c.fillStyle = '#ffe27a';
          c.strokeStyle = '#a8700c';
          c.lineWidth = 1;
          c.beginPath();
          c.ellipse(x, y, r * d.r * 1.2, r * d.r * 0.7, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
      }
      // twinkles
      for (const s of sparkles) {
        const a = Math.max(0, Math.sin(time * 2.4 + s.p));
        if (a < 0.6) continue;
        const y = -s.y * p.h * 0.9;
        const x = s.x * p.w * Math.pow(1 - s.y, 0.6) * 0.85;
        const k = (a - 0.6) * 2.5 * r * 1.5;
        c.fillStyle = '#fffbe6';
        c.beginPath();
        c.moveTo(x, y - k * 2);
        c.lineTo(x + k * 0.4, y);
        c.lineTo(x, y + k * 2);
        c.lineTo(x - k * 0.4, y);
        c.closePath();
        c.moveTo(x - k * 2, y);
        c.lineTo(x, y + k * 0.4);
        c.lineTo(x + k * 2, y);
        c.lineTo(x, y - k * 0.4);
        c.fill();
      }
      c.restore();
      if (S.lifetime < 200 && S.clicks < 15) {
        c.font = `900 ${Math.max(14, W * 0.025)}px ui-rounded, system-ui, sans-serif`;
        c.textAlign = 'center';
        c.fillStyle = `rgba(255,240,200,${0.6 + Math.sin(time * 4) * 0.3})`;
        c.fillText('Tap the hoard to grab gold!', p.cx, p.top - 18);
      }
    }

    /** Where a dragon is, and how long it is on screen. The one you ride is bigger, so you can see yourself. */
    function flyerAt(f: Flyer) {
      const size = DRAGONS[f.d].size, unit = Math.min(W, H * 1.3) * 0.13;
      return { x: W / 2 + Math.cos(f.a) * f.rx * W, y: f.cy * H + Math.sin(f.a) * f.ry * H, s: unit * (f === mount ? Math.max(1.1, size) * 1.25 : size) };
    }

    /** The dragon under a tap, the closest one if a few overlap. */
    function flyerUnder(x: number, y: number) {
      let best: Flyer | null = null, near = 1;
      for (const f of flyers) {
        const at = flyerAt(f), d = Math.hypot(x - at.x, y - at.y) / Math.max(26, at.s * 0.55);
        if (d < near) { near = d; best = f; }
      }
      return best;
    }

    function drawFlyers(dt: number) {
      const p = pile();
      for (const f of mount ? [...flyers.filter((o) => o !== mount), mount] : flyers) {
        const d = DRAGONS[f.d];
        f.a += f.speed * dt;
        f.flap += f.flapSpeed * dt;
        const { x, y, s } = flyerAt(f);
        const face = -Math.sin(f.a) * f.speed > 0 ? 1 : -1;
        const flap = Math.sin(f.flap);
        drawDragon(ctx, x, y, s, d, flap, face, f === mount ? () => drawBlocky(ctx, 0, 0, 34, meLook, { sit: true, look: 0.7, wind: -0.8 + flap * 0.2, arms: fury > 0 ? 1 : 0, noShadow: true }) : undefined);
        // now and then it drops a coin on the pile
        f.drop -= dt;
        if (f.drop <= 0) {
          f.drop = 1.5 + Math.random() * 3;
          coins.push({ x, y: y + 8, vx: (p.cx - x) * 0.6, vy: -40, life: 1.6, r: 4 + d.size * 2, spin: Math.random() * 6 });
        }
      }
    }

    function drawChest(dt: number) {
      if (!chest) return;
      chest.t += dt;
      chest.x += chest.dir * W * 0.07 * dt;
      const y = chest.y * H + Math.sin(chest.t * 2.2) * H * 0.03;
      if (chest.x < -80 || chest.x > W + 80) {
        chest = null;
        return;
      }
      const c = ctx;
      const s = Math.max(26, Math.min(W, H) * 0.06);
      c.save();
      c.translate(chest.x, y);
      const gl = c.createRadialGradient(0, 0, 4, 0, 0, s * 2);
      gl.addColorStop(0, 'rgba(255,240,140,.6)');
      gl.addColorStop(1, 'rgba(255,240,140,0)');
      c.fillStyle = gl;
      c.fillRect(-s * 2, -s * 2, s * 4, s * 4);
      // little wings so it can fly
      const fl = Math.sin(chest.t * 14) * 0.5;
      c.fillStyle = '#fff';
      c.strokeStyle = '#2a1a10';
      c.lineWidth = 2;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(side * s * 0.9, -s * 0.3, s * 0.5, s * 0.22, side * (0.5 + fl), 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.fillStyle = '#a0612d';
      c.fillRect(-s * 0.7, -s * 0.2, s * 1.4, s * 0.8);
      c.strokeRect(-s * 0.7, -s * 0.2, s * 1.4, s * 0.8);
      c.fillStyle = '#c07a3a';
      c.beginPath();
      c.moveTo(-s * 0.7, -s * 0.2);
      c.quadraticCurveTo(0, -s * 0.85, s * 0.7, -s * 0.2);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#ffc83a';
      c.fillRect(-s * 0.7, -s * 0.25, s * 1.4, s * 0.15);
      c.fillRect(-s * 0.12, -s * 0.2, s * 0.24, s * 0.35);
      c.restore();
    }

    function drawParticles(dt: number) {
      const c = ctx;
      const p = pile();
      for (let i = coins.length - 1; i >= 0; i--) {
        const k = coins[i];
        k.life -= dt;
        k.vy += 600 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.spin += dt * 12;
        if (k.life <= 0 || (k.vy > 0 && k.y > p.base - p.h * 0.3 && Math.abs(k.x - p.cx) < p.w * 0.6)) {
          coins.splice(i, 1);
          continue;
        }
        c.fillStyle = '#ffd84a';
        c.strokeStyle = '#8a5a08';
        c.lineWidth = 1.2;
        c.beginPath();
        c.ellipse(k.x, k.y, k.r * Math.abs(Math.cos(k.spin)) + 1, k.r, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.textAlign = 'center';
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt;
        f.y -= 50 * dt;
        if (f.life <= 0) {
          floaters.splice(i, 1);
          continue;
        }
        c.globalAlpha = Math.min(1, f.life * 2);
        c.font = `900 ${f.size}px ui-rounded, system-ui, sans-serif`;
        c.lineWidth = 4;
        c.strokeStyle = '#2a1a10';
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, f.y);
        c.globalAlpha = 1;
      }
      if (coins.length > 200) coins.splice(0, coins.length - 200);
      if (floaters.length > 60) floaters.splice(0, floaters.length - 60);
    }

    function draw(dt: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCave();
      drawPile();
      drawFlyers(dt);
      drawChest(dt);
      drawRobber();
      drawParticles(dt);
    }

    // ---------- tapping ----------
    function tapHoard(x: number, y: number) {
      const v = clickValue();
      addGold(v);
      S.clicks++;
      team.tapped();
      squash = 1;
      sfx.coin();
      floaters.push({ x, y: y - 10, text: '+' + fmt(v, true), life: 1, size: Math.max(16, W * 0.028), color: fury > 0 ? '#ff9a5a' : '#ffe27a' });
      for (let i = 0; i < 4; i++) coins.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -180 - Math.random() * 200, life: 1.2, r: 4 + Math.random() * 3, spin: Math.random() * 6 });
    }
    function openChest() {
      if (!chest) return;
      const x = chest.x, y = chest.y * H;
      chest = null;
      sfx.chest();
      if (Math.random() < 0.4 && dragonGps > 0) {
        fury = FURY_TIME + perk('fury') * 15;
        toast(`<b>🔥 DRAGON FURY!</b> Everything gives ${FURY_MULT}× gold for ${fury} seconds!`);
      } else {
        const v = Math.max(gpsBase * 90, clickValue() * 40, 25);
        addGold(v);
        toast(`<b>💰 Treasure!</b> The chest had ${fmt(v)} gold in it!`);
        floaters.push({ x, y, text: '+' + fmt(v, true), life: 1.6, size: Math.max(22, W * 0.04), color: '#fff3a0' });
      }
      for (let i = 0; i < 24; i++) coins.push({ x, y, vx: (Math.random() - 0.5) * 420, vy: -200 - Math.random() * 280, life: 1.6, r: 5 + Math.random() * 3, spin: Math.random() * 6 });
    }
    // Advanced mode: a robber sneaks up to the hoard. Tap to chase it off, or it runs away with a bit of gold.
    function hitRobber(x: number, y: number) {
      const r = robber!;
      r.hp -= modOn('mega') ? 4 : 1;
      r.hit = 0.15;
      sfx.coin();
      for (let i = 0; i < 3; i++) coins.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -180 - Math.random() * 200, life: 1, r: 4, spin: Math.random() * 6 });
      if (r.hp > 0) return;
      const v = Math.max(gpsBase * 60, clickValue() * 30, 25) * (1 + perk('guard') * 0.5);
      addGold(v);
      gameEvent('ko');
      sfx.chest();
      toast(`<b>🦝 Robber caught!</b> It dropped ${fmt(v)} gold!`);
      floaters.push({ x: r.x, y: H * 0.7, text: '+' + fmt(v, true), life: 1.6, size: Math.max(22, W * 0.04), color: '#9dff7a' });
      for (let i = 0; i < 24; i++) coins.push({ x: r.x, y: H * 0.78, vx: (Math.random() - 0.5) * 420, vy: -200 - Math.random() * 280, life: 1.6, r: 5, spin: Math.random() * 6 });
      robber = null;
    }
    function stepRobber(dt: number) {
      if (!advanced()) { robber = null; return; }
      if (!robber) {
        robberIn -= dt;
        if (robberIn > 0 || S.lifetime < 200) return;
        robberIn = 45 + Math.random() * 30;
        const dir = Math.random() < 0.5 ? 1 : -1;
        const max = 6 + Math.min(10, Math.floor(Math.log10(S.lifetime + 1)));
        robber = { x: dir > 0 ? -40 : W + 40, dir, hp: max, max, t: 0, hit: 0 };
        toast('<b>🦝 A robber!</b> Tap it before it gets to your gold!');
        return;
      }
      const r = robber;
      r.t += dt; r.hit = Math.max(0, r.hit - dt);
      r.x += r.dir * (W * 0.5 / (9 + perk('guard') * 3)) * dt;
      if ((r.x - W / 2) * r.dir < -W * 0.06) return;
      const v = Math.min(S.gold * 0.05, gpsBase * 120 + clickValue() * 20);
      S.gold -= v;
      toast(`The robber got away with ${fmt(v)} gold!`);
      sfx.nope();
      robber = null;
    }
    function drawRobber() {
      if (!robber) return;
      const r = robber, c = ctx, s = Math.max(30, H * 0.075), y = H * 0.86 - Math.abs(Math.sin(r.t * 9)) * s * 0.12;
      c.save();
      c.translate(r.x, y);
      c.scale(r.dir, 1);
      const box = (col: string, x: number, yy: number, w: number, h: number) => { c.fillStyle = r.hit > 0 ? '#fff' : col; c.beginPath(); c.roundRect(x * s, yy * s, w * s, h * s, s * 0.06); c.fill(); };
      const step = Math.sin(r.t * 9) * 0.12;
      box('#c79a4a', -0.95, -1.25, 0.6, 0.7); // the sack
      box('#2c3140', -0.28 + step, -0.4, 0.24, 0.4); box('#2c3140', 0.06 - step, -0.4, 0.24, 0.4);
      box('#5b6472', -0.35, -1, 0.7, 0.62);
      for (let i = 0; i < 3; i++) box('#e8ebf0', -0.35, -0.92 + i * 0.19, 0.7, 0.08);
      box('#8d95a3', -0.3, -1.6, 0.62, 0.6);
      box('#1d2028', -0.3, -1.42, 0.62, 0.2);
      box('#8d95a3', -0.3, -1.72, 0.16, 0.16); box('#8d95a3', 0.16, -1.72, 0.16, 0.16);
      c.fillStyle = '#fff'; c.fillRect(-0.02 * s, -1.38 * s, 0.1 * s, 0.1 * s); c.fillRect(0.17 * s, -1.38 * s, 0.1 * s, 0.1 * s);
      c.restore();
      c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(r.x - s * 0.6, y - s * 2.05, s * 1.2, 7);
      c.fillStyle = '#ff5f5f'; c.fillRect(r.x - s * 0.6, y - s * 2.05, (s * 1.2 * r.hp) / r.max, 7);
    }
    cv.addEventListener('pointerdown', (e) => {
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (robber && Math.hypot(x - robber.x, y - H * 0.8) < Math.max(44, H * 0.1)) return hitRobber(x, y);
      if (chest) {
        const cy = chest.y * H + Math.sin(chest.t * 2.2) * H * 0.03;
        const s = Math.max(26, Math.min(W, H) * 0.06);
        if (Math.hypot(x - chest.x, y - cy) < s * 1.4) return openChest();
      }
      // dragons over the pile don't count, so fast tapping never hops you on or off by accident
      const f = y < pile().top ? flyerUnder(x, y) : null;
      if (f) {
        const off = f === mount;
        mount = off ? null : f;
        S.ride = off ? -1 : f.d;
        sfx.up();
        toast(off ? 'You hopped off.' : `<b>🐲 You're riding ${DRAGONS[f.d].name}!</b> Tap it again to hop off.`);
      }
      tapHoard(x, y);
    });

    // ---------- buying ----------
    function amountFor(i: number, max: boolean) {
      if (max || buyN === 0) return Math.max(1, maxAffordable(DRAGONS[i], S.owned[i], S.gold));
      return buyN;
    }
    function buyDragon(i: number, max: boolean) {
      const n = amountFor(i, max);
      const cost = priceOfMany(DRAGONS[i], S.owned[i], n);
      if (cost > S.gold) return sfx.nope();
      S.gold -= cost;
      S.owned[i] += n;
      sfx.buy();
      recompute();
      if (S.owned[i] === n) toast(`<b>${DRAGONS[i].name} hatched!</b> ${DRAGONS[i].blurb}`);
      refreshUI(true);
    }
    function buyUpgrade(u: Upgrade) {
      if (has(u.id) || S.gold < u.cost) return false;
      S.gold -= u.cost;
      S.ups.push(u.id);
      return true;
    }
    function buyUp(id: string, all: boolean) {
      let got = 0;
      if (all) {
        for (const u of available().sort((a, b) => a.cost - b.cost)) if (buyUpgrade(u)) got++;
      } else {
        const u = UPGRADES.find((x) => x.id === id);
        if (u && buyUpgrade(u)) got++;
      }
      if (!got) return sfx.nope();
      sfx.up();
      recompute();
      refreshUI(true);
    }
    function needMet(u: Upgrade) {
      const n = u.need;
      if (n.t === 'owned') return S.owned[DRAGONS.findIndex((d) => d.id === n.id)] >= n.n;
      if (n.t === 'clicks') return S.clicks >= n.n;
      return S.earned >= n.n;
    }
    const available = () => UPGRADES.filter((u) => !has(u.id) && needMet(u));

    function newMountain() {
      const gain = scalesGain();
      if (gain < 1) return;
      const keep = { lifetime: S.lifetime, scales: S.scales + gain, moves: S.moves + 1, time: S.time, won: S.won, clicks: S.clicks };
      S = { ...fresh(), ...keep, clicks: 0 };
      fury = 0;
      chest = null;
      coins.length = 0;
      sfx.roar();
      recompute();
      save();
      recordBest(GAME_ID, 'Ancient Scales', S.scales);
      modal.hidden = true;
      tab = 'dragons';
      showTab();
      toast(`<b>⛰️ New mountain!</b> You have ${S.scales} Ancient Scales: everything gives +${fmt(S.scales * SCALE_BONUS * 100)}% gold.`, 6);
    }

    // ---------- the shop panel ----------
    let dragonsKey = '';
    let upsKey = '';
    let mtnKey = '';
    function visibleDragons() {
      // owned ones, the next one, and one mystery dragon after that
      let n = 0;
      while (n < N && (S.owned[n] > 0 || S.lifetime >= DRAGONS[n].cost * 0.5 || n === 0)) n++;
      return Math.min(N, n + 1);
    }
    function refreshUI(force = false) {
      const vis = visibleDragons();
      const dk = `${vis}`;
      if (force || dk !== dragonsKey) {
        dragonsKey = dk;
        dragonsEl.innerHTML = DRAGONS.slice(0, vis).map((d, i) => {
          const secret = i === vis - 1 && S.owned[i] === 0 && S.lifetime < d.cost * 0.5 && i > 0;
          if (secret) return `<div class="hf-row secret"><i class="hf-ico">?</i><span><b>???</b><small>Gather more gold to find this dragon</small></span><em>${fmt(d.cost, true)}</em></div>`;
          return `<button class="hf-row" data-d="${i}"><i class="hf-ico">${dragonIcon(d)}</i><span><b>${d.name}</b><small class="hf-each"></small></span><em class="hf-price"></em><strong class="hf-own"></strong></button>`;
        }).join('');
      }
      dragonsEl.querySelectorAll<HTMLButtonElement>('[data-d]').forEach((b) => {
        const i = Number(b.dataset.d);
        const n = buyN === 0 ? Math.max(1, maxAffordable(DRAGONS[i], S.owned[i], S.gold)) : buyN;
        const cost = priceOfMany(DRAGONS[i], S.owned[i], n);
        b.disabled = cost > S.gold;
        setText(b.querySelector('.hf-price')!, (n > 1 ? `×${n} ` : '') + fmt(cost, true));
        setText(b.querySelector('.hf-own')!, S.owned[i] ? String(S.owned[i]) : '');
        setText(b.querySelector('.hf-each')!, `${fmt(eachGps[i], true)} gold/sec each${S.owned[i] ? ` · ${fmt(eachGps[i] * S.owned[i], true)}/sec total` : ''}`);
      });

      const av = available().sort((a, b) => a.cost - b.cost);
      const uk = av.map((u) => u.id).join(',');
      if (force || uk !== upsKey) {
        upsKey = uk;
        upsEl.innerHTML = av.length
          ? `<button class="hf-buyall" data-all="1">Buy every upgrade you can</button>` + av.map((u) => {
            const d = DRAGONS.find((x) => x.id === u.icon);
            return `<button class="hf-row up" data-u="${u.id}"><i class="hf-ico">${d ? dragonIcon(d) : ICONS[u.icon]}</i><span><b>${u.name}</b><small>${u.desc}</small></span><em>${fmt(u.cost, true)}</em></button>`;
          }).join('')
          : `<p class="hf-empty">No upgrades right now. Hatch more dragons, tap the hoard more and gather more gold to find new ones.</p>`;
        upsEl.insertAdjacentHTML('beforeend', `<p class="hf-empty">${S.ups.length} of ${UPGRADES.length} upgrades bought</p>`);
      }
      let canBuy = 0;
      upsEl.querySelectorAll<HTMLButtonElement>('[data-u]').forEach((b) => {
        const u = UPGRADES.find((x) => x.id === b.dataset.u)!;
        b.disabled = u.cost > S.gold;
        if (!b.disabled) canBuy++;
      });
      const all = upsEl.querySelector<HTMLButtonElement>('[data-all]');
      if (all) all.disabled = canBuy === 0;
      upsBadge.hidden = canBuy === 0;
      setText(upsBadge, String(canBuy));

      const gain = scalesGain();
      mtnBadge.hidden = gain < Math.max(1, S.scales * 0.5);
      const mk = `${S.scales}|${gain}|${tab}`;
      if (tab === 'mountain' && (force || mk !== mtnKey)) {
        mtnKey = mk;
        const next = Math.pow(S.scales + gain + 1, 2) * 1e6;
        mtnEl.innerHTML = `<div class="hf-mtn">
          <svg viewBox="0 0 120 60" aria-hidden="true"><path d="M0 60L30 18L44 34L66 6L92 40L104 28L120 60Z" fill="#6b5a7a" stroke="#2a1a10" stroke-width="2"/><path d="M60 14L66 6L72 14L68 12L66 16L63 12Z" fill="#fff"/><ellipse cx="66" cy="54" rx="22" ry="5" fill="#ffc83a"/></svg>
          <h3>Fly to a new mountain</h3>
          <p>Your dragons fly off to a bigger mountain. You start over with <b>no gold, dragons or upgrades</b>, but you get <b>Ancient Scales</b>. Each one makes all your gold +${SCALE_BONUS * 100}% forever.</p>
          <div class="hf-scales"><span>You have <b>${S.scales}</b> 🐉 scales (+${fmt(S.scales * SCALE_BONUS * 100)}%)</span><span>Fly now to get <b>+${gain}</b></span></div>
          <button class="hf-go" data-go="1" ${gain < 1 ? 'disabled' : ''}>${gain < 1 ? `Gather ${fmt(Math.max(0, 1e6 - S.lifetime), true)} more gold first` : `Fly away for ${gain} scale${gain === 1 ? '' : 's'}!`}</button>
          <small>Next scale at ${fmt(next, true)} gold gathered in all. Mountains flown to: ${S.moves}</small>
        </div>`;
      }
    }
    function setText(el: Element, t: string) {
      if (el.textContent !== t) el.textContent = t;
    }
    function showTab() {
      root.querySelectorAll<HTMLElement>('.hf-tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
      dragonsEl.hidden = tab !== 'dragons';
      amtEl.hidden = tab !== 'dragons';
      hintEl.hidden = tab === 'mountain';
      upsEl.hidden = tab !== 'ups';
      mtnEl.hidden = tab !== 'mountain';
      mtnKey = '';
      refreshUI(true);
    }
    dragonsEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-d]');
      if (b) buyDragon(Number(b.dataset.d), e.shiftKey);
    });
    upsEl.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('[data-all]')) return buyUp('', true);
      const b = t.closest<HTMLButtonElement>('[data-u]');
      if (b) buyUp(b.dataset.u!, e.shiftKey);
    });
    mtnEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-go]');
      if (!b || b.disabled) return;
      if (b.dataset.sure !== '1') {
        b.dataset.sure = '1';
        b.textContent = 'Are you sure? Tap again to fly!';
        return;
      }
      newMountain();
    });
    amtEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-n]');
      if (!b) return;
      buyN = Number(b.dataset.n);
      amtEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      refreshUI(true);
    });
    root.querySelector('.hf-tabs')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
      if (!b) return;
      tab = b.dataset.tab as typeof tab;
      showTab();
    });

    // ---------- menu, win ----------
    function fmtTime(sec: number) {
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
      return h ? `${h}h ${m}m` : `${m}m`;
    }
    function openMenu() {
      const owned = S.owned.reduce((a, b) => a + b, 0);
      modal.innerHTML = `<div class="hf-card">
        <h2>Your hoard</h2>
        <ul class="hf-stats">
          <li><span>Gold right now</span><b>${fmt(S.gold)}</b></li>
          <li><span>Gold per second</span><b>${fmt(gps(), true)}</b></li>
          <li><span>Gold per tap</span><b>${fmt(clickValue())}</b></li>
          <li><span>Gathered on this mountain</span><b>${fmt(S.earned)}</b></li>
          <li><span>Gathered in all</span><b>${fmt(S.lifetime)}</b></li>
          <li><span>Dragons</span><b>${owned}</b></li>
          <li><span>Taps</span><b>${S.clicks.toLocaleString('en-US')}</b></li>
          <li><span>Ancient Scales</span><b>${S.scales}</b></li>
          <li><span>Time played</span><b>${fmtTime(S.time)}</b></li>
        </ul>
        <p class="hf-goal">${S.won ? '👑 You are the Dragon Emperor!' : `Goal: gather ${fmt(WIN_GOLD)} gold in all to become the Dragon Emperor.`}</p>
        <div class="hf-btns"><button data-m="close" class="hf-go">Back to the hoard</button><button data-m="reset" class="hf-ghost">Start over</button></div>
      </div>`;
      modal.hidden = false;
    }
    function win() {
      S.won = true;
      save();
      sfx.chest();
      modal.innerHTML = `<div class="hf-card win">
        <div class="hf-crown">👑</div>
        <h2>Dragon Emperor!</h2>
        <p>You gathered ${fmt(WIN_GOLD)} gold. Every dragon in the world bows to your hoard. You beat Hoardfire!</p>
        <p>You can keep going: fly to new mountains and make the numbers even bigger.</p>
        <div class="hf-btns"><button data-m="close" class="hf-go">Keep hoarding</button></div>
      </div>`;
      modal.hidden = false;
    }
    modal.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const m = t.closest<HTMLElement>('[data-m]')?.dataset.m;
      if (m === 'close' || t === modal) modal.hidden = true;
      else if (m === 'reset') {
        const b = t.closest<HTMLButtonElement>('[data-m]')!;
        if (b.dataset.sure !== '1') {
          b.dataset.sure = '1';
          b.textContent = 'Tap again to erase everything';
          return;
        }
        S = fresh();
        fury = 0;
        recompute();
        save();
        modal.hidden = true;
        refreshUI(true);
      }
    });
    const setMuteIcon = () => (muteBtn.textContent = muted ? '🔇' : '🔊');
    setMuteIcon();
    root.querySelector('.hf-top')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b;
      if (b === 'exit') onExit();
      else if (b === 'mute') {
        muted = !muted;
        try {
          localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
        } catch {
          /* ignore */
        }
        setMuteIcon();
      } else if (b === 'menu') openMenu();
    });
    toastEl.addEventListener('click', () => (toastEl.hidden = true));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!modal.hidden) modal.hidden = true;
        else onExit();
        return;
      }
      if (!modal.hidden || e.repeat) return;
      if ((e.key === ' ' || e.key === 'Enter') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        const p = pile();
        tapHoard(p.cx + (Math.random() - 0.5) * p.w * 0.6, p.top + p.h * 0.4);
      } else if (e.key >= '1' && e.key <= '9') {
        const i = Number(e.key) - 1;
        if (i < visibleDragons() && (S.owned[i] > 0 || S.lifetime >= DRAGONS[i].cost * 0.5 || i === 0)) buyDragon(i, e.shiftKey);
      }
    };
    addEventListener('keydown', onKey);
    const onHide = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onHide);
    const ro = new ResizeObserver(() => layout());
    ro.observe(stage);
    layout();

    // ---------- start: gold gathered while you were away ----------
    recompute();
    const away = Math.min(AWAY_MAX, Math.max(0, (Date.now() - S.t) / 1000));
    if (dragonGps > 0 && away > 30) {
      const got = dragonGps * away * AWAY_RATE;
      addGold(got);
      setTimeout(() => toast(`<b>Welcome back!</b> Your dragons gathered ${fmt(got)} gold while you were away (${fmtTime(away)}).`, 6), 300);
    }

    // ---------- loop ----------
    let saveT = 0, bestT = 0;
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      time += dt;
      S.time += dt;
      const g = gps();
      if (g > 0) addGold(g * dt);
      squash = Math.max(0, squash - dt * 6);
      if (modOn('fury')) fury = Math.max(fury, 1);
      stepRobber(dt);
      const auto = perk('auto') * 2 + (modOn('auto') ? 8 : 0);
      if (auto) {
        autoT += dt * auto;
        while (autoT >= 1) { autoT--; const p = pile(); tapHoard(p.cx + (Math.random() - 0.5) * p.w * 0.6, p.top + p.h * 0.4); }
      }
      if (advanced()) {
        const tens = Math.floor(Math.log10(S.lifetime + 1));
        if (!nextCard) nextCard = Math.max(3, tens + 1);
        else if (tens >= nextCard) { nextCard = tens + 1; offerCards(`${fmt(S.lifetime)} gold gathered!`, CARDS, recompute); }
      }
      if (fury > 0) {
        fury -= dt;
        furyEl.hidden = fury <= 0;
        setText(furyEl, `🔥 DRAGON FURY ×${FURY_MULT} · ${Math.ceil(Math.max(0, fury))}s`);
      }
      if (toastT > 0 && (toastT -= dt) <= 0) toastEl.hidden = true;
      if (!chest) {
        chestIn -= dt * chestMult * (1 + perk('chest') * 0.4) * (modOn('chests') ? 5 : 1);
        if (chestIn <= 0) {
          chestIn = 60 + Math.random() * 60;
          const dir = Math.random() < 0.5 ? 1 : -1;
          chest = { x: dir > 0 ? -60 : W + 60, y: 0.2 + Math.random() * 0.25, t: 0, dir };
        }
      }
      if (!S.won && S.lifetime >= WIN_GOLD) win();
      setText(countEl, fmt(Math.floor(S.gold)));
      setText(rateEl, `${fmt(g, true)} per second${S.scales ? ` · 🐉 ${S.scales}` : ''}`);
      refreshUI();
      saveT += dt;
      if (saveT > 5) {
        saveT = 0;
        save();
      }
      bestT += dt;
      if (bestT > 60) {
        bestT = 0;
        recordBest(GAME_ID, 'Most gold gathered', Math.floor(S.lifetime));
      }
      draw(dt);
      raf = requestAnimationFrame(frame);
    };
    const offMods = onMods(recompute);
    refreshUI(true);
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      offMods();
      team.stop();
      save();
      recordBest(GAME_ID, 'Most gold gathered', Math.floor(S.lifetime));
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      ro.disconnect();
      root.innerHTML = '';
    };
  },
};
export default game;

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
