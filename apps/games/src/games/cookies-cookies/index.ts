// Cookies! Cookies!: an isometric cookie clicker from Tim's handwritten page (original code and art).
// You are not a person: your view is a set of tiny isometric boxes with the things you bought inside them,
// each making cookies (the currency) every second. Click the big cookie for 1 cookie. Every purchase makes that
// thing cost 5% more. Upgrades come in lines of 3+ levels, 64 in all.
import { surprises } from './surprise';
import './style.css';
import type { GameModule } from '../types';
import { recordBest } from '../../hub/account';
import { clicker } from '../../hub/mods/clicker';
import { BASE_IDLE, PRODUCERS, UPGRADES, fmt, priceOf, priceOfMany, roman, type Upgrade } from './data';
import { OUTLINE, SPRITES, cookie, icon, pointer } from './sprites';
import { realCrumb } from './real-cookie';

const GAME_ID = 'cookies-cookies';
const SAVE_KEY = 'cookies-cookies-save-v1';
const MUTE_KEY = 'cookies-cookies-muted';
const N = PRODUCERS.length;

interface SaveData {
  v: 1;
  cookies: number;
  baked: number; // all-time
  handmade: number; // cookies from clicking
  clicks: number;
  owned: number[];
  ups: string[];
  seen: number; // how many producers have been revealed
}

function fresh(): SaveData {
  return { v: 1, cookies: 0, baked: 0, handmade: 0, clicks: 0, owned: PRODUCERS.map(() => 0), ups: [], seen: 1 };
}

function load(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as Partial<SaveData>;
    const s = fresh();
    const num = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : def);
    s.cookies = num(d.cookies);
    s.baked = num(d.baked); // can be less than you have: presents don't count as baked
    s.handmade = num(d.handmade);
    s.clicks = num(d.clicks);
    if (Array.isArray(d.owned)) s.owned = PRODUCERS.map((_, i) => Math.floor(num(d.owned![i])));
    if (Array.isArray(d.ups)) s.ups = d.ups.filter((id) => UPGRADES.some((u) => u.id === id));
    s.seen = Math.min(N, Math.max(1, Math.floor(num(d.seen, 1))));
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
function unlockAudio() {
  if (!actx) {
    try {
      actx = new AudioContext();
    } catch {
      return;
    }
  }
  if (actx.state === 'suspended') void actx.resume();
}
function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!actx || muted) return;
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
}
const sfx = {
  click: () => tone(520 + Math.random() * 120, 0.09, 'sine', 0.18, -260),
  buy: () => {
    tone(660, 0.08, 'triangle', 0.15);
    tone(990, 0.12, 'triangle', 0.13, 0, 0.07);
  },
  upgrade: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.12, 0, i * 0.07)),
  no: () => tone(180, 0.12, 'square', 0.06, -40),
};

interface Floater {
  x: number;
  y: number;
  text: string;
  life: number;
  max: number;
  size: number;
  color: string;
}
interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  rot: number;
  v: number; // which crumb shape
}

const game: GameModule = {
  mount(root, { onExit }) {
    root.innerHTML = `
    <div class="cc">
      <div class="cc-stage">
        <canvas class="cc-canvas"></canvas>
        <div class="cc-count"><div class="cc-logo">Cookies! Cookies!</div><b>0</b><span>cookies</span><small></small></div>
        <div class="cc-top">
          <button data-b="menu" title="Stats and reset">☰</button>
          <button data-b="mute" title="Sound"></button>
          <button data-b="exit" title="Back to games">✕</button>
        </div>
        <div class="cc-tip" hidden></div>
      </div>
      <div class="cc-panel">
        <div class="cc-tabs">
          <button data-tab="shop" class="on">Shop</button>
          <button data-tab="ups">Upgrades <i class="cc-badge" hidden></i></button>
        </div>
        <div class="cc-amt">Buy <button data-n="1" class="on">×1</button><button data-n="10">×10</button><button data-n="100">×100</button></div>
        <div class="cc-list cc-shop"></div>
        <div class="cc-list cc-ups" hidden></div>
      </div>
      <div class="cc-menu" hidden></div>
    </div>`;
    const stage = root.querySelector<HTMLElement>('.cc-stage')!;
    const canvas = root.querySelector<HTMLCanvasElement>('.cc-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const countB = root.querySelector<HTMLElement>('.cc-count b')!;
    const countSmall = root.querySelector<HTMLElement>('.cc-count small')!;
    const tipEl = root.querySelector<HTMLElement>('.cc-tip')!;
    const shopEl = root.querySelector<HTMLElement>('.cc-shop')!;
    const upsEl = root.querySelector<HTMLElement>('.cc-ups')!;
    const amtEl = root.querySelector<HTMLElement>('.cc-amt')!;
    const badge = root.querySelector<HTMLElement>('.cc-badge')!;
    const menu = root.querySelector<HTMLElement>('.cc-menu')!;
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-b="mute"]')!;

    let S = load();
    let buyN = 1;
    let tab: 'shop' | 'ups' = 'shop';
    let stopped = false;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let saveT = 0;
    let bestT = 0;
    let uiT = 0;
    let emitT = 0;
    let squash = 0; // big cookie bounce
    let pressT = 0; // the hand pokes
    let hoverCookie = false;
    const floaters: Floater[] = [];
    const crumbs: Crumb[] = [];
    const boxPop = new Array(N).fill(0);

    // ---------- the numbers ----------
    const boost = clicker({
      stage, thing: 'cookies', raider: { name: 'Cookie bandit', skin: '#f0c49a', shirt: '#d0443c', legs: '#2c3a5e' },
      have: () => S.cookies, made: () => S.baked, perSec: () => cps, perTap: () => clickPower,
      earn: (n) => addCookies(n), lose: (n) => { S.cookies = Math.max(0, S.cookies - n); },
      tap: () => clickCookie(L.cx + (Math.random() - 0.5) * L.r, L.cy + (Math.random() - 0.5) * L.r), fmt: (n) => fmt(n), changed: () => recompute(),
      gifts: {
        money: 'cookies', fmt: (n) => `🍪 ${fmt(n)}`, have: () => S.cookies, addMoney: (n) => { S.cookies = Math.max(0, S.cookies + n); }, perSec: () => cps,
        things: PRODUCERS.map((p, i) => ({
          id: p.kind, name: p.name, icon: () => iconCanvas(p.kind, 36), own: () => S.owned[i],
          add: (n) => { S.owned[i] = Math.max(0, S.owned[i] + n); if (n > 0) { S.seen = Math.max(S.seen, i + 1); boxPop[i] = 1; } },
        })),
        upgrades: UPGRADES, hasUpgrade: (id) => S.ups.includes(id),
        facts: () => [['Cookies baked ever', fmt(S.baked)], ['Cookies per click', fmt(clickPower, true)]],
        changed: () => { recompute(); refreshUI(true); save(); },
      },
    });
    const surprise = surprises({
      stage, made: () => S.baked, perSec: () => cps / surprise.mult(), perTap: () => clickPower / surprise.mult(), earn: (n) => addCookies(n), fmt: (n) => fmt(n),
      changed: () => recompute(), sound: (won) => (won ? sfx.upgrade() : sfx.buy()),
    });
    if (import.meta.env.DEV) (window as unknown as { __cookies: unknown }).__cookies = surprise;
    let cps = 0;
    let clickPower = 1;
    let eachCps: number[] = PRODUCERS.map((p) => p.cps);
    function recompute() {
      const mult = PRODUCERS.map(() => 1);
      let clickMult = 1;
      let cursorPct = 0;
      let globalPct = 0;
      for (const id of S.ups) {
        const u = UPGRADES.find((x) => x.id === id);
        if (!u) continue;
        const e = u.effect;
        if (e.type === 'producer') {
          mult[PRODUCERS.findIndex((p) => p.kind === e.kind)] *= e.mult;
          if (e.clicks) clickMult *= e.mult;
        } else if (e.type === 'cursor') cursorPct += e.pct;
        else globalPct += e.pct;
      }
      const g = (1 + globalPct / 100) * boost.income() * surprise.mult();
      eachCps = PRODUCERS.map((p, i) => p.cps * mult[i] * g);
      cps = eachCps.reduce((a, c, i) => a + c * S.owned[i], BASE_IDLE * g);
      clickPower = (clickMult * g + (cps * cursorPct) / 100) * boost.tapPower();
    }
    recompute();

    const unlockedUp = (u: Upgrade) => {
      const n = u.need;
      if (n.type === 'owned') return S.owned[PRODUCERS.findIndex((p) => p.kind === n.kind)] >= n.n;
      if (n.type === 'clicks') return S.clicks >= n.n;
      return S.baked >= n.n;
    };
    // a line's levels show one at a time, in order
    const availableUps = () =>
      UPGRADES.filter(
        (u) => !S.ups.includes(u.id) && unlockedUp(u) && (u.level === 1 || S.ups.includes(`${u.line}-${u.level - 1}`)),
      ).sort((a, b) => a.cost - b.cost);

    function reveal() {
      // the next producer shows up once you've baked a good chunk of its price
      while (S.seen < N && (S.baked >= PRODUCERS[S.seen].cost * 0.4 || S.owned[S.seen] > 0)) S.seen++;
    }

    function save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(S));
      } catch {
        /* full or private */
      }
    }

    // ---------- layout ----------
    let W = 0;
    let H = 0;
    let dpr = 1;
    const L = { cx: 0, cy: 0, r: 50, gx: 0, gy: 0, tw: 100, sp: 130 };
    function layout() {
      const r = stage.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const wide = W > H * 1.15;
      const top = wide ? Math.min(110, H * 0.17) : 96; // room for the cookie counter
      let ax: number, ay: number, aw: number, ah: number;
      if (wide) {
        L.r = Math.min(W * 0.13, (H - top) * 0.32);
        L.cx = W * 0.18;
        L.cy = top + (H - top) * 0.5;
        ax = W * 0.33;
        ay = 46;
        aw = W * 0.67 - 10;
        ah = H - ay - 10;
      } else {
        L.r = Math.min(W * 0.25, (H - top) * 0.17);
        L.cx = W * 0.5;
        L.cy = top + L.r * 1.05;
        ay = L.cy + L.r * 1.25;
        ax = 6;
        aw = W - 12;
        ah = H - ay - 6;
      }
      // the grid of boxes with its platform is about 4.8 tiles wide and 2.9 tall
      const tw = Math.max(30, Math.min(aw / 4.8, ah / 2.9, 190));
      L.tw = tw;
      L.sp = tw * 1.55;
      L.gx = ax + aw / 2;
      L.gy = ay + Math.max(0, (ah - 2.9 * tw) / 2) + 0.6 * tw;
    }
    const cellPos = (n: number) => {
      const i = n % 3;
      const j = Math.floor(n / 3);
      return { x: L.gx + ((i - j) * L.sp) / 2, y: L.gy + ((i + j) * L.sp) / 4 };
    };
    const iso = (u: number, v: number) => ({ x: L.gx + ((u - v) * L.sp) / 2, y: L.gy + ((u + v) * L.sp) / 4 });

    // ---------- drawing ----------
    function poly(pts: { x: number; y: number }[], fill: string, stroke = true) {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) ctx.stroke();
    }
    const up = (p: { x: number; y: number }, h: number) => ({ x: p.x, y: p.y - h });

    function drawBackground() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#ffd9c2');
      g.addColorStop(0.55, '#ffeedd');
      g.addColorStop(1, '#e8dcff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // floating sprinkles
      const cols = ['#ff7ab8', '#6fc3ff', '#ffd23a', '#7ad67a', '#b98aff'];
      for (let i = 0; i < 26; i++) {
        const x = ((i * 137.5 + time * (6 + (i % 5))) % (W + 40)) - 20;
        const y = ((i * 89.3) % H) + Math.sin(time + i) * 6;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(i + time * 0.5);
        ctx.fillStyle = cols[i % 5];
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.roundRect(-5, -1.6, 10, 3.2, 1.6);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawPlatform() {
      const a = -0.55;
      const b = 2.55;
      const th = L.tw * 0.2;
      const pT = iso(a, a);
      const pR = iso(b, a);
      const pB = iso(b, b);
      const pL = iso(a, b);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.5, L.tw * 0.03);
      ctx.lineJoin = 'round';
      // shadow
      ctx.fillStyle = 'rgba(90,50,120,.15)';
      ctx.beginPath();
      ctx.ellipse(pB.x, pB.y + th + L.tw * 0.1, (pR.x - pL.x) * 0.45, L.tw * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      poly([pL, pB, up(pB, -th), up(pL, -th)], '#d9925a');
      poly([pB, pR, up(pR, -th), up(pB, -th)], '#b8743e');
      poly([pT, pR, pB, pL], '#fff1dc');
      // a checker of soft tiles on top
      ctx.save();
      ctx.beginPath();
      [pT, pR, pB, pL].forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = 'rgba(240,180,120,.22)';
      const step = (b - a) / 8;
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) {
          if ((i + j) % 2) continue;
          const u = a + i * step;
          const v = a + j * step;
          poly([iso(u, v), iso(u + step, v), iso(u + step, v + step), iso(u, v + step)], ctx.fillStyle as string, false);
        }
      ctx.restore();
      ctx.beginPath();
      [pT, pR, pB, pL].forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
    }

    // spots inside a box (u, v from 0 to 1), center first
    const SPOTS: Record<number, [number, number][]> = {
      1: [[0.5, 0.5]],
      2: [[0.3, 0.5], [0.7, 0.5]],
      3: [[0.3, 0.3], [0.7, 0.4], [0.4, 0.72]],
      4: [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]],
    };
    function spotsFor(n: number): [number, number][] {
      if (n <= 4) return SPOTS[n] ?? [];
      const out: [number, number][] = [];
      const g = n <= 6 ? [0.25, 0.75] : [0.2, 0.5, 0.8];
      const gu = n <= 6 ? [0.2, 0.5, 0.8] : g;
      for (const u of gu) for (const v of g) out.push([u, v]);
      return out.slice(0, n);
    }

    function drawBox(n: number) {
      const p = PRODUCERS[n];
      const { x, y: y0 } = cellPos(n);
      const pop = boxPop[n] > 0 ? Math.sin((1 - boxPop[n]) * Math.PI) * L.tw * 0.06 : 0;
      const y = y0 - pop;
      const tw = L.tw;
      const T = { x, y: y - tw / 4 };
      const R = { x: x + tw / 2, y };
      const B = { x, y: y + tw / 4 };
      const Lf = { x: x - tw / 2, y };
      const WH = tw * 0.34;
      const FH = tw * 0.14;
      const seen = n < S.seen;
      const owned = S.owned[n];
      const col = seen ? p.box : { inside: '#e6e0ea', wall: '#a49cb0', rim: '#d0c8da' };
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.5, tw * 0.028);
      ctx.lineJoin = 'round';
      // back walls (inside faces)
      poly([Lf, T, up(T, WH), up(Lf, WH)], col.rim);
      poly([T, R, up(R, WH), up(T, WH)], col.rim);
      poly([T, R, up(R, WH), up(T, WH)], 'rgba(60,20,40,.12)', false);
      // a little window on the back-left wall
      ctx.save();
      ctx.globalAlpha = 0.55;
      const wa = { x: Lf.x + (T.x - Lf.x) * 0.3, y: Lf.y + (T.y - Lf.y) * 0.3 - WH * 0.35 };
      const wb = { x: Lf.x + (T.x - Lf.x) * 0.62, y: Lf.y + (T.y - Lf.y) * 0.62 - WH * 0.35 };
      poly([wa, wb, up(wb, WH * 0.38), up(wa, WH * 0.38)], '#ffffff', false);
      ctx.restore();
      // floor
      poly([T, R, B, Lf], col.inside);
      // things inside
      if (seen) {
        const show = Math.min(owned, 9);
        const spots = spotsFor(show || 1);
        const s = tw * (show <= 1 ? 0.46 : show <= 4 ? 0.34 : 0.27);
        const list = spots.map(([u, v], k) => ({ u, v, k })).sort((a, b) => a.u + a.v - (b.u + b.v));
        if (!owned) ctx.globalAlpha = 0.28;
        for (const it of list) {
          const px = x + ((it.u - it.v) * tw) / 2;
          const py = y + ((it.u + it.v - 1) * tw) / 4;
          SPRITES[p.kind](ctx, px, py, s, time, it.k + n * 3);
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#8a7f99';
        ctx.font = `900 ${tw * 0.34}px ui-rounded, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x, y - tw * 0.1 + Math.sin(time * 2 + n) * 3);
      }
      // front walls (outside faces)
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.5, tw * 0.028);
      poly([Lf, B, up(B, FH), up(Lf, FH)], col.wall);
      poly([B, R, up(R, FH), up(B, FH)], col.wall);
      poly([B, R, up(R, FH), up(B, FH)], 'rgba(40,10,30,.2)', false);
      // rims on the top edges
      ctx.beginPath();
      ctx.moveTo(up(Lf, FH).x, up(Lf, FH).y);
      ctx.lineTo(up(B, FH).x, up(B, FH).y);
      ctx.lineTo(up(R, FH).x, up(R, FH).y);
      ctx.moveTo(up(Lf, WH).x, up(Lf, WH).y);
      ctx.lineTo(up(T, WH).x, up(T, WH).y);
      ctx.lineTo(up(R, WH).x, up(R, WH).y);
      ctx.stroke();
    }

    function drawLabel(n: number) {
      const p = PRODUCERS[n];
      const { x, y } = cellPos(n);
      const seen = n < S.seen;
      const fs = Math.max(10, Math.min(16, L.tw * 0.105));
      ctx.font = `800 ${fs}px ui-rounded, system-ui, sans-serif`;
      const text = seen ? (S.owned[n] ? `${p.name.replace('C. ', '')} ×${fmt(S.owned[n])}` : p.name.replace('C. ', '')) : '???';
      const w = ctx.measureText(text).width + fs * 1.1;
      const ly = y + L.tw / 4 + fs * 0.55;
      ctx.fillStyle = seen && S.owned[n] ? '#ffffff' : 'rgba(255,255,255,.7)';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.2, fs * 0.13);
      ctx.beginPath();
      ctx.roundRect(x - w / 2, ly - fs * 0.72, w, fs * 1.44, fs * 0.72);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = OUTLINE;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, ly + 1);
    }

    function drawBigCookie() {
      const { cx, cy, r } = L;
      // a real-looking white plate: soft shadow, glazed rim and a shallow well
      ctx.save();
      ctx.fillStyle = 'rgba(70,40,30,.22)';
      ctx.filter = `blur(${Math.max(2, r * 0.06)}px)`;
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.9, r * 1.12, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const rim = ctx.createLinearGradient(cx - r * 1.1, cy + r * 0.6, cx + r * 1.1, cy + r * 1.05);
      rim.addColorStop(0, '#ffffff');
      rim.addColorStop(0.55, '#f1eee9');
      rim.addColorStop(1, '#d3cdc4');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.82, r * 1.1, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,105,90,.35)';
      ctx.lineWidth = Math.max(1, r * 0.012);
      ctx.stroke();
      const well = ctx.createRadialGradient(cx, cy + r * 0.78, r * 0.1, cx, cy + r * 0.82, r * 0.8);
      well.addColorStop(0, '#fbfaf7');
      well.addColorStop(0.8, '#ebe7e0');
      well.addColorStop(1, '#d9d3ca');
      ctx.fillStyle = well;
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.82, r * 0.8, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = Math.max(1, r * 0.015);
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.82, r * 1.02, r * 0.26, 0, Math.PI * 1.05, Math.PI * 1.6);
      ctx.stroke();
      // the cookie, squashing a little when clicked
      const sq = Math.sin(squash * Math.PI) * 0.05;
      const hov = hoverCookie ? 1.02 : 1;
      ctx.save();
      ctx.translate(cx, cy + r * 0.2);
      ctx.scale((1 + sq) * hov, (1 - sq) * hov);
      cookie(ctx, 0, -r * 0.2, r);
      ctx.restore();
      // the hand that pokes it (the game's icon)
      const poke = pressT > 0 ? Math.sin(pressT * Math.PI) : 0;
      const idle = Math.sin(time * 2.2) * 0.05;
      const tipX = cx + r * (0.62 - poke * 0.1);
      const tipY = cy - r * (0.52 - poke * 0.14) - r * idle * 0.4;
      pointer(ctx, tipX, tipY, r * 0.62, -0.75 + idle);
      if (poke > 0.6) {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = Math.max(2, r * 0.035);
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = -2.4 + i * 0.5;
          ctx.moveTo(tipX + Math.cos(a) * r * 0.12, tipY + Math.sin(a) * r * 0.12);
          ctx.lineTo(tipX + Math.cos(a) * r * 0.24, tipY + Math.sin(a) * r * 0.24);
        }
        ctx.stroke();
      }
    }

    function drawEffects(dt: number) {
      for (let i = crumbs.length - 1; i >= 0; i--) {
        const c = crumbs[i];
        c.life -= dt;
        c.vy += 900 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += dt * 6;
        if (c.life <= 0) {
          crumbs.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, c.life * 2);
        realCrumb(ctx, c.x, c.y, c.r, c.rot, c.v);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i];
        f.life -= dt;
        f.y -= dt * 46;
        if (f.life <= 0) {
          floaters.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, (f.life / f.max) * 2);
        ctx.font = `900 ${f.size}px ui-rounded, system-ui, sans-serif`;
        ctx.lineWidth = f.size * 0.22;
        ctx.strokeStyle = OUTLINE;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    }

    function draw(dt: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBackground();
      drawPlatform();
      for (let d = 0; d <= 4; d++) for (let n = 0; n < N; n++) if ((n % 3) + Math.floor(n / 3) === d) drawBox(n);
      for (let n = 0; n < N; n++) drawLabel(n);
      drawBigCookie();
      drawEffects(dt);
    }

    // ---------- actions ----------
    function addCookies(n: number) {
      S.cookies += n;
      S.baked += n;
    }

    function clickCookie(x: number, y: number) {
      unlockAudio();
      const got = clickPower;
      boost.tapped();
      surprise.tapped();
      addCookies(got);
      S.handmade += got;
      S.clicks++;
      squash = 1;
      pressT = 1;
      sfx.click();
      floaters.push({ x: x + (Math.random() - 0.5) * 20, y: y - 10, text: `+${fmt(got, true)}`, life: 1, max: 1, size: Math.max(16, L.r * 0.2), color: '#fff3c4' });
      for (let i = 0; i < 4; i++)
        crumbs.push({ x, y, vx: (Math.random() - 0.5) * 300, vy: -200 - Math.random() * 250, r: 3 + Math.random() * 4, life: 0.9, rot: Math.random() * 6, v: Math.floor(Math.random() * 6) });
      if (floaters.length > 60) floaters.splice(0, floaters.length - 60);
      if (crumbs.length > 80) crumbs.splice(0, crumbs.length - 80);
      // cursor upgrades scale with cps, so recompute when they're on
      refreshSoon();
    }

    function buy(n: number) {
      const p = PRODUCERS[n];
      const count = buyN;
      const price = priceOfMany(p, S.owned[n], count);
      if (S.cookies < price) {
        sfx.no();
        return;
      }
      unlockAudio();
      S.cookies -= price;
      S.owned[n] += count;
      boxPop[n] = 1;
      sfx.buy();
      recompute();
      reveal();
      const { x, y } = cellPos(n);
      floaters.push({ x, y: y - L.tw * 0.4, text: `+${count} ${p.name.replace('C. ', '')}`, life: 1.2, max: 1.2, size: Math.max(13, L.tw * 0.13), color: '#ffffff' });
      refreshUI(true);
      save();
    }

    function buyUpgrade(id: string) {
      const u = UPGRADES.find((x) => x.id === id);
      if (!u || S.ups.includes(id) || S.cookies < u.cost) {
        sfx.no();
        return;
      }
      unlockAudio();
      S.cookies -= u.cost;
      S.ups.push(id);
      sfx.upgrade();
      recompute();
      floaters.push({ x: L.cx, y: L.cy - L.r * 1.1, text: u.name + '!', life: 1.6, max: 1.6, size: Math.max(16, L.r * 0.18), color: '#ffe066' });
      refreshUI(true);
      save();
    }

    // ---------- the shop panel ----------
    function iconCanvas(line: string, px: number) {
      const c = document.createElement('canvas');
      const d = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(px * d);
      c.style.width = c.style.height = `${px}px`;
      const g = c.getContext('2d')!;
      g.scale(d, d);
      icon(g, line, px);
      return c;
    }

    const rows: { el: HTMLButtonElement; price: HTMLElement; owned: HTMLElement; info: HTMLElement; name: HTMLElement }[] = [];
    PRODUCERS.forEach((p, n) => {
      const el = document.createElement('button');
      el.className = 'cc-row';
      el.dataset.n = String(n);
      el.innerHTML = `<span class="cc-ic"></span><span class="cc-mid"><b class="cc-name"></b><span class="cc-info"></span><span class="cc-price"></span></span><span class="cc-owned"></span>`;
      el.querySelector('.cc-ic')!.appendChild(iconCanvas(p.kind, 50));
      shopEl.appendChild(el);
      rows.push({
        el,
        price: el.querySelector('.cc-price')!,
        owned: el.querySelector('.cc-owned')!,
        info: el.querySelector('.cc-info')!,
        name: el.querySelector('.cc-name')!,
      });
    });

    let upsKey = '';
    function buildUps() {
      const list = availableUps();
      const key = list.map((u) => u.id).join(',') + '|' + S.ups.length;
      badge.hidden = list.length === 0;
      badge.textContent = String(list.length);
      if (key === upsKey) return list;
      upsKey = key;
      upsEl.innerHTML = '';
      if (!list.length) {
        const e = document.createElement('p');
        e.className = 'cc-empty';
        e.textContent = S.ups.length === UPGRADES.length ? 'You bought every upgrade!' : 'No upgrades yet. Buy more things to unlock them!';
        upsEl.appendChild(e);
      }
      for (const u of list) {
        const el = document.createElement('button');
        el.className = 'cc-up';
        el.dataset.u = u.id;
        el.innerHTML = `<span class="cc-ic"><i class="cc-lv">${roman(u.level)}</i></span><span class="cc-mid"><b></b><span class="cc-desc"></span><span class="cc-price"></span></span>`;
        el.querySelector('.cc-ic')!.prepend(iconCanvas(u.line, 46));
        el.querySelector('b')!.textContent = u.name;
        el.querySelector('.cc-desc')!.textContent = u.desc;
        el.querySelector('.cc-price')!.textContent = `🍪 ${fmt(u.cost)}`;
        upsEl.appendChild(el);
      }
      const done = document.createElement('p');
      done.className = 'cc-done';
      done.textContent = `Bought ${S.ups.length} of ${UPGRADES.length} upgrades`;
      upsEl.appendChild(done);
      return list;
    }

    function refreshUI(force = false) {
      if (!force && uiT > 0) return;
      uiT = 0.25;
      reveal();
      PRODUCERS.forEach((p, n) => {
        const r = rows[n];
        const seen = n < S.seen;
        r.el.hidden = n > S.seen; // show only one mystery row
        r.el.classList.toggle('locked', !seen);
        const price = priceOfMany(p, S.owned[n], buyN);
        r.el.classList.toggle('poor', S.cookies < price);
        r.name.textContent = seen ? p.name : '???';
        r.info.textContent = seen ? `makes ${fmt(eachCps[n], true)}/sec each` : 'Bake more cookies to find out';
        r.price.textContent = `🍪 ${fmt(price)}`;
        r.owned.textContent = S.owned[n] ? fmt(S.owned[n]) : '';
      });
      const list = buildUps();
      for (const el of upsEl.querySelectorAll<HTMLButtonElement>('.cc-up')) {
        const u = list.find((x) => x.id === el.dataset.u);
        el.classList.toggle('poor', !u || S.cookies < u.cost);
      }
    }
    let soon = false;
    function refreshSoon() {
      soon = true;
    }

    function updateCount() {
      countB.textContent = fmt(S.cookies);
      countSmall.textContent = `per second: ${fmt(cps, true)}`;
    }

    function showTip(n: number) {
      const p = PRODUCERS[n];
      if (n >= S.seen) {
        tipEl.innerHTML = '<b>???</b><span>Keep baking to find out what goes in this box.</span>';
      } else {
        const total = eachCps[n] * S.owned[n];
        tipEl.innerHTML = `<b></b><span></span><span></span>`;
        const [b, s1, s2] = tipEl.children;
        b.textContent = `${p.name} ×${fmt(S.owned[n])}`;
        s1.textContent = p.blurb;
        s2.textContent = S.owned[n] ? `Making ${fmt(total, true)} cookies per second` : `Costs ${fmt(priceOf(p, 0))} cookies`;
      }
      tipEl.hidden = false;
      tipT = 3;
    }
    let tipT = 0;

    function openMenu() {
      menu.hidden = false;
      menu.innerHTML = `
        <div class="cc-card">
          <h2>Cookies! Cookies!</h2>
          <dl>
            <dt>Cookies baked (all time)</dt><dd>${fmt(S.baked)}</dd>
            <dt>Cookies per second</dt><dd>${fmt(cps, true)}</dd>
            <dt>Cookies per click</dt><dd>${fmt(clickPower, true)}</dd>
            <dt>Big cookie clicks</dt><dd>${fmt(S.clicks)}</dd>
            <dt>Cookies from clicking</dt><dd>${fmt(S.handmade)}</dd>
            <dt>Things bought</dt><dd>${fmt(S.owned.reduce((a, b) => a + b, 0))}</dd>
            <dt>Upgrades</dt><dd>${S.ups.length} / ${UPGRADES.length}</dd>
          </dl>
          <div class="cc-menu-btns">
            <button class="cc-btn" data-m="close">Keep baking</button>
            <button class="cc-btn red" data-m="reset">Start over</button>
          </div>
        </div>`;
    }

    // ---------- input ----------
    function stagePoint(e: { clientX: number; clientY: number }) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    const onCookie = (x: number, y: number) => Math.hypot(x - L.cx, y - L.cy) < L.r * 1.05;
    function boxAt(x: number, y: number) {
      for (let n = N - 1; n >= 0; n--) {
        const c = cellPos(n);
        const dx = Math.abs(x - c.x) / (L.tw / 2);
        const dy = Math.abs(y - (c.y - L.tw * 0.15)) / (L.tw * 0.45);
        if (dx + dy < 1.05) return n;
      }
      return -1;
    }
    canvas.addEventListener('pointerdown', (e) => {
      const { x, y } = stagePoint(e);
      if (onCookie(x, y)) {
        e.preventDefault();
        clickCookie(x, y);
        return;
      }
      const n = boxAt(x, y);
      if (n >= 0) showTip(n);
    });
    canvas.addEventListener('pointermove', (e) => {
      const { x, y } = stagePoint(e);
      hoverCookie = e.pointerType === 'mouse' && onCookie(x, y);
      canvas.style.cursor = hoverCookie || boxAt(x, y) >= 0 ? 'pointer' : 'default';
    });
    canvas.addEventListener('pointerleave', () => (hoverCookie = false));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    shopEl.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.cc-row');
      if (!row || row.classList.contains('locked')) return;
      buy(Number(row.dataset.n));
    });
    upsEl.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('.cc-up');
      if (el?.dataset.u) buyUpgrade(el.dataset.u);
    });
    amtEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (!b) return;
      buyN = Number(b.dataset.n);
      amtEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      refreshUI(true);
    });
    root.querySelector('.cc-tabs')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
      if (!b) return;
      tab = b.dataset.tab as 'shop' | 'ups';
      root.querySelectorAll('.cc-tabs button').forEach((x) => x.classList.toggle('on', x === b));
      shopEl.hidden = tab !== 'shop';
      amtEl.hidden = tab !== 'shop';
      upsEl.hidden = tab !== 'ups';
      refreshUI(true);
    });
    const setMuteIcon = () => (muteBtn.textContent = muted ? '🔇' : '🔊');
    setMuteIcon();
    root.querySelector('.cc-top')!.addEventListener('click', (e) => {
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
    menu.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const m = t.closest<HTMLElement>('[data-m]')?.dataset.m;
      if (m === 'close' || t === menu) menu.hidden = true;
      else if (m === 'reset') {
        const b = t.closest<HTMLButtonElement>('[data-m]')!;
        if (b.dataset.sure !== '1') {
          b.dataset.sure = '1';
          b.textContent = 'Tap again to erase everything';
          return;
        }
        S = fresh();
        recompute();
        upsKey = '';
        save();
        menu.hidden = true;
        refreshUI(true);
      }
    });
    tipEl.addEventListener('click', () => (tipEl.hidden = true));

    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') {
        if (!menu.hidden) menu.hidden = true;
        else onExit();
      } else if ((e.key === ' ' || e.key === 'Enter') && menu.hidden && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        clickCookie(L.cx, L.cy);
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

    // ---------- loop ----------
    const frame = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      time += dt;
      if (cps > 0) addCookies(cps * dt);
      if (menu.hidden) { boost.step(dt); surprise.step(dt); }
      squash = Math.max(0, squash - dt * 5);
      pressT = Math.max(0, pressT - dt * 6);
      for (let n = 0; n < N; n++) boxPop[n] = Math.max(0, boxPop[n] - dt * 3);
      // each box with things in it puffs out what it made, once a second
      emitT -= dt;
      if (emitT <= 0) {
        emitT = 1;
        for (let n = 0; n < N; n++) {
          if (!S.owned[n]) continue;
          const c = cellPos(n);
          floaters.push({ x: c.x + (Math.random() - 0.5) * L.tw * 0.3, y: c.y - L.tw * 0.55, text: `+${fmt(eachCps[n] * S.owned[n], true)}`, life: 0.9, max: 0.9, size: Math.max(11, L.tw * 0.1), color: '#ffe9a8' });
        }
      }
      if (tipT > 0 && (tipT -= dt) <= 0) tipEl.hidden = true;
      uiT -= dt;
      if (soon) {
        soon = false;
        recompute();
      }
      refreshUI();
      updateCount();
      saveT += dt;
      if (saveT > 5) {
        saveT = 0;
        save();
      }
      bestT += dt;
      if (bestT > 60) {
        bestT = 0;
        recordBest(GAME_ID, 'Most cookies baked', Math.floor(S.baked));
      }
      draw(dt);
      raf = requestAnimationFrame(frame);
    };
    refreshUI(true);
    raf = requestAnimationFrame(frame);

    return () => {
      stopped = true;
      boost.stop(); surprise.stop();
      cancelAnimationFrame(raf);
      save();
      recordBest(GAME_ID, 'Most cookies baked', Math.floor(S.baked));
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      ro.disconnect();
      root.innerHTML = '';
    };
  },
};
export default game;
