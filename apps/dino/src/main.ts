import './style.css';
import { icon, realize, surfaces } from './icons';
import { boulder, fillOf, finish, glow, outline, puff, shadow as softShadow, solid, sphere, tree, tube, type Material } from './real';
import {
  COIN_PIC,
  HELPER_LOOK,
  LOGO_PIC,
  MEAT_PIC,
  MORPH_LOOKS,
  drawBoss,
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
import { weather, type Mood } from './levels';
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

  // --- To make the hunt last longer ---
  teethCost: 150, // each level doubles your damage and your helpers' damage
  teethGrow: 1.22,
  toughCost: 120, // each level: more health for you and your helpers
  toughGrow: 1.35,
  toughHealth: 25,
  maxTough: 12,
  wallCost: 200, // each level: the barrier takes more hits
  wallGrow: 1.5,
  wallHits: 10,
  maxWall: 8,
  legsCost: 150,
  legsGrow: 1.8,
  maxLegs: 5,
  /** Every map ends with a boss that walks on at the end of wave 5. */
  boss: { health: 60, baseDamage: 5, youDamage: 3, meat: 40, coins: 400 },
} as const;

type MapKind = 'grass' | 'ice' | 'lava' | 'neon' | 'desert' | 'swamp' | 'jungle' | 'moon';
const MAPS: { kind: MapKind; name: string; boss: string; mood?: Mood }[] = [
  { kind: 'grass', name: 'Grassy Hills', boss: 'Hunter Hank' },
  { kind: 'ice', name: 'Cold Ice', boss: 'Frosty Fred' },
  { kind: 'lava', name: 'Lava Lounge', boss: 'Captain Cinder' },
  { kind: 'neon', name: 'Neon Night', boss: 'DJ Smash' },
  { kind: 'desert', name: 'Dusty Desert', boss: 'Sheriff Stomp', mood: 'sand' },
  { kind: 'swamp', name: 'Soggy Swamp', boss: 'Muddy Moe', mood: 'fog' },
  { kind: 'jungle', name: 'Thunder Jungle', boss: 'Queen of Clubs', mood: 'storm' },
  { kind: 'moon', name: 'Moon Crater', boss: 'Commander Boulder' },
];

/** Jobs that pay coins. They go round and round, and each round asks for more and pays more. */
type JobKind = 'chomp' | 'sell' | 'strong' | 'wave' | 'helper' | 'gold' | 'boss';
const JOBS: { kind: JobKind; text: string; need: number; pay: number; grow: number }[] = [
  { kind: 'chomp', text: 'Beat humans', need: 10, pay: 60, grow: 40 },
  { kind: 'sell', text: 'Get meat', need: 40, pay: 80, grow: 100 },
  { kind: 'helper', text: 'Hatch helpers', need: 3, pay: 60, grow: 3 },
  { kind: 'wave', text: 'Meet waves', need: 2, pay: 150, grow: 0 },
  { kind: 'strong', text: 'Beat strong humans', need: 5, pay: 150, grow: 15 },
  { kind: 'chomp', text: 'Beat humans', need: 150, pay: 200, grow: 150 },
  { kind: 'gold', text: 'Beat gold humans', need: 2, pay: 250, grow: 2 },
  { kind: 'boss', text: 'Beat a boss', need: 1, pay: 300, grow: 0 },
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
type HumanKind = 'normal' | 'strong' | 'gold' | 'boss';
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
  teeth: number;
  tough: number;
  wall: number;
  legs: number;
  jobNo: number;
  jobGot: number;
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
    teeth: 0,
    tough: 0,
    wall: 0,
    legs: 0,
    jobNo: 0,
    jobGot: 0,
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
      teeth: num(s.teeth, 500),
      tough: num(s.tough, RULES.maxTough),
      wall: num(s.wall, RULES.maxWall),
      legs: num(s.legs, RULES.maxLegs),
      jobNo: num(s.jobNo, 100_000),
      jobGot: num(s.jobGot, 1e9),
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
let mapNo = save.mapNo; // 0 = Grassy Hills, 1 = Cold Ice, ... 8 = Grassy Hills again (harder)
let waveNo = save.waveNo; // waves started on this map
let waveT = save.waveT; // seconds until the next wave
let waveQueue = 0; // wave humans still waiting to walk on
let baseHp = save.baseHp;
let turrets = save.turrets;
let teeth = save.teeth;
let tough = save.tough;
let wall = save.wall;
let legs = save.legs;
let jobNo = save.jobNo;
let jobGot = save.jobGot;
let bossDue = false; // this map's boss still has to walk on
const wallMax = () => RULES.barrierHits + wall * RULES.wallHits;
let barrierHits: number = wallMax();
let barrierBroken = 0; // seconds left while the barrier is down
const mapKind = (): MapKind => MAPS[mapNo % MAPS.length].kind;
const bossName = () => MAPS[mapNo % MAPS.length].boss;
const mapName = () => MAPS[mapNo % MAPS.length].name + (mapNo >= MAPS.length ? ` ${Math.floor(mapNo / MAPS.length) + 1}` : '');
const healthMult = () => Math.pow(RULES.mapHealthMult, mapNo);
interface Turret extends Vec {
  aim: number;
  firing: number;
}
let turretList: Turret[] = [];

const BASE: Vec = { x: 0, y: 0 };
const maxHp = () => RULES.baseHealth + morph * RULES.morphHealth + tough * RULES.toughHealth;
const helperMax = () => RULES.helperHealth + tough * RULES.toughHealth;
const bite = () => 2 ** teeth;
const price = (first: number, grow: number, level: number) => Math.round((first * grow ** level) / 10) * 10;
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
    hp: helperMax(),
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
  const s: Save = { waveEvery, coins, meat: player.meat, morph, area, helpers: helpers.length, mapNo, waveNo, waveT, baseHp, turrets, teeth, tough, wall, legs, jobNo, jobGot };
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
    <div class="pill">${MEAT_PIC}<b id="meatText"></b></div>
    <div class="pill">${COIN_PIC}<b id="coinText"></b></div>
    <button id="invite" class="pill btn" aria-label="Play with friends">👥 <span id="inviteText">Friends</span></button>
    <button id="mute" class="pill btn" aria-label="Sound"></button>
    <div class="status">
      <div class="pill base"><span>🏰</span><div class="bar"><i></i></div><b id="baseText"></b></div>
      <div class="pill wave"><b id="mapText"></b><span id="waveText"></span></div>
      <div class="pill job"><span>🎯</span><span id="jobText"></span></div>
    </div>
  </div>
  <div id="banner" hidden></div>
  <div id="toast" hidden></div>
  <button id="shopBtn" class="bigbtn shop" hidden>🛒 Shop</button>
  <button id="sellBtn" class="bigbtn sell" hidden></button>
  <button id="atkBtn" class="bigbtn atk" hidden aria-label="Bite">CHOMP</button>
  <p id="help" hidden></p>
  <section id="title" class="screen">
    ${LOGO_PIC}
    <p class="lead">You are a T-rex. The humans are coming!</p>
    <ul class="how">
      <li>Chomp humans to get ${MEAT_PIC}</li>
      <li>Sell meat at your base for ${COIN_PIC}</li>
      <li>Buy helper T-rexes, dino turrets, a bigger area and morphs</li>
      <li>Every <span id="waveHow"></span> a huge wave attacks your base!</li>
      <li>Beat wave 5 and its boss to reach the next of 8 maps.</li>
      <li>Do the 🎯 jobs for extra ${COIN_PIC}</li>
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
    <p class="wallet">${MEAT_PIC}<b id="shopMeat"></b> ${COIN_PIC}<b id="shopCoins"></b></p>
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
if (coins || player.meat || morph || area || helpers.length || mapNo || waveNo || turrets || teeth || jobNo) {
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

/** The job you're on now. Later rounds ask for more and pay more. */
function job(n = jobNo): { kind: JobKind; text: string; need: number; pay: number } {
  const j = JOBS[n % JOBS.length];
  const round = Math.floor(n / JOBS.length);
  return { kind: j.kind, text: j.text, need: j.need + j.grow * round, pay: Math.round(j.pay * (1 + round * 0.75)) };
}
function didJob(kind: JobKind, n = 1): void {
  const j = job();
  if (j.kind !== kind || n <= 0) return;
  jobGot += n;
  if (jobGot < j.need) return;
  jobNo++;
  jobGot = 0;
  coins += j.pay;
  toast(`Job done! +${fmt(j.pay)} coins. Next: ${job().text} (${fmt(job().need)})`);
  sound('coin');
}

function makeHuman(p: Vec, wave: boolean, kind = rollKind()): Human {
  const mult = kind === 'boss' ? RULES.boss.health : kind === 'gold' ? RULES.gold.health : kind === 'strong' ? RULES.strong.health : 1;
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
function spawnWaveHuman(kind?: HumanKind): void {
  const half = worldHalf() - 30;
  let p: Vec = { x: 0, y: 0 };
  for (let tries = 0; tries < 10; tries++) {
    const t = Math.random() * 2 - 1;
    const side = Math.floor(Math.random() * 4);
    p = side === 0 ? { x: t * half, y: -half } : side === 1 ? { x: t * half, y: half } : side === 2 ? { x: -half, y: t * half } : { x: half, y: t * half };
    if (players.every((pl) => dist(p, pl) > 380)) break;
  }
  humans.push(makeHuman(p, true, kind));
}

/** The boss of the map comes last, once the rest of wave 5 is on the field. */
function spawnBoss(): void {
  bossDue = false;
  spawnWaveHuman('boss');
  banner(`${bossName()}!`, `The boss of ${mapName()} is here!`);
  sound('roar');
}

function hitHuman(h: Human, dmg: number, byPlayer: Player | null, quiet = false): void {
  if (h.hp <= 0) return;
  h.hp -= dmg;
  h.hurtT = 0.15;
  if (!quiet) addText(h.x, h.y - 70, `-${fmt(dmg)}`, '#ffe066');
  if (h.hp <= 0) {
    fx.push({ kind: 'poof', x: h.x, y: h.y - 25, t: 0, life: 0.5 });
    if (byPlayer) sound('poof', byPlayer);
    didJob('chomp');
    if (h.kind !== 'normal') didJob(h.kind);
    if (h.kind === 'boss') {
      const prize = RULES.boss.coins * (mapNo + 1);
      coins += prize;
      banner(`${bossName()} is beaten!`, `+${fmt(prize)} coins`);
      sound('roar');
    }
    const drops = h.kind === 'boss' ? RULES.boss.meat : RULES.meatPerHuman * (h.kind === 'gold' ? 4 : h.kind === 'strong' ? 2 : 1);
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
  const dmg = RULES.damage[morph] * bite();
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
  const reach = 85 + morph * 8; // a boss is wide, so you can bite it from further out
  let best: Human | null = null;
  let bestD = reach;
  for (const h of humans) {
    const d = dist(h, p) - (h.kind === 'boss' ? 35 : 0);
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
  const speed = 210 + morph * 12 + legs * 14;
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
    didJob('sell');
    m.age = -1; // mark taken
    sound('pickup', p);
    addText(p.x, p.y - 95, '+1 🍖');
  }
}

/** A human whacks the base: it loses health and the barrier cracks a bit. */
function hitBase(h: Human): void {
  const mult = h.kind === 'boss' ? RULES.boss.baseDamage : h.kind === 'gold' ? RULES.gold.baseDamage : h.kind === 'strong' ? RULES.strong.baseDamage : 1;
  const dmg = RULES.baseHitDamage * mult;
  baseHp -= dmg;
  addText(h.x, h.y - 70, `-${fmt(dmg)}`, '#ff9a3c');
  if (barrierBroken <= 0) {
    barrierHits -= mult;
    if (barrierHits <= 0) {
      barrierBroken = RULES.barrierBreakSecs;
      barrierHits = wallMax();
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
  bossDue = false;
  barrierBroken = 0;
  barrierHits = wallMax();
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
    const speed = (95 + area * 4) * (h.kind === 'boss' ? 0.7 : h.kind === 'strong' ? 0.85 : 1);
    const dBase = dist(h, BASE);
    let moved: boolean;
    if (target) {
      moved = moveToward(h, target, speed, dt, 40);
      h.face = target.x >= h.x ? 1 : -1;
      if (td < 52 && h.atkCd <= 0) {
        h.atkCd = 1.1;
        h.swing = 1;
        const mult = h.kind === 'boss' ? RULES.boss.youDamage : h.kind === 'gold' ? RULES.gold.youDamage : h.kind === 'strong' ? RULES.strong.youDamage : 1;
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
        didJob('sell');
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
          hitHuman(prey, 5 * bite(), null, humans.length > 60);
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
  if (waveNo === RULES.wavesPerMap) bossDue = true;
  didJob('wave');
  banner(`WAVE ${waveNo}!`, `${size} humans are coming for your base!`);
  sound('roar');
}

function nextMap(): void {
  mapNo++;
  waveNo = 0;
  waveT = waveEvery;
  waveQueue = 0;
  bossDue = false;
  baseHp = RULES.baseMaxHp;
  barrierBroken = 0;
  barrierHits = wallMax();
  humans = [];
  meats = [];
  for (const p of players) respawn(p);
  const harder = mapNo === MAPS.length ? ' You beat every map! Now it gets a LOT harder!' : mapNo > MAPS.length ? ' It is a LOT harder this time!' : '';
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
  if (bossDue && waveQueue === 0) spawnBoss();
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
    buy: () => {
      helpers.push(newHelper());
      didJob('helper');
    },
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
  list.push({
    id: 'teeth',
    title: `Sharper teeth (level ${teeth + 1})`,
    desc: `You and your helpers do twice as much damage. Your bite: ${fmt(RULES.damage[morph] * bite())}, next ${fmt(RULES.damage[morph] * bite() * 2)}.`,
    cost: price(RULES.teethCost, RULES.teethGrow, teeth),
    buy: () => void teeth++,
  });
  list.push({
    id: 'tough',
    title: `Tougher skin (${tough}/${RULES.maxTough})`,
    desc: `+${RULES.toughHealth} health for you and every helper.`,
    cost: price(RULES.toughCost, RULES.toughGrow, tough),
    done: tough >= RULES.maxTough ? 'Your skin is as hard as rock!' : undefined,
    buy: () => {
      tough++;
      for (const p of players) p.hp = maxHp();
      for (const h of helpers) h.hp = helperMax();
    },
  });
  list.push({
    id: 'wall',
    title: `Stronger barrier (${wall}/${RULES.maxWall})`,
    desc: `Your barrier takes ${wallMax()} hits before it breaks. Next ${wallMax() + RULES.wallHits}.`,
    cost: price(RULES.wallCost, RULES.wallGrow, wall),
    done: wall >= RULES.maxWall ? 'The strongest barrier there is!' : undefined,
    buy: () => {
      wall++;
      barrierHits = wallMax();
    },
  });
  list.push({
    id: 'legs',
    title: `Faster legs (${legs}/${RULES.maxLegs})`,
    desc: 'Run faster than the humans can.',
    cost: price(RULES.legsCost, RULES.legsGrow, legs),
    done: legs >= RULES.maxLegs ? 'Nobody can catch you now!' : undefined,
    buy: () => void legs++,
  });
  const next = morph + 1;
  list.push({
    id: 'morph',
    title: morph >= RULES.maxMorphs ? 'Morphs' : `Morph ${next}`,
    desc:
      next === 3
        ? `+${RULES.morphHealth} health, and your chomp becomes a big ROAR that hits every human close by.`
        : `+${RULES.morphHealth} health and you do ${fmt((RULES.damage[next] ?? 15) * bite())} damage (now ${fmt(RULES.damage[morph] * bite())}).`,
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
  sell.innerHTML = `<div><h3>Sell meat</h3><p>1 ${MEAT_PIC} = ${RULES.coinsPerMeat} ${COIN_PIC}</p></div>`;
  const sb = document.createElement('button');
  sb.className = 'buy';
  sb.disabled = meat === 0;
  sb.innerHTML = meat ? `Sell all ${fmt(meat)} for ${fmt(meat * RULES.coinsPerMeat)} ${COIN_PIC}` : 'No meat';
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
      b.innerHTML = `${fmt(it.cost)} ${COIN_PIC}`;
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
  desert: { outside: '#c79a5a', ground: '#e2bd7c', fence: '#8a6a40', nest: '#f0d8a4', rockA: '#b98a58', rockB: '#cfa06c', rockLine: '#7a5632', label: '#5b3a1a' },
  swamp: { outside: '#2f3a26', ground: '#5c6b3e', fence: '#4a3c28', nest: '#8a7a4e', rockA: '#6a6a58', rockB: '#7c7c66', rockLine: '#3a3a2c', label: '#f0eec8' },
  jungle: { outside: '#1f4a24', ground: '#3f7a35', fence: '#5a4426', nest: '#b89a62', rockA: '#6f7a68', rockB: '#87927e', rockLine: '#3c453a', label: '#3a2410' },
  moon: { outside: '#0a0a12', ground: '#a8a8ac', fence: '#77777e', nest: '#c8c6c0', rockA: '#8e8e94', rockB: '#a6a6ac', rockLine: '#55555c', label: '#2a2a32' },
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

const pic = new Map<string, HTMLCanvasElement>();
/** Paints a prop once at high detail, then stamps it: (0, 0) is where it stands. */
function prop(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): (x: number, y: number, s: number) => void {
  let cv = pic.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = w * 3;
    cv.height = h * 3;
    const g = cv.getContext('2d')!;
    g.setTransform(3, 0, 0, 3, (w / 2) * 3, (h - 12) * 3);
    draw(g);
    pic.set(key, cv);
  }
  const img = cv;
  return (x, y, s) => ctx.drawImage(img, x - (w / 2) * s, y - (h - 12) * s, w * s, h * s);
}

// --- Grassy Hills: plants and trees ---
function blades(g: CanvasRenderingContext2D, n: number, wide: number, tall: number, dark: string, light: string): void {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = hash(i, 5) * 2 - 1;
    const b = hash(i, 9);
    const x = a * wide;
    const hgt = tall * (0.5 + b * 0.5) * (1 - Math.abs(a) * 0.35);
    g.strokeStyle = hash(i, 2) < 0.5 ? dark : light;
    g.lineWidth = 0.8 + b * 0.7;
    g.beginPath();
    g.moveTo(x * 0.6, 0);
    g.quadraticCurveTo(x * 0.7, -hgt * 0.6, x + a * tall * 0.4, -hgt);
    g.stroke();
  }
}
function drawTuft(x: number, y: number): void {
  prop('tuft', 40, 36, (g) => blades(g, 46, 11, 18, '#3f5f26', '#8ba256'))(x, y, 1);
}
function drawFlower(x: number, y: number, petal: string): void {
  prop(`flower${petal}`, 44, 44, (g) => {
    blades(g, 26, 9, 13, '#3f5f26', '#84a04f');
    for (let k = 0; k < 4; k++) {
      const fx = -10 + k * 6.6;
      const fy = -13 - hash(k, 3) * 9;
      g.strokeStyle = '#5a7a34';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(fx * 0.5, 0);
      g.quadraticCurveTo(fx * 0.8, fy * 0.5, fx, fy);
      g.stroke();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        g.save();
        g.translate(fx, fy);
        g.scale(1, 0.7);
        g.rotate(a);
        g.fillStyle = petal;
        g.beginPath();
        g.ellipse(2.8, 0, 2.2, 0.95, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(60,30,60,0.18)';
        g.fillRect(1, -0.2, 2.6, 0.4);
        g.restore();
      }
      sphere(g, fx, fy, 1.5);
      puff(g, fx, fy, 1.8, '#d99a1c', 1);
    }
  })(x, y, 1);
}
function drawBush(x: number, y: number, s: number, berries: boolean): void {
  prop(`bush${berries}`, 80, 64, (g) => {
    softShadow(g, 2, 2, 28, 8, 0.4);
    for (let i = 0; i < 620; i++) {
      const a = hash(i, 1) * Math.PI * 2;
      const r = Math.sqrt(hash(i, 2));
      const px = Math.cos(a) * r * 25;
      const py = -16 + Math.sin(a) * r * 15;
      const lit = (-py - 4) / 30 + (hash(i, 3) - 0.5) * 0.5 - px * 0.006;
      g.fillStyle = `hsl(${88 + hash(i, 4) * 22},${38 + hash(i, 6) * 14}%,${11 + lit * 30}%)`;
      g.beginPath();
      g.ellipse(px, py, 3.1, 1.5, hash(i, 7) * 6.3, 0, Math.PI * 2);
      g.fill();
    }
    if (berries)
      for (let i = 0; i < 16; i++) {
        const a = hash(i, 21) * 6.3;
        const r = Math.sqrt(hash(i, 22)) * 0.85;
        const px = Math.cos(a) * r * 24;
        const py = -15 + Math.sin(a) * r * 13;
        g.fillStyle = '#a3182a';
        g.beginPath();
        g.arc(px, py, 1.9, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255,220,210,0.8)';
        g.fillRect(px - 0.9, py - 1, 0.8, 0.8);
      }
  })(x, y, s);
}
function drawFern(x: number, y: number, s: number): void {
  prop('fern', 96, 72, (g) => {
    softShadow(g, 2, 2, 26, 7, 0.35);
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i - 5) * 0.27;
      const len = 40 - Math.abs(i - 5) * 2;
      const lit = 20 + hash(i, 4) * 16;
      for (let k = 2; k < 26; k++) {
        const u = k / 26;
        const px = Math.cos(a) * len * u;
        const py = Math.sin(a) * len * u + u * u * (6 + Math.abs(i - 5) * 3.4);
        const leaf = 7.5 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.15)) + 0.8;
        for (const side of [-1, 1]) {
          g.strokeStyle = `hsl(${92 + hash(k, i) * 16},44%,${lit + side * 3 + u * 10}%)`;
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(a + side * 1.05) * leaf, py + Math.sin(a + side * 1.05) * leaf + 1.4);
          g.stroke();
        }
      }
    }
  })(x, y, s);
}
function drawTree(x: number, y: number, s: number): void {
  softShadow(ctx, x + 6 * s, y + 1, 42 * s, 13 * s, 0.45);
  tree(ctx, x, y + 3, 104 * s, Math.floor(hash(x, y) * 4), hash(y, x) < 0.35 ? 'pine' : 'broad');
}

// --- Cold Ice: glaciers and snow ---
function drawDrift(x: number, y: number, s: number): void {
  prop('drift', 90, 48, (g) => {
    softShadow(g, 5, 2, 34, 8, 0.22);
    solid(g, outline([[-34, 2], [-22, -9], [-8, -15], [6, -10], [18, -12], [34, 2], [0, 6]]), fillOf(g, 'snow', 0, 0, 60, '#ffffff'), 3, 0.1);
  })(x, y, s);
}
function drawGlacier(x: number, y: number, s: number): void {
  const v = Math.floor(hash(x, y) * 3);
  prop(`glacier${v}`, 130, 110, (g) => {
    softShadow(g, 8, 3, 50, 12, 0.35);
    const tall = [72, 60, 82][v];
    const mass = outline([[-46, 2], [-38, -tall * 0.55], [-22, -tall * 0.8], [-6, -tall], [14, -tall * 0.82], [30, -tall * 0.5], [46, -tall * 0.2], [44, 4], [0, 8]]);
    solid(g, mass, fillOf(g, 'ice', v * 40, 0, 90, '#9cc8df'), 12, 0.5);
    g.save();
    g.clip(mass);
    // Flat faces catch the light at different angles, with deep blue in the cracks.
    for (let i = 0; i < 6; i++) {
      const cx = -44 + i * 15 + hash(i, v) * 14;
      g.fillStyle = i % 2 ? 'rgba(235,250,255,0.24)' : 'rgba(20,80,130,0.16)';
      g.beginPath();
      g.moveTo(cx, -tall);
      g.lineTo(cx + 12, -tall * 0.6);
      g.lineTo(cx + 14 - hash(v, i) * 30, 8);
      g.lineTo(cx - 14 + hash(i, v + 5) * 16, 8);
      g.lineTo(cx - 6 + hash(i, v + 9) * 12, -tall * 0.5);
      g.fill();
      g.strokeStyle = 'rgba(10,70,120,0.35)';
      g.lineWidth = 0.7;
      g.stroke();
    }
    g.restore();
    solid(g, outline([[-37, -tall * 0.56], [-22, -tall * 0.82], [-6, -tall - 3], [15, -tall * 0.84], [27, -tall * 0.56], [10, -tall * 0.68], [-4, -tall * 0.78], [-18, -tall * 0.62]]), fillOf(g, 'snow', 0, 0, 50), 4, 0.1);
  })(x, y, s);
}
function drawIcePatch(x: number, y: number): void {
  prop('icepatch', 80, 60, (g) => {
    g.translate(0, -14);
    solid(g, outline([[-32, 0], [-18, -11], [8, -13], [30, -4], [26, 8], [0, 13], [-24, 9]]), fillOf(g, 'ice', 0, 0, 70, '#9fc6db'), 2, 0.5);
  })(x, y, 1);
}
function drawIceCrystal(x: number, y: number): void {
  prop('shards', 40, 40, (g) => {
    softShadow(g, 1, 1, 11, 4, 0.3);
    for (const [a, h] of [[-0.6, 13], [0.55, 14], [-0.05, 21]]) {
      g.save();
      g.rotate(a);
      solid(g, outline([[-3, 1], [-3.2, -h * 0.7], [0, -h], [3.2, -h * 0.7], [3, 1]]), 'rgba(170,215,238,0.9)', 2.4, 0.8);
      g.restore();
    }
  })(x, y, 1);
}

// --- Lava Lounge: obsidian and lava ---
function drawObsidian(x: number, y: number, s: number): void {
  const v = Math.floor(hash(y, x) * 3);
  prop(`obsidian${v}`, 60, 60, (g) => {
    softShadow(g, 3, 2, 22, 7, 0.6);
    const top = 30 + v * 5;
    const rock = outline([[-18, 2], [-13, -top * 0.6], [-3, -top], [7, -top * 0.62], [17, -top * 0.2], [18, 2], [0, 5]]);
    solid(g, rock, fillOf(g, 'rock', v * 30, 0, 44, '#4a4254'), 5, 0.25);
    g.save();
    g.clip(rock);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? 'rgba(190,170,230,0.22)' : 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.moveTo(-14 + i * 6, -top);
      g.lineTo(-8 + i * 6, -top * 0.4);
      g.lineTo(-16 + i * 6 + hash(i, v) * 6, 5);
      g.fill();
    }
    puff(g, 0, 6, 16, '#ff5a18', 0.35);
    g.restore();
  })(x, y, s);
}
function drawLavaPool(x: number, y: number, s: number, phase: number): void {
  glow(ctx, x, y, 60 * s, '#ff6a18', 0.55 + Math.sin(time * 2 + phase) * 0.12);
  prop('lavapool', 90, 56, (g) => {
    g.translate(0, -16);
    solid(g, outline([[-36, 0], [-26, -13], [-4, -17], [22, -14], [36, -2], [28, 12], [2, 17], [-24, 13]]), fillOf(g, 'rock', 0, 0, 50, '#3a2e2c'), 6);
    const pool = outline([[-28, 0], [-20, -9], [-2, -12], [18, -9], [28, -1], [21, 8], [2, 12], [-19, 9]]);
    g.fillStyle = fillOf(g, 'lava', 0, 0, 44);
    g.fill(pool);
    g.save();
    g.clip(pool);
    puff(g, -4, 1, 20, '#ffd860', 0.75);
    g.restore();
  })(x, y + 16 * s, s);
  const b = (time * 0.8 + phase) % 1;
  puff(ctx, x + 8 * s, y - b * 5, 5 * s * (1 - b), '#fff0b0', 0.9);
}
function drawLavaCrack(x: number, y: number, phase: number): void {
  const heat = 0.7 + Math.sin(time * 3 + phase) * 0.25;
  glow(ctx, x, y, 30, '#ff5a14', 0.35 * heat);
  ctx.lineCap = 'round';
  for (const [w, col] of [[5, 'rgba(20,8,6,0.8)'], [2.6, '#e8480e'], [1.1, '#ffd070']] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 4);
    ctx.lineTo(x - 10, y - 2);
    ctx.lineTo(x - 4, y + 2);
    ctx.lineTo(x + 4, y - 3);
    ctx.lineTo(x + 11, y + 1);
    ctx.lineTo(x + 19, y + 4);
    ctx.moveTo(x - 4, y + 2);
    ctx.lineTo(x - 1, y + 6);
    ctx.lineTo(x - 3, y + 11);
    ctx.stroke();
  }
}

// --- Neon Night: glowing minerals ---
function drawGlowRock(x: number, y: number, s: number, color: string, phase: number): void {
  glow(ctx, x, y - 8 * s, 44 * s, color, 0.45 + Math.sin(time * 2.2 + phase) * 0.15);
  prop(`glowrock${color}`, 60, 46, (g) => {
    softShadow(g, 2, 2, 22, 6, 0.6);
    const rock = outline([[-19, 2], [-15, -15], [-3, -23], [13, -18], [19, 0], [0, 5]]);
    solid(g, rock, fillOf(g, 'rock', 0, 0, 40, '#3a3652'), 7);
    g.save();
    g.clip(rock);
    g.lineCap = 'round';
    for (const [w, a] of [[5, 0.35], [2, 1]] as const) {
      g.strokeStyle = color;
      g.globalAlpha = a;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(-14, -6);
      g.lineTo(-6, -12);
      g.lineTo(0, -8);
      g.lineTo(5, -17);
      g.moveTo(0, -8);
      g.lineTo(9, -3);
      g.lineTo(15, -7);
      g.stroke();
    }
    g.restore();
  })(x, y, s);
}
function drawCrystal(x: number, y: number, s: number, color: string, phase: number): void {
  glow(ctx, x, y - 30 * s, 66 * s, color, 0.45 + Math.sin(time * 1.6 + phase) * 0.12);
  prop(`crystal${color}`, 80, 96, (g) => {
    softShadow(g, 2, 2, 28, 8, 0.6);
    for (const [ox, h, w, a] of [[-12, 46, 8, -0.28], [13, 42, 8, 0.3], [0, 70, 11, 0.03]]) {
      g.save();
      g.translate(ox, 0);
      g.rotate(a);
      solid(g, outline([[-w, 2], [-w, -(h - 13)], [0, -h], [w, -(h - 13)], [w, 2]]), color, 7, 0.8);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.moveTo(-w, -(h - 13));
      g.lineTo(0, -h);
      g.lineTo(-w * 0.2, -(h - 18));
      g.lineTo(-w * 0.2, 2);
      g.lineTo(-w, 2);
      g.fill();
      g.fillStyle = 'rgba(10,5,40,0.35)';
      g.beginPath();
      g.moveTo(w * 0.45, -(h - 17));
      g.lineTo(w, -(h - 13));
      g.lineTo(w, 2);
      g.lineTo(w * 0.45, 2);
      g.fill();
      g.restore();
    }
    for (let i = 0; i < 6; i++) boulder(g, -22 + i * 9, 1 + hash(i, 2) * 3, 5, 3.4, i);
  })(x, y, s);
}

// --- Dusty Desert, Soggy Swamp, Thunder Jungle and Moon Crater ---
function drawCactus(x: number, y: number, s: number): void {
  const v = Math.floor(hash(x, y) * 2);
  softShadow(ctx, x + 6 * s, y + 1, 18 * s, 6 * s, 0.4);
  prop(`cactus${v}`, 70, 90, (g) => {
    const skin = fillOf(g, 'leather', 0, 0, 30, '#5f8a48');
    solid(g, tube([[0, 2], [0, -30], [0, -62]], [14, 15, 11]), skin, 5);
    solid(g, tube(v ? [[0, -24], [16, -26], [18, -46]] : [[0, -30], [-16, -32], [-18, -50]], [8, 8.5, 6.5]), skin, 3.4);
    if (!v) solid(g, tube([[0, -18], [14, -20], [16, -34]], [7, 7.5, 6]), skin, 3);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = 'rgba(250,244,214,0.75)';
      g.fillRect(-6 + hash(i, v) * 12, -2 - hash(v, i) * 58, 0.7, 2.4);
    }
    if (v) puff(g, 0, -64, 5, '#e0527a', 0.95);
  })(x, y, s);
}
function drawBones(x: number, y: number): void {
  prop('bones', 80, 50, (g) => {
    softShadow(g, 2, 1, 28, 6, 0.3);
    const bone = fillOf(g, 'stone', 0, 0, 40, '#f4ead0');
    for (let i = 0; i < 5; i++) solid(g, tube([[-20 + i * 9, 1], [-23 + i * 9, -12], [-15 + i * 9, -22 + Math.abs(i - 2) * 2]], [2.8, 2.6, 1.6]), bone, 1.4);
    solid(g, tube([[-26, 2], [0, -1], [24, 2]], [4, 4.6, 3]), bone, 1.8);
  })(x, y, 1);
}
function drawPond(x: number, y: number, s: number, phase: number): void {
  prop('pond', 120, 74, (g) => {
    g.translate(0, -24);
    solid(g, outline([[-50, 0], [-32, -17], [0, -22], [34, -16], [50, 0], [32, 16], [0, 22], [-34, 17]]), fillOf(g, 'mud', 0, 0, 60, '#4c5232'), 4, 0.1);
    const water = outline([[-42, 0], [-26, -13], [0, -17], [28, -12], [42, 0], [26, 12], [0, 17], [-28, 13]]);
    g.fillStyle = '#2a3a26';
    g.fill(water);
    g.save();
    g.clip(water);
    puff(g, -12, -7, 26, '#9ab48a', 0.4);
    for (let i = 0; i < 7; i++) solid(g, outline([[-30 + i * 9, hash(i, 1) * 16 - 8], [-25 + i * 9, hash(i, 1) * 16 - 11], [-20 + i * 9, hash(i, 1) * 16 - 8], [-25 + i * 9, hash(i, 1) * 16 - 5]]), '#5f8a3c', 1);
    g.restore();
  })(x, y + 24 * s, s);
  const b = (time * 0.5 + phase) % 1;
  ctx.strokeStyle = `rgba(200,220,170,${0.5 * (1 - b)})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(x + 9 * s, y + 2, b * 16 * s, b * 7 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
}
function drawPalm(x: number, y: number, s: number): void {
  softShadow(ctx, x + 6 * s, y + 1, 36 * s, 11 * s, 0.45);
  tree(ctx, x, y + 3, 120 * s, Math.floor(hash(x, y) * 4), hash(y, x) < 0.7 ? 'palm' : 'broad');
}
function drawCrater(x: number, y: number, s: number): void {
  prop('crater', 130, 90, (g) => {
    g.translate(0, -30);
    solid(g, outline([[-52, 0], [-36, -20], [0, -27], [36, -20], [52, 0], [36, 20], [0, 27], [-36, 20]]), fillOf(g, 'moon', 0, 0, 80, '#d4d4d8'), 7, 0.1);
    const pit = outline([[-40, 1], [-28, -14], [0, -19], [28, -14], [40, 1], [28, 16], [0, 21], [-28, 16]]);
    g.fillStyle = fillOf(g, 'moon', 30, 10, 80, '#6e6e76');
    g.fill(pit);
    g.save();
    g.clip(pit);
    puff(g, -20, -16, 34, '#0c0c12', 0.6);
    puff(g, 22, 16, 26, '#f0f0f4', 0.3);
    g.restore();
  })(x, y + 30 * s, s);
}

/** What each map is made of. */
const GROUND: Record<MapKind, { land: [Material, string?]; beyond: [Material, string?]; nest: [Material, string?]; rock: [Material, string?] }> = {
  grass: { land: ['grass', '#b9d07a'], beyond: ['grass', '#6f8f4a'], nest: ['sand', '#cdb07c'], rock: ['stone', '#d8d0c0'] },
  ice: { land: ['snow'], beyond: ['ice', '#8fb4cb'], nest: ['ice', '#cfe2ee'], rock: ['ice', '#a9d2e6'] },
  lava: { land: ['rock', '#574743'], beyond: ['lava'], nest: ['dirt', '#7a625a'], rock: ['rock', '#7a6a70'] },
  neon: { land: ['moon', '#38335e'], beyond: ['moon', '#15122e'], nest: ['moon', '#544d86'], rock: ['rock', '#6a62a0'] },
  desert: { land: ['sand', '#e6c48a'], beyond: ['sand', '#b98d55'], nest: ['dirt', '#d9b27c'], rock: ['rock', '#c88f5c'] },
  swamp: { land: ['mud', '#c4c886'], beyond: ['mud', '#5c6e48'], nest: ['dirt', '#9a8458'], rock: ['stone', '#8a8f70'] },
  jungle: { land: ['grass', '#a4cc6c'], beyond: ['grass', '#4f7a3e'], nest: ['dirt', '#b08a58'], rock: ['stone', '#98a088'] },
  moon: { land: ['moon', '#c4c4c8'], beyond: ['moon', '#1c1c26'], nest: ['moon', '#e8e6e0'], rock: ['rock', '#a8a8b0'] },
};

function drawGround(cam: Vec): void {
  const half = worldHalf();
  const th = THEMES[mapKind()];
  const kind = mapKind();
  const made = GROUND[kind];
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cam.x, -cam.y);
  const seenW = W / scale + 4;
  const seenH = H / scale + 4;
  ctx.fillStyle = fillOf(ctx, made.beyond[0], 0, 0, 320, made.beyond[1]);
  ctx.fillRect(cam.x - seenW / 2, cam.y - seenH / 2, seenW, seenH);
  // The land stands a little proud of what lies beyond it.
  for (let i = 5; i > 0; i--) {
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(-half - i * 7, -half - i * 4, half * 2 + i * 14, half * 2 + i * 12);
  }
  ctx.fillStyle = fillOf(ctx, made.land[0], 0, 0, kind === 'grass' || kind === 'jungle' ? 170 : 300, made.land[1]);
  ctx.fillRect(-half, -half, half * 2, half * 2);
  // Broad patches of lighter and darker land keep the ground from looking tiled.
  const pg = 460;
  for (let gy = Math.floor((cam.y - seenH / 2) / pg) - 1; gy <= (cam.y + seenH / 2) / pg + 1; gy++) {
    for (let gx = Math.floor((cam.x - seenW / 2) / pg) - 1; gx <= (cam.x + seenW / 2) / pg + 1; gx++) {
      const r = hash(gx + 31, gy + 17);
      puff(ctx, (gx + r) * pg, (gy + hash(gy, gx + 5)) * pg, 190 + r * 170, r < 0.5 ? '#14100a' : '#fff2cc', r < 0.5 ? 0.2 : 0.13);
    }
  }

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
          else if (r > 0.8) glow(ctx, x, y, 34, '#ffd870', 0.5 + Math.sin(time * 3 + ph) * 0.3);
        } else if (kind === 'neon') {
          if (r < 0.4) blob(x, y, 1.6, 1.6, `rgba(255,255,255,${0.4 + Math.sin(time * 2 + ph) * 0.3})`);
          else if (r > 0.9) drawCrystal(x, y, 0.8, NEON[Math.floor(r * 50) % NEON.length], ph);
        } else if (kind === 'desert') {
          if (r < 0.25) boulder(ctx, x, y, 40 + r * 90, 30 + r * 60, r * 100);
          else if (r < 0.4) drawCactus(x, y, 0.8 + r);
        } else if (kind === 'swamp' && r < 0.5) drawTree(x, y, 0.9 + r);
        else if (kind === 'jungle' && r < 0.62) drawPalm(x, y, 0.9 + r);
        else if (kind === 'moon' && r < 0.4) blob(x, y, 1.5, 1.5, `rgba(255,255,255,${0.5 + Math.sin(time * 2 + ph) * 0.3})`);
        continue;
      }
      if (Math.hypot(x, y) < baseR() + 40) continue;
      if (kind === 'grass') {
        if (r < 0.28) drawTuft(x, y);
        else if (r < 0.36) drawFlower(x, y, r < 0.32 ? '#fff' : '#ffd1e8');
        else if (r < 0.39) boulder(ctx, x, y, 15, 10, r * 100);
        else if (r < 0.46) drawBush(x, y, 0.8 + (r - 0.39) * 5, r < 0.42);
        else if (r < 0.52) drawFern(x, y, 0.9 + (r - 0.46) * 4);
        else if (r < 0.55) drawFlower(x, y, '#9fd0ff');
        else if (r > 0.93) drawTree(x, y, 0.75 + (r - 0.93) * 5);
      } else if (kind === 'ice') {
        if (r < 0.14) drawDrift(x, y, 0.8 + r * 3);
        else if (r < 0.22) drawIceCrystal(x, y);
        else if (r < 0.26) drawIcePatch(x, y);
        else if (r > 0.9) drawGlacier(x, y, 0.6 + (r - 0.9) * 4);
      } else if (kind === 'lava') {
        if (r < 0.12) drawObsidian(x, y, 0.7 + r * 3);
        else if (r < 0.2) drawLavaCrack(x, y, ph);
        else if (r < 0.24) boulder(ctx, x, y, 9, 6, r * 100);
        else if (r > 0.9) drawLavaPool(x, y, 0.8 + (r - 0.9) * 4, ph);
      } else if (kind === 'desert') {
        if (r < 0.06) drawBones(x, y);
        else if (r < 0.16) boulder(ctx, x, y, 10 + r * 60, 7 + r * 40, r * 100);
        else if (r < 0.2) drawTuft(x, y);
        else if (r > 0.88) drawCactus(x, y, 0.7 + (r - 0.88) * 5);
      } else if (kind === 'swamp') {
        if (r < 0.14) drawTuft(x, y);
        else if (r < 0.24) drawFern(x, y, 0.8 + (r - 0.14) * 4);
        else if (r < 0.27) boulder(ctx, x, y, 13, 9, r * 100);
        else if (r > 0.86 && r < 0.95) drawPond(x, y, 0.8 + (r - 0.86) * 6, ph);
        else if (r >= 0.95) drawTree(x, y, 0.7 + (r - 0.95) * 8);
      } else if (kind === 'jungle') {
        if (r < 0.2) drawFern(x, y, 0.9 + r * 2);
        else if (r < 0.32) drawTuft(x, y);
        else if (r < 0.38) drawFlower(x, y, r < 0.35 ? '#ff7a5a' : '#c78aff');
        else if (r < 0.46) drawBush(x, y, 0.9 + (r - 0.38) * 5, r < 0.41);
        else if (r < 0.5) boulder(ctx, x, y, 17, 12, r * 100);
        else if (r > 0.88) drawPalm(x, y, 0.75 + (r - 0.88) * 4);
      } else if (kind === 'moon') {
        if (r < 0.1) boulder(ctx, x, y, 8 + r * 120, 6 + r * 80, r * 100);
        else if (r > 0.86) drawCrater(x, y, 0.4 + (r - 0.86) * 6);
      } else {
        if (r < 0.16) drawGlowRock(x, y, 0.7 + r * 2, NEON[Math.floor(r * 97) % NEON.length], ph);
        else if (r < 0.2) glow(ctx, x, y, 12, NEON[Math.floor(r * 131) % NEON.length], 0.9);
        else if (r > 0.96) drawCrystal(x, y, 0.7, NEON[Math.floor(r * 71) % NEON.length], ph);
      }
    }
  }

  drawFence(half, cam, kind);

  // The base: a nest with a ring of boulders.
  const br = baseR();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.arc(BASE.x, BASE.y + 4, br + 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = fillOf(ctx, made.nest[0], 0, 0, 220, made.nest[1]);
  ctx.beginPath();
  ctx.arc(BASE.x, BASE.y, br, 0, Math.PI * 2);
  ctx.fill();
  puff(ctx, BASE.x, BASE.y, br * 0.9, '#fff0cc', 0.3);
  const n = Math.round(br / 9);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? i : n - i; // back to front is close enough around a ring
    const bx = BASE.x + Math.cos(a) * br;
    const by = BASE.y + Math.sin(a) * br;
    prop(`ring${kind}${k % 4}`, 44, 40, (g) => {
      softShadow(g, 2, 0, 16, 7, 0.45);
      solid(g, outline([[-14, 0], [-13, -9], [-5, -14 - (k % 3) * 2], [6, -13], [14, -6], [13, 2], [0, 5]]), fillOf(g, made.rock[0], (k % 4) * 23, 0, 40, made.rock[1]), 5);
    })(bx, by + 5, 1);
  }
  // Eggs in a woven nest, and a flag.
  prop('eggs', 110, 80, (g) => {
    softShadow(g, 3, 0, 44, 12, 0.45);
    g.lineCap = 'round';
    const twigs = (from: number, to: number) => {
      for (let i = from; i < to; i++) {
        const a = hash(i, 1) * Math.PI * 2;
        const x = Math.cos(a) * 32;
        const y = -13 + Math.sin(a) * 10 + hash(i, 3) * 6;
        if ((Math.sin(a) > 0) === (from === 0)) continue;
        g.strokeStyle = `hsl(${26 + hash(i, 5) * 14},${35 + hash(i, 6) * 15}%,${18 + hash(i, 7) * 28}%)`;
        g.lineWidth = 1 + hash(i, 8) * 1.4;
        g.beginPath();
        g.moveTo(x - Math.sin(a) * 13, y + Math.cos(a) * 5 - 2);
        g.quadraticCurveTo(x, y + 3, x + Math.sin(a) * 13, y - Math.cos(a) * 5 + (hash(i, 9) - 0.5) * 6);
        g.stroke();
      }
    };
    solid(g, outline([[-36, -12], [-20, -22], [18, -22], [36, -12], [24, 0], [-24, 0]]), '#4a3320', 5);
    twigs(0, 150);
    for (let i = 0; i < 3; i++) {
      const ex = -18 + i * 18;
      solid(g, outline([[ex - 9, -20], [ex - 7, -31], [ex, -39], [ex + 7, -31], [ex + 9, -20], [ex, -12]]), ['#e8dcc0', '#cfd9d2', '#e2cdbc'][i], 6, 0.35);
      for (let k = 0; k < 16; k++) puff(g, ex + (hash(k, i) - 0.5) * 13, -22 - hash(i, k) * 12, 0.8 + hash(k, 4), '#5e4a34', 0.7);
    }
    twigs(150, 420);
  })(BASE.x - 40, BASE.y - 32, 1);
  softShadow(ctx, BASE.x + 52, BASE.y - 29, 9, 4, 0.45);
  solid(ctx, tube([[BASE.x + 50, BASE.y - 29], [BASE.x + 50, BASE.y - 104]], [5, 3.6]), fillOf(ctx, 'wood', 0, 0, 30, '#8a6238'), 2);
  const fl = (u: number) => Math.sin(time * 4 - u * 4) * 3 * u;
  solid(ctx, outline([[BASE.x + 51, BASE.y - 101], [BASE.x + 66, BASE.y - 98 + fl(0.5)], [BASE.x + 92, BASE.y - 89 + fl(1)], [BASE.x + 66, BASE.y - 82 + fl(0.5)], [BASE.x + 51, BASE.y - 76]]), fillOf(ctx, 'cloth', 0, 0, 24, '#c9541c'), 4);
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
    const k = barrierHits / wallMax();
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

/** The boundary: split rails on grass, and stones or lights elsewhere. Only the part on screen is drawn. */
function drawFence(half: number, cam: Vec, kind: MapKind): void {
  const vw = W / scale / 2 + 60;
  const vh = H / scale / 2 + 60;
  const gap = 58;
  const post = (x: number, y: number, flat: boolean) => {
    if (kind === 'grass' || kind === 'jungle' || kind === 'swamp') {
      if (flat) for (const dy of [-13, -25]) solid(ctx, tube([[x, y + dy], [x + gap, y + dy + 1]], [5, 4.4]), fillOf(ctx, 'wood', 0, 0, 40, '#8f6a42'), 2);
      else for (const dy of [-13, -25]) solid(ctx, tube([[x, y + dy], [x, y + gap + dy]], [4, 4]), fillOf(ctx, 'wood', 0, 0, 40, '#7c5a36'), 2);
      softShadow(ctx, x + 2, y + 1, 8, 4, 0.4);
      solid(ctx, tube([[x, y + 1], [x, y - 33]], [8.4, 7.4]), fillOf(ctx, 'bark', x * 0.3, 0, 30, '#8a6844'), 3);
    } else if (kind === 'neon') {
      drawGlowRock(x, y, 0.7, NEON[1], x + y);
    } else if (kind === 'ice') drawIceWall(x, y);
    else boulder(ctx, x, y, 26, 18, Math.abs(Math.round(x + y)) % 7);
  };
  for (const side of [-half, half]) {
    if (Math.abs(side - cam.y) < vh) for (let x = Math.max(-half, Math.floor((cam.x - vw) / gap) * gap); x < Math.min(half, cam.x + vw); x += gap) post(x, side, true);
    if (Math.abs(side - cam.x) < vw) for (let y = Math.max(-half, Math.floor((cam.y - vh) / gap) * gap); y < Math.min(half, cam.y + vh); y += gap) post(side, y, false);
  }
}
function drawIceWall(x: number, y: number): void {
  prop('icewall', 70, 46, (g) => {
    softShadow(g, 3, 1, 32, 9, 0.35);
    solid(g, outline([[-32, 1], [-30, -14], [-12, -24], [8, -19], [28, -22], [33, -4], [30, 4], [0, 7]]), fillOf(g, 'ice', 0, 0, 60, '#a6cde2'), 7, 0.5);
    solid(g, outline([[-30, -15], [-12, -26], [8, -21], [29, -23], [20, -17], [2, -14], [-14, -17]]), fillOf(g, 'snow', 0, 0, 40), 3);
  })(x, y, 1);
}

/** Falling snow on Cold Ice, drawn over everything in screen space. */
function drawWeather(): void {
  weather(ctx, W, H, time, MAPS[mapNo % MAPS.length].mood, 0, 0.5);
  if (mapKind() !== 'ice') return;
  for (let i = 0; i < 90; i++) {
    const near = hash(i, 5);
    const sx = (hash(i, 3) * W + Math.sin(time + i) * 20 + time * 15) % W;
    const sy = (hash(i, 9) * H + time * (40 + near * 70)) % H;
    puff(ctx, sx, sy, 2 + near * 3.4, '#ffffff', 0.5 + near * 0.4);
  }
}

function shadow(x: number, y: number, r: number): void {
  softShadow(ctx, x + r * 0.12, y, r * 1.15, r * 0.42, 0.5);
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
        if (h.kind === 'boss') {
          shadow(h.x, h.y, 46);
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.scale(h.face * 2.5, 2.5);
          drawBoss(ctx, mapNo % MAPS.length, h.walk, h.swing, h.hurtT > 0);
          ctx.restore();
          drawBar(h.x, h.y - 200, 110, h.hp / h.maxHp, '#ff4b3b');
          return;
        }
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
        if (h.hp < helperMax()) drawBar(h.x, h.y - 62, 30, h.hp / helperMax(), '#4ade80');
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
          glow(ctx, p.x, p.y - 38 * s, 74 * s, '#b98aff', 0.45 + Math.sin(time * 4) * 0.15);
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
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + f.x;
        const r = 8 + k * 36;
        puff(ctx, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.6 - k * 12, 15 + k * 16, i % 2 ? '#d9ccb2' : '#b8a88c', (1 - k) * 0.7);
      }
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
  icon(ctx, '🏠', 0, 0, 34);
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
  const boss = humans.find((h) => h.kind === 'boss');
  if (boss) return `${bossName()}: ${Math.ceil((boss.hp / boss.maxHp) * 100)}%`;
  if (live > 0) return `Wave ${waveNo}/${RULES.wavesPerMap}: ${live} left`;
  if (waveNo >= RULES.wavesPerMap) return 'Map cleared!';
  const t = Math.ceil(waveT);
  return `Wave ${waveNo + 1} in ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function updateHud(): void {
  const atBase = !player.dead && inBase(player);
  const waveLabel = wavePillText();
  const meat = player.meat;
  const key = `${Math.ceil(player.hp)}|${maxHp()}|${meat}|${players.length}|${coins}|${atBase}|${baseHp}|${waveLabel}|${barrierBroken > 0}|${mapNo}|${jobNo}|${jobGot}`;
  if (key === hudKey) return;
  hudKey = key;
  $('baseText').textContent = fmt(baseHp);
  const baseBar = $('hud').querySelector('.base .bar i') as HTMLElement;
  baseBar.style.width = `${(baseHp / RULES.baseMaxHp) * 100}%`;
  baseBar.style.background = barrierBroken > 0 ? '#e5484d' : '#3b9bff';
  $('mapText').textContent = mapName();
  $('waveText').textContent = waveLabel;
  const j = job();
  $('jobText').textContent = `${j.text} ${fmt(Math.min(jobGot, j.need))}/${fmt(j.need)} (+${fmt(j.pay)})`;
  $('hpText').textContent = `${Math.ceil(player.hp)}/${maxHp()}`;
  ($('hud').querySelector('.hp .bar i') as HTMLElement).style.width = `${(player.hp / maxHp()) * 100}%`;
  $('meatText').textContent = fmt(meat);
  $('coinText').textContent = fmt(coins);
  $('inviteText').textContent = players.length > 1 ? String(players.length) : net.role === 'guest' ? '' : 'Friends';
  shopBtn.hidden = !atBase;
  sellBtn.hidden = !atBase || meat === 0;
  sellBtn.innerHTML = `Sell ${fmt(meat)} ${MEAT_PIC} → ${fmt(meat * RULES.coinsPerMeat)} ${COIN_PIC}`;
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
  /** coins, morph, area, mapNo, waveNo, waveT, wave humans left, baseHp, barrierHits, barrierBroken, turrets, helpers, waveEvery, teeth, tough, wall, legs, jobNo, jobGot */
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
const KINDS: HumanKind[] = ['normal', 'strong', 'gold', 'boss'];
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
  const g = [coins, morph, area, mapNo, waveNo, r2(waveT), waveLeft(), baseHp, barrierHits, r2(barrierBroken), turrets, helpers.length, waveEvery, teeth, tough, wall, legs, jobNo, jobGot];
  const T = turretList.map((t) => [r2(t.aim), t.firing > 0 ? 1 : 0]);
  for (const [link, me] of net.links) {
    const near = (v: Vec) => Math.abs(v.x - me.x) < VIEW && Math.abs(v.y - me.y) < VIEW;
    const snap: Snap = {
      t: 's',
      g,
      you: [r2(me.hp), me.dead > 0 ? 1 : 0, me.meat, me.spawnN, r1(me.x), r1(me.y), me.hurtT > 0 ? 1 : 0],
      P: players.filter((o) => o !== me).map((o) => [o.id, r1(o.x), r1(o.y), o.face, o.walk > 0 ? 1 : 0, o.biteT > 0 ? 1 : 0, o.hurtT > 0 ? 1 : 0, r2(o.hp), o.dead > 0 ? 1 : 0]),
      H: humans.filter(near).map((h) => [h.id, r1(h.x), r1(h.y), KINDS.indexOf(h.kind), h.look, h.face, h.walk > 0 ? 1 : 0, r2(h.swing), h.hurtT > 0 ? 1 : 0, r2(h.hp / h.maxHp), h.wave ? 1 : 0]),
      D: helpers.filter(near).map((d) => [d.id, r1(d.x), r1(d.y), d.face, d.walk > 0 ? 1 : 0, d.biteT > 0 ? 1 : 0, d.hurtT > 0 ? 1 : 0, r2(d.hp / helperMax())]),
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
  [teeth, tough, wall, legs, jobNo, jobGot] = m.g.slice(13);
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
      d.hp = row[7] * helperMax();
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
  const key = `${coins}|${player.meat}|${morph}|${area}|${turrets}|${helperCount}|${teeth}|${tough}|${wall}|${legs}`;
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
  finish(ctx, W, H, mapKind() === 'neon' ? 'rgba(138,125,255,0.14)' : mapKind() === 'lava' ? 'rgba(255,140,70,0.18)' : 'rgba(255,226,170,0.2)', mapKind() === 'neon' ? 0.45 : 0.3);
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
    boss: spawnBoss,
    job: didJob,
    setBase(hp: number) {
      baseHp = hp;
    },
    meats: () => meats,
  };
}

surfaces({ paper: ['snow', '#efe3c8'], hide: ['leather', '#8a5a34'], stone: ['rock', '#a89c88'] });
realize();
