// Bauk, bauk!: make your farmer, then run a sunny chicken farm. Chickens lay eggs onto a conveyor belt that
// carries them to a chest. Take the eggs from the chest, sell them at the market stand and buy more chickens.
// Drag two chickens of the same kind together to merge them into a better chicken. Chickens always cost the same.
import './style.css';
import type { GameModule } from '../types';

const W = 960;
const H = 600;
const SAVE_KEY = 'bauk-bauk-save-v1';
const MUTE_KEY = 'bauk-bauk-muted';
const COST = 20; // chickens always cost the same
const LAY = 4; // seconds between eggs
const COLS = 7;
const NESTS = COLS * 2;
const BELT_Y = 300;
const BELT_X0 = 80;
const BELT_X1 = 805;
const BELT_SPEED = 80;
const CHEST = { x: 850, y: 300 };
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
  v: 1;
  look: Look;
  money: number;
  nests: number[]; // 0 = empty, else level 1..MAX
  chest: Pile;
  basket: Pile;
  best: number;
  earned: number;
  t: number;
}

function readSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const s = raw ? (JSON.parse(raw) as SaveData) : null;
    if (!s || s.v !== 1 || !Array.isArray(s.nests)) return null;
    while (s.nests.length < NESTS) s.nests.push(0);
    return s;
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

const fmt = (n: number) => {
  n = Math.floor(n);
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  return '$' + n.toLocaleString('en-US');
};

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
  ell(c, 0, 0, 16, 5, 'rgba(0,0,0,.22)');
  const sw = Math.sin(walk) * 5;
  // legs
  c.fillStyle = look.pants;
  c.fillRect(-7 + sw * 0.3, -18, 6, 18);
  c.fillRect(1 - sw * 0.3, -18, 6, 18);
  c.fillStyle = '#4a2c16';
  rrect(c, -8 + sw * 0.3, -3, 8, 4, 2, '#4a2c16');
  rrect(c, 0 - sw * 0.3, -3, 8, 4, 2, '#4a2c16');
  // body
  rrect(c, -11, -42, 22, 26, 7, look.shirt);
  // overall straps
  c.fillStyle = look.pants;
  c.fillRect(-8, -42, 3, 14);
  c.fillRect(5, -42, 3, 14);
  rrect(c, -9, -30, 18, 12, 3, look.pants);
  // arms
  c.fillStyle = look.shirt;
  c.save();
  c.translate(-11, -38);
  c.rotate(basket ? -0.6 : sw * 0.05);
  rrect(c, -4, 0, 7, 16, 3, look.shirt);
  ell(c, 0, 17, 3.5, 3.5, look.skin);
  c.restore();
  c.save();
  c.translate(11, -38);
  c.rotate(basket ? 0.6 : -sw * 0.05);
  rrect(c, -3, 0, 7, 16, 3, look.shirt);
  ell(c, 0, 17, 3.5, 3.5, look.skin);
  c.restore();
  // head
  ell(c, 0, -54, 12, 12, look.skin);
  ell(c, -4 + face * 2, -55, 1.8, 2.2, '#1a1a1a');
  ell(c, 4 + face * 2, -55, 1.8, 2.2, '#1a1a1a');
  c.strokeStyle = '#8a3a2a';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(face * 2, -50, 4, 0.2, Math.PI - 0.2);
  c.stroke();
  ell(c, -7 + face * 2, -50, 2.4, 1.6, 'rgba(255,120,120,.4)');
  ell(c, 7 + face * 2, -50, 2.4, 1.6, 'rgba(255,120,120,.4)');
  // hat
  switch (look.hat) {
    case 0: // straw
      ell(c, 0, -62, 20, 5, '#e8c46a');
      ell(c, 0, -66, 11, 7, '#f0d27c');
      c.fillStyle = '#c0392b';
      c.fillRect(-11, -65, 22, 3);
      break;
    case 1: // cap
      c.beginPath();
      c.arc(0, -60, 12, Math.PI, 0);
      c.fillStyle = look.shirt;
      c.fill();
      ell(c, face * 12, -60, 9, 3, look.shirt);
      ell(c, 0, -71, 2, 2, '#fff');
      break;
    case 2: // cowboy
      ell(c, 0, -62, 22, 5, '#8a5a2b');
      rrect(c, -10, -78, 20, 16, 5, '#a06a35');
      c.fillStyle = '#5a3418';
      c.fillRect(-10, -66, 20, 3);
      break;
    case 3: // bow
      c.fillStyle = '#5a3418';
      c.beginPath();
      c.arc(0, -57, 12.5, Math.PI * 1.05, Math.PI * 1.95);
      c.fill();
      c.fillStyle = '#ff5fa2';
      c.beginPath();
      c.moveTo(6, -66);
      c.lineTo(16, -72);
      c.lineTo(16, -60);
      c.closePath();
      c.moveTo(6, -66);
      c.lineTo(-4, -72);
      c.lineTo(-4, -60);
      c.closePath();
      c.fill();
      ell(c, 6, -66, 3, 3, '#ff8fc0');
      break;
    default:
      c.fillStyle = '#5a3418';
      c.beginPath();
      c.arc(0, -57, 12.5, Math.PI * 1.05, Math.PI * 1.95);
      c.fill();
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

function nestPos(i: number) {
  const col = i % COLS;
  const row = i < COLS ? 0 : 1;
  return { x: 140 + col * 88, y: row ? 392 : 208 };
}

const CONTROLS = `
  <div><b>Arrows / WASD</b> walk · <b>tap</b> the ground to walk there</div>
  <div><b>E / Space</b> or <b>tap</b> the chest to take the eggs</div>
  <div>Sell your basket at the <b>Egg Market</b> · buy chickens at the <b>Chicken Shop</b></div>
  <div><b>B</b> buys a chicken · <b>Shift</b> while buying buys as many as you can</div>
  <div><b>Drag</b> a chicken onto the same kind to merge them into a better one · <b>M</b> merges all</div>`;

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
      const nests = new Array(NESTS).fill(0);
      nests[3] = 1; // you start with one chicken
      return { v: 1, look, money: 0, nests, chest: { n: 0, v: 0 }, basket: { n: 0, v: 0 }, best: 1, earned: 0, t: Date.now() };
    };
    let S: SaveData | null = readSave();
    const lay = new Array(NESTS).fill(0).map(() => Math.random() * LAY);
    const squash = new Array(NESTS).fill(0);
    interface Egg {
      x: number;
      y: number;
      lvl: number;
      onBelt: boolean;
    }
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
    let drag: { from: number; x: number; y: number; moved: boolean } | null = null;
    let overlay: 'none' | 'shop' | 'help' | 'make' = 'none';
    let shiftDown = false;
    let lastBauk = 0;
    let time = 0;
    let saveTimer = 0;
    const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 220 + Math.random() * 80, y: 30 + Math.random() * 60, s: 0.6 + Math.random() * 0.6 }));
    const flowers = Array.from({ length: 40 }, () => ({
      x: Math.random() * W,
      y: 440 + Math.random() * 150,
      c: ['#ff6b9a', '#ffd23f', '#ffffff', '#b07aff'][Math.floor(Math.random() * 4)],
    })).filter((f) => Math.abs(f.x - SELL.x) > 80 && Math.abs(f.x - SHOP.x) > 80);

    // offline eggs, capped at 2 hours
    if (S) {
      const away = Math.min(7200, Math.max(0, (Date.now() - S.t) / 1000));
      let n = 0;
      for (const l of S.nests) {
        if (!l) continue;
        const k = Math.floor(away / LAY);
        n += k;
        S.chest.n += k;
        S.chest.v += k * LEVELS[l - 1].value;
      }
      if (n > 10) setTimeout(() => toast(`While you were away your chickens laid ${n.toLocaleString('en-US')} eggs. They're in the chest!`), 400);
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
    function hud() {
      moneyEl.hidden = pileEl.hidden = !S;
      if (!S) return;
      moneyEl.textContent = fmt(S.money);
      const hens = S.nests.filter((l) => l).length;
      pileEl.innerHTML = `<span title="Eggs in your basket">🧺 ${S.basket.n.toLocaleString('en-US')} <small>(${fmt(S.basket.v)})</small></span>
        <span title="Eggs waiting in the chest">📦 ${S.chest.n.toLocaleString('en-US')}</span>
        <span title="Chickens">🐔 ${hens}/${NESTS}</span>`;
    }
    function freeNests() {
      return S ? S.nests.filter((l) => !l).length : 0;
    }

    function renderShop() {
      if (!S) return;
      const free = freeNests();
      const canAfford = Math.floor(S.money / COST);
      const maxBuy = Math.min(free, canAfford);
      shopEl.innerHTML = `
        <h2>🐔 Chicken Shop</h2>
        <p class="bk-sub">Every chicken costs <b>${fmt(COST)}</b>, always. You have <b>${fmt(S.money)}</b> and room for <b>${free}</b> more.</p>
        <div class="bk-row">
          <button class="bk-btn bk-go" data-buy="1" ${maxBuy ? '' : 'disabled'}>Buy 1 chicken · ${fmt(COST)}</button>
          <button class="bk-btn bk-go" data-buy="max" ${maxBuy ? '' : 'disabled'}>Buy max (Shift) · ${maxBuy}</button>
        </div>
        <div class="bk-row"><button class="bk-btn" data-a="mergeall">Merge all (M)</button></div>
        <p class="bk-sub">${free ? '' : 'No room left! Drag two of the same chicken together to merge them. '}Drag a chicken onto the same kind to merge them into a better chicken.</p>
        <div class="bk-ladder">${LEVELS.map(
          (L, i) => `<div class="${i + 1 <= S!.best ? '' : 'bk-locked'}"><i style="background:${i === 8 ? 'linear-gradient(90deg,#ff6fa8,#ffd23f,#5fc06a,#6aa8e8,#a070e0)' : L.body}"></i>${i + 1 <= S!.best ? L.name : '???'}<span>${fmt(L.value)}/egg</span></div>`,
        ).join('')}</div>
        <button class="bk-btn bk-close" data-a="close">Close (Esc)</button>`;
    }
    function renderHelp() {
      helpEl.innerHTML = `<h2>Bauk, bauk!</h2>
        <p class="bk-sub">Your chickens lay eggs onto the belt and it carries them to the chest. Take the eggs, sell them and buy more chickens!</p>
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
      const free = S.nests.map((l, i) => (l ? -1 : i)).filter((i) => i >= 0);
      if (!free.length) {
        sfx.nope();
        toast('No room! Drag two of the same chicken together to merge them.');
        return;
      }
      const afford = Math.floor(S.money / COST);
      if (!afford) {
        sfx.nope();
        toast(`You need ${fmt(COST)} for a chicken. Sell some eggs first!`);
        return;
      }
      const n = max ? Math.min(afford, free.length) : 1;
      for (let k = 0; k < n; k++) {
        const i = free[k];
        S.nests[i] = 1;
        lay[i] = Math.random() * LAY * 0.5;
        squash[i] = 1;
        const p = nestPos(i);
        burst(p.x, p.y - 10, '#fff8d0', 6);
      }
      S.money -= n * COST;
      sfx.buy();
      toast(n === 1 ? 'Bauk! A new chicken.' : `Bauk, bauk! ${n} new chickens.`);
      hud();
      if (overlay === 'shop') renderShop();
      save();
    }
    function mergeInto(from: number, to: number) {
      if (!S) return false;
      const l = S.nests[from];
      if (!l || S.nests[to] !== l || l >= MAX || from === to) return false;
      S.nests[to] = l + 1;
      S.nests[from] = 0;
      squash[to] = 1;
      const p = nestPos(to);
      burst(p.x, p.y - 10, LEVELS[l].body, 16);
      if (l + 1 > S.best) {
        S.best = l + 1;
        float(p.x, p.y - 40, `New: ${LEVELS[l].name}!`, '#fff36b');
        if (l + 1 === MAX) {
          sfx.win();
          toast('☀️ You made a SUN HEN, the best chicken there is! Bauk, bauk!');
        }
      }
      return true;
    }
    function mergeAll() {
      if (!S) return;
      let merged = 0;
      for (let lvl = 1; lvl < MAX; lvl++) {
        const idx = S.nests.map((l, i) => (l === lvl ? i : -1)).filter((i) => i >= 0);
        for (let k = 0; k + 1 < idx.length; k += 2) if (mergeInto(idx[k + 1], idx[k])) merged++;
      }
      if (merged) sfx.merge();
      else {
        sfx.nope();
        toast('No two chickens are the same kind yet.');
      }
      hud();
      if (overlay === 'shop') renderShop();
      save();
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
        float(CHEST.x, CHEST.y - 40, `+${S.chest.n} 🥚`, '#ffffff');
        S.chest = { n: 0, v: 0 };
        sfx.pop();
      } else if (st === 'sell') {
        if (!S.basket.n) {
          toast('Your basket is empty. Get eggs from the chest by the belt!');
          return;
        }
        S.money += S.basket.v;
        S.earned += S.basket.v;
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
    function nestAt(x: number, y: number) {
      for (let i = 0; i < NESTS; i++) {
        const p = nestPos(i);
        if (Math.abs(x - p.x) < 38 && Math.abs(y - (p.y - 6)) < 36) return i;
      }
      return -1;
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
      const n = nestAt(p.x, p.y);
      if (n >= 0 && S.nests[n]) {
        drag = { from: n, x: p.x, y: p.y, moved: false };
        cv.setPointerCapture(e.pointerId);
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
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      const p = toWorld(e);
      if (Math.hypot(p.x - drag.x, p.y - drag.y) > 6) drag.moved = true;
      drag.x = p.x;
      drag.y = p.y;
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || !S) return;
      const p = toWorld(e);
      const to = nestAt(p.x, p.y);
      const from = drag.from;
      drag = null;
      if (to < 0 || to === from) {
        const l = S.nests[from];
        if (l) toast(`${LEVELS[l - 1].name}: lays ${fmt(LEVELS[l - 1].value)} eggs.${l < MAX ? ' Drag it onto another one to merge!' : ''}`);
        return;
      }
      if (mergeInto(from, to)) {
        sfx.merge();
      } else {
        const a = S.nests[from], b = S.nests[to];
        if (a === b && a === MAX) toast('Sun Hens are as good as it gets!');
        S.nests[to] = a;
        S.nests[from] = b;
        squash[to] = 0.6;
        squash[from] = 0.6;
        sfx.pop();
      }
      hud();
      if (overlay === 'shop') renderShop();
      save();
    };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', () => (drag = null));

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

      // chickens lay eggs
      for (let i = 0; i < NESTS; i++) {
        squash[i] = Math.max(0, squash[i] - dt * 3);
        const l = S.nests[i];
        if (!l) continue;
        lay[i] += dt;
        if (lay[i] >= LAY) {
          lay[i] -= LAY;
          const p = nestPos(i);
          eggs.push({ x: p.x + 4, y: p.y + (p.y < BELT_Y ? 12 : -12), lvl: l, onBelt: false });
          squash[i] = 1;
          if (time - lastBauk > 1.5 && Math.random() < 0.5) {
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
          S.chest.n++;
          S.chest.v += LEVELS[e.lvl - 1].value;
        } else kept.push(e);
      }
      if (kept.length !== eggs.length) hud();
      eggs = kept;
      if (eggs.length > 400) eggs.splice(0, eggs.length - 400);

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
            ? `E · take ${S.chest.n.toLocaleString('en-US')} eggs`
            : st === 'sell'
              ? `E · sell ${S.basket.n.toLocaleString('en-US')} eggs for ${fmt(S.basket.v)}`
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
      // barn behind the coop
      rrect(c, 20, 92, 120, 70, 4, '#c0392b');
      c.fillStyle = '#8e2a1f';
      c.beginPath();
      c.moveTo(12, 96);
      c.lineTo(80, 58);
      c.lineTo(148, 96);
      c.fill();
      rrect(c, 60, 118, 40, 44, 2, '#f4e6c8');
      c.strokeStyle = '#c0392b';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(60, 118);
      c.lineTo(100, 162);
      c.moveTo(100, 118);
      c.lineTo(60, 162);
      c.stroke();
      // fence along the back
      c.fillStyle = '#f4ead6';
      for (let x = 160; x < 960; x += 34) rrect(c, x, 138, 8, 34, 3, '#f4ead6');
      c.fillRect(150, 146, 810, 5);
      c.fillRect(150, 160, 810, 5);
      // flowers
      for (const f of flowers) {
        c.fillStyle = '#3f8a2f';
        c.fillRect(f.x - 0.5, f.y, 1.5, 6);
        ell(c, f.x, f.y, 3, 3, f.c);
        ell(c, f.x, f.y, 1.2, 1.2, '#ffcf3a');
      }
      // coop deck
      rrect(c, 88, 168, 640, 270, 10, '#c79a5e');
      c.strokeStyle = 'rgba(110,70,30,.35)';
      c.lineWidth = 2;
      for (let y = 190; y < 436; y += 24) {
        c.beginPath();
        c.moveTo(92, y);
        c.lineTo(724, y);
        c.stroke();
      }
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
      // chutes + nests
      for (let i = 0; i < NESTS; i++) {
        const p = nestPos(i);
        const top = p.y < BELT_Y;
        c.fillStyle = '#9a7240';
        c.fillRect(p.x - 6, top ? p.y + 10 : BELT_Y + 12, 20, top ? BELT_Y - 12 - p.y - 10 : p.y - 10 - BELT_Y - 12);
        rrect(c, p.x - 34, p.y - 4, 68, 26, 6, '#8a5a2b');
        ell(c, p.x, p.y + 2, 30, 10, '#e8c46a');
        c.strokeStyle = '#c9a046';
        c.lineWidth = 1.5;
        for (let k = -3; k <= 3; k++) {
          c.beginPath();
          c.moveTo(p.x + k * 8 - 4, p.y + 6);
          c.lineTo(p.x + k * 8 + 4, p.y - 2);
          c.stroke();
        }
      }
      // eggs rolling to the belt
      for (const e of eggs) drawEgg(c, e.x, e.y, e.lvl, time);
      // chickens
      const hoverNest = drag ? nestAt(drag.x, drag.y) : -1;
      for (let i = 0; i < NESTS; i++) {
        const l = S?.nests[i];
        const p = nestPos(i);
        if (drag && i === hoverNest && i !== drag.from && S) {
          const ok = S.nests[i] === S.nests[drag.from] && S.nests[i] < MAX;
          c.strokeStyle = ok ? '#7dff8a' : '#ffffff';
          c.lineWidth = 3;
          c.beginPath();
          c.roundRect(p.x - 38, p.y - 46, 76, 72, 10);
          c.stroke();
        }
        if (!l || (drag && drag.from === i && drag.moved)) continue;
        const bob = Math.sin(time * 2 + i) * 1.2;
        drawChicken(c, p.x, p.y - 8 + bob, l, time, squash[i], 1, i % 3 === 1 ? -1 : 1);
        // level badge
        ell(c, p.x - 26, p.y + 14, 9, 9, 'rgba(40,24,10,.8)');
        c.fillStyle = '#fff';
        c.font = 'bold 11px ui-rounded, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(String(l), p.x - 26, p.y + 18);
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
        rrect(c, cx - 26, cy - 62, 52, 22, 11, 'rgba(255,255,255,.92)');
        c.fillStyle = '#3a2210';
        c.font = 'bold 14px ui-rounded, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(`🥚 ${S.chest.n > 999 ? Math.floor(S.chest.n / 1000) + 'k' : S.chest.n}`, cx, cy - 46);
      }
      // stalls
      drawStall(SELL.x, SELL.y, '#2f9e5a', 'EGG MARKET', '🥚 → $');
      drawStall(SHOP.x, SHOP.y, '#e67e22', 'CHICKEN SHOP', `🐔 ${fmt(COST)}`);
      // farmer
      if (S) drawFarmer(c, me.x, me.y, S.look, me.moving ? me.walk : 0, me.face, S.basket.n, time);
      // target marker
      if (target) {
        c.strokeStyle = 'rgba(255,255,255,.7)';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(target.x, target.y, 10, 4, 0, 0, Math.PI * 2);
        c.stroke();
      }
      // dragged chicken
      if (drag && drag.moved && S) drawChicken(c, drag.x, drag.y - 10, S.nests[drag.from], time, 0, 1.15);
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
      drawScene();
      if (overlay === 'make') drawPreview();
      shopEl.classList.toggle('bk-shift', shiftDown);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    if (S) {
      hud();
      open('none');
    } else open('make');
    el.focus();

    return () => {
      save();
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
