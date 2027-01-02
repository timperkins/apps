// Bauk, bauk!: make your farmer, then run a sunny chicken farm. All the chickens live in a big barn, where they lay
// eggs onto a conveyor belt that carries them to a chest. Take the eggs, sell them at the market stand and buy more
// chickens (up to 1 followed by 53 zeros). Merge pairs of the same kind into a better chicken. Chickens always cost the same.
// When the belt can't carry eggs fast enough it switches to rainbow eggs, each one a bundle of many eggs.
import { drawBlocky, stride, type BlockyLook } from '../../hub/blocky';
import { giftBox } from '../../net/gifts';
import { onBoost, pile } from '../../hub/boosts';
import './style.css';
import type { GameModule } from '../types';
import { nameTag, together } from '../../net/together';
import { gameFinished, gameStarted } from '../../lab';

const W = 960;
const H = 600;
const SAVE_KEY = 'bauk-bauk-save-v1';
const MUTE_KEY = 'bauk-bauk-muted';
const COST = 20; // chickens always cost the same
const LAY = 4; // seconds between eggs
// Tim: every clicker game always gives you idle income, even before you buy anything.
// A farmhand slowly sells eggs straight from the chest. Taking them yourself is much faster.
const HAND_EVERY = 5; // seconds between sales
const RUN_Y = 580; // where the golden runaway dashes past
const HAND_SHARE = 0.02; // of what's in the chest, at least 1 egg
const MAX_CHICKENS = 1e53; // 100,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000
const MAX_TEXT = '100,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000,000';
const COLS = 5;
const SLOT_GAP = 0.5; // seconds between eggs from one group: past that the belt is at max and carries rainbow eggs
const BELT_Y = 300;
const BELT_X0 = 150;
const BELT_X1 = 805;
const BELT_SPEED = 80;
const CHEST = { x: 850, y: 300 };
const BARN = { x0: 50, x1: 925, door: 780 }; // the barn's walls, and where the walk-in doorway on the right starts
const SELL = { x: 175, y: 500 };
const SHOP = { x: 480, y: 505 };
const SPOTS = {
  chest: { x: 850, y: 380 },
  sell: { x: 278, y: 540 },
  shop: { x: 583, y: 545 },
};
type Station = keyof typeof SPOTS;

interface Level {
  name: string;
  body: string;
  wing: string;
  egg: string;
  value: number;
}
const LEVELS: Level[] = [
  { name: 'White Hen', body: '#fbfaf4', wing: '#e3e0d4', egg: '#fbf6ea', value: 2 },
  { name: 'Brown Hen', body: '#b8733c', wing: '#8f5428', egg: '#d9a06a', value: 5 },
  { name: 'Speckled Hen', body: '#d8cdb8', wing: '#7d6a55', egg: '#e8dcc4', value: 13 },
  { name: 'Blue Hen', body: '#6aa8e8', wing: '#3c74b8', egg: '#a8d4ff', value: 34 },
  { name: 'Green Hen', body: '#5fc06a', wing: '#2f8a3c', egg: '#9be8a2', value: 90 },
  { name: 'Purple Hen', body: '#a070e0', wing: '#6d3fb0', egg: '#cfb0ff', value: 240 },
  { name: 'Silver Hen', body: '#c8d0dc', wing: '#8a96a8', egg: '#e6ecf4', value: 640 },
  { name: 'Golden Hen', body: '#ffcf3a', wing: '#d89a10', egg: '#ffe066', value: 1700 },
  { name: 'Rainbow Hen', body: '#ff6fa8', wing: '#7f6bff', egg: '#ffffff', value: 4500 },
  { name: 'Sun Hen', body: '#ffb020', wing: '#ff6a1a', egg: '#fff3a0', value: 12000 },
];
const MAX = LEVELS.length;

interface Look {
  name: string;
  skin: string;
  shirt: string;
  pants: string;
  hat: number;
}
const SKINS = ['#ffe0c4', '#f1c9a0', '#d9a273', '#a86f45', '#7a4a2a'];
const SHIRTS = ['#e74c3c', '#3a8fe0', '#2fb36a', '#f2b51c', '#9b59d6', '#ff7ab8', '#2c3e50'];
const PANTS = ['#3b5bab', '#5a3a20', '#2f2f3a', '#6b8a3a'];
const HATS = ['Straw hat', 'Cap', 'Cowboy hat', 'Bow', 'No hat'];

interface Pile {
  n: number;
  v: number;
}
interface SaveData {
  v: 2;
  look: Look;
  money: number;
  counts: number[]; // how many chickens of each level (index 0 = level 1)
  chest: Pile;
  basket: Pile;
  best: number;
  earned: number;
  t: number;
}

function readSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const s = raw ? (JSON.parse(raw) as Omit<SaveData, 'v'> & { v: number; nests?: number[] }) : null;
    if (!s) return null;
    if (s.v === 1 && Array.isArray(s.nests)) {
      // first version kept chickens in 14 nests: count them up
      s.counts = new Array(MAX).fill(0);
      for (const l of s.nests) if (l) s.counts[l - 1]++;
      delete s.nests;
      s.v = 2;
    }
    if (s.v !== 2 || !Array.isArray(s.counts)) return null;
    while (s.counts.length < MAX) s.counts.push(0);
    return s as SaveData;
  } catch {
    return null;
  }
}
function writeSave(s: SaveData) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: keep playing */
  }
}

// Short names for big numbers: million, billion, trillion, quadrillion, quintillion, sextillion, septillion,
// octillion, nonillion, decillion, undecillion, duodecillion, tredecillion, quattuordecillion, quindecillion,
// sexdecillion, septendecillion. Past that it switches to "×10^" so nothing ever shows as Infinity or NaN.
const SUFFIXES = ['M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td', 'Qad', 'Qid', 'Sxd', 'Spd'];
const fmtN = (n: number) => {
  if (!Number.isFinite(n)) return '∞';
  n = Math.floor(n);
  if (n < 1e6) return n.toLocaleString('en-US');
  let e = Math.floor(Math.log10(n));
  let m = n / 10 ** e;
  if (Number(m.toFixed(2)) >= 10) {
    // 9.999 would round up to "10.00": move to the next power instead
    e++;
    m /= 10;
  }
  const k = Math.floor(e / 3) - 2; // 1e6 → 0 (M)
  if (k < SUFFIXES.length) return (m * 10 ** (e - 3 * (k + 2))).toFixed(2) + SUFFIXES[k];
  return m.toFixed(2) + '×10^' + e;
};
const fmt = (n: number) => '$' + fmtN(n);
const total = (counts: number[]) => counts.reduce((a, b) => a + b, 0);

// ---------- sound (synthesized, no files) ----------
let actx: AudioContext | null = null;
let muted = false;
function ac() {
  if (muted) return null;
  if (!actx) {
    try {
      actx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (actx.state === 'suspended') void actx.resume();
  return actx;
}
function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}
const sfx = {
  bauk: () => {
    const p = 1 + Math.random() * 0.3;
    tone(620 * p, 0.07, 'square', 0.035, 200);
    tone(760 * p, 0.12, 'square', 0.035, -300, 0.09);
  },
  pop: () => tone(500, 0.08, 'sine', 0.08, 300),
  coin: () => {
    tone(988, 0.08, 'square', 0.05);
    tone(1319, 0.2, 'square', 0.05, 0, 0.08);
  },
  buy: () => {
    tone(523, 0.08, 'triangle', 0.1);
    tone(784, 0.14, 'triangle', 0.1, 0, 0.07);
  },
  merge: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.09, 0, i * 0.06));
  },
  nope: () => tone(200, 0.15, 'sawtooth', 0.05, -60),
  win: () => {
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.2, 'triangle', 0.1, 0, i * 0.1));
  },
};

// ---------- drawing helpers ----------
type Ctx = CanvasRenderingContext2D;

function ell(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

function drawEgg(c: Ctx, x: number, y: number, lvl: number, t: number, s = 1) {
  const L = LEVELS[lvl - 1];
  let fill = L.egg;
  if (lvl === 9) fill = `hsl(${(t * 120 + x) % 360} 90% 72%)`;
  ell(c, x, y + 6 * s, 6 * s, 2 * s, 'rgba(0,0,0,.18)');
  ell(c, x, y, 6 * s, 8 * s, fill);
  c.lineWidth = 1;
  c.strokeStyle = 'rgba(80,50,20,.35)';
  c.stroke();
  if (lvl === 3) {
    c.fillStyle = '#9a7d5a';
    c.fillRect(x - 3 * s, y - 2 * s, 1.6 * s, 1.6 * s);
    c.fillRect(x + 2 * s, y + 2 * s, 1.6 * s, 1.6 * s);
  }
  ell(c, x - 2 * s, y - 3 * s, 1.6 * s, 2.4 * s, 'rgba(255,255,255,.7)');
  if (lvl >= 8 && Math.sin(t * 6 + x) > 0.6) {
    c.fillStyle = '#fff';
    c.fillRect(x + 4 * s, y - 7 * s, 2, 2);
  }
}

/** A rainbow egg: what the belt carries once it's at max. Each one is a bundle of many eggs. */
function drawRainbowEgg(c: Ctx, x: number, y: number, t: number) {
  const s = 1.35;
  ell(c, x, y + 8, 8, 2.6, 'rgba(0,0,0,.18)');
  c.save();
  c.beginPath();
  c.ellipse(x, y, 6 * s, 8 * s, 0, 0, Math.PI * 2);
  c.clip();
  const bands = ['#ff4d4d', '#ff9f1c', '#ffe03a', '#4cd964', '#3aa0ff', '#8e5cff'];
  const off = (t * 14) % 3.6;
  for (let i = -1; i < 7; i++) {
    c.fillStyle = bands[(i + 6) % 6];
    c.fillRect(x - 10, y - 11 + i * 3.6 + off, 20, 3.7);
  }
  c.restore();
  c.lineWidth = 1.2;
  c.strokeStyle = 'rgba(255,255,255,.9)';
  c.beginPath();
  c.ellipse(x, y, 6 * s, 8 * s, 0, 0, Math.PI * 2);
  c.stroke();
  ell(c, x - 2.5, y - 4, 1.8, 2.8, 'rgba(255,255,255,.75)');
  if (Math.sin(t * 8 + x * 0.3) > 0.3) {
    c.fillStyle = '#fff';
    c.fillRect(x + 6, y - 10, 2, 2);
    c.fillRect(x - 9, y + 2, 2, 2);
  }
}

function drawChicken(c: Ctx, x: number, y: number, lvl: number, t: number, squash: number, scale = 1, face = 1) {
  const L = LEVELS[lvl - 1];
  c.save();
  c.translate(x, y);
  c.scale(scale * face, scale);
  const sq = 1 - squash * 0.18;
  const st = 1 + squash * 0.12;
  if (lvl === MAX) {
    // sun hen: glowing rays
    c.save();
    c.rotate(t * 0.8);
    c.fillStyle = 'rgba(255,200,60,.35)';
    for (let i = 0; i < 10; i++) {
      c.rotate(Math.PI / 5);
      c.beginPath();
      c.moveTo(0, -30);
      c.lineTo(6, -46);
      c.lineTo(-6, -46);
      c.fill();
    }
    c.restore();
  }
  ell(c, 0, 16, 20, 5, 'rgba(0,0,0,.2)');
  c.scale(st, sq);
  let body = L.body;
  let wing = L.wing;
  if (lvl === 9) {
    body = `hsl(${(t * 90) % 360} 85% 68%)`;
    wing = `hsl(${(t * 90 + 120) % 360} 80% 58%)`;
  }
  // tail
  c.fillStyle = wing;
  c.beginPath();
  c.moveTo(-14, 0);
  c.lineTo(-26, -14);
  c.lineTo(-22, -2);
  c.lineTo(-28, -6);
  c.lineTo(-16, 8);
  c.fill();
  // legs
  c.strokeStyle = '#e8a020';
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(-4, 10);
  c.lineTo(-5, 17);
  c.moveTo(5, 10);
  c.lineTo(6, 17);
  c.stroke();
  // body
  ell(c, 0, 2, 18, 14, body);
  if (lvl === 3) {
    c.fillStyle = '#7d6a55';
    for (const [dx, dy] of [[-8, -2], [-2, 6], [6, 0], [-10, 7], [2, -6]]) c.fillRect(dx, dy, 2.5, 2.5);
  }
  // wing
  const flap = Math.sin(t * 3 + x) * 0.15;
  ell(c, -3, 3, 10, 7, wing, -0.2 + flap);
  // head
  ell(c, 11, -11, 9, 9, body);
  // comb + wattle
  c.fillStyle = lvl === MAX ? '#ff3a1a' : '#e8302a';
  c.beginPath();
  c.arc(8, -20, 3, 0, Math.PI * 2);
  c.arc(12, -21, 3.4, 0, Math.PI * 2);
  c.arc(16, -19, 2.8, 0, Math.PI * 2);
  c.fill();
  ell(c, 18, -5, 2.2, 3.4, '#e8302a');
  // beak
  c.fillStyle = '#f5a623';
  c.beginPath();
  c.moveTo(19, -12);
  c.lineTo(26, -9);
  c.lineTo(19, -7);
  c.fill();
  // eye
  ell(c, 14, -13, 2, 2.2, '#1a1a1a');
  ell(c, 14.6, -13.8, 0.7, 0.7, '#fff');
  if (lvl === 7 || lvl === 8) {
    c.fillStyle = 'rgba(255,255,255,.6)';
    c.fillRect(-8, -6, 3, 3);
  }
  c.restore();
}

function drawFarmer(c: Ctx, x: number, y: number, look: Look, walk: number, face: number, basket: number, t: number) {
  c.save();
  c.translate(x, y);
  const kind = (['brim', 'cap', 'brim'] as const)[look.hat];
  const who: BlockyLook = {
    skin: look.skin, shirt: look.shirt, pants: look.pants, hair: '#5a3418', shoes: '#4a2c16', style: look.hat === 3 ? 'long' : 'curly', face: 'happy',
    hat: kind && ['#e8c46a', look.shirt, '#8a5a2b'][look.hat], hatKind: kind,
  };
  drawBlocky(c, 0, 0, 70, who, { walk: stride(walk, walk !== 0, face), look: face * 0.8 });
  // the bib and straps of their overalls
  c.fillStyle = look.pants;
  c.fillRect(-8, -42, 3, 12);
  c.fillRect(5, -42, 3, 12);
  rrect(c, -9, -33, 18, 12, 3, look.pants);
  if (look.hat === 3) { // a bow
    c.fillStyle = '#ff5fa2';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(6, -66); c.lineTo(6 + s * 10, -72); c.lineTo(6 + s * 10, -60); c.closePath(); c.fill(); }
    ell(c, 6, -66, 3, 3, '#ff8fc0');
  }
  // basket
  if (basket > 0) {
    const n = Math.min(basket, 7);
    for (let i = 0; i < n; i++) {
      const ex = -9 + (i % 4) * 6, ey = -26 - Math.floor(i / 4) * 5;
      ell(c, ex, ey, 3.5, 4.5, '#fbf6ea');
    }
    rrect(c, -14, -26, 28, 13, 4, '#b7803e');
    c.strokeStyle = '#7a4f22';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-12, -20);
    c.lineTo(12, -20);
    c.stroke();
    c.beginPath();
    c.arc(0, -26, 12, Math.PI, 0);
    c.stroke();
  }
  // name tag
  c.font = 'bold 13px ui-rounded, system-ui, sans-serif';
  c.textAlign = 'center';
  c.lineWidth = 3;
  c.strokeStyle = 'rgba(0,0,0,.5)';
  c.strokeText(look.name, 0, -84 - Math.sin(t * 2) * 0.5);
  c.fillStyle = '#fff';
  c.fillText(look.name, 0, -84 - Math.sin(t * 2) * 0.5);
  c.restore();
}

/** Where each kind of chicken sits in the barn: levels 1-5 above the belt, 6-10 below. */
function slotPos(i: number) {
  const col = i % COLS;
  const row = i < COLS ? 0 : 1;
  return { x: 230 + col * 120, y: row ? 392 : 212 };
}

const CONTROLS = `
  <div><b>Arrows / WASD</b> walk · <b>tap</b> the ground to walk there</div>
  <div><b>E / Space</b> or <b>tap</b> the chest to take the eggs</div>
  <div>Sell your basket at the <b>Egg Market</b> · buy chickens at the <b>Chicken Shop</b></div>
  <div><b>B</b> buys a chicken · <b>Shift</b> while buying buys as many as you can</div>
  <div><b>Tap</b> a group of chickens in the barn to merge its pairs into better ones · <b>M</b> merges all</div>
  <div>You can have up to <b>${MAX_TEXT}</b> chickens (1 followed by 53 zeros). When the belt is at max it carries <b>rainbow eggs</b>: bundles of many eggs</div>`;

const game: GameModule = {
  mount(root, { onExit }) {
    const el = document.createElement('div');
    el.className = 'bk';
    el.tabIndex = 0;
    el.innerHTML = `<canvas class="bk-cv"></canvas>
      <div class="bk-hud">
        <div class="bk-money"></div>
        <div class="bk-pile"></div>
        <div class="bk-btns">
          <button class="bk-ib" data-a="mute" title="Sound"></button>
          <button class="bk-ib" data-a="help" title="How to play">?</button>
          <button class="bk-ib" data-a="exit" title="Back to games">✕</button>
        </div>
      </div>
      <div class="bk-prompt" hidden></div>
      <div class="bk-toast" hidden></div>
      <div class="bk-panel bk-shop" hidden></div>
      <div class="bk-panel bk-help" hidden></div>
      <div class="bk-panel bk-make" hidden></div>`;
    root.appendChild(el);
    const cv = el.querySelector('canvas')!;
    const c = cv.getContext('2d')!;
    const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const moneyEl = $('.bk-money');
    const pileEl = $('.bk-pile');
    const promptEl = $('.bk-prompt');
    const toastEl = $('.bk-toast');
    const shopEl = $('.bk-shop');
    const helpEl = $('.bk-help');
    const makeEl = $('.bk-make');
    const muteBtn = $<HTMLButtonElement>('[data-a="mute"]');

    try {
      muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      /* ignore */
    }
    const showMute = () => (muteBtn.textContent = muted ? '🔇' : '🔊');
    showMute();

    // ---------- state ----------
    const fresh = (look: Look): SaveData => {
      const counts = new Array(MAX).fill(0);
      counts[0] = 1; // you start with one chicken
      return { v: 2, look, money: 0, counts, chest: { n: 0, v: 0 }, basket: { n: 0, v: 0 }, best: 1, earned: 0, t: Date.now() };
    };
    let S: SaveData | null = readSave();
    // eggs each group has laid that haven't gone on the belt yet, and the time since its last egg
    const pending = new Array(MAX).fill(0).map(() => Math.random() * 0.6);
    const since = new Array(MAX).fill(SLOT_GAP);
    const squash = new Array(MAX).fill(0);
    interface Egg {
      x: number;
      y: number;
      lvl: number;
      onBelt: boolean;
      n: number; // eggs in this one: more than 1 makes it a rainbow egg
      v: number;
    }
    let rainbowT = 0; // > 0 while the belt is at max
    let toldRainbow = false;
    let eggs: Egg[] = [];
    interface Fx {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      color: string;
      text?: string;
    }
    let fx: Fx[] = [];
    const me = { x: 330, y: 520, face: 1, walk: 0, moving: false };
    let target: { x: number; y: number; act?: Station } | null = null;
    const keys = new Set<string>();
    let overlay: 'none' | 'shop' | 'help' | 'make' = 'none';
    let shiftDown = false;
    let lastBauk = 0;
    let time = 0;
    let saveTimer = 0;
    let handT = 0;
    const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 220 + Math.random() * 80, y: 30 + Math.random() * 60, s: 0.6 + Math.random() * 0.6 }));
    const flowers = Array.from({ length: 40 }, () => ({
      x: Math.random() * W,
      y: 440 + Math.random() * 150,
      c: ['#ff6b9a', '#ffd23f', '#ffffff', '#b07aff'][Math.floor(Math.random() * 4)],
    })).filter((f) => f.y > 455 && Math.abs(f.x - SELL.x) > 80 && Math.abs(f.x - SHOP.x) > 80);
    const straw = Array.from({ length: 60 }, () => ({ x: 140 + Math.random() * 770, y: 185 + Math.random() * 240, d: Math.random() * 8 - 4 }));

    // offline eggs, capped at 2 hours
    if (S) {
      const away = Math.min(7200, Math.max(0, (Date.now() - S.t) / 1000));
      let n = 0;
      S.counts.forEach((cnt, i) => {
        const k = Math.floor((cnt * away) / LAY);
        n += k;
        S!.chest.n += k;
        S!.chest.v += k * LEVELS[i].value;
      });
      if (n > 10) setTimeout(() => toast(`While you were away your chickens laid ${fmtN(n)} eggs. They're in the chest!`), 400);
    }

    const save = () => {
      if (!S) return;
      S.t = Date.now();
      writeSave(S);
    };

    // ---------- UI ----------
    let toastT = 0;
    function toast(msg: string) {
      toastEl.textContent = msg;
      toastEl.hidden = false;
      toastT = 3;
    }
    function float(x: number, y: number, text: string, color: string) {
      fx.push({ x, y, vx: 0, vy: -40, life: 1.4, color, text });
    }
    function burst(x: number, y: number, color: string, n = 12) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 120;
        fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.6 + Math.random() * 0.4, color });
      }
    }
    onBoost('cash', () => { if (!S || overlay === 'make') return false; S.money += pile(COST * 2, S.earned); hud(); });
    function hud() {
      moneyEl.hidden = pileEl.hidden = !S;
      if (!S) return;
      moneyEl.textContent = fmt(S.money);
      const hens = total(S.counts);
      pileEl.innerHTML = `<span title="Eggs in your basket">🧺 ${fmtN(S.basket.n)} <small>(${fmt(S.basket.v)})</small></span>
        <span title="Eggs waiting in the chest">📦 ${fmtN(S.chest.n)}</span>
        <span title="Chickens">🐔 ${fmtN(hens)}</span>`;
    }
    function freeNests() {
      return S ? MAX_CHICKENS - total(S.counts) : 0;
    }

    function renderShop() {
      if (!S) return;
      const free = freeNests();
      const canAfford = Math.floor(S.money / COST);
      const maxBuy = Math.min(free, canAfford);
      shopEl.innerHTML = `
        <h2>🐔 Chicken Shop</h2>
        <p class="bk-sub">Every chicken costs <b>${fmt(COST)}</b>, always. You have <b>${fmt(S.money)}</b> and room for <b>${fmtN(free)}</b> more (the barn holds 1 followed by 53 zeros).</p>
        <div class="bk-row">
          <button class="bk-btn bk-go" data-buy="1" ${maxBuy ? '' : 'disabled'}>Buy 1 chicken · ${fmt(COST)}</button>
          <button class="bk-btn bk-go" data-buy="max" ${maxBuy ? '' : 'disabled'}>Buy max (Shift) · ${fmtN(maxBuy)}</button>
        </div>
        <div class="bk-row"><button class="bk-btn" data-a="mergeall">Merge all (M)</button></div>
        <p class="bk-sub">${free ? '' : 'The barn is full! Merge chickens to make room. '}Tap a group of chickens in the barn to merge every pair into a better chicken.</p>
        <div class="bk-ladder">${LEVELS.map(
          (L, i) => `<div class="${i + 1 <= S!.best ? '' : 'bk-locked'}"><i style="background:${i === 8 ? 'linear-gradient(90deg,#ff6fa8,#ffd23f,#5fc06a,#6aa8e8,#a070e0)' : L.body}"></i>${i + 1 <= S!.best ? L.name : '???'}${S!.counts[i] ? ` <b>×${fmtN(S!.counts[i])}</b>` : ''}<span>${fmt(L.value)}/egg</span></div>`,
        ).join('')}</div>
        <button class="bk-btn bk-close" data-a="close">Close (Esc)</button>`;
    }
    function renderHelp() {
      helpEl.innerHTML = `<h2>Bauk, bauk!</h2>
        <p class="bk-sub">Your chickens live in the barn and lay eggs onto the belt, which carries them to the chest. Take the eggs, sell them and buy more chickens!</p>
        <div class="bk-keys">${CONTROLS}</div>
        <div class="bk-row">
          <button class="bk-btn" data-a="remake">Change my farmer</button>
          <button class="bk-btn bk-danger" data-a="reset">Start over</button>
        </div>
        <button class="bk-btn bk-close" data-a="close">Close (Esc)</button>`;
    }

    // character maker
    let draft: Look = S?.look ?? { name: 'Farmer', skin: SKINS[1], shirt: SHIRTS[0], pants: PANTS[0], hat: 0 };
    function renderMake() {
      const sw = (list: string[], key: 'skin' | 'shirt' | 'pants') =>
        list.map((col) => `<button class="bk-sw ${draft[key] === col ? 'on' : ''}" data-k="${key}" data-v="${col}" style="background:${col}"></button>`).join('');
      makeEl.innerHTML = `<h2>${S ? 'Change your farmer' : 'Make your farmer'}</h2>
        <div class="bk-make-grid">
          <canvas class="bk-preview" width="160" height="200"></canvas>
          <div>
            <label class="bk-lbl">Name <input class="bk-name" maxlength="12" value="${draft.name.replace(/"/g, '&quot;')}"></label>
            <div class="bk-lbl">Skin</div><div class="bk-sws">${sw(SKINS, 'skin')}</div>
            <div class="bk-lbl">Shirt</div><div class="bk-sws">${sw(SHIRTS, 'shirt')}</div>
            <div class="bk-lbl">Overalls</div><div class="bk-sws">${sw(PANTS, 'pants')}</div>
            <div class="bk-lbl">Hat</div><div class="bk-sws">${HATS.map((h, i) => `<button class="bk-hat ${draft.hat === i ? 'on' : ''}" data-hat="${i}">${h}</button>`).join('')}</div>
          </div>
        </div>
        <button class="bk-btn bk-go bk-start" data-a="start">${S ? 'Done' : 'Start farming!'}</button>`;
      drawPreview();
    }
    function drawPreview() {
      const p = makeEl.querySelector<HTMLCanvasElement>('.bk-preview');
      if (!p) return;
      const pc = p.getContext('2d')!;
      pc.clearRect(0, 0, 160, 200);
      const g = pc.createLinearGradient(0, 0, 0, 200);
      g.addColorStop(0, '#8fd3ff');
      g.addColorStop(0.6, '#c8ecff');
      g.addColorStop(0.6, '#7cc75a');
      g.addColorStop(1, '#5fae45');
      pc.fillStyle = g;
      pc.fillRect(0, 0, 160, 200);
      pc.save();
      pc.translate(80, 175);
      pc.scale(1.7, 1.7);
      drawFarmer(pc, 0, 0, { ...draft, name: '' }, time * 6, 1, 0, time);
      pc.restore();
    }

    function open(o: typeof overlay) {
      overlay = o;
      shopEl.hidden = o !== 'shop';
      helpEl.hidden = o !== 'help';
      makeEl.hidden = o !== 'make';
      if (o === 'shop') renderShop();
      if (o === 'help') renderHelp();
      if (o === 'make') renderMake();
      if (o === 'none') el.focus();
      hud();
    }

    // ---------- actions ----------
    function buy(max: boolean) {
      if (!S) return;
      const free = freeNests();
      if (free <= 0) {
        sfx.nope();
        toast(`The barn is full with ${MAX_TEXT} chickens! Merge them to make room.`);
        return;
      }
      const afford = Math.floor(S.money / COST);
      if (!afford) {
        sfx.nope();
        toast(`You need ${fmt(COST)} for a chicken. Sell some eggs first!`);
        return;
      }
      const n = max ? Math.min(afford, free) : 1;
      S.counts[0] += n;
      squash[0] = 1;
      const p = slotPos(0);
      burst(p.x, p.y - 10, '#fff8d0', Math.min(16, 4 + n));
      S.money -= n * COST;
      sfx.buy();
      toast(n === 1 ? 'Bauk! A new chicken.' : `Bauk, bauk! ${fmtN(n)} new chickens.`);
      hud();
      if (overlay === 'shop') renderShop();
      save();
    }
    /** Merges every pair of level `l` chickens into level l+1. Returns how many merges happened. */
    function mergeLevel(l: number) {
      if (!S || l >= MAX) return 0;
      const pairs = Math.floor(S.counts[l - 1] / 2);
      if (!pairs) return 0;
      S.counts[l - 1] -= pairs * 2;
      S.counts[l] += pairs;
      squash[l] = 1;
      const p = slotPos(l);
      burst(p.x, p.y - 10, LEVELS[l].body, 16);
      if (l + 1 > S.best) {
        S.best = l + 1;
        float(p.x, p.y - 40, `New: ${LEVELS[l].name}!`, '#fff36b');
        if (l + 1 === MAX) {
          sfx.win();
          gameFinished('win');
          toast('☀️ You made a SUN HEN, the best chicken there is! Bauk, bauk!');
        }
      }
      return pairs;
    }
    function mergeAll() {
      if (!S) return;
      let merged = 0;
      for (let lvl = 1; lvl < MAX; lvl++) merged += mergeLevel(lvl);
      if (merged) sfx.merge();
      else {
        sfx.nope();
        toast('No two chickens are the same kind yet.');
      }
      hud();
      if (overlay === 'shop') renderShop();
      save();
    }
    // Friends' farmers walk around your farm, and every time one sells a basket you get a tip.
    interface Seen { x: number; y: number; w: number; f: number; b: number; skin: string; shirt: string; pants: string; hat: number }
    const friends = together<Seen>(root, { game: 'bauk-bauk', format: (n) => fmt(n) });
    friends.playing(true);
    const stopGifts = giftBox(friends, root, {
      money: 'dollars', fmt: (n) => fmt(n), have: () => S?.money ?? 0, addMoney: (n) => { if (S) S.money = Math.max(0, S.money + n); },
      things: LEVELS.map((l, i) => ({
        id: `hen${i + 1}`, name: l.name, own: () => S?.counts[i] ?? 0, add: (n) => { if (S) { S.counts[i] = Math.max(0, S.counts[i] + n); squash[i] = 1; } },
        full: (n) => (n > freeNests() ? 'has a full barn' : ''),
        icon: () => {
          const cv = document.createElement('canvas');
          cv.width = cv.height = 72;
          const k = cv.getContext('2d')!;
          k.scale(2, 2);
          drawChicken(k, 17, 27, i + 1, 0, 0, 0.55);
          return cv;
        },
      })),
      facts: () => (S ? [['🐔 Chickens', fmtN(total(S.counts))], ['🧺 Eggs in the basket', fmtN(S.basket.n)], ['📦 Eggs in the chest', fmtN(S.chest.n)], ['Money made ever', fmt(S.earned)]] : []),
      changed: () => { hud(); if (overlay === 'shop') renderShop(); save(); },
      closed: () => (!S || overlay === 'make' ? 'Make your farmer first.' : ''),
    });
    let bestSale = 0, startEarned = NaN;
    friends.listen<number>('sold', (from, n) => {
      if (!S || overlay === 'make') return;
      const tip = Math.max(COST * 0.02, bestSale * 0.1);
      S.money += tip;
      S.earned += tip;
      float(SELL.x, SELL.y - 95, `${from.name} sold ${fmtN(Math.max(1, Math.floor(Number(n) || 1)))} 🥚: +${fmt(tip)}`, from.color);
      hud();
    });
    const hex = (c: unknown, d: string) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : d);
    function drawFriends(front: boolean) {
      for (const o of friends.others()) {
        const v = o.view;
        if (!v || (v.y > me.y) !== front) continue;
        drawFarmer(c, v.x, v.y, { name: '', skin: hex(v.skin, SKINS[0]), shirt: hex(v.shirt, SHIRTS[0]), pants: hex(v.pants, SHIRTS[6]), hat: [0, 1, 2, 3].includes(v.hat) ? v.hat : 0 }, v.w, v.f < 0 ? -1 : 1, Number(v.b) || 0, time);
        nameTag(c, o, v.x, v.y - 74, 14);
      }
    }

    function act(st: Station) {
      if (!S) return;
      if (st === 'chest') {
        if (!S.chest.n) {
          toast('The chest is empty. Wait for the belt to bring eggs!');
          return;
        }
        S.basket.n += S.chest.n;
        S.basket.v += S.chest.v;
        float(CHEST.x, CHEST.y - 40, `+${fmtN(S.chest.n)} 🥚`, '#ffffff');
        S.chest = { n: 0, v: 0 };
        sfx.pop();
      } else if (st === 'sell') {
        if (!S.basket.n) {
          toast('Your basket is empty. Get eggs from the chest by the belt!');
          return;
        }
        S.money += S.basket.v;
        S.earned += S.basket.v;
        bestSale = Math.max(bestSale, S.basket.v);
        friends.send('sold', S.basket.n);
        float(SELL.x, SELL.y - 70, `+${fmt(S.basket.v)}`, '#7dff8a');
        burst(SELL.x, SELL.y - 40, '#ffd23f', 10);
        S.basket = { n: 0, v: 0 };
        sfx.coin();
      } else {
        open('shop');
      }
      hud();
      save();
    }
    function nearStation(): Station | null {
      let best: Station | null = null;
      let bd = 75;
      for (const k of Object.keys(SPOTS) as Station[]) {
        const d = Math.hypot(me.x - SPOTS[k].x, me.y - SPOTS[k].y);
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      return best;
    }

    // walkable: the yard below the coop, plus the lane on the right that goes up to the chest
    const walkable = (x: number, y: number) => x >= 25 && x <= 935 && y <= 588 && (x >= 770 ? y >= 345 : y >= 448);
    function clampTarget(x: number, y: number) {
      x = Math.max(25, Math.min(935, x));
      y = Math.min(588, y);
      if (x >= 770) y = Math.max(345, y);
      else y = Math.max(448, y);
      return { x, y };
    }

    // ---------- input ----------
    let scale = 1, offX = 0, offY = 0, dpr = 1;
    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = el.clientWidth, h = el.clientHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      scale = Math.min(w / W, h / H);
      offX = (w - W * scale) / 2;
      offY = (h - H * scale) / 2;
    }
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const toWorld = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
    };
    function slotAt(x: number, y: number) {
      for (let i = 0; i < MAX; i++) {
        const p = slotPos(i);
        if (Math.abs(x - p.x) < 52 && Math.abs(y - (p.y - 8)) < 40) return i;
      }
      return -1;
    }
    function tapSlot(i: number) {
      if (!S) return;
      const cnt = S.counts[i];
      const L = LEVELS[i];
      if (!cnt) return;
      if (i + 1 < MAX && cnt >= 2) {
        const made = mergeLevel(i + 1);
        sfx.merge();
        toast(`Merged ${fmtN(made * 2)} ${L.name}s into ${fmtN(made)} ${LEVELS[i + 1].name}${made === 1 ? '' : 's'}!`);
        hud();
        save();
        return;
      }
      toast(`${fmtN(cnt)} ${L.name}${cnt === 1 ? '' : 's'}: each lays ${fmt(L.value)} eggs.${i + 1 === MAX ? ' Sun Hens are as good as it gets!' : ' Get 2 to merge them!'}`);
    }
    // The golden runaway: every minute or so a shiny chicken dashes through the yard. Catch it for a pile of eggs.
    let runaway: { x: number; dir: number; hop: number } | null = null, runIn = 35;
    function stepRunaway(dt: number) {
      if (!runaway) {
        runIn -= dt;
        if (runIn > 0 || overlay !== 'none') return;
        const dir = Math.random() < 0.5 ? 1 : -1;
        runaway = { x: dir > 0 ? -40 : W + 40, dir, hop: 0 };
        sfx.bauk();
        toast('✨ A golden runaway! Tap it or chase it before it gets away!');
        return;
      }
      runaway.x += runaway.dir * 125 * dt;
      runaway.hop += dt;
      if (me.moving && Math.hypot(runaway.x - me.x, RUN_Y - me.y) < 46) catchRunaway();
      else if (runaway.x < -60 || runaway.x > W + 60) { runaway = null; runIn = 45 + Math.random() * 30; }
    }
    function catchRunaway() {
      if (!S || !runaway) return;
      // a minute and a half of eggs, straight into the chest
      const n = Math.max(10, Math.floor((S.counts.reduce((a, c) => a + c, 0) / LAY) * 90));
      const v = Math.max(40, (S.counts.reduce((a, c, i) => a + c * LEVELS[i].value, 0) / LAY) * 90);
      S.chest.n += n; S.chest.v += v;
      burst(runaway.x, RUN_Y - 14, '#ffd23a', 26);
      float(runaway.x, RUN_Y - 46, `+${fmtN(n)} eggs!`, '#ffe066');
      toast(`🥚 Caught it! ${fmtN(n)} eggs went into the chest.`);
      sfx.merge();
      runaway = null; runIn = 55 + Math.random() * 30;
      hud(); save();
    }
    function stationAt(x: number, y: number): Station | null {
      if (Math.abs(x - CHEST.x) < 50 && Math.abs(y - CHEST.y) < 45) return 'chest';
      if (Math.abs(x - SELL.x) < 80 && y > SELL.y - 95 && y < SELL.y + 40) return 'sell';
      if (Math.abs(x - SHOP.x) < 80 && y > SHOP.y - 95 && y < SHOP.y + 40) return 'shop';
      return null;
    }
    const onDown = (e: PointerEvent) => {
      if (!S || overlay !== 'none') return;
      el.focus();
      ac();
      const p = toWorld(e);
      if (runaway && Math.hypot(p.x - runaway.x, p.y - (RUN_Y - 14)) < 48) { catchRunaway(); return; }
      const n = slotAt(p.x, p.y);
      if (n >= 0 && S.counts[n]) {
        tapSlot(n);
        return;
      }
      const st = stationAt(p.x, p.y);
      if (st) {
        if (Math.hypot(me.x - SPOTS[st].x, me.y - SPOTS[st].y) < 75) {
          act(st);
          target = null;
        } else target = { ...SPOTS[st], act: st };
        return;
      }
      target = clampTarget(p.x, p.y);
    };
    cv.addEventListener('pointerdown', onDown);

    const onKey = (e: KeyboardEvent) => {
      shiftDown = e.shiftKey;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') {
        if (e.key === 'Enter') startFromMaker();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (overlay === 'make' && !S) return;
        if (overlay === 'make') saveLook();
        open('none');
        return;
      }
      if (!S || overlay === 'make') return;
      if (k === 'b') {
        buy(e.shiftKey);
        return;
      }
      if (k === 'm') {
        mergeAll();
        return;
      }
      if (overlay !== 'none') return;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        keys.add(k);
        target = null;
        e.preventDefault();
      }
      if (k === 'e' || k === ' ') {
        e.preventDefault();
        const st = nearStation();
        if (st) act(st);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      shiftDown = e.shiftKey;
      keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keys.clear();
      shiftDown = false;
      save();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    function saveLook() {
      const nameIn = makeEl.querySelector<HTMLInputElement>('.bk-name');
      draft.name = (nameIn?.value.trim() || 'Farmer').slice(0, 12);
      if (S) S.look = { ...draft };
    }
    function startFromMaker() {
      saveLook();
      if (!S) {
        S = fresh({ ...draft });
        gameStarted();
        setTimeout(() => toast('Your chicken lays eggs onto the belt. Tap the chest to take them, then sell them at the Egg Market!'), 300);
      }
      save();
      hud();
      open('none');
    }

    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const btn = t.closest<HTMLElement>('button');
      if (!btn) return;
      ac();
      const a = btn.dataset.a;
      if (btn.dataset.buy) {
        buy(btn.dataset.buy === 'max' || e.shiftKey);
        return;
      }
      if (btn.dataset.k) {
        draft[btn.dataset.k as 'skin' | 'shirt' | 'pants'] = btn.dataset.v!;
        saveLook();
        renderMake();
        return;
      }
      if (btn.dataset.hat) {
        draft.hat = Number(btn.dataset.hat);
        saveLook();
        renderMake();
        return;
      }
      switch (a) {
        case 'exit':
          onExit();
          break;
        case 'mute':
          muted = !muted;
          try {
            localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
          } catch {
            /* ignore */
          }
          showMute();
          break;
        case 'help':
          open(overlay === 'help' ? 'none' : 'help');
          break;
        case 'close':
          open('none');
          break;
        case 'mergeall':
          mergeAll();
          break;
        case 'start':
          startFromMaker();
          break;
        case 'remake':
          draft = { ...S!.look };
          open('make');
          break;
        case 'reset':
          if (btn.dataset.sure) {
            try {
              localStorage.removeItem(SAVE_KEY);
            } catch {
              /* ignore */
            }
            S = null;
            eggs = [];
            draft = { name: 'Farmer', skin: SKINS[1], shirt: SHIRTS[0], pants: PANTS[0], hat: 0 };
            open('make');
          } else {
            btn.dataset.sure = '1';
            btn.textContent = 'Tap again to erase everything';
          }
          break;
      }
    });

    // ---------- loop ----------
    function update(dt: number) {
      time += dt;
      for (const cl of clouds) {
        cl.x += cl.s * 12 * dt;
        if (cl.x > W + 120) cl.x = -160;
      }
      if (toastT > 0) {
        toastT -= dt;
        if (toastT <= 0) toastEl.hidden = true;
      }
      if (!S) return;

      // chickens lay eggs. Each group puts at most one egg on the belt every SLOT_GAP seconds; when it has laid
      // more than that, the belt is at max and the egg it sends is a rainbow egg holding all of them.
      rainbowT = Math.max(0, rainbowT - dt);
      for (let i = 0; i < MAX; i++) {
        squash[i] = Math.max(0, squash[i] - dt * 3);
        since[i] += dt;
        const cnt = S.counts[i];
        if (!cnt) {
          pending[i] = Math.min(pending[i], 0.6);
          continue;
        }
        pending[i] += (cnt * dt) / LAY;
        if (pending[i] >= 1 && since[i] >= SLOT_GAP) {
          const n = Math.floor(pending[i]);
          pending[i] -= n;
          since[i] = 0;
          const p = slotPos(i);
          eggs.push({ x: p.x + 4, y: p.y + (p.y < BELT_Y ? 12 : -12), lvl: i + 1, onBelt: false, n, v: n * LEVELS[i].value });
          if (n > 1) {
            rainbowT = 3;
            if (!toldRainbow) {
              toldRainbow = true;
              toast('🌈 The belt is at max! Now it carries rainbow eggs. Each one is a bundle of lots of eggs.');
            }
          }
          squash[i] = Math.max(squash[i], 0.7);
          if (time - lastBauk > 1.5 && Math.random() < 0.4) {
            sfx.bauk();
            lastBauk = time;
            float(p.x + 18, p.y - 40, 'bauk!', '#fff');
          }
        }
      }
      // eggs roll down the chute and ride the belt to the chest
      for (const e of eggs) {
        if (!e.onBelt) {
          const dy = BELT_Y - e.y;
          const step = 110 * dt * Math.sign(dy);
          if (Math.abs(step) >= Math.abs(dy)) {
            e.y = BELT_Y;
            e.onBelt = true;
          } else e.y += step;
        } else e.x += BELT_SPEED * dt;
      }
      const kept: Egg[] = [];
      for (const e of eggs) {
        if (e.x >= BELT_X1) {
          S.chest.n += e.n;
          S.chest.v += e.v;
        } else kept.push(e);
      }
      if (kept.length !== eggs.length) hud();
      eggs = kept;

      stepRunaway(dt);

      // the farmhand sells a few eggs from the chest
      handT += dt;
      if (handT >= HAND_EVERY) {
        handT = 0;
        if (S.chest.n > 0) {
          const n = Math.max(1, Math.floor(S.chest.n * HAND_SHARE));
          const v = n >= S.chest.n ? S.chest.v : S.chest.v * (n / S.chest.n);
          S.chest = n >= S.chest.n ? { n: 0, v: 0 } : { n: S.chest.n - n, v: S.chest.v - v };
          S.money += v;
          S.earned += v;
          float(CHEST.x, CHEST.y - 60, `+${fmt(v)}`, '#7dff8a');
          hud();
        }
      }

      // farmer
      let dx = 0, dy = 0;
      if (overlay === 'none') {
        if (keys.has('arrowleft') || keys.has('a')) dx--;
        if (keys.has('arrowright') || keys.has('d')) dx++;
        if (keys.has('arrowup') || keys.has('w')) dy--;
        if (keys.has('arrowdown') || keys.has('s')) dy++;
      }
      if (!dx && !dy && target) {
        const tx = target.x - me.x, ty = target.y - me.y;
        const d = Math.hypot(tx, ty);
        if (d < 5) {
          const a = target.act;
          target = null;
          if (a) act(a);
        } else {
          dx = tx / d;
          dy = ty / d;
        }
      }
      me.moving = !!(dx || dy);
      if (me.moving) {
        const len = Math.hypot(dx, dy);
        const sp = 240 * dt;
        let mx = (dx / len) * sp, my = (dy / len) * sp;
        if (target) {
          mx = Math.sign(mx) * Math.min(Math.abs(mx), Math.abs(target.x - me.x));
          my = Math.sign(my) * Math.min(Math.abs(my), Math.abs(target.y - me.y));
        }
        if (walkable(me.x + mx, me.y + my)) {
          me.x += mx;
          me.y += my;
        } else if (dx && walkable(me.x + Math.sign(dx) * sp, me.y)) me.x += Math.sign(dx) * Math.min(sp, target ? Math.abs(target.x - me.x) : sp);
        else if (dy && walkable(me.x, me.y + Math.sign(dy) * sp)) me.y += Math.sign(dy) * Math.min(sp, target ? Math.abs(target.y - me.y) : sp);
        else target = null;
        if (dx) me.face = dx > 0 ? 1 : -1;
        me.walk += dt * 12;
      }

      // prompt
      const st = overlay === 'none' ? nearStation() : null;
      if (st) {
        promptEl.hidden = false;
        promptEl.textContent =
          st === 'chest'
            ? `E · take ${fmtN(S.chest.n)} eggs`
            : st === 'sell'
              ? `E · sell ${fmtN(S.basket.n)} eggs for ${fmt(S.basket.v)}`
              : 'E · open the Chicken Shop';
      } else promptEl.hidden = true;

      for (const f of fx) {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (!f.text) f.vy += 300 * dt;
        f.life -= dt;
      }
      fx = fx.filter((f) => f.life > 0);

      saveTimer += dt;
      if (saveTimer > 5) {
        saveTimer = 0;
        save();
      }
    }

    function drawScene() {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
      // sky and grass extend past the edges so wide or tall screens look right
      const sky = c.createLinearGradient(0, -200, 0, 160);
      sky.addColorStop(0, '#4fb4ff');
      sky.addColorStop(1, '#c4ecff');
      c.fillStyle = sky;
      c.fillRect(-2000, -2000, W + 4000, 2160);
      // sun
      const sx = 880, sy = 62;
      const glow = c.createRadialGradient(sx, sy, 10, sx, sy, 140);
      glow.addColorStop(0, 'rgba(255,240,150,.9)');
      glow.addColorStop(1, 'rgba(255,240,150,0)');
      c.fillStyle = glow;
      c.fillRect(sx - 140, sy - 140, 280, 280);
      c.save();
      c.translate(sx, sy);
      c.rotate(time * 0.15);
      c.fillStyle = 'rgba(255,214,70,.8)';
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        c.beginPath();
        c.moveTo(-5, -44);
        c.lineTo(0, -62 - Math.sin(time * 2 + i) * 4);
        c.lineTo(5, -44);
        c.fill();
      }
      c.restore();
      ell(c, sx, sy, 38, 38, '#ffd84a');
      ell(c, sx, sy, 32, 32, '#ffe77a');
      // clouds
      for (const cl of clouds) {
        c.globalAlpha = 0.92;
        ell(c, cl.x, cl.y, 34 * cl.s, 16 * cl.s, '#fff');
        ell(c, cl.x + 26 * cl.s, cl.y + 4, 26 * cl.s, 13 * cl.s, '#fff');
        ell(c, cl.x - 24 * cl.s, cl.y + 5, 22 * cl.s, 11 * cl.s, '#fff');
        ell(c, cl.x + 4, cl.y - 10 * cl.s, 20 * cl.s, 13 * cl.s, '#fff');
        c.globalAlpha = 1;
      }
      // hills
      c.fillStyle = '#8fd46a';
      c.beginPath();
      c.moveTo(-2000, 160);
      c.quadraticCurveTo(150, 90, 420, 150);
      c.quadraticCurveTo(650, 100, 900, 150);
      c.quadraticCurveTo(1100, 120, 3000, 160);
      c.lineTo(3000, 200);
      c.lineTo(-2000, 200);
      c.fill();
      // grass
      const grass = c.createLinearGradient(0, 150, 0, 600);
      grass.addColorStop(0, '#7cc75a');
      grass.addColorStop(1, '#5aa844');
      c.fillStyle = grass;
      c.fillRect(-2000, 150, W + 4000, 2000);
      // flowers
      for (const f of flowers) {
        c.fillStyle = '#3f8a2f';
        c.fillRect(f.x - 0.5, f.y, 1.5, 6);
        ell(c, f.x, f.y, 3, 3, f.c);
        ell(c, f.x, f.y, 1.2, 1.2, '#ffcf3a');
      }
      // the big barn: every chicken lives in here. The front is cut away so you can see inside.
      ell(c, 487, 446, 450, 10, 'rgba(0,0,0,.15)');
      rrect(c, BARN.x0, 128, BARN.x1 - BARN.x0, 320, 4, '#b8382c'); // walls
      // inside: back wall and floor
      rrect(c, BARN.x0 + 10, 140, BARN.x1 - BARN.x0 - 20, 300, 2, '#8e2a1f');
      c.strokeStyle = 'rgba(0,0,0,.18)';
      c.lineWidth = 2;
      for (let x = BARN.x0 + 30; x < BARN.x1 - 10; x += 26) {
        c.beginPath();
        c.moveTo(x, 140);
        c.lineTo(x, 176);
        c.stroke();
      }
      const floor = c.createLinearGradient(0, 176, 0, 440);
      floor.addColorStop(0, '#c8955a');
      floor.addColorStop(1, '#ddb377');
      c.fillStyle = floor;
      c.fillRect(BARN.x0 + 10, 176, BARN.x1 - BARN.x0 - 20, 264);
      c.strokeStyle = 'rgba(110,70,30,.25)';
      for (let y = 200; y < 440; y += 24) {
        c.beginPath();
        c.moveTo(BARN.x0 + 10, y);
        c.lineTo(BARN.x1 - 10, y);
        c.stroke();
      }
      // straw tufts on the floor
      c.strokeStyle = '#e8c46a';
      c.lineWidth = 1.5;
      for (const st of straw) {
        c.beginPath();
        c.moveTo(st.x, st.y);
        c.lineTo(st.x + st.d, st.y - 4);
        c.stroke();
      }
      // roof
      c.fillStyle = '#7a1f17';
      c.beginPath();
      c.moveTo(BARN.x0 - 14, 140);
      c.lineTo(BARN.x0 + 70, 96);
      c.lineTo(BARN.x1 - 70, 96);
      c.lineTo(BARN.x1 + 14, 140);
      c.closePath();
      c.fill();
      c.fillStyle = '#f4ead6';
      c.fillRect(BARN.x0 - 14, 136, BARN.x1 - BARN.x0 + 28, 6);
      // hay loft window with the name on it
      rrect(c, 412, 100, 150, 30, 6, '#f4ead6');
      c.fillStyle = '#b8382c';
      c.font = '900 20px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('BAUK BARN', 487, 122);
      // left barn door with the big X
      rrect(c, BARN.x0 + 4, 176, 78, 262, 3, '#c0392b');
      c.strokeStyle = '#f4ead6';
      c.lineWidth = 6;
      c.strokeRect(BARN.x0 + 8, 180, 70, 254);
      c.beginPath();
      c.moveTo(BARN.x0 + 8, 180);
      c.lineTo(BARN.x0 + 78, 434);
      c.moveTo(BARN.x0 + 78, 180);
      c.lineTo(BARN.x0 + 8, 434);
      c.stroke();
      // right wall post and the low front wall (open on the right so you can walk in to the chest)
      rrect(c, BARN.x1 - 12, 128, 12, 320, 2, '#b8382c');
      rrect(c, BARN.x0, 428, BARN.door - BARN.x0, 20, 3, '#b8382c');
      c.fillStyle = '#f4ead6';
      c.fillRect(BARN.x0, 428, BARN.door - BARN.x0, 4);
      rrect(c, BARN.door - 8, 400, 12, 48, 2, '#8e2a1f');
      // belt
      rrect(c, BELT_X0, BELT_Y - 15, BELT_X1 - BELT_X0 + 10, 30, 8, '#3a3f47');
      c.save();
      c.beginPath();
      c.rect(BELT_X0 + 4, BELT_Y - 11, BELT_X1 - BELT_X0, 22);
      c.clip();
      c.fillStyle = '#4b525c';
      c.fillRect(BELT_X0, BELT_Y - 11, BELT_X1 - BELT_X0 + 10, 22);
      c.strokeStyle = '#f2b51c';
      c.lineWidth = 3;
      const off = (time * BELT_SPEED) % 30;
      for (let x = BELT_X0 - 30 + off; x < BELT_X1 + 10; x += 30) {
        c.beginPath();
        c.moveTo(x, BELT_Y - 6);
        c.lineTo(x + 6, BELT_Y);
        c.lineTo(x, BELT_Y + 6);
        c.stroke();
      }
      c.restore();
      for (let x = BELT_X0 + 10; x < BELT_X1; x += 60) ell(c, x, BELT_Y + 16, 4, 4, '#22262c');
      // chutes + nest boxes, one per kind of chicken
      for (let i = 0; i < MAX; i++) {
        const p = slotPos(i);
        const top = p.y < BELT_Y;
        const has = !!S?.counts[i];
        c.globalAlpha = has ? 1 : 0.45;
        c.fillStyle = '#9a7240';
        c.fillRect(p.x - 6, top ? p.y + 10 : BELT_Y + 12, 20, top ? BELT_Y - 12 - p.y - 10 : p.y - 10 - BELT_Y - 12);
        rrect(c, p.x - 48, p.y - 4, 96, 26, 6, '#8a5a2b');
        ell(c, p.x, p.y + 2, 44, 10, '#e8c46a');
        c.strokeStyle = '#c9a046';
        c.lineWidth = 1.5;
        for (let k = -5; k <= 5; k++) {
          c.beginPath();
          c.moveTo(p.x + k * 8 - 4, p.y + 6);
          c.lineTo(p.x + k * 8 + 4, p.y - 2);
          c.stroke();
        }
        c.globalAlpha = 1;
      }
      // eggs rolling to the belt
      for (const e of eggs) {
        if (e.n > 1) drawRainbowEgg(c, e.x, e.y, time);
        else drawEgg(c, e.x, e.y, e.lvl, time);
      }
      if (rainbowT > 0) {
        rrect(c, 250, 146, 474, 24, 12, 'rgba(255,255,255,.92)');
        c.font = '900 14px ui-rounded, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillStyle = `hsl(${(time * 120) % 360} 80% 45%)`;
        c.fillText('🌈 BELT AT MAX: NOW CARRYING RAINBOW EGGS 🌈', 487, 163);
      }
      // chickens: up to three show in each box, with how many there are
      for (let i = 0; i < MAX; i++) {
        const cnt = S?.counts[i] ?? 0;
        const p = slotPos(i);
        if (!cnt) {
          c.fillStyle = 'rgba(60,30,10,.45)';
          c.font = 'bold 12px ui-rounded, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(S && i + 1 <= S.best ? LEVELS[i].name : '?', p.x, p.y - 12);
          continue;
        }
        const bob = Math.sin(time * 2 + i) * 1.2;
        if (cnt >= 3) drawChicken(c, p.x + 26, p.y - 14 + bob, i + 1, time + 1.3, squash[i] * 0.5, 0.8, -1);
        if (cnt >= 2) drawChicken(c, p.x - 26, p.y - 13 - bob, i + 1, time + 2.1, squash[i] * 0.5, 0.82);
        drawChicken(c, p.x, p.y - 8 + bob, i + 1, time, squash[i], 1, i % 2 ? -1 : 1);
        // count pill
        const label = `×${fmtN(cnt)}`;
        c.font = 'bold 12px ui-rounded, system-ui, sans-serif';
        const w = Math.max(30, c.measureText(label).width + 14);
        rrect(c, p.x - w / 2, p.y + 13, w, 17, 8, 'rgba(40,24,10,.82)');
        c.fillStyle = cnt >= 2 && i + 1 < MAX ? '#7dff8a' : '#fff';
        c.textAlign = 'center';
        c.fillText(label, p.x, p.y + 26);
      }
      // chest
      const cx = CHEST.x, cy = CHEST.y;
      ell(c, cx, cy + 30, 44, 8, 'rgba(0,0,0,.2)');
      rrect(c, cx - 40, cy - 14, 80, 44, 6, '#9c6a36');
      rrect(c, cx - 42, cy - 34, 84, 24, 10, '#b57d42');
      c.fillStyle = '#e0b040';
      c.fillRect(cx - 42, cy - 14, 84, 5);
      c.fillRect(cx - 30, cy - 34, 6, 64);
      c.fillRect(cx + 24, cy - 34, 6, 64);
      rrect(c, cx - 7, cy - 16, 14, 14, 3, '#e0b040');
      ell(c, cx, cy - 9, 2.2, 2.2, '#5a3418');
      if (S && S.chest.n) {
        c.font = 'bold 14px ui-rounded, system-ui, sans-serif';
        c.textAlign = 'center';
        const label = `🥚 ${fmtN(S.chest.n)}`;
        const w = Math.max(52, c.measureText(label).width + 18);
        rrect(c, cx - w / 2, cy - 62, w, 22, 11, 'rgba(255,255,255,.92)');
        c.fillStyle = '#3a2210';
        c.fillText(label, cx, cy - 46);
      }
      // stalls
      drawStall(SELL.x, SELL.y, '#2f9e5a', 'EGG MARKET', '🥚 → $');
      drawStall(SHOP.x, SHOP.y, '#e67e22', 'CHICKEN SHOP', `🐔 ${fmt(COST)}`);
      if (runaway) {
        const hop = Math.abs(Math.sin(runaway.hop * 9)) * 12;
        c.fillStyle = 'rgba(255,220,90,.35)';
        c.beginPath(); c.arc(runaway.x, RUN_Y - 14 - hop, 32 + Math.sin(time * 8) * 4, 0, Math.PI * 2); c.fill();
        drawChicken(c, runaway.x, RUN_Y - hop, 8, time, 0, 1.15, runaway.dir);
      }
      // farmer
      drawFriends(false);
      if (S) drawFarmer(c, me.x, me.y, S.look, me.moving ? me.walk : 0, me.face, S.basket.n, time);
      drawFriends(true);
      // target marker
      if (target) {
        c.strokeStyle = 'rgba(255,255,255,.7)';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(target.x, target.y, 10, 4, 0, 0, Math.PI * 2);
        c.stroke();
      }
      // fx
      for (const f of fx) {
        c.globalAlpha = Math.min(1, f.life * 1.5);
        if (f.text) {
          c.font = 'bold 18px ui-rounded, system-ui, sans-serif';
          c.textAlign = 'center';
          c.lineWidth = 4;
          c.strokeStyle = 'rgba(40,24,10,.7)';
          c.strokeText(f.text, f.x, f.y);
          c.fillStyle = f.color;
          c.fillText(f.text, f.x, f.y);
        } else {
          c.fillStyle = f.color;
          c.fillRect(f.x - 2, f.y - 2, 4, 4);
        }
        c.globalAlpha = 1;
      }
      // warm sunlight wash
      c.fillStyle = 'rgba(255,230,140,.06)';
      c.fillRect(-2000, -2000, W + 4000, H + 4000);
    }
    function drawStall(x: number, y: number, color: string, title: string, sub: string) {
      ell(c, x, y + 36, 72, 9, 'rgba(0,0,0,.2)');
      rrect(c, x - 64, y - 6, 128, 40, 4, '#a0703c');
      c.fillStyle = '#7a4f22';
      c.fillRect(x - 60, y - 68, 6, 64);
      c.fillRect(x + 54, y - 68, 6, 64);
      // striped awning
      for (let i = 0; i < 8; i++) rrect(c, x - 70 + i * 17.5, y - 82, 17.5, 22, i === 0 ? 4 : 0, i % 2 ? '#fff' : color);
      c.beginPath();
      for (let i = 0; i < 8; i++) c.arc(x - 61.25 + i * 17.5, y - 60, 8.75, 0, Math.PI);
      c.fillStyle = color;
      c.fill();
      rrect(c, x - 54, y - 2, 108, 26, 5, '#f4e6c8');
      c.fillStyle = '#3a2210';
      c.font = 'bold 13px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText(title, x, y + 10);
      c.font = 'bold 11px ui-rounded, system-ui, sans-serif';
      c.fillText(sub, x, y + 21);
      if (title.startsWith('CHICKEN')) {
        drawChicken(c, x - 30, y - 16, 1, time, 0, 0.6);
        drawChicken(c, x + 30, y - 16, 2, time + 1, 0, 0.6, -1);
      } else {
        for (let i = 0; i < 5; i++) drawEgg(c, x - 24 + i * 12, y - 10, Math.min(MAX, 1 + i), time, 1);
      }
    }

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(dt);
      if (S && overlay !== 'make') {
        if (Number.isNaN(startEarned) || S.earned < startEarned) startEarned = S.earned;
        friends.score(S.earned - startEarned);
        friends.share({ x: Math.round(me.x), y: Math.round(me.y), w: +(me.moving ? me.walk : 0).toFixed(2), f: me.face, b: S.basket.n, skin: S.look.skin, shirt: S.look.shirt, pants: S.look.pants, hat: S.look.hat });
      }
      drawScene();
      if (overlay === 'make') drawPreview();
      shopEl.classList.toggle('bk-shift', shiftDown);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    if (S) {
      hud();
      open('none');
      gameStarted(); // back to a saved farm
    } else open('make');
    el.focus();

    return () => {
      stopGifts();
      save();
      friends.close();
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      el.remove();
    };
  },
};

export default game;
