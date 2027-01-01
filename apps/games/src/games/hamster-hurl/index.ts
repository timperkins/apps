// Hamster Hurl: fling Nibbles the hamster (in a rolling ball) off a slingshot as far and as high as you can
// (original code and art, all drawn in code). Bounce on mushrooms, pop balloons, grab sunflower seeds, then spend
// them on a bigger slingshot, a bouncier ball, a rocket and wings. Finish missions, pass five lands and reach the
// Cheese Moon high in the sky.
import './style.css';
import type { GameModule } from '../types';
import { recordBest, recordStat } from '../../hub/account';
import { advanced, gameEvent, modOn, offerCards, perk, resetPerks, type Card } from '../../hub/mods/state';
import { onBoost, pile, takeBoost } from '../../hub/boosts';
import { nameTag, together } from '../../net/together';

const GAME_ID = 'hamster-hurl';
/** What friends see of you: where your ball is, how it rolls and which one it is. */
interface Seen { x: number; h: number; r: number; s: string; m: string }
const SAVE_KEY = 'hamster-hurl-v1';
const INK = '#2a1a0a';
const PX = 10; // 10 world units = 1 meter
const G = 420;
const MOON_H = 25000; // 2,500 m up
const BALL_R = 18;

// Advanced mode: pick one of these in the air every 400 m (they last for one throw)
const CARDS: Card[] = [
  { id: 'kick', icon: '👢', name: 'Big kick', note: 'A huge push up and forward, right now.' },
  { id: 'tank', icon: '⛽', name: 'Spare tank', note: 'Four seconds of rocket fuel, right now.' },
  { id: 'light', icon: '🎈', name: 'Light as air', note: 'Fall slower.', max: 3 },
  { id: 'bounce', icon: '🏀', name: 'Rubber ball', note: 'Bounce back up higher.', max: 3 },
  { id: 'seeds', icon: '🌻', name: 'Double seeds', note: 'Every seed counts for one more.' },
  { id: 'magnet', icon: '🧲', name: 'Seed magnet', note: 'Pull in seeds from farther.', max: 3 },
  { id: 'smash', icon: '🪨', name: 'Cactus smasher', note: 'Cactuses, mud and birds can’t slow you.', max: 1 },
];

/** Super bounce: tap within `window` seconds of landing to go `speed` faster (0.18 = 18%) and `up` higher. */
const SUPER = { window: 0.24, speed: 0.18, up: 300 };
type UId = 'sling' | 'bounce' | 'fuel' | 'thrust' | 'wings' | 'luck' | 'magnet' | 'aero';
const UPGRADES: { id: UId; name: string; icon: string; desc: string; base: number }[] = [
  { id: 'sling', name: 'Slingshot', icon: '🪃', desc: 'Launch harder', base: 30 },
  { id: 'bounce', name: 'Bouncy Ball', icon: '🏀', desc: 'Bounce higher, roll farther', base: 40 },
  { id: 'fuel', name: 'Rocket Fuel', icon: '⛽', desc: 'A rocket! Then more fuel', base: 120 },
  { id: 'thrust', name: 'Rocket Power', icon: '🚀', desc: 'A stronger rocket push', base: 90 },
  { id: 'wings', name: 'Glider Wings', icon: '🪽', desc: 'Glide farther when falling', base: 100 },
  { id: 'aero', name: 'Smooth Shell', icon: '🥚', desc: 'Less air slowing you down', base: 70 },
  { id: 'magnet', name: 'Seed Magnet', icon: '🧲', desc: 'Pull in seeds from farther', base: 50 },
  { id: 'luck', name: 'Chubby Cheeks', icon: '🐹', desc: '+15% seeds from every throw', base: 80 },
];
const U_MAX = 10;
const ucost = (base: number, lvl: number) => Math.round(base * Math.pow(1.62, lvl));

interface Skin { id: string; name: string; cost: number; ball: string; hat: string; needMoon?: boolean }
const SKINS: Skin[] = [
  { id: 'classic', name: 'Nibbles', cost: 0, ball: 'rgba(190,230,255,.35)', hat: '' },
  { id: 'party', name: 'Party Hamster', cost: 400, ball: 'rgba(255,190,230,.4)', hat: 'party' },
  { id: 'ninja', name: 'Ninja Nibbles', cost: 1200, ball: 'rgba(120,120,140,.4)', hat: 'ninja' },
  { id: 'pirate', name: 'Captain Cheeks', cost: 3000, ball: 'rgba(200,160,110,.4)', hat: 'pirate' },
  { id: 'crown', name: 'King Nibbles', cost: 8000, ball: 'rgba(255,220,120,.45)', hat: 'crown' },
  { id: 'astro', name: 'Astro Hamster', cost: 0, ball: 'rgba(230,240,255,.55)', hat: 'astro', needMoon: true },
  { id: 'gold', name: 'Golden Ball', cost: 0, ball: 'rgba(255,200,40,.6)', hat: 'crown', needMoon: true },
];

interface Zone { name: string; from: number; top: string; dirt: string; sky: [string, string]; deco: 'tree' | 'cactus' | 'snow' | 'candy' | 'cloud' }
const ZONES: Zone[] = [
  { name: 'Sunny Meadow', from: 0, top: '#5ac83a', dirt: '#8a5a2a', sky: ['#5ab8ff', '#c8ecff'], deco: 'tree' },
  { name: 'Sandy Dunes', from: 8000, top: '#f0c860', dirt: '#c89040', sky: ['#ffb86a', '#ffe8b0'], deco: 'cactus' },
  { name: 'Snowy Hills', from: 20000, top: '#f4f8ff', dirt: '#9ab0c8', sky: ['#8ab8e8', '#e0f0ff'], deco: 'snow' },
  { name: 'Candy Land', from: 38000, top: '#ff8ac8', dirt: '#b85a9a', sky: ['#c88aff', '#ffd0f0'], deco: 'candy' },
  { name: 'Cloud Kingdom', from: 60000, top: '#ffffff', dirt: '#c8d8f0', sky: ['#4a7ad8', '#b0d8ff'], deco: 'cloud' },
];
const zoneAt = (x: number) => { let z = ZONES[0]; for (const q of ZONES) if (x >= q.from) z = q; return z; };

type MType = 'dist' | 'height' | 'seeds' | 'shroom' | 'balloon';
const MTIERS: Record<MType, { label: (n: number) => string; goals: number[] }> = {
  dist: { label: (n) => `Fly ${n.toLocaleString()} m in one throw`, goals: [80, 200, 400, 800, 1500, 2500, 4000, 6000, 9000] },
  height: { label: (n) => `Get ${n.toLocaleString()} m high`, goals: [25, 60, 150, 350, 700, 1200, 1800, 2500] },
  seeds: { label: (n) => `Grab ${n} seeds in one throw`, goals: [10, 25, 50, 90, 150, 250, 400] },
  shroom: { label: (n) => `Bounce on ${n} mushrooms in one throw`, goals: [1, 3, 5, 8, 12, 18] },
  balloon: { label: (n) => `Pop ${n} balloons in one throw`, goals: [1, 3, 6, 10, 16, 25] },
};

interface Save { coins: number; up: Partial<Record<UId, number>>; skins: string[]; skin: string; day: number; best: number; bestH: number; moons: number; mt: Partial<Record<MType, number>>; muted: boolean; total: number }
function loadSave(): Save {
  const f: Save = { coins: 0, up: {}, skins: ['classic'], skin: 'classic', day: 1, best: 0, bestH: 0, moons: 0, mt: {}, muted: false, total: 0 };
  try { return { ...f, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return f; }
}

function makeSfx(save: Save) {
  let ac: AudioContext | null = null;
  let noise: { src: AudioBufferSourceNode; g: GainNode } | null = null;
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
    twang: () => { tone(180, 0.4, 'sawtooth', 0.08, 300); tone(90, 0.3, 'triangle', 0.1, 40); },
    boing: () => tone(220, 0.3, 'sine', 0.12, 500),
    bump: () => tone(110, 0.1, 'triangle', 0.08, -40),
    seed: () => tone(1100 + Math.random() * 200, 0.06, 'square', 0.03, 300),
    pop: () => { tone(800, 0.08, 'square', 0.06, -600); },
    flap: () => tone(240, 0.07, 'triangle', 0.05, -140),
    squeak: () => { tone(1600, 0.08, 'sine', 0.06, 400); tone(1900, 0.1, 'sine', 0.05, -300, 0.09); },
    buy: () => [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 'triangle', 0.1, 0, i * 0.08)),
    win: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, 0, i * 0.12)),
    rocket(on: boolean) {
      if (save.muted) on = false;
      try {
        if (on && !noise) {
          ac ??= new AudioContext();
          const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
          const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
          const g = ac.createGain(); g.gain.value = 0.06;
          src.connect(f).connect(g).connect(ac.destination); src.start();
          noise = { src, g };
        } else if (!on && noise) { noise.src.stop(); noise = null; }
      } catch { /* no audio */ }
    },
    close() { try { noise?.src.stop(); } catch { /* */ } void ac?.close(); },
  };
}

function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const groundH = (x: number) => x < 300 ? 0 : (Math.sin(x / 520) * 46 + Math.sin(x / 190 + 1) * 18 + Math.sin(x / 1700) * 90) * Math.min(1, (x - 300) / 600);

type OKind = 'ring' | 'shroom' | 'balloon' | 'seed' | 'cactus' | 'mud' | 'wind' | 'ramp' | 'bird' | 'star';
interface Obj { kind: OKind; x: number; h: number; taken: boolean; ph: number; w?: number }

function drawHamster(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, roll: number, skin: Skin, t: number, wings: number, rocket: boolean, glide: boolean, flap = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (wings > 0 && (glide || flap)) {
    for (const sd of [-1, 1]) {
      // flapping (the brake button): big fast beats; gliding: a gentle wobble
      ctx.save(); ctx.scale(sd, 1); ctx.rotate(flap ? -0.35 + Math.sin(t * 28) * 0.65 : -0.2 + Math.sin(t * 10) * 0.1);
      ctx.beginPath(); ctx.moveTo(6, -6); ctx.quadraticCurveTo(30 + wings * 2, -30, 44 + wings * 2, -8); ctx.quadraticCurveTo(30, -12, 6, 2); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -6); ctx.lineTo(32, -14); ctx.moveTo(14, -2); ctx.lineTo(34, -8); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
  }
  if (rocket) {
    ctx.save(); ctx.rotate(roll * 0);
    const fl = 16 + Math.random() * 10;
    ctx.beginPath(); ctx.moveTo(-22, 6); ctx.lineTo(-22 - fl, 0); ctx.lineTo(-22, -6); ctx.fillStyle = '#ffb02a'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-22, 3); ctx.lineTo(-22 - fl * 0.6, 0); ctx.lineTo(-22, -3); ctx.fillStyle = '#fff6a0'; ctx.fill();
    ctx.restore();
  }
  // the hamster sits upright inside the ball
  ctx.save();
  const bob = Math.sin(t * 8) * 1;
  // body
  ctx.beginPath(); ctx.ellipse(0, 3 + bob, 12, 11, 0, 0, 7); ctx.fillStyle = '#f0a050'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 6 + bob, 7, 7, 0, 0, 7); ctx.fillStyle = '#fff4e0'; ctx.fill();
  // ears
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 8, -6 + bob, 4, 0, 7); ctx.fillStyle = '#f0a050'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(sd * 8, -6 + bob, 2, 0, 7); ctx.fillStyle = '#ffb0c0'; ctx.fill(); }
  // eyes & cheeks & nose
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-4, 0 + bob, 1.9, 0, 7); ctx.arc(4, 0 + bob, 1.9, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-4.5, -0.6 + bob, 0.7, 0, 7); ctx.arc(3.5, -0.6 + bob, 0.7, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,120,140,.6)'; ctx.beginPath(); ctx.arc(-8, 4 + bob, 2.4, 0, 7); ctx.arc(8, 4 + bob, 2.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff7a8a'; ctx.beginPath(); ctx.arc(0, 3 + bob, 1.4, 0, 7); ctx.fill();
  // hat
  if (skin.hat === 'party') { ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(1, -22); ctx.closePath(); ctx.fillStyle = '#ff5ab8'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffe04a'; ctx.beginPath(); ctx.arc(1, -22, 2.5, 0, 7); ctx.fill(); }
  if (skin.hat === 'ninja') { ctx.fillStyle = '#d83a3a'; ctx.fillRect(-11, -5 + bob, 22, 3.5); ctx.beginPath(); ctx.moveTo(-11, -4); ctx.lineTo(-17, -1 + Math.sin(t * 10) * 2); ctx.lineTo(-11, -2); ctx.fill(); }
  if (skin.hat === 'pirate') { ctx.beginPath(); ctx.moveTo(-11, -7); ctx.quadraticCurveTo(0, -20, 11, -7); ctx.closePath(); ctx.fillStyle = '#2a2a3a'; ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -11, 1.8, 0, 7); ctx.fill(); }
  if (skin.hat === 'crown') { ctx.beginPath(); ctx.moveTo(-7, -7); ctx.lineTo(-7, -15); ctx.lineTo(-3.5, -11); ctx.lineTo(0, -17); ctx.lineTo(3.5, -11); ctx.lineTo(7, -15); ctx.lineTo(7, -7); ctx.closePath(); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.stroke(); }
  if (skin.hat === 'astro') { ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fillStyle = 'rgba(200,230,255,.25)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  ctx.restore();
  // the ball, with a shine that spins as it rolls
  ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, 7); ctx.fillStyle = skin.ball; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save(); ctx.rotate(roll);
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, BALL_R - 5, -2.4, -1.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-BALL_R, 0); ctx.lineTo(BALL_R, 0); ctx.moveTo(0, -BALL_R); ctx.lineTo(0, BALL_R); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

const game: GameModule = {
  mount(root, { onExit }) {
    document.title = 'Hamster Hurl';
    const save = loadSave();
    const sfx = makeSfx(save);
    const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* full */ } };
    const ul = (id: UId) => save.up[id] ?? 0;

    root.innerHTML = `<div class="hh">
      <canvas class="hh-cv"></canvas>
      <div class="hh-top"><button class="hh-btn" data-a="mute"></button></div>
      <button class="hh-flap" data-flap hidden>🪽<b>Flap</b><small>hold to slow</small></button>
      <div class="hh-ov" data-ov><div class="hh-panel" data-panel></div></div>
      <div class="hh-toast" data-toast hidden></div>
    </div>`;
    const wrap = root.firstElementChild as HTMLElement;
    const cv = wrap.querySelector('canvas')!;
    const ctx = cv.getContext('2d')!;
    const ov = wrap.querySelector<HTMLElement>('[data-ov]')!;
    const panel = wrap.querySelector<HTMLElement>('[data-panel]')!;
    const toastEl = wrap.querySelector<HTMLElement>('[data-toast]')!;
    const muteBtn = wrap.querySelector<HTMLElement>('[data-a="mute"]')!;
    const flapBtn = wrap.querySelector<HTMLElement>('[data-flap]')!;
    muteBtn.textContent = save.muted ? '🔇' : '🔊';
    let toastT = 0;
    const toast = (s: string) => { toastEl.textContent = s; toastEl.hidden = false; toastEl.style.opacity = '1'; toastT = 2.4; };

    let W = 0, H = 0, dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = wrap.clientWidth; H = wrap.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };
    const ro = new ResizeObserver(resize); ro.observe(wrap); resize();

    type Mode = 'shop' | 'aim' | 'power' | 'fly' | 'done';
    let mode: Mode = 'shop';
    let tab: 'up' | 'missions' | 'skins' = 'up';
    // throw state
    let bx = 0, bh = 0, vx = 0, vh = 0, roll = 0, fuel = 0, maxH = 0, stillT = 0, angle = 0.7, power = 0.5, aimT = 0, throwT = 0;
    let tapT = -9, lastTapT = -9, chain = 0, supers = 0; // super bounces
    let seeds = 0, shrooms = 0, balloons = 0, bounces = 0, boosting = false, diving = false, gliding = false, flapping = false, reachedMoon = false;
    let objs: Obj[] = [];
    let genTo = 0;
    let gen: () => number = rng(1);
    let parts: { x: number; h: number; vx: number; vh: number; life: number; c: string; r: number }[] = [];
    let pops: { x: number; h: number; s: string; life: number }[] = [];
    let camX = 0, camH = 0, zoom = 1;
    let lastEarn = 0;
    let nextCard = 400;
    const tough = () => modOn('god') || perk('smash') > 0;
    const seedWorth = () => (1 + perk('seeds')) * (modOn('rich') ? 5 : 1);

    const skin = () => SKINS.find((s) => s.id === save.skin) ?? SKINS[0];

    // Friends are hurled over the same hills. Bump into one in the air and you both speed up.
    const friends = together<Seen>(root, { game: GAME_ID, unit: ' m' });
    const bumped = new Set<number>();
    const speedUp = (name: string) => { vx = vx * 1.15 + 60; vh += 160; sfx.bump(); pops.push({ x: bx, h: bh + 40, s: `Boost from ${name}!`, life: 1.2 }); };
    friends.listen('bump', (from) => { if (mode === 'fly') speedUp(from.name); });
    function meetFriends() {
      for (const o of friends.others()) {
        if (!o.view || o.view.m !== 'fly' || bumped.has(o.id) || throwT < 0.5) continue;
        if (Math.hypot(o.view.x - bx, o.view.h - bh) < 60) { bumped.add(o.id); speedUp(o.name); friends.send('bump'); }
      }
    }
    function drawFriends(t: number, sx: (x: number) => number, sy: (h: number) => number) {
      if (mode === 'shop') return;
      let row = 0;
      for (const o of friends.others()) {
        const v = o.view;
        if (!v) continue;
        const X = sx(v.x), Y = sy(v.h);
        if (X > -30 && X < W + 30 && Y > -30 && Y < H + 30) {
          ctx.save(); ctx.globalAlpha = 0.7;
          drawHamster(ctx, X, Y, Math.max(0.55, zoom), v.r, SKINS.find((s) => s.id === v.s) ?? SKINS[0], t, 0, false, false, false);
          ctx.restore();
          nameTag(ctx, o, X, Y - 34 * Math.max(0.55, zoom), 12);
        } else {
          const m = Math.round((v.x - bx) / PX);
          const right = m > 0, y = H * 0.4 + row++ * 20;
          nameTag(ctx, { name: `${right ? '' : '◀ '}${o.name} ${Math.abs(m)} m${right ? ' ▶' : ''}`, color: o.color }, right ? W - 90 : 80, y, 12);
        }
      }
    }

    function genMore(upto: number) {
      while (genTo < upto) {
        const x0 = genTo, x1 = genTo + 500;
        genTo = x1;
        if (x0 < 600) continue;
        const z = zoneAt(x0), r = gen;
        const n = 2 + Math.floor(r() * 3);
        if (advanced() && Math.random() < 0.7) {
          // Advanced mode: boost rings to fly through
          const x = x0 + Math.random() * 500;
          objs.push({ kind: 'ring', x, h: groundH(x) + 90 + Math.random() * (500 + Math.min(3000, x / 12)), taken: false, ph: Math.random() * 7 });
        }
        for (let i = 0; i < n; i++) {
          const x = x0 + r() * 500, roll2 = r();
          if (roll2 < 0.16) objs.push({ kind: 'shroom', x, h: groundH(x), taken: false, ph: r() * 7 });
          else if (roll2 < 0.3) objs.push({ kind: 'balloon', x, h: groundH(x) + 120 + r() * 900 + Math.min(4000, x / 20) * r(), taken: false, ph: r() * 7 });
          else if (roll2 < 0.55) {
            // an arc of seeds
            const h0 = groundH(x) + 60 + r() * 600 + r() * Math.min(5000, x / 10), cnt = 4 + Math.floor(r() * 6);
            for (let k = 0; k < cnt; k++) objs.push({ kind: 'seed', x: x + k * 26, h: h0 + Math.sin((k / (cnt - 1)) * Math.PI) * 50, taken: false, ph: k });
          }
          else if (roll2 < 0.63) objs.push({ kind: z.deco === 'snow' || z.deco === 'cloud' ? 'ramp' : 'cactus', x, h: groundH(x), taken: false, ph: 0 });
          else if (roll2 < 0.7) objs.push({ kind: 'mud', x, h: groundH(x), taken: false, ph: 0, w: 60 + r() * 60 });
          else if (roll2 < 0.78) objs.push({ kind: 'wind', x, h: groundH(x), taken: false, ph: r() * 7, w: 50 });
          else if (roll2 < 0.86) objs.push({ kind: 'ramp', x, h: groundH(x), taken: false, ph: 0 });
          else if (roll2 < 0.94) objs.push({ kind: 'bird', x, h: groundH(x) + 200 + r() * 1500, taken: false, ph: r() * 7 });
          else objs.push({ kind: 'star', x, h: groundH(x) + 300 + r() * 3000 + r() * Math.min(15000, x / 4), taken: false, ph: r() * 7 });
        }
      }
    }

    onBoost('cash', () => { save.coins += pile(100, save.total); persist(); });
    function newThrow() {
      friends.playing(true);
      bx = 60; bh = groundH(60) + 70; vx = 0; vh = 0; roll = 0; maxH = 0; stillT = 0; seeds = 0; shrooms = 0; balloons = 0; bounces = 0; throwT = 0;
      tapT = lastTapT = -9; chain = 0; supers = 0;
      resetPerks(); nextCard = 400;
      fuel = ul('fuel') > 0 ? 1 + 0.75 * ul('fuel') : 0; reachedMoon = false;
      if (takeBoost('fuel')) fuel += 4;
      objs = []; genTo = 0; gen = rng(friends.on ? friends.seed() : save.day * 7919 + 13); parts = []; pops = [];
      genMore(3000);
      mode = 'aim'; aimT = 0; hideOv();
      bumped.clear(); friends.score(0);
    }
    function launch() {
      const sp = 520 + 135 * ul('sling');
      const sp2 = sp * (0.45 + 0.55 * power) * (modOn('mega') ? 2.2 : 1);
      vx = Math.cos(angle) * sp2; vh = Math.sin(angle) * sp2;
      mode = 'fly'; sfx.twang(); sfx.squeak();
    }
    /** A tap in the air. Only a fresh one counts, so mashing doesn't work. */
    function airTap() {
      tapT = throwT - lastTapT < 0.35 ? -9 : throwT;
      lastTapT = throwT;
    }
    function finish(moon = false) {
      mode = 'done'; friends.playing(false); sfx.rocket(false); boosting = false;
      const dist = Math.max(0, Math.round((bx - 60) / PX)), high = Math.round(maxH / PX);
      const mult = 1 + 0.15 * ul('luck');
      const fromDist = Math.round(dist / 3), fromH = Math.round(high / 5), fromSeeds = seeds, fromBal = balloons * 5, fromMoon = moon ? (save.moons === 0 ? 5000 : 1500) : 0;
      const earned = Math.round((fromDist + fromH + fromSeeds + fromBal) * mult) + fromMoon;
      lastEarn = earned;
      save.coins += earned; save.total += earned; save.day++;
      const newBest = dist > save.best, newBestH = high > save.bestH;
      save.best = Math.max(save.best, dist); save.bestH = Math.max(save.bestH, high);
      if (moon) {
        save.moons++;
        for (const id of ['astro', 'gold']) if (!save.skins.includes(id)) save.skins.push(id);
      }
      // missions
      const done: string[] = [];
      const val: Record<MType, number> = { dist, height: high, seeds, shroom: shrooms, balloon: balloons };
      for (const k of Object.keys(MTIERS) as MType[]) {
        let tier = save.mt[k] ?? 0;
        while (tier < MTIERS[k].goals.length && val[k] >= MTIERS[k].goals[tier]) {
          const rw = missionReward(k, tier);
          save.coins += rw; done.push(`✅ ${MTIERS[k].label(MTIERS[k].goals[tier])} <b>+${rw}</b>`);
          tier++;
        }
        save.mt[k] = tier;
      }
      persist();
      recordStat(GAME_ID, 'Throws');
      recordBest(GAME_ID, 'Farthest (m)', dist);
      recordBest(GAME_ID, 'Highest (m)', high);
      if (moon) recordStat(GAME_ID, 'Moon trips');
      if (moon) sfx.win(); else if (done.length) sfx.buy();
      showOv(`<h2>${moon ? '🌕 You reached the Cheese Moon!' : `🐹 ${dist.toLocaleString()} m!`}</h2>
        ${moon ? `<p>Nibbles nibbles on the moon cheese. ${save.moons === 1 ? 'You unlocked <b>Astro Hamster</b> and the <b>Golden Ball</b>!' : ''}</p>` : ''}
        ${newBest && !moon ? '<p style="color:#e0407a;font-weight:900">⭐ New farthest!</p>' : ''}${newBestH ? '<p style="color:#4060e0;font-weight:900">⭐ New highest!</p>' : ''}
        <div class="hh-stats"><span>Distance ${dist.toLocaleString()} m</span><b>+${fromDist}</b><span>Height ${high.toLocaleString()} m</span><b>+${fromH}</b>
        <span>Seeds 🌻</span><b>+${fromSeeds}</b><span>Balloons 🎈 ${balloons}</span><b>+${fromBal}</b>${mult > 1 ? `<span>Chubby Cheeks ×${mult.toFixed(2)}</span><b></b>` : ''}${moon ? `<span>Moon prize</span><b>+${fromMoon}</b>` : ''}
        <span><b style="color:#3a2410">Total</b></span><b>🌻 ${earned.toLocaleString()}</b></div>
        ${done.length ? `<p>${done.join('<br>')}</p>` : ''}
        <button class="hh-big" data-a="shop">🛒 Upgrades</button><button class="hh-big alt" data-a="go">🪃 Throw again</button>`);
    }
    const missionReward = (k: MType, tier: number) => Math.round(40 * Math.pow(tier + 1, 1.9) * (k === 'dist' || k === 'height' ? 1.3 : 1));

    // ---------- menus
    function showOv(html: string) { panel.innerHTML = html; ov.classList.add('show'); }
    function hideOv() { ov.classList.remove('show'); }
    const skinCanvases: HTMLCanvasElement[] = [];
    function shop() {
      mode = 'shop'; sfx.rocket(false);
      const tabs = `<div class="hh-tabs">${(['up', 'missions', 'skins'] as const).map((k) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${{ up: '⬆️ Upgrades', missions: '🎯 Missions', skins: '🎩 Hamsters' }[k]}</button>`).join('')}</div>`;
      let body = '';
      if (tab === 'up') {
        body = `<div class="hh-grid">${UPGRADES.map((u) => {
          const l = ul(u.id), max = l >= U_MAX, c = ucost(u.base, l), locked = u.id === 'thrust' && ul('fuel') === 0;
          return `<button class="hh-card" data-up="${u.id}" ${locked ? 'style="opacity:.55"' : ''}><span class="ic">${u.icon}</span><b>${u.name}</b><small>${locked ? 'Buy Rocket Fuel first' : u.desc}</small>
            <span class="hh-pips">${Array.from({ length: U_MAX }, (_, i) => `<i class="${i < l ? 'f' : ''}"></i>`).join('')}</span><span class="hh-cost">${max ? 'MAX' : `🌻 ${c.toLocaleString()}`}</span></button>`;
        }).join('')}</div>`;
      } else if (tab === 'missions') {
        body = (Object.keys(MTIERS) as MType[]).map((k) => {
          const tier = save.mt[k] ?? 0, goals = MTIERS[k].goals;
          if (tier >= goals.length) return `<div class="hh-mission done"><div class="q"><b>All done!</b> <small>${MTIERS[k].label(goals[goals.length - 1])}</small></div>🏆</div>`;
          const cur = k === 'dist' ? save.best : k === 'height' ? save.bestH : 0;
          return `<div class="hh-mission"><div class="q"><b>${MTIERS[k].label(goals[tier])}</b><br><small>Reward 🌻 ${missionReward(k, tier)} · Mission ${tier + 1} of ${goals.length}</small>
            ${cur ? `<div class="hh-bar"><i style="width:${Math.min(100, (cur / goals[tier]) * 100)}%"></i></div>` : ''}</div></div>`;
        }).join('') + `<p><small>🌕 The <b>Cheese Moon</b> is ${(MOON_H / PX).toLocaleString()} m up. Your highest: ${save.bestH.toLocaleString()} m. ${save.moons ? `You've been there ${save.moons}×!` : ''}</small></p>`;
      } else {
        body = `<div class="hh-grid">${SKINS.map((s) => {
          const own = save.skins.includes(s.id);
          return `<button class="hh-card ${save.skin === s.id ? 'on' : ''}" data-skin="${s.id}"><canvas width="140" height="140" data-sk="${s.id}"></canvas><b>${s.name}</b>
            <span class="hh-cost">${own ? (save.skin === s.id ? '✔ Wearing' : 'Wear') : s.needMoon ? '🌕 Reach the Moon' : `🌻 ${s.cost.toLocaleString()}`}</span></button>`;
        }).join('')}</div>`;
      }
      showOv(`<h1>🐹 Hamster Hurl</h1><p>Day ${save.day} · Farthest <b>${save.best.toLocaleString()} m</b> · Highest <b>${save.bestH.toLocaleString()} m</b></p>
        <span class="hh-coins">🌻 ${save.coins.toLocaleString()}</span>${tabs}${body}<div class="hh-throw"><button class="hh-big" data-a="go">🪃 Throw!</button></div>`);
      skinCanvases.length = 0;
      panel.querySelectorAll<HTMLCanvasElement>('[data-sk]').forEach((c) => skinCanvases.push(c));
    }

    // ---------- physics
    let flapT = 0;
    let keys = new Set<string>();
    let held = false;
    let flapHeld = false; // the Flap button (or ← / A): stop and slow down in the air
    function step(dt: number) {
      throwT += dt;
      if (modOn('fuel')) fuel = Math.max(fuel, 1);
      if ((bx - 60) / PX >= nextCard) {
        nextCard += 400;
        offerCards(`${Math.floor((bx - 60) / PX).toLocaleString()} m!`, CARDS, (id) => {
          if (id === 'kick') { vx += 420; vh = Math.max(vh, 0) + 640; sfx.twang(); }
          if (id === 'tank') fuel += 4;
        });
      }
      const wantBoost = (keys.has('Space') || held || keys.has('ArrowUp')) && fuel > 0;
      diving = keys.has('ArrowDown') || keys.has('KeyS');
      if (wantBoost !== boosting) { boosting = wantBoost; sfx.rocket(boosting); }
      const thr = 520 + 85 * ul('thrust');
      if (boosting) {
        fuel = Math.max(0, fuel - dt);
        // push up and forward; holding → pushes more forward, ↑ more up
        let ax = 0.55, ah = 0.85;
        if (keys.has('ArrowRight') || keys.has('KeyD')) { ax = 0.95; ah = 0.3; }
        if (keys.has('ArrowUp')) { ax = 0.15; ah = 1; }
        const l = Math.hypot(ax, ah);
        vx += (ax / l) * thr * dt; vh += (ah / l) * thr * dt;
        for (let i = 0; i < 2; i++) parts.push({ x: bx - 20, h: bh, vx: -200 - Math.random() * 100, vh: (Math.random() - 0.5) * 80, life: 0.5, c: Math.random() < 0.5 ? '#ffb02a' : '#fff0a0', r: 4 + Math.random() * 4 });
      }
      const g = G * (diving ? 2.2 : 1) * (modOn('moon') ? 0.5 : 1) * Math.pow(0.85, perk('light'));
      vh -= g * dt;
      flapping = ul('wings') > 0 && (flapHeld || keys.has('ArrowLeft') || keys.has('KeyA')) && !boosting && bh - groundH(bx) > 40;
      gliding = !flapping && ul('wings') > 0 && vh < 0 && !diving && !boosting && bh - groundH(bx) > 40;
      if (flapping) {
        // flap hard: brake the forward speed almost to a stop and hover, sinking slowly (better wings sink slower)
        vx -= vx * Math.min(1, 2.6 * dt);
        if (Math.abs(vx) < 3) vx = 0;
        const sink = -(90 - 8 * ul('wings'));
        vh += (sink - vh) * Math.min(1, 3.5 * dt);
        flapT -= dt;
        if (flapT <= 0) { flapT = 0.22; sfx.flap(); }
      } else if (gliding) {
        const lift = 0.1 + 0.045 * ul('wings');
        // turn some falling into forward speed, and fall slower
        const take = Math.min(-vh, -vh * lift * 6 * dt + 0);
        vh += take; vx += take * 0.6;
        vh = Math.max(vh, -260 + ul('wings') * 12);
      }
      const sp = Math.hypot(vx, vh);
      const drag = (0.00022 - 0.000016 * ul('aero')) * sp;
      vx -= vx * drag * dt; vh -= vh * drag * dt * (bh > 4000 ? 0.4 : 1);
      bx += vx * dt; bh += vh * dt;
      roll += (vx * dt) / BALL_R;
      maxH = Math.max(maxH, bh - groundH(bx));
      if (bh >= MOON_H && !reachedMoon) { reachedMoon = true; finish(true); return; }
      // ground
      const gh = groundH(bx);
      if (bh - BALL_R < gh) {
        bh = gh + BALL_R;
        const slope = (groundH(bx + 2) - groundH(bx - 2)) / 4;
        const nx = -slope, nh = 1, nl = Math.hypot(nx, nh), ux = nx / nl, uh = nh / nl;
        const vn = vx * ux + vh * uh;
        if (vn < 0) {
          const e = Math.min(0.97, 0.32 + 0.045 * ul('bounce') + perk('bounce') * 0.1 + (modOn('bouncy') ? 0.45 : 0));
          vx -= (1 + e) * vn * ux; vh -= (1 + e) * vn * uh;
          if (-vn > 120) {
            // tapped just before landing: a super bounce that keeps going
            const early = throwT - tapT;
            if (early >= 0 && early < SUPER.window && !diving) {
              supers++; chain++;
              const pep = 0.85 ** (supers - 1); // each one in a throw gives a little less, so every throw still ends
              vx = Math.max(vx, 0) * (1 + SUPER.speed * pep) + 60 * pep; vh = Math.max(vh, 0) + SUPER.up * pep;
              seeds += 5 * chain * seedWorth(); sfx.boing(); stillT = 0;
              pops.push({ x: bx, h: bh + 40, s: chain > 1 ? `⭐ SUPER BOUNCE ×${chain}!` : '⭐ SUPER BOUNCE!', life: 1.3 });
              for (let i = 0; i < 14; i++) parts.push({ x: bx, h: gh, vx: (Math.random() - 0.5) * 420, vh: 60 + Math.random() * 260, life: 0.7, c: i % 2 ? '#ffe04a' : '#fff', r: 4 + Math.random() * 4 });
            } else {
              if (early >= SUPER.window && early < 0.7) pops.push({ x: bx, h: bh + 40, s: 'Too early!', life: 0.9 });
              chain = 0;
            }
            tapT = -9;
            bounces++; sfx.bump(); for (let i = 0; i < 5; i++) parts.push({ x: bx, h: gh, vx: (Math.random() - 0.5) * 120, vh: Math.random() * 100, life: 0.5, c: zoneAt(bx).dirt, r: 3 + Math.random() * 3 }); }
        }
        const fric = zoneAt(bx).deco === 'snow' ? 0.12 : 0.55 - 0.035 * ul('bounce');
        vx -= vx * fric * dt; // rolling friction
        vx += -slope * G * 0.6 * dt; // roll downhill
        if (Math.abs(vx) < 25 && Math.abs(vh) < 60) stillT += dt; else stillT = 0;
        if (stillT > 0.6 || (Math.abs(vx) < 4 && throwT > 1)) { finish(); return; }
      }
      // objects
      genMore(bx + 3000);
      const mag = (30 + 22 * ul('magnet')) * (1 + perk('magnet') * 0.4) * (modOn('magnet') ? 4 : 1);
      for (const o of objs) {
        if (o.taken || Math.abs(o.x - bx) > 400) continue;
        if (tough() && (o.kind === 'cactus' || o.kind === 'mud' || o.kind === 'bird')) continue;
        const dx = o.x - bx, dh = o.h - bh;
        switch (o.kind) {
          case 'seed':
            if (dx * dx + dh * dh < mag * mag) { o.taken = true; seeds += seedWorth(); gameEvent('coin'); sfx.seed(); }
            break;
          case 'ring':
            if (Math.abs(dx) < 24 + Math.abs(vx * dt) && Math.abs(dh) < 60) { o.taken = true; vx = vx * 1.18 + 130; vh = Math.max(vh * 0.6, 0) + 190; sfx.boing(); pops.push({ x: o.x, h: o.h + 50, s: 'ZOOM!', life: 0.9 }); }
            break;
          case 'balloon':
            if (Math.abs(dx) < 26 && dh + 30 > -BALL_R && dh + 30 < 50) { o.taken = true; balloons++; vh = Math.max(vh, 0) + 380; vx += 60; sfx.pop(); pops.push({ x: o.x, h: o.h + 30, s: 'POP!', life: 0.8 }); }
            break;
          case 'star':
            if (dx * dx + dh * dh < 40 * 40) { o.taken = true; fuel += 1.2; seeds += 10 * seedWorth(); sfx.buy(); pops.push({ x: o.x, h: o.h, s: '+⛽ +10🌻', life: 1 }); }
            break;
          case 'shroom':
            if (Math.abs(dx) < 34 && bh - o.h < 50 && vh <= 0) { vh = Math.max(Math.abs(vh) * 1.05, 520 + Math.min(900, vx * 0.2)); vx = vx * 1.08 + 40; shrooms++; sfx.boing(); o.ph = 0; pops.push({ x: o.x, h: o.h + 60, s: 'BOING!', life: 0.8 }); }
            break;
          case 'ramp':
            if (Math.abs(dx) < 30 && bh - o.h < 40) { if (!o.taken) { o.taken = true; vx = vx * 1.25 + 160; vh = Math.max(vh, 0) + Math.max(200, vx * 0.35); sfx.boing(); pops.push({ x: o.x, h: o.h + 60, s: 'ZOOM!', life: 0.8 }); } }
            break;
          case 'cactus':
            if (Math.abs(dx) < 18 && bh - o.h < 56) { if (!o.taken) { o.taken = true; vx *= 0.45; vh = Math.max(vh, 0) + 140; sfx.bump(); pops.push({ x: o.x, h: o.h + 70, s: 'OUCH!', life: 0.8 }); } }
            break;
          case 'mud':
            if (Math.abs(dx) < (o.w ?? 60) / 2 && bh - BALL_R - o.h < 4) { vx -= vx * 2.5 * dt; }
            break;
          case 'wind':
            if (Math.abs(dx) < 28 && bh - o.h < 420) { vh += 1500 * dt; }
            break;
          case 'bird':
            if (dx * dx + dh * dh < 34 * 34 && !o.taken) { o.taken = true; vh = Math.min(vh, 0) - 120; vx *= 0.8; sfx.squeak(); pops.push({ x: o.x, h: o.h + 30, s: 'TWEET!', life: 0.8 }); }
            break;
        }
      }
      if (objs.length > 600) objs = objs.filter((o) => o.x > bx - 1500);
      for (const p of parts) { p.life -= dt; p.x += p.vx * dt; p.h += p.vh * dt; }
      parts = parts.filter((p) => p.life > 0);
      for (const p of pops) { p.life -= dt; p.h += 40 * dt; }
      pops = pops.filter((p) => p.life > 0);
    }

    // ---------- drawing
    const sx = (x: number) => (x - camX) * zoom + W * 0.35;
    const sy = (h: number) => H * 0.62 - (h - camH) * zoom;
    function drawWorld(t: number) {
      const z = zoneAt(bx);
      const alt = Math.max(0, camH);
      const space = Math.min(1, alt / 16000);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, mix(z.sky[0], '#05051a', space)); g.addColorStop(1, mix(z.sky[1], '#1a1a4a', space));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // stars high up
      if (space > 0.1) for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,255,255,${space * (0.4 + 0.4 * Math.sin(t * 2 + i))})`; ctx.fillRect(((i * 197.3 - camX * 0.02) % W + W) % W, (i * 89.7) % H, 2, 2); }
      // the Cheese Moon: gets bigger as you get closer
      const mprog = Math.min(1, alt / MOON_H);
      const mr = 30 + mprog * mprog * Math.min(W, H) * 0.5, mx = W * 0.75, my = H * 0.18 + (1 - mprog) * 10 + mprog * mprog * H * 0.12;
      ctx.save(); ctx.shadowColor = '#fff2a0'; ctx.shadowBlur = 30; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.restore();
      ctx.fillStyle = '#f0b830'; for (const [a, b, c] of [[-0.3, -0.2, 0.2], [0.35, 0.25, 0.14], [0.1, -0.45, 0.1], [-0.4, 0.4, 0.12]]) { ctx.beginPath(); ctx.arc(mx + a * mr, my + b * mr, c * mr, 0, 7); ctx.fill(); }
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.stroke();
      // far hills
      ctx.fillStyle = mix(z.top, '#6a8ab8', 0.55);
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let px = 0; px <= W; px += 12) { const wx = camX * 0.2 + (px - W * 0.35) / Math.max(zoom, 0.3) * 0.2; ctx.lineTo(px, H * 0.62 - (Math.sin(wx / 160) * 40 + Math.sin(wx / 70) * 14 + 70 - camH * 0.05) * 1 + Math.max(0, camH) * zoom * 0.08); }
      ctx.lineTo(W, H); ctx.fill();
      // clouds
      for (let i = 0; i < 8; i++) {
        const cx = ((i * 431 - camX * 0.4 * zoom + t * 8) % (W + 300) + W + 300) % (W + 300) - 150;
        const cy = H * 0.15 + (i * 97) % (H * 0.4) + camH * zoom * 0.3 - 0;
        if (cy > -60 && cy < H + 60) cloud(cx, cy, 30 + (i % 3) * 12);
      }
      // ground
      const x0 = camX - (W * 0.35) / zoom - 20, x1 = camX + (W * 0.65) / zoom + 20;
      ctx.beginPath(); ctx.moveTo(sx(x0), H + 10);
      const stepX = 6 / zoom;
      for (let x = x0; x <= x1; x += stepX) ctx.lineTo(sx(x), sy(groundH(x)));
      ctx.lineTo(sx(x1), H + 10); ctx.closePath();
      ctx.fillStyle = zoneAt(camX).dirt; ctx.fill();
      ctx.beginPath();
      for (let x = x0; x <= x1; x += stepX) ctx.lineTo(sx(x), sy(groundH(x)));
      ctx.lineWidth = Math.max(4, 10 * zoom); ctx.strokeStyle = zoneAt(camX).top; ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = INK;
      ctx.beginPath(); for (let x = x0; x <= x1; x += stepX) ctx.lineTo(sx(x), sy(groundH(x)) - Math.max(2, 5 * zoom)); ctx.stroke();
      // distance signs every 100 m and scenery
      for (let x = Math.floor(x0 / 1000) * 1000; x < x1; x += 1000) if (x > 0) {
        const X = sx(x), Y = sy(groundH(x));
        ctx.fillStyle = '#8a5a2a'; ctx.fillRect(X - 2, Y - 40 * zoom, 4, 40 * zoom);
        ctx.fillStyle = '#fff4d0'; ctx.fillRect(X - 22 * zoom, Y - 52 * zoom, 44 * zoom, 18 * zoom); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(X - 22 * zoom, Y - 52 * zoom, 44 * zoom, 18 * zoom);
        ctx.fillStyle = INK; ctx.font = `bold ${Math.max(8, 12 * zoom)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`${x / PX}m`, X, Y - 43 * zoom);
      }
      for (let x = Math.floor(x0 / 230) * 230; x < x1; x += 230) {
        const h = Math.sin(x * 12.9898) * 43758.5453, f = h - Math.floor(h);
        if (f < 0.55 || x < 200) continue;
        deco(zoneAt(x).deco, sx(x + f * 100), sy(groundH(x + f * 100)), zoom * (0.8 + f * 0.5));
      }
      // the slingshot
      { const X = sx(40), Y = sy(groundH(40));
        ctx.lineWidth = 8 * zoom; ctx.strokeStyle = '#8a5a2a'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 50 * zoom); ctx.lineTo(X - 18 * zoom, Y - 90 * zoom); ctx.moveTo(X, Y - 50 * zoom); ctx.lineTo(X + 18 * zoom, Y - 90 * zoom); ctx.stroke();
        if (mode === 'aim' || mode === 'power') { ctx.lineWidth = 3 * zoom; ctx.strokeStyle = '#d83a3a'; ctx.beginPath(); ctx.moveTo(X - 18 * zoom, Y - 90 * zoom); ctx.lineTo(sx(bx), sy(bh)); ctx.lineTo(X + 18 * zoom, Y - 90 * zoom); ctx.stroke(); }
        ctx.lineCap = 'butt'; }
      // objects
      for (const o of objs) {
        if (o.x < x0 - 60 || o.x > x1 + 60) continue;
        const X = sx(o.x), Y = sy(o.h), s = zoom;
        if (o.taken && (o.kind === 'seed' || o.kind === 'ring' || o.kind === 'balloon' || o.kind === 'star')) continue;
        ctx.save(); ctx.translate(X, Y); ctx.scale(s, s);
        switch (o.kind) {
          case 'ring':
            ctx.shadowColor = '#4affd8'; ctx.shadowBlur = 18; ctx.lineWidth = 9; ctx.strokeStyle = `hsl(${(t * 120 + o.ph * 60) % 360},95%,62%)`;
            ctx.beginPath(); ctx.ellipse(0, 0, 20 + Math.sin(t * 5 + o.ph) * 3, 52, 0, 0, 7); ctx.stroke();
            ctx.shadowBlur = 0; ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
            break;
          case 'seed':
            ctx.rotate(Math.sin(t * 3 + o.ph) * 0.3);
            ctx.beginPath(); ctx.ellipse(0, 0, 5, 8, 0, 0, 7); ctx.fillStyle = '#4a3a2a'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
            ctx.strokeStyle = '#f0e8d0'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.stroke();
            break;
          case 'balloon': {
            const bb = Math.sin(t * 2 + o.ph) * 4, col = ['#ff5a5a', '#5ab8ff', '#ffd84a', '#8ae85a', '#d87aff'][Math.floor(o.ph) % 5];
            ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 30 + bb); ctx.quadraticCurveTo(6, 18 + bb, 0, 8 + bb); ctx.stroke();
            ctx.beginPath(); ctx.ellipse(0, -8 + bb + 30, 15, 19, 0, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(-5, -14 + bb + 30, 4, 6, -0.4, 0, 7); ctx.fill();
            break;
          }
          case 'star': {
            ctx.rotate(t * 2); ctx.shadowColor = '#fff'; ctx.shadowBlur = 16;
            ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 8 : 18; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
            ctx.closePath(); ctx.fillStyle = '#ffe04a'; ctx.fill(); ctx.shadowBlur = 0; ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
            break;
          }
          case 'shroom': {
            const sq = Math.max(0, 1 - o.ph * 3) * 0.3; o.ph += 0.016;
            ctx.scale(1 + sq, 1 - sq);
            ctx.fillStyle = '#fff0d8'; ctx.fillRect(-8, -26, 16, 26); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.strokeRect(-8, -26, 16, 26);
            ctx.beginPath(); ctx.ellipse(0, -26, 34, 22, 0, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#ff4a5a'; ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fff'; for (const [a, b, r] of [[-16, -34, 5], [2, -42, 6], [18, -32, 4.5]]) { ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); }
            break;
          }
          case 'ramp':
            ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(28, -34); ctx.lineTo(28, 0); ctx.closePath(); ctx.fillStyle = '#ffb02a'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('»', 8, -8);
            break;
          case 'cactus':
            ctx.fillStyle = '#3aa84a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.roundRect(-8, -56, 16, 56, 8); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.roundRect(-22, -40, 10, 22, 5); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(12, -46, 10, 22, 5); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ff7ab8'; ctx.beginPath(); ctx.arc(0, -57, 4, 0, 7); ctx.fill();
            break;
          case 'mud':
            ctx.beginPath(); ctx.ellipse(0, 0, (o.w ?? 60) / 2, 7, 0, 0, 7); ctx.fillStyle = '#5a3a1a'; ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.ellipse(-8, -2, 8, 2, 0, 0, 7); ctx.fill();
            break;
          case 'wind':
            ctx.fillStyle = '#7a8a9a'; ctx.fillRect(-20, -12, 40, 12); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(-20, -12, 40, 12);
            ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2;
            for (let i = 0; i < 6; i++) { const yy = -20 - ((t * 260 + i * 70) % 400); ctx.beginPath(); ctx.moveTo(-12 + (i % 3) * 12, yy); ctx.quadraticCurveTo(-6 + (i % 3) * 12, yy - 10, -12 + (i % 3) * 12, yy - 20); ctx.stroke(); }
            break;
          case 'bird': {
            if (o.taken) { ctx.globalAlpha = 0.5; }
            const fl = Math.sin(t * 14 + o.ph) * 8;
            ctx.fillStyle = '#5ab8ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, 7); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(-10, -12 - fl); ctx.lineTo(6, -3); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#ffb02a'; ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(-20, 1); ctx.lineTo(-12, 3); ctx.fill();
            ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-7, -3, 1.6, 0, 7); ctx.fill();
            break;
          }
        }
        ctx.restore();
      }
      for (const p of parts) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.h), p.r * Math.max(0.5, zoom), 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      drawFriends(t, sx, sy);
      drawHamster(ctx, sx(bx), sy(bh), Math.max(0.55, zoom), roll, skin(), t, ul('wings'), boosting, gliding, flapping);
      ctx.font = `900 ${Math.round(18 * Math.max(0.7, zoom))}px ui-rounded, sans-serif`; ctx.textAlign = 'center';
      for (const p of pops) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.strokeText(p.s, sx(p.x), sy(p.h)); ctx.fillStyle = '#e0407a'; ctx.fillText(p.s, sx(p.x), sy(p.h)); }
      ctx.globalAlpha = 1;
    }
    function cloud(x: number, y: number, r: number) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.arc(x + r * 0.9, y + r * 0.2, r * 0.75, 0, 7); ctx.arc(x - r * 0.9, y + r * 0.25, r * 0.7, 0, 7); ctx.arc(x + r * 0.3, y - r * 0.5, r * 0.7, 0, 7); ctx.fill();
    }
    function deco(kind: Zone['deco'], X: number, Y: number, s: number) {
      ctx.save(); ctx.translate(X, Y); ctx.scale(s, s); ctx.lineWidth = 2.5; ctx.strokeStyle = INK;
      if (kind === 'tree') {
        ctx.fillStyle = '#8a5a2a'; ctx.fillRect(-5, -40, 10, 40); ctx.strokeRect(-5, -40, 10, 40);
        ctx.fillStyle = '#3aa83a'; ctx.beginPath(); ctx.arc(0, -52, 24, 0, 7); ctx.arc(-16, -40, 15, 0, 7); ctx.arc(16, -40, 15, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(-8, -50, 3, 0, 7); ctx.arc(10, -44, 3, 0, 7); ctx.fill();
      } else if (kind === 'cactus') {
        ctx.fillStyle = '#e0a050'; ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(0, -40); ctx.lineTo(30, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c88a3a'; ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(0, -28); ctx.lineTo(10, -14); ctx.closePath(); ctx.fill();
      } else if (kind === 'snow') {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -14, 14, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -36, 10, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-3, -38, 1.5, 0, 7); ctx.arc(3, -38, 1.5, 0, 7); ctx.fill(); ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(0, -35); ctx.lineTo(8, -34); ctx.lineTo(0, -32); ctx.fill();
        ctx.fillStyle = '#d83a3a'; ctx.fillRect(-9, -28, 18, 4);
      } else if (kind === 'candy') {
        ctx.lineWidth = 7; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -40); ctx.arc(8, -40, 8, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = '#ff3a5a'; ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
        ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.fillStyle = '#8ae8ff'; ctx.beginPath(); ctx.arc(26, -10, 10, 0, 7); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = '#e8d0ff'; ctx.fillRect(-12, -50, 24, 50); ctx.strokeRect(-12, -50, 24, 50);
        ctx.beginPath(); ctx.moveTo(-16, -50); ctx.lineTo(0, -70); ctx.lineTo(16, -50); ctx.closePath(); ctx.fillStyle = '#8a6ad8'; ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(-4, -36, 8, 10);
      }
      ctx.restore();
    }
    function mix(a: string, b: string, k: number) {
      const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k), g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k), bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
      return `rgb(${r},${g},${bl})`;
    }
    function hud() {
      ctx.font = '900 22px ui-rounded, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      const dist = Math.max(0, Math.round((bx - 60) / PX)), alt = Math.max(0, Math.round((bh - groundH(bx)) / PX));
      const line = (s: string, y: number, c = '#fff') => { ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(s, 12, y); ctx.fillStyle = c; ctx.fillText(s, 12, y); };
      line(`📏 ${dist.toLocaleString()} m`, 34);
      line(`⬆️ ${alt.toLocaleString()} m`, 62);
      line(`🌻 ${seeds}`, 90, '#ffe04a');
      ctx.font = 'bold 15px ui-rounded, sans-serif';
      line(`${zoneAt(bx).name}`, 120, '#fff');
      if (ul('fuel') > 0) {
        const max = 1 + 0.75 * ul('fuel');
        ctx.fillStyle = INK; ctx.fillRect(10, 146, 124, 18); ctx.fillStyle = '#ffb02a'; ctx.fillRect(12, 148, 120 * Math.min(1, fuel / max), 14);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('⛽ ROCKET (hold)', 16, 149);
      }
      // about to land: a ring closes in on the hamster, and turns gold when it's time to tap
      const gap = bh - groundH(bx) - 14, landIn = vh < -120 && gap > 0 ? gap / -vh : 9;
      if (landIn < 0.9 && !diving) {
        const now = landIn < SUPER.window;
        ctx.lineWidth = now ? 7 : 4; ctx.strokeStyle = now ? '#ffe04a' : 'rgba(255,255,255,.75)';
        ctx.beginPath(); ctx.arc(sx(bx), sy(bh), 26 + landIn * 90, 0, Math.PI * 2); ctx.stroke();
        if (supers < 3) { ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = INK; const s = now ? 'TAP!' : 'Tap as you land…'; ctx.strokeText(s, sx(bx), sy(bh) - 70); ctx.fillStyle = now ? '#ffe04a' : '#fff'; ctx.fillText(s, sx(bx), sy(bh) - 70); ctx.textAlign = 'left'; }
      }
      // a little arrow pointing at the moon
      if (bh > 2000) {
        const pr = Math.min(1, bh / MOON_H);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(W - 30, 116, 14, H - 200);
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(W - 28, 116 + (H - 200) * (1 - pr), 10, (H - 200) * pr);
        ctx.font = '20px serif'; ctx.fillText('🌕', W - 36, 86);
      }
    }
    function drawAim(t: number) {
      const X = sx(bx), Y = sy(bh);
      if (mode === 'aim') {
        aimT += 0;
        angle = 0.75 + Math.sin(t * 2.2) * 0.6;
      }
      ctx.save(); ctx.translate(X, Y); ctx.rotate(-angle);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(26, -6); ctx.lineTo(80, -6); ctx.lineTo(80, -14); ctx.lineTo(100, 0); ctx.lineTo(80, 14); ctx.lineTo(80, 6); ctx.lineTo(26, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      if (mode === 'power') {
        power = 0.5 + Math.sin(t * 3.4) * 0.5;
        const bw = 200;
        ctx.fillStyle = INK; ctx.fillRect(W / 2 - bw / 2 - 4, H - 70, bw + 8, 30);
        const g = ctx.createLinearGradient(W / 2 - bw / 2, 0, W / 2 + bw / 2, 0); g.addColorStop(0, '#6ad84a'); g.addColorStop(0.6, '#ffd84a'); g.addColorStop(1, '#ff4a4a');
        ctx.fillStyle = g; ctx.fillRect(W / 2 - bw / 2, H - 66, bw * power, 22);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('POWER', W / 2, H - 55);
      }
      ctx.font = '900 22px ui-rounded, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const msg = mode === 'aim' ? 'Tap or press Space to pick the angle' : 'Tap again for power!';
      ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText(msg, W / 2, H - 100); ctx.fillStyle = '#fff'; ctx.fillText(msg, W / 2, H - 100);
    }

    // ---------- loop
    let raf = 0, lastT = 0, acc = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - lastT) / 1000 || 0);
      lastT = now;
      const t = now / 1000;
      if (toastT > 0) { toastT -= dt; if (toastT < 0.4) toastEl.style.opacity = '0'; if (toastT <= 0) toastEl.hidden = true; }
      if (mode === 'fly') { acc += dt; while (acc > 1 / 120 && mode === 'fly') { step(1 / 120); acc -= 1 / 120; } }
      if (mode === 'fly' || mode === 'aim' || mode === 'power') {
        if (mode === 'fly') { meetFriends(); friends.score(Math.max(0, Math.round((bx - 60) / PX))); }
        friends.share({ x: Math.round(bx), h: Math.round(bh), r: +roll.toFixed(2), s: save.skin, m: mode });
      }
      // camera
      const above = bh - groundH(bx);
      const tz = Math.max(0.28, Math.min(1.45, (H * 0.45) / Math.max(1, above + 120)));
      zoom += (tz - zoom) * Math.min(1, dt * 3);
      camX += (bx - camX) * Math.min(1, dt * 8);
      const targetH = Math.max(groundH(bx) + 80 / zoom * 0, bh - 120 / zoom);
      camH += (Math.max(0, targetH) - camH) * Math.min(1, dt * 6);
      if (mode === 'shop' && !ov.classList.contains('show')) shop();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = 'round';
      drawWorld(t);
      if (mode === 'fly' || mode === 'aim' || mode === 'power') hud();
      const showFlap = mode === 'fly' && ul('wings') > 0;
      if (flapBtn.hidden === showFlap) flapBtn.hidden = !showFlap;
      if (!showFlap) flapHeld = false;
      flapBtn.classList.toggle('on', flapping);
      if (mode === 'aim' || mode === 'power') drawAim(t);
      skinCanvases.forEach((c) => { const pc = c.getContext('2d')!; pc.clearRect(0, 0, 140, 140); drawHamster(pc, 70, 72, 2.6, t, SKINS.find((s) => s.id === c.dataset.sk)!, t, 0, false, false); });
    };

    const press = () => {
      if (mode === 'aim') { mode = 'power'; }
      else if (mode === 'power') launch();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.type === 'keyup') { keys.delete(e.code); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!keys.has(e.code) && (e.code === 'Space' || e.code === 'Enter')) {
        if (mode === 'aim' || mode === 'power') press();
        else if (mode === 'done' || mode === 'shop') { if (e.code === 'Enter' || mode === 'done') newThrow(); }
      }
      if (mode === 'fly' && e.code === 'Space' && !e.repeat) airTap();
      keys.add(e.code);
      if (e.code === 'KeyW' && !e.repeat && mode === 'fly') { finish(); return; }
      if (e.code === 'Escape' && (mode === 'fly' || mode === 'aim' || mode === 'power')) { if (mode === 'fly') finish(); else shop(); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    const onBlur = () => { keys.clear(); held = false; flapHeld = false; };
    window.addEventListener('blur', onBlur);
    cv.addEventListener('pointerdown', (e) => { if (mode === 'aim' || mode === 'power') press(); else if (mode === 'fly') { airTap(); held = true; cv.setPointerCapture(e.pointerId); } });
    const up = () => { held = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    flapBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); flapHeld = true; flapBtn.setPointerCapture(e.pointerId); });
    const flapUp = () => { flapHeld = false; };
    flapBtn.addEventListener('pointerup', flapUp); flapBtn.addEventListener('pointercancel', flapUp);
    flapBtn.addEventListener('contextmenu', (e) => e.preventDefault());

    wrap.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const tb = el.closest<HTMLElement>('[data-tab]');
      if (tb) { tab = tb.dataset.tab as typeof tab; shop(); return; }
      const u = el.closest<HTMLElement>('[data-up]');
      if (u) {
        const d = UPGRADES.find((x) => x.id === u.dataset.up)!, l = ul(d.id), c = ucost(d.base, l);
        if (l >= U_MAX) return;
        if (d.id === 'thrust' && ul('fuel') === 0) { toast('Buy Rocket Fuel first!'); return; }
        if (save.coins < c) { toast(`You need 🌻 ${(c - save.coins).toLocaleString()} more seeds.`); return; }
        save.coins -= c; save.up[d.id] = l + 1; sfx.buy(); persist(); recordStat(GAME_ID, 'Upgrades bought'); shop();
        if (d.id === 'fuel' && l === 0) toast('🚀 Rocket! Hold Space (or hold your finger down) while flying.');
        if (d.id === 'wings' && l === 0) toast('🪽 Wings open by themselves when you fall. Hold ↓ to dive. Hold 🪽 Flap (or ←) to stop and slow down.');
        return;
      }
      const sk = el.closest<HTMLElement>('[data-skin]');
      if (sk) {
        const s = SKINS.find((x) => x.id === sk.dataset.skin)!;
        if (save.skins.includes(s.id)) save.skin = s.id;
        else if (s.needMoon) { toast('🌕 Reach the Cheese Moon to get this one!'); return; }
        else if (save.coins >= s.cost) { save.coins -= s.cost; save.skins.push(s.id); save.skin = s.id; sfx.buy(); }
        else { toast(`You need 🌻 ${(s.cost - save.coins).toLocaleString()} more seeds.`); return; }
        persist(); shop(); return;
      }
      const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
      if (a === 'go') newThrow();
      else if (a === 'shop') shop();
      else if (a === 'mute') { save.muted = !save.muted; muteBtn.textContent = save.muted ? '🔇' : '🔊'; if (save.muted) sfx.rocket(false); persist(); }
    });
    const onSave = () => persist();
    window.addEventListener('pagehide', onSave);
    window.addEventListener('games:save', onSave);

    bx = 60; bh = groundH(60) + 70; camX = bx; camH = 0;
    gen = rng(friends.on ? friends.seed() : save.day * 7919 + 13); genMore(3000);
    shop();
    raf = requestAnimationFrame(frame);
    if (import.meta.env.DEV) (window as unknown as { __hh?: unknown }).__hh = { save, newThrow, launch, get state() { return { mode, bx, bh, vx, vh, lastEarn }; } };
    void onExit;

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onSave);
      window.removeEventListener('games:save', onSave);
      persist();
      sfx.close();
    };
  },
};

export default game;
