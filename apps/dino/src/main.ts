import './style.css';
import {
  COIN_SVG,
  HELPER_LOOK,
  LOGO_SVG,
  MEAT_SVG,
  MORPH_LOOKS,
  drawCoin,
  drawDino,
  drawDinoTurret,
  drawFlame,
  drawGoldGlow,
  drawHuman,
  drawMuscles,
  humanLookFor,
  drawMeat,
  humanLook,
  HUMAN_LOOKS,
} from './art';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import { cleanCode, joinRoom, openRoom, type Link, type Room } from './net';

// ---------------------------------------------------------------------------
// Rules, straight from the paper design.
// ---------------------------------------------------------------------------
export const RULES = {
  baseHealth: 50, // "You have 50 health."
  humanDamage: 5, // "Each human does 5 damage."
  humanHealth: 10, // "The humans have 10 health."
  meatPerHuman: 3, // "A human drops three meat."
  // The paper said "You can hold 10 meat", but Tim asked for no limit, so you can sell
  // 80 or 1,000 meat in one go.
  coinsPerMeat: 2, // "Sell one meat for two coins."
  areaCost: 200, // "Spend 200 coins on a bigger area."
  helperCost: 5, // "Spend 5 coins to get a T-rex that will fight and bring you meat."
  // Second paper: "If a helper dies they don't respawn. When helpers get meat they
  // instantly sell it. You can get ∞ helpers at a time."
  helperHealth: 30,
  morphCost: 500, // "Buy a morph for five hundred coins."
  morphHealth: 50, // "It makes it so you have 50 more health."
  /** Damage with 0, 1, 2 and 3 morphs. 5 without, 10 with; the third adds the big roar instead. */
  damage: [5, 10, 15, 15],
  maxMorphs: 3,
  maxAreas: 4,

  // --- Second paper ---
  baseMaxHp: 1_000_000, // "base = 1,000,000 health"
  baseHitDamage: 13_555, // "enemies do 13,555 damage to base"
  barrierBreakSecs: 5, // "humans can temporarily break your base barrier (for 5 sec)"
  barrierHits: 25, // guess: hits the barrier takes before it breaks
  waveEvery: 30, // default seconds between waves; players pick their own on the title screen
  minWaveEvery: 5,
  maxWaveEvery: 60 * 60,
  waveStep: 100, // "1st = 100, 2nd = 200, 3rd = 300 etc."
  wavesPerMap: 5, // "once wave 5 ... you move to a new map"
  mapHealthMult: 6, // "with enemies 6x harder in health"
  goldChance: 0.01, // "1% of humans are glowing gold"
  gold: { health: 4, baseDamage: 3, youDamage: 2 },
  strongChance: 0.12, // guess
  strong: { health: 3, baseDamage: 2, youDamage: 2 }, // guess
  turretCost: 150, // guess
  maxTurrets: 8,
  turretRange: 270,
  turretDps: 30, // times the map's health multiplier, so turrets keep up on harder maps
} as const;

type MapKind = 'grass' | 'ice' | 'lava' | 'neon';
const MAPS: { kind: MapKind; name: string }[] = [
  { kind: 'grass', name: 'Grassy Hills' },
  { kind: 'ice', name: 'Cold Ice' },
  { kind: 'lava', name: 'Lava Lounge' },
  { kind: 'neon', name: 'Neon Night' },
];
const LIVE_WAVE_CAP = 240; // most wave humans on the field at once; the rest wait their turn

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
/** Where a guest should draw something; it slides there smoothly between updates. */
interface Smooth {
  tx?: number;
  ty?: number;
  moving?: boolean;
}
interface Player extends Dino, Smooth {
  id: number; // 0 is the device hosting the world
  dead: number; // > 0 while waiting to respawn
  meat: number;
  spawnN: number; // goes up each time this dino respawns at the base
  fullWarnT: number;
  atkHeld: boolean;
}
interface Helper extends Dino, Smooth {
  id: number;
  wander: Vec;
}
type HumanKind = 'normal' | 'strong' | 'gold';
interface Human extends Vec, Smooth {
  id: number;
  hp: number;
  maxHp: number;
  kind: HumanKind;
  wave: boolean;
  look: number;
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
  sent?: boolean; // the host already passed it on to friends
  kind: 'poof' | 'ring' | 'text' | 'crack';
  x: number;
  y: number;
  t: number;
  life: number;
  text?: string;
  color?: string;
}

interface Save {
  waveEvery: number;
  coins: number;
  meat: number;
  morph: number;
  area: number;
  helpers: number;
  mapNo: number;
  waveNo: number;
  waveT: number;
  baseHp: number;
  turrets: number;
}

const SAVE_KEY = 'dino.save.v1';

function loadSave(): Save {
  const fresh: Save = {
    waveEvery: RULES.waveEvery,
    coins: 0,
    meat: 0,
    morph: 0,
    area: 0,
    helpers: 0,
    mapNo: 0,
    waveNo: 0,
    waveT: RULES.waveEvery,
    baseHp: RULES.baseMaxHp,
    turrets: 0,
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const s = JSON.parse(raw) as Partial<Save>;
    const num = (v: unknown, max: number) => (typeof v === 'number' && v >= 0 ? Math.min(Math.floor(v), max) : 0);
    const every = typeof s.waveEvery === 'number' ? Math.min(RULES.maxWaveEvery, Math.max(RULES.minWaveEvery, Math.round(s.waveEvery))) : RULES.waveEvery;
    return {
      waveEvery: every,
      coins: num(s.coins, 1e9),
      meat: num(s.meat, 1e9),
      morph: num(s.morph, RULES.maxMorphs),
      area: num(s.area, RULES.maxAreas - 1),
      helpers: num(s.helpers, 100_000),
      mapNo: num(s.mapNo, 1000),
      waveNo: num(s.waveNo, RULES.wavesPerMap - 1),
      waveT: typeof s.waveT === 'number' && s.waveT > 0 ? Math.min(s.waveT, every) : every,
      baseHp: typeof s.baseHp === 'number' && s.baseHp > 0 ? Math.min(s.baseHp, RULES.baseMaxHp) : RULES.baseMaxHp,
      turrets: num(s.turrets, RULES.maxTurrets),
    };
  } catch {
    return fresh;
  }
}

const save = loadSave();
let waveEvery = save.waveEvery; // seconds between waves, picked on the title screen
let coins = save.coins;
let morph = save.morph;
let area = save.area;
let mapNo = save.mapNo; // 0 = Grassy Hills, 1 = Cold Ice, ... 4 = Grassy Hills again (harder)
let waveNo = save.waveNo; // waves started on this map
let waveT = save.waveT; // seconds until the next wave
let waveQueue = 0; // wave humans still waiting to walk on
let baseHp = save.baseHp;
let turrets = save.turrets;
let barrierHits: number = RULES.barrierHits;
let barrierBroken = 0; // seconds left while the barrier is down
const mapKind = (): MapKind => MAPS[mapNo % MAPS.length].kind;
const mapName = () => MAPS[mapNo % MAPS.length].name + (mapNo >= MAPS.length ? ` ${Math.floor(mapNo / MAPS.length) + 1}` : '');
const healthMult = () => Math.pow(RULES.mapHealthMult, mapNo);
interface Turret extends Vec {
  aim: number;
  firing: number;
}
let turretList: Turret[] = [];

const BASE: Vec = { x: 0, y: 0 };
const maxHp = () => RULES.baseHealth + morph * RULES.morphHealth;
const worldHalf = () => AREA_SIZES[area];
const baseR = () => BASE_RADII[area];
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const inBase = (p: Vec) => dist(p, BASE) < baseR();
/** The base keeps you safe only while its barrier is up. */
const safeIn = (p: Vec) => inBase(p) && barrierBroken <= 0;

function layoutTurrets(): void {
  turretList = [];
  for (let i = 0; i < turrets; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / RULES.maxTurrets + Math.PI / RULES.maxTurrets;
    const r = baseR() - 26;
    turretList.push({ x: BASE.x + Math.cos(a) * r, y: BASE.y + Math.sin(a) * r, aim: a, firing: 0 });
  }
}
layoutTurrets();

let nextId = 1;
function newPlayer(id: number): Player {
  const a = Math.random() * Math.PI * 2;
  const r = id === 0 ? 0 : 50;
  return { id, x: BASE.x + Math.cos(a) * r, y: BASE.y + 30 + Math.sin(a) * r * 0.5, hp: maxHp(), face: 1, walk: 0, biteT: 0, hurtT: 0, atkCd: 0, dead: 0, meat: 0, spawnN: 0, fullWarnT: 0, atkHeld: false };
}
/** This device's dino. On a guest it moves right away and the host is told where it went. */
let player: Player = newPlayer(0);
player.meat = save.meat;
let players: Player[] = [player];

/** Solo, hosting a world friends can join, or playing in a friend's world. */
const net = {
  role: 'solo' as 'solo' | 'host' | 'guest',
  room: null as Room | null,
  /** Host only: each friend's connection and their dino. */
  links: new Map<Link, Player>(),
  /** Guest only: the connection to the host. */
  host: null as Link | null,
};
let humans: Human[] = [];
let meats: Meat[] = [];
let helpers: Helper[] = [];
let fx: Fx[] = [];
let spawnT = 1;
let saveT = 0;
let time = 0;
let running = false;

function newHelper(): Helper {
  const a = Math.random() * Math.PI * 2;
  return {
    id: nextId++,
    x: BASE.x + Math.cos(a) * 50,
    y: BASE.y + Math.sin(a) * 50,
    hp: RULES.helperHealth,
    face: 1,
    walk: 0,
    biteT: 0,
    hurtT: 0,
    atkCd: 0,
    wander: { x: 0, y: 0 },
  };
}
for (let i = 0; i < save.helpers; i++) helpers.push(newHelper());

function writeSave(): void {
  if (net.role === 'guest') return; // a guest is playing in someone else's world
  const s: Save = { waveEvery, coins, meat: player.meat, morph, area, helpers: helpers.length, mapNo, waveNo, waveT, baseHp, turrets };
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
    <button id="invite" class="pill btn" aria-label="Play with friends">👥 <span id="inviteText">Friends</span></button>
    <button id="mute" class="pill btn" aria-label="Sound"></button>
    <div class="status">
      <div class="pill base"><span>🏰</span><div class="bar"><i></i></div><b id="baseText"></b></div>
      <div class="pill wave"><b id="mapText"></b><span id="waveText"></span></div>
    </div>
  </div>
  <div id="banner" hidden></div>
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
      <li>Buy helper T-rexes, dino turrets, a bigger area and morphs</li>
      <li>Every <span id="waveHow"></span> a huge wave attacks your base!</li>
      <li>Beat wave 5 to move on to a new map.</li>
    </ul>
    <label class="wavepick">Waves every
      <input id="waveNum" type="number" inputmode="numeric" min="1" max="3600" />
      <select id="waveUnit"><option value="1">seconds</option><option value="60">minutes</option></select>
    </label>
    <button id="play" class="primary">Play</button>
    <button id="joinOpen" class="ghost">👥 Join a friend's game</button>
    <p class="fine" id="controls"></p>
    <button id="reset" class="ghost small" hidden>Start over</button>
  </section>
  <section id="join" class="screen" hidden>
    <h2>Join a friend</h2>
    <p class="lead">Type the code on your friend's screen</p>
    <input id="joinCode" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" />
    <button id="joinGo" class="primary">Join</button>
    <p class="fine" id="joinMsg"></p>
    <button id="joinBack" class="ghost small">Back</button>
  </section>
  <section id="invitePanel" class="screen" hidden>
    <h2>Play with friends</h2>
    <p class="lead" id="inviteLead">Opening your game…</p>
    <p class="code big" id="inviteCode"></p>
    <p class="fine" id="inviteHow"></p>
    <button id="inviteShare" class="ghost" hidden>Share link</button>
    <p class="fine" id="inviteWho"></p>
    <button id="inviteClose" class="primary">Back to the hunt</button>
  </section>
  <section id="shop" class="screen" hidden>
    <h2>Base Shop</h2>
    <p class="wallet">${MEAT_SVG}<b id="shopMeat"></b> ${COIN_SVG}<b id="shopCoins"></b></p>
    <div id="items"></div>
    <p class="fine" id="shopTip">Tip: Shift+click to buy as many as you can afford.</p>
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
const bannerEl = $('banner');

const touchFirst = matchMedia('(pointer: coarse)').matches;
$('controls').textContent = touchFirst
  ? 'Drag anywhere to walk. Tap CHOMP to bite.'
  : 'Move with arrow keys or WASD. Space to chomp. B for the shop at your base.';
if (coins || player.meat || morph || area || helpers.length || mapNo || waveNo || turrets) {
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

// Messages and sounds. On the host, ones for everyone (or for one friend) are also sent on.
type SoundName = keyof typeof sfx;
interface NetEvent {
  k: 'toast' | 'banner' | 'sfx';
  to?: number;
  a: string;
  b?: string;
}
let outEvents: NetEvent[] = [];
const forOthers = (to?: Player) => net.role === 'host' && net.links.size > 0 && (!to || to !== player);
const forMe = (to?: Player) => !to || to === player;

function toast(msg: string, to?: Player): void {
  if (forOthers(to)) outEvents.push({ k: 'toast', to: to?.id, a: msg });
  if (forMe(to)) showToast(msg);
}
function sound(name: SoundName, to?: Player): void {
  if (forOthers(to)) outEvents.push({ k: 'sfx', to: to?.id, a: name });
  if (forMe(to)) sfx[name]();
}

let toastTimer = 0;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 2200);
}

let bannerTimer = 0;
function banner(big: string, small: string): void {
  if (forOthers()) outEvents.push({ k: 'banner', a: big, b: small });
  bannerEl.innerHTML = '<b></b><span></span>';
  bannerEl.querySelector('b')!.textContent = big;
  bannerEl.querySelector('span')!.textContent = small;
  bannerEl.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => (bannerEl.hidden = true), 3500);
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
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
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

function rollKind(): HumanKind {
  const r = Math.random();
  if (r < RULES.goldChance) return 'gold';
  if (r < RULES.goldChance + RULES.strongChance) return 'strong';
  return 'normal';
}

function makeHuman(p: Vec, wave: boolean): Human {
  const kind = rollKind();
  const mult = kind === 'gold' ? RULES.gold.health : kind === 'strong' ? RULES.strong.health : 1;
  const hp = RULES.humanHealth * mult * healthMult();
  return {
    ...p,
    id: nextId++,
    hp,
    maxHp: hp,
    kind,
    wave,
    look: Math.floor(Math.random() * HUMAN_LOOKS),
    face: 1,
    walk: 0,
    atkCd: 1,
    swing: 0,
    hurtT: 0,
    wander: { ...p },
    wanderT: 0,
  };
}

function spawnHuman(): void {
  const half = worldHalf();
  for (let tries = 0; tries < 30; tries++) {
    const p = { x: (Math.random() * 2 - 1) * (half - 40), y: (Math.random() * 2 - 1) * (half - 40) };
    if (players.some((pl) => dist(p, pl) < 520) || dist(p, BASE) < baseR() + 220) continue;
    humans.push(makeHuman(p, false));
    return;
  }
}

/** Wave humans march in from the edge of the world. */
function spawnWaveHuman(): void {
  const half = worldHalf() - 30;
  let p: Vec = { x: 0, y: 0 };
  for (let tries = 0; tries < 10; tries++) {
    const t = Math.random() * 2 - 1;
    const side = Math.floor(Math.random() * 4);
    p = side === 0 ? { x: t * half, y: -half } : side === 1 ? { x: t * half, y: half } : side === 2 ? { x: -half, y: t * half } : { x: half, y: t * half };
    if (players.every((pl) => dist(p, pl) > 380)) break;
  }
  humans.push(makeHuman(p, true));
}

function hitHuman(h: Human, dmg: number, byPlayer: Player | null, quiet = false): void {
  if (h.hp <= 0) return;
  h.hp -= dmg;
  h.hurtT = 0.15;
  if (!quiet) addText(h.x, h.y - 70, `-${fmt(dmg)}`, '#ffe066');
  if (h.hp <= 0) {
    fx.push({ kind: 'poof', x: h.x, y: h.y - 25, t: 0, life: 0.5 });
    if (byPlayer) sound('poof', byPlayer);
    const drops = RULES.meatPerHuman * (h.kind === 'gold' ? 4 : h.kind === 'strong' ? 2 : 1);
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 80;
      meats.push({ x: h.x, y: h.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0 });
    }
  }
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');


/** The attack button. On a guest it only shows the bite; the host does the damage. */
function playerAttack(p: Player = player): void {
  if (p.atkCd > 0 || p.dead) return;
  if (net.role === 'guest') {
    p.atkCd = morph >= 3 ? 0.65 : 0.4;
    p.biteT = morph >= 3 ? 0.45 : 0.25;
    sfx[morph >= 3 ? 'roar' : 'chomp']();
    net.host?.send({ t: 'atk' });
    return;
  }
  const dmg = RULES.damage[morph];
  if (morph >= 3) {
    // Third morph: a big roar that hits every human close by.
    p.atkCd = 0.65;
    p.biteT = 0.45;
    fx.push({ kind: 'ring', x: p.x, y: p.y - 30, t: 0, life: 0.45 });
    if (p === player) sfx.roar();
    for (const h of humans) if (dist(h, p) < ROAR_RADIUS) hitHuman(h, dmg, p);
    return;
  }
  p.atkCd = 0.4;
  p.biteT = 0.25;
  const reach = 85 + morph * 8;
  let best: Human | null = null;
  let bestD = reach;
  for (const h of humans) {
    const d = dist(h, p);
    if (d < bestD) {
      best = h;
      bestD = d;
    }
  }
  if (best) {
    p.face = best.x >= p.x ? 1 : -1;
    hitHuman(best, dmg, p);
  }
  if (p === player) sfx.chomp();
}

function hurtPlayer(p: Player, dmg: number): void {
  if (p.dead || safeIn(p)) return;
  p.hp -= dmg;
  p.hurtT = 0.2;
  sound('hurt', p);
  addText(p.x, p.y - 90, `-${dmg}`, '#ff6b6b');
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = 2;
    fx.push({ kind: 'poof', x: p.x, y: p.y - 30, t: 0, life: 0.7 });
    toast('Oh no! Back to your base...', p);
  }
}

function respawn(p: Player): void {
  p.dead = 0;
  p.x = BASE.x + (p.id ? (Math.random() - 0.5) * 80 : 0);
  p.y = BASE.y + 30;
  p.hp = maxHp();
  p.spawnN++;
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

/** Walk this device's dino with the keys or the joystick. */
function moveMe(dt: number): void {
  if (player.dead) return;
  const mv = moveInput();
  const speed = 210 + morph * 12;
  player.x += mv.x * speed * dt;
  player.y += mv.y * speed * dt;
  clampWorld(player);
  if (mv.x) player.face = mv.x > 0 ? 1 : -1;
  player.walk = mv.x || mv.y ? player.walk + dt : 0;
}

/** Host only: every dino. Friends' dinos are moved by their own devices. */
function updatePlayer(p: Player, dt: number): void {
  if (p.dead > 0) {
    p.dead -= dt;
    if (p.dead <= 0) respawn(p);
    return;
  }
  if (p === player) moveMe(dt);
  else p.walk = p.moving ? p.walk + dt : 0;
  p.atkCd -= dt;
  p.biteT -= dt;
  p.hurtT -= dt;
  p.fullWarnT -= dt;
  if (p === player ? attackHeld : p.atkHeld) playerAttack(p);

  // Heal in the base (not while the barrier is broken).
  if (safeIn(p) && p.hp < maxHp()) {
    p.hp = Math.min(maxHp(), p.hp + 15 * dt);
  }

  // Pick up meat. There's no limit to how much you can carry.
  for (const m of meats) {
    if (m.age < 0.3 || dist(m, p) > 50) continue;
    p.meat++;
    m.age = -1; // mark taken
    sound('pickup', p);
    addText(p.x, p.y - 95, '+1 🍖');
  }
}

/** A human whacks the base: it loses health and the barrier cracks a bit. */
function hitBase(h: Human): void {
  const mult = h.kind === 'gold' ? RULES.gold.baseDamage : h.kind === 'strong' ? RULES.strong.baseDamage : 1;
  const dmg = RULES.baseHitDamage * mult;
  baseHp -= dmg;
  addText(h.x, h.y - 70, `-${fmt(dmg)}`, '#ff9a3c');
  if (barrierBroken <= 0) {
    barrierHits -= mult;
    if (barrierHits <= 0) {
      barrierBroken = RULES.barrierBreakSecs;
      barrierHits = RULES.barrierHits;
      fx.push({ kind: 'crack', x: BASE.x, y: BASE.y, t: 0, life: 0.8 });
      sound('hurt');
      toast(`The humans broke your barrier! It's down for ${RULES.barrierBreakSecs} seconds!`);
    }
  }
  if (baseHp <= 0) baseDestroyed();
}

function baseDestroyed(): void {
  baseHp = RULES.baseMaxHp;
  waveNo = 0;
  waveT = waveEvery;
  waveQueue = 0;
  barrierBroken = 0;
  barrierHits = RULES.barrierHits;
  humans = humans.filter((h) => !h.wave);
  banner('Base smashed!', `The waves start over on ${mapName()}.`);
  sound('hurt');
}

function updateHumans(dt: number): void {
  const targets: Dino[] = [];
  for (const p of players) if (!p.dead && !safeIn(p)) targets.push(p);
  for (const hp of helpers) if (!safeIn(hp)) targets.push(hp);
  const open = barrierBroken > 0;
  const keepOut = baseR() + 18;

  for (const h of humans) {
    h.atkCd -= dt;
    h.hurtT -= dt;
    h.swing = Math.max(0, h.swing - dt * 4);
    let target: Dino | null = null;
    let td = h.wave ? 260 : 650; // wave humans mostly care about the base
    for (const t of targets) {
      const d = dist(t, h);
      if (d < td) {
        target = t;
        td = d;
      }
    }
    const speed = (95 + area * 4) * (h.kind === 'strong' ? 0.85 : 1);
    const dBase = dist(h, BASE);
    let moved: boolean;
    if (target) {
      moved = moveToward(h, target, speed, dt, 40);
      h.face = target.x >= h.x ? 1 : -1;
      if (td < 52 && h.atkCd <= 0) {
        h.atkCd = 1.1;
        h.swing = 1;
        const mult = h.kind === 'gold' ? RULES.gold.youDamage : h.kind === 'strong' ? RULES.strong.youDamage : 1;
        if (players.includes(target as Player)) hurtPlayer(target as Player, RULES.humanDamage * mult);
        else hurtHelper(target as Helper, RULES.humanDamage * mult);
      }
    } else if (h.wave) {
      // March on the base and whack it. With the barrier down they walk right in.
      moved = moveToward(h, BASE, speed, dt, open ? 50 : keepOut + 2);
      h.face = BASE.x >= h.x ? 1 : -1;
      const reach = open ? dBase < 70 : dBase < keepOut + 20;
      if (reach && h.atkCd <= 0) {
        h.atkCd = 1.5;
        h.swing = 1;
        hitBase(h);
      }
    } else {
      h.wanderT -= dt;
      if (h.wanderT <= 0) {
        const half = worldHalf() - 60;
        h.wander = { x: (Math.random() * 2 - 1) * half, y: (Math.random() * 2 - 1) * half };
        // When the T-rex hides in its base, humans prowl around outside it.
        if (players.some((p) => !p.dead && inBase(p)) && Math.random() < 0.6) {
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
    // Humans can't get into the base while the barrier is up.
    if (!open) {
      const d = dist(h, BASE);
      if (d < keepOut) {
        const a = d > 0.1 ? Math.atan2(h.y - BASE.y, h.x - BASE.x) : Math.random() * Math.PI * 2;
        h.x = BASE.x + Math.cos(a) * keepOut;
        h.y = BASE.y + Math.sin(a) * keepOut;
      }
    }
    clampWorld(h);
  }
  // Keep humans from stacking on top of each other (grid buckets, since waves get big).
  const cell = 40;
  const grid = new Map<number, Human[]>();
  for (const h of humans) {
    const k = Math.floor(h.x / cell) * 4096 + Math.floor(h.y / cell);
    const b = grid.get(k);
    if (b) b.push(h);
    else grid.set(k, [h]);
  }
  for (const a of humans) {
    const cx = Math.floor(a.x / cell);
    const cy = Math.floor(a.y / cell);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const b = grid.get((cx + ox) * 4096 + cy + oy);
        if (!b) continue;
        for (const o of b) {
          if (o === a) continue;
          const dx = o.x - a.x;
          const dy = o.y - a.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.01 && d < 34) {
            const push = (34 - d) / 4;
            a.x -= (dx / d) * push;
            a.y -= (dy / d) * push;
          }
        }
      }
    }
  }
  humans = humans.filter((h) => h.hp > 0);
}

/** "If a helper dies they don't respawn." */
function hurtHelper(h: Helper, dmg: number): void {
  h.hp -= dmg;
  h.hurtT = 0.2;
  if (h.hp <= 0) {
    fx.push({ kind: 'poof', x: h.x, y: h.y - 25, t: 0, life: 0.5 });
    addText(h.x, h.y - 60, 'Helper lost!', '#ff6b6b');
  }
}

function updateHelpers(dt: number): void {
  for (const h of helpers) {
    if (h.hp <= 0) continue;
    h.atkCd -= dt;
    h.biteT -= dt;
    h.hurtT -= dt;
    let moved = false;
    // Grab meat close by and sell it on the spot, otherwise go after the nearest human.
    let goal: Meat | null = null;
    let gd = 320;
    for (const m of meats) {
      if (m.age <= 0.3) continue;
      const d = dist(m, h);
      if (d < gd) {
        goal = m;
        gd = d;
      }
    }
    if (goal) {
      moved = moveToward(h, goal, 190, dt);
      h.face = goal.x >= h.x ? 1 : -1;
      if (gd < 30) {
        goal.age = -1;
        coins += RULES.coinsPerMeat;
        addText(h.x, h.y - 60, `+${RULES.coinsPerMeat}`, '#ffd23c');
        sound('pickup');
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
          hitHuman(prey, 5, null, humans.length > 60);
        }
      } else {
        if (dist(h, h.wander) < 20 || Math.random() < 0.005) {
          const lead = players[Math.floor(Math.random() * players.length)];
          h.wander = { x: lead.x + (Math.random() - 0.5) * 300, y: lead.y + (Math.random() - 0.5) * 300 };
        }
        moved = moveToward(h, h.wander, 120, dt, 10);
        if (moved) h.face = h.wander.x >= h.x ? 1 : -1;
      }
    }
    h.walk = moved ? h.walk + dt : 0;
    clampWorld(h);
  }
  helpers = helpers.filter((h) => h.hp > 0);
  // Spread helpers apart a bit (only the first few dozen, so huge herds stay cheap).
  const n = Math.min(helpers.length, 60);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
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
  if (meats.length > 600) meats.splice(0, meats.length - 600);
}

/** Dino-head turrets breathe fire at the closest human in range. */
function updateTurrets(dt: number): void {
  const dps = RULES.turretDps * healthMult();
  for (const t of turretList) {
    t.firing = Math.max(0, t.firing - dt);
    let best: Human | null = null;
    let bd: number = RULES.turretRange;
    for (const h of humans) {
      const d = dist(h, t);
      if (d < bd) {
        best = h;
        bd = d;
      }
    }
    if (!best) continue;
    const want = Math.atan2(best.y - 25 - t.y, best.x - t.x);
    let diff = want - t.aim;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    t.aim += Math.max(-dt * 6, Math.min(dt * 6, diff));
    if (Math.abs(diff) > 0.4) continue;
    t.firing = 0.15;
    // The flame is a cone: everything inside it burns.
    for (const h of humans) {
      const dx = h.x - t.x;
      const dy = h.y - 25 - t.y;
      const d = Math.hypot(dx, dy);
      if (d > RULES.turretRange) continue;
      let ad = Math.atan2(dy, dx) - t.aim;
      while (ad > Math.PI) ad -= Math.PI * 2;
      while (ad < -Math.PI) ad += Math.PI * 2;
      if (Math.abs(ad) < 0.3) hitHuman(h, dps * dt, null, true);
    }
  }
}

function startWave(): void {
  waveNo++;
  const size = waveNo * RULES.waveStep;
  waveQueue += size;
  waveT = waveEvery;
  banner(`WAVE ${waveNo}!`, `${size} humans are coming for your base!`);
  sound('roar');
}

function nextMap(): void {
  mapNo++;
  waveNo = 0;
  waveT = waveEvery;
  waveQueue = 0;
  baseHp = RULES.baseMaxHp;
  barrierBroken = 0;
  barrierHits = RULES.barrierHits;
  humans = [];
  meats = [];
  for (const p of players) respawn(p);
  const harder = mapNo >= MAPS.length ? ' It is a LOT harder this time!' : '';
  banner(mapName(), `Humans have ${fmt(healthMult())}x health now.${harder}`);
  writeSave();
}

function updateWaves(dt: number): void {
  if (waveNo < RULES.wavesPerMap) {
    waveT -= dt;
    if (waveT <= 0) startWave();
  }
  if (waveQueue > 0) {
    let live = 0;
    for (const h of humans) if (h.wave) live++;
    // About 12 humans a second walk on until the wave is all out.
    const n = Math.min(waveQueue, Math.max(0, LIVE_WAVE_CAP - live), Math.ceil(dt * 12 + Math.random()));
    for (let i = 0; i < n; i++) spawnWaveHuman();
    waveQueue -= n;
  }
  // "Once wave 5 [is beaten] you restart on waves and you move to a new map."
  if (waveNo >= RULES.wavesPerMap && waveQueue === 0 && !humans.some((h) => h.wave)) nextMap();
  if (barrierBroken > 0) {
    barrierBroken -= dt;
    if (barrierBroken <= 0) toast('Barrier fixed!');
  }
}

function update(dt: number): void {
  time += dt;
  for (const p of players) updatePlayer(p, dt);
  updateHelpers(dt);
  updateTurrets(dt);
  updateHumans(dt);
  updateMeat(dt);
  updateWaves(dt);
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = 1.4;
    let roaming = 0;
    for (const h of humans) if (!h.wave) roaming++;
    if (roaming < MAX_HUMANS[area]) spawnHuman();
  }
  for (const f of fx) f.t += dt;
  fx = fx.filter((f) => f.t < f.life);
  if (fx.length > 250) fx.splice(0, fx.length - 250);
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

function items(buyer: Player = player): Item[] {
  const list: Item[] = [];
  list.push({
    id: 'helper',
    title: `Helper T-rex (you have ${fmt(net.role === 'guest' ? guestHelperCount : helpers.length)})`,
    desc: 'Fights humans and sells the meat it grabs right away, so the coins go straight to you. If it gets knocked out it is gone for good.',
    cost: RULES.helperCost,
    buy: () => helpers.push(newHelper()),
  });
  list.push({
    id: 'turret',
    title: `Dino turret (${turrets}/${RULES.maxTurrets})`,
    desc: 'A big dinosaur head on your base wall that breathes fire at humans who come close.',
    cost: RULES.turretCost,
    done: turrets >= RULES.maxTurrets ? 'Your wall is full of dino turrets!' : undefined,
    buy: () => {
      turrets++;
      layoutTurrets();
    },
  });
  list.push({
    id: 'area',
    title: `Bigger area (${area + 1}/${RULES.maxAreas})`,
    desc: 'Makes the world and your base bigger. More humans come, so there is more meat.',
    cost: RULES.areaCost,
    done: area >= RULES.maxAreas - 1 ? 'Biggest area unlocked!' : undefined,
    buy: () => {
      area++;
      layoutTurrets();
    },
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
      // Morphs are for the whole team, so every dino grows and heals up.
      morph++;
      for (const p of players) p.hp = maxHp();
      fx.push({ kind: 'ring', x: buyer.x, y: buyer.y - 30, t: 0, life: 0.6 });
      sound('roar');
    },
  });
  return list;
}

function renderShop(): void {
  const meat = player.meat;
  $('shopMeat').textContent = fmt(meat);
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
  sb.innerHTML = meat ? `Sell all ${fmt(meat)} for ${fmt(meat * RULES.coinsPerMeat)} ${COIN_SVG}` : 'No meat';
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
      b.addEventListener('click', (e) => {
        if (coins < it.cost) return sfx.nope();
        sfx.buy();
        if (net.role === 'guest') {
          net.host?.send({ t: 'buy', id: it.id, many: e.shiftKey });
          return; // the shop redraws when the host says the coins changed
        }
        buyItem(player, it.id, e.shiftKey);
        renderShop();
      });
    }
    el.appendChild(b);
    box.appendChild(el);
  }
}

/** Host only. Shift+click buys as many as you can afford (helpers stop at 1,000 per click). */
function buyItem(p: Player, id: string, many: boolean): void {
  let bought = 0;
  let cur = items(p).find((x) => x.id === id);
  while (cur && !cur.done && coins >= cur.cost && bought < 1000) {
    coins -= cur.cost;
    cur.buy();
    bought++;
    if (!many) break;
    cur = items(p).find((x) => x.id === id);
  }
  if (bought > 1) toast(`Bought ${bought}!`, p);
  writeSave();
}

/** Sells every bit of meat you carry at once, however much that is. */
function sellMeat(p: Player = player): void {
  if (!p.meat) return;
  if (net.role === 'guest') {
    net.host?.send({ t: 'sell' });
    sfx.coin();
    return;
  }
  const got = p.meat * RULES.coinsPerMeat;
  coins += got;
  addText(p.x, p.y - 100, `+${fmt(got)}`, '#ffd23c');
  p.meat = 0;
  sound('coin', p);
  writeSave();
}

function openShop(): void {
  $('shopTip').hidden = touchFirst;
  renderShop();
  shopEl.hidden = false;
}
function closeShop(): void {
  shopEl.hidden = true;
}
shopBtn.addEventListener('click', openShop);
sellBtn.addEventListener('click', () => sellMeat());
$('closeShop').addEventListener('click', closeShop);

// ---------------------------------------------------------------------------
// Drawing.
// ---------------------------------------------------------------------------
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

interface Theme {
  outside: string;
  ground: string;
  fence: string;
  nest: string;
  rockA: string;
  rockB: string;
  rockLine: string;
  label: string;
}
const THEMES: Record<MapKind, Theme> = {
  grass: { outside: '#3e7a35', ground: '#7cc95a', fence: '#8a5a2b', nest: '#ecd59a', rockA: '#9c968a', rockB: '#b3ad9f', rockLine: '#5f5b53', label: '#5b3a1a' },
  ice: { outside: '#8fb9d6', ground: '#eaf4fb', fence: '#5d8fb8', nest: '#d3e5f2', rockA: '#bfe3f7', rockB: '#9fd0ee', rockLine: '#4f7fa6', label: '#2d5b80' },
  lava: { outside: '#e0520f', ground: '#3d3030', fence: '#120d14', nest: '#5c4a48', rockA: '#221a26', rockB: '#33283a', rockLine: '#ff7a2f', label: '#ffcf8a' },
  neon: { outside: '#07061a', ground: '#1a1640', fence: '#ff3df2', nest: '#2b2563', rockA: '#3ef2ff', rockB: '#ff3df2', rockLine: '#ffffff', label: '#9ff6ff' },
};
const NEON = ['#3ef2ff', '#ff3df2', '#b6ff3e', '#ffe03e', '#8a7dff'];

function blob(x: number, y: number, rx: number, ry: number, fill: string, line?: string, lw = 2): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function poly(pts: number[], fill: string, line?: string, lw = 2): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

// --- Grassy Hills: plants and trees ---
function drawTuft(x: number, y: number): void {
  ctx.strokeStyle = '#5aa83f';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x - 8, y - 9);
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 12);
  ctx.moveTo(x + 6, y);
  ctx.lineTo(x + 8, y - 9);
  ctx.stroke();
}
function drawFlower(x: number, y: number, petal: string): void {
  ctx.strokeStyle = '#4d9a36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = petal;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(x + Math.cos(i * 1.256) * 4, y + Math.sin(i * 1.256) * 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffcf3a';
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}
function drawBush(x: number, y: number, s: number, berries: boolean): void {
  blob(x, y + 2, 26 * s, 8 * s, 'rgba(0,0,0,0.15)');
  ctx.fillStyle = '#3f8f35';
  ctx.strokeStyle = '#24561f';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x - 12 * s, y - 10 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(x + 12 * s, y - 10 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(x, y - 18 * s, 15 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fill(); // hide the inner outlines
  blob(x - 4 * s, y - 24 * s, 6 * s, 4 * s, 'rgba(255,255,255,0.18)');
  if (berries) {
    for (const [bx, by] of [[-10, -14], [6, -20], [12, -8], [-2, -6]]) blob(x + bx * s, y + by * s, 3 * s, 3 * s, '#e5484d', '#7a1d1f', 1.5);
  }
}
function drawFern(x: number, y: number, s: number): void {
  ctx.strokeStyle = '#2f7d2b';
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const a = -Math.PI / 2 + i * 0.38;
    const len = (30 - Math.abs(i) * 5) * s;
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + i * 3, y + Math.sin(a) * len * 0.6, ex, ey);
    ctx.stroke();
    ctx.fillStyle = '#4caf3f';
    for (let k = 1; k <= 3; k++) {
      const px = x + (ex - x) * (k / 4);
      const py = y + (ey - y) * (k / 4);
      ctx.beginPath();
      ctx.ellipse(px, py, 6 * s, 2.6 * s, a + 1.2, 0, Math.PI * 2);
      ctx.ellipse(px, py, 6 * s, 2.6 * s, a - 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
function drawTree(x: number, y: number, s: number): void {
  blob(x, y + 2, 34 * s, 10 * s, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = '#6b4423';
  ctx.strokeStyle = '#3d2612';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - 7 * s, y);
  ctx.lineTo(x - 5 * s, y - 26 * s);
  ctx.lineTo(x + 5 * s, y - 26 * s);
  ctx.lineTo(x + 7 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2f6b2a';
  ctx.strokeStyle = '#1c4519';
  ctx.beginPath();
  ctx.arc(x, y - 44 * s, 26 * s, 0, Math.PI * 2);
  ctx.arc(x - 20 * s, y - 30 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 20 * s, y - 30 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#4a9440';
  ctx.beginPath();
  ctx.arc(x - 7 * s, y - 52 * s, 11 * s, 0, Math.PI * 2);
  ctx.arc(x + 14 * s, y - 36 * s, 8 * s, 0, Math.PI * 2);
  ctx.fill();
}

// --- Cold Ice: glaciers and snow ---
function drawDrift(x: number, y: number, s: number): void {
  blob(x, y + 3, 30 * s, 9 * s, '#b9d6ea');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(x - 10 * s, y - 2 * s, 18 * s, 10 * s, 0, Math.PI, 0);
  ctx.ellipse(x + 10 * s, y, 16 * s, 8 * s, 0, Math.PI, 0);
  ctx.fill();
}
function drawGlacier(x: number, y: number, s: number): void {
  blob(x, y + 4, 44 * s, 12 * s, 'rgba(40,80,120,0.2)');
  poly([x - 40 * s, y, x - 30 * s, y - 50 * s, x - 6 * s, y - 70 * s, x + 18 * s, y - 56 * s, x + 40 * s, y - 20 * s, x + 36 * s, y], '#a9dcf5', '#4f7fa6', 3);
  poly([x - 6 * s, y - 70 * s, x + 18 * s, y - 56 * s, x + 6 * s, y - 30 * s, x - 14 * s, y - 40 * s], '#d8f1ff');
  poly([x - 40 * s, y, x - 30 * s, y - 50 * s, x - 14 * s, y - 40 * s, x - 18 * s, y], '#8cc6e6');
  // A snowy cap.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y - 50 * s);
  ctx.lineTo(x - 6 * s, y - 70 * s);
  ctx.lineTo(x + 18 * s, y - 56 * s);
  ctx.quadraticCurveTo(x + 6 * s, y - 50 * s, x - 6 * s, y - 56 * s);
  ctx.quadraticCurveTo(x - 18 * s, y - 46 * s, x - 30 * s, y - 50 * s);
  ctx.fill();
}
function drawIceCrystal(x: number, y: number): void {
  ctx.strokeStyle = '#8cc6e6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(x - Math.cos(a) * 6, y - Math.sin(a) * 6);
    ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
  }
  ctx.stroke();
}

// --- Lava Lounge: obsidian and lava ---
function drawObsidian(x: number, y: number, s: number): void {
  blob(x, y + 2, 20 * s, 6 * s, 'rgba(0,0,0,0.3)');
  poly([x - 16 * s, y, x - 10 * s, y - 22 * s, x - 2 * s, y - 34 * s, x + 8 * s, y - 18 * s, x + 16 * s, y], '#1c1622', '#0a070d', 2.5);
  poly([x - 2 * s, y - 34 * s, x + 8 * s, y - 18 * s, x + 2 * s, y - 10 * s], '#4a3b5c');
  ctx.strokeStyle = 'rgba(200,170,255,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8 * s, y - 20 * s);
  ctx.lineTo(x - 3 * s, y - 28 * s);
  ctx.stroke();
}
function drawLavaPool(x: number, y: number, s: number, phase: number): void {
  const glow = 0.25 + Math.sin(time * 2 + phase) * 0.08;
  blob(x, y, 34 * s, 18 * s, `rgba(255,140,40,${glow})`);
  blob(x, y, 24 * s, 12 * s, '#ff5a1f', '#2a1a14', 3);
  blob(x - 4 * s, y - 2 * s, 14 * s, 6 * s, '#ffb02e');
  const b = (time * 0.8 + phase) % 1;
  blob(x + 8 * s, y - b * 4, 3 * s * (1 - b), 3 * s * (1 - b), '#ffe08a');
}
function drawLavaCrack(x: number, y: number, phase: number): void {
  ctx.strokeStyle = `rgba(255,${120 + Math.sin(time * 3 + phase) * 40},40,0.9)`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 4);
  ctx.lineTo(x - 4, y + 2);
  ctx.lineTo(x + 4, y - 3);
  ctx.lineTo(x + 18, y + 4);
  ctx.moveTo(x - 4, y + 2);
  ctx.lineTo(x - 2, y + 10);
  ctx.stroke();
}

// --- Neon Night: glowing rocks ---
function drawGlowRock(x: number, y: number, s: number, color: string, phase: number): void {
  const pulse = 0.22 + Math.sin(time * 2.2 + phase) * 0.1;
  ctx.globalAlpha = pulse;
  blob(x, y - 8 * s, 30 * s, 22 * s, color);
  ctx.globalAlpha = pulse * 0.6;
  blob(x, y - 8 * s, 44 * s, 32 * s, color);
  ctx.globalAlpha = 1;
  poly([x - 18 * s, y, x - 14 * s, y - 16 * s, x - 2 * s, y - 24 * s, x + 14 * s, y - 18 * s, x + 18 * s, y], '#141030', color, 3);
  poly([x - 2 * s, y - 24 * s, x + 14 * s, y - 18 * s, x + 4 * s, y - 10 * s, x - 6 * s, y - 14 * s], color);
  blob(x - 8 * s, y - 10 * s, 3 * s, 2 * s, '#ffffff');
}
function drawCrystal(x: number, y: number, s: number, color: string, phase: number): void {
  ctx.globalAlpha = 0.25 + Math.sin(time * 1.6 + phase) * 0.1;
  blob(x, y - 30 * s, 40 * s, 44 * s, color);
  ctx.globalAlpha = 1;
  for (const [ox, h, w] of [[-14, 46, 9], [0, 70, 12], [14, 40, 8]]) {
    poly([x + (ox - w) * s, y, x + (ox - w) * s, y - (h - 12) * s, x + ox * s, y - h * s, x + (ox + w) * s, y - (h - 12) * s, x + (ox + w) * s, y], '#18123a', color, 3);
    poly([x + ox * s, y - h * s, x + (ox + w) * s, y - (h - 12) * s, x + (ox + w) * s, y, x + ox * s, y], color);
  }
}

function drawGround(cam: Vec): void {
  const half = worldHalf();
  const th = THEMES[mapKind()];
  const kind = mapKind();
  ctx.fillStyle = th.outside;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = th.ground;
  ctx.fillRect(-half, -half, half * 2, half * 2);

  // Scenery on a fixed grid, only the cells on screen.
  const g = 90;
  const vw = W / scale / 2 + g;
  const vh = H / scale / 2 + g + 60;
  const x0 = Math.floor((cam.x - vw) / g);
  const x1 = Math.ceil((cam.x + vw) / g);
  const y0 = Math.floor((cam.y - vh) / g);
  const y1 = Math.ceil((cam.y + vh) / g);
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const r = hash(gx, gy);
      const x = gx * g + hash(gy, gx) * g;
      const y = gy * g + hash(gx + 7, gy) * g;
      const ph = r * 40;
      const inside = Math.abs(x) < half - 10 && Math.abs(y) < half - 10;
      if (!inside) {
        if (kind === 'grass' && r < 0.5) drawTree(x, y, 0.8 + r);
        else if (kind === 'ice' && r < 0.45) drawGlacier(x, y, 0.8 + r);
        else if (kind === 'lava') {
          if (r < 0.22) drawObsidian(x, y, 1.2 + r * 2);
          else if (r > 0.8) blob(x, y, 8, 5, `rgba(255,224,138,${0.5 + Math.sin(time * 3 + ph) * 0.3})`);
        } else if (kind === 'neon') {
          if (r < 0.4) blob(x, y, 1.6, 1.6, `rgba(255,255,255,${0.4 + Math.sin(time * 2 + ph) * 0.3})`);
          else if (r > 0.9) drawCrystal(x, y, 0.8, NEON[Math.floor(r * 50) % NEON.length], ph);
        }
        continue;
      }
      if (Math.hypot(x, y) < baseR() + 40) continue;
      if (kind === 'grass') {
        if (r < 0.28) drawTuft(x, y);
        else if (r < 0.36) drawFlower(x, y, r < 0.32 ? '#fff' : '#ffd1e8');
        else if (r < 0.39) blob(x, y, 14, 9, '#a7a39a', '#6d6a63');
        else if (r < 0.46) drawBush(x, y, 0.8 + (r - 0.39) * 5, r < 0.42);
        else if (r < 0.52) drawFern(x, y, 0.9 + (r - 0.46) * 4);
        else if (r < 0.55) drawFlower(x, y, '#9fd0ff');
        else if (r > 0.93) drawTree(x, y, 0.75 + (r - 0.93) * 5);
      } else if (kind === 'ice') {
        if (r < 0.14) drawDrift(x, y, 0.8 + r * 3);
        else if (r < 0.22) drawIceCrystal(x, y);
        else if (r < 0.26) blob(x, y, 22, 10, '#cfe9f8', '#a5cfe8');
        else if (r > 0.9) drawGlacier(x, y, 0.6 + (r - 0.9) * 4);
      } else if (kind === 'lava') {
        if (r < 0.12) drawObsidian(x, y, 0.7 + r * 3);
        else if (r < 0.2) drawLavaCrack(x, y, ph);
        else if (r < 0.24) blob(x, y, 5, 3, '#5c4a48');
        else if (r > 0.9) drawLavaPool(x, y, 0.8 + (r - 0.9) * 4, ph);
      } else {
        if (r < 0.16) drawGlowRock(x, y, 0.7 + r * 2, NEON[Math.floor(r * 97) % NEON.length], ph);
        else if (r < 0.2) blob(x, y, 2.5, 2.5, NEON[Math.floor(r * 131) % NEON.length]);
        else if (r > 0.96) drawCrystal(x, y, 0.7, NEON[Math.floor(r * 71) % NEON.length], ph);
      }
    }
  }

  // Edge of the area.
  ctx.strokeStyle = th.fence;
  ctx.lineWidth = 8;
  ctx.setLineDash([24, 12]);
  ctx.strokeRect(-half, -half, half * 2, half * 2);
  ctx.setLineDash([]);

  // The base: a nest with a ring of rocks.
  const br = baseR();
  ctx.fillStyle = th.nest;
  ctx.beginPath();
  ctx.arc(BASE.x, BASE.y, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(BASE.x, BASE.y, br * 0.6, 0, Math.PI * 2);
  ctx.fill();
  const n = Math.round(br / 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? th.rockA : th.rockB;
    ctx.strokeStyle = th.rockLine;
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
  ctx.fillStyle = th.label;
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BASE', BASE.x, BASE.y + br - 22);

  // The barrier: a shimmering bubble wall that cracks as it's hit.
  if (barrierBroken > 0) {
    ctx.strokeStyle = `rgba(255,90,90,${0.35 + Math.sin(time * 18) * 0.2})`;
    ctx.lineWidth = 5;
    ctx.setLineDash([10, 26]);
    ctx.beginPath();
    ctx.arc(BASE.x, BASE.y, br + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    const k = barrierHits / RULES.barrierHits;
    ctx.strokeStyle = `rgba(140,220,255,${0.25 + 0.35 * k + Math.sin(time * 3) * 0.08})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(BASE.x, BASE.y, br + 6, 0, Math.PI * 2);
    ctx.stroke();
    // Cracks show up as the barrier weakens.
    const cracks = Math.floor((1 - k) * 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < cracks; i++) {
      const a = i * 2.39996;
      const cx = BASE.x + Math.cos(a) * (br + 6);
      const cy = BASE.y + Math.sin(a) * (br + 6);
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 6);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 6, cy - 9);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 2, cy + 9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Falling snow on Cold Ice, drawn over everything in screen space. */
function drawWeather(): void {
  if (mapKind() !== 'ice') return;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 70; i++) {
    const sx = (hash(i, 3) * W + Math.sin(time + i) * 20 + time * 15) % W;
    const sy = (hash(i, 9) * H + time * (40 + hash(i, 1) * 40)) % H;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.5 + hash(i, 5) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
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
  const crowd = humans.length > 120; // skip the little extras when the field is packed
  for (const h of humans) {
    list.push({
      y: h.y,
      draw: () => {
        const big = h.kind === 'strong' ? 1.35 : h.kind === 'gold' ? 1.1 : 1;
        shadow(h.x, h.y, 16 * big);
        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.kind === 'gold') drawGoldGlow(ctx, time + h.x * 0.01);
        ctx.scale(h.face * big, big);
        const look = humanLookFor(h.kind, humanLook(h.look));
        drawHuman(ctx, look, h.walk, h.swing, h.hurtT > 0);
        if (h.kind === 'strong') drawMuscles(ctx, look.skin, h.hurtT > 0);
        ctx.restore();
        if (h.hp < h.maxHp && (!crowd || h.kind !== 'normal' || h.hp < h.maxHp * 0.99)) {
          drawBar(h.x, h.y - 78 * big, 30 * big, h.hp / h.maxHp, h.kind === 'gold' ? '#ffd23c' : '#ff6b6b');
        }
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
        drawDino(ctx, HELPER_LOOK, { walk: h.walk, mouth: h.biteT > 0 ? 1 : 0, flash: h.hurtT > 0 });
        ctx.restore();
        if (h.hp < RULES.helperHealth) drawBar(h.x, h.y - 62, 30, h.hp / RULES.helperHealth, '#4ade80');
      },
    });
  }
  for (const t of turretList) {
    list.push({
      y: t.y,
      draw: () => {
        shadow(t.x, t.y, 24);
        ctx.save();
        ctx.translate(t.x, t.y);
        drawDinoTurret(ctx, t.aim, t.firing > 0, time);
        ctx.restore();
      },
    });
  }
  for (const p of players) {
    if (p.dead) continue;
    list.push({
      y: p.y,
      draw: () => {
        const s = 1 + morph * 0.12;
        shadow(p.x, p.y, 30 * s);
        if (morph >= 3) {
          ctx.fillStyle = `rgba(200,150,255,${0.18 + Math.sin(time * 4) * 0.08})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y - 35 * s, 55 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(p.face * s, s);
        drawDino(ctx, MORPH_LOOKS[morph], {
          walk: p.walk,
          mouth: p.biteT > 0 ? 1 : 0,
          flash: p.hurtT > 0,
        });
        ctx.restore();
        drawBar(p.x, p.y - 92 * s, 50, p.hp / maxHp(), inBase(p) ? '#7dff8a' : '#4ade80');
        if (players.length > 1) drawTag(p, p.x, p.y - 100 * s);
      },
    });
  }
  list.sort((a, b) => a.y - b.y);
  for (const d of list) d.draw();
  for (const t of turretList) {
    if (t.firing <= 0) continue;
    ctx.save();
    ctx.translate(t.x, t.y - 50);
    ctx.rotate(t.aim);
    drawFlame(ctx, RULES.turretRange - 40, time);
    ctx.restore();
  }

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
    } else if (f.kind === 'crack') {
      ctx.strokeStyle = `rgba(255,90,90,${1 - k})`;
      ctx.lineWidth = 14 * (1 - k) + 2;
      ctx.beginPath();
      ctx.arc(f.x, f.y, baseR() + 6 + k * 80, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${1 - k})`;
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(120,0,0,${1 - k})`;
      ctx.strokeText('CRASH!', f.x, f.y - baseR() - 30 - k * 20);
      ctx.fillText('CRASH!', f.x, f.y - baseR() - 30 - k * 20);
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

const TAG_COLORS = ['#ff7a2f', '#3b9bff', '#b05cff', '#2fbf71', '#ff4fa3', '#d4a20a', '#1fb5b5', '#8a6a4a'];
const tagColor = (p: Player) => TAG_COLORS[p.id % TAG_COLORS.length];
/** "You" over your own dino and a player number over friends, so you can tell them apart. */
function drawTag(p: Player, x: number, y: number): void {
  const text = p === player ? 'YOU' : `P${p.id + 1}`;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = tagColor(p);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 18, w, 20, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x, y - 3);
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
/** Wave humans still to beat. A guest only sees humans near it, so the host sends the count. */
let guestWaveLeft = 0;
const waveLeft = () => (net.role === 'guest' ? guestWaveLeft : waveQueue + humans.filter((h) => h.wave).length);
function wavePillText(): string {
  const live = waveLeft();
  if (live > 0) return `Wave ${waveNo}/${RULES.wavesPerMap}: ${live} left`;
  if (waveNo >= RULES.wavesPerMap) return 'Map cleared!';
  const t = Math.ceil(waveT);
  return `Wave ${waveNo + 1} in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function updateHud(): void {
  const atBase = !player.dead && inBase(player);
  const waveLabel = wavePillText();
  const meat = player.meat;
  const key = `${Math.ceil(player.hp)}|${maxHp()}|${meat}|${players.length}|${coins}|${atBase}|${baseHp}|${waveLabel}|${barrierBroken > 0}|${mapNo}`;
  if (key === hudKey) return;
  hudKey = key;
  $('baseText').textContent = fmt(baseHp);
  const baseBar = $('hud').querySelector('.base .bar i') as HTMLElement;
  baseBar.style.width = `${(baseHp / RULES.baseMaxHp) * 100}%`;
  baseBar.style.background = barrierBroken > 0 ? '#e5484d' : '#3b9bff';
  $('mapText').textContent = mapName();
  $('waveText').textContent = waveLabel;
  $('hpText').textContent = `${Math.ceil(player.hp)}/${maxHp()}`;
  ($('hud').querySelector('.hp .bar i') as HTMLElement).style.width = `${(player.hp / maxHp()) * 100}%`;
  $('meatText').textContent = fmt(meat);
  $('coinText').textContent = fmt(coins);
  $('inviteText').textContent = players.length > 1 ? String(players.length) : net.role === 'guest' ? '' : 'Friends';
  shopBtn.hidden = !atBase;
  sellBtn.hidden = !atBase || meat === 0;
  sellBtn.innerHTML = `Sell ${fmt(meat)} ${MEAT_SVG} → ${fmt(meat * RULES.coinsPerMeat)} ${COIN_SVG}`;
  helpEl.hidden = !atBase;
  helpEl.textContent = atBase ? (barrierBroken > 0 ? 'Barrier is down! Your base is not safe!' : 'Safe in your base. Healing!') : '';
  if (!atBase && !shopEl.hidden) closeShop();
}

// ---------------------------------------------------------------------------
// Playing with friends. The device that invites runs the world (the host). Each friend's
// device moves its own dino and tells the host where it is and when it bites; the host
// sends back what's near that dino about 15 times a second.
// ---------------------------------------------------------------------------
type GuestMsg =
  | { t: 'hi' }
  | { t: 'me'; x: number; y: number; f: 1 | -1; m: boolean; a: boolean; n: number }
  | { t: 'atk' }
  | { t: 'sell' }
  | { t: 'buy'; id: string; many: boolean };
interface Snap {
  t: 's';
  /** coins, morph, area, mapNo, waveNo, waveT, wave humans left, baseHp, barrierHits, barrierBroken, turrets, helpers, waveEvery */
  g: number[];
  /** hp, dead, meat, spawnN, x, y, hurt */
  you: number[];
  P: number[][];
  H: number[][];
  D: number[][];
  M: number[];
  T: number[][];
  F: [number, number, number, number, number, string?, string?][];
  E: NetEvent[];
}
type HostMsg = { t: 'welcome'; id: number; x: number; y: number } | { t: 'full' } | Snap;
const MAX_PLAYERS = 8;

const SNAP_EVERY = 1 / 15;
const VIEW = 1300; // how far from a friend's dino the host sends humans, helpers and meat
const FX_KINDS: Fx['kind'][] = ['poof', 'ring', 'text', 'crack'];
const KINDS: HumanKind[] = ['normal', 'strong', 'gold'];
let snapT = 0;
const r1 = (n: number) => Math.round(n);
const r2 = (n: number) => Math.round(n * 100) / 100;

// --- Host side ---

async function hostGame(): Promise<void> {
  if (net.room || net.role === 'guest') return;
  const room = await openRoom();
  net.room = room;
  net.role = 'host';
  room.onLink((link) => {
    let p: Player | null = null;
    link.onMessage((raw) => {
      const m = raw as GuestMsg;
      if (m.t === 'hi') {
        if (p) return;
        if (players.length >= MAX_PLAYERS) {
          link.send({ t: 'full' } satisfies HostMsg);
          setTimeout(() => link.close(), 500);
          return;
        }
        // The lowest free number, so a friend who rejoins gets P2 back rather than P9.
        let id = 1;
        while (players.some((o) => o.id === id)) id++;
        const np = newPlayer(id);
        p = np;
        players.push(np);
        net.links.set(link, np);
        link.send({ t: 'welcome', id: np.id, x: np.x, y: np.y } satisfies HostMsg);
        snapT = 0;
        toast(`P${np.id + 1} joined the hunt!`);
        sfx.roar();
        renderInvite();
        return;
      }
      if (p) fromGuest(p, m);
    });
    link.onClose(() => {
      if (!p) return;
      const gone = p;
      players = players.filter((x) => x !== gone);
      net.links.delete(link);
      toast(`P${gone.id + 1} left the game.`);
      renderInvite();
    });
  });
}

function fromGuest(p: Player, m: GuestMsg): void {
  if (m.t === 'me') {
    // Ignore where a dino says it is while it's knocked out or from before it respawned.
    if (p.dead || m.n !== p.spawnN || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    p.x = m.x;
    p.y = m.y;
    clampWorld(p);
    p.face = m.f === -1 ? -1 : 1;
    p.moving = !!m.m;
    p.atkHeld = !!m.a;
  } else if (m.t === 'atk') {
    playerAttack(p);
  } else if (m.t === 'sell') {
    if (inBase(p)) sellMeat(p);
  } else if (m.t === 'buy') {
    if (inBase(p) && typeof m.id === 'string') buyItem(p, m.id, !!m.many);
  }
}

function sendSnaps(): void {
  const newFx = fx.filter((f) => !f.sent);
  for (const f of newFx) f.sent = true;
  const events = outEvents;
  outEvents = [];
  const g = [coins, morph, area, mapNo, waveNo, r2(waveT), waveLeft(), baseHp, barrierHits, r2(barrierBroken), turrets, helpers.length, waveEvery];
  const T = turretList.map((t) => [r2(t.aim), t.firing > 0 ? 1 : 0]);
  for (const [link, me] of net.links) {
    const near = (v: Vec) => Math.abs(v.x - me.x) < VIEW && Math.abs(v.y - me.y) < VIEW;
    const snap: Snap = {
      t: 's',
      g,
      you: [r2(me.hp), me.dead > 0 ? 1 : 0, me.meat, me.spawnN, r1(me.x), r1(me.y), me.hurtT > 0 ? 1 : 0],
      P: players.filter((o) => o !== me).map((o) => [o.id, r1(o.x), r1(o.y), o.face, o.walk > 0 ? 1 : 0, o.biteT > 0 ? 1 : 0, o.hurtT > 0 ? 1 : 0, r2(o.hp), o.dead > 0 ? 1 : 0]),
      H: humans.filter(near).map((h) => [h.id, r1(h.x), r1(h.y), KINDS.indexOf(h.kind), h.look, h.face, h.walk > 0 ? 1 : 0, r2(h.swing), h.hurtT > 0 ? 1 : 0, r2(h.hp / h.maxHp), h.wave ? 1 : 0]),
      D: helpers.filter(near).map((d) => [d.id, r1(d.x), r1(d.y), d.face, d.walk > 0 ? 1 : 0, d.biteT > 0 ? 1 : 0, d.hurtT > 0 ? 1 : 0, r2(d.hp / RULES.helperHealth)]),
      M: meats.filter(near).flatMap((m) => [r1(m.x), r1(m.y)]),
      T,
      F: newFx.filter(near).map((f) => [FX_KINDS.indexOf(f.kind), r1(f.x), r1(f.y), r2(f.t), f.life, f.text, f.color]),
      E: events.filter((e) => e.to === undefined || e.to === me.id),
    };
    link.send(snap);
  }
}

// --- Guest side ---

let sendT = 0;
let gameFull = false;
let lastSent = '';

async function joinGame(code: string): Promise<void> {
  const msg = $('joinMsg');
  msg.textContent = 'Looking for the game…';
  $<HTMLButtonElement>('joinGo').disabled = true;
  let link: Link;
  try {
    link = await joinRoom(code);
  } catch (err) {
    msg.textContent = `Couldn't join: ${(err as Error).message || 'no game with that code'}. Check the code and try again.`;
    $<HTMLButtonElement>('joinGo').disabled = false;
    return;
  }
  net.role = 'guest';
  net.host = link;
  link.onMessage((raw) => {
    const m = raw as HostMsg;
    if (m.t === 'welcome') {
      player = newPlayer(m.id);
      player.x = m.x;
      player.y = m.y;
      players = [player];
      humans = [];
      helpers = [];
      meats = [];
      fx = [];
      $('join').hidden = true;
      start();
      showToast(`You joined as P${m.id + 1}!`);
    } else if (m.t === 'full') {
      gameFull = true;
    } else if (m.t === 's') {
      applySnap(m);
    }
  });
  link.onClose(() => {
    running = false;
    shopEl.hidden = true;
    hud.hidden = true;
    atkBtn.hidden = shopBtn.hidden = sellBtn.hidden = helpEl.hidden = true;
    $('join').hidden = false;
    $('joinGo').hidden = true;
    $('joinCode').hidden = true;
    msg.textContent = gameFull ? `That game is full (${MAX_PLAYERS} players).` : "Your friend's game ended or the connection dropped.";
    $('joinBack').textContent = 'Back to the start';
  });
  link.send({ t: 'hi' } satisfies GuestMsg);
}

/** Keep a thing from the host, sliding it to where the host says it is. */
function syncList<T extends Smooth & Vec & { id: number }>(old: T[], rows: number[][], make: (row: number[]) => T, apply: (o: T, row: number[]) => void): T[] {
  const byId = new Map(old.map((o) => [o.id, o]));
  return rows.map((row) => {
    let o = byId.get(row[0]);
    if (!o) {
      o = make(row);
      o.x = row[1];
      o.y = row[2];
    }
    o.tx = row[1];
    o.ty = row[2];
    apply(o, row);
    return o;
  });
}

let shopKey = '';
let guestHelperCount = 0;
function applySnap(m: Snap): void {
  const oldTurrets = `${turrets}|${area}`;
  [coins, morph, area, mapNo, waveNo, waveT, guestWaveLeft, baseHp, barrierHits, barrierBroken, turrets] = m.g;
  waveEvery = m.g[12];
  const helperCount = m.g[11];
  const [hp, dead, meat, spawnN, x, y, hurt] = m.you;
  player.hp = hp;
  player.dead = dead;
  player.meat = meat;
  if (hurt) player.hurtT = 0.15;
  if (spawnN !== player.spawnN) {
    player.spawnN = spawnN;
    player.x = x;
    player.y = y;
  }
  const others = syncList(
    players.filter((p) => p !== player),
    m.P,
    (row) => newPlayer(row[0]),
    (o, row) => {
      o.face = row[3] === -1 ? -1 : 1;
      o.moving = !!row[4];
      if (row[5]) o.biteT = 0.15;
      if (row[6]) o.hurtT = 0.15;
      o.hp = row[7];
      o.dead = row[8];
    },
  );
  players = [player, ...others].sort((a, b) => a.id - b.id);
  humans = syncList(
    humans,
    m.H,
    (row) => ({ ...makeHuman({ x: row[1], y: row[2] }, false), id: row[0] }),
    (h, row) => {
      h.kind = KINDS[row[3]] ?? 'normal';
      h.look = row[4];
      h.face = row[5] === -1 ? -1 : 1;
      h.moving = !!row[6];
      h.swing = row[7];
      if (row[8]) h.hurtT = 0.15;
      h.maxHp = 1;
      h.hp = row[9];
      h.wave = !!row[10];
    },
  );
  const shown = syncList(
    helpers,
    m.D,
    (row) => ({ ...newHelper(), id: row[0] }),
    (d, row) => {
      d.face = row[3] === -1 ? -1 : 1;
      d.moving = !!row[4];
      if (row[5]) d.biteT = 0.15;
      if (row[6]) d.hurtT = 0.15;
      d.hp = row[7] * RULES.helperHealth;
    },
  );
  // The shop counts every helper, but only the ones nearby are drawn.
  helpers = shown;
  guestHelperCount = helperCount;
  meats = [];
  for (let i = 0; i + 1 < m.M.length; i += 2) meats.push({ x: m.M[i], y: m.M[i + 1], vx: 0, vy: 0, age: 1 });
  if (oldTurrets !== `${turrets}|${area}`) layoutTurrets();
  m.T.forEach(([aim, firing], i) => {
    const t = turretList[i];
    if (!t) return;
    t.aim = aim;
    if (firing) t.firing = 0.15;
  });
  for (const [k, fx_x, fx_y, t, life, text, color] of m.F) {
    fx.push({ kind: FX_KINDS[k] ?? 'text', x: fx_x, y: fx_y, t, life, text, color, sent: true });
  }
  for (const e of m.E) {
    if (e.k === 'toast') showToast(e.a);
    else if (e.k === 'banner') banner(e.a, e.b ?? '');
    else if (e.k === 'sfx' && e.a in sfx) sfx[e.a as SoundName]();
  }
  const key = `${coins}|${player.meat}|${morph}|${area}|${turrets}|${helperCount}`;
  if (key !== shopKey) {
    shopKey = key;
    if (!shopEl.hidden) renderShop();
  }
}

function guestUpdate(dt: number): void {
  time += dt;
  moveMe(dt);
  player.atkCd -= dt;
  player.biteT -= dt;
  player.hurtT -= dt;
  if (attackHeld) playerAttack();
  const k = Math.min(1, dt * 12);
  const slide = (o: Smooth & Vec & { walk: number }) => {
    if (o.tx !== undefined && o.ty !== undefined) {
      o.x += (o.tx - o.x) * k;
      o.y += (o.ty - o.y) * k;
    }
    o.walk = o.moving ? o.walk + dt : 0;
  };
  for (const p of players) {
    if (p === player) continue;
    slide(p);
    p.biteT -= dt;
    p.hurtT -= dt;
  }
  for (const h of humans) {
    slide(h);
    h.hurtT -= dt;
  }
  for (const d of helpers) {
    slide(d);
    d.biteT -= dt;
    d.hurtT -= dt;
  }
  for (const t of turretList) t.firing = Math.max(0, t.firing - dt);
  for (const f of fx) f.t += dt;
  fx = fx.filter((f) => f.t < f.life);
  sendT -= dt;
  if (sendT <= 0 && net.host) {
    sendT = 0.05;
    const msg: GuestMsg = { t: 'me', x: r1(player.x), y: r1(player.y), f: player.face, m: player.walk > 0, a: attackHeld, n: player.spawnN };
    const key = JSON.stringify(msg);
    if (key !== lastSent) {
      lastSent = key;
      net.host.send(msg);
    }
  }
}

// --- Invite panel ---

const inviteLink = (code: string) => {
  const u = new URL(location.origin + location.pathname);
  u.searchParams.set('join', code);
  if (new URLSearchParams(location.search).get('net') === 'tabs') u.searchParams.set('net', 'tabs');
  return u.toString();
};

function renderInvite(): void {
  const code = net.room?.code;
  if (net.role === 'guest') {
    $('inviteLead').textContent = 'You are playing in a friend\'s game.';
    $('inviteCode').textContent = '';
    $('inviteHow').textContent = 'Their base, coins, helpers and waves are shared by everyone.';
    $('inviteShare').hidden = true;
  } else if (code) {
    $('inviteLead').textContent = 'Friends open Dino Roar on their own phone, tap “Join a friend\'s game” and type:';
    $('inviteCode').textContent = code;
    $('inviteHow').textContent = `Or they can open ${inviteLink(code).replace(/^https?:\/\//, '')}`;
    $('inviteShare').hidden = false;
  }
  const others = players.filter((p) => p !== player);
  $('inviteWho').textContent = others.length
    ? `Playing now: you${others.map((p) => `, P${p.id + 1}`).join('')}. Coins, helpers, turrets, morphs and the base are shared. Each dino carries its own meat.`
    : code
      ? `Up to ${MAX_PLAYERS} players. Waiting for friends… Keep this game open while you play together.`
      : '';
}

$('invite').addEventListener('click', () => {
  $('invitePanel').hidden = false;
  renderInvite();
  if (net.role === 'solo' && !net.room) {
    hostGame().then(renderInvite, (err: Error) => {
      $('inviteLead').textContent = `Couldn't open your game to friends (${err.message || 'no connection'}). Try again in a moment.`;
    });
  }
});
$('inviteClose').addEventListener('click', () => ($('invitePanel').hidden = true));
$('inviteShare').addEventListener('click', () => {
  const code = net.room?.code;
  if (!code) return;
  const url = inviteLink(code);
  if (navigator.share) navigator.share({ title: 'Dino Roar', text: `Join my Dino Roar game! Code: ${code}`, url }).catch(() => {});
  else navigator.clipboard?.writeText(url).then(() => showToast('Link copied!'), () => {});
});

// ---------------------------------------------------------------------------
// Main loop.
// ---------------------------------------------------------------------------
const cam: Vec = { x: player.x, y: player.y };
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (running) {
    if (net.role === 'guest') guestUpdate(dt);
    else update(dt);
  }
  if (net.role === 'host' && net.links.size) {
    snapT -= dt;
    if (snapT <= 0) {
      snapT = SNAP_EVERY;
      sendSnaps();
    }
  }
  cam.x += (player.x - cam.x) * Math.min(1, dt * 8);
  cam.y += (player.y - 30 - cam.y) * Math.min(1, dt * 8);
  drawGround(cam);
  drawWorld(cam);
  drawWeather();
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

/** Seconds, as words: 30 seconds, 1 minute, 2 minutes 30 seconds. */
function fmtSecs(secs: number): string {
  const m = Math.floor(secs / 60);
  const sec = secs % 60;
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (!m) return part(sec, 'second');
  return sec ? `${part(m, 'minute')} ${part(sec, 'second')}` : part(m, 'minute');
}
const waveNum = $<HTMLInputElement>('waveNum');
const waveUnit = $<HTMLSelectElement>('waveUnit');
function showWavePick(): void {
  const mins = waveEvery >= 60 && waveEvery % 60 === 0;
  waveUnit.value = mins ? '60' : '1';
  waveNum.value = String(mins ? waveEvery / 60 : waveEvery);
  $('waveHow').textContent = fmtSecs(waveEvery);
}
showWavePick();
/** Reads the "Waves every ..." box on the title screen. */
function readWavePick(): void {
  const n = parseFloat(waveNum.value);
  if (!Number.isFinite(n) || n <= 0) return showWavePick();
  const secs = Math.min(RULES.maxWaveEvery, Math.max(RULES.minWaveEvery, Math.round(n * Number(waveUnit.value))));
  if (secs !== waveEvery) {
    waveEvery = secs;
    waveT = waveEvery; // start the countdown over with the new time
    writeSave();
  }
  showWavePick();
}
waveNum.addEventListener('change', readWavePick);
waveUnit.addEventListener('change', readWavePick);

function start(): void {
  unlockAudio();
  if (net.role !== 'guest') readWavePick();
  titleEl.hidden = true;
  hud.hidden = false;
  atkBtn.hidden = false;
  running = true;
  hudKey = '';
  sfx.roar();
}
$('play').addEventListener('click', start);
const joinCode = $<HTMLInputElement>('joinCode');
function openJoin(code = ''): void {
  unlockAudio();
  titleEl.hidden = true;
  $('join').hidden = false;
  joinCode.value = code;
  $('joinMsg').textContent = '';
  joinCode.focus();
}
$('joinOpen').addEventListener('click', () => openJoin());
joinCode.addEventListener('input', () => (joinCode.value = cleanCode(joinCode.value)));
const tryJoin = () => {
  unlockAudio();
  const code = cleanCode(joinCode.value);
  if (code.length !== 4) {
    $('joinMsg').textContent = 'The code is 4 letters.';
    return;
  }
  void joinGame(code);
};
$('joinGo').addEventListener('click', tryJoin);
joinCode.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') tryJoin();
});
$('joinBack').addEventListener('click', () => {
  if (net.role === 'guest') {
    location.href = location.pathname; // start fresh in your own world
    return;
  }
  $('join').hidden = true;
  titleEl.hidden = false;
});
const joinParam = new URLSearchParams(location.search).get('join');
if (joinParam) openJoin(cleanCode(joinParam));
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
      return { coins, meat: player.meat, role: net.role, players: players.length, waveEvery, morph, area, mapNo, waveNo, waveT, waveQueue, baseHp, barrierBroken, turrets, hp: player.hp, maxHp: maxHp(), humans: humans.length, helpers: helpers.length, player: { ...player } };
    },
    give(c: number) {
      coins += c;
    },
    teleport(x: number, y: number) {
      player.x = x;
      player.y = y;
    },
    humans: () => humans,
    /** Jump the wave timer: __dino.wave() starts the next wave now. */
    wave() {
      waveT = 0.01;
    },
    nextMap,
    setBase(hp: number) {
      baseHp = hp;
    },
    meats: () => meats,
  };
}
