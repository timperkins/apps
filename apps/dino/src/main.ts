import './style.css';
import {
  COIN_SVG,
  HELPER_LOOK,
  LOGO_SVG,
  MEAT_SVG,
  MORPH_LOOKS,
  drawCoin,
  drawDino,
  drawHuman,
  drawMeat,
  randomHuman,
  type HumanLook,
} from './art';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

// ---------------------------------------------------------------------------
// Rules, straight from the paper design.
// ---------------------------------------------------------------------------
export const RULES = {
  baseHealth: 50, // "You have 50 health."
  humanDamage: 5, // "Each human does 5 damage."
  humanHealth: 10, // "The humans have 10 health."
  meatPerHuman: 3, // "A human drops three meat."
  bagSize: 10, // "You can hold 10 meat."
  coinsPerMeat: 2, // "Sell one meat for two coins."
  areaCost: 200, // "Spend 200 coins on a bigger area."
  helperCost: 5, // "Spend 5 coins to get a T-rex that will fight and bring you meat."
  helperBag: 5, // "The T-rex you buy can hold 5 meat."
  morphCost: 500, // "Buy a morph for five hundred coins."
  morphHealth: 50, // "It makes it so you have 50 more health."
  /** Damage with 0, 1, 2 and 3 morphs. 5 without, 10 with; the third adds the big roar instead. */
  damage: [5, 10, 15, 15],
  maxMorphs: 3,
  maxAreas: 4,
  maxHelpers: 8,
} as const;

const AREA_SIZES = [800, 1100, 1400, 1700]; // half-width of the world for each area level
const BASE_RADII = [150, 170, 190, 210];
const MAX_HUMANS = [6, 10, 14, 18];
const ROAR_RADIUS = 190;

// ---------------------------------------------------------------------------
// Types and state.
// ---------------------------------------------------------------------------
interface Vec {
  x: number;
  y: number;
}
interface Dino extends Vec {
  hp: number;
  face: 1 | -1;
  walk: number;
  biteT: number;
  hurtT: number;
  atkCd: number;
}
interface Player extends Dino {
  dead: number; // > 0 while waiting to respawn
}
interface Helper extends Dino {
  meat: number;
  state: 'hunt' | 'return' | 'rest';
  rest: number;
  wander: Vec;
}
interface Human extends Vec {
  hp: number;
  look: HumanLook;
  face: 1 | -1;
  walk: number;
  atkCd: number;
  swing: number;
  hurtT: number;
  wander: Vec;
  wanderT: number;
}
interface Meat extends Vec {
  vx: number;
  vy: number;
  age: number;
}
interface Fx {
  kind: 'poof' | 'ring' | 'text';
  x: number;
  y: number;
  t: number;
  life: number;
  text?: string;
  color?: string;
}

interface Save {
  coins: number;
  meat: number;
  morph: number;
  area: number;
  helpers: number;
}

const SAVE_KEY = 'dino.save.v1';

function loadSave(): Save {
  const fresh: Save = { coins: 0, meat: 0, morph: 0, area: 0, helpers: 0 };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const s = JSON.parse(raw) as Partial<Save>;
    const num = (v: unknown, max: number) => (typeof v === 'number' && v >= 0 ? Math.min(Math.floor(v), max) : 0);
    return {
      coins: num(s.coins, 1e9),
      meat: num(s.meat, RULES.bagSize),
      morph: num(s.morph, RULES.maxMorphs),
      area: num(s.area, RULES.maxAreas - 1),
      helpers: num(s.helpers, RULES.maxHelpers),
    };
  } catch {
    return fresh;
  }
}

const save = loadSave();
let coins = save.coins;
let meat = save.meat;
let morph = save.morph;
let area = save.area;

const BASE: Vec = { x: 0, y: 0 };
const maxHp = () => RULES.baseHealth + morph * RULES.morphHealth;
const worldHalf = () => AREA_SIZES[area];
const baseR = () => BASE_RADII[area];
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const inBase = (p: Vec) => dist(p, BASE) < baseR();

const player: Player = { x: 0, y: 30, hp: maxHp(), face: 1, walk: 0, biteT: 0, hurtT: 0, atkCd: 0, dead: 0 };
let humans: Human[] = [];
let meats: Meat[] = [];
let helpers: Helper[] = [];
let fx: Fx[] = [];
let spawnT = 1;
let saveT = 0;
let fullWarnT = 0;
let time = 0;
let running = false;

function newHelper(): Helper {
  const a = Math.random() * Math.PI * 2;
  return {
    x: BASE.x + Math.cos(a) * 50,
    y: BASE.y + Math.sin(a) * 50,
    hp: 30,
    face: 1,
    walk: 0,
    biteT: 0,
    hurtT: 0,
    atkCd: 0,
    meat: 0,
    state: 'hunt',
    rest: 0,
    wander: { x: 0, y: 0 },
  };
}
for (let i = 0; i < save.helpers; i++) helpers.push(newHelper());

function writeSave(): void {
  const s: Save = { coins, meat, morph, area, helpers: helpers.length };
  localStorage.setItem(SAVE_KEY, JSON.stringify(s));
}

// ---------------------------------------------------------------------------
// Page.
// ---------------------------------------------------------------------------
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <canvas id="cv"></canvas>
  <div id="hud" hidden>
    <div class="pill hp"><span class="heart">❤</span><div class="bar"><i></i></div><b id="hpText"></b></div>
    <div class="pill">${MEAT_SVG}<b id="meatText"></b></div>
    <div class="pill">${COIN_SVG}<b id="coinText"></b></div>
    <button id="mute" class="pill btn" aria-label="Sound"></button>
  </div>
  <div id="toast" hidden></div>
  <button id="shopBtn" class="bigbtn shop" hidden>🛒 Shop</button>
  <button id="sellBtn" class="bigbtn sell" hidden></button>
  <button id="atkBtn" class="bigbtn atk" hidden aria-label="Bite">CHOMP</button>
  <p id="help" hidden></p>
  <section id="title" class="screen">
    ${LOGO_SVG}
    <p class="lead">You are a T-rex. The humans are coming!</p>
    <ul class="how">
      <li>Chomp humans to get ${MEAT_SVG}</li>
      <li>Sell meat at your base for ${COIN_SVG}</li>
      <li>Buy helper T-rexes, a bigger area and morphs</li>
      <li>Your base is safe. You heal there.</li>
    </ul>
    <button id="play" class="primary">Play</button>
    <p class="fine" id="controls"></p>
    <button id="reset" class="ghost small" hidden>Start over</button>
  </section>
  <section id="shop" class="screen" hidden>
    <h2>Base Shop</h2>
    <p class="wallet">${MEAT_SVG}<b id="shopMeat"></b> ${COIN_SVG}<b id="shopCoins"></b></p>
    <div id="items"></div>
    <button id="closeShop" class="primary">Back to the hunt</button>
  </section>
`;

const cv = document.querySelector<HTMLCanvasElement>('#cv')!;
const ctx = cv.getContext('2d')!;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hud = $('hud');
const shopBtn = $<HTMLButtonElement>('shopBtn');
const sellBtn = $<HTMLButtonElement>('sellBtn');
const atkBtn = $<HTMLButtonElement>('atkBtn');
const shopEl = $('shop');
const titleEl = $('title');
const toastEl = $('toast');
const helpEl = $('help');

const touchFirst = matchMedia('(pointer: coarse)').matches;
$('controls').textContent = touchFirst
  ? 'Drag anywhere to walk. Tap CHOMP to bite.'
  : 'Move with arrow keys or WASD. Space to chomp. B for the shop at your base.';
if (coins || meat || morph || area || helpers.length) {
  $('play').textContent = 'Keep playing';
  $('reset').hidden = false;
}

let W = 0;
let H = 0;
let scale = 1;
function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cv.style.width = `${W}px`;
  cv.style.height = `${H}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scale = Math.max(0.55, Math.min(1.4, Math.min(W, H) / 620));
}
window.addEventListener('resize', resize);
resize();

let toastTimer = 0;
function toast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 2200);
}

function updateMute(): void {
  $('mute').textContent = isMuted() ? '🔇' : '🔊';
}
updateMute();
$('mute').addEventListener('click', () => {
  setMuted(!isMuted());
  updateMute();
});

// ---------------------------------------------------------------------------
// Input: keyboard, a drag-anywhere joystick for touch, and the CHOMP button.
// ---------------------------------------------------------------------------
const keys = new Set<string>();
let attackHeld = false;
let joy: { id: number; sx: number; sy: number; x: number; y: number } | null = null;

window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === ' ' || k === 'j' || k === 'enter') {
    attackHeld = true;
    if (running && shopEl.hidden) playerAttack();
  }
  if (k === 'b' || k === 'e') {
    if (!shopEl.hidden) closeShop();
    else if (running && inBase(player)) openShop();
  }
  if (k === 'escape' && !shopEl.hidden) closeShop();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ' || k === 'j' || k === 'enter') attackHeld = false;
});
window.addEventListener('blur', () => {
  keys.clear();
  attackHeld = false;
  joy = null;
});

cv.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (!running) return;
  if (e.pointerType === 'mouse') {
    attackHeld = true;
    playerAttack();
    return;
  }
  if (joy) return;
  joy = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', (e) => {
  if (joy && e.pointerId === joy.id) {
    joy.x = e.clientX;
    joy.y = e.clientY;
  }
});
const endJoy = (e: PointerEvent) => {
  if (e.pointerType === 'mouse') attackHeld = false;
  if (joy && e.pointerId === joy.id) joy = null;
};
cv.addEventListener('pointerup', endJoy);
cv.addEventListener('pointercancel', endJoy);

atkBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  unlockAudio();
  attackHeld = true;
  if (running) playerAttack(); // a quick tap can end before the next frame
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
  atkBtn.addEventListener(ev, () => (attackHeld = false));
}
document.addEventListener('contextmenu', (e) => e.preventDefault());

function moveInput(): Vec {
  let x = 0;
  let y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  if (joy) {
    const dx = joy.x - joy.sx;
    const dy = joy.y - joy.sy;
    const len = Math.hypot(dx, dy);
    if (len > 8) {
      const k = Math.min(1, len / 60);
      x += (dx / len) * k;
      y += (dy / len) * k;
    }
  }
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

// ---------------------------------------------------------------------------
// Game logic.
// ---------------------------------------------------------------------------
function addText(x: number, y: number, text: string, color = '#fff'): void {
  fx.push({ kind: 'text', x, y, t: 0, life: 1.1, text, color });
}

function spawnHuman(): void {
  const half = worldHalf();
  for (let tries = 0; tries < 30; tries++) {
    const p = { x: (Math.random() * 2 - 1) * (half - 40), y: (Math.random() * 2 - 1) * (half - 40) };
    if (dist(p, player) < 520 || dist(p, BASE) < baseR() + 220) continue;
    humans.push({
      ...p,
      hp: RULES.humanHealth,
      look: randomHuman(),
      face: 1,
      walk: 0,
      atkCd: 1,
      swing: 0,
      hurtT: 0,
      wander: { ...p },
      wanderT: 0,
    });
    return;
  }
}

function hitHuman(h: Human, dmg: number, byPlayer: boolean): void {
  h.hp -= dmg;
  h.hurtT = 0.15;
  addText(h.x, h.y - 70, `-${dmg}`, '#ffe066');
  if (h.hp <= 0) {
    fx.push({ kind: 'poof', x: h.x, y: h.y - 25, t: 0, life: 0.5 });
    if (byPlayer) sfx.poof();
    for (let i = 0; i < RULES.meatPerHuman; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 80;
      meats.push({ x: h.x, y: h.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0 });
    }
  }
}

function playerAttack(): void {
  if (player.atkCd > 0 || player.dead) return;
  const dmg = RULES.damage[morph];
  if (morph >= 3) {
    // Third morph: a big roar that hits every human close by.
    player.atkCd = 0.65;
    player.biteT = 0.45;
    fx.push({ kind: 'ring', x: player.x, y: player.y - 30, t: 0, life: 0.45 });
    sfx.roar();
    for (const h of humans) if (dist(h, player) < ROAR_RADIUS) hitHuman(h, dmg, true);
    return;
  }
  player.atkCd = 0.4;
  player.biteT = 0.25;
  const reach = 85 + morph * 8;
  let best: Human | null = null;
  let bestD = reach;
  for (const h of humans) {
    const d = dist(h, player);
    if (d < bestD) {
      best = h;
      bestD = d;
    }
  }
  if (best) {
    player.face = best.x >= player.x ? 1 : -1;
    hitHuman(best, dmg, true);
    sfx.chomp();
  } else {
    sfx.chomp();
  }
}

function hurtPlayer(dmg: number): void {
  if (player.dead || inBase(player)) return;
  player.hp -= dmg;
  player.hurtT = 0.2;
  sfx.hurt();
  addText(player.x, player.y - 90, `-${dmg}`, '#ff6b6b');
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = 2;
    fx.push({ kind: 'poof', x: player.x, y: player.y - 30, t: 0, life: 0.7 });
    toast('Oh no! Back to your base...');
  }
}

function moveToward(e: Vec, target: Vec, speed: number, dt: number, stopAt = 0): boolean {
  const dx = target.x - e.x;
  const dy = target.y - e.y;
  const d = Math.hypot(dx, dy);
  if (d <= stopAt || d < 1) return false;
  const step = Math.min(d - stopAt, speed * dt);
  e.x += (dx / d) * step;
  e.y += (dy / d) * step;
  return true;
}

function clampWorld(e: Vec): void {
  const half = worldHalf() - 20;
  e.x = Math.max(-half, Math.min(half, e.x));
  e.y = Math.max(-half, Math.min(half, e.y));
}

function updatePlayer(dt: number): void {
  if (player.dead > 0) {
    player.dead -= dt;
    if (player.dead <= 0) {
      player.dead = 0;
      player.x = BASE.x;
      player.y = BASE.y + 30;
      player.hp = maxHp();
    }
    return;
  }
  const mv = moveInput();
  const speed = 210 + morph * 12;
  player.x += mv.x * speed * dt;
  player.y += mv.y * speed * dt;
  clampWorld(player);
  if (mv.x) player.face = mv.x > 0 ? 1 : -1;
  player.walk = mv.x || mv.y ? player.walk + dt : 0;
  player.atkCd -= dt;
  player.biteT -= dt;
  player.hurtT -= dt;
  if (attackHeld) playerAttack();

  // Heal in the base.
  if (inBase(player) && player.hp < maxHp()) {
    player.hp = Math.min(maxHp(), player.hp + 15 * dt);
  }

  // Pick up meat.
  for (const m of meats) {
    if (m.age < 0.3 || dist(m, player) > 50) continue;
    if (meat >= RULES.bagSize) {
      if (fullWarnT <= 0) {
        toast('Your bag is full! Sell meat at your base.');
        fullWarnT = 4;
      }
      break;
    }
    meat++;
    m.age = -1; // mark taken
    sfx.pickup();
    addText(player.x, player.y - 95, '+1 🍖');
  }
}

function updateHumans(dt: number): void {
  const targets: Dino[] = [];
  if (!player.dead && !inBase(player)) targets.push(player);
  for (const hp of helpers) if (hp.state !== 'rest' && !inBase(hp)) targets.push(hp);

  for (const h of humans) {
    h.atkCd -= dt;
    h.hurtT -= dt;
    h.swing = Math.max(0, h.swing - dt * 4);
    let target: Dino | null = null;
    let td = 650;
    for (const t of targets) {
      const d = dist(t, h);
      if (d < td) {
        target = t;
        td = d;
      }
    }
    const speed = 95 + area * 4;
    let moved: boolean;
    if (target) {
      moved = moveToward(h, target, speed, dt, 40);
      h.face = target.x >= h.x ? 1 : -1;
      if (td < 52 && h.atkCd <= 0) {
        h.atkCd = 1.1;
        h.swing = 1;
        if (target === player) hurtPlayer(RULES.humanDamage);
        else hurtHelper(target as Helper, RULES.humanDamage);
      }
    } else {
      h.wanderT -= dt;
      if (h.wanderT <= 0) {
        const half = worldHalf() - 60;
        h.wander = { x: (Math.random() * 2 - 1) * half, y: (Math.random() * 2 - 1) * half };
        // When the T-rex hides in its base, humans prowl around outside it.
        if (!player.dead && inBase(player) && Math.random() < 0.6) {
          const a = Math.random() * Math.PI * 2;
          const r = baseR() + 50 + Math.random() * 120;
          h.wander = { x: BASE.x + Math.cos(a) * r, y: BASE.y + Math.sin(a) * r };
        }
        h.wanderT = 3 + Math.random() * 4;
      }
      moved = moveToward(h, h.wander, speed * 0.55, dt, 5);
      if (moved) h.face = h.wander.x >= h.x ? 1 : -1;
    }
    h.walk = moved ? h.walk + dt : 0;
    // Humans can't get into the base.
    const d = dist(h, BASE);
    const keepOut = baseR() + 18;
    if (d < keepOut) {
      const a = d > 0.1 ? Math.atan2(h.y - BASE.y, h.x - BASE.x) : Math.random() * Math.PI * 2;
      h.x = BASE.x + Math.cos(a) * keepOut;
      h.y = BASE.y + Math.sin(a) * keepOut;
    }
    clampWorld(h);
  }
  // Keep humans from stacking on top of each other.
  for (let i = 0; i < humans.length; i++) {
    for (let j = i + 1; j < humans.length; j++) {
      const a = humans[i];
      const b = humans[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 34) {
        const push = (34 - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }
  humans = humans.filter((h) => h.hp > 0);
}

function hurtHelper(h: Helper, dmg: number): void {
  h.hp -= dmg;
  h.hurtT = 0.2;
  if (h.hp <= 0) {
    fx.push({ kind: 'poof', x: h.x, y: h.y - 25, t: 0, life: 0.5 });
    h.state = 'rest';
    h.rest = 5;
    h.x = BASE.x + (Math.random() - 0.5) * 80;
    h.y = BASE.y + (Math.random() - 0.5) * 80;
  }
}

function updateHelpers(dt: number): void {
  for (const h of helpers) {
    h.atkCd -= dt;
    h.biteT -= dt;
    h.hurtT -= dt;
    let moved = false;
    if (h.state === 'rest') {
      h.rest -= dt;
      h.hp = Math.min(30, h.hp + 10 * dt);
      if (h.rest <= 0) {
        h.state = 'hunt';
        h.hp = 30;
      }
    } else if (h.state === 'return') {
      moved = moveToward(h, BASE, 190, dt, baseR() * 0.4);
      if (!moved) {
        // "Then comes to your base and gives it to you."
        const give = Math.min(h.meat, RULES.bagSize - meat);
        if (give > 0) {
          meat += give;
          h.meat -= give;
          addText(h.x, h.y - 70, `+${give} 🍖`, '#ffe066');
          sfx.pickup();
        }
        if (h.meat === 0) h.state = 'hunt';
      }
    } else {
      if (h.meat >= RULES.helperBag) {
        h.state = 'return';
      } else {
        // Grab meat close by, otherwise go after the nearest human.
        let goal: Vec | null = null;
        let gd = 320;
        for (const m of meats) {
          const d = dist(m, h);
          if (m.age > 0.3 && d < gd) {
            goal = m;
            gd = d;
          }
        }
        if (goal) {
          moved = moveToward(h, goal, 190, dt);
          if (gd < 30) {
            (goal as Meat).age = -1;
            h.meat++;
          }
        } else {
          let prey: Human | null = null;
          let pd = 1e9;
          for (const hu of humans) {
            const d = dist(hu, h);
            if (d < pd) {
              prey = hu;
              pd = d;
            }
          }
          if (prey && pd < 900) {
            moved = moveToward(h, prey, 180, dt, 45);
            h.face = prey.x >= h.x ? 1 : -1;
            if (pd < 60 && h.atkCd <= 0) {
              h.atkCd = 0.8;
              h.biteT = 0.25;
              hitHuman(prey, 5, false);
            }
          } else {
            if (dist(h, h.wander) < 20 || Math.random() < 0.005) {
              h.wander = { x: player.x + (Math.random() - 0.5) * 300, y: player.y + (Math.random() - 0.5) * 300 };
            }
            moved = moveToward(h, h.wander, 120, dt, 10);
          }
        }
      }
      if (moved && h.state !== 'hunt') h.face = BASE.x >= h.x ? 1 : -1;
    }
    if (h.state === 'return' && moved) h.face = BASE.x >= h.x ? 1 : -1;
    h.walk = moved ? h.walk + dt : 0;
    clampWorld(h);
  }
  // Spread helpers apart a bit.
  for (let i = 0; i < helpers.length; i++) {
    for (let j = i + 1; j < helpers.length; j++) {
      const a = helpers[i];
      const b = helpers[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 40) {
        const push = (40 - d) / 4;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }
}

function updateMeat(dt: number): void {
  for (const m of meats) {
    if (m.age < 0) continue;
    m.age += dt;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.vx *= Math.pow(0.02, dt);
    m.vy *= Math.pow(0.02, dt);
    clampWorld(m);
  }
  // Meat lying around for a long time disappears, so the field doesn't fill up.
  meats = meats.filter((m) => m.age >= 0 && m.age < 60);
}

function update(dt: number): void {
  time += dt;
  updatePlayer(dt);
  updateHelpers(dt);
  updateHumans(dt);
  updateMeat(dt);
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = 1.4;
    if (humans.length < MAX_HUMANS[area]) spawnHuman();
  }
  for (const f of fx) f.t += dt;
  fx = fx.filter((f) => f.t < f.life);
  fullWarnT -= dt;
  saveT -= dt;
  if (saveT <= 0) {
    saveT = 3;
    writeSave();
  }
}

// ---------------------------------------------------------------------------
// Shop.
// ---------------------------------------------------------------------------
interface Item {
  id: string;
  title: string;
  desc: string;
  cost: number;
  done?: string;
  buy: () => void;
}

function items(): Item[] {
  const list: Item[] = [];
  list.push({
    id: 'helper',
    title: `Helper T-rex (${helpers.length}/${RULES.maxHelpers})`,
    desc: `Fights humans and brings you meat. Holds ${RULES.helperBag} meat, then walks back to your base to give it to you.`,
    cost: RULES.helperCost,
    done: helpers.length >= RULES.maxHelpers ? 'You have all the helpers!' : undefined,
    buy: () => helpers.push(newHelper()),
  });
  list.push({
    id: 'area',
    title: `Bigger area (${area + 1}/${RULES.maxAreas})`,
    desc: 'Makes the world and your base bigger. More humans come, so there is more meat.',
    cost: RULES.areaCost,
    done: area >= RULES.maxAreas - 1 ? 'Biggest area unlocked!' : undefined,
    buy: () => area++,
  });
  const next = morph + 1;
  list.push({
    id: 'morph',
    title: morph >= RULES.maxMorphs ? 'Morphs' : `Morph ${next}`,
    desc:
      next === 3
        ? `+${RULES.morphHealth} health, and your chomp becomes a big ROAR that hits every human close by.`
        : `+${RULES.morphHealth} health and you do ${RULES.damage[next] ?? 15} damage (now ${RULES.damage[morph]}).`,
    cost: RULES.morphCost,
    done: morph >= RULES.maxMorphs ? 'You are the ultimate T-rex!' : undefined,
    buy: () => {
      morph++;
      player.hp = maxHp();
      fx.push({ kind: 'ring', x: player.x, y: player.y - 30, t: 0, life: 0.6 });
      sfx.roar();
    },
  });
  return list;
}

function renderShop(): void {
  $('shopMeat').textContent = `${meat}/${RULES.bagSize}`;
  $('shopCoins').textContent = String(coins);
  const box = $('items');
  box.innerHTML = '';
  // Selling first, since that's how you get coins.
  const sell = document.createElement('div');
  sell.className = 'item';
  sell.innerHTML = `<div><h3>Sell meat</h3><p>1 ${MEAT_SVG} = ${RULES.coinsPerMeat} ${COIN_SVG}</p></div>`;
  const sb = document.createElement('button');
  sb.className = 'buy';
  sb.disabled = meat === 0;
  sb.innerHTML = meat ? `Sell ${meat} for ${meat * RULES.coinsPerMeat} ${COIN_SVG}` : 'No meat';
  sb.addEventListener('click', () => {
    sellMeat();
    renderShop();
  });
  sell.appendChild(sb);
  box.appendChild(sell);

  for (const it of items()) {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<div><h3></h3><p></p></div>`;
    el.querySelector('h3')!.textContent = it.title;
    el.querySelector('p')!.textContent = it.done ?? it.desc;
    const b = document.createElement('button');
    b.className = 'buy';
    b.dataset.id = it.id;
    if (it.done) {
      b.disabled = true;
      b.textContent = '✓';
    } else {
      b.innerHTML = `${it.cost} ${COIN_SVG}`;
      b.disabled = coins < it.cost;
      b.addEventListener('click', () => {
        if (coins < it.cost) return sfx.nope();
        coins -= it.cost;
        it.buy();
        sfx.buy();
        writeSave();
        renderShop();
      });
    }
    el.appendChild(b);
    box.appendChild(el);
  }
}

function sellMeat(): void {
  if (!meat) return;
  const got = meat * RULES.coinsPerMeat;
  coins += got;
  addText(player.x, player.y - 100, `+${got}`, '#ffd23c');
  meat = 0;
  sfx.coin();
  writeSave();
}

function openShop(): void {
  renderShop();
  shopEl.hidden = false;
}
function closeShop(): void {
  shopEl.hidden = true;
}
shopBtn.addEventListener('click', openShop);
sellBtn.addEventListener('click', sellMeat);
$('closeShop').addEventListener('click', closeShop);

// ---------------------------------------------------------------------------
// Drawing.
// ---------------------------------------------------------------------------
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function drawGround(cam: Vec): void {
  const half = worldHalf();
  // Outside the area: darker jungle.
  ctx.fillStyle = '#3e7a35';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = '#7cc95a';
  ctx.fillRect(-half, -half, half * 2, half * 2);

  // Grass tufts, flowers and rocks on a fixed grid, only the ones on screen.
  const g = 90;
  const vw = W / scale / 2 + g;
  const vh = H / scale / 2 + g;
  const x0 = Math.floor((cam.x - vw) / g);
  const x1 = Math.ceil((cam.x + vw) / g);
  const y0 = Math.floor((cam.y - vh) / g);
  const y1 = Math.ceil((cam.y + vh) / g);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const r = hash(gx, gy);
      const x = gx * g + hash(gy, gx) * g;
      const y = gy * g + hash(gx + 7, gy) * g;
      const inside = Math.abs(x) < half && Math.abs(y) < half;
      if (!inside) {
        if (r < 0.5) drawTree(x, y, 0.8 + r);
        continue;
      }
      if (Math.hypot(x, y) < baseR() + 30) continue;
      if (r < 0.35) {
        ctx.strokeStyle = '#5aa83f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x - 8, y - 9);
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - 12);
        ctx.moveTo(x + 6, y);
        ctx.lineTo(x + 8, y - 9);
        ctx.stroke();
      } else if (r < 0.42) {
        ctx.fillStyle = r < 0.385 ? '#fff' : '#ffd1e8';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(x + Math.cos(i * 1.256) * 4, y + Math.sin(i * 1.256) * 4, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffcf3a';
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (r < 0.46) {
        ctx.fillStyle = '#a7a39a';
        ctx.strokeStyle = '#6d6a63';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y, 14, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (r > 0.97) {
        drawTree(x, y, 0.8);
      }
    }
  }

  // Edge of the area: a wooden fence line.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 8;
  ctx.setLineDash([24, 12]);
  ctx.strokeRect(-half, -half, half * 2, half * 2);
  ctx.setLineDash([]);

  // The base: a sandy nest with a ring of rocks.
  const br = baseR();
  ctx.fillStyle = '#ecd59a';
  ctx.beginPath();
  ctx.arc(BASE.x, BASE.y, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(BASE.x, BASE.y, br * 0.6, 0, Math.PI * 2);
  ctx.fill();
  const n = Math.round(br / 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#9c968a' : '#b3ad9f';
    ctx.strokeStyle = '#5f5b53';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(BASE.x + Math.cos(a) * br, BASE.y + Math.sin(a) * br, 13, 10, a, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // A big egg nest and a flag in the middle.
  ctx.fillStyle = '#b07a3e';
  ctx.beginPath();
  ctx.ellipse(BASE.x - 40, BASE.y - 40, 34, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = ['#fff7e0', '#e0f5ff', '#ffe8f0'][i];
    ctx.strokeStyle = '#7a6040';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(BASE.x - 58 + i * 18, BASE.y - 50, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = '#5b3a1a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(BASE.x + 50, BASE.y - 30);
  ctx.lineTo(BASE.x + 50, BASE.y - 100);
  ctx.stroke();
  ctx.fillStyle = '#ff7a2f';
  ctx.beginPath();
  ctx.moveTo(BASE.x + 52, BASE.y - 100);
  ctx.lineTo(BASE.x + 90, BASE.y - 88 + Math.sin(time * 4) * 3);
  ctx.lineTo(BASE.x + 52, BASE.y - 76);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5b3a1a';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BASE', BASE.x, BASE.y + br - 22);
  ctx.restore();
}

function drawTree(x: number, y: number, s: number): void {
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(x - 6 * s, y - 20 * s, 12 * s, 22 * s);
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath();
  ctx.arc(x, y - 36 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(x - 18 * s, y - 24 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 18 * s, y - 24 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
}

function shadow(x: number, y: number, r: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBar(x: number, y: number, w: number, frac: number, color: string): void {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, w * Math.max(0, frac), 5);
}

function drawWorld(cam: Vec): void {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cam.x, -cam.y);

  for (const m of meats) {
    const bob = Math.sin(time * 5 + m.x) * 2;
    shadow(m.x, m.y + 4, 10);
    ctx.save();
    ctx.translate(m.x, m.y - 6 + bob);
    drawMeat(ctx);
    ctx.restore();
  }

  type D = { y: number; draw: () => void };
  const list: D[] = [];
  for (const h of humans) {
    list.push({
      y: h.y,
      draw: () => {
        shadow(h.x, h.y, 16);
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.scale(h.face, 1);
        drawHuman(ctx, h.look, h.walk, h.swing, h.hurtT > 0);
        ctx.restore();
        if (h.hp < RULES.humanHealth) drawBar(h.x, h.y - 78, 30, h.hp / RULES.humanHealth, '#ff6b6b');
      },
    });
  }
  for (const h of helpers) {
    list.push({
      y: h.y,
      draw: () => {
        shadow(h.x, h.y, 22);
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.scale(h.face * 0.7, 0.7);
        if (h.state === 'rest') ctx.globalAlpha = 0.6;
        drawDino(ctx, HELPER_LOOK, { walk: h.walk, mouth: h.biteT > 0 ? 1 : 0, flash: h.hurtT > 0 });
        ctx.restore();
        if (h.meat > 0) {
          for (let i = 0; i < h.meat; i++) {
            ctx.save();
            ctx.translate(h.x - 16 + i * 8, h.y - 64);
            drawMeat(ctx, 0.45);
            ctx.restore();
          }
        }
        if (h.state === 'rest') {
          ctx.fillStyle = '#fff';
          ctx.font = '700 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('z z z', h.x + 10, h.y - 60 - Math.sin(time * 3) * 3);
        }
      },
    });
  }
  if (!player.dead) {
    list.push({
      y: player.y,
      draw: () => {
        const s = 1 + morph * 0.12;
        shadow(player.x, player.y, 30 * s);
        if (morph >= 3) {
          ctx.fillStyle = `rgba(200,150,255,${0.18 + Math.sin(time * 4) * 0.08})`;
          ctx.beginPath();
          ctx.arc(player.x, player.y - 35 * s, 55 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.scale(player.face * s, s);
        drawDino(ctx, MORPH_LOOKS[morph], {
          walk: player.walk,
          mouth: player.biteT > 0 ? 1 : 0,
          flash: player.hurtT > 0,
        });
        ctx.restore();
        drawBar(player.x, player.y - 92 * s, 50, player.hp / maxHp(), inBase(player) ? '#7dff8a' : '#4ade80');
      },
    });
  }
  list.sort((a, b) => a.y - b.y);
  for (const d of list) d.draw();

  for (const f of fx) {
    const k = f.t / f.life;
    if (f.kind === 'poof') {
      ctx.fillStyle = `rgba(255,255,255,${1 - k})`;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = 10 + k * 34;
        ctx.beginPath();
        ctx.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.7, 14 * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(255,220,80,${1 - k})`;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', f.x - 18, f.y - 20 - k * 20);
      ctx.fillText('★', f.x + 18, f.y - 14 - k * 24);
    } else if (f.kind === 'ring') {
      ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
      ctx.lineWidth = 10 * (1 - k) + 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, ROAR_RADIUS * (0.3 + k * 0.7), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${1 - k})`;
      ctx.font = '900 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ROAR!', f.x, f.y - 70 - k * 20);
    } else {
      ctx.globalAlpha = 1 - k;
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(f.text!, f.x, f.y - k * 30);
      ctx.fillStyle = f.color ?? '#fff';
      ctx.fillText(f.text!, f.x, f.y - k * 30);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

/** An arrow at the edge of the screen pointing home when the base is off screen. */
function drawBaseArrow(cam: Vec): void {
  const sx = (BASE.x - cam.x) * scale + W / 2;
  const sy = (BASE.y - cam.y) * scale + H / 2;
  const m = 50;
  if (sx > -baseR() * scale * 0.5 && sx < W + baseR() * scale * 0.5 && sy > -baseR() * scale * 0.5 && sy < H + baseR() * scale * 0.5) return;
  const a = Math.atan2(sy - H / 2, sx - W / 2);
  const ex = Math.max(m, Math.min(W - m, W / 2 + Math.cos(a) * W));
  const ey = Math.max(m + 40, Math.min(H - m, H / 2 + Math.sin(a) * H));
  ctx.save();
  ctx.translate(ex, ey);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a2f';
  ctx.font = '22px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏠', 0, 1);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(24, -8);
  ctx.lineTo(24, 8);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.restore();
}

function drawJoystick(): void {
  if (!joy) return;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(joy.sx, joy.sy, 60, 0, Math.PI * 2);
  ctx.fill();
  const dx = joy.x - joy.sx;
  const dy = joy.y - joy.sy;
  const len = Math.hypot(dx, dy);
  const k = len > 60 ? 60 / len : 1;
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(joy.sx + dx * k, joy.sy + dy * k, 26, 0, Math.PI * 2);
  ctx.fill();
}

let hudKey = '';
function updateHud(): void {
  const atBase = !player.dead && inBase(player);
  const key = `${Math.ceil(player.hp)}|${maxHp()}|${meat}|${coins}|${atBase}`;
  if (key === hudKey) return;
  hudKey = key;
  $('hpText').textContent = `${Math.ceil(player.hp)}/${maxHp()}`;
  ($('hud').querySelector('.bar i') as HTMLElement).style.width = `${(player.hp / maxHp()) * 100}%`;
  $('meatText').textContent = `${meat}/${RULES.bagSize}`;
  $('coinText').textContent = String(coins);
  shopBtn.hidden = !atBase;
  sellBtn.hidden = !atBase || meat === 0;
  sellBtn.innerHTML = `Sell ${meat} ${MEAT_SVG} → ${meat * RULES.coinsPerMeat} ${COIN_SVG}`;
  helpEl.hidden = !atBase;
  helpEl.textContent = atBase ? 'Safe in your base. Healing!' : '';
  if (!atBase && !shopEl.hidden) closeShop();
}

// ---------------------------------------------------------------------------
// Main loop.
// ---------------------------------------------------------------------------
const cam: Vec = { x: player.x, y: player.y };
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (running) update(dt);
  cam.x += (player.x - cam.x) * Math.min(1, dt * 8);
  cam.y += (player.y - 30 - cam.y) * Math.min(1, dt * 8);
  drawGround(cam);
  drawWorld(cam);
  if (running) {
    drawBaseArrow(cam);
    drawJoystick();
    updateHud();
  }
  // Little coin in the corner of the canvas so the R-coin shows even before the HUD loads.
  if (!running) {
    ctx.save();
    ctx.translate(W - 30, H - 30);
    drawCoin(ctx, 14);
    ctx.restore();
  }
  requestAnimationFrame(frame);
}

function start(): void {
  unlockAudio();
  titleEl.hidden = true;
  hud.hidden = false;
  atkBtn.hidden = false;
  running = true;
  hudKey = '';
  sfx.roar();
}
$('play').addEventListener('click', start);
$('reset').addEventListener('click', () => {
  localStorage.removeItem(SAVE_KEY);
  location.reload();
});
window.addEventListener('pagehide', writeSave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) writeSave();
});

// The world keeps going behind the title screen, so a few humans wander about.
for (let i = 0; i < 4; i++) spawnHuman();
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as Record<string, unknown>).__dino = {
    get state() {
      return { coins, meat, morph, area, hp: player.hp, maxHp: maxHp(), humans: humans.length, helpers: helpers.length, player: { ...player } };
    },
    give(c: number) {
      coins += c;
    },
    teleport(x: number, y: number) {
      player.x = x;
      player.y = y;
    },
    humans: () => humans,
    meats: () => meats,
  };
}
