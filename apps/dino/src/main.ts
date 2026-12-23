import './style.css';
import { icon, realize, surfaces } from './icons';
import { boulder, fillOf, finish, glow, outline, puff, shadow as softShadow, solid, sphere, tree, tube, type Material } from './real';
import {
  COIN_PIC,
  FIGHTER_LOOKS,
  HELPER_LOOK,
  GOLD_BABY,
  LOGO_PIC,
  MEAT_PIC,
  MORPH_LOOKS,
  NIGHT_LOOK,
  BABY_LOOKS,
  castShadow,
  dinoFace,
  drawBoss,
  drawChest,
  drawEgg,
  drawShellHat,
  drawCoin,
  drawDino,
  drawDinoTurret,
  drawFlame,
  drawGoldGlow,
  drawHuman,
  drawMuscles,
  humanLookFor,
  drawMeat,
  drawPtero,
  humanLook,
  HUMAN_LOOKS,
} from './art';
import { playIntro } from './intro';
import { isMuted, playMusic, setMuted, sfx, unlockAudio } from './audio';
import { weather, type Mood } from './levels';
import { BLAST, ageWild, blowAway, carried, dancing, drawMountain, drawWildAir, drawWildGround, drawWildLight, hurryWild, keepOff, mountainAt, onMountain, packWild, readWild, resetWild, rumbling, updateWild, wild, wildKind, type WildSnap } from './wild';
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

  // --- Giant roar, eggs and baby dinos ---
  roarFill: { chomp: 0.05, baby: 0.03, team: 0.006, meat: 0.005 }, // how much of the meter each thing fills
  roarReach: 640,
  roarPower: 6, // times your bite
  knockedDown: 3.5, // seconds humans stay down
  eggEvery: 14,
  maxEggs: 3, // lying around at once
  hatchSecs: 6,
  growSecs: 75, // a baby is as big as a helper by now...
  giantSecs: 240, // ...and a giant by now

  // --- Pterodactyl, secret islands and night raptors ---
  flySpeed: 390,
  treasure: 200, // coins, times the map number
  treasureBack: 150, // seconds until an island has treasure again
  day: 100, // seconds of day, then of night
  night: 40,
  raptor: { health: 2, youDamage: 2, meat: 4 },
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
  roar: number; // 0 to 1: how full the giant roar meter is
  where: number; // 0 on the land, 1 riding the pterodactyl, 2 and up on a secret island
  // Dino battles only:
  team: 0 | 1;
  bot: boolean;
  name: string;
  kos: number;
  downT: number; // seconds left stunned by a giant roar
  guard: number; // seconds left when nothing can hurt it, just after coming back
  hitBy: number; // who hurt it last, and how long ago
  hitT: number;
}
interface Helper extends Dino, Smooth {
  id: number;
  wander: Vec;
  /** Dino battles only: whose helper it is, and that dino's team. */
  of?: number;
  team?: 0 | 1;
  /** Baby dinos: which player they follow, their color, and their age in seconds. */
  baby?: { of: number; look: number; age: number; bites: number };
}
/** Lies on the ground until a dino picks it up (owner), then hatches when `t` runs out. */
interface Egg extends Vec {
  id: number;
  look: number;
  owner: number; // -1 while nobody has it
  t: number;
}
type HumanKind = 'normal' | 'strong' | 'gold' | 'boss' | 'raptor'; // raptors only come out at night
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
  /** Seconds left lying on the ground, and how fast it is still sliding. */
  downT: number;
  kx: number;
  ky: number;
  /** Damage from a giant roar, felt when it lands. */
  ouch?: { t: number; dmg: number };
}
interface Meat extends Vec {
  vx: number;
  vy: number;
  age: number;
}
interface Fx {
  sent?: boolean; // the host already passed it on to friends
  felt?: boolean; // this screen already shook for it
  kind: 'poof' | 'ring' | 'text' | 'crack' | 'big' | 'shell';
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
  /** Your babies and giants: color, then age in seconds. */
  babies: [number, number][];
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
    babies: [],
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
      babies: Array.isArray(s.babies) ? s.babies.filter((b) => Array.isArray(b) && b.length === 2 && b.every((n) => Number.isFinite(n) && n >= 0)).slice(0, 60).map(([look, age]) => [Math.floor(look) % BABY_LOOKS.length, age]) : [],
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
const maxHp = () => battle.on ? BATTLE.health : RULES.baseHealth + morph * RULES.morphHealth + tough * RULES.toughHealth;
const helperMax = () => battle.on ? BATTLE.helperHealth : RULES.helperHealth + tough * RULES.toughHealth;
const bite = () => 2 ** teeth;
const price = (first: number, grow: number, level: number) => Math.round((first * grow ** level) / 10) * 10;
const worldHalf = () => AREA_SIZES[area];
const baseR = () => (battle.on ? 0 : BASE_RADII[area]); // battles have nests instead of a base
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
  return { id, x: BASE.x + Math.cos(a) * r, y: BASE.y + 30 + Math.sin(a) * r * 0.5, hp: maxHp(), face: 1, walk: 0, biteT: 0, hurtT: 0, atkCd: 0, dead: 0, meat: 0, spawnN: 0, fullWarnT: 0, atkHeld: false, roar: 0, where: 0, team: 0, bot: false, name: `P${id + 1}`, kos: 0, downT: 0, guard: 0, hitBy: -1, hitT: 0 };
}
/** This device's dino. On a guest it moves right away and the host is told where it went. */
// ---------------------------------------------------------------------------
// Dino battles: two teams of dinos, friends or bots, fight on one of the maps.
// ---------------------------------------------------------------------------
type BotSkill = 'easy' | 'normal' | 'hard';
const BATTLE = {
  health: 100,
  damage: 10,
  helperHealth: 40,
  helperDamage: 4,
  helpers: 2, // each dino brings this many
  goal: 10, // knockouts to win
  nestR: 120,
  heal: 14,
  guard: 2.5,
  roarDamage: 18,
  roarReach: 420,
  stun: 1.5,
  eggEvery: 7,
  prize: { win: 200, lose: 50 },
  bots: { easy: { speed: 150, wait: 1.1, wits: 0.35 }, normal: { speed: 185, wait: 0.75, wits: 0.7 }, hard: { speed: 208, wait: 0.5, wits: 1 } },
} as const;
const battle = {
  on: false,
  /** 0 picking teams, 1 fighting, 2 over. */
  phase: 0 as 0 | 1 | 2,
  score: [0, 0] as [number, number],
  skill: 'normal' as BotSkill,
};
const TEAM = [
  { name: 'Blue', color: '#3b9bff', nest: { x: -590, y: 90 } },
  { name: 'Red', color: '#ff5340', nest: { x: 590, y: 90 } },
] as const;
const BOT_NAMES = ['Chomper', 'Spike', 'Stomper', 'Fang', 'Tank', 'Rexy', 'Claws', 'Thunder'];
const foes = (a: Player, b: Player) => a.team !== b.team;
const playerOf = (id: number | undefined) => players.find((p) => p.id === id);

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
let eggs: Egg[] = [];
let eggT = 5;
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
for (const [look, age] of save.babies) {
  const h = newHelper();
  h.baby = { of: 0, look, age, bites: 0 };
  h.hp = topHp(h);
  helpers.push(h);
}

/** How big a helper is. Hatched ones start tiny, and in the hunt they keep growing into giants. */
function sizeOf(h: Helper): number {
  if (!h.baby) return 0.7;
  const young = 0.3 + 0.4 * Math.min(1, h.baby.age / RULES.growSecs) ** 1.5;
  const old = Math.max(0, Math.min(1, (h.baby.age - RULES.growSecs) / (RULES.giantSecs - RULES.growSecs)));
  return young + (battle.on ? 0.15 : 1) * old;
}
function topHp(h: Helper): number {
  return helperMax() * (1 + Math.max(0, sizeOf(h) - 0.7) * 9);
}
const isGiant = (h: Helper) => !!h.baby && !battle.on && h.baby.age >= RULES.giantSecs;

function writeSave(): void {
  if (battle.on || net.role === 'guest') return; // battles leave the hunt as it was, and a guest is playing in someone else's world
  const s: Save = { waveEvery, coins, meat: player.meat, morph, area, helpers: helpers.filter((h) => !h.baby).length, mapNo, waveNo, waveT, baseHp, turrets, teeth, tough, wall, legs, jobNo, jobGot, babies: helpers.flatMap((h) => (h.baby ? [[h.baby.look, Math.round(h.baby.age)] as [number, number]] : [])) };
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
    <div id="score" class="pill"><b class="t0"></b><span></span><b class="t1"></b></div>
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
  <button id="roarBtn" class="bigbtn roar" hidden aria-label="Giant roar">ROAR!</button>
  <button id="flyBtn" class="bigbtn fly" hidden></button>
  <div id="roarBar" hidden><i></i><b></b></div>
  <button id="atkBtn" class="bigbtn atk" hidden aria-label="Bite">CHOMP</button>
  <p id="help" hidden></p>
  <section id="title" class="screen">
    ${LOGO_PIC}
    <p class="lead">You are a T-rex. The humans are coming!</p>
    <label class="wavepick">Waves every
      <input id="waveNum" type="number" inputmode="numeric" min="1" max="3600" />
      <select id="waveUnit"><option value="1">seconds</option><option value="60">minutes</option></select>
    </label>
    <button id="play" class="primary">Play</button>
    <button id="battleOpen" class="primary battle">⚔️ Dino battle</button>
    <button id="raceOpen" class="primary race">🏁 Jungle race</button>
    <button id="joinOpen" class="ghost">👥 Join a friend's game</button>
    <ul class="how">
      <li>Chomp humans to get ${MEAT_PIC}</li>
      <li>Sell meat at your base for ${COIN_PIC}</li>
      <li>Fill the ROAR meter to knock everything over</li>
      <li>Grab eggs: they hatch into baby dinos that grow into GIANTS</li>
      <li>Ride the pterodactyl to find 3 secret islands</li>
      <li>Raptors come at night. Hide from them in the mud</li>
      <li>Buy helper T-rexes, dino turrets, a bigger area and morphs</li>
      <li>Every <span id="waveHow"></span> a huge wave attacks your base!</li>
      <li>Beat wave 5 and its boss to reach the next of 8 maps.</li>
      <li>Do the 🎯 jobs for extra ${COIN_PIC}</li>
    </ul>
    <p class="fine" id="controls"></p>
    <button id="movie" class="ghost small">🎬 Watch the movie</button>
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
  <section id="battle" class="screen" hidden>
    <h2 id="battleTitle">Dino battle</h2>
    <p class="lead" id="battleLead"></p>
    <div id="teams"></div>
    <div id="battlePick">
      <label class="wavepick">Land <select id="battleMap"></select></label>
      <label class="wavepick">Bots <select id="battleSkill"><option value="easy">easy</option><option value="normal" selected>normal</option><option value="hard">hard</option></select></label>
    </div>
    <p class="fine" id="battleCode"></p>
    <button id="battleGo" class="primary">Fight!</button>
    <button id="battleInvite" class="ghost">👥 Invite friends</button>
    <button id="battleBack" class="ghost small">Back</button>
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
const roarBtn = $<HTMLButtonElement>('roarBtn');
const roarBar = $('roarBar');
const shopEl = $('shop');
const titleEl = $('title');
const toastEl = $('toast');
const helpEl = $('help');
const bannerEl = $('banner');

const touchFirst = matchMedia('(pointer: coarse)').matches;
$('controls').textContent = touchFirst
  ? 'Drag anywhere to walk. Tap CHOMP to bite, and ROAR when the meter is full.'
  : 'Move with arrow keys or WASD. Space to chomp. R to roar when the meter is full. B for the shop at your base.';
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
type SoundName = keyof typeof sfx | 'music';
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
function playSound(name: SoundName): void {
  if (name === 'music') void playMusic(0.8);
  else sfx[name]();
}
function sound(name: SoundName, to?: Player): void {
  if (forOthers(to)) outEvents.push({ k: 'sfx', to: to?.id, a: name });
  if (forMe(to)) playSound(name);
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
  if (k === 'f' && running && shopEl.hidden) flap();
  if (k === 'r' && running && shopEl.hidden) giantRoar();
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
const flyBtn = $<HTMLButtonElement>('flyBtn');
flyBtn.addEventListener('click', () => {
  unlockAudio();
  if (running) flap();
});
for (const el of [roarBtn, roarBar]) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
    if (running) giantRoar();
  });
}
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
  const mult = kind === 'raptor' ? RULES.raptor.health : kind === 'boss' ? RULES.boss.health : kind === 'gold' ? RULES.gold.health : kind === 'strong' ? RULES.strong.health : 1;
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
    downT: 0,
    kx: 0,
    ky: 0,
  };
}

function spawnHuman(): void {
  const half = worldHalf();
  for (let tries = 0; tries < 30; tries++) {
    const p = { x: (Math.random() * 2 - 1) * (half - 40), y: (Math.random() * 2 - 1) * (half - 40) };
    if (players.some((pl) => dist(p, pl) < 520) || dist(p, BASE) < baseR() + 220 || onMountain(land(), p.x, p.y)) continue;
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
  sound('music');
}

function hitHuman(h: Human, dmg: number, byPlayer: Player | null, quiet = false, fills = true): void {
  if (h.hp <= 0) return;
  h.hp -= dmg;
  h.hurtT = 0.15;
  if (!quiet) addText(h.x, h.y - 70, `-${fmt(dmg)}`, '#ffe066');
  if (h.hp <= 0) {
    fx.push({ kind: 'poof', x: h.x, y: h.y - 25, t: 0, life: 0.5 });
    if (byPlayer) sound('poof', byPlayer);
    didJob('chomp');
    if (byPlayer) fillRoar(byPlayer, RULES.roarFill.chomp);
    else if (fills) for (const p of players) fillRoar(p, RULES.roarFill.team);
    if (h.kind !== 'normal' && h.kind !== 'raptor') didJob(h.kind);
    if (h.kind === 'boss') {
      const prize = RULES.boss.coins * (mapNo + 1);
      coins += prize;
      banner(`${bossName()} is beaten!`, `+${fmt(prize)} coins`);
      sound('roar');
    }
    const drops = h.kind === 'raptor' ? RULES.raptor.meat : h.kind === 'boss' ? RULES.boss.meat : RULES.meatPerHuman * (h.kind === 'gold' ? 4 : h.kind === 'strong' ? 2 : 1);
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 80;
      meats.push({ x: h.x, y: h.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0 });
    }
  }
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');


/** The mountain on this map, if it has one. */
const land = () => wildKind(mapKind());

function fillRoar(p: Player, by: number): void {
  if (p.dead || p.roar >= 1) return;
  p.roar = Math.min(1, p.roar + by);
  if (p.roar < 1) return;
  toast('Your ROAR is ready!', p);
  sound('ready', p);
}

/** Throws a human off its feet. The boss is too heavy to stay down for long. */
function knockDown(h: Human, dx: number, dy: number, secs: number = RULES.knockedDown): void {
  h.downT = Math.max(h.downT, h.kind === 'boss' ? Math.min(1.2, secs) : secs);
  const k = h.kind === 'boss' ? 0.3 : 1;
  h.kx = dx * k;
  h.ky = dy * k;
  if (dx) h.face = dx > 0 ? -1 : 1; // falls on its back, away from the push
}

/** A full meter lets you ROAR so hard that everything around you falls over. */
function giantRoar(p: Player = player): void {
  if (p.dead || p.downT > 0 || p.where || p.roar < 1) return;
  if (net.role === 'guest') {
    p.roar = 0;
    p.biteT = 1;
    net.host?.send({ t: 'roar' });
    return;
  }
  p.roar = 0;
  p.biteT = 1;
  fx.push({ kind: 'big', x: p.x, y: p.y, t: 0, life: 1.2 });
  sound('bigRoar');
  blowAway(p.x, p.y, RULES.roarReach);
  if (battle.on) return battleRoar(p);
  const dmg = RULES.damage[morph] * bite() * RULES.roarPower;
  for (const h of humans) {
    const d = dist(h, p);
    if (d > RULES.roarReach) continue;
    const push = 620 * (1 - d / RULES.roarReach) + 180;
    knockDown(h, ((h.x - p.x) / (d || 1)) * push, ((h.y - p.y) / (d || 1)) * push);
    h.ouch = { t: 0.9, dmg };
  }
}

/** The attack button. On a guest it only shows the bite; the host does the damage. */
function playerAttack(p: Player = player): void {
  if (p.atkCd > 0 || p.dead || p.downT > 0 || p.where === 1) return;
  if (net.role === 'guest') {
    p.atkCd = morph >= 3 ? 0.65 : 0.4;
    p.biteT = morph >= 3 ? 0.45 : 0.25;
    sfx[morph >= 3 ? 'roar' : 'chomp']();
    net.host?.send({ t: 'atk' });
    return;
  }
  if (battle.on) return battleBite(p);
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

function hurtPlayer(p: Player, dmg: number, by = -1): void {
  if (p.dead || p.where || safeIn(p) || p.guard > 0) return;
  if (by >= 0) {
    p.hitBy = by;
    p.hitT = 0;
  }
  p.hp -= dmg;
  p.hurtT = 0.2;
  sound('hurt', p);
  addText(p.x, p.y - 90, `-${dmg}`, '#ff6b6b');
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = 2;
    fx.push({ kind: 'poof', x: p.x, y: p.y - 30, t: 0, life: 0.7 });
    if (battle.on) return knockedOut(p);
    toast('Oh no! Back to your base...', p);
  }
}

function respawn(p: Player): void {
  const home = battle.on ? TEAM[p.team].nest : BASE;
  p.dead = 0;
  p.where = 0;
  p.downT = 0;
  p.guard = battle.on ? BATTLE.guard : 0;
  p.hitBy = -1;
  p.x = home.x + (p.id ? (Math.random() - 0.5) * 80 : 0);
  p.y = home.y + 30;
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
  keepOff(land(), e);
}

// --- The pterodactyl and the secret islands ---
const ISLES = 3;
const ISLE = { rx: 230, ry: 160 };
/** The islands lie far outside the fence, so you can only get there by flying. */
const isleAt = (i: number): Vec => {
  const far = worldHalf() + 620;
  return [{ x: -far, y: -180 }, { x: far, y: 240 }, { x: 160, y: far }][i];
};
const perch = (): Vec => ({ x: BASE.x + baseR() + 105, y: BASE.y + 70 });
/** Seconds until each island has treasure again. 0 means it's there now. */
let loot = [0, 0, 0];

function clampPlayer(p: Player): void {
  if (p.where === 1) {
    const edge = worldHalf() + 950;
    p.x = Math.max(-edge, Math.min(edge, p.x));
    p.y = Math.max(-edge, Math.min(edge, p.y));
  } else if (p.where > 1) {
    const at = isleAt(p.where - 2);
    const dx = (p.x - at.x) / (ISLE.rx - 26);
    const dy = (p.y - at.y) / (ISLE.ry - 22);
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      p.x = at.x + (dx / d) * (ISLE.rx - 26);
      p.y = at.y + (dy / d) * (ISLE.ry - 22);
    }
  } else clampWorld(p);
}
const overIsle = (p: Vec) => [0, 1, 2].findIndex((i) => Math.hypot((p.x - isleAt(i).x) / ISLE.rx, (p.y - isleAt(i).y) / ISLE.ry) < 1);
const overLand = (p: Vec) => Math.max(Math.abs(p.x), Math.abs(p.y)) < worldHalf() - 20;
/** What the wings button would do now, if anything. */
function flyChoice(): 'fly' | 'land' | null {
  if (battle.on || player.dead) return null;
  if (player.where > 1) return 'fly';
  if (player.where === 1) return overIsle(player) >= 0 || overLand(player) ? 'land' : null;
  return dist(player, perch()) < 105 ? 'fly' : null;
}
/** Get on or off. Each device decides for its own dino and tells the host. */
function flap(): void {
  const c = flyChoice();
  if (!c) return;
  sfx.wings();
  if (c === 'fly') {
    player.where = 1;
    showToast('Fly past the fence and look for secret islands!');
    return;
  }
  const i = overIsle(player);
  player.where = i >= 0 ? i + 2 : 0;
  clampPlayer(player);
}

/** Host only: hands out the treasure when a dino reaches it. */
function updateIsles(dt: number): void {
  for (let i = 0; i < ISLES; i++) {
    loot[i] = Math.max(0, loot[i] - dt);
    if (loot[i] > 0) continue;
    const p = players.find((o) => o.where === i + 2 && dist(o, isleAt(i)) < 60);
    if (!p) continue;
    loot[i] = RULES.treasureBack;
    if (i === 0) {
      const got = RULES.treasure * (mapNo + 1);
      coins += got;
      toast(`Treasure! +${fmt(got)} coins`, p);
    } else if (i === 1) {
      const b = newHelper();
      b.x = BASE.x + 20;
      b.y = BASE.y + 50;
      b.baby = { of: p.id, look: GOLD_BABY, age: 0, bites: 0 };
      helpers.push(b);
      didJob('helper');
      toast('A golden dino hatched! It waits at your base and grows twice as fast.', p);
      sound('hatch', p);
    } else {
      p.meat += 60;
      didJob('sell', 60);
      fillRoar(p, 1);
      toast('A feast! +60 meat and a full ROAR meter', p);
    }
    addText(p.x, p.y - 100, 'Treasure!', '#ffd23c');
    sound('buy', p);
    writeSave();
  }
}

// --- Mud to hide in ---
const MUD = { rx: 78, ry: 44 };
/** Three mud holes. While you stand in one nobody can see you, until you bite. */
const mudAt = (i: number): Vec => [{ x: -330, y: 330 }, { x: 350, y: 350 }, { x: 20, y: -430 }][i];
const inMud = (p: Vec) => !battle.on && [0, 1, 2].some((i) => Math.hypot((p.x - mudAt(i).x) / MUD.rx, (p.y - mudAt(i).y) / MUD.ry) < 1);
const hidden = (p: Player) => !p.where && p.atkCd < -1 && inMud(p);

function drawMud(i: number): void {
  const at = mudAt(i);
  prop('mudhole', 200, 130, (g) => {
    g.translate(0, -50);
    solid(g, outline([[-92, 0], [-62, -36], [0, -50], [66, -38], [94, 2], [60, 38], [-4, 50], [-68, 36]]), fillOf(g, 'mud', 0, 0, 80, '#7a5c38'), 7, 0.1);
    const wet = outline([[-78, 0], [-52, -28], [0, -40], [56, -30], [80, 2], [50, 29], [-4, 40], [-56, 28]]);
    g.fillStyle = fillOf(g, 'mud', 20, 10, 80, '#4e3820');
    g.fill(wet);
    g.save();
    g.clip(wet);
    puff(g, -24, -16, 40, '#d8b88a', 0.3);
    puff(g, 34, 18, 44, '#140c04', 0.4);
    g.restore();
  })(at.x, at.y + 50, 1);
  for (let k = 0; k < 3; k++) {
    const b = (time * 0.45 + k / 3 + i * 0.2) % 1;
    ctx.strokeStyle = `rgba(225,190,140,${0.6 * (1 - b)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(at.x - 34 + k * 32, at.y - 8 + (k % 2) * 18, 3 + b * 9, 2 + b * 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// --- Day and night ---
let clock = 45; // seconds into the day, so the first night isn't far off
let raptorT = 0;
/** 0 by day, 1 in the middle of the night. */
function darkness(): number {
  if (battle.on) return 0;
  return Math.max(0, Math.min(1, (clock - RULES.day) / 5, (RULES.day + RULES.night - clock) / 5));
}
/** Host only: raptors sneak in while it's dark and run off at dawn. */
function updateNight(dt: number): void {
  const before = clock;
  clock += dt;
  if (before < RULES.day && clock >= RULES.day) {
    banner('Night falls...', 'Sneaky raptors! Look for the glowing eyes.');
    sound('night');
  }
  if (clock >= RULES.day + RULES.night) {
    clock = 0;
    for (const h of humans) {
      if (h.kind !== 'raptor') continue;
      h.hp = 0;
      fx.push({ kind: 'poof', x: h.x, y: h.y - 20, t: 0, life: 0.5 });
    }
    humans = humans.filter((h) => h.hp > 0);
    toast('Morning! The raptors ran away.');
  }
  if (clock < RULES.day + 3 || clock > RULES.day + RULES.night - 8) return;
  raptorT -= dt;
  if (raptorT > 0) return;
  raptorT = 2.4;
  const out = players.filter((p) => !p.dead && !p.where);
  if (!out.length || humans.filter((h) => h.kind === 'raptor').length >= 4 + area * 2) return;
  const near = out[Math.floor(Math.random() * out.length)];
  const a = Math.random() * Math.PI * 2;
  const at = { x: near.x + Math.cos(a) * 520, y: near.y + Math.sin(a) * 520 };
  clampWorld(at);
  if (dist(at, BASE) > baseR() + 60 && dist(at, near) > 300) humans.push(makeHuman(at, false, 'raptor'));
}

/** Walk this device's dino with the keys or the joystick. */
function moveMe(dt: number): void {
  if (player.dead) return;
  if (player.downT > 0) {
    player.walk = 0;
    return;
  }
  const mv = moveInput();
  const speed = player.where === 1 ? RULES.flySpeed : 210 + morph * 12 + legs * 14;
  player.x += mv.x * speed * dt;
  player.y += mv.y * speed * dt;
  if (!player.where && !safeIn(player)) {
    // An avalanche or a slide takes you along.
    const ride = carried(land(), player);
    player.x += ride.x * dt;
    player.y += ride.y * dt;
  }
  clampPlayer(player);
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
  p.downT = Math.max(0, p.downT - dt);
  p.guard -= dt;
  p.hitT += dt;
  if (p === player) moveMe(dt);
  else if (p.bot) updateBot(p, dt);
  else p.walk = p.moving ? p.walk + dt : 0;
  p.atkCd -= dt;
  p.biteT -= dt;
  p.hurtT -= dt;
  p.fullWarnT -= dt;
  if (p === player ? attackHeld : p.atkHeld) playerAttack(p);

  if (battle.on && p.hp < maxHp() && dist(p, TEAM[p.team].nest) < BATTLE.nestR) p.hp = Math.min(maxHp(), p.hp + BATTLE.heal * dt);

  // Heal in the base (not while the barrier is broken).
  if (safeIn(p) && p.hp < maxHp()) {
    p.hp = Math.min(maxHp(), p.hp + 15 * dt);
  }

  // Pick up meat. There's no limit to how much you can carry.
  if (p.where) return;
  for (const m of meats) {
    if (m.age < 0.3 || dist(m, p) > 50) continue;
    p.meat++;
    if (!battle.on) fillRoar(p, RULES.roarFill.meat);
    if (battle.on) p.hp = Math.min(maxHp(), p.hp + 5); // a snack in the middle of a fight
    else didJob('sell');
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
  for (const p of players) if (!p.dead && !p.where && !safeIn(p) && !hidden(p)) targets.push(p);
  for (const hp of helpers) if (!safeIn(hp)) targets.push(hp);
  const open = barrierBroken > 0;
  const keepOut = baseR() + 18;
  const party = dancing(land());

  for (const h of humans) {
    h.atkCd -= dt;
    h.hurtT -= dt;
    h.swing = Math.max(0, h.swing - dt * 4);
    if (h.downT > 0 || party) {
      // Flat on its back and sliding, or too busy dancing.
      h.downT = Math.max(0, h.downT - dt);
      h.x += h.kx * dt;
      h.y += h.ky * dt;
      h.kx *= Math.pow(0.03, dt);
      h.ky *= Math.pow(0.03, dt);
      h.walk = 0;
      if (h.ouch && (h.ouch.t -= dt) <= 0) {
        hitHuman(h, h.ouch.dmg, null, humans.length > 60, false);
        h.ouch = undefined;
      }
      if (!open && dist(h, BASE) < keepOut) {
        const a = Math.atan2(h.y - BASE.y, h.x - BASE.x);
        h.x = BASE.x + Math.cos(a) * keepOut;
        h.y = BASE.y + Math.sin(a) * keepOut;
      }
      clampWorld(h);
      continue;
    }
    let target: Dino | null = null;
    let td = h.wave ? 260 : 650; // wave humans mostly care about the base
    for (const t of targets) {
      const d = dist(t, h);
      if (d < td) {
        target = t;
        td = d;
      }
    }
    // A raptor creeps up on you, then pounces.
    const speed = h.kind === 'raptor' ? (td < 230 ? 235 : 85) : (95 + area * 4) * (h.kind === 'boss' ? 0.7 : h.kind === 'strong' ? 0.85 : 1);
    const dBase = dist(h, BASE);
    let moved: boolean;
    if (target) {
      moved = moveToward(h, target, speed, dt, 40);
      h.face = target.x >= h.x ? 1 : -1;
      if (td < 52 && h.atkCd <= 0) {
        h.atkCd = 1.1;
        h.swing = 1;
        const mult = h.kind === 'raptor' ? RULES.raptor.youDamage : h.kind === 'boss' ? RULES.boss.youDamage : h.kind === 'gold' ? RULES.gold.youDamage : h.kind === 'strong' ? RULES.strong.youDamage : 1;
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
    addText(h.x, h.y - 60, h.baby ? 'Baby lost!' : 'Helper lost!', '#ff6b6b');
  }
}

/** Eggs turn up around the map. A dino that finds one carries it along until it hatches. */
function dropEgg(at: Vec, look = Math.floor(Math.random() * GOLD_BABY)): void {
  eggs.push({ ...at, id: nextId++, look, owner: -1, t: 0 });
}
function updateEggs(dt: number): void {
  eggT -= dt;
  if (eggT <= 0) {
    eggT = battle.on ? BATTLE.eggEvery : RULES.eggEvery;
    const half = worldHalf() - 80;
    const at = { x: (Math.random() * 2 - 1) * half, y: (Math.random() * 2 - 1) * half };
    if (eggs.filter((e) => e.owner < 0).length < RULES.maxEggs && dist(at, BASE) > baseR() + 90 && !onMountain(land(), at.x, at.y)) dropEgg(at);
    else eggT = 1;
  }
  const carriedBy = new Map<number, number>();
  for (const e of eggs) {
    if (e.owner < 0) {
      const p = players.find((o) => !o.dead && !o.where && dist(o, e) < 52);
      if (!p) continue;
      e.owner = p.id;
      e.t = RULES.hatchSecs;
      sound('egg', p);
      addText(e.x, e.y - 50, 'Egg!', '#ffe066');
    }
    const p = players.find((o) => o.id === e.owner);
    if (!p) {
      e.owner = -1;
      continue;
    }
    const n = (carriedBy.get(p.id) ?? 0) + 1;
    carriedBy.set(p.id, n);
    moveToward(e, { x: p.x - p.face * (34 + n * 26), y: p.y + 3 }, 320, dt);
    e.t -= dt;
    if (e.t > 0) continue;
    const b = newHelper();
    b.x = e.x;
    b.y = e.y;
    b.of = p.id;
    b.team = p.team;
    b.baby = { of: p.id, look: e.look, age: 0, bites: 0 };
    helpers.push(b);
    if (!battle.on) didJob('helper');
    fx.push({ kind: 'shell', x: e.x, y: e.y - 14, t: 0, life: 0.9 });
    addText(e.x, e.y - 60, 'A baby dino!', '#b6ff9a');
    sound('hatch');
  }
  eggs = eggs.filter((e) => e.owner < 0 || e.t > 0);
}

/** Babies stay by their dino, nip at humans, and squeak a tiny roar that trips a few of them up. */
function updateBaby(h: Helper, baby: NonNullable<Helper['baby']>, dt: number): void {
  const was = baby.age;
  baby.age += dt * (baby.look === GOLD_BABY ? 2 : 1);
  if (was < RULES.growSecs && baby.age >= RULES.growSecs) {
    h.hp = topHp(h);
    addText(h.x, h.y - 80, 'Growing up!', '#ffd23c');
    sound('hatch');
  } else if (was < RULES.giantSecs && baby.age >= RULES.giantSecs) {
    h.hp = topHp(h);
    toast('Your baby dino is a GIANT now!');
    fx.push({ kind: 'ring', x: h.x, y: h.y - 30, t: 0, life: 0.6 });
    sound('roar');
  }
  const size = sizeOf(h);
  const grown = Math.max(1, size / 0.5);
  // It waits at the base while its dino is off flying.
  const mine = players.find((p) => p.id === baby.of) ?? players[0];
  const lead = mine.where ? { ...mine, x: BASE.x, y: BASE.y + 60 } : mine;
  let prey: Human | null = null;
  let pd = 1e9;
  if (dist(h, lead) < 330)
    for (const hu of humans) {
      const d = dist(hu, h);
      if (d < pd && dist(hu, lead) < 300) {
        prey = hu;
        pd = d;
      }
    }
  let moved: boolean;
  if (prey) {
    moved = moveToward(h, prey, 260, dt, 20 + 30 * size);
    h.face = prey.x >= h.x ? 1 : -1;
    if (pd < 34 + 34 * size + (prey.kind === 'boss' ? 35 : 0) && h.atkCd <= 0) {
      h.atkCd = 0.6;
      h.biteT = 0.2;
      hitHuman(prey, Math.round(5 * bite() * grown), null, humans.length > 60);
      if (isGiant(h)) for (const o of humans) if (o !== prey && dist(o, h) < 120) hitHuman(o, 5 * bite(), null, true);
      if (prey.hp <= 0) fillRoar(mine, RULES.roarFill.baby);
      if (++baby.bites % 4 === 0) {
        h.biteT = 0.5;
        sound(isGiant(h) ? 'roar' : 'squeak', lead);
        addText(h.x, h.y - 100 * size, isGiant(h) ? 'RAAWR!' : 'rawr!', '#fff');
        for (const o of humans) if (dist(o, h) < 60 + 80 * size) knockDown(o, (o.x - h.x) * 2, (o.y - h.y) * 2, 1.6);
      }
    }
  } else {
    const a = h.id * 2.4;
    const spot = { x: lead.x + Math.cos(a) * (44 + 56 * size), y: lead.y + Math.sin(a) * (28 + 40 * size) };
    moved = moveToward(h, spot, 290, dt, 12);
    if (moved && Math.abs(spot.x - h.x) > 4) h.face = spot.x >= h.x ? 1 : -1;
  }
  h.walk = moved ? h.walk + dt : 0;
  clampWorld(h);
}

// --- Battle fighting (host only) ---

/** The closest enemy dino or enemy helper to a spot. */
function nearestFoe(team: 0 | 1, at: Vec, reach: number, playersOnly = false): Player | Helper | null {
  let best: Player | Helper | null = null;
  let bd = reach;
  for (const p of players) {
    const d = dist(p, at);
    if (p.team !== team && !p.dead && d < bd) {
      best = p;
      bd = d;
    }
  }
  if (!playersOnly)
    for (const h of helpers) {
      const d = dist(h, at) + 15; // a real dino comes first when both are close
      if (h.team !== team && h.hp > 0 && d < bd) {
        best = h;
        bd = d;
      }
    }
  return best;
}
const isPlayer = (t: Player | Helper): t is Player => 'kos' in t;
function hurtFoe(t: Player | Helper, dmg: number, by: number): void {
  if (isPlayer(t)) return hurtPlayer(t, dmg, by);
  hurtHelper(t, dmg);
  addText(t.x, t.y - 60, `-${dmg}`, '#ffe066');
}
function battleBite(p: Player): void {
  p.atkCd = 0.45;
  p.biteT = 0.25;
  const foe = nearestFoe(p.team, p, 92);
  if (foe) {
    p.face = foe.x >= p.x ? 1 : -1;
    hurtFoe(foe, BATTLE.damage, p.id);
    fillRoar(p, 0.07);
  }
  if (p === player) sfx.chomp();
}
function battleRoar(p: Player): void {
  for (const o of players) {
    if (!foes(p, o) || o.dead || dist(o, p) > BATTLE.roarReach || o.guard > 0) continue;
    o.downT = BATTLE.stun;
    hurtPlayer(o, BATTLE.roarDamage, p.id);
  }
  for (const h of helpers) {
    const d = dist(h, p);
    if (h.team === p.team || d > BATTLE.roarReach) continue;
    h.x += ((h.x - p.x) / (d || 1)) * 90;
    h.y += ((h.y - p.y) / (d || 1)) * 90;
    clampWorld(h);
    hurtHelper(h, BATTLE.roarDamage);
  }
}
function knockedOut(p: Player): void {
  const by = p.hitT < 6 ? playerOf(p.hitBy) : undefined;
  p.dead = 3;
  if (battle.phase !== 1) return;
  if (!by) {
    toast(`${p.name} got knocked out!`);
    return;
  }
  by.kos++;
  battle.score[by.team]++;
  fillRoar(by, 0.25);
  toast(`${by.name} knocked out ${p.name}!`);
  sound('coin', by);
  if (battle.score[by.team] >= BATTLE.goal) {
    battle.phase = 2;
    sound('bigRoar');
    showBattleOver();
  }
}
/** Gives a dino back the helpers it lost. */
function giveHelpers(p: Player): void {
  for (let n = helpers.filter((h) => h.of === p.id && !h.baby).length; n < BATTLE.helpers; n++) {
    const h = newHelper();
    h.x = p.x + (n ? 45 : -45);
    h.y = p.y + 15;
    h.of = p.id;
    h.team = p.team;
    helpers.push(h);
  }
}

/** Battle helpers and babies follow their dino and go for enemies that come close. */
function updateFighters(dt: number): void {
  for (const h of helpers) {
    h.atkCd -= dt;
    h.biteT -= dt;
    h.hurtT -= dt;
    if (h.hp <= 0) continue;
    const lead = playerOf(h.of);
    if (!lead) {
      h.hp = 0;
      continue;
    }
    h.team = lead.team;
    if (h.baby) h.baby.age += dt * 2;
    const foe = dist(h, lead) < 380 || lead.dead ? nearestFoe(lead.team, h, 250) : null;
    let moved: boolean;
    if (foe) {
      moved = moveToward(h, foe, h.baby ? 235 : 190, dt, 42);
      h.face = foe.x >= h.x ? 1 : -1;
      if (dist(foe, h) < 58 && h.atkCd <= 0) {
        h.atkCd = h.baby ? 0.7 : 0.9;
        h.biteT = 0.2;
        hurtFoe(foe, h.baby ? BATTLE.helperDamage - 1 : BATTLE.helperDamage, lead.id);
      }
    } else {
      const a = h.id * 2.4;
      const spot = { x: lead.x + Math.cos(a) * 78, y: lead.y + Math.sin(a) * 48 };
      moved = moveToward(h, spot, 215, dt, 14);
      if (moved && Math.abs(spot.x - h.x) > 4) h.face = spot.x >= h.x ? 1 : -1;
    }
    h.walk = moved ? h.walk + dt : 0;
    clampWorld(h);
  }
  helpers = helpers.filter((h) => h.hp > 0);
  for (let i = 0; i < helpers.length; i++)
    for (let j = i + 1; j < helpers.length; j++) {
      const a = helpers[i];
      const b = helpers[j];
      const d = dist(a, b);
      if (d > 0.01 && d < 36) {
        const push = (36 - d) / 4 / d;
        a.x -= (b.x - a.x) * push;
        a.y -= (b.y - a.y) * push;
      }
    }
}

/** A bot chases dinos, picks up eggs, runs home to heal, roars, and (if it's clever) dodges lava. */
function updateBot(p: Player, dt: number): void {
  const b = BATTLE.bots[battle.skill];
  p.atkHeld = false;
  if (p.downT > 0) {
    p.walk = 0;
    return;
  }
  const home = TEAM[p.team].nest;
  const foe = nearestFoe(p.team, p, 1e9, true) ?? nearestFoe(p.team, p, 1e9);
  const close = nearestFoe(p.team, p, 100);
  let goal: Vec = foe ?? home;
  let stop = foe ? 58 : 20;
  const egg = eggs.find((e) => e.owner < 0 && dist(e, p) < 260);
  // It keeps resting at home until it feels better.
  const resting = dist(p, home) < BATTLE.nestR && p.hp < maxHp() * 0.85;
  if (p.hp < maxHp() * 0.3 || resting) {
    goal = home;
    stop = 40;
  } else if (egg && (!foe || dist(foe, p) > 170)) {
    goal = egg;
    stop = 0;
  } else if (foe) {
    // Come in from its own side, so a pack of bots spreads out.
    const a = p.id * 2.1 + time * 0.3;
    if (dist(foe, p) > 180) goal = { x: foe.x + Math.cos(a) * 80, y: foe.y + Math.sin(a) * 60 };
  }
  const danger = wild.bombs.find((o) => !o.star && dist(o, p) < BLAST + 25);
  if (danger && hash(p.id, Math.floor(danger.x)) < b.wits) {
    const d = dist(danger, p) || 1;
    goal = { x: p.x + ((p.x - danger.x) / d) * 200 + 1, y: p.y + ((p.y - danger.y) / d) * 200 };
    stop = 0;
  }
  const moved = moveToward(p, goal, b.speed, dt, stop);
  if (moved && Math.abs(goal.x - p.x) > 4) p.face = goal.x >= p.x ? 1 : -1;
  const ride = carried(land(), p);
  p.x += ride.x * dt;
  p.y += ride.y * dt;
  clampWorld(p);
  p.walk = moved ? p.walk + dt : 0;
  if (close && p.atkCd <= 0) {
    playerAttack(p);
    p.atkCd = b.wait * (0.8 + Math.random() * 0.5);
  }
  if (p.roar >= 1 && foe && dist(foe, p) < 260 && Math.random() < dt * 1.5) giantRoar(p);
}

function updateBattle(dt: number): void {
  time += dt;
  for (const p of players) {
    const was = p.dead;
    updatePlayer(p, dt);
    if (was && !p.dead) giveHelpers(p);
  }
  updateEggs(dt);
  updateFighters(dt);
  updateWild(dt, land(), wildWorld());
  for (const m of meats) m.age += dt;
  meats = meats.filter((m) => m.age >= 0 && m.age < 20);
  for (const f of fx) f.t += dt;
  fx = fx.filter((f) => f.t < f.life);
}

function updateHelpers(dt: number): void {
  for (const h of helpers) {
    if (h.hp <= 0) continue;
    if (h.baby) {
      h.atkCd -= dt;
      h.biteT -= dt;
      h.hurtT -= dt;
      updateBaby(h, h.baby, dt);
      continue;
    }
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
  eggs = eggs.filter((e) => e.owner >= 0);
  resetWild();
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

/** What the volcano, the slides and the rainbow crystal can do here. */
const wildWorld = () => ({
  half: worldHalf(),
  baseR: baseR(),
  players: players.filter((p) => !p.dead && !p.where),
  humans,
  safe: safeIn,
  hurt: hurtPlayer,
  strike(h: Human, power: number, dx: number, dy: number) {
    knockDown(h, dx, dy);
    hitHuman(h, RULES.humanHealth * healthMult() * power, null, true);
  },
  banner,
  sound,
  meat(at: Vec) {
    meats.push({ ...at, vx: 0, vy: 0, age: 0 });
    fx.push({ kind: 'poof', x: at.x, y: at.y - 8, t: 0, life: 0.4 });
  },
  egg: (at: Vec) => dropEgg(at),
  power() {
    for (const p of players) fillRoar(p, 1);
  },
});

function update(dt: number): void {
  if (battle.on) {
    if (battle.phase === 1) updateBattle(dt);
    return;
  }
  time += dt;
  for (const p of players) updatePlayer(p, dt);
  updateEggs(dt);
  updateHelpers(dt);
  updateWild(dt, land(), wildWorld());
  updateIsles(dt);
  updateNight(dt);
  updateTurrets(dt);
  updateHumans(dt);
  updateMeat(dt);
  updateWaves(dt);
  spawnT -= dt;
  if (spawnT <= 0) {
    spawnT = 1.4;
    let roaming = 0;
    for (const h of humans) if (!h.wave && h.kind !== 'raptor') roaming++;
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
      for (const h of helpers) h.hp = topHp(h);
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

// --- Things that only live on this screen: toppled plants, footprints, dust and camera shake ---
let felled: { x: number; y: number; t: number }[] = [];
let prints: { x: number; y: number; t: number; big: number; face: number }[] = [];
let dust: { x: number; y: number; t: number; r: number }[] = [];
const lastStep = new Map<number, { x: number; y: number; n: number }>();
let shake = 0;
const STAY_DOWN = 5;
const DUST: Record<MapKind, string> = { grass: '#8f8a5e', ice: '#ffffff', lava: '#5c4f4a', neon: '#6a5fae', desert: '#e0bd84', swamp: '#6a6a44', jungle: '#8a7a52', moon: '#c8c8ce' };

function updateScene(dt: number): void {
  for (const f of fx) {
    if (f.kind !== 'big' || f.felt) continue;
    f.felt = true;
    felled.push({ x: f.x, y: f.y, t: 0 });
    shake = 1;
    navigator.vibrate?.(200);
  }
  for (const f of felled) f.t += dt;
  felled = felled.filter((f) => f.t < STAY_DOWN + 1.5);
  shake = Math.max(0, shake - dt * 1.3);
  for (const p of players) {
    const l = lastStep.get(p.id);
    if (!l || dist(l, p) > 120) lastStep.set(p.id, { x: p.x, y: p.y, n: 0 });
    else if (dist(l, p) > 30 && !p.dead && p.where !== 1) {
      const big = 1 + morph * 0.12;
      const a = Math.atan2(p.y - l.y, p.x - l.x);
      const side = l.n % 2 ? 6 : -6;
      prints.push({ x: p.x - Math.sin(a) * side, y: p.y + Math.cos(a) * side, t: 0, big, face: a });
      for (let i = 0; i < 3; i++) dust.push({ x: p.x - p.face * 8 + (Math.random() - 0.5) * 18, y: p.y + (Math.random() - 0.5) * 6, t: 0, r: (7 + Math.random() * 7) * big });
      lastStep.set(p.id, { x: p.x, y: p.y, n: l.n + 1 });
    }
  }
  for (const p of prints) p.t += dt;
  for (const d of dust) d.t += dt;
  prints = prints.filter((p) => p.t < 9);
  dust = dust.filter((d) => d.t < 0.8);
}

/** Draws something rooted at (x, y), flat on the ground if a giant roar just blew it over. */
function stand(x: number, y: number, draw: () => void): void {
  let lean = 0;
  for (const f of felled) {
    const d = Math.hypot(x - f.x, y - f.y);
    if (d > RULES.roarReach) continue;
    const t = f.t - d / 1500; // the blast takes a moment to get there
    if (t <= 0) continue;
    const up = Math.max(0, Math.min(1, (t - STAY_DOWN) / 0.7));
    const k = Math.min(1, t / 0.35) ** 2 * (1 - up * up * (3 - 2 * up));
    lean = (x >= f.x ? 1 : -1) * (1.32 * k + (t < 0.7 && t > 0.35 ? Math.sin((t - 0.35) * 18) * 0.08 : 0));
  }
  if (!lean) return draw();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

function drawPrints(): void {
  ctx.lineCap = 'round';
  for (const p of prints) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, 0.6);
    ctx.rotate(p.face);
    ctx.globalAlpha = 0.34 * Math.min(1, (9 - p.t) / 4);
    ctx.strokeStyle = '#120c06';
    ctx.lineWidth = 3.4 * p.big;
    ctx.beginPath();
    for (const a of [-0.55, 0, 0.55]) {
      ctx.moveTo(-3, 0);
      ctx.lineTo(Math.cos(a) * 10 * p.big, Math.sin(a) * 10 * p.big);
    }
    ctx.stroke();
    ctx.restore();
  }
}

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
      if (!battle.on && [0, 1, 2].some((i) => Math.hypot((x - isleAt(i).x) / (ISLE.rx + 150), (y - isleAt(i).y) / (ISLE.ry + 130)) < 1)) continue;
      const inside = Math.abs(x) < half - 10 && Math.abs(y) < half - 10;
      if (!inside) {
        if (kind === 'grass' && r < 0.5) stand(x, y, () => drawTree(x, y, 0.8 + r));
        else if (kind === 'ice' && r < 0.45) stand(x, y, () => drawGlacier(x, y, 0.8 + r));
        else if (kind === 'lava') {
          if (r < 0.22) stand(x, y, () => drawObsidian(x, y, 1.2 + r * 2));
          else if (r > 0.8) glow(ctx, x, y, 34, '#ffd870', 0.5 + Math.sin(time * 3 + ph) * 0.3);
        } else if (kind === 'neon') {
          if (r < 0.4) blob(x, y, 1.6, 1.6, `rgba(255,255,255,${0.4 + Math.sin(time * 2 + ph) * 0.3})`);
          else if (r > 0.9) stand(x, y, () => drawCrystal(x, y, 0.8, NEON[Math.floor(r * 50) % NEON.length], ph));
        } else if (kind === 'desert') {
          if (r < 0.25) boulder(ctx, x, y, 40 + r * 90, 30 + r * 60, r * 100);
          else if (r < 0.4) stand(x, y, () => drawCactus(x, y, 0.8 + r));
        } else if (kind === 'swamp' && r < 0.5) stand(x, y, () => drawTree(x, y, 0.9 + r));
        else if (kind === 'jungle' && r < 0.62) stand(x, y, () => drawPalm(x, y, 0.9 + r));
        else if (kind === 'moon' && r < 0.4) blob(x, y, 1.5, 1.5, `rgba(255,255,255,${0.5 + Math.sin(time * 2 + ph) * 0.3})`);
        continue;
      }
      if ((battle.on ? TEAM.some((t) => dist({ x, y }, t.nest) < BATTLE.nestR + 30) : Math.hypot(x, y) < baseR() + 40) || onMountain(land(), x, y) || (!battle.on && [0, 1, 2].some((i) => dist({ x, y }, mudAt(i)) < 100))) continue;
      if (kind === 'grass') {
        if (r < 0.28) drawTuft(x, y);
        else if (r < 0.36) drawFlower(x, y, r < 0.32 ? '#fff' : '#ffd1e8');
        else if (r < 0.39) boulder(ctx, x, y, 15, 10, r * 100);
        else if (r < 0.46) stand(x, y, () => drawBush(x, y, 0.8 + (r - 0.39) * 5, r < 0.42));
        else if (r < 0.52) stand(x, y, () => drawFern(x, y, 0.9 + (r - 0.46) * 4));
        else if (r < 0.55) drawFlower(x, y, '#9fd0ff');
        else if (r > 0.93) stand(x, y, () => drawTree(x, y, 0.75 + (r - 0.93) * 5));
      } else if (kind === 'ice') {
        if (r < 0.14) drawDrift(x, y, 0.8 + r * 3);
        else if (r < 0.22) stand(x, y, () => drawIceCrystal(x, y));
        else if (r < 0.26) drawIcePatch(x, y);
        else if (r > 0.9) stand(x, y, () => drawGlacier(x, y, 0.6 + (r - 0.9) * 4));
      } else if (kind === 'lava') {
        if (r < 0.12) stand(x, y, () => drawObsidian(x, y, 0.7 + r * 3));
        else if (r < 0.2) drawLavaCrack(x, y, ph);
        else if (r < 0.24) boulder(ctx, x, y, 9, 6, r * 100);
        else if (r > 0.9) drawLavaPool(x, y, 0.8 + (r - 0.9) * 4, ph);
      } else if (kind === 'desert') {
        if (r < 0.06) drawBones(x, y);
        else if (r < 0.16) boulder(ctx, x, y, 10 + r * 60, 7 + r * 40, r * 100);
        else if (r < 0.2) drawTuft(x, y);
        else if (r > 0.88) stand(x, y, () => drawCactus(x, y, 0.7 + (r - 0.88) * 5));
      } else if (kind === 'swamp') {
        if (r < 0.14) drawTuft(x, y);
        else if (r < 0.24) stand(x, y, () => drawFern(x, y, 0.8 + (r - 0.14) * 4));
        else if (r < 0.27) boulder(ctx, x, y, 13, 9, r * 100);
        else if (r > 0.86 && r < 0.95) drawPond(x, y, 0.8 + (r - 0.86) * 6, ph);
        else if (r >= 0.95) stand(x, y, () => drawTree(x, y, 0.7 + (r - 0.95) * 8));
      } else if (kind === 'jungle') {
        if (r < 0.2) stand(x, y, () => drawFern(x, y, 0.9 + r * 2));
        else if (r < 0.32) drawTuft(x, y);
        else if (r < 0.38) drawFlower(x, y, r < 0.35 ? '#ff7a5a' : '#c78aff');
        else if (r < 0.46) stand(x, y, () => drawBush(x, y, 0.9 + (r - 0.38) * 5, r < 0.41));
        else if (r < 0.5) boulder(ctx, x, y, 17, 12, r * 100);
        else if (r > 0.88) stand(x, y, () => drawPalm(x, y, 0.75 + (r - 0.88) * 4));
      } else if (kind === 'moon') {
        if (r < 0.1) boulder(ctx, x, y, 8 + r * 120, 6 + r * 80, r * 100);
        else if (r > 0.86) drawCrater(x, y, 0.4 + (r - 0.86) * 6);
      } else {
        if (r < 0.16) stand(x, y, () => drawGlowRock(x, y, 0.7 + r * 2, NEON[Math.floor(r * 97) % NEON.length], ph));
        else if (r < 0.2) glow(ctx, x, y, 12, NEON[Math.floor(r * 131) % NEON.length], 0.9);
        else if (r > 0.96) stand(x, y, () => drawCrystal(x, y, 0.7, NEON[Math.floor(r * 71) % NEON.length], ph));
      }
    }
  }

  drawFence(half, cam, kind);
  if (!battle.on) for (let i = 0; i < ISLES; i++) drawIsle(i, cam, kind);

  if (battle.on) {
    for (const t of TEAM) drawTeamNest(t.nest, t.color, made);
    ctx.restore();
    return;
  }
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

/** A battle team's home: dinos heal inside it. */
function drawTeamNest(at: Vec, color: string, made: (typeof GROUND)[MapKind]): void {
  const r = BATTLE.nestR;
  softShadow(ctx, at.x + 6, at.y + 8, r * 1.1, r * 0.95, 0.5);
  ctx.fillStyle = fillOf(ctx, made.nest[0], 0, 0, 220, made.nest[1]);
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  puff(ctx, at.x, at.y, r * 0.9, color, 0.35);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55 + Math.sin(time * 2) * 0.15;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 - Math.PI / 2;
    boulder(ctx, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.8 + 5, 15, 11, i % 7);
  }
  softShadow(ctx, at.x + 3, at.y - 40, 9, 4, 0.45);
  solid(ctx, tube([[at.x, at.y - 40], [at.x, at.y - 125]], [5, 3.6]), fillOf(ctx, 'wood', 0, 0, 30, '#8a6238'), 2);
  const w = (u: number) => Math.sin(time * 4 - u * 4) * 3 * u;
  solid(ctx, outline([[at.x + 1, at.y - 123], [at.x + 18, at.y - 120 + w(0.5)], [at.x + 50, at.y - 110 + w(1)], [at.x + 18, at.y - 97 + w(0.5)], [at.x + 1, at.y - 92]]), fillOf(ctx, 'cloth', 0, 0, 24, color), 4);
}
/** Team color under a dino's feet. */
function teamRing(x: number, y: number, r: number, team: 0 | 1): void {
  glow(ctx, x, y, r * 1.5, TEAM[team].color, 0.35);
  ctx.strokeStyle = TEAM[team].color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/** A secret island in its own lake (of lava, on Lava Lounge), with a prize in the middle. */
function drawIsle(i: number, cam: Vec, kind: MapKind): void {
  const at = isleAt(i);
  if (Math.abs(at.x - cam.x) > W / scale / 2 + 420 || Math.abs(at.y - cam.y) > H / scale / 2 + 360) return;
  const ring = (k: number, wob: number) => {
    const p = new Path2D();
    for (let a = 0; a < 48; a++) {
      const t = (a / 48) * Math.PI * 2;
      const r = k + Math.sin(t * 3 + i) * 0.035 + Math.sin(t * 7 + i * 2) * 0.02 + Math.sin(time * 1.3 + t * 5) * wob;
      p.lineTo(at.x + Math.cos(t) * ISLE.rx * r, at.y + Math.sin(t) * ISLE.ry * r);
    }
    p.closePath();
    return p;
  };
  const lava = kind === 'lava';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill(ring(1.62, 0));
  ctx.save();
  const lake = ring(1.56, 0);
  ctx.clip(lake);
  if (lava) ctx.fillStyle = fillOf(ctx, 'lava', time * 6, 0, 240);
  else {
    const g = ctx.createRadialGradient(at.x, at.y, ISLE.ry, at.x, at.y, ISLE.rx * 1.6);
    const [near, deep] = kind === 'ice' ? ['#a8dcea', '#2f6f94'] : kind === 'neon' ? ['#5a4ae0', '#1a1060'] : kind === 'swamp' ? ['#7d9a62', '#2c4630'] : ['#7cc6c4', '#1f5f7c'];
    g.addColorStop(0, near);
    g.addColorStop(1, deep);
    ctx.fillStyle = g;
  }
  ctx.fill(lake);
  ctx.strokeStyle = lava ? 'rgba(255,230,140,0.4)' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2.5;
  for (const k of [1.12, 1.27, 1.42]) ctx.stroke(ring(k + Math.sin(time * 0.9 + k * 9) * 0.02, 0.012));
  ctx.restore();
  ctx.fillStyle = fillOf(ctx, 'sand', 0, 0, 160, lava ? '#5a4a44' : '#e2c890');
  ctx.fill(ring(1.03, 0.004));
  ctx.fillStyle = fillOf(ctx, GROUND[kind].land[0], 0, 0, 170, GROUND[kind].land[1]);
  ctx.fill(ring(0.84, 0));
  for (const [dx, dy, s] of [[-150, -40, 0.95], [-105, -88, 1.1], [120, -80, 1], [160, -20, 0.85]]) drawPalm(at.x + dx, at.y + dy, s);
  for (const [dx, dy] of [[-120, 50], [100, 62], [30, -100]]) boulder(ctx, at.x + dx, at.y + dy, 17, 12, Math.abs(dx) % 7);
  const ready = !(loot[i] > 0);
  softShadow(ctx, at.x, at.y + 2, 30, 9, 0.5);
  ctx.save();
  ctx.translate(at.x, at.y);
  if (i === 0) drawChest(ctx, !ready);
  else if (ready) {
    glow(ctx, 0, -18, 70, '#ffd860', 0.5 + Math.sin(time * 3) * 0.15);
    if (i === 1) {
      ctx.scale(1.5, 1.5);
      drawEgg(ctx, GOLD_BABY, 0);
    } else
      for (const [x, y] of [[-20, 0], [18, 2], [0, -10], [-8, 8], [10, -20]]) {
        ctx.save();
        ctx.translate(x, y - 8);
        drawMeat(ctx, 1.4);
        ctx.restore();
      }
  }
  ctx.restore();
}

/** While you fly, golden arrows point at islands that still have treasure. */
function drawIsleArrows(cam: Vec): void {
  if (player.where !== 1) return;
  for (let i = 0; i < ISLES; i++) {
    if (loot[i] > 0) continue;
    const at = isleAt(i);
    const sx = (at.x - cam.x) * scale + W / 2;
    const sy = (at.y - cam.y) * scale + H / 2;
    if (sx > 0 && sx < W && sy > 0 && sy < H) continue;
    ctx.save();
    ctx.translate(Math.max(34, Math.min(W - 34, sx)), Math.max(110, Math.min(H - 66, sy)));
    ctx.fillStyle = '#ffd23c';
    ctx.strokeStyle = 'rgba(60,30,0,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = '#4a2a00';
    ctx.font = '900 22px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', 0, 8);
    ctx.rotate(Math.atan2(sy - H / 2, sx - W / 2));
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(19, -8);
    ctx.lineTo(19, 8);
    ctx.fill();
    ctx.restore();
  }
}

/** Night: everything goes dark blue except around dinos and the base. Raptors' eyes shine through. */
let nightCv: HTMLCanvasElement | null = null;
function drawNight(cam: Vec): void {
  const n = darkness();
  if (n <= 0) return;
  nightCv ??= document.createElement('canvas');
  const w = Math.ceil(W / 4);
  const h = Math.ceil(H / 4);
  if (nightCv.width !== w || nightCv.height !== h) {
    nightCv.width = w;
    nightCv.height = h;
  }
  const g = nightCv.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  g.fillStyle = `rgba(5,9,34,${0.76 * n})`;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const light = (v: Vec, r: number, power: number) => puff(g, ((v.x - cam.x) * scale + W / 2) / 4, ((v.y - cam.y) * scale + H / 2) / 4, (r * scale) / 4, '#ffffff', power);
  for (const p of players) if (!p.dead) light({ x: p.x, y: p.y - 40 }, 300, 0.9);
  light(BASE, baseR() * 2, 0.8);
  const m = land();
  if (m === 'volcano' || m === 'rainbow') light({ x: mountainAt(m).x, y: mountainAt(m).y - 140 }, 330, 0.8);
  for (const b of wild.bombs) light(b, 150, 0.7);
  ctx.drawImage(nightCv, 0, 0, W, H);
  for (const o of humans) {
    if (o.kind !== 'raptor') continue;
    const x = (o.x + o.face * 19 - cam.x) * scale + W / 2;
    const y = (o.y - 47 - cam.y) * scale + H / 2;
    if (Math.sin(time * 1.3 + o.id) > 0.97) continue; // it blinks
    glow(ctx, x, y, 15 * scale, '#ff3a1a', n);
    glow(ctx, x, y, 5 * scale, '#fff0a0', n);
  }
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

  if (!battle.on) for (let i = 0; i < 3; i++) drawMud(i);
  drawPrints();
  const kindHere = land();
  drawWildGround(ctx, kindHere, time);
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
  const party = dancing(kindHere);
  if (kindHere) {
    const m = mountainAt(kindHere);
    const behind = !player.dead && Math.abs(player.x - m.x) < 190 && player.y < m.y && player.y > m.y - 320;
    list.push({ y: m.y + 20, draw: () => drawMountain(ctx, kindHere, time, behind) });
  }
  for (const e of eggs) {
    list.push({
      y: e.y,
      draw: () => {
        const mine = e.owner >= 0;
        const near = mine ? 1 - e.t / RULES.hatchSecs : 0;
        shadow(e.x, e.y, 12);
        if (!mine) glow(ctx, e.x, e.y - 14, 44, '#ffe9a0', 0.4 + Math.sin(time * 4 + e.id) * 0.2);
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(Math.sin(time * (5 + near * 20) + e.id) * (mine ? 0.08 + near * 0.18 : 0.04));
        drawEgg(ctx, e.look, near);
        ctx.restore();
      },
    });
  }
  /** Lays someone flat on their back, with a hop as they're thrown. */
  const tumble = (h: Human) => {
    const flat = Math.min(1, h.downT / 0.4);
    const fast = Math.min(1, Math.hypot(h.kx, h.ky) / 400);
    ctx.translate(0, -Math.abs(Math.sin(time * 9 + h.id)) * 34 * fast - 7 * flat);
    ctx.rotate((-Math.PI / 2) * flat - fast * Math.sin(time * 9 + h.id) * 0.8);
  };
  for (const h of humans) {
    list.push({
      y: h.y,
      draw: () => {
        if (h.kind === 'raptor') {
          shadow(h.x, h.y, 20);
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.scale(h.face * 0.62, 0.62);
          if (h.downT > 0) tumble(h);
          drawDino(ctx, NIGHT_LOOK, { walk: h.walk, mouth: h.swing > 0 ? 1 : 0, flash: h.hurtT > 0, life: time + h.id });
          ctx.restore();
          if (h.hp < h.maxHp) drawBar(h.x, h.y - 62, 34, h.hp / h.maxHp, '#ff6b6b');
          return;
        }
        if (h.kind === 'boss') {
          shadow(h.x, h.y, 46);
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.scale(h.face * 2.5, 2.5);
          if (party) ctx.rotate(Math.sin(time * 8) * 0.14);
          else if (h.downT > 0) ctx.rotate(Math.sin(h.downT * 9) * 0.12);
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
        if (party) glow(ctx, 0, 2, 40, `hsl(${(Math.floor(time * 3 + h.id) * 60) % 360},95%,60%)`, 0.8);
        else if (!crowd) castShadow(ctx, 'human', h.face * big, big);
        ctx.scale(h.face * big * (party && Math.floor(time * 2 + h.id) % 2 ? -1 : 1), big);
        if (h.downT > 0) tumble(h);
        else if (party) {
          ctx.translate(0, -Math.abs(Math.sin(time * 7 + h.id)) * 12);
          ctx.rotate(Math.sin(time * 7 + h.id) * 0.25);
        }
        const look = humanLookFor(h.kind as Exclude<HumanKind, 'raptor'>, humanLook(h.look));
        drawHuman(ctx, look, h.walk, party ? Math.abs(Math.sin(time * 7 + h.id)) : h.swing, h.hurtT > 0);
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
        // Babies start out tiny and grow until they're as big as a helper.
        const size = sizeOf(h);
        shadow(h.x, h.y, 31 * size);
        if (battle.on) teamRing(h.x, h.y, 30 * size, h.team ?? 0);
        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.baby || helpers.length < 40) castShadow(ctx, 'dino', h.face * size, size);
        ctx.scale(h.face * size, size);
        drawDino(ctx, h.baby ? BABY_LOOKS[h.baby.look] : HELPER_LOOK, { walk: h.walk, mouth: h.biteT > 0 ? 1 : 0, flash: h.hurtT > 0, life: time + h.id });
        if (h.baby && h.baby.age < 12) drawShellHat(ctx, h.baby.look);
        ctx.restore();
        if (h.hp < topHp(h)) drawBar(h.x, h.y - 88 * size - 4, 30 + 20 * size, h.hp / topHp(h), battle.on ? TEAM[h.team ?? 0].color : '#4ade80');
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
  if (!battle.on && !players.some((p) => p.where)) {
    const at = perch();
    list.push({
      y: at.y,
      draw: () => {
        shadow(at.x, at.y, 34);
        ctx.save();
        ctx.translate(at.x, at.y);
        ctx.scale(1.25, 1.25);
        drawPtero(ctx, null, time);
        ctx.restore();
      },
    });
  }
  for (const p of players) {
    if (p.dead) continue;
    list.push({
      y: p.where === 1 ? 1e6 : p.y,
      draw: () => {
        const s = 1 + morph * 0.12;
        if (p.where === 1) {
          // High up: a small shadow far below, and the dino holding on to the pterodactyl's back.
          const up = 95 + Math.sin(time * 3) * 7;
          softShadow(ctx, p.x + 40, p.y, 70, 20, 0.45);
          ctx.save();
          ctx.translate(p.x, p.y - up);
          ctx.scale(p.face * 1.75, 1.75);
          ctx.rotate(p.walk ? 0.07 : 0);
          ctx.save();
          ctx.translate(-2, -34);
          ctx.scale(0.42 * s, 0.42 * s);
          drawDino(ctx, morph ? MORPH_LOOKS[morph] : FIGHTER_LOOKS[p.id % FIGHTER_LOOKS.length], { walk: 0, mouth: 0.3, flash: false, life: time, detail: true });
          ctx.restore();
          drawPtero(ctx, Math.sin(time * (p.walk ? 8 : 5)), time);
          ctx.restore();
          if (players.length > 1) drawTag(p, p.x, p.y - up - 150);
          return;
        }
        if (p.where > 1) {
          // The pterodactyl waits next to you on an island.
          const at = isleAt(p.where - 2);
          shadow(at.x + 75, at.y + 70, 30);
          ctx.save();
          ctx.translate(at.x + 75, at.y + 70);
          ctx.scale(-1.2, 1.2);
          drawPtero(ctx, null, time);
          ctx.restore();
        }
        shadow(p.x, p.y, 30 * s);
        if (battle.on) teamRing(p.x, p.y, 38, p.team);
        if (morph >= 3) {
          glow(ctx, p.x, p.y - 38 * s, 74 * s, '#b98aff', 0.45 + Math.sin(time * 4) * 0.15);
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.guard > 0) ctx.globalAlpha = 0.6 + Math.sin(time * 14) * 0.25;
        castShadow(ctx, 'dino', p.face * s, s);
        if (p.downT > 0) ctx.rotate(-p.face * 1.35 * Math.min(1, p.downT / 0.3));
        ctx.scale(p.face * s, s);
        drawDino(ctx, morph ? MORPH_LOOKS[morph] : FIGHTER_LOOKS[p.id % FIGHTER_LOOKS.length], {
          walk: p.walk,
          mouth: p.biteT > 0 ? 1 : 0,
          flash: p.hurtT > 0,
          life: time + p.id * 1.7,
          detail: true,
        });
        ctx.restore();
        if (!p.where && inMud(p)) {
          // Up to the knees in mud, and splashed with it.
          const hide = hidden(p);
          prop('mudfront', 120, 50, (g) => {
            const front = outline([[-46, -4], [-30, -17], [-10, -12], [8, -19], [30, -13], [46, -4], [30, 8], [-28, 9]]);
            solid(g, front, fillOf(g, 'mud', 10, 0, 80, '#59401f'), 5, 0.12);
          })(p.x, p.y + 6, s);
          for (let i = 0; i < 9; i++) puff(ctx, p.x + (hash(i, 3) - 0.5) * 70 * s, p.y - (14 + hash(3, i) * 48) * s, (4 + hash(i, i) * 6) * s, '#4e3820', 0.8);
          if (p === player) {
            ctx.font = '900 14px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(0,0,0,0.6)';
            const word = hide ? 'Hidden!' : 'Stop biting to hide';
            ctx.strokeText(word, p.x, p.y - 104 * s);
            ctx.fillStyle = hide ? '#b6ff9a' : '#ffe066';
            ctx.fillText(word, p.x, p.y - 104 * s);
          }
        }
        drawBar(p.x, p.y - 92 * s, 50, p.hp / maxHp(), battle.on ? TEAM[p.team].color : inBase(p) ? '#7dff8a' : '#4ade80');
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

  for (const d of dust) puff(ctx, d.x, d.y - d.t * 14, d.r * (1 + d.t * 1.6), DUST[mapKind()], 0.5 * (1 - d.t / 0.8));
  drawWildAir(ctx, kindHere, time);
  // Clouds pass over the land.
  if (mapKind() !== 'neon' && mapKind() !== 'moon') {
    const span = 2600;
    for (let i = 0; i < 7; i++) {
      const cx = cam.x + ((((hash(i, 1) * span + time * 26 - cam.x) % span) + span) % span) - span / 2;
      const cy = cam.y + ((((hash(1, i) * span + time * 9 - cam.y) % span) + span) % span) - span / 2;
      puff(ctx, cx, cy, 330 + hash(i, i) * 200, '#0c1018', 0.24);
    }
  }

  for (const f of fx) {
    const k = f.t / f.life;
    if (f.kind === 'poof') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + f.x;
        const r = 8 + k * 36;
        puff(ctx, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.6 - k * 12, 15 + k * 16, i % 2 ? '#d9ccb2' : '#b8a88c', (1 - k) * 0.7);
      }
    } else if (f.kind === 'shell') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = k * 48;
        ctx.save();
        ctx.translate(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.5 - Math.sin(k * Math.PI) * 34);
        ctx.rotate(a + k * 7);
        ctx.globalAlpha = 1 - k * k;
        solid(ctx, outline([[-6, 1], [-2, -5], [5, -3], [6, 4], [0, 5]]), '#efe6d0', 2);
        ctx.restore();
      }
    } else if (f.kind === 'big') {
      // The blast rolls outward as rings of air and flying dirt.
      const reach = RULES.roarReach * (1 - (1 - k) ** 2);
      for (let i = 0; i < 3; i++) {
        const r = reach - i * 46;
        if (r <= 0) continue;
        ctx.strokeStyle = `rgba(255,246,220,${(1 - k) * (0.75 - i * 0.2)})`;
        ctx.lineWidth = 26 * (1 - k) + 2;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y - 20, r, r * 0.86, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2 + hash(i, 3);
        const r = reach * (0.86 + hash(i, 4) * 0.14);
        puff(ctx, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.86 - hash(i, 5) * 40 * k, 34 + k * 46, DUST[mapKind()], (1 - k) * 0.7);
      }
      ctx.fillStyle = `rgba(255,232,150,${Math.min(1, (1 - k) * 2)})`;
      ctx.strokeStyle = `rgba(90,26,4,${Math.min(1, (1 - k) * 2)})`;
      ctx.font = `900 ${Math.round(62 + Math.min(1, k * 5) * 46)}px Fredoka, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 14;
      const jx = f.x + Math.sin(time * 70) * 5 * (1 - k);
      ctx.strokeText('ROOAAAR!', jx, f.y - 96);
      ctx.fillText('ROOAAAR!', jx, f.y - 96);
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
  const text = p === player ? 'YOU' : p.name;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = battle.on ? TEAM[p.team].color : tagColor(p);
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 18, w, 20, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x, y - 3);
}

/** Small arrows at the edge of the screen pointing at enemy dinos out of sight. */
function drawFoeArrows(cam: Vec): void {
  for (const p of players) {
    if (p.dead || !foes(p, player)) continue;
    const sx = (p.x - cam.x) * scale + W / 2;
    const sy = (p.y - 40 - cam.y) * scale + H / 2;
    if (sx > 0 && sx < W && sy > 0 && sy < H) continue;
    const a = Math.atan2(sy - H / 2, sx - W / 2);
    ctx.save();
    ctx.translate(Math.max(26, Math.min(W - 26, sx)), Math.max(70, Math.min(H - 60, sy)));
    ctx.rotate(a);
    ctx.fillStyle = TEAM[p.team].color;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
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
  const full = player.roar >= 1;
  (roarBar.firstElementChild as HTMLElement).style.width = `${player.roar * 100}%`;
  roarBar.classList.toggle('full', full);
  const label = full ? (touchFirst ? 'ROAR IS READY!' : 'ROAR IS READY! PRESS R') : 'ROAR METER';
  if (roarBar.lastElementChild!.textContent !== label) roarBar.lastElementChild!.textContent = label;
  roarBtn.hidden = !full || player.dead > 0 || player.where > 0;
  const choice = flyChoice();
  flyBtn.hidden = !choice;
  const fly = choice === 'land' ? 'Land' : 'Fly!';
  if (flyBtn.textContent !== fly) flyBtn.textContent = fly;
  if (battle.on) {
    const text = `${battle.score[0]}|${battle.score[1]}|${Math.ceil(player.hp)}`;
    if (text === hudKey) return;
    hudKey = text;
    const score = $('score');
    score.querySelector('.t0')!.textContent = `${TEAM[0].name} ${battle.score[0]}`;
    score.querySelector('span')!.textContent = `first to ${BATTLE.goal}`;
    score.querySelector('.t1')!.textContent = `${battle.score[1]} ${TEAM[1].name}`;
    $('hpText').textContent = `${Math.ceil(player.hp)}/${maxHp()}`;
    ($('hud').querySelector('.hp .bar i') as HTMLElement).style.width = `${(player.hp / maxHp()) * 100}%`;
    shopBtn.hidden = sellBtn.hidden = helpEl.hidden = true;
    return;
  }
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
  | { t: 'me'; x: number; y: number; f: 1 | -1; m: boolean; a: boolean; n: number; w: number }
  | { t: 'atk' }
  | { t: 'roar' }
  | { t: 'team' }
  | { t: 'sell' }
  | { t: 'buy'; id: string; many: boolean };
interface Snap {
  t: 's';
  /** coins, morph, area, mapNo, waveNo, waveT, wave humans left, baseHp, barrierHits, barrierBroken, turrets, helpers, waveEvery, teeth, tough, wall, legs, jobNo, jobGot, clock, then the 3 islands' treasure */
  g: number[];
  /** hp, dead, meat, spawnN, x, y, hurt, roar meter, stunned */
  you: number[];
  P: number[][];
  H: number[][];
  D: number[][];
  M: number[];
  T: number[][];
  F: [number, number, number, number, number, string?, string?][];
  E: NetEvent[];
  /** Eggs: id, x, y, look, who has it, seconds until it hatches */
  G: number[][];
  W: WildSnap;
  /** Dino battle: phase, blue score, red score, then each player's id, team, knockouts and name. */
  B?: { g: [0 | 1 | 2, number, number]; p: [number, 0 | 1, number, string][] };
}
type HostMsg = { t: 'welcome'; id: number; x: number; y: number } | { t: 'full' } | Snap;
const MAX_PLAYERS = 8;

const SNAP_EVERY = 1 / 15;
const VIEW = 1300; // how far from a friend's dino the host sends humans, helpers and meat
const FX_KINDS: Fx['kind'][] = ['poof', 'ring', 'text', 'crack', 'big', 'shell'];
const KINDS: HumanKind[] = ['normal', 'strong', 'gold', 'boss', 'raptor'];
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
        if (battle.on && players.length >= MAX_PLAYERS) dropBot(); // friends come before bots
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
        if (battle.on) {
          let n = 2;
          while (players.some((o) => o.name === `P${n}`)) n++;
          np.name = `P${n}`;
          np.team = teamSize(0) <= teamSize(1) ? 0 : 1;
          respawn(np);
          np.spawnN = 0;
        }
        players.push(np);
        if (battle.phase === 1) giveHelpers(np);
        net.links.set(link, np);
        link.send({ t: 'welcome', id: np.id, x: np.x, y: np.y } satisfies HostMsg);
        snapT = 0;
        toast(`${np.name} joined the ${battle.on ? 'battle' : 'hunt'}!`);
        sfx.roar();
        renderInvite();
        renderBattle();
        return;
      }
      if (p) fromGuest(p, m);
    });
    link.onClose(() => {
      if (!p) return;
      const gone = p;
      players = players.filter((x) => x !== gone);
      net.links.delete(link);
      toast(`${gone.name} left the game.`);
      renderInvite();
      renderBattle();
    });
  });
}

function fromGuest(p: Player, m: GuestMsg): void {
  if (m.t === 'me') {
    // Ignore where a dino says it is while it's knocked out or from before it respawned.
    if (p.dead || m.n !== p.spawnN || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    p.x = m.x;
    p.y = m.y;
    p.where = battle.on ? 0 : Math.max(0, Math.min(1 + ISLES, Math.floor(Number(m.w) || 0)));
    clampPlayer(p);
    p.face = m.f === -1 ? -1 : 1;
    p.moving = !!m.m;
    p.atkHeld = !!m.a;
  } else if (m.t === 'atk') {
    playerAttack(p);
  } else if (m.t === 'roar') {
    giantRoar(p);
  } else if (m.t === 'team') {
    if (battle.on && battle.phase !== 1) switchTeam(p);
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
  const g = [coins, morph, area, mapNo, waveNo, r2(waveT), waveLeft(), baseHp, barrierHits, r2(barrierBroken), turrets, helpers.length, waveEvery, teeth, tough, wall, legs, jobNo, jobGot, r2(clock), ...loot.map(Math.ceil)];
  const T = turretList.map((t) => [r2(t.aim), t.firing > 0 ? 1 : 0]);
  for (const [link, me] of net.links) {
    const near = (v: Vec) => Math.abs(v.x - me.x) < VIEW && Math.abs(v.y - me.y) < VIEW;
    const snap: Snap = {
      t: 's',
      g,
      you: [r2(me.hp), me.dead > 0 ? 1 : 0, me.meat, me.spawnN, r1(me.x), r1(me.y), me.hurtT > 0 ? 1 : 0, Math.floor(me.roar * 1000) / 1000, r2(me.downT)],
      P: players.filter((o) => o !== me).map((o) => [o.id, r1(o.x), r1(o.y), o.face, o.walk > 0 ? 1 : 0, o.biteT > 0 ? 1 : 0, o.hurtT > 0 ? 1 : 0, r2(o.hp), o.dead > 0 ? 1 : 0, r2(o.downT), o.where]),
      H: humans.filter(near).map((h) => [h.id, r1(h.x), r1(h.y), KINDS.indexOf(h.kind), h.look, h.face, h.walk > 0 ? 1 : 0, r2(h.swing), h.hurtT > 0 ? 1 : 0, r2(h.hp / h.maxHp), h.wave ? 1 : 0, r2(h.downT), r1(h.kx), r1(h.ky)]),
      D: helpers.filter(near).map((d) => [d.id, r1(d.x), r1(d.y), d.face, d.walk > 0 ? 1 : 0, d.biteT > 0 ? 1 : 0, d.hurtT > 0 ? 1 : 0, r2(d.hp / topHp(d)), ...(d.baby ? [d.baby.of, d.baby.look, r1(d.baby.age)] : [-1, 0, 0]), d.team ?? 0]),
      M: meats.filter(near).flatMap((m) => [r1(m.x), r1(m.y)]),
      T,
      F: newFx.filter(near).map((f) => [FX_KINDS.indexOf(f.kind), r1(f.x), r1(f.y), r2(f.t), f.life, f.text, f.color]),
      E: events.filter((e) => e.to === undefined || e.to === me.id),
      G: eggs.filter(near).map((e) => [e.id, r1(e.x), r1(e.y), e.look, e.owner, r2(e.t)]),
      W: packWild(),
      B: battle.on ? { g: [battle.phase, ...battle.score], p: players.map((o) => [o.id, o.team, o.kos, o.name]) } : undefined,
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
      eggs = [];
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
    roarBar.hidden = roarBtn.hidden = flyBtn.hidden = true;
    atkBtn.hidden = shopBtn.hidden = sellBtn.hidden = helpEl.hidden = true;
    $('battle').hidden = true;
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
  [teeth, tough, wall, legs, jobNo, jobGot, clock] = m.g.slice(13);
  loot = m.g.slice(20);
  const [hp, dead, meat, spawnN, x, y, hurt, roar, down] = m.you;
  player.hp = hp;
  player.dead = dead;
  player.meat = meat;
  player.roar = roar;
  player.downT = down;
  if (hurt) player.hurtT = 0.15;
  if (spawnN !== player.spawnN) {
    player.spawnN = spawnN;
    player.where = 0;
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
      o.downT = row[9];
      o.where = row[10];
    },
  );
  players = [player, ...others].sort((a, b) => a.id - b.id);
  readBattle(m.B);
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
      h.downT = row[11];
      h.kx = row[12];
      h.ky = row[13];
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
      d.team = row[11] ? 1 : 0;
      d.baby = row[8] >= 0 ? { of: row[8], look: row[9], age: row[10], bites: 0 } : undefined;
      d.hp = row[7] * topHp(d);
    },
  );
  eggs = m.G.map(([id, ex, ey, look, owner, t]) => {
    const old = eggs.find((e) => e.id === id);
    return { id, look, owner, t, x: old ? old.x + (ex - old.x) * 0.4 : ex, y: old ? old.y + (ey - old.y) * 0.4 : ey };
  });
  readWild(m.W);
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
    else if (e.k === 'sfx' && (e.a in sfx || e.a === 'music')) playSound(e.a as SoundName);
  }
  const key = `${coins}|${player.meat}|${morph}|${area}|${turrets}|${helperCount}|${teeth}|${tough}|${wall}|${legs}`;
  if (key !== shopKey) {
    shopKey = key;
    if (!shopEl.hidden) renderShop();
  }
}

function guestUpdate(dt: number): void {
  time += dt;
  clock += dt;
  ageWild(dt);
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
  for (const m of meats) m.age += dt;
  for (const t of turretList) t.firing = Math.max(0, t.firing - dt);
  for (const f of fx) f.t += dt;
  fx = fx.filter((f) => f.t < f.life);
  sendT -= dt;
  if (sendT <= 0 && net.host) {
    sendT = 0.05;
    const msg: GuestMsg = { t: 'me', x: r1(player.x), y: r1(player.y), f: player.face, m: player.walk > 0, a: attackHeld, n: player.spawnN, w: player.where };
    const key = JSON.stringify(msg);
    if (key !== lastSent) {
      lastSent = key;
      net.host.send(msg);
    }
  }
}

// --- Dino battle screens ---

const BATTLE_KEY = 'dino.battle.v1';
const RANKS: [number, string][] = [[0, 'Hatchling'], [1, 'Raptor'], [4, 'Spinosaurus'], [8, 'T-rex'], [15, 'Dino King'], [30, 'Legend']];
let battleWins = Math.max(0, Math.floor(Number(localStorage.getItem(BATTLE_KEY)) || 0));
function rankText(): string {
  const i = RANKS.filter(([need]) => battleWins >= need).length - 1;
  const next = RANKS[i + 1];
  const more = next ? ` ${next[0] - battleWins} more to become a ${next[1]}.` : ' The highest rank there is!';
  return `🏆 ${battleWins} ${battleWins === 1 ? 'win' : 'wins'}. You are a ${RANKS[i][1]}.${more}`;
}
const teamSize = (t: 0 | 1) => players.filter((p) => p.team === t).length;
function switchTeam(p: Player): void {
  p.team = p.team ? 0 : 1;
  respawn(p);
  renderBattle();
}
function dropBot(): void {
  const bots = players.filter((p) => p.bot);
  const out = bots[bots.length - 1];
  if (out) players = players.filter((p) => p !== out);
}
function addBot(team: 0 | 1): void {
  if (players.length >= MAX_PLAYERS) return;
  let id = 1;
  while (players.some((o) => o.id === id)) id++;
  const b = newPlayer(id);
  b.bot = true;
  b.team = team;
  b.name = BOT_NAMES[id % BOT_NAMES.length];
  respawn(b);
  players.push(b);
}

/** From the title screen: puts the hunt away and sets up two teams. */
function openBattle(): void {
  unlockAudio();
  readWavePick();
  writeSave(); // after this the hunt isn't saved again until the page reloads
  battle.on = true;
  document.body.classList.add('battling');
  morph = area = turrets = teeth = tough = wall = legs = waveNo = 0;
  layoutTurrets();
  humans = [];
  meats = [];
  helpers = [];
  fx = [];
  player.name = 'P1';
  player.meat = 0;
  players = [player];
  respawn(player);
  addBot(0);
  addBot(1);
  addBot(1);
  mapNo = Math.max(0, Number($<HTMLSelectElement>('battleMap').value));
  titleEl.hidden = true;
  $('battle').hidden = false;
  resetLobby();
}
function resetLobby(): void {
  battle.phase = 0;
  battle.score = [0, 0];
  for (const p of players) p.kos = 0;
  renderBattle();
}

function startBattle(): void {
  if (net.role === 'guest') return;
  for (const t of [0, 1] as const) if (!teamSize(t)) addBot(t);
  const pick = Number($<HTMLSelectElement>('battleMap').value);
  mapNo = pick < 0 ? Math.floor(Math.random() * MAPS.length) : pick;
  battle.skill = $<HTMLSelectElement>('battleSkill').value as BotSkill;
  battle.score = [0, 0];
  battle.phase = 1;
  helpers = [];
  eggs = [];
  meats = [];
  fx = [];
  eggT = 2;
  resetWild();
  hurryWild(10);
  for (const p of players) {
    p.kos = 0;
    p.roar = 0;
    respawn(p);
    giveHelpers(p);
  }
  start();
  $('battle').hidden = true;
  banner('FIGHT!', `Knock out ${BATTLE.goal} enemy dinos to win on ${mapName()}!`);
}

/** Every device adds the win and the coins to its own saved hunt. */
function showBattleOver(): void {
  const won = battle.score[player.team] > battle.score[player.team ? 0 : 1];
  const prize = won ? BATTLE.prize.win : BATTLE.prize.lose;
  if (won) localStorage.setItem(BATTLE_KEY, String(++battleWins));
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<Save>;
    s.coins = (typeof s.coins === 'number' ? s.coins : 0) + prize;
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // no storage, no prize
  }
  running = false;
  joy = null;
  attackHeld = false;
  hud.hidden = roarBar.hidden = roarBtn.hidden = atkBtn.hidden = true;
  $('battle').hidden = false;
  $('battle').scrollTop = 0;
  renderBattle();
  $('battleTitle').textContent = won ? '🏆 Your team wins!' : 'Your team lost this one';
  $('battleLead').textContent = `${TEAM[0].name} ${battle.score[0]}, ${TEAM[1].name} ${battle.score[1]}. You get ${prize} coins for your hunt.`;
}

/** Guest: what the host says about the battle. */
function readBattle(b: Snap['B']): void {
  if (!b) return;
  if (!battle.on) {
    battle.on = true;
    document.body.classList.add('battling');
  }
  const was = battle.phase;
  const key = JSON.stringify(b);
  battle.phase = b.g[0];
  battle.score = [b.g[1], b.g[2]];
  for (const [id, team, kos, name] of b.p) {
    const p = playerOf(id);
    if (p) Object.assign(p, { team, kos, name });
  }
  if (battle.phase === 1) {
    $('battle').hidden = true;
    if (was !== 1 || !running) start();
  } else if (battle.phase === 2 && was === 1) showBattleOver();
  else if (key !== battleKey) {
    running = false;
    hud.hidden = roarBar.hidden = roarBtn.hidden = atkBtn.hidden = true;
    $('battle').hidden = false;
    renderBattle(battle.phase === 2);
  }
  battleKey = key;
}
let battleKey = '';

function renderBattle(keepTitle = false): void {
  if (!battle.on || battle.phase === 1) return;
  const guest = net.role === 'guest';
  if (!keepTitle && battle.phase === 0) {
    $('battleTitle').textContent = '⚔️ Dino battle';
    $('battleLead').textContent = rankText();
  }
  const box = $('teams');
  box.innerHTML = '';
  for (const t of [0, 1] as const) {
    const col = document.createElement('div');
    col.className = `team t${t}`;
    const h = document.createElement('h3');
    h.textContent = `${TEAM[t].name} team`;
    col.append(h);
    for (const p of players.filter((o) => o.team === t)) {
      const row = document.createElement('div');
      row.className = 'fighter';
      const face = document.createElement('img');
      face.src = dinoFace(FIGHTER_LOOKS[p.id % FIGHTER_LOOKS.length], p.id % FIGHTER_LOOKS.length);
      face.alt = '';
      const name = document.createElement('b');
      name.textContent = (p === player ? 'You' : p.name) + (p.bot ? ' 🤖' : '') + (battle.phase === 2 ? `: ${p.kos}` : '');
      row.append(face, name);
      const button = (text: string, label: string, act: () => void) => {
        const b = document.createElement('button');
        b.className = 'mini';
        b.textContent = text;
        b.setAttribute('aria-label', label);
        b.addEventListener('click', act);
        row.append(b);
      };
      if (!guest || p === player)
        button(t ? '◀' : '▶', `Move ${name.textContent} to the other team`, () => {
          if (guest) net.host?.send({ t: 'team' } satisfies GuestMsg);
          else switchTeam(p);
        });
      if (!guest && p.bot)
        button('✕', `Remove ${p.name}`, () => {
          players = players.filter((o) => o !== p);
          renderBattle(true);
        });
      col.append(row);
    }
    if (!guest && players.length < MAX_PLAYERS) {
      const add = document.createElement('button');
      add.className = 'mini wide';
      add.textContent = '+ Add a bot';
      add.addEventListener('click', () => {
        addBot(t);
        renderBattle(true);
      });
      col.append(add);
    }
    box.append(col);
  }
  $('battlePick').hidden = $('battleGo').hidden = $('battleInvite').hidden = guest;
  $('battleGo').textContent = battle.phase === 2 ? 'Fight again!' : 'Fight!';
  const code = net.room?.code;
  $('battleCode').textContent = guest ? 'Pick your team. The battle starts when your friend taps Fight.' : code ? `Friends tap “Join a friend's game” and type ${code}` : 'Tap an arrow to move a dino to the other team.';
  $('battleInvite').textContent = code ? '👥 Share the link' : '👥 Invite friends';
}

$<HTMLSelectElement>('battleMap').innerHTML = `<option value="-1">Surprise me</option>${MAPS.map((m, i) => `<option value="${i}">${m.name}</option>`).join('')}`;
$('battleMap').addEventListener('change', () => (mapNo = Math.max(0, Number($<HTMLSelectElement>('battleMap').value))));
$('battleOpen').addEventListener('click', openBattle);
$('raceOpen').addEventListener('click', () => (location.href = './race/' + (new URLSearchParams(location.search).get('net') === 'tabs' ? '?net=tabs' : '')));
// Races pay into the saved hunt, so a page the browser kept from before the race has to load it again.
addEventListener('pageshow', (e) => e.persisted && location.reload());
$('battleGo').addEventListener('click', startBattle);
$('battleBack').addEventListener('click', () => {
  location.href = location.pathname; // the hunt loads again just as it was saved
});
$('battleInvite').addEventListener('click', () => {
  if (net.room) {
    shareInvite();
    return;
  }
  $('battleCode').textContent = 'Opening your battle to friends…';
  hostGame().then(
    () => renderBattle(true),
    (err: Error) => ($('battleCode').textContent = `Couldn't open your battle to friends (${err.message || 'no connection'}). Try again in a moment.`),
  );
});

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
$('inviteShare').addEventListener('click', shareInvite);
function shareInvite(): void {
  const code = net.room?.code;
  if (!code) return;
  const url = inviteLink(code);
  if (navigator.share) navigator.share({ title: 'Dino Roar', text: `Join my Dino Roar game! Code: ${code}`, url }).catch(() => {});
  else navigator.clipboard?.writeText(url).then(() => showToast('Link copied!'), () => {});
}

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
  cam.y += (player.y - (player.where === 1 ? 120 : 30) - cam.y) * Math.min(1, dt * 8);
  updateScene(dt);
  const jolt = Math.max(shake * 16, rumbling(land()) * 5);
  const eye = { x: cam.x + Math.sin(now * 0.071) * jolt, y: cam.y + Math.cos(now * 0.093) * jolt };
  drawGround(eye);
  drawWorld(eye);
  drawNight(eye);
  drawWildLight(ctx, land(), W, H, time);
  drawWeather();
  finish(ctx, W, H, mapKind() === 'neon' ? 'rgba(138,125,255,0.14)' : mapKind() === 'lava' ? 'rgba(255,140,70,0.18)' : 'rgba(255,226,170,0.2)', mapKind() === 'neon' ? 0.45 : 0.3);
  if (running) {
    if (battle.on) drawFoeArrows(cam);
    else {
      drawBaseArrow(cam);
      drawIsleArrows(cam);
    }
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
  if (net.role !== 'guest' && !battle.on) readWavePick();
  titleEl.hidden = true;
  hud.hidden = false;
  atkBtn.hidden = false;
  roarBar.hidden = false;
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
const INTRO_KEY = 'dino.intro';
/** The movie plays when you open the game, once each time (not when you come back from a battle). */
function movie(wait: boolean): void {
  titleEl.hidden = true;
  sessionStorage.setItem(INTRO_KEY, '1');
  playIntro(() => (titleEl.hidden = false), wait);
}
$('movie').addEventListener('click', () => {
  unlockAudio();
  movie(false);
});
if (joinParam) openJoin(cleanCode(joinParam));
else if (!sessionStorage.getItem(INTRO_KEY)) movie(true);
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
hurryWild(14);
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
    eggs: () => eggs,
    dropEgg,
    /** Fill the roar meter. */
    roar: () => fillRoar(player, 1),
    /** The volcano, slide or rainbow starts its warning now. */
    wild: () => hurryWild(),
    wildState: () => wild,
    battle: () => battle,
    players: () => players,
    allHelpers: () => helpers,
    setClock: (n: number) => (clock = n),
    isle: isleAt,
    perch,
    flap,
    /** Hides everything but the world, for looking at it. */
    lookAt(x: number, y: number) {
      running = false;
      cam.x = player.x = x;
      cam.y = player.y = y;
    },
    fightTo: (n: number) => (battle.score = [n, n]),
  };
}

surfaces({ paper: ['snow', '#efe3c8'], hide: ['leather', '#8a5a34'], stone: ['rock', '#a89c88'] });
realize();
