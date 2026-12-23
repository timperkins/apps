import { hasIcon, icon } from './icons';
import { beast, blend, boulder, coin, fillOf, finish, fishy, glow, person, puff, shadow as softShadow, solid, tree as realTree, tube, type Look, type BeastKind, type Material } from './real';
import * as audio from './audio';
import type { Input } from './input';
import { OUTFITS, type Mode, type OutfitId } from './modes';
import { gameFinished } from './lab';

// ---------------------------------------------------------------------------
// World layout (world units; x runs down-right on screen, y down-left, z up)
// ---------------------------------------------------------------------------

// Every sound goes through here so the host can pass it on to the devices that joined.
import { goalAt, guardianHp, landAt, landHits, landPay, type Stat } from './lands';
import { weather } from './levels';

type SoundName = Exclude<keyof typeof audio, 'unlockAudio'>;
let soundTap: ((name: SoundName) => void) | null = null;
const sfx = new Proxy({ ...audio }, {
  get(target, key: string) {
    const fn = (target as Record<string, unknown>)[key] as () => void;
    if (key === 'unlockAudio') return fn;
    return () => {
      soundTap?.(key as SoundName);
      fn();
    };
  },
}) as typeof audio;

const ISO_X = 0.866;
const ISO_Y = 0.5;
const CAMP = 7; // fence sits on the square ±CAMP
const GATE = 1.25; // half-width of each gate gap
const WORLD = 23; // player is kept inside ±WORLD
const BASE_CAPACITY = 10;
const PRICE = 10;
const LOGS_PER_TREE = 3;
const SPEED = 4.4;
const PLAYER_R = 0.3;
const MAX_QUEUE = 5;
const SAVE_KEY = 'your-doom:save';

const DROP = { x0: 0.7, y0: -2, x1: 2.5, y1: 0 };
const COUNTER = { x0: 3, y0: -2.5, x1: 4, y1: 0.5, top: 0.8 };
const CAMPFIRE = { x: -1.6, y: 1.4 };
const TENTS = [
  { x0: 4.3, y0: 4.0, x1: 6.1, y1: 5.8, h: 1.8, cloth: '#e9b46a', dark: '#c68a45', back: '#f3cc8e' },
  { x0: -5.8, y0: 3.4, x1: -4.0, y1: 5.2, h: 1.7, cloth: '#6aa9b8', dark: '#4b8597', back: '#8cc3cf' },
];
const SPAWN = { x: 5.2, y: 6.2 };
const EXIT = { x: -4.9, y: 5.6 };
const queueSpot = (i: number) => ({ x: 4.8, y: -1 + i * 0.95 });

// Conveyor belt (an upgrade): drop wood by the north gate and it rides to the counter.
const BELT_DROP = { x0: -3.2, y0: -6.3, x1: -1.6, y1: -4.7 };
const BELT_PATH = [
  { x: -1.4, y: -5.5 },
  { x: 3.5, y: -5.5 },
  { x: 3.5, y: -2.55 },
];
const BELT_SPEED = 1.9;
const BELT_W = 0.5;

type BaseId =
  | 'belt' | 'bag' | 'axe' | 'worker' | 'boots' | 'price' | 'crowd' | 'grow' | 'bigtree'
  // Second tier: each appears once the upgrade it follows is maxed out.
  | 'cart' | 'laser' | 'robots' | 'rocketboots' | 'diamond'
  | 'beltspeed' | 'sled' | 'chainsaw' | 'crew' | 'skates' | 'royal' | 'market' | 'seeds' | 'megatree'
  // Only offered in one play mode.
  | 'lantern' | 'firebox' | 'lake' | 'rod' | 'wall' | 'guard' | 'dog' | 'reindeer' | 'fisher';
// Endless last tier: every upgrade with nothing after it turns into a golden version.
export type UpgradeId = BaseId | `gold-${BaseId}`;
interface Upgrade {
  id: UpgradeId;
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  prices: number[];
  level: number;
  paid: number;
  payT: number;
  /** Menu-only upgrades have no pad in the camp. */
  menuOnly?: boolean;
  /** Only offered once this other upgrade is maxed out (it takes over its pad). */
  after?: UpgradeId;
  /** Only offered in this play mode. */
  mode?: Mode;
}

// --- Mode constants -----------------------------------------------------------
const DAY_LEN = 100; // seconds per day/night cycle (night mode)
const FIRE_DROP = { x0: -1.1, y0: 0.3, x1: 0.3, y1: 1.7 };
const LAKE = { x: -13.5, y: 8.5, r: 3.6 };
const HOLES = [
  { x: -14.6, y: 7.8 },
  { x: -12.4, y: 8.8 },
  { x: -13.7, y: 9.9 },
];
const FISH_DROP = { x0: -5.6, y0: 1.6, x1: -4.0, y1: 3.2 };
const FISH_PRICE = 25;
const FISH_CAP = 6;
const BOSS_TARGET = { x: 2.4, y: 1.0 };
const HOUSE_PLOTS = [
  { x0: -3.1, y0: 4.55, x1: -1.3, y1: 6.35, need: 15 },
  { x0: -0.7, y0: 4.55, x1: 1.1, y1: 6.35, need: 30 },
  { x0: 1.7, y0: 4.55, x1: 3.5, y1: 6.35, need: 50 },
];
const CHEST_SPOT = { x: 1.7, y: -4.1 };
const CHEST_EVERY = 60 * 60 * 1000;
const REBIRTH_STEP = 500; // eeeddd earned per star

interface Boss {
  x: number;
  y: number;
  face: number;
  walk: number;
  hp: number;
  max: number;
  path: { x: number; y: number }[];
  eatT: number;
  hitCD: number;
  flash: number;
  /** The land's guardian, not just a raid. */
  guardian?: boolean;
}

interface Guard {
  x: number;
  y: number;
  post: { x: number; y: number };
  face: number;
  walk: number;
  moving: boolean;
  t: number;
  swing: number;
}

interface House {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  need: number;
  have: number;
  pending: number;
}

interface Fisher {
  x: number;
  y: number;
  face: number;
  walk: number;
  moving: boolean;
  path: { x: number; y: number }[];
  state: 'toHole' | 'fish' | 'toCrate' | 'sell';
  hole: number;
  fish: number;
  t: number;
  hat: string;
}

interface Pet {
  kind: 'dog' | 'reindeer';
  x: number;
  y: number;
  face: number;
  walk: number;
  moving: boolean;
  barkT: number;
}
const BAG_STEP = 5; // extra logs per bag level
const AXE_SPEED = [0.3, 0.24, 0.19, 0.15]; // seconds per swing

// Hired woodcutters walk out through the nearest gate, chop, and bring wood to a drop-off.
const WORKER_CAPACITY = 6;
const WORKER_SPEED = 2.6;
const WORKER_CHOP = 0.5;
const GATES = [
  { inner: { x: 0, y: -6.2 }, outer: { x: 0, y: -8 } },
  { inner: { x: -6.2, y: 0 }, outer: { x: -8, y: 0 } },
];
const HIRE_SPOT = { x: 2.9, y: 2.4 };
const WORKER_LOOKS = [
  { hat: '#e8862a', coat: '#3f8a4a' },
  { hat: '#7a4fb5', coat: '#c0892c' },
  { hat: '#d23f5c', coat: '#3c6fa8' },
];

interface Worker {
  x: number;
  y: number;
  face: number;
  walk: number;
  moving: boolean;
  stack: number;
  state: 'toTree' | 'chop' | 'toDrop' | 'drop';
  path: { x: number; y: number }[];
  tree: Tree | null;
  chopT: number;
  swing: number;
  dropT: number;
  hat: string;
  coat: string;
}

const BARK = '#a0602f';
const BARK_DARK = '#7b4520';
const WOOD = '#f2c98b';
const RING = '#c9934f';

type V3 = { x: number; y: number; z: number };
type HatStyle = 'beanie' | 'tophat' | 'viking' | 'crown';

interface Tree {
  x: number;
  y: number;
  size: number;
  hp: number;
  stump: boolean;
  regrow: number;
  grow: number;
  shake: number;
  golden?: boolean;
}

interface Wolf {
  x: number;
  y: number;
  state: 'roam' | 'chase' | 'flee';
  t: number;
  tx: number;
  ty: number;
  face: number;
  walk: number;
}

interface Post {
  x: number;
  y: number;
  h: number;
}

interface Customer {
  x: number;
  y: number;
  want: number;
  got: number;
  incoming: number;
  leaving: boolean;
  fade: number;
  takeT: number;
  walk: number;
  face: number;
  moving: boolean;
  hood: string;
  coat: string;
  skin: string;
  happy: number;
  rich: boolean;
}

interface Flyer {
  from: V3;
  to: () => V3;
  t: number;
  dur: number;
  delay: number;
  arc: number;
  spin: number;
  onArrive: () => void;
}

interface CoinFlyer {
  x: number;
  y: number;
  t: number;
  dur: number;
  /** Set when the coin flies from the HUD into the world (paying for an upgrade). */
  toWorld?: V3;
  onArrive: () => void;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: string;
  size: number;
  gravity: number;
}

interface FloatText {
  x: number;
  y: number;
  z: number;
  t: number;
  text: string;
}

/** Everyone chopping wood together: the first player is the host's (or the only one when playing alone). */
export const MAX_PLAYERS = 8;

interface Player {
  id: string;
  slot: number; // 0..7: colour and "P1".."P8" tag
  x: number;
  y: number;
  face: number;
  walk: number;
  moving: boolean;
  stack: number;
  incoming: number;
  chopT: number;
  swing: number;
  chopping: Tree | null;
  dropT: number;
  fighting: boolean;
  hitT: number;
  stepDist: number;
  stepSide: number;
  /** Set on a joined device from what the host sent. */
  look?: { hat: string; coat: string; hatStyle: HatStyle };
}

/** Coat and hat colours for players 2..8 (player 1 wears their outfit). */
const SLOT_LOOKS = [
  { coat: '#d8452f', hat: '#2f6db5' },
  { coat: '#2f6db5', hat: '#ffd23a' },
  { coat: '#3f8a4a', hat: '#d23f3f' },
  { coat: '#7a4fb5', hat: '#3fbf7f' },
  { coat: '#e46aa0', hat: '#22252e' },
  { coat: '#e0b12a', hat: '#7a4fb5' },
  { coat: '#1f9e9a', hat: '#ff7a1a' },
  { coat: '#2b2f3a', hat: '#e46aa0' },
];

function newPlayer(id: string, slot: number, x: number, y: number): Player {
  return { id, slot, x, y, face: 1, walk: 0, moving: false, stack: 0, incoming: 0, chopT: 0, swing: 0, chopping: null, dropT: 0, fighting: false, hitT: 0, stepDist: 0, stepSide: 1 };
}

/** Where a player stands and walks: the joining device moves its own player and tells the host. */
export interface PlayerPose {
  x: number;
  y: number;
  face: number;
  walk: number;
  moving: boolean;
}

/** Everything another device needs to draw the game, sent by the host several times a second. */
export interface Snapshot {
  mode: Mode | null;
  money: number;
  stars: number;
  goal: number;
  land: number;
  base: Partial<Record<Stat, number>>;
  stats: Record<Stat, number>;
  upgrades: [number, number][];
  players: (Omit<Player, 'chopping'> & { chopping: boolean; hat: string; coat: string; hatStyle: HatStyle })[];
  /** Only trees that aren't standing whole: [index, hp, stump, regrow, grow, shake, golden]. */
  trees: number[][];
  customers: Customer[];
  workers: Omit<Worker, 'tree' | 'path'>[];
  beltItems: { d: number }[];
  pile: number;
  pileIncoming: number;
  wolf: Wolf | null;
  boss: Boss | null;
  guards: Guard[];
  fishers: Omit<Fisher, 'path'>[];
  houses: House[];
  pets: Pet[];
  chest: Game['chest'];
  clock: number;
  fuel: number;
  fish: number;
  fishT: number;
  lastChest: number;
  shake: number;
  flyers: { from: V3; to: V3; t: number; dur: number; delay: number; arc: number; spin: number }[];
  texts: FloatText[];
  particles: Particle[];
  /** Sounds and messages since the last snapshot, so every device hears and sees them. */
  sounds: string[];
  toasts: string[];
}

export interface GameHooks {
  moneyTarget: () => { x: number; y: number };
  onGoal: (text: string, cur: number, target: number, reward: number) => void;
  onToast: (text: string) => void;
  onMoney: (value: number, bump: boolean) => void;
  onFirstMove: () => void;
  /** The camp is in another land now. */
  onLand: (land: number) => void;
}

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function inCamp(x: number, y: number) {
  return Math.abs(x) < CAMP && Math.abs(y) < CAMP;
}

export class Game {
  private g: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private S = 40; // pixels per world unit
  private camX = 0;
  private camY = 1;
  private time = 0;

  /** Everyone playing. The first is the host's player (or the only one when playing alone). */
  private players: Player[] = [newPlayer('host', 0, 0, 1)];
  /** The player the current bit of game logic is about (each player's turn in update), or this device's own. */
  private player: Player = this.players[0];
  /** This device's own player id: 'host' on the host's (or a solo) device, the device's id when it joined. */
  meId = 'host';
  /** 'guest' when this device joined someone else's game: it only draws what the host sends. */
  role: 'solo' | 'host' | 'guest' = 'solo';
  /** On a guest device: sends an upgrade purchase to the host. */
  onBuy: ((id: UpgradeId) => void) | null = null;
  private outSounds: string[] = [];
  private outToasts: string[] = [];
  private lastPose = new WeakMap<object, { x: number; y: number }>();

  private trees: Tree[] = [];
  private posts: Post[] = [];
  private patches: { x: number; y: number; r: number; tone: number }[] = [];
  private customers: Customer[] = [];
  private flyers: Flyer[] = [];
  private coins: CoinFlyer[] = [];
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private footprints: { x: number; y: number; age: number; a: number }[] = [];
  private flakes: { x: number; y: number; r: number; v: number; ph: number }[] = [];

  private beltItems: { d: number }[] = [];
  private baseUpgrades: Upgrade[] = [
    { id: 'belt', name: 'Wood belt', ...BELT_DROP, prices: [150], level: 0, paid: 0, payT: 0 },
    { id: 'bag', name: 'Bigger bag', x0: -3.3, y0: -3.6, x1: -1.7, y1: -2.0, prices: [40, 100, 220, 450], level: 0, paid: 0, payT: 0 },
    { id: 'axe', name: 'Sharper axe', x0: -5.5, y0: -3.6, x1: -3.9, y1: -2.0, prices: [60, 160, 380], level: 0, paid: 0, payT: 0 },
    { id: 'worker', name: 'Hire woodcutter', x0: 0, y0: 2.4, x1: 1.6, y1: 4.0, prices: [80, 200, 400], level: 0, paid: 0, payT: 0 },
    { id: 'boots', name: 'Snow boots', x0: 0, y0: 0, x1: 0, y1: 0, prices: [50, 150, 350], level: 0, paid: 0, payT: 0, menuOnly: true },
    { id: 'price', name: 'Fancy wood', x0: 0, y0: 0, x1: 0, y1: 0, prices: [120, 300, 700], level: 0, paid: 0, payT: 0, menuOnly: true },
    { id: 'crowd', name: 'Town sign', x0: 0, y0: 0, x1: 0, y1: 0, prices: [90], level: 0, paid: 0, payT: 0, menuOnly: true },
    { id: 'grow', name: 'Tree fertilizer', x0: 0, y0: 0, x1: 0, y1: 0, prices: [70, 200], level: 0, paid: 0, payT: 0, menuOnly: true },
    { id: 'bigtree', name: 'Giant trees', x0: 0, y0: 0, x1: 0, y1: 0, prices: [250], level: 0, paid: 0, payT: 0, menuOnly: true },
  ];
  private upgrades: Upgrade[] = [
    ...this.baseUpgrades,
    ...(
      [
        ['beltspeed', 'Turbo belt', 'belt', [200, 450]],
        ['sled', 'Wood sled', 'bag', [600, 1200]],
        ['chainsaw', 'Chainsaw', 'axe', [700, 1500]],
        ['crew', 'Woodcutter training', 'worker', [250, 600]],
        ['skates', 'Ice skates', 'boots', [400, 900]],
        ['royal', 'Royal wood', 'price', [1500, 3000]],
        ['market', 'Town market', 'crowd', [400]],
        ['seeds', 'Magic seeds', 'grow', [500]],
        ['megatree', 'Mega trees', 'bigtree', [800]],
        // Third tier, for the later lands.
        ['cart', 'Log cart', 'sled', [4000, 9000]],
        ['laser', 'Laser saw', 'chainsaw', [5000, 12000]],
        ['robots', 'Robot helpers', 'crew', [3000, 7000]],
        ['rocketboots', 'Rocket boots', 'skates', [3500, 8000]],
        ['diamond', 'Diamond wood', 'royal', [8000, 16000, 32000]],
      ] as [UpgradeId, string, UpgradeId, number[]][]
    ).map(([id, name, after, prices]) => {
      // Third-tier upgrades sit on the pad of the first one in their line.
      const first = { cart: 'bag', laser: 'axe', robots: 'worker', rocketboots: 'boots', diamond: 'price' } as Partial<Record<UpgradeId, UpgradeId>>;
      const parent = this.baseUpgrades.find((u) => u.id === (first[id] ?? after))!;
      return { ...parent, id, name, after, prices, level: 0, paid: 0, payT: 0 };
    }),
    ...(
      [
        ['lantern', 'Lantern', 'night', [120, 300]],
        ['firebox', 'Firewood box', 'night', [200]],
        ['lake', 'Ice fishing', 'lake', [150]],
        ['rod', 'Better fishing rod', 'lake', [200, 500]],
        ['wall', 'Spiked gates', 'boss', [150, 400]],
        ['guard', 'Hire guard', 'boss', [200, 450]],
        ['dog', 'Dog', 'pets', [250]],
        ['reindeer', 'Reindeer', 'pets', [500]],
      ] as [UpgradeId, string, Mode, number[]][]
    ).map(([id, name, mode, prices]): Upgrade => ({ id, name, mode, prices, x0: 0, y0: 0, x1: 0, y1: 0, level: 0, paid: 0, payT: 0, menuOnly: true })),
    // Fishers show up once the fishing holes are open.
    { id: 'fisher', name: 'Hire fisher', mode: 'lake', after: 'lake', prices: [150, 350, 700], x0: 0, y0: 0, x1: 0, y1: 0, level: 0, paid: 0, payT: 0, menuOnly: true },
  ];
  // Golden upgrades never run out: each level costs more and adds 5% to every sale.
  private goldens: Upgrade[] = this.upgrades
    .filter((u) => !this.upgrades.some((n) => n.after === u.id))
    .map((u) => {
      const first = Math.round((u.prices[u.prices.length - 1] * 1.5) / 10) * 10;
      const prices = Array.from({ length: 60 }, (_, i) => Math.round((first * 1.6 ** i) / 10) * 10);
      return { ...u, id: `gold-${u.id}` as UpgradeId, name: `Golden ${u.name.toLowerCase()}`, after: u.id, prices, level: 0, paid: 0, payT: 0 };
    });
  private workers: Worker[] = [];
  private stats: Record<Stat, number> = { trees: 0, sold: 0, upgrades: 0, golden: 0, hired: 0, earned: 0, belt: 0, escapes: 0, guardian: 0 };
  private goal = 0;
  /** Which land the camp is in, and the stats when it got there. */
  land = 0;
  private base: Partial<Record<Stat, number>> = {};
  mode: Mode | null = null;
  paused = false;
  // Night
  private clock = 0;
  private fuel = 100;
  private fuelIncoming = 0;
  private darkCanvas: HTMLCanvasElement | null = null;
  // Lake
  private fish = 0;
  private fishT = 0;
  private fishSellT = 0;
  // Boss
  private boss: Boss | null = null;
  private bossT = 45;
  private bossWarned = false;
  private guards: Guard[] = [];
  private fishers: Fisher[] = [];
  // Town
  private houses: House[] = [];
  private houseSave: number[] = [];
  // Pets
  private pets: Pet[] = [];
  // Outfits
  private owned = new Set<OutfitId>(['hat-blue', 'coat-red']);
  private hat: OutfitId = 'hat-blue';
  private coat: OutfitId = 'coat-red';
  // Daily chest
  private lastChest = 0;
  private streak = 0;
  private chest: { x: number; y: number; open: number; done: boolean; fade: number } | null = null;
  // Rebirth
  stars = 0;
  private goldenT = 12;
  private wolf: Wolf | null = null;
  private wolfT = 25;
  private shakeAmt = 0;
  private pile = 0;
  private pileIncoming = 0;
  private spawnT = 0.6;
  private money = 0;
  private movedOnce = false;
  private rand = rng(7);

  constructor(
    private canvas: HTMLCanvasElement,
    private input: Input,
    private hooks: GameHooks,
    opts: { guest?: boolean } = {},
  ) {
    this.g = canvas.getContext('2d')!;
    if (opts.guest) {
      // A joined device shows the host's game: no save of its own, everything comes in snapshots.
      this.role = 'guest';
      this.saveBlocked = true;
    }
    const toast = hooks.onToast;
    this.hooks = {
      ...hooks,
      onToast: (text) => {
        if (this.role === 'host' && this.players.length > 1) this.outToasts.push(text);
        toast(text);
      },
    };
    soundTap = (name) => {
      if (this.role === 'host' && this.players.length > 1 && this.outSounds.length < 40) this.outSounds.push(name);
    };
    this.upgrades.push(...this.goldens);
    input.onGesture(() => sfx.unlockAudio());
    if (!opts.guest) {
      this.load();
      for (let i = 0; i < this.upgrade('worker').level; i++) this.hireWorker(i);
    }
    hooks.onMoney(this.money, false);
    this.buildWorld();
    if (!opts.guest) {
      this.applyMode();
      this.checkGoal();
    }
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // -------------------------------------------------------------------------
  // Save / upgrades
  // -------------------------------------------------------------------------

  private load() {
    try {
      const data = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
      this.money = Math.max(0, Number(data.money) || 0);
      this.goal = Math.max(0, Number(data.goal) || 0);
      for (const k of Object.keys(this.stats) as Stat[]) this.stats[k] = Math.max(0, Number(data.stats?.[k]) || 0);
      this.land = Math.max(0, Math.floor(Number(data.land) || 0));
      for (const k of Object.keys(this.stats) as Stat[]) this.base[k] = Math.max(0, Number(data.base?.[k]) || 0);
      this.stars = Math.max(0, Number(data.stars) || 0);
      if (typeof data.mode === 'string') this.mode = data.mode as Mode;
      if (Array.isArray(data.houses)) this.houseSave = data.houses.map((n: unknown) => Math.max(0, Number(n) || 0));
      if (Array.isArray(data.owned)) for (const id of data.owned) if (OUTFITS.some((o) => o.id === id)) this.owned.add(id);
      if (this.owned.has(data.hat)) this.hat = data.hat;
      if (this.owned.has(data.coat)) this.coat = data.coat;
      this.lastChest = Number(data.lastChest) || 0;
      this.streak = Number(data.streak) || 0;
      for (const u of this.upgrades) {
        // Golden versions moved up when the third tier was added.
        const old = { 'gold-cart': 'gold-sled', 'gold-laser': 'gold-chainsaw', 'gold-robots': 'gold-crew', 'gold-rocketboots': 'gold-skates', 'gold-diamond': 'gold-royal' } as Partial<Record<UpgradeId, string>>;
        const s = data.upgrades?.[u.id] ?? data.upgrades?.[old[u.id] ?? ''];
        if (!s) continue;
        u.level = Math.max(0, Math.min(u.prices.length, Number(s.level) || 0));
        u.paid = Math.max(0, Number(s.paid) || 0);
      }
    } catch {
      /* no save yet, or storage unavailable */
    }
  }

  private saveBlocked = false;

  private save() {
    if (this.saveBlocked) return;
    const upgrades: Record<string, { level: number; paid: number }> = {};
    for (const u of this.upgrades) upgrades[u.id] = { level: u.level, paid: u.paid };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
          money: this.money,
          upgrades,
          goal: this.goal,
          stats: this.stats,
          land: this.land,
          base: this.base,
          mode: this.mode,
          stars: this.stars,
          houses: this.houses.map((h) => h.have),
          owned: [...this.owned],
          hat: this.hat,
          coat: this.coat,
          lastChest: this.lastChest,
          streak: this.streak,
        }));
    } catch {
      /* storage unavailable */
    }
  }

  private upgrade(id: UpgradeId) {
    return this.upgrades.find((u) => u.id === id)!;
  }

  private lvl(id: UpgradeId) {
    return this.upgrade(id).level;
  }

  private maxed(u: Upgrade) {
    return u.level >= u.prices.length;
  }

  /** Offered right now: its parent (if any) is maxed and it isn't maxed itself. */
  private available(u: Upgrade) {
    if (u.mode && u.mode !== this.mode) return false;
    return !this.maxed(u) && (!u.after || this.maxed(this.upgrade(u.after)));
  }

  /** Stars from rebirths: more eeeddd per sale. */
  private get starBoost() {
    const gold = this.goldens.reduce((n, u) => n + u.level, 0);
    return (1 + 0.25 * this.stars) * (1 + 0.05 * gold);
  }

  /** Stars also make you a bit quicker (capped). */
  private get starSpeed() {
    return Math.min(1.5, 1 + 0.05 * this.stars);
  }

  private get capacity() {
    return BASE_CAPACITY + this.lvl('bag') * BAG_STEP + this.lvl('sled') * 10 + this.lvl('cart') * 20 + this.lvl('reindeer') * 10;
  }

  private get chopInterval() {
    const saw = this.lvl('chainsaw');
    const laser = this.lvl('laser');
    return (laser > 0 ? [0.055, 0.035][laser - 1] : saw > 0 ? [0.11, 0.08][saw - 1] : AXE_SPEED[this.lvl('axe')]) / this.starSpeed;
  }

  private get price() {
    return Math.round((PRICE + 5 * this.lvl('price') + 10 * this.lvl('royal') + 20 * this.lvl('diamond')) * landPay(this.land));
  }

  private get logsPerTree() {
    return LOGS_PER_TREE + this.lvl('bigtree') + this.lvl('megatree');
  }

  private get beltSpeed() {
    return BELT_SPEED * [1, 1.6, 2.2][this.lvl('beltspeed')];
  }

  private get workerCapacity() {
    return WORKER_CAPACITY + 3 * this.lvl('crew') + 6 * this.lvl('robots');
  }

  private get workerSpeed() {
    return WORKER_SPEED * (1 + 0.35 * this.lvl('crew') + 0.4 * this.lvl('robots'));
  }

  private regrowTime() {
    const k = this.lvl('seeds') > 0 ? 0.15 : [1, 0.6, 0.35][this.lvl('grow')];
    return (22 + Math.random() * 8) * k;
  }

  private get hasBelt() {
    return this.upgrade('belt').level > 0;
  }

  private updateUpgrades(dt: number) {
    const p = this.player;
    for (const u of this.upgrades) {
      const price = u.prices[u.level];
      if (price === undefined || u.menuOnly || !this.available(u)) continue;
      const inside = this.anyIn(u);
      if (!inside || this.money <= 0) {
        u.payT = -0.25; // short pause before paying starts
        continue;
      }
      u.payT += dt;
      const step = Math.max(1, Math.ceil(price / 30));
      let paidNow = false;
      while (u.payT >= 0.035 && this.money > 0 && u.paid < price) {
        u.payT -= 0.035;
        const chunk = Math.min(step, this.money, price - u.paid);
        this.money -= chunk;
        u.paid += chunk;
        paidNow = true;
        const from = this.hooks.moneyTarget();
        this.coins.push({ x: from.x, y: from.y, t: 0, dur: 0.35, toWorld: { x: (u.x0 + u.x1) / 2, y: (u.y0 + u.y1) / 2, z: 0 }, onArrive: () => {} });
      }
      if (!paidNow) continue;
      if (u.paid >= price) this.completeUpgrade(u);
      this.hooks.onMoney(this.money, false);
      this.save();
    }
  }

  private bump(stat: Stat, n = 1) {
    this.stats[stat] += n;
    this.checkGoal();
  }

  /** How far along a goal is. In the later lands it counts from when you got there. */
  private progress(stat: Stat) {
    return Math.max(0, this.stats[stat] - (this.base[stat] ?? 0));
  }

  /** Every goal of this land is done and its guardian is beaten. */
  get canTravel() {
    return goalAt(this.land, this.goal) === null;
  }

  private showTravel() {
    const next = landAt(this.land + 1);
    this.hooks.onGoal(`Travel to ${next.name}!`, 1, 1, 0);
  }

  /** Move the camp to the next land. Upgrades and eeeddd come along. */
  travel(): boolean {
    if (!this.canTravel || this.role === 'guest') return false;
    this.land++;
    this.goal = 0;
    this.base = { ...this.stats };
    this.arrive();
    for (const t of this.trees) Object.assign(t, { hp: landHits(this.land), stump: false, regrow: 0, grow: 1, shake: 0, golden: false });
    this.wolf = null;
    this.wolfT = 30;
    this.goldenT = 12;
    this.boss = null;
    this.bossT = 60;
    this.bossWarned = false;
    for (const [i, q] of this.players.entries()) Object.assign(q, { x: i * 0.6, y: 1 });
    const l = landAt(this.land);
    this.hooks.onToast(`${l.name}! ${l.hello}`);
    sfx.upgrade();
    this.checkGoal();
    this.save();
    return true;
  }

  /** Things painted for the old land are painted again. */
  private arrive() {
    this.stamps.clear();
    this.footprints = [];
    this.hooks.onLand(this.land);
  }

  private checkGoal() {
    const g = goalAt(this.land, this.goal);
    if (!g) return this.showTravel();
    const cur = Math.min(g.target, this.progress(g.stat));
    if (cur >= g.target) {
      this.goal++;
      this.hooks.onToast(`Goal done! +${g.reward} eeeddd`);
      sfx.upgrade();
      // Shower of coins from the player.
      const s = this.project(this.player.x, this.player.y, 1.4);
      const n = 8;
      for (let i = 0; i < n; i++) {
        const amount = Math.floor(g.reward / n) + (i === 0 ? g.reward % n : 0);
        this.coins.push({
          x: s.x + (Math.random() - 0.5) * 60,
          y: s.y + (Math.random() - 0.5) * 30,
          t: -i * 0.06,
          dur: 0.7,
          onArrive: () => this.earn(amount, false),
        });
      }
      if (this.canTravel) this.hooks.onToast(`${landAt(this.land).name} is done! Tap the goal to travel on!`);
      this.save();
      this.checkGoal();
      return;
    }
    this.hooks.onGoal(g.text, cur, g.target, g.reward);
  }

  /** Add eeeddd (counts toward the "earn" goals). */
  private earn(n: number, countSale: boolean) {
    this.money += n;
    this.stats.earned += n;
    if (countSale) this.stats.sold++;
    this.save();
    this.hooks.onMoney(this.money, true);
    sfx.coin();
    this.checkGoal();
  }

  private completeUpgrade(u: Upgrade) {
    u.paid = 0;
    u.level++;
    this.stats.upgrades++;
    if (u.id === 'worker') this.stats.hired++;
    if (u.id === 'belt') this.stats.belt = 1;
    this.checkGoal();
    if (u.id === 'worker') this.hireWorker(u.level - 1);
    if (u.id === 'dog' || u.id === 'reindeer') this.spawnPet(u.id);
    if (u.id === 'guard') this.addGuard(u.level - 1);
    if (u.id === 'fisher') this.addFisher(u.level - 1);
    sfx.upgrade();
    const cx = u.menuOnly ? this.player.x : (u.x0 + u.x1) / 2;
    const cy = u.menuOnly ? this.player.y : (u.y0 + u.y1) / 2;
    this.texts.push({ x: cx, y: cy, z: 1.2, t: 0, text: u.id === 'belt' ? 'Belt built!' : u.id === 'worker' ? 'Hired!' : `${u.name}!` });
    const next = this.upgrades.find((n) => n.after === u.id);
    if (next && this.maxed(u)) this.hooks.onToast(`New upgrade: ${next.name}!`);
    for (let i = 0; i < 24; i++) {
      this.particles.push({
        x: cx, y: cy, z: 0.2,
        vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, vz: 3 + Math.random() * 3,
        life: 1, max: 1, color: ['#ffd23a', '#ffffff', '#ff7a1a', '#3fbf7f'][i % 4], size: 0.07, gravity: 9,
      });
    }
  }

  // --- Playing together on several devices ------------------------------------

  /** How player `p` looks: player 1 wears their outfit, everyone else has their own colours. */
  private lookOf(p: Player): { hat: string; coat: string; hatStyle: HatStyle } {
    if (p.look) return p.look;
    if (p.slot === 0) {
      const hat = OUTFITS.find((o) => o.id === this.hat)!;
      const coat = OUTFITS.find((o) => o.id === this.coat)!;
      return { hat: hat.color, coat: coat.color, hatStyle: hat.style as HatStyle };
    }
    const l = SLOT_LOOKS[p.slot % SLOT_LOOKS.length];
    return { hat: l.hat, coat: l.coat, hatStyle: 'beanie' };
  }

  get playerCount() {
    return this.players.length;
  }

  /** This device's player number, 1..8. */
  get myNumber() {
    return this.me.slot + 1;
  }

  /** Add a player for a device that joined. Returns their slot (1..7), or null when the game is full. */
  addPlayer(id: string): number | null {
    const have = this.players.find((p) => p.id === id);
    if (have) return have.slot;
    if (this.players.length >= MAX_PLAYERS) return null;
    const taken = new Set(this.players.map((p) => p.slot));
    let slot = 1;
    while (taken.has(slot)) slot++;
    const host = this.players[0];
    const a = slot * 0.9;
    const p = newPlayer(id, slot, host.x + Math.cos(a) * 0.9, host.y + Math.sin(a) * 0.9);
    this.collide(p);
    this.players.push(p);
    return slot;
  }

  /** A device left: its logs go back to the camp pile. */
  removePlayer(id: string): number | null {
    const p = this.players.find((q) => q.id === id);
    if (!p || p.id === this.meId) return null;
    this.players = this.players.filter((q) => q !== p);
    this.player = this.me;
    this.pile += p.stack;
    return p.slot;
  }

  /** Where a joined device says its player is. */
  setPose(id: string, pose: PlayerPose) {
    const p = this.players.find((q) => q.id === id);
    if (!p || p.id === this.meId) return;
    p.x = Math.max(-WORLD, Math.min(WORLD, Number(pose.x) || 0));
    p.y = Math.max(-WORLD, Math.min(WORLD, Number(pose.y) || 0));
    p.face = pose.face < 0 ? -1 : 1;
    p.walk = Number(pose.walk) || 0;
    p.moving = !!pose.moving;
  }

  /** This device's own player, to send to the host. */
  pose(): PlayerPose | null {
    const p = this.players.find((q) => q.id === this.meId);
    if (!p) return null;
    return { x: p.x, y: p.y, face: p.face, walk: p.walk, moving: p.moving };
  }

  /** The whole game as plain data for the devices that joined. */
  snapshot(): Snapshot {
    const trees: number[][] = [];
    this.trees.forEach((t, i) => {
      if (!t.stump && t.hp === landHits(this.land) && t.grow >= 1 && !t.shake && !t.golden) return;
      trees.push([i, t.hp, t.stump ? 1 : 0, t.regrow, t.grow, t.shake, t.golden ? 1 : 0]);
    });
    const snap: Snapshot = {
      mode: this.mode,
      money: this.money,
      stars: this.stars,
      goal: this.goal,
      land: this.land,
      base: this.base,
      stats: this.stats,
      upgrades: this.upgrades.map((u) => [u.level, u.paid]),
      players: this.players.map(({ chopping, look: _, ...p }) => ({ ...p, ...this.lookOf(p as Player), chopping: !!chopping })),
      trees,
      customers: this.customers,
      workers: this.workers.map(({ tree: _t, path: _p, ...w }) => w),
      beltItems: this.beltItems,
      pile: this.pile,
      pileIncoming: this.pileIncoming,
      wolf: this.wolf,
      boss: this.boss,
      guards: this.guards,
      fishers: this.fishers.map(({ path: _, ...f }) => f),
      houses: this.houses,
      pets: this.pets,
      chest: this.chest,
      clock: this.clock,
      fuel: this.fuel,
      fish: this.fish,
      fishT: this.fishT,
      lastChest: this.lastChest,
      shake: this.shakeAmt,
      flyers: this.flyers.map((f) => ({ from: f.from, to: f.to(), t: f.t, dur: f.dur, delay: f.delay, arc: f.arc, spin: f.spin })),
      texts: this.texts,
      particles: this.particles.slice(-40),
      sounds: this.outSounds,
      toasts: this.outToasts,
    };
    this.outSounds = [];
    this.outToasts = [];
    return snap;
  }

  /** Show what the host sent. This device keeps moving its own player itself. */
  applySnapshot(s: Snapshot) {
    if (s.mode !== this.mode) {
      this.mode = s.mode;
      // Same trees as the host: the lake clears the ones around it.
      if (s.mode === 'lake') this.trees = this.trees.filter((t) => Math.hypot(t.x - LAKE.x, t.y - LAKE.y) > LAKE.r + 1.3);
    }
    const bump = s.money > this.money;
    if (s.money !== this.money) {
      this.money = s.money;
      this.hooks.onMoney(this.money, bump);
    }
    this.stars = s.stars;
    const now = goalAt(s.land ?? 0, s.goal);
    const goalChanged = s.goal !== this.goal || s.land !== this.land || (!!now && s.stats[now.stat] !== this.stats[now.stat]);
    this.base = s.base ?? {};
    if ((s.land ?? 0) !== this.land) {
      this.land = s.land ?? 0;
      this.arrive();
    }
    this.goal = s.goal;
    this.stats = s.stats;
    if (goalChanged || !this.goalShown) this.showGoal();
    s.upgrades.forEach(([level, paid], i) => {
      const u = this.upgrades[i];
      if (u) Object.assign(u, { level, paid });
    });

    // Glide everyone towards where the host says they are, instead of jumping 10 times a second.
    const glide = <T extends { x: number; y: number }>(old: T[], next: T[]): T[] => {
      next.forEach((n, i) => {
        const o = old[i];
        this.lastPose.set(n, { x: n.x, y: n.y });
        if (o && Math.hypot(o.x - n.x, o.y - n.y) < 2) {
          n.x = o.x;
          n.y = o.y;
        }
      });
      return next;
    };
    const mine = this.players.find((p) => p.id === this.meId);
    const oldOthers = this.players.filter((p) => p.id !== this.meId);
    const players = s.players.map(({ hat, coat, hatStyle, chopping, ...p }) => ({ ...p, look: { hat, coat, hatStyle }, chopping: chopping ? ({} as Tree) : null }));
    const others = glide(
      oldOthers,
      players.filter((p) => p.id !== this.meId),
    );
    const me = players.find((p) => p.id === this.meId);
    if (me && mine) Object.assign(me, { x: mine.x, y: mine.y, face: mine.face, walk: mine.walk, moving: mine.moving, stepDist: mine.stepDist, stepSide: mine.stepSide });
    this.players = me ? [me, ...others].sort((a, b) => a.slot - b.slot) : others;
    this.player = this.me;

    const byIndex = new Map(s.trees.map((t) => [t[0], t]));
    this.trees.forEach((t, i) => {
      const d = byIndex.get(i);
      t.hp = d ? d[1] : landHits(this.land);
      t.stump = d ? !!d[2] : false;
      t.regrow = d ? d[3] : 0;
      t.grow = d ? d[4] : 1;
      t.shake = d ? d[5] : 0;
      t.golden = d ? !!d[6] : false;
    });
    this.customers = glide(this.customers, s.customers);
    this.workers = glide(this.workers, s.workers.map((w) => ({ ...w, tree: null, path: [] })));
    this.beltItems = s.beltItems;
    this.pile = s.pile;
    this.pileIncoming = s.pileIncoming;
    this.wolf = s.wolf ? glide(this.wolf ? [this.wolf] : [], [s.wolf])[0] : null;
    this.boss = s.boss ? glide(this.boss ? [this.boss] : [], [s.boss])[0] : null;
    this.guards = glide(this.guards, s.guards);
    this.fishers = glide(this.fishers, s.fishers.map((f) => ({ ...f, path: [] })));
    this.houses = s.houses;
    this.pets = glide(this.pets, s.pets);
    this.chest = s.chest;
    this.clock = s.clock;
    this.fuel = s.fuel;
    this.fish = s.fish;
    this.fishT = s.fishT;
    this.lastChest = s.lastChest;
    this.shakeAmt = Math.max(this.shakeAmt, s.shake);
    this.flyers = s.flyers.map((f) => ({ ...f, to: () => f.to, onArrive: () => {} }));
    this.texts = s.texts;
    this.particles = s.particles;
    for (const name of s.sounds) (audio as unknown as Record<string, () => void>)[name]?.();
    for (const t of s.toasts) this.hooks.onToast(t);
  }

  /** A joined device between snapshots: walk its own player and keep everything else gliding. */
  private updateAsGuest(dt: number) {
    this.time += dt;
    this.player = this.me;
    if (this.players.some((p) => p.id === this.meId)) this.updatePlayer(dt);
    const k = Math.min(1, dt * 12);
    const lists: { x: number; y: number }[][] = [
      this.players.filter((p) => p.id !== this.meId),
      this.customers,
      this.workers,
      this.guards,
      this.fishers,
      this.pets,
      this.wolf ? [this.wolf] : [],
      this.boss ? [this.boss] : [],
    ];
    for (const list of lists) {
      for (const o of list) {
        const to = this.lastPose.get(o);
        if (!to) continue;
        o.x += (to.x - o.x) * k;
        o.y += (to.y - o.y) * k;
      }
    }
    this.updateEffects(dt);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt);
    this.followCamera(dt);
  }

  private goalShown = false;

  private showGoal() {
    this.goalShown = true;
    const g = goalAt(this.land, this.goal);
    if (!g) return this.showTravel();
    this.hooks.onGoal(g.text, Math.min(g.target, this.progress(g.stat)), g.target, g.reward);
  }

  // --- Public API for the upgrades menu ---------------------------------------

  get eeeddd() {
    return this.money;
  }

  upgradeList() {
    const describe: Partial<Record<UpgradeId, (level: number) => string>> = {
      belt: () => 'Drop wood by the north gate and a belt carries it to the counter.',
      bag: (l) => `Carry ${BASE_CAPACITY + l * BAG_STEP} → ${BASE_CAPACITY + (l + 1) * BAG_STEP} logs.`,
      axe: () => 'Chop trees faster.',
      worker: (l) => `A helper who chops trees and brings the wood back. You have ${l} of ${this.upgrade('worker').prices.length}.`,
      boots: () => 'Walk 15% faster.',
      price: () => 'People pay more for every log.',
      crowd: () => 'Twice as many townspeople come to buy wood.',
      grow: () => 'Chopped trees grow back faster.',
      bigtree: () => `Every tree gives ${LOGS_PER_TREE + 1} logs.`,
      beltspeed: () => 'The belt runs faster.',
      sled: () => `Carry 10 more logs (now ${this.capacity}).`,
      chainsaw: () => 'Chop trees super fast.',
      crew: () => 'Woodcutters walk faster and carry 3 more logs.',
      skates: () => 'Walk another 15% faster.',
      royal: () => `People pay a lot more for every log (now ${this.price}).`,
      cart: () => `Carry 20 more logs (now ${this.capacity}).`,
      laser: () => 'Zzzap! Trees fall right over.',
      robots: () => 'Woodcutters get robot arms: even faster, and 6 more logs.',
      rocketboots: () => 'Walk another 15% faster. Whoosh!',
      diamond: () => `Wood that sparkles. People pay far more (now ${this.price}).`,
      market: () => 'Even more townspeople come to buy.',
      seeds: () => 'Trees grow back almost right away.',
      megatree: () => `Every tree gives ${this.logsPerTree + 1} logs.`,
      lantern: () => 'See farther at night.',
      firebox: () => 'The campfire burns half as fast.',
      lake: () => 'Open three fishing holes on the frozen lake.',
      rod: () => 'Catch fish faster (you and your fishers).',
      fisher: (l) => `A helper who catches fish at the lake and sells them for you. You have ${l} of 3.`,
      wall: () => 'The boss wolf is slower and weaker.',
      guard: (l) => `A guard who fights the boss wolf. You have ${l} of 2.`,
      dog: () => 'Follows you and scares wolves away.',
      reindeer: () => 'Follows you and carries 10 extra logs.',
    };
    // One row per upgrade slot: a maxed upgrade is replaced by the one that follows it.
    const shown = this.upgrades.filter((u) => {
      if (u.mode && u.mode !== this.mode) return false;
      if (u.after && !this.maxed(this.upgrade(u.after))) return false;
      const next = this.upgrades.find((n) => n.after === u.id);
      return !(next && this.maxed(u));
    });
    // New and menu-only upgrades first, then the ones that also have pads in camp.
    const ordered = [...shown.filter((u) => u.mode), ...shown.filter((u) => u.menuOnly && !u.mode), ...shown.filter((u) => !u.menuOnly)];
    return ordered.map((u) => {
      const price = u.prices[u.level];
      return {
        id: u.id,
        name: u.name,
        level: u.level,
        maxLevel: u.id.startsWith('gold-') ? 0 : u.prices.length,
        cost: price === undefined ? null : price - u.paid,
        isNew: !!u.after || !!u.mode,
        text: describe[u.id]?.(u.level) ?? `Golden upgrade! +5% eeeddd from every sale (level ${u.level + 1}).`,
      };
    });
  }

  /** Buy the next level of an upgrade outright. Returns false if it's maxed or too expensive. */
  buy(id: UpgradeId): boolean {
    if (this.role === 'guest') {
      // The host's device runs the game: ask it to buy.
      this.onBuy?.(id);
      return false;
    }
    const u = this.upgrade(id);
    const price = u.prices[u.level];
    if (price === undefined || !this.available(u)) return false;
    const cost = price - u.paid;
    if (this.money < cost) return false;
    this.money -= cost;
    this.completeUpgrade(u);
    this.hooks.onMoney(this.money, true);
    this.save();
    return true;
  }

  /** Wipe the save. The page reloads afterwards to start fresh. */
  resetSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* storage unavailable */
    }
    this.money = 0;
    this.saveBlocked = true;
  }

  private updateBelt(dt: number) {
    const len = beltLength();
    for (const it of this.beltItems) it.d += dt * this.beltSpeed;
    const done = this.beltItems.filter((it) => it.d >= len);
    this.beltItems = this.beltItems.filter((it) => it.d < len);
    for (const _ of done) {
      const slot = this.pile + this.pileIncoming;
      this.pileIncoming++;
      const end = BELT_PATH[BELT_PATH.length - 1];
      this.flyers.push({
        from: { x: end.x, y: end.y, z: 0.25 },
        to: () => pileSlot(slot),
        t: 0,
        dur: 0.25,
        delay: 0,
        arc: 0.5,
        spin: 1,
        onArrive: () => {
          this.pileIncoming--;
          this.pile++;
          sfx.pop();
        },
      });
    }
  }

  // -------------------------------------------------------------------------
  // Setup
  // -------------------------------------------------------------------------

  private buildWorld() {
    const r = rng(1234);
    // Trees: a jittered grid outside the camp.
    const step = 2.05;
    const reach = WORLD + 6;
    for (let gx = -reach; gx <= reach; gx += step) {
      for (let gy = -reach; gy <= reach; gy += step) {
        const x = gx + (r() - 0.5) * 0.9;
        const y = gy + (r() - 0.5) * 0.9;
        if (Math.max(Math.abs(x), Math.abs(y)) < CAMP + 2) continue;
        if (r() < 0.25) continue;
        this.trees.push({ x, y, size: 0.85 + r() * 0.35, hp: landHits(this.land), stump: false, regrow: 0, grow: 1, shake: 0 });
      }
    }
    // Fence posts around the camp, leaving two gates on the far sides.
    const ps = 0.42;
    const n = Math.round((CAMP * 2) / ps);
    for (let i = 0; i <= n; i++) {
      const t = -CAMP + (i * CAMP * 2) / n;
      const edges: [number, number, boolean][] = [
        [t, -CAMP, Math.abs(t) < GATE], // far-right edge, gate
        [-CAMP, t, Math.abs(t) < GATE], // far-left edge, gate
        [t, CAMP, false],
        [CAMP, t, false],
      ];
      for (const [x, y, gap] of edges) {
        if (gap) continue;
        if (this.posts.some((p) => Math.abs(p.x - x) < 0.01 && Math.abs(p.y - y) < 0.01)) continue;
        this.posts.push({ x, y, h: 1.15 + r() * 0.25 });
      }
    }
    // Gate posts are taller.
    for (const [x, y] of [
      [-GATE - 0.1, -CAMP],
      [GATE + 0.1, -CAMP],
      [-CAMP, -GATE - 0.1],
      [-CAMP, GATE + 0.1],
    ]) {
      this.posts.push({ x, y, h: 1.75 });
    }
    // Snow texture patches.
    for (let i = 0; i < 520; i++) {
      this.patches.push({ x: (r() - 0.5) * 70, y: (r() - 0.5) * 70, r: 0.4 + r() * 1.6, tone: r() });
    }
    for (let i = 0; i < 70; i++) {
      this.flakes.push({ x: r(), y: r(), r: 1 + r() * 2.2, v: 0.04 + r() * 0.07, ph: r() * 6 });
    }
  }

  private resize() {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.S = Math.max(24, Math.min(58, Math.min(this.w / 10, this.h / 14)));
  }

  // -------------------------------------------------------------------------
  // Update
  // -------------------------------------------------------------------------

  update(dt: number) {
    if (this.role === 'guest') {
      this.updateAsGuest(dt);
      return;
    }
    this.time += dt;
    for (const p of this.players) {
      this.player = p;
      // Players on other devices move themselves; their positions arrive through setPose.
      if (p.id === this.meId) this.updatePlayer(dt);
      this.updateChopping(dt);
      this.updateDropping(dt);
    }
    this.player = this.me;
    this.updateBelt(dt);
    this.updateUpgrades(dt);
    this.updateWorkers(dt);
    this.updateCustomers(dt);
    this.updateTrees(dt);
    this.updateEffects(dt);
    this.updateGolden(dt);
    if (this.mode !== 'boss') this.updateWolf(dt);
    this.updateNight(dt);
    this.updateLake(dt);
    this.updateFishers(dt);
    this.updateBoss(dt);
    this.updatePets(dt);
    this.updateChest(dt);
    this.player = this.me;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt);
    this.followCamera(dt);
  }

  private followCamera(dt: number) {
    this.camX += (this.me.x - this.camX) * Math.min(1, dt * 6);
    this.camY += (this.me.y - this.camY) * Math.min(1, dt * 6);
  }

  /** This device's own player. */
  private get me(): Player {
    return this.players.find((p) => p.id === this.meId) ?? this.players[0];
  }

  /** Is anyone standing inside this rectangle? */
  private anyIn(r: { x0: number; y0: number; x1: number; y1: number }) {
    return this.players.find((p) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1);
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    const d = this.input.direction();
    const mag = Math.hypot(d.x, d.y);
    p.moving = mag > 0.05;
    if (!p.moving) return;
    if (!this.movedOnce) {
      this.movedOnce = true;
      this.hooks.onFirstMove();
    }
    // Screen direction -> world direction so the character moves the way the stick points.
    let wx = (d.x / ISO_X + d.y / ISO_Y) / 2;
    let wy = (d.y / ISO_Y - d.x / ISO_X) / 2;
    const wl = Math.hypot(wx, wy) || 1;
    const speed = SPEED * (1 + 0.15 * this.lvl('boots') + 0.15 * this.lvl('skates') + 0.15 * this.lvl('rocketboots')) * this.starSpeed;
    wx = (wx / wl) * mag * speed * dt;
    wy = (wy / wl) * mag * speed * dt;
    const ox = p.x;
    const oy = p.y;
    p.x += wx;
    p.y += wy;
    this.collide(p);
    p.x = Math.max(-WORLD, Math.min(WORLD, p.x));
    p.y = Math.max(-WORLD, Math.min(WORLD, p.y));
    if (d.x > 0.15) p.face = 1;
    else if (d.x < -0.15) p.face = -1;
    p.walk += dt * 13 * mag;

    // Footprints in the snow.
    const moved = Math.hypot(p.x - ox, p.y - oy);
    p.stepDist += moved;
    if (p.stepDist > 0.42) {
      p.stepDist = 0;
      if (!inCamp(p.x, p.y)) {
        p.stepSide *= -1;
        const nx = -wy / (Math.hypot(wx, wy) || 1);
        const ny = wx / (Math.hypot(wx, wy) || 1);
        this.footprints.push({ x: p.x + nx * 0.1 * p.stepSide, y: p.y + ny * 0.1 * p.stepSide, age: 0, a: Math.atan2(wy, wx) });
        if (this.footprints.length > 120) this.footprints.shift();
      }
    }
  }

  private collide(p: { x: number; y: number }) {
    const circle = (cx: number, cy: number, r: number) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const min = r + PLAYER_R;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * min;
        p.y = cy + (dy / d) * min;
      }
    };
    const box = (x0: number, y0: number, x1: number, y1: number) => {
      const cx = Math.max(x0, Math.min(x1, p.x));
      const cy = Math.max(y0, Math.min(y1, p.y));
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < PLAYER_R * PLAYER_R) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          p.x = cx + (dx / d) * PLAYER_R;
          p.y = cy + (dy / d) * PLAYER_R;
        } else {
          // Inside the box: push out the nearest side.
          const opts = [p.x - x0, x1 - p.x, p.y - y0, y1 - p.y];
          const m = Math.min(...opts);
          if (m === opts[0]) p.x = x0 - PLAYER_R;
          else if (m === opts[1]) p.x = x1 + PLAYER_R;
          else if (m === opts[2]) p.y = y0 - PLAYER_R;
          else p.y = y1 + PLAYER_R;
        }
      }
    };
    for (const t of this.trees) {
      if (Math.abs(t.x - p.x) > 1.5 || Math.abs(t.y - p.y) > 1.5) continue;
      circle(t.x, t.y, t.stump ? 0.24 : 0.36 * t.size);
    }
    for (const post of this.posts) {
      if (Math.abs(post.x - p.x) > 1 || Math.abs(post.y - p.y) > 1) continue;
      circle(post.x, post.y, 0.21);
    }
    circle(CAMPFIRE.x, CAMPFIRE.y, 0.7);
    box(COUNTER.x0, COUNTER.y0, COUNTER.x1, COUNTER.y1);
    for (const t of TENTS) box(t.x0, t.y0, t.x1, t.y1);
    for (const h of this.houses) if (h.have >= h.need) box(h.x0 + 0.2, h.y0 + 0.2, h.x1 - 0.2, h.y1 - 0.2);
  }

  private nearestTree(x: number, y: number, maxD: number): Tree | null {
    let best: Tree | null = null;
    let bd = maxD;
    for (const t of this.trees) {
      if (t.stump || t.grow < 1) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  /** Nearest tree counting the walk out through a gate. */
  private nearestTreeByRoute(from: { x: number; y: number }): Tree | null {
    let best: Tree | null = null;
    let bd = Infinity;
    for (const t of this.trees) {
      if (t.stump || t.grow < 1) continue;
      let d = 0;
      let prev = from;
      for (const q of this.route(from, t)) {
        d += Math.hypot(q.x - prev.x, q.y - prev.y);
        prev = q;
      }
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  private updateChopping(dt: number) {
    const p = this.player;
    p.swing = Math.max(0, p.swing - dt * 5);
    const room = this.capacity - p.stack - p.incoming;
    const tree = room > 0 ? this.nearestTree(p.x, p.y, 1.15) : null;
    p.chopping = tree;
    if (!tree) {
      p.chopT = 0;
      return;
    }
    // Face the tree on screen.
    const sx = (tree.x - tree.y) - (p.x - p.y);
    if (!p.moving && Math.abs(sx) > 0.05) p.face = sx > 0 ? 1 : -1;
    p.chopT += dt;
    if (p.chopT < this.chopInterval) return;
    p.chopT = 0;
    p.swing = 1;
    tree.hp--;
    tree.shake = 0.3;
    sfx.chop();
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: tree.x,
        y: tree.y,
        z: 0.4,
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        vz: 2 + Math.random() * 2,
        life: 0.6,
        max: 0.6,
        color: Math.random() < 0.5 ? WOOD : BARK,
        size: 0.07,
        gravity: 9,
      });
    }
    if (tree.hp > 0) return;

    // Timber!
    tree.stump = true;
    tree.regrow = this.regrowTime();
    sfx.timber();
    this.shakeAmt = Math.max(this.shakeAmt, 0.25);
    this.bump('trees');
    if (tree.golden) {
      tree.golden = false;
      this.goldTreeReward(tree);
    }
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        x: tree.x + (Math.random() - 0.5) * 0.8,
        y: tree.y + (Math.random() - 0.5) * 0.8,
        z: 0.6 + Math.random() * 1.5,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        vz: Math.random() * 1.5,
        life: 0.9,
        max: 0.9,
        color: '#ffffff',
        size: 0.12,
        gravity: 3,
      });
    }
    const count = Math.min(this.logsPerTree, room);
    for (let i = 0; i < count; i++) {
      p.incoming++;
      const from = { x: tree.x, y: tree.y, z: 0.8 + i * 0.3 };
      this.flyers.push({
        from,
        to: () => ({ x: p.x, y: p.y, z: 1.0 + (p.stack + 0.5) * 0.17 }),
        t: 0,
        dur: 0.4,
        delay: i * 0.12,
        arc: 1.2,
        spin: Math.random() < 0.5 ? -1 : 1,
        onArrive: () => {
          p.incoming--;
          p.stack++;
          sfx.pop();
        },
      });
    }
  }

  private updateDropping(dt: number) {
    const p = this.player;
    const within = (r: { x0: number; y0: number; x1: number; y1: number }) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1;
    const atCounter = within(DROP);
    const atBelt = this.hasBelt && within(BELT_DROP);
    if (p.stack > 0 && this.mode === 'night' && within(FIRE_DROP) && this.fuel + this.fuelIncoming < 100) {
      p.dropT += dt;
      while (p.dropT >= 0.12 && p.stack > 0 && this.fuel + this.fuelIncoming < 100) {
        p.dropT -= 0.12;
        const from = { x: p.x, y: p.y, z: 1.0 + p.stack * 0.17 };
        p.stack--;
        this.fuelIncoming += 10;
        this.flyers.push({
          from,
          to: () => ({ x: CAMPFIRE.x, y: CAMPFIRE.y, z: 0.4 }),
          t: 0, dur: 0.3, delay: 0, arc: 0.8, spin: 1,
          onArrive: () => {
            this.fuelIncoming -= 10;
            this.fuel = Math.min(100, this.fuel + 10);
            sfx.pop();
          },
        });
      }
      return;
    }
    const plot = this.houses.find((h) => h.have + h.pending < h.need && within(h));
    if (p.stack > 0 && plot) {
      p.dropT += dt;
      while (p.dropT >= 0.09 && p.stack > 0 && plot.have + plot.pending < plot.need) {
        p.dropT -= 0.09;
        const from = { x: p.x, y: p.y, z: 1.0 + p.stack * 0.17 };
        p.stack--;
        plot.pending++;
        this.flyers.push({
          from,
          to: () => ({ x: (plot.x0 + plot.x1) / 2, y: (plot.y0 + plot.y1) / 2, z: 0.3 }),
          t: 0, dur: 0.3, delay: 0, arc: 0.9, spin: 1,
          onArrive: () => {
            plot.pending--;
            plot.have++;
            sfx.pop();
            if (plot.have === plot.need) this.houseBuilt(plot);
            this.save();
          },
        });
      }
      return;
    }
    if ((!atCounter && !atBelt) || p.stack <= 0) {
      p.dropT = 0.1;
      return;
    }
    p.dropT += dt;
    while (p.dropT >= 0.08 && p.stack > 0) {
      p.dropT -= 0.08;
      const from = { x: p.x, y: p.y, z: 1.0 + p.stack * 0.17 };
      p.stack--;
      this.sendLog(from, atBelt);
    }
  }

  /** Throw one log from a carrier onto the belt or the counter pile. */
  private sendLog(from: V3, toBelt: boolean) {
    if (toBelt) {
      const start = BELT_PATH[0];
      this.flyers.push({
        from,
        to: () => ({ x: start.x, y: start.y, z: 0.25 }),
        t: 0,
        dur: 0.3,
        delay: 0,
        arc: 0.8,
        spin: 1,
        onArrive: () => {
          this.beltItems.push({ d: 0 });
          sfx.pop();
        },
      });
      return;
    }
    const slot = this.pile + this.pileIncoming;
    this.pileIncoming++;
    this.flyers.push({
      from,
      to: () => pileSlot(slot),
      t: 0,
      dur: 0.32,
      delay: 0,
      arc: 1,
      spin: 1,
      onArrive: () => {
        this.pileIncoming--;
        this.pile++;
        sfx.pop();
      },
    });
  }

  // -------------------------------------------------------------------------
  // Woodcutters
  // -------------------------------------------------------------------------

  private hireWorker(i: number) {
    const look = WORKER_LOOKS[i % WORKER_LOOKS.length];
    this.workers.push({
      x: HIRE_SPOT.x,
      y: HIRE_SPOT.y,
      face: 1,
      walk: 0,
      moving: false,
      stack: 0,
      state: 'toTree',
      path: [],
      tree: null,
      chopT: 0,
      swing: 0,
      dropT: 0,
      ...look,
    });
  }

  /** Waypoints from a to b, going through the best gate when crossing the fence. */
  private route(a: { x: number; y: number }, b: { x: number; y: number }) {
    const aIn = inCamp(a.x, a.y);
    const bIn = inCamp(b.x, b.y);
    if (aIn === bIn) return [b];
    const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
    let best = GATES[0];
    let bd = Infinity;
    for (const g of GATES) {
      const d = dist(a, aIn ? g.inner : g.outer) + dist(b, bIn ? g.inner : g.outer);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    return aIn ? [best.inner, best.outer, b] : [best.outer, best.inner, b];
  }

  private pickTree(w: Worker): Tree | null {
    const claimed = new Set(this.workers.map((o) => o.tree));
    let best: Tree | null = null;
    let bd = Infinity;
    for (const t of this.trees) {
      if (t.stump || t.golden || t.grow < 1 || claimed.has(t) || Math.max(Math.abs(t.x), Math.abs(t.y)) > WORLD - 1) continue;
      // Distance from the nearest gate, so workers stay close to camp.
      let d = Infinity;
      for (const g of GATES) d = Math.min(d, Math.hypot(t.x - g.outer.x, t.y - g.outer.y));
      d += Math.hypot(t.x - w.x, t.y - w.y) * 0.15 + Math.random() * 0.5;
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  private workerDrop(w: Worker) {
    const zones: { r: typeof DROP; belt: boolean }[] = [{ r: DROP, belt: false }];
    if (this.hasBelt) zones.push({ r: BELT_DROP, belt: true });
    let best = zones[0];
    let bd = Infinity;
    for (const z of zones) {
      const c = { x: (z.r.x0 + z.r.x1) / 2, y: (z.r.y0 + z.r.y1) / 2 };
      const d = this.route(w, c).reduce((acc, p, i, arr) => acc + Math.hypot(p.x - (i ? arr[i - 1].x : w.x), p.y - (i ? arr[i - 1].y : w.y)), 0);
      if (d < bd) {
        bd = d;
        best = z;
      }
    }
    return best;
  }

  private updateWorkers(dt: number) {
    for (const w of this.workers) {
      w.swing = Math.max(0, w.swing - dt * 4);
      w.moving = false;
      if (w.state === 'toTree') {
        if (!w.tree || w.tree.stump) {
          w.tree = this.pickTree(w);
          if (!w.tree) continue;
          const t = w.tree;
          const ang = Math.atan2(w.y - t.y, w.x - t.x);
          w.path = this.route(w, { x: t.x + Math.cos(ang) * 0.75, y: t.y + Math.sin(ang) * 0.75 });
        }
        if (this.walkPath(w, dt)) w.state = 'chop';
      } else if (w.state === 'chop') {
        const t = w.tree;
        if (!t || t.stump) {
          // Someone else felled it.
          w.state = w.stack >= this.workerCapacity ? 'toDrop' : 'toTree';
          w.tree = null;
          w.path = [];
          continue;
        }
        const sx = t.x - t.y - (w.x - w.y);
        if (Math.abs(sx) > 0.05) w.face = sx > 0 ? 1 : -1;
        w.chopT += dt;
        if (w.chopT < WORKER_CHOP) continue;
        w.chopT = 0;
        w.swing = 1;
        t.hp--;
        t.shake = 0.3;
        if (this.onScreen(t.x, t.y, 0)) sfx.chop();
        if (t.hp > 0) continue;
        t.stump = true;
        t.regrow = this.regrowTime();
        w.stack = Math.min(this.workerCapacity, w.stack + this.logsPerTree);
        w.tree = null;
        if (w.stack >= this.workerCapacity) {
          w.state = 'toDrop';
          w.path = [];
        } else {
          w.state = 'toTree';
        }
      } else if (w.state === 'toDrop') {
        if (!w.path.length) {
          const z = this.workerDrop(w);
          const jx = (Math.random() - 0.5) * 0.8;
          const jy = (Math.random() - 0.5) * 0.8;
          w.path = this.route(w, { x: (z.r.x0 + z.r.x1) / 2 + jx, y: (z.r.y0 + z.r.y1) / 2 + jy });
        }
        if (this.walkPath(w, dt)) {
          w.state = 'drop';
          w.dropT = 0;
        }
      } else {
        const atBelt = this.hasBelt && w.x > BELT_DROP.x0 && w.x < BELT_DROP.x1 && w.y > BELT_DROP.y0 && w.y < BELT_DROP.y1;
        w.dropT += dt;
        while (w.dropT >= 0.12 && w.stack > 0) {
          w.dropT -= 0.12;
          this.sendLog({ x: w.x, y: w.y, z: 1.0 + w.stack * 0.17 }, atBelt);
          w.stack--;
        }
        if (w.stack <= 0) {
          w.state = 'toTree';
          w.tree = null;
        }
      }
    }
  }

  /** Move along the waypoint path; true once the last point is reached. */
  private walkPath(w: { x: number; y: number; face: number; walk: number; moving: boolean; path: { x: number; y: number }[] }, dt: number, speed = this.workerSpeed): boolean {
    let budget = speed * dt;
    while (w.path.length && budget > 0) {
      const t = w.path[0];
      const dx = t.x - w.x;
      const dy = t.y - w.y;
      const d = Math.hypot(dx, dy);
      if (d <= budget) {
        w.x = t.x;
        w.y = t.y;
        budget -= d;
        w.path.shift();
        continue;
      }
      w.x += (dx / d) * budget;
      w.y += (dy / d) * budget;
      w.moving = true;
      const sx = dx - dy;
      if (Math.abs(sx) > 0.02) w.face = sx > 0 ? 1 : -1;
      budget = 0;
    }
    if (w.moving) w.walk += dt * 12;
    return w.path.length === 0;
  }

  private updateCustomers(dt: number) {
    const waiting = this.customers.filter((c) => !c.leaving);
    this.spawnT -= dt;
    const crowd = this.lvl('crowd');
    const homes = this.houses.filter((h) => h.have >= h.need).length;
    const fireOut = this.mode === 'night' && this.fuel <= 0;
    if (this.spawnT <= 0 && !fireOut && waiting.length < MAX_QUEUE + crowd + Math.min(2, homes)) {
      this.spawnT = (2.5 + Math.random() * 3) / (1 + crowd + this.lvl('market') + 0.7 * homes);
      const coats = ['#3f8fa6', '#2f7d6d', '#5a6fb8', '#b85a6f', '#8a6bb8', '#d0813a'];
      const skins = ['#f5cfa7', '#e2a77f', '#b57a52', '#8a5636'];
      const coat = coats[Math.floor(Math.random() * coats.length)];
      this.customers.push({
        x: SPAWN.x,
        y: SPAWN.y,
        want: 1 + Math.floor(Math.random() * 4) + Math.min(5, this.land),
        got: 0,
        incoming: 0,
        leaving: false,
        fade: 0,
        takeT: 0,
        walk: Math.random() * 6,
        face: -1,
        moving: true,
        hood: coat,
        coat,
        skin: skins[Math.floor(Math.random() * skins.length)],
        happy: 0,
        rich: Math.random() < 0.15 + 0.1 * homes,
      });
    }

    let slot = 0;
    for (const c of this.customers) {
      const target = c.leaving ? EXIT : queueSpot(slot);
      const isFront = !c.leaving && slot === 0;
      if (!c.leaving) slot++;
      const dx = target.x - c.x;
      const dy = target.y - c.y;
      const d = Math.hypot(dx, dy);
      const sp = 2.3 * dt;
      c.moving = d > 0.05;
      if (c.moving) {
        const k = Math.min(1, sp / d);
        c.x += dx * k;
        c.y += dy * k;
        c.walk += dt * 11;
        const sx = dx - dy;
        if (Math.abs(sx) > 0.02) c.face = sx > 0 ? 1 : -1;
      } else if (!c.leaving) {
        c.face = -1; // face the counter
      }
      c.happy = Math.max(0, c.happy - dt);

      if (c.leaving && d < 0.3) c.fade += dt * 3;

      if (isFront && d < 0.15) {
        if (c.got + c.incoming < c.want && this.pile > 0) {
          c.takeT += dt;
          if (c.takeT >= 0.35) {
            c.takeT = 0;
            this.pile--;
            c.incoming++;
            const from = pileSlot(this.pile);
            this.flyers.push({
              from,
              to: () => ({ x: c.x, y: c.y, z: 0.8 }),
              t: 0,
              dur: 0.3,
              delay: 0,
              arc: 0.8,
              spin: -1,
              onArrive: () => {
                c.incoming--;
                c.got++;
                this.sell(c);
                if (c.got >= c.want) {
                  c.leaving = true;
                  c.happy = 1.4;
                }
              },
            });
          }
        }
      }
    }
    this.customers = this.customers.filter((c) => c.fade < 1);
  }

  private sell(c: Customer) {
    const amount = Math.round(this.price * (c.rich ? 2 : 1) * this.starBoost);
    this.texts.push({ x: c.x, y: c.y, z: 1.9, t: 0, text: `+${amount}` });
    const s = this.project(c.x, c.y, 1.6);
    this.coins.push({ x: s.x, y: s.y, t: 0, dur: 0.55, onArrive: () => this.earn(amount, true) });
  }

  // -------------------------------------------------------------------------
  // Golden trees and the wolf
  // -------------------------------------------------------------------------

  private updateGolden(dt: number) {
    if (this.trees.some((t) => t.golden)) return;
    this.goldenT -= dt;
    if (this.goldenT > 0) return;
    this.goldenT = 35 + Math.random() * 25;
    const options = this.trees.filter((t) => !t.stump && t.grow >= 1 && Math.max(Math.abs(t.x), Math.abs(t.y)) < 16);
    if (!options.length) return;
    const t = options[Math.floor(Math.random() * options.length)];
    t.golden = true;
    this.hooks.onToast('A golden tree appeared! ✨');
  }

  private goldTreeReward(t: Tree) {
    this.bump('golden');
    this.texts.push({ x: t.x, y: t.y, z: 2.6, t: 0, text: `GOLD! +${10 * Math.round(10 * landPay(this.land))}` });
    this.shakeAmt = 0.45;
    for (let i = 0; i < 30; i++) {
      this.particles.push({
        x: t.x, y: t.y, z: 1 + Math.random(),
        vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, vz: 2 + Math.random() * 4,
        life: 1.2, max: 1.2, color: i % 2 ? '#ffd23a' : '#fff3b0', size: 0.08, gravity: 8,
      });
    }
    const s = this.project(t.x, t.y, 1.5);
    for (let i = 0; i < 10; i++) {
      this.coins.push({
        x: s.x + (Math.random() - 0.5) * 70,
        y: s.y + (Math.random() - 0.5) * 40,
        t: -i * 0.05,
        dur: 0.7,
        onArrive: () => this.earn(Math.round(10 * landPay(this.land)), false),
      });
    }
  }

  /** The wolf goes after the nearest player out in the woods. */
  private wolfTarget(): Player {
    const from = this.wolf ?? this.me;
    let best = this.me;
    let bd = Infinity;
    for (const p of this.players) {
      const d = Math.hypot(p.x - from.x, p.y - from.y) + (inCamp(p.x, p.y) ? 1000 : 0);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  private updateWolf(dt: number) {
    const p = this.wolfTarget();
    this.player = p;
    const outside = !inCamp(p.x, p.y);
    if (!this.wolf) {
      if (!outside) return;
      this.wolfT -= dt;
      if (this.wolfT > 0) return;
      // Appear somewhere in the woods, off to the side of the player.
      const a = Math.random() * Math.PI * 2;
      const x = Math.max(-WORLD, Math.min(WORLD, p.x + Math.cos(a) * 9));
      const y = Math.max(-WORLD, Math.min(WORLD, p.y + Math.sin(a) * 9));
      if (inCamp(x, y) || Math.max(Math.abs(x), Math.abs(y)) < CAMP + 1.5) return;
      this.wolf = { x, y, state: 'roam', t: 0, tx: x, ty: y, face: 1, walk: 0 };
      this.hooks.onToast('A wolf is in the woods! 🐺');
      sfx.howl();
      return;
    }
    const w = this.wolf;
    w.t += dt;
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    const d = Math.hypot(dx, dy);
    let tx = w.tx;
    let ty = w.ty;
    let speed = 1.6;
    if (w.state === 'roam') {
      if (Math.hypot(w.tx - w.x, w.ty - w.y) < 0.3) {
        w.tx = w.x + (Math.random() - 0.5) * 6;
        w.ty = w.y + (Math.random() - 0.5) * 6;
      }
      if (outside && d < 7) {
        w.state = 'chase';
        w.t = 0;
        sfx.growl();
      }
      if (w.t > 40) {
        // Wander off for a while.
        this.wolf = null;
        this.wolfT = 30 + Math.random() * 30;
        return;
      }
    } else if (w.state === 'chase') {
      tx = p.x;
      ty = p.y;
      speed = 3.7;
      if (!outside || w.t > 7 || d > 12) {
        if (p.stack > 0 || !outside) this.bump('escapes');
        w.state = 'flee';
        w.t = 0;
      } else if (d < 0.55) {
        // Caught! Lose half the stack.
        const lost = Math.ceil(p.stack / 2);
        p.stack -= lost;
        for (let i = 0; i < lost; i++) {
          this.particles.push({
            x: p.x, y: p.y, z: 1 + i * 0.1,
            vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, vz: 3 + Math.random() * 2,
            life: 0.8, max: 0.8, color: BARK, size: 0.12, gravity: 10,
          });
        }
        this.texts.push({ x: p.x, y: p.y, z: 2.2, t: 0, text: lost ? `-${lost} logs!` : 'Chomp!' });
        this.shakeAmt = 0.5;
        sfx.growl();
        // Knock the player back.
        p.x += (dx / (d || 1)) * 1.2;
        p.y += (dy / (d || 1)) * 1.2;
        this.collide(p);
        w.state = 'flee';
        w.t = 0;
      }
    } else {
      tx = w.x - dx;
      ty = w.y - dy;
      speed = 3;
      if (w.t > 3) {
        if (d > 10 || w.t > 6) {
          this.wolf = null;
          this.wolfT = 35 + Math.random() * 35;
          return;
        }
      }
    }
    const mx = tx - w.x;
    const my = ty - w.y;
    const md = Math.hypot(mx, my);
    if (md > 0.01) {
      const k = Math.min(md, speed * dt) / md;
      w.x += mx * k;
      w.y += my * k;
      // The wolf never enters the camp.
      if (inCamp(w.x, w.y)) {
        const ox = Math.abs(w.x) > Math.abs(w.y);
        if (ox) w.x = Math.sign(w.x || 1) * CAMP;
        else w.y = Math.sign(w.y || 1) * CAMP;
      }
      w.x = Math.max(-WORLD, Math.min(WORLD, w.x));
      w.y = Math.max(-WORLD, Math.min(WORLD, w.y));
      const sx = mx - my;
      if (Math.abs(sx) > 0.02) w.face = sx > 0 ? 1 : -1;
      w.walk += dt * speed * 4;
    }
  }

  private drawWolf(w: { x: number; y: number; face: number; walk: number; state?: string }, scale = 1.4, fur = '#8a93a3', kind: BeastKind = 'dog') {
    const g = this.g;
    const u = this.S;
    const b = this.project(w.x, w.y, 0);
    softShadow(g, b.x, b.y, u * 0.5 * scale, u * 0.2 * scale, 0.55);
    const h = u * 0.5 * scale;
    beast(g, b.x, b.y, h, kind, fur, { face: w.face, walk: w.walk, stride: 0.9 });
    if (w.state === 'chase' || w.state === 'boss') glow(g, b.x + w.face * h * 0.95, b.y - h * 1.38, h * 0.3, '#ff4a2a', 0.9);
    if (w.state === 'chase') {
      const s = this.project(w.x, w.y, 1.6);
      this.label(s.x, s.y, '!', '#e0452f');
    }
  }

  // =========================================================================
  // Play modes (picked on the start screen)
  // =========================================================================

  setMode(m: Mode) {
    this.mode = m;
    this.applyMode();
    this.save();
    const tips: Record<Mode, string> = {
      night: 'Bring logs to the campfire before night! 🔥',
      lake: 'Buy Ice fishing in Upgrades, then fish at the lake 🎣',
      boss: 'A boss wolf will raid the camp. Get ready! 🐺',
      town: 'Bring logs to the house plots to build houses 🏠',
      pets: 'Buy a dog or a reindeer in Upgrades 🐶',
      outfits: 'Buy hats and coats in the Shop 🎩',
      chest: 'Open the chest in camp! 🎁',
      rebirth: `Earn ${REBIRTH_STEP} eeeddd, then Rebirth for stars 🌟`,
    };
    this.hooks.onToast(tips[m]);
    this.checkGoal();
  }

  private applyMode() {
    const m = this.mode;
    if (m === 'lake') this.trees = this.trees.filter((t) => Math.hypot(t.x - LAKE.x, t.y - LAKE.y) > LAKE.r + 1.3);
    if (m === 'town' && !this.houses.length) {
      this.houses = HOUSE_PLOTS.map((h, i) => ({ ...h, have: Math.min(h.need, this.houseSave[i] ?? 0), pending: 0 }));
    }
    if (m === 'pets') {
      if (this.lvl('dog')) this.spawnPet('dog');
      if (this.lvl('reindeer')) this.spawnPet('reindeer');
    }
    if (m === 'boss') for (let i = 0; i < this.lvl('guard'); i++) this.addGuard(i);
    if (m === 'lake') for (let i = 0; i < this.lvl('fisher'); i++) this.addFisher(i);
    if (m === 'chest' && Date.now() - this.lastChest >= CHEST_EVERY) {
      this.chest = { x: CHEST_SPOT.x, y: CHEST_SPOT.y, open: 0, done: false, fade: 0 };
    }
  }

  // --- Night and blizzards ------------------------------------------------------

  private nightDark() {
    if (this.mode !== 'night') return 0;
    const ph = this.clock % DAY_LEN;
    if (ph < 55) return 0;
    if (ph < 62) return ((ph - 55) / 7) * 0.8;
    if (ph < 93) return 0.8;
    return (1 - (ph - 93) / 7) * 0.8;
  }

  private get fireScale() {
    if (this.mode !== 'night') return 1;
    return this.fuel > 0 ? 0.35 + (0.65 * this.fuel) / 100 : 0;
  }

  private updateNight(dt: number) {
    if (this.mode !== 'night') return;
    const before = this.nightDark();
    this.clock += dt;
    const dark = this.nightDark();
    if (before === 0 && dark > 0) this.hooks.onToast('Night is coming! Keep the fire burning 🔥');
    if (before > 0 && dark === 0) this.hooks.onToast('Good morning! ☀️');
    const drain = (dark > 0.3 ? 1.5 : 0.45) * (this.lvl('firebox') ? 0.5 : 1);
    const was = this.fuel;
    this.fuel = Math.max(0, this.fuel - drain * dt);
    if (was > 0 && this.fuel === 0) {
      this.hooks.onToast('The fire went out! People are leaving 🥶');
      for (const c of this.customers) c.leaving = true;
    }
    if (was > 25 && this.fuel <= 25) this.hooks.onToast('The fire is getting low! Bring logs 🪵');
    // Smoke from a dead fire.
    if (this.fuel <= 0 && Math.random() < dt * 4) {
      this.particles.push({
        x: CAMPFIRE.x, y: CAMPFIRE.y, z: 0.3, vx: 0.1, vy: -0.1, vz: 0.8,
        life: 1.6, max: 1.6, color: '#9aa3b2', size: 0.09, gravity: -0.2,
      });
    }
  }

  private drawDarkness() {
    const dark = this.nightDark();
    if (dark <= 0) return;
    if (!this.darkCanvas) this.darkCanvas = document.createElement('canvas');
    const c = this.darkCanvas;
    if (c.width !== this.canvas.width || c.height !== this.canvas.height) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
    }
    const d = c.getContext('2d')!;
    d.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, this.w, this.h);
    d.fillStyle = `rgba(8,14,42,${dark})`;
    d.fillRect(0, 0, this.w, this.h);
    d.globalCompositeOperation = 'destination-out';
    const hole = (x: number, y: number, r: number) => {
      const gr = d.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(0.55, 'rgba(0,0,0,0.75)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = gr;
      d.beginPath();
      d.arc(x, y, r, 0, Math.PI * 2);
      d.fill();
    };
    const p = this.player;
    const ps = this.project(p.x, p.y, 0.6);
    hole(ps.x, ps.y, this.S * (2.4 + 1.6 * this.lvl('lantern')));
    if (this.fuel > 0) {
      const cf = this.project(CAMPFIRE.x, CAMPFIRE.y, 0.4);
      hole(cf.x, cf.y, this.S * (1.5 + (4.5 * this.fuel) / 100) * (1 + Math.sin(this.time * 9) * 0.03));
    }
    for (const w of this.workers) {
      const s = this.project(w.x, w.y, 0.6);
      hole(s.x, s.y, this.S * 1.3);
    }
    d.globalCompositeOperation = 'source-over';
    const g = this.g;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(c, 0, 0);
    g.restore();
  }

  // --- Frozen lake -------------------------------------------------------------

  private addFisher(i: number) {
    const hats = ['#2e9e8f', '#e0b12a', '#b85a6f'];
    this.fishers.push({
      x: (FISH_DROP.x0 + FISH_DROP.x1) / 2,
      y: (FISH_DROP.y0 + FISH_DROP.y1) / 2,
      face: -1, walk: 0, moving: false, path: [], state: 'toHole', hole: i % HOLES.length, fish: 0, t: 0,
      hat: hats[i % hats.length],
    });
  }

  private updateFishers(dt: number) {
    const cap = 4 + 2 * this.lvl('crew');
    for (const f of this.fishers) {
      f.moving = false;
      if (f.state === 'toHole') {
        if (!f.path.length) {
          const h = HOLES[f.hole];
          f.path = this.route(f, { x: h.x + 0.55, y: h.y + 0.25 });
        }
        if (this.walkPath(f, dt, 2.6)) {
          f.state = 'fish';
          f.t = 0;
        }
      } else if (f.state === 'fish') {
        const h = HOLES[f.hole];
        const sx = h.x - h.y - (f.x - f.y);
        if (Math.abs(sx) > 0.05) f.face = sx > 0 ? 1 : -1;
        f.t += dt * (1 + 0.6 * this.lvl('rod'));
        if (f.t >= 2.2) {
          f.t = 0;
          f.fish++;
          if (this.onScreen(h.x, h.y, 0)) {
            this.texts.push({ x: h.x, y: h.y, z: 1.4, t: 0, text: '+1 🐟' });
            sfx.pop();
          }
          for (let i = 0; i < 8; i++) {
            this.particles.push({
              x: h.x, y: h.y, z: 0.1,
              vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: 2 + Math.random() * 2,
              life: 0.6, max: 0.6, color: i % 2 ? '#7cc7f0' : '#ffffff', size: 0.06, gravity: 9,
            });
          }
          if (f.fish >= cap) {
            f.state = 'toCrate';
            f.path = [];
          }
        }
      } else if (f.state === 'toCrate') {
        if (!f.path.length) {
          f.path = this.route(f, {
            x: lerp(FISH_DROP.x0 + 0.3, FISH_DROP.x1 - 0.3, Math.random()),
            y: lerp(FISH_DROP.y0 + 0.3, FISH_DROP.y1 - 0.3, Math.random()),
          });
        }
        if (this.walkPath(f, dt, 2.6)) {
          f.state = 'sell';
          f.t = 0;
        }
      } else {
        f.t += dt;
        while (f.t >= 0.2 && f.fish > 0) {
          f.t -= 0.2;
          f.fish--;
          const amount = Math.round(FISH_PRICE * landPay(this.land) * this.starBoost);
          this.texts.push({ x: f.x, y: f.y, z: 1.9, t: 0, text: `+${amount}` });
          const s = this.project(f.x, f.y, 1.4);
          this.coins.push({ x: s.x, y: s.y, t: 0, dur: 0.55, onArrive: () => this.earn(amount, false) });
        }
        if (f.fish <= 0) f.state = 'toHole';
      }
    }
  }

  private drawFisher(f: Fisher) {
    const u = this.S;
    this.drawPerson(
      f.x,
      f.y,
      { face: f.face, walk: f.walk, moving: f.moving, coat: '#2e6f9e', skin: '#eebd94', hat: 'beanie', hatColor: f.hat },
      (bx, by) => {
        for (let i = 0; i < f.fish; i++) this.drawFish(bx - f.face * u * 0.3, by - u * 0.5 - i * u * 0.14, u * 0.24);
      },
      (bx, by) => {
        if (f.state !== 'fish') return;
        // Fishing rod with a line down to the hole.
        const g = this.g;
        const hx = bx;
        const hy = by;
        const tipX = hx + f.face * u * 0.55;
        const tipY = hy - u * 0.55;
        solid(g, tube([[hx, hy], [tipX, tipY]], [u * 0.07, u * 0.02]), fillOf(g, 'wood', hx, hy, 40, '#8a5a30'), u * 0.02);
        const h = this.project(HOLES[f.hole].x, HOLES[f.hole].y, 0);
        g.strokeStyle = 'rgba(255,255,255,0.8)';
        g.lineWidth = Math.max(1, u * 0.015);
        g.beginPath();
        g.moveTo(tipX, tipY);
        g.quadraticCurveTo(tipX, h.y - u * 0.2, h.x, h.y);
        g.stroke();
      },
    );
  }

  private updateLake(dt: number) {
    if (this.mode !== 'lake') return;
    if (this.lvl('lake')) {
      const hole = HOLES.find((h) => this.players.some((p) => Math.hypot(h.x - p.x, h.y - p.y) < 0.65));
      if (hole && this.fish < FISH_CAP) {
        this.fishT += dt * (1 + 0.6 * this.lvl('rod'));
        if (this.fishT >= 1.6) {
          this.fishT = 0;
          this.fish++;
          this.texts.push({ x: hole.x, y: hole.y, z: 1.4, t: 0, text: '+1 🐟' });
          sfx.pop();
          for (let i = 0; i < 10; i++) {
            this.particles.push({
              x: hole.x, y: hole.y, z: 0.1,
              vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: 2 + Math.random() * 2,
              life: 0.6, max: 0.6, color: i % 2 ? '#7cc7f0' : '#ffffff', size: 0.06, gravity: 9,
            });
          }
        }
      } else {
        this.fishT = 0;
      }
    }
    const p = this.anyIn(FISH_DROP);
    if (!p || this.fish <= 0) {
      this.fishSellT = 0;
      return;
    }
    this.fishSellT += dt;
    while (this.fishSellT >= 0.15 && this.fish > 0) {
      this.fishSellT -= 0.15;
      this.fish--;
      const amount = Math.round(FISH_PRICE * landPay(this.land) * this.starBoost);
      this.texts.push({ x: p.x, y: p.y, z: 1.9, t: 0, text: `+${amount}` });
      const s = this.project(p.x, p.y, 1.4);
      this.coins.push({ x: s.x, y: s.y, t: 0, dur: 0.55, onArrive: () => this.earn(amount, false) });
    }
  }

  // --- Boss wolf ---------------------------------------------------------------

  private addGuard(i: number) {
    const post = i === 0 ? { x: 0, y: -5.6 } : { x: -5.6, y: 0 };
    this.guards.push({ x: post.x, y: post.y, post, face: 1, walk: 0, moving: false, t: 0, swing: 0 });
  }

  private updateBoss(dt: number) {
    for (const p of this.players) p.fighting = false;
    // The guardian of the land comes when it's the last goal left, in every way to play.
    const guardian = goalAt(this.land, this.goal)?.stat === 'guardian';
    if (this.mode !== 'boss' && !guardian && !this.boss) return;
    const who = landAt(this.land).guardian;
    const wall = this.lvl('wall');
    if (!this.boss) {
      this.bossT = guardian ? Math.min(12, this.bossT) - dt : this.bossT - dt;
      if (this.bossT < 8 && !this.bossWarned) {
        this.bossWarned = true;
        this.hooks.onToast('Something BIG is coming… 🐺');
        sfx.howl();
      }
      if (this.bossT <= 0) {
        const gate = GATES[Math.floor(Math.random() * GATES.length)];
        const max = guardian ? guardianHp(this.land) : Math.max(4, 12 - 3 * wall) * landPay(this.land);
        this.boss = {
          x: gate.outer.x * 1.9,
          y: gate.outer.y * 1.9,
          face: 1,
          walk: 0,
          hp: max,
          max,
          path: [gate.outer, gate.inner, BOSS_TARGET],
          eatT: 0,
          hitCD: 0,
          flash: 0,
          guardian,
        };
        this.hooks.onToast(guardian ? `The ${who.name} is here! Go and stand next to it to fight!` : 'The BOSS WOLF is attacking! Fight it! 🐺');
        sfx.howl();
        this.shakeAmt = 0.4;
      }
      for (const gd of this.guards) this.moveGuard(gd, gd.post, dt);
      return;
    }
    const b = this.boss;
    b.flash = Math.max(0, b.flash - dt);
    b.hitCD -= dt;
    // Walk the path into camp.
    if (b.path.length) {
      const t = b.path[0];
      const dx = t.x - b.x;
      const dy = t.y - b.y;
      const d = Math.hypot(dx, dy);
      const step = 1.7 * (1 - 0.2 * wall) * dt;
      if (d <= step) {
        b.x = t.x;
        b.y = t.y;
        b.path.shift();
      } else {
        b.x += (dx / d) * step;
        b.y += (dy / d) * step;
        const sx = dx - dy;
        if (Math.abs(sx) > 0.02) b.face = sx > 0 ? 1 : -1;
        b.walk += dt * 6;
      }
    } else {
      // At the counter: eat the wood!
      b.face = 1;
      b.eatT += dt;
      if (b.eatT >= 0.8) {
        b.eatT = 0;
        if (this.pile > 0) {
          this.pile--;
          this.texts.push({ x: COUNTER.x0, y: 0, z: 1.6, t: 0, text: '-1 🪵' });
          if (Math.random() < 0.3) sfx.growl();
        }
      }
    }
    for (const p of this.players) {
      this.player = p;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < 1.6) {
        p.fighting = true;
        const sx = b.x - b.y - (p.x - p.y);
        if (!p.moving && Math.abs(sx) > 0.05) p.face = sx > 0 ? 1 : -1;
        p.hitT += dt;
        if (p.hitT >= 0.35 / this.starSpeed) {
          p.hitT = 0;
          p.swing = 1;
          this.hitBoss(1 + Math.floor(this.lvl('axe') / 2) + this.lvl('chainsaw') + 2 * this.lvl('laser'));
          if (!this.boss) return;
        }
      } else {
        p.hitT = 0;
      }
      // Bumping into it while it walks knocks logs off.
      if (b.path.length && d < 0.9 && b.hitCD <= 0 && p.stack > 0) {
        b.hitCD = 3;
        const lost = Math.ceil(p.stack / 2);
        p.stack -= lost;
        this.texts.push({ x: p.x, y: p.y, z: 2.2, t: 0, text: `-${lost} logs!` });
        this.shakeAmt = 0.4;
        sfx.growl();
      }
    }
    this.player = this.me;
    for (const gd of this.guards) {
      const near = Math.hypot(gd.post.x - b.x, gd.post.y - b.y) < 6 || inCamp(b.x, b.y);
      this.moveGuard(gd, near ? { x: b.x - 0.9, y: b.y + 0.3 } : gd.post, dt);
      gd.swing = Math.max(0, gd.swing - dt * 4);
      if (Math.hypot(gd.x - b.x, gd.y - b.y) < 1.4) {
        gd.t += dt;
        if (gd.t >= 0.7) {
          gd.t = 0;
          gd.swing = 1;
          this.hitBoss(1);
          if (!this.boss) return;
        }
      }
    }
  }

  private moveGuard(gd: Guard, target: { x: number; y: number }, dt: number) {
    const dx = target.x - gd.x;
    const dy = target.y - gd.y;
    const d = Math.hypot(dx, dy);
    gd.moving = d > 0.1;
    if (!gd.moving) return;
    const step = Math.min(d, 3.2 * dt);
    gd.x += (dx / d) * step;
    gd.y += (dy / d) * step;
    const sx = dx - dy;
    if (Math.abs(sx) > 0.02) gd.face = sx > 0 ? 1 : -1;
    gd.walk += dt * 12;
  }

  private hitBoss(n: number) {
    const b = this.boss;
    if (!b) return;
    b.hp -= n;
    b.flash = 0.12;
    this.shakeAmt = Math.max(this.shakeAmt, 0.12);
    sfx.chop();
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: b.x, y: b.y, z: 1,
        vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 3, vz: 2 + Math.random() * 2,
        life: 0.5, max: 0.5, color: '#6f7787', size: 0.07, gravity: 8,
      });
    }
    if (b.hp > 0) return;
    // Beaten!
    this.boss = null;
    this.bossT = 70 + Math.random() * 25;
    this.bossWarned = false;
    this.shakeAmt = 0.5;
    const prize = 10 * Math.round((b.guardian ? 40 : 15) * landPay(this.land));
    this.hooks.onToast(`You beat the ${b.guardian ? landAt(this.land).guardian.name : 'Boss Wolf'}! +${prize} eeeddd 🏆`);
    gameFinished('win');
    sfx.upgrade();
    this.bump('escapes');
    const s = this.project(b.x, b.y, 1.5);
    for (let i = 0; i < 10; i++) {
      this.coins.push({ x: s.x + (Math.random() - 0.5) * 80, y: s.y + (Math.random() - 0.5) * 40, t: -i * 0.05, dur: 0.7, onArrive: () => this.earn(prize / 10, false) });
    }
    if (b.guardian) this.bump('guardian');
  }

  // --- Build the town ----------------------------------------------------------

  private houseBuilt(h: House) {
    const cx = (h.x0 + h.x1) / 2;
    const cy = (h.y0 + h.y1) / 2;
    this.hooks.onToast('House built! More townspeople will come 🏠');
    sfx.upgrade();
    this.shakeAmt = 0.3;
    this.texts.push({ x: cx, y: cy, z: 2.4, t: 0, text: 'New house!' });
    for (let i = 0; i < 24; i++) {
      this.particles.push({
        x: cx, y: cy, z: 1,
        vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, vz: 3 + Math.random() * 3,
        life: 1, max: 1, color: ['#ffd23a', '#ffffff', '#ff7a1a', '#3fbf7f'][i % 4], size: 0.07, gravity: 9,
      });
    }
    // Keep everyone out of the new walls.
    for (const p of this.players) this.collide(p);
  }

  /** Every house is the same, so it is painted once and stamped. */
  private drawHouse(h: House) {
    this.stampAt('house', (h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2, 5.4, 3.6, () => this.paintHouse(h));
    // Chimney smoke.
    if (Math.random() < 0.05) {
      this.particles.push({
        x: h.x1 - 0.6, y: h.y0 + 0.65, z: 2, vx: 0.15, vy: -0.1, vz: 0.6,
        life: 2, max: 2, color: '#d7dde6', size: 0.08, gravity: -0.1,
      });
    }
  }

  private paintHouse(h: House) {
    const P = (x: number, y: number, z: number) => this.project(x, y, z);
    const x0 = h.x0 + 0.2;
    const y0 = h.y0 + 0.2;
    const x1 = h.x1 - 0.2;
    const y1 = h.y1 - 0.2;
    const wall = 1.05;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    this.shadow(cx + 0.3, cy + 0.3, 1.3, 0.14);
    this.box(x0, y0, 0, x1, y1, wall, '#9a6a3e', '#b07c4a', '#7a5230');
    // Round logs, one on another, crossing at the corners.
    const g = this.g;
    for (let i = 0; i < 6; i++) {
      const z = wall * ((i + 0.5) / 6);
      const w = (wall / 6) * this.S * 1.02;
      const a = P(x0 - 0.06, y1, z);
      const b = P(x1, y1, z);
      const c = P(x1, y0 - 0.06, z);
      solid(g, tube([[b.x, b.y], [c.x, c.y]], [w, w]), fillOf(g, 'bark', b.x, b.y, 70, '#8a6240'), w * 0.4, 0.12);
      solid(g, tube([[a.x, a.y], [b.x, b.y]], [w, w]), fillOf(g, 'bark', b.x, b.y, 70, '#b07e50'), w * 0.4, 0.16);
      this.logEnd(b.x, b.y, w * 0.45);
    }
    // Door and a window with a lamp behind it.
    this.poly([P(cx - 0.26, y1, 0), P(cx + 0.26, y1, 0), P(cx + 0.26, y1, 0.72), P(cx - 0.26, y1, 0.72)], '#3a2414');
    this.poly([P(cx - 0.21, y1, 0), P(cx + 0.21, y1, 0), P(cx + 0.21, y1, 0.67), P(cx - 0.21, y1, 0.67)], this.face('left', 'wood', '#7a3a28', 0.8));
    this.poly([P(x1, cy - 0.3, 0.35), P(x1, cy + 0.3, 0.35), P(x1, cy + 0.3, 0.85), P(x1, cy - 0.3, 0.85)], '#4a3020');
    this.poly([P(x1, cy - 0.24, 0.4), P(x1, cy + 0.24, 0.4), P(x1, cy + 0.24, 0.8), P(x1, cy - 0.24, 0.8)], '#ffce7a');
    this.poly([P(x1, cy - 0.02, 0.4), P(x1, cy + 0.02, 0.4), P(x1, cy + 0.02, 0.8), P(x1, cy - 0.02, 0.8)], '#4a3020');
    const lamp = P(x1, cy, 0.6);
    glow(g, lamp.x, lamp.y, this.S * 0.7, '#ffb85a', 0.6);
    // Roof, deep in snow.
    const apex = P(cx, cy, wall + 1.0);
    const r = 0.18;
    this.poly([P(x0 - r, y0 - r, wall), P(x1 + r, y0 - r, wall), apex], '#e8eef4');
    this.poly([P(x0 - r, y1 + r, wall), P(x0 - r, y0 - r, wall), apex], '#e8eef4');
    const eave = (a: V3, b: V3, ma: Material, col: string) => {
      const pa = P(a.x, a.y, wall);
      const pb = P(b.x, b.y, wall);
      this.poly([pa, pb, apex], fillOf(g, ma, apex.x, apex.y, this.S * 2, col));
      solid(g, tube([[pa.x, pa.y], [(pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + this.S * 0.04], [pb.x, pb.y]], [this.S * 0.12, this.S * 0.16, this.S * 0.12]), '#eef4fa', this.S * 0.05, 0.1);
      for (let i = 1; i < 8; i++) {
        const k = i / 8;
        const px = pa.x + (pb.x - pa.x) * k;
        const py = pa.y + (pb.y - pa.y) * k;
        solid(g, tube([[px, py], [px, py + this.S * (0.12 + ((i * 7) % 5) * 0.04)]], [this.S * 0.04, 0.6]), 'rgba(214,236,250,0.9)', 1, 0.5);
      }
    };
    eave({ x: x1 + r, y: y0 - r, z: 0 }, { x: x1 + r, y: y1 + r, z: 0 }, 'snow', '#a9bccf');
    eave({ x: x0 - r, y: y1 + r, z: 0 }, { x: x1 + r, y: y1 + r, z: 0 }, 'snow', '#f2f7fc');
    this.box(x1 - 0.55, y0 + 0.3, wall + 0.2, x1 - 0.25, y0 + 0.6, wall + 0.95, '#e8eef4', '#9a5a44', '#6a3a2c', 'brick');
  }

  // --- Pets ---------------------------------------------------------------------

  private spawnPet(kind: 'dog' | 'reindeer') {
    if (this.pets.some((p) => p.kind === kind)) return;
    this.pets.push({ kind, x: this.player.x - 0.8, y: this.player.y + 0.6, face: 1, walk: 0, moving: false, barkT: 0 });
  }

  private updatePets(dt: number) {
    const p = this.player;
    this.pets.forEach((pet, i) => {
      const keep = pet.kind === 'dog' ? 0.9 : 1.5 + i * 0.2;
      const dx = p.x - pet.x;
      const dy = p.y - pet.y;
      const d = Math.hypot(dx, dy);
      pet.moving = d > keep;
      if (pet.moving) {
        const step = Math.min(d - keep, Math.max(2.5, (d - keep) * 4) * dt);
        pet.x += (dx / d) * step;
        pet.y += (dy / d) * step;
        const sx = dx - dy;
        if (Math.abs(sx) > 0.02) pet.face = sx > 0 ? 1 : -1;
        pet.walk += dt * 14;
      }
      pet.barkT = Math.max(0, pet.barkT - dt);
      // The dog chases wolves off.
      const w = this.wolf;
      if (pet.kind === 'dog' && w && w.state !== 'flee' && Math.hypot(w.x - pet.x, w.y - pet.y) < 6) {
        w.state = 'flee';
        w.t = 0;
        if (pet.barkT <= 0) {
          pet.barkT = 2;
          this.texts.push({ x: pet.x, y: pet.y, z: 1.2, t: 0, text: 'Woof! Woof!' });
          sfx.bark();
        }
      }
    });
  }

  private drawPet(pet: Pet) {
    const g = this.g;
    const u = this.S;
    const big = pet.kind === 'reindeer';
    const sc = big ? 1.5 : 0.9;
    const fur = big ? '#9a6a3f' : '#c48a4f';
    const b = this.project(pet.x, pet.y, 0);
    softShadow(g, b.x, b.y, u * 0.42 * sc, u * 0.17 * sc, 0.5);
    const h = u * 0.5 * sc;
    beast(g, b.x, b.y, h, big ? 'horse' : 'dog', fur, { face: pet.face, walk: pet.walk, stride: pet.moving ? 0.8 : 0, patch: big ? undefined : '#f1e6d2' });
    g.save();
    g.translate(b.x, b.y);
    g.scale(pet.face, 1);
    if (big) {
      // Antlers, and saddle bags of logs when you are carrying a lot.
      for (const o of [0, 0.1]) {
        const x = h * (0.86 + o);
        const horn = o ? '#d9c39a' : '#a8926a';
        solid(g, tube([[x, -h * 1.62], [x - h * 0.16, -h * 1.9], [x - h * 0.05, -h * 2.2]], [h * 0.07, h * 0.05, 1]), horn, h * 0.02);
        solid(g, tube([[x - h * 0.13, -h * 1.84], [x + h * 0.12, -h * 2]], [h * 0.05, 1]), horn, h * 0.02);
        solid(g, tube([[x - h * 0.14, -h * 1.96], [x - h * 0.32, -h * 2.12]], [h * 0.05, 1]), horn, h * 0.02);
      }
      if (this.player.stack > this.capacity - 10) {
        this.logScreen(-h * 0.05, -h * 1.12, u * 0.62, u * 0.18, 0);
        this.logScreen(-h * 0.05, -h * 1.32, u * 0.62, u * 0.18, 0);
      }
    } else solid(g, tube([[h * 0.6, -h * 1.22], [h * 0.82, -h * 0.98]], [h * 0.09, h * 0.09]), '#b8282a', h * 0.03, 0.2);
    g.restore();
  }

  // --- Outfits ------------------------------------------------------------------

  outfitList() {
    return OUTFITS.map((o) => ({
      id: o.id,
      kind: o.kind,
      name: o.name,
      price: o.price,
      icon: o.icon,
      color: o.color,
      owned: this.owned.has(o.id),
      worn: this.hat === o.id || this.coat === o.id,
    }));
  }

  /** Wear an outfit, buying it first if needed. Returns false if you can't afford it. */
  useOutfit(id: OutfitId): boolean {
    const o = OUTFITS.find((x) => x.id === id);
    if (!o) return false;
    if (!this.owned.has(id)) {
      if (this.money < o.price) return false;
      this.money -= o.price;
      this.owned.add(id);
      this.hooks.onMoney(this.money, true);
      sfx.upgrade();
      this.stats.upgrades++;
      this.checkGoal();
    }
    if (o.kind === 'hat') this.hat = id;
    else this.coat = id;
    this.save();
    return true;
  }

  // --- Daily chest --------------------------------------------------------------

  private updateChest(dt: number) {
    if (this.mode !== 'chest') return;
    if (!this.chest) {
      if (Date.now() - this.lastChest >= CHEST_EVERY) {
        this.chest = { x: CHEST_SPOT.x, y: CHEST_SPOT.y, open: 0, done: false, fade: 0 };
        this.hooks.onToast('A new chest is waiting in camp! 🎁');
      }
      return;
    }
    const c = this.chest;
    if (!c.done && c.open === 0 && this.players.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1.0)) c.open = 0.001;
    if (c.open > 0 && !c.done) {
      c.open = Math.min(1, c.open + dt * 1.6);
      if (c.open >= 1) {
        c.done = true;
        this.chestReward();
      }
    }
    if (c.done) {
      c.fade += dt;
      if (c.fade > 3) this.chest = null;
    }
  }

  private chestReward() {
    const c = this.chest!;
    const now = Date.now();
    this.streak = now - this.lastChest < 48 * 60 * 60 * 1000 ? this.streak + 1 : 1;
    this.lastChest = now;
    this.shakeAmt = 0.35;
    sfx.upgrade();
    for (let i = 0; i < 30; i++) {
      this.particles.push({
        x: c.x, y: c.y, z: 0.6,
        vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, vz: 3 + Math.random() * 3,
        life: 1.2, max: 1.2, color: ['#ffd23a', '#ffffff', '#ff7a1a', '#7cc7f0'][i % 4], size: 0.07, gravity: 8,
      });
    }
    const coins = (total: number) => {
      const s = this.project(c.x, c.y, 0.8);
      const n = 10;
      for (let i = 0; i < n; i++) {
        const amount = Math.floor(total / n) + (i === 0 ? total % n : 0);
        this.coins.push({ x: s.x + (Math.random() - 0.5) * 70, y: s.y + (Math.random() - 0.5) * 40, t: -i * 0.05, dur: 0.7, onArrive: () => this.earn(amount, false) });
      }
    };
    const roll = Math.random();
    const streakText = this.streak > 1 ? ` (${this.streak} in a row!)` : '';
    if (roll < 0.45) {
      const amount = 100 + Math.floor(Math.random() * 3) * 100 + (this.streak - 1) * 50;
      coins(amount);
      this.hooks.onToast(`🎁 Chest: +${amount} eeeddd${streakText}`);
    } else if (roll < 0.65) {
      const options = this.upgrades.filter((u) => this.available(u));
      const u = options[Math.floor(Math.random() * options.length)];
      if (u) {
        this.completeUpgrade(u);
        this.hooks.onToast(`🎁 Chest: free ${u.name}!${streakText}`);
      } else {
        coins(300);
        this.hooks.onToast(`🎁 Chest: +300 eeeddd${streakText}`);
      }
    } else if (roll < 0.85) {
      const trees = this.trees.filter((t) => !t.stump && t.grow >= 1 && Math.max(Math.abs(t.x), Math.abs(t.y)) < 15);
      for (let i = 0; i < 3 && trees.length; i++) trees.splice(Math.floor(Math.random() * trees.length), 1)[0].golden = true;
      this.hooks.onToast(`🎁 Chest: 3 golden trees! ✨${streakText}`);
    } else {
      coins(500);
      this.hooks.onToast(`🎁 JACKPOT! +500 eeeddd${streakText}`);
    }
    this.save();
  }

  private drawChest() {
    const c = this.chest;
    if (!c) return;
    const g = this.g;
    const a = c.done ? Math.max(0, 1 - Math.max(0, c.fade - 2)) : 1;
    g.save();
    g.globalAlpha = a;
    const x0 = c.x - 0.45;
    const x1 = c.x + 0.45;
    const y0 = c.y - 0.32;
    const y1 = c.y + 0.32;
    this.shadow(c.x + 0.1, c.y + 0.1, 0.6, 0.18);
    this.box(x0, y0, 0, x1, y1, 0.45, '#5a3a1e', '#9a6432', '#74481f');
    this.box(x0, y1 - 0.02, 0.18, x1, y1, 0.27, '#f0c84a', '#d0a030', '#a87a1c', 'metal');
    if (c.open > 0) {
      // Lid swung up at the back, with light pouring out.
      const s = this.project(c.x, c.y, 0.5);
      const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, this.S * 1.2 * c.open);
      gr.addColorStop(0, 'rgba(255,230,120,0.9)');
      gr.addColorStop(1, 'rgba(255,230,120,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(s.x, s.y, this.S * 1.2 * c.open, 0, Math.PI * 2);
      g.fill();
      this.box(x0, y0 - 0.1, 0.45, x1, y0, 0.45 + 0.55 * c.open, '#c98a4f', '#a46a35', '#8a5428');
    } else {
      this.box(x0, y0, 0.45, x1, y1, 0.62, '#c98a4f', '#a46a35', '#8a5428');
      const s = this.project(c.x, c.y + 0.32, 0.45);
      this.ellipse(s.x, s.y, this.S * 0.07, this.S * 0.07, '#ffd23a');
    }
    g.restore();
  }

  // --- Rebirth ------------------------------------------------------------------

  rebirthInfo() {
    return { stars: this.stars, gain: Math.floor(this.stats.earned / REBIRTH_STEP), earned: this.stats.earned, step: REBIRTH_STEP };
  }

  /** Start over but keep (and add) stars. The page reloads afterwards. */
  rebirth(): boolean {
    const gain = Math.floor(this.stats.earned / REBIRTH_STEP);
    if (gain < 1) return false;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ mode: 'rebirth', stars: this.stars + gain }));
    } catch {
      return false;
    }
    this.saveBlocked = true;
    return true;
  }

  // --- Mode drawing hooks -------------------------------------------------------

  private modeGround() {
    const g = this.g;
    if (this.mode === 'night') {
      this.zoneOutline(FIRE_DROP, 'rgba(255,140,40,0.15)', '#ff9a3c');
    }
    if (this.mode === 'lake') {
      if (this.onScreen(LAKE.x, LAKE.y, 6)) {
        const c = this.project(LAKE.x, LAKE.y, 0);
        const rx = LAKE.r * 1.22 * this.S;
        const ry = LAKE.r * 0.71 * this.S;
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          puff(g, c.x + Math.cos(a) * rx * 1.03, c.y + Math.sin(a) * ry * 1.03, this.S * 0.5, i % 2 ? '#ffffff' : '#dbe7f2', 0.75);
        }
        this.ellipse(c.x, c.y, rx, ry, this.ground('ice', '#a9cfe4', 3.4));
        g.save();
        g.clip();
        const deep = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, rx);
        deep.addColorStop(0, 'rgba(10,50,84,0.5)');
        deep.addColorStop(0.7, 'rgba(30,90,130,0.16)');
        deep.addColorStop(1, 'rgba(255,255,255,0.45)');
        g.fillStyle = deep;
        g.fillRect(c.x - rx, c.y - ry, rx * 2, ry * 2);
        // cracks running through the ice
        for (let i = 0; i < 7; i++) {
          let px = c.x + Math.cos(i * 2.4) * rx * 0.2;
          let py = c.y + Math.sin(i * 2.4) * ry * 0.2;
          g.beginPath();
          g.moveTo(px, py);
          for (let k = 0; k < 6; k++) {
            px += Math.cos(i * 0.9 + Math.sin(i * 7 + k * 3) * 0.6) * rx * 0.16;
            py += Math.sin(i * 0.9 + Math.sin(i * 7 + k * 3) * 0.6) * ry * 0.16;
            g.lineTo(px, py);
          }
          g.strokeStyle = 'rgba(240,250,255,0.6)';
          g.lineWidth = Math.max(0.8, this.S * 0.025);
          g.stroke();
        }
        g.restore();
        if (this.lvl('lake')) {
          for (const h of HOLES) {
            const s = this.project(h.x, h.y, 0);
            this.ellipse(s.x, s.y, this.S * 0.44, this.S * 0.27, '#eef6fc');
            this.ellipse(s.x, s.y, this.S * 0.35, this.S * 0.2, '#6f9db4');
            this.ellipse(s.x, s.y + this.S * 0.03, this.S * 0.33, this.S * 0.165, '#0b2436');
            const bob = Math.sin(this.time * 3 + h.x) * this.S * 0.03;
            this.ellipse(s.x + this.S * 0.08, s.y + bob, this.S * 0.05, this.S * 0.05, '#e0452f');
          }
        }
      }
      this.zoneOutline(FISH_DROP, 'rgba(80,170,230,0.15)', '#7cc7f0');
      const fc = this.project((FISH_DROP.x0 + FISH_DROP.x1) / 2, (FISH_DROP.y0 + FISH_DROP.y1) / 2, 0);
      this.drawFish(fc.x, fc.y, this.S * 0.6);
    }
    for (const h of this.houses) {
      if (h.have >= h.need) continue;
      this.zoneOutline(h, 'rgba(160,96,47,0.12)', '#e2a86c');
    }
    if (this.mode === 'chest' && !this.chest) {
      this.zoneOutline({ x0: CHEST_SPOT.x - 0.6, y0: CHEST_SPOT.y - 0.5, x1: CHEST_SPOT.x + 0.6, y1: CHEST_SPOT.y + 0.5 }, 'rgba(255,210,58,0.08)', 'rgba(255,210,58,0.6)');
    }
  }

  private modeDrawables(items: { key: number; draw: () => void }[]) {
    for (const h of this.houses) {
      const key = (h.x0 + h.x1 + h.y0 + h.y1) / 2;
      if (h.have >= h.need) items.push({ key, draw: () => this.drawHouse(h) });
      else if (h.have > 0) {
        items.push({
          key,
          draw: () => {
            const n = Math.min(12, Math.ceil((h.have / h.need) * 12));
            const cx = (h.x0 + h.x1) / 2;
            const cy = (h.y0 + h.y1) / 2;
            for (let i = 0; i < n; i++) this.logWorld(cx - 0.3 + (i % 3) * 0.3, cy, 0.11 + Math.floor(i / 3) * 0.19, 'y', 0.7);
          },
        });
      }
    }
    const b = this.boss;
    if (b && this.onScreen(b.x, b.y)) {
      items.push({ key: b.x + b.y, draw: () => {
        const who = b.guardian ? landAt(this.land).guardian : landAt(0).guardian;
        this.drawWolf({ ...b, state: 'boss' }, 3.2, b.flash > 0 ? '#ffffff' : who.color, who.kind);
      } });
    }
    for (const gd of this.guards) {
      if (!this.onScreen(gd.x, gd.y)) continue;
      items.push({
        key: gd.x + gd.y + 0.01,
        draw: () =>
          this.drawPerson(
            gd.x,
            gd.y,
            { face: gd.face, walk: gd.walk, moving: gd.moving, coat: '#56607a', skin: '#eebd94', hat: 'beanie', hatColor: '#9aa3b2', hatStyle: 'viking' },
            undefined,
            (bx, by) => {
              // Spear.
              const g = this.g;
              const u = this.S;
              g.save();
              g.translate(bx, by);
              g.rotate(gd.face * (0.2 + gd.swing * 0.8));
              solid(g, tube([[0, u * 0.25], [0, -u * 0.85]], [u * 0.06, u * 0.05]), '#7b4a24', u * 0.02);
              solid(g, new Path2D(`M0 ${-u * 1.08} L${u * 0.08} ${-u * 0.84} L0 ${-u * 0.76} L${-u * 0.08} ${-u * 0.84} Z`), '#aab3bc', u * 0.03, 0.4);
              g.restore();
            },
          ),
      });
    }
    for (const f of this.fishers) {
      if (this.onScreen(f.x, f.y)) items.push({ key: f.x + f.y + 0.012, draw: () => this.drawFisher(f) });
    }
    for (const pet of this.pets) {
      if (this.onScreen(pet.x, pet.y)) items.push({ key: pet.x + pet.y + 0.01, draw: () => this.drawPet(pet) });
    }
    const c = this.chest;
    if (c) items.push({ key: c.x + c.y, draw: () => this.drawChest() });
  }

  private modeOverlays() {
    const g = this.g;
    const u = this.S;
    const small = (x: number, y: number, text: string) => {
      const fs = Math.max(11, u * 0.28);
      g.font = `${fs}px 'Lilita One', system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = fs * 0.25;
      g.strokeStyle = 'rgba(43,47,58,0.85)';
      const cut = text.indexOf(' ');
      if (cut > 0 && hasIcon(text.slice(0, cut))) {
        const rest = text.slice(cut + 1);
        const w = g.measureText(rest).width;
        icon(g, text.slice(0, cut), x - w / 2 - fs * 0.35, y, fs * 1.25);
        text = rest;
        x += fs * 0.65;
      }
      g.strokeText(text, x, y);
      g.fillStyle = '#ffffff';
      g.fillText(text, x, y);
    };
    if (this.mode === 'night') {
      // Fire meter over the campfire.
      const s = this.project(CAMPFIRE.x, CAMPFIRE.y, 1.6);
      const w = u * 1.4;
      const h = u * 0.18;
      this.roundRect(s.x - w / 2 - 2, s.y - h / 2 - 2, w + 4, h + 4, h, 'rgba(43,47,58,0.8)');
      const f = this.fuel / 100;
      if (f > 0) this.roundRect(s.x - w / 2, s.y - h / 2, w * f, h, h / 2, f < 0.25 ? '#e0452f' : '#ff9a3c');
      small(s.x, s.y - u * 0.35, this.fuel <= 0 ? 'Fire out! Bring logs' : '🔥 Campfire');
      const fd = this.project((FIRE_DROP.x0 + FIRE_DROP.x1) / 2, (FIRE_DROP.y0 + FIRE_DROP.y1) / 2, 0.2);
      small(fd.x, fd.y, 'Feed the fire');
    }
    if (this.mode === 'lake') {
      const s = this.project(LAKE.x, LAKE.y, 0.6);
      if (this.onScreen(LAKE.x, LAKE.y, 6)) small(s.x, s.y - u * 0.8, this.lvl('lake') ? '🎣 Stand on a hole to fish' : '🔒 Ice fishing: buy it in Upgrades');
      const fc = this.project((FISH_DROP.x0 + FISH_DROP.x1) / 2, (FISH_DROP.y0 + FISH_DROP.y1) / 2, 0.9);
      small(fc.x, fc.y, `Sell fish: ${Math.round(FISH_PRICE * landPay(this.land) * this.starBoost)} each`);
      if (this.fishT > 0) {
        const p = this.project(this.player.x, this.player.y, 2.2);
        g.beginPath();
        g.arc(p.x, p.y, u * 0.25, -Math.PI / 2, -Math.PI / 2 + (this.fishT / 1.6) * Math.PI * 2);
        g.strokeStyle = '#7cc7f0';
        g.lineWidth = u * 0.08;
        g.stroke();
      }
      if (this.fish >= FISH_CAP) {
        const p = this.project(this.player.x, this.player.y, 2.4);
        this.label(p.x + u * 0.4, p.y, 'Fish full!', '#2e6f9e');
      }
    }
    for (const h of this.houses) {
      if (h.have >= h.need) continue;
      const s = this.project((h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2, 1.1);
      small(s.x, s.y, `🏠 House ${h.have}/${h.need} logs`);
    }
    const b = this.boss;
    if (b) {
      const s = this.project(b.x, b.y, 2.9);
      const w = u * 1.8;
      const h = u * 0.2;
      this.roundRect(s.x - w / 2 - 2, s.y - h / 2 - 2, w + 4, h + 4, h, 'rgba(43,47,58,0.85)');
      this.roundRect(s.x - w / 2, s.y - h / 2, (w * Math.max(0, b.hp)) / b.max, h, h / 2, '#e0452f');
      small(s.x, s.y - u * 0.35, b.guardian ? landAt(this.land).guardian.name : 'BOSS WOLF');
    }
    if (this.mode === 'chest' && !this.chest) {
      const left = Math.max(0, CHEST_EVERY - (Date.now() - this.lastChest));
      const m = Math.floor(left / 60000);
      const sec = Math.floor((left % 60000) / 1000);
      const s = this.project(CHEST_SPOT.x, CHEST_SPOT.y, 0.4);
      small(s.x, s.y, `🎁 Next chest in ${m}:${String(sec).padStart(2, '0')}`);
    }
  }

  private updateTrees(dt: number) {
    for (const t of this.trees) {
      if (t.shake > 0) t.shake = Math.max(0, t.shake - dt);
      if (t.stump) {
        t.regrow -= dt;
        if (t.regrow <= 0 && this.players.every((p) => Math.hypot(p.x - t.x, p.y - t.y) > 1)) {
          t.stump = false;
          t.hp = landHits(this.land);
          t.grow = 0;
        }
      } else if (t.grow < 1) {
        t.grow = Math.min(1, t.grow + dt * 0.8);
      }
    }
  }

  private updateEffects(dt: number) {
    for (const f of this.flyers) {
      if (f.delay > 0) {
        f.delay -= dt;
        continue;
      }
      f.t += dt / f.dur;
      if (f.t >= 1) f.onArrive();
    }
    this.flyers = this.flyers.filter((f) => f.t < 1);

    for (const c of this.coins) {
      c.t += dt / c.dur;
      if (c.t >= 1) c.onArrive();
    }
    this.coins = this.coins.filter((c) => c.t < 1);

    for (const q of this.particles) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      q.vz -= q.gravity * dt;
      if (q.z < 0) {
        q.z = 0;
        q.vx *= 0.5;
        q.vy *= 0.5;
        q.vz = 0;
      }
    }
    this.particles = this.particles.filter((q) => q.life > 0);

    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter((t) => t.t < 1);

    for (const f of this.footprints) f.age += dt;
    this.footprints = this.footprints.filter((f) => f.age < 9);

    // Embers from the campfire.
    if (Math.random() < dt * 6) {
      this.particles.push({
        x: CAMPFIRE.x + (Math.random() - 0.5) * 0.3,
        y: CAMPFIRE.y + (Math.random() - 0.5) * 0.3,
        z: 0.5,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        vz: 1 + Math.random(),
        life: 1.1,
        max: 1.1,
        color: '#ffb340',
        size: 0.05,
        gravity: -0.3,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Rendering helpers
  // -------------------------------------------------------------------------

  private project(x: number, y: number, z: number) {
    const S = this.S;
    return {
      x: (x - y - (this.camX - this.camY)) * ISO_X * S + this.w / 2,
      y: (x + y - (this.camX + this.camY)) * ISO_Y * S - z * S + this.h * 0.56,
    };
  }

  private onScreen(x: number, y: number, margin = 3) {
    const s = this.project(x, y, 0);
    const m = margin * this.S;
    return s.x > -m && s.x < this.w + m && s.y > -m && s.y < this.h + m * 1.5;
  }

  /**
   * A material laid flat on the ground, or up against one of the two walls you can see, stuck to the
   * world so it moves with it. One tile covers `size` world units.
   */
  private face(side: 'ground' | 'left' | 'right', kind: Material, color?: string, size = 1.6): CanvasPattern {
    const p = fillOf(this.g, kind, 0, 0, 100, color);
    const o = this.project(0, 0, 0);
    const k = (size * this.S) / 256;
    p.setTransform(
      new DOMMatrix(
        side === 'ground'
          ? [ISO_X * k, ISO_Y * k, -ISO_X * k, ISO_Y * k, o.x, o.y]
          : side === 'left'
            ? [ISO_X * k, ISO_Y * k, 0, k, o.x, o.y]
            : [ISO_X * k, -ISO_Y * k, 0, k, o.x, o.y],
      ),
    );
    return p;
  }

  private ground(kind: Material, color?: string, size = 3) {
    return this.face('ground', kind, color, size);
  }

  private poly(pts: { x: number; y: number }[], fill: string | CanvasPattern) {
    const g = this.g;
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  private box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top: string, left: string, right: string, kind: Material = 'wood') {
    const P = (x: number, y: number, z: number) => this.project(x, y, z);
    this.poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], this.face('left', kind, left));
    this.poly([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], this.face('right', kind, right));
    this.poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], this.face('ground', kind, top));
    // Worn, sunlit edges.
    const g = this.g;
    g.strokeStyle = 'rgba(255,244,222,0.4)';
    g.lineWidth = Math.max(0.7, this.S * 0.022);
    g.beginPath();
    for (const [i, q] of [P(x0, y1, z1), P(x1, y1, z1), P(x1, y0, z1)].entries()) i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y);
    g.stroke();
  }

  private ellipse(cx: number, cy: number, rx: number, ry: number, fill: string | CanvasPattern) {
    const g = this.g;
    g.beginPath();
    g.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  }

  private shadow(x: number, y: number, r: number, alpha = 0.18) {
    const s = this.project(x, y, 0);
    softShadow(this.g, s.x, s.y, r * 1.7 * this.S, r * 1.0 * this.S, alpha * 2.6);
  }

  /** Vertical cylinder; rings on top for cut logs. */
  private cylinder(x: number, y: number, z: number, r: number, h: number, side: string, sideDark: string, top: string, ring?: string) {
    const g = this.g;
    const b = this.project(x, y, z);
    const t = this.project(x, y, z + h);
    const rx = r * 1.22 * this.S;
    const ry = r * 0.71 * this.S;
    g.beginPath();
    g.moveTo(t.x - rx, t.y);
    g.lineTo(b.x - rx, b.y);
    g.ellipse(b.x, b.y, rx, ry, 0, Math.PI, 0, true);
    g.lineTo(t.x + rx, t.y);
    g.closePath();
    g.fillStyle = fillOf(g, 'bark', b.x, b.y, this.S * 1.4, side);
    g.fill();
    const round = g.createLinearGradient(b.x - rx, 0, b.x + rx, 0);
    round.addColorStop(0, 'rgba(0,0,0,0.3)');
    round.addColorStop(0.28, 'rgba(255,240,214,0.22)');
    round.addColorStop(0.6, 'rgba(0,0,0,0.12)');
    round.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = round;
    g.fill();
    this.ellipse(t.x, t.y, rx, ry, sideDark);
    this.ellipse(t.x, t.y, rx * 0.88, ry * 0.88, fillOf(g, 'wood', t.x, t.y, this.S, top));
    if (ring) {
      g.beginPath();
      g.ellipse(t.x, t.y, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
      g.strokeStyle = ring;
      g.lineWidth = Math.max(1, this.S * 0.025);
      g.stroke();
    }
  }

  /** A log lying in the world along x or y. */
  private logWorld(x: number, y: number, z: number, axis: 'x' | 'y', len = 0.76) {
    const g = this.g;
    const hl = len / 2;
    const a = axis === 'x' ? this.project(x - hl, y, z) : this.project(x, y - hl, z);
    const b = axis === 'x' ? this.project(x + hl, y, z) : this.project(x, y + hl, z);
    const th = 0.21 * this.S;
    this.stamp(a.x, a.y, b.x, b.y, th);
  }

  private logPics = new Map<number, HTMLCanvasElement>();
  /** Lays a painted log from a to b, sawn end toward b. */
  private stamp(ax: number, ay: number, bx: number, by: number, th: number) {
    const g = this.g;
    const len = Math.hypot(bx - ax, by - ay);
    const ratio = Math.max(1, Math.round((len / th) * 4) / 4);
    let c = this.logPics.get(ratio);
    if (!c) {
      const T = 44;
      const L = ratio * T;
      c = document.createElement('canvas');
      c.width = Math.ceil(L + T * 1.2);
      c.height = Math.ceil(T * 1.2);
      const q = c.getContext('2d')!;
      q.translate(T * 0.6, T * 0.6);
      solid(q, tube([[0, 0], [L, 0]], [T, T]), fillOf(q, 'bark', 0, 0, 90, '#9a6a44'), T * 0.42, 0.14);
      // furrows, knots, and a little snow on top
      for (let i = 0; i < L / 5; i++) {
        q.strokeStyle = i % 2 ? 'rgba(26,12,4,0.5)' : 'rgba(232,200,160,0.22)';
        q.lineWidth = 1.4;
        const x = ((i * 37) % L) - 4;
        const y = ((i * 17) % 34) - 17;
        q.beginPath();
        q.moveTo(x, y);
        q.quadraticCurveTo(x + 9, y + 2, x + 16, y - 1);
        q.stroke();
      }
      const end = new Path2D();
      end.ellipse(L, 0, T * 0.4, T * 0.48, 0, 0, Math.PI * 2);
      solid(q, end, '#4a2c16', 3);
      const cut = new Path2D();
      cut.ellipse(L, 0, T * 0.34, T * 0.42, 0, 0, Math.PI * 2);
      solid(q, cut, '#dcb27a', 4, 0.1);
      for (let i = 1; i < 6; i++) {
        q.strokeStyle = `rgba(122,74,30,${0.6 - i * 0.06})`;
        q.lineWidth = 1.2;
        q.beginPath();
        q.ellipse(L - 0.5, 0.5, T * 0.058 * i, T * 0.072 * i, 0, 0, Math.PI * 2);
        q.stroke();
      }
      this.logPics.set(ratio, c);
    }
    g.save();
    g.translate(ax, ay);
    g.rotate(Math.atan2(by - ay, bx - ax));
    if (bx < ax) g.scale(1, -1);
    const k = th / 44;
    g.scale(len / (ratio * 44), k);
    g.drawImage(c, -44 * 0.6, -44 * 0.6);
    g.restore();
  }

  private logEnd(x: number, y: number, r: number) {
    const g = this.g;
    this.ellipse(x, y, r * 0.95, r * 1.08, '#4a2c16');
    this.ellipse(x, y, r * 0.8, r * 0.92, WOOD);
    g.strokeStyle = RING;
    g.lineWidth = Math.max(0.7, r * 0.1);
    for (const k of [0.25, 0.5]) {
      g.beginPath();
      g.ellipse(x, y, r * k, r * k * 1.15, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }

  /** A log drawn flat in screen space (on the player's back, in flight). */
  private logScreen(x: number, y: number, len: number, th: number, rot = 0) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    this.stamp(-len / 2, 0, len / 2, 0, th);
    g.restore();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number, fill: string) {
    const g = this.g;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  render() {
    this.player = this.me;
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const land = landAt(this.land);
    g.fillStyle = this.ground(land.ground, land.color, 5);
    g.fillRect(0, 0, this.w, this.h);

    if (this.shakeAmt > 0) {
      const m = this.shakeAmt * 14;
      g.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    }
    this.drawGround();

    const items: { key: number; draw: () => void }[] = [];
    for (const t of this.trees) {
      if (!this.onScreen(t.x, t.y)) continue;
      items.push({ key: t.x + t.y, draw: () => this.drawTree(t) });
    }
    for (const p of this.posts) {
      if (!this.onScreen(p.x, p.y)) continue;
      items.push({ key: p.x + p.y, draw: () => this.drawPost(p) });
    }
    for (let i = 0; i < 3; i++) {
      const y0 = COUNTER.y0 + i;
      items.push({ key: (COUNTER.x0 + COUNTER.x1) / 2 + y0 + 0.5, draw: () => this.drawCounterSegment(y0, y0 + 1) });
    }
    items.push({ key: (COUNTER.x0 + COUNTER.x1) / 2 + COUNTER.y1 + 0.6, draw: () => this.drawPile() });
    for (const t of TENTS) items.push({ key: (t.x0 + t.x1 + t.y0 + t.y1) / 2, draw: () => this.drawTent(t) });
    items.push({ key: CAMPFIRE.x + CAMPFIRE.y, draw: () => this.drawCampfire() });
    for (const it of this.beltItems) {
      const b = beltPoint(it.d);
      items.push({ key: b.x + b.y, draw: () => this.logWorld(b.x, b.y, 0.26, b.axis === 'x' ? 'y' : 'x', 0.42) });
    }
    for (const c of this.customers) items.push({ key: c.x + c.y + 0.01, draw: () => this.drawCustomer(c) });
    for (const q of this.players) {
      items.push({
        key: q.x + q.y + 0.02,
        draw: () => {
          this.player = q;
          this.drawPlayer();
          this.player = this.me;
        },
      });
    }
    // A woodcutter waits by the hire pad until every slot is filled.
    const hire = this.upgrade('worker');
    if (hire.prices[hire.level] !== undefined) {
      items.push({ key: HIRE_SPOT.x + HIRE_SPOT.y, draw: () => this.drawCandidate() });
    }
    const wolf = this.wolf;
    if (wolf && this.onScreen(wolf.x, wolf.y)) items.push({ key: wolf.x + wolf.y, draw: () => this.drawWolf(wolf) });
    this.modeDrawables(items);
    for (const w of this.workers) {
      if (this.onScreen(w.x, w.y)) items.push({ key: w.x + w.y + 0.015, draw: () => this.drawWorker(w) });
    }
    for (const q of this.particles) items.push({ key: q.x + q.y + 0.05, draw: () => this.drawParticle(q) });
    items.sort((a, b) => a.key - b.key);
    for (const it of items) it.draw();

    this.drawFlyers();
    finish(g, this.w, this.h, 'rgba(255,228,176,0.14)', 0.34);
    this.drawDarkness();
    this.modeOverlays();
    this.drawOverlays();
    this.drawSnowfall();
    this.drawStick();
    this.drawCoins();
  }

  private drawGround() {
    const g = this.g;
    const land = landAt(this.land);
    // Hollows and crests give the ground some texture.
    for (const s of this.patches) {
      if (!this.onScreen(s.x, s.y, 4)) continue;
      const c = this.project(s.x, s.y, 0);
      g.save();
      g.translate(c.x, c.y);
      g.scale(1, 0.55);
      // drifts: a blue hollow and the bright crest beside it
      if (s.tone < 0.6) puff(g, 0, 0, s.r * 1.7 * this.S, land.dark, 0.26);
      else puff(g, 0, 0, s.r * 1.5 * this.S, land.light, this.land % 8 ? 0.35 : 0.6);
      g.restore();
    }
    // Camp dirt.
    const P = (x: number, y: number) => this.project(x, y, 0);
    const e = CAMP - 0.05;
    this.poly([P(-e, -e), P(e, -e), P(e, e), P(-e, e)], this.ground('dirt', '#d2ab80', 3.4));
    const trail = (x0: number, y0: number, x1: number, y1: number) => {
      for (let k = 0; k <= 9; k++) {
        const c = P(lerp(x0, x1, k / 9), lerp(y0, y1, k / 9));
        puff(g, c.x, c.y, this.S * (1.5 - k * 0.06), '#8a6a4c', 0.5 - k * 0.045);
      }
    };
    trail(0, -CAMP + 0.4, 0, -CAMP - 3);
    trail(-CAMP + 0.4, 0, -CAMP - 3, 0);
    // Snow blown in along the fence, trampled ground in the middle.
    for (let k = 0; k < 44; k++) {
      const t = (k / 44) * 4;
      const side = Math.floor(t);
      const q = (t - side) * 2 - 1;
      const [x, y] = [[q, -1], [1, q], [q, 1], [-1, q]][side];
      if (Math.abs(q) < 0.2 && (side === 0 || side === 3)) continue;
      const c = P(x * e, y * e);
      puff(g, c.x, c.y, this.S * (0.62 + ((k * 7) % 5) * 0.09), this.land % 8 ? land.color : '#f2f7fc', 0.85);
    }
    for (let k = 0; k < 16; k++) {
      const c = P(Math.sin(k * 5.1) * 5, Math.cos(k * 3.7) * 5);
      puff(g, c.x, c.y, this.S * 1.3, k % 3 ? '#5a4029' : '#d8c4a8', 0.2);
    }

    // Campfire glow.
    const cf = P(CAMPFIRE.x, CAMPFIRE.y);
    const flick = (1 + Math.sin(this.time * 9) * 0.04 + Math.sin(this.time * 23) * 0.03) * Math.max(0.01, this.fireScale);
    const gr = g.createRadialGradient(cf.x, cf.y, 0, cf.x, cf.y, this.S * 2.6 * flick);
    gr.addColorStop(0, 'rgba(255,170,70,0.45)');
    gr.addColorStop(1, 'rgba(255,170,70,0)');
    g.save();
    g.translate(cf.x, cf.y);
    g.scale(1, 0.58);
    g.translate(-cf.x, -cf.y);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cf.x, cf.y, this.S * 2.6 * flick, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Drop zone: dashed square with a log icon.
    this.dropZone(DROP);

    this.modeGround();
    this.drawBelt();
    for (const u of this.upgrades) if (!u.menuOnly && this.available(u)) this.drawPad(u);

    // Footprints.
    for (const f of this.footprints) {
      if (!this.onScreen(f.x, f.y)) continue;
      const c = P(f.x, f.y);
      const a = Math.min(1, (9 - f.age) / 3) * 0.35;
      this.ellipse(c.x, c.y, this.S * 0.09, this.S * 0.055, `rgba(70,100,140,${a})`);
      this.ellipse(c.x + this.S * 0.02, c.y + this.S * 0.025, this.S * 0.08, this.S * 0.035, `rgba(255,255,255,${a})`);
    }
  }

  private zoneOutline(r: { x0: number; y0: number; x1: number; y1: number }, fill: string, stroke = '#ffffff') {
    const g = this.g;
    const P = (x: number, y: number) => this.project(x, y, 0);
    const m = 0.08;
    const corners = [P(r.x0 + m, r.y0 + m), P(r.x1 - m, r.y0 + m), P(r.x1 - m, r.y1 - m), P(r.x0 + m, r.y1 - m)];
    g.beginPath();
    g.moveTo(corners[0].x, corners[0].y);
    for (const c of corners.slice(1)) g.lineTo(c.x, c.y);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.setLineDash([this.S * 0.28, this.S * 0.18]);
    g.lineWidth = this.S * 0.09;
    g.strokeStyle = stroke;
    g.lineJoin = 'round';
    g.stroke();
    g.setLineDash([]);
  }

  private dropZone(r: { x0: number; y0: number; x1: number; y1: number }) {
    const g = this.g;
    const pulse = this.player.stack > 0 ? 0.5 + 0.5 * Math.sin(this.time * 6) : 0;
    this.zoneOutline(r, `rgba(255,255,255,${0.1 + pulse * 0.15})`);
    const dc = this.project((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0);
    g.globalAlpha = 0.85;
    this.logScreen(dc.x - this.S * 0.05, dc.y - this.S * 0.12, this.S * 0.7, this.S * 0.22, 0);
    this.logScreen(dc.x + this.S * 0.05, dc.y + this.S * 0.14, this.S * 0.7, this.S * 0.22, 0);
    g.globalAlpha = 1;
  }

  private drawBelt() {
    const built = this.hasBelt;
    if (!built && !this.onScreen(BELT_PATH[1].x, BELT_PATH[1].y, 6)) return;
    const g = this.g;
    if (!built) g.globalAlpha = 0.28;
    const hw = BELT_W / 2;
    for (let i = 0; i < BELT_PATH.length - 1; i++) {
      const a = BELT_PATH[i];
      const b = BELT_PATH[i + 1];
      const x0 = Math.min(a.x, b.x) - hw;
      const x1 = Math.max(a.x, b.x) + hw;
      const y0 = Math.min(a.y, b.y) - hw;
      const y1 = Math.max(a.y, b.y) + hw;
      this.box(x0, y0, 0, x1, y1, 0.18, '#33373e', '#7a828c', '#545b65', 'metal');
    }
    // Moving stripes along the belt.
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = Math.max(1, this.S * 0.05);
    const len = beltLength();
    const offset = built ? (this.time * this.beltSpeed) % 0.5 : 0;
    for (let d = offset; d < len; d += 0.5) {
      const p = beltPoint(d);
      const nx = p.axis === 'x' ? 0 : 1;
      const ny = p.axis === 'x' ? 1 : 0;
      const s0 = this.project(p.x - nx * hw * 0.8, p.y - ny * hw * 0.8, 0.18);
      const s1 = this.project(p.x + nx * hw * 0.8, p.y + ny * hw * 0.8, 0.18);
      g.beginPath();
      g.moveTo(s0.x, s0.y);
      g.lineTo(s1.x, s1.y);
      g.stroke();
    }
    g.globalAlpha = 1;
    if (built) this.dropZone(BELT_DROP);
  }

  private drawPad(u: Upgrade) {
    const price = u.prices[u.level];
    if (price === undefined) return;
    if (!this.onScreen((u.x0 + u.x1) / 2, (u.y0 + u.y1) / 2)) return;
    const g = this.g;
    this.zoneOutline(u, 'rgba(255,210,58,0.16)', '#ffd23a');
    // Progress fill.
    const f = u.paid / price;
    if (f > 0) {
      const P = (x: number, y: number) => this.project(x, y, 0);
      const m = 0.14;
      const xe = lerp(u.x0 + m, u.x1 - m, f);
      this.poly([P(u.x0 + m, u.y0 + m), P(xe, u.y0 + m), P(xe, u.y1 - m), P(u.x0 + m, u.y1 - m)], 'rgba(255,210,58,0.45)');
    }
    const c = this.project((u.x0 + u.x1) / 2, (u.y0 + u.y1) / 2, 0);
    const s = this.S;
    g.save();
    g.translate(c.x, c.y);
    let root = u;
    while (root.after) root = this.upgrade(root.after);
    const kind = root.id;
    if (kind === 'axe') icon(g, '🪓', 0, 0, s * 0.8);
    else if (kind === 'worker') icon(g, '🧑‍🌾', 0, 0, s * 0.8);
    else if (kind === 'bag') icon(g, '🎒', 0, 0, s * 0.8);
    else this.logScreen(0, 0, s * 0.55, s * 0.2, 0);
    g.restore();
  }

  private drawTree(t: Tree) {
    const g = this.g;
    if (t.stump) {
      this.shadow(t.x, t.y, 0.3, 0.14);
      this.cylinder(t.x, t.y, 0, 0.22, 0.22, BARK, BARK_DARK, WOOD, RING);
      return;
    }
    const k = t.size * easeOut(t.grow);
    this.shadow(t.x + 0.25, t.y + 0.25, 0.75 * k, 0.16);
    const shake = t.shake > 0 ? Math.sin(t.shake * 60) * t.shake * this.S * 0.25 : 0;
    g.save();
    g.translate(shake, 0);
    // See-through when the tree stands in front of the player.
    const p = this.player;
    const ahead = t.x + t.y - (p.x + p.y);
    if (ahead > 0 && ahead < 4.5 && Math.abs(t.x - t.y - (p.x - p.y)) < 2.2) g.globalAlpha = 0.45;
    const foot = this.project(t.x, t.y, 0);
    const h = this.S * 2.9 * k;
    const seed = Math.abs(Math.round(t.x * 7 + t.y * 13)) % 4;
    const { tree: kind, tint } = landAt(this.land);
    if (t.golden) {
      g.drawImage(goldTree(seed, kind), foot.x - h * 0.4, foot.y - h * 0.98, h * 0.8, h);
      glow(g, foot.x, foot.y - h * 0.45, h * 0.7, '#ffd86a', 0.3);
    } else if (t.grow >= 1) {
      // A few sizes are enough for a whole forest.
      const s = Math.max(0.1, Math.round(k * 10) / 10);
      this.stampAt(`tree${seed}|${s}`, t.x, t.y, 2.6 * s, 3 * s, () => realTree(this.g, foot.x, foot.y + s * 0.05 * this.S, this.S * 2.9 * s, seed, kind, tint[0], tint[1]));
    } else realTree(g, foot.x, foot.y + h * 0.02, h, seed, kind, tint[0], tint[1]);
    g.restore();
    if (t.golden) {
      for (let k2 = 0; k2 < 4; k2++) {
        const ph = this.time * 2 + k2 * 1.7;
        const sp = this.project(t.x + Math.cos(ph) * 0.6, t.y + Math.sin(ph) * 0.6, 0.8 + ((ph * 0.4) % 1.6));
        const r = this.S * 0.07 * (0.6 + 0.4 * Math.sin(ph * 3));
        g.fillStyle = '#fff6c8';
        g.beginPath();
        g.moveTo(sp.x, sp.y - r * 2);
        g.lineTo(sp.x + r * 0.5, sp.y - r * 0.5);
        g.lineTo(sp.x + r * 2, sp.y);
        g.lineTo(sp.x + r * 0.5, sp.y + r * 0.5);
        g.lineTo(sp.x, sp.y + r * 2);
        g.lineTo(sp.x - r * 0.5, sp.y + r * 0.5);
        g.lineTo(sp.x - r * 2, sp.y);
        g.lineTo(sp.x - r * 0.5, sp.y - r * 0.5);
        g.closePath();
        g.fill();
      }
    }
  }

  private stamps = new Map<string, HTMLCanvasElement>();
  /**
   * Paints something once and stamps it wherever it is needed: `w` by `h` world units, standing on (x, y).
   * Fences and forests are far too many to paint afresh every frame.
   */
  private stampAt(name: string, x: number, y: number, w: number, h: number, paint: () => void) {
    const at = this.project(x, y, 0);
    const key = `${name}|${this.S}|${this.dpr}`;
    const pw = w * this.S;
    const ph = h * this.S;
    let c = this.stamps.get(key);
    if (!c) {
      if (this.stamps.size > 90) this.stamps.clear();
      c = document.createElement('canvas');
      c.width = Math.ceil(pw * this.dpr);
      c.height = Math.ceil((ph + this.S) * this.dpr);
      const g = this.g;
      this.g = c.getContext('2d')!;
      this.g.scale(this.dpr, this.dpr);
      this.g.translate(pw / 2 - at.x, ph - at.y);
      paint();
      this.g = g;
      this.stamps.set(key, c);
    }
    this.g.drawImage(c, at.x - pw / 2, at.y - ph, c.width / this.dpr, c.height / this.dpr);
  }

  private drawPost(p: Post) {
    const h = Math.round(p.h * 12) / 12;
    this.stampAt(`post${h}`, p.x, p.y, 0.8, h + 0.4, () => {
      this.cylinder(p.x, p.y, 0, 0.2, h, '#a87448', '#5a3a1e', WOOD, RING);
      if (landAt(this.land).tree !== 'snowpine') return;
      // Snow on top.
      const t = this.project(p.x, p.y, h);
      solid(this.g, tube([[t.x - this.S * 0.13, t.y - this.S * 0.02], [t.x + this.S * 0.12, t.y - this.S * 0.02]], [this.S * 0.12, this.S * 0.12]), '#f4f8fc', this.S * 0.05, 0.1);
    });
  }

  private drawCounterSegment(y0: number, y1: number) {
    const c = COUNTER;
    const legs: [number, number][] = [
      [c.x0 + 0.08, c.y0 + 0.08],
      [c.x1 - 0.2, c.y0 + 0.08],
      [c.x0 + 0.08, c.y1 - 0.2],
      [c.x1 - 0.2, c.y1 - 0.2],
    ];
    if (y0 === c.y0) this.shadow((c.x0 + c.x1) / 2 + 0.2, (c.y0 + c.y1) / 2 + 0.2, 1.2, 0.12);
    for (const [lx, ly] of legs) {
      if (ly < y0 || ly >= y1) continue;
      this.box(lx, ly, 0, lx + 0.12, ly + 0.12, c.top - 0.15, '#8a5530', '#7a4826', '#5f3619');
    }
    this.box(c.x0, y0, c.top - 0.15, c.x1, y1, c.top, '#c98a4f', '#a46a35', '#8a5428');
    // Plank lines.
    const g = this.g;
    g.strokeStyle = 'rgba(110,60,25,0.35)';
    g.lineWidth = Math.max(1, this.S * 0.025);
    for (let i = 1; i < 3; i++) {
      const x = c.x0 + (i * (c.x1 - c.x0)) / 3;
      const a = this.project(x, y0, c.top);
      const b = this.project(x, y1, c.top);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
  }

  private drawPile() {
    const shown = Math.min(this.pile, 45);
    for (let i = 0; i < shown; i++) {
      const s = pileSlot(i);
      this.logWorld(s.x, s.y, s.z, 'y');
    }
    if (this.pile > 0) {
      const top = pileSlot(Math.max(0, shown - 1));
      const s = this.project((COUNTER.x0 + COUNTER.x1) / 2, (COUNTER.y0 + COUNTER.y1) / 2, top.z + 0.55);
      this.label(s.x, s.y, String(this.pile), 'rgba(43,47,58,0.75)');
    }
  }

  private drawTent(t: (typeof TENTS)[number]) {
    const cx = (t.x0 + t.x1) / 2;
    const cy = (t.y0 + t.y1) / 2;
    this.stampAt(`tent${t.x0}`, cx, cy, 5, 3, () => this.paintTent(t));
  }

  private paintTent(t: (typeof TENTS)[number]) {
    const P = (x: number, y: number, z: number) => this.project(x, y, z);
    const cx = (t.x0 + t.x1) / 2;
    const cy = (t.y0 + t.y1) / 2;
    const apex = P(cx, cy, t.h);
    this.shadow(cx + 0.3, cy + 0.3, 1.4, 0.14);
    const g = this.g;
    const side = (a: { x: number; y: number }, b: { x: number; y: number }, col: string, dim: number) => {
      const path = new Path2D();
      path.moveTo(a.x, a.y);
      path.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - this.S * 0.05, b.x, b.y);
      path.quadraticCurveTo((b.x + apex.x) / 2 + (apex.x - b.x) * 0.05, (b.y + apex.y) / 2 + this.S * 0.08, apex.x, apex.y);
      path.quadraticCurveTo((a.x + apex.x) / 2 + (apex.x - a.x) * 0.05, (a.y + apex.y) / 2 + this.S * 0.08, a.x, a.y);
      path.closePath();
      solid(g, path, fillOf(g, 'cloth', apex.x, apex.y, this.S * 1.1, col), this.S * 0.16, 0.08);
      g.save();
      g.clip(path);
      // folds falling from the pole
      for (let i = 1; i < 6; i++) {
        const k = i / 6;
        g.strokeStyle = i % 2 ? `rgba(30,16,6,${0.22 + dim})` : 'rgba(255,246,226,0.2)';
        g.lineWidth = this.S * 0.05;
        g.beginPath();
        g.moveTo(apex.x, apex.y);
        g.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
        g.stroke();
      }
      g.restore();
    };
    side(P(t.x0, t.y0, 0), P(t.x1, t.y0, 0), t.back, 0);
    side(P(t.x0, t.y1, 0), P(t.x0, t.y0, 0), t.back, 0);
    side(P(t.x1, t.y0, 0), P(t.x1, t.y1, 0), blend(t.dark, '#1a1008', 0.35), 0.1);
    side(P(t.x0, t.y1, 0), P(t.x1, t.y1, 0), t.cloth, 0);
    // Door on the front face.
    const dz = t.h * 0.55;
    const f = dz / t.h;
    this.poly([P(cx - 0.32, t.y1, 0), P(cx + 0.32, t.y1, 0), P(cx, lerp(t.y1, cy, f), dz)], '#150e0a');
    // Snow on the peak.
    solid(g, tube([[apex.x - this.S * 0.2, apex.y + this.S * 0.2], [apex.x, apex.y], [apex.x + this.S * 0.18, apex.y + this.S * 0.18]], [this.S * 0.1, this.S * 0.2, this.S * 0.1]), '#f2f7fc', this.S * 0.05, 0.1);
  }

  private drawCampfire() {
    const g = this.g;
    const { x, y } = CAMPFIRE;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = this.project(x + Math.cos(a) * 0.55, y + Math.sin(a) * 0.55, 0);
      boulder(g, s.x, s.y + this.S * 0.04, this.S * 0.19, this.S * 0.15, i % 5);
    }
    this.logWorld(x, y, 0.1, 'x', 0.8);
    this.logWorld(x, y, 0.18, 'y', 0.8);
    const base = this.project(x, y, 0.25);
    if (this.fireScale <= 0.02) return;
    const k = this.fireScale * this.S;
    glow(g, base.x, base.y - k * 0.25, k * 1.7, '#ff7a1e', 0.8);
    // Tongues of flame: soft puffs that climb, thin out and go from yellow to dark red.
    for (let i = 0; i < 22; i++) {
      const p = (this.time * (1.1 + (i % 5) * 0.12) + i * 0.379) % 1;
      const sway = Math.sin(this.time * 7 + i * 1.9) * 0.1 * p;
      const px = base.x + (Math.sin(i * 2.4) * 0.2 * (1 - p) + sway) * k;
      const col = p < 0.25 ? '#fff0b0' : p < 0.5 ? '#ffb52e' : p < 0.78 ? '#f4691a' : '#8a2408';
      puff(g, px, base.y - p * k * 1.05, k * 0.27 * (1 - p * 0.72), col, 0.75 * (1 - p * 0.6));
    }
    glow(g, base.x, base.y - k * 0.08, k * 0.42, '#fff4c8', 1);
  }

  private drawParticle(q: Particle) {
    const s = this.project(q.x, q.y, q.z);
    const a = Math.max(0, q.life / q.max);
    puff(this.g, s.x, s.y, q.size * this.S * 2.3, q.color, a);
  }

  private drawPerson(
    x: number,
    y: number,
    o: { face: number; walk: number; moving: boolean; coat: string; skin: string; hat: 'beanie' | 'hood'; hatColor: string; hatStyle?: HatStyle; alpha?: number},
    behind?: (bx: number, by: number) => void,
    front?: (bx: number, by: number) => void,
  ) {
    const g = this.g;
    const u = this.S;
    const b = this.project(x, y, 0);
    g.save();
    if (o.alpha !== undefined) g.globalAlpha = o.alpha;
    softShadow(g, b.x, b.y, u * 0.42, u * 0.2, 0.55);
    if (behind) behind(b.x, b.y);
    const style = o.hat === 'hood' ? 'hood' : (o.hatStyle ?? 'beanie');
    const [hx, hy] = drawFigure(
      g,
      b.x,
      b.y,
      u * 1.42,
      Math.min(2, this.dpr),
      { shirt: o.coat, pants: '#3b4152', shoes: '#3a2a20', skin: o.skin, hat: style === 'hood' || style === 'beanie' ? style : 'none', hatColor: o.hatColor, mask: style === 'hood' ? undefined : '#5a3a22', head: 1.4 },
      o.face,
      o.moving ? o.walk : 0,
      o.moving,
      style === 'hood' || style === 'beanie' ? null : (q, x, y, k) => paintHat(q, x, y, k, style, o.hatColor),
    );
    // Whatever they hold goes in the hand.
    if (front) front(hx, hy);
    g.restore();
  }

  private drawFish(x: number, y: number, size: number) {
    const g = this.g;
    fishy(g, x, y, (size * 1.35) / 28, '#d8783a', Math.sin(this.time * 6 + y) * 0.8);
  }

  private drawPlayer() {
    const p = this.player;
    const u = this.S;
    this.drawPerson(
      p.x,
      p.y,
      (() => {
        const look = this.lookOf(p);
        return { face: p.face, walk: p.walk, moving: p.moving, coat: look.coat, skin: '#f5cfa7', hat: 'beanie' as const, hatColor: look.hat, hatStyle: look.hatStyle };
      })(),
      (bx, by) => {
        // Wood stack on the back.
        const sx = bx - p.face * u * 0.22;
        for (let i = 0; i < p.stack; i++) {
          this.logScreen(sx, by - u * 0.55 - i * u * 0.17, u * 0.72, u * 0.21, 0);
        }
        if (p.slot === 0) for (let i = 0; i < this.fish; i++) this.drawFish(bx + p.face * u * 0.42, by - u * 0.35 - i * u * 0.14, u * 0.22);
      },
      (bx, by) => {
        // Axe.
        const g = this.g;
        const acting = !!p.chopping || p.fighting;
        const swing = acting ? Math.sin((1 - p.swing) * Math.PI) : 0;
        const ang = acting ? -1.2 + (1 - p.swing) * 2.0 : 0.5;
        if (!acting && p.moving) return;
        g.save();
        g.translate(bx, by);
        g.scale(p.face, 1);
        g.rotate(ang + swing * 0.1);
        paintAxe(g, u);
        g.restore();
      },
    );
    if (p.stack >= this.capacity) {
      const s = this.project(p.x, p.y, 0);
      const by = s.y - u * 0.75 - p.stack * u * 0.17;
      this.label(s.x - p.face * u * 0.22, by, 'MAX', '#e0452f');
    }
  }

  private drawAxe(bx: number, by: number, face: number, chopping: boolean, swing: number) {
    const g = this.g;
    const u = this.S;
    const ang = chopping ? -1.2 + (1 - swing) * 2.0 : 0.5;
    g.save();
    g.translate(bx, by);
    g.scale(face, 1);
    g.rotate(ang);
    paintAxe(g, u);
    g.restore();
  }

  private drawCandidate() {
    const u = this.S;
    const look = WORKER_LOOKS[this.upgrade('worker').level % WORKER_LOOKS.length];
    const wave = Math.sin(this.time * 3);
    this.drawPerson(
      HIRE_SPOT.x,
      HIRE_SPOT.y,
      { face: -1, walk: 0, moving: false, coat: look.coat, skin: '#eebd94', hat: 'beanie', hatColor: look.hat },
    );
    const s = this.project(HIRE_SPOT.x, HIRE_SPOT.y, 1.6);
    this.label(s.x, s.y - Math.abs(wave) * u * 0.08, 'Hire me!', 'rgba(63,138,74,0.95)');
  }

  private drawWorker(w: Worker) {
    const u = this.S;
    this.drawPerson(
      w.x,
      w.y,
      { face: w.face, walk: w.walk, moving: w.moving, coat: w.coat, skin: '#eebd94', hat: 'beanie', hatColor: w.hat },
      (bx, by) => {
        const sx = bx - w.face * u * 0.22;
        for (let i = 0; i < w.stack; i++) this.logScreen(sx, by - u * 0.55 - i * u * 0.17, u * 0.72, u * 0.21, 0);
      },
      (bx, by) => {
        if (w.state === 'chop') this.drawAxe(bx, by, w.face, true, w.swing);
      },
    );
  }

  private drawCustomer(c: Customer) {
    this.drawPerson(c.x, c.y, {
      face: c.face,
      walk: c.walk,
      moving: c.moving,
      coat: c.coat,
     
      skin: c.skin,
      hat: 'hood',
      hatColor: c.hood,
      alpha: 1 - c.fade,
    }, undefined, (bx, by) => {
      if (c.rich) {
        // Gold crown: this one pays double.
        const u = this.S;
        const s = this.project(c.x, c.y, 0);
        paintHat(this.g, s.x + c.face * u * 0.02, s.y - u * 1.32, u * 0.8, 'crown', '#e0aa2c');
      }
      // Logs they've bought, held in front.
      for (let i = 0; i < c.got; i++) {
        this.logScreen(bx, by - i * this.S * 0.14, this.S * 0.6, this.S * 0.18, 0);
      }
    });
  }

  private drawFlyers() {
    for (const f of this.flyers) {
      if (f.delay > 0) continue;
      const to = f.to();
      const t = easeInOut(Math.min(1, f.t));
      const x = lerp(f.from.x, to.x, t);
      const y = lerp(f.from.y, to.y, t);
      const z = lerp(f.from.z, to.z, t) + Math.sin(Math.PI * t) * f.arc;
      const s = this.project(x, y, z);
      this.logScreen(s.x, s.y, this.S * 0.66, this.S * 0.2, f.spin * (1 - t) * Math.PI * 1.5);
    }
  }

  private label(x: number, y: number, text: string, bg: string) {
    const g = this.g;
    const fs = Math.max(13, this.S * 0.36);
    g.font = `${fs}px 'Lilita One', system-ui, sans-serif`;
    const w = g.measureText(text).width + fs * 0.8;
    this.roundRect(x - w / 2, y - fs * 0.75, w, fs * 1.4, fs * 0.45, bg);
    const lit = g.createLinearGradient(0, y - fs * 0.75, 0, y + fs * 0.65);
    lit.addColorStop(0, 'rgba(255,255,255,0.32)');
    lit.addColorStop(0.5, 'rgba(255,255,255,0)');
    lit.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = lit;
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x, y - fs * 0.04);
  }

  private drawOverlays() {
    const g = this.g;
    const u = this.S;
    // Speech bubbles: how many logs each customer still wants.
    for (const c of this.customers) {
      if (c.leaving) {
        if (c.happy > 0) {
          const s = this.project(c.x, c.y, 1.9);
          g.globalAlpha = Math.min(1, c.happy);
          icon(g, '😊', s.x, s.y - (1.4 - c.happy) * u * 0.4, u * 0.6);
          g.globalAlpha = 1;
        }
        continue;
      }
      const left = c.want - c.got;
      const s = this.project(c.x, c.y, 1.75);
      const bw = u * 1.0;
      const bh = u * 0.56;
      g.save();
      g.shadowColor = 'rgba(30,40,60,0.25)';
      g.shadowOffsetY = 2;
      this.roundRect(s.x - bw / 2, s.y - bh / 2, bw, bh, bh * 0.3, '#f4ecdc');
      g.restore();
      g.beginPath();
      g.moveTo(s.x - u * 0.09, s.y + bh / 2 - 1);
      g.lineTo(s.x + u * 0.09, s.y + bh / 2 - 1);
      g.lineTo(s.x, s.y + bh / 2 + u * 0.13);
      g.closePath();
      g.fillStyle = '#ffffff';
      g.fill();
      this.logScreen(s.x - u * 0.18, s.y, u * 0.38, u * 0.15, 0);
      g.font = `${u * 0.34}px 'Lilita One', system-ui, sans-serif`;
      g.fillStyle = '#2b2f3a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(left), s.x + u * 0.24, s.y + 1);
    }

    // Floating "+10" texts.
    for (const t of this.texts) {
      const s = this.project(t.x, t.y, t.z + t.t * 0.8);
      g.globalAlpha = 1 - t.t * t.t;
      g.font = `${u * 0.42}px 'Lilita One', system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = u * 0.08;
      g.strokeStyle = '#7a4a00';
      g.strokeText(t.text, s.x, s.y);
      g.fillStyle = '#ffd23a';
      g.fillText(t.text, s.x, s.y);
      g.globalAlpha = 1;
    }

    // "P2" tags under everyone's feet when playing together.
    if (this.players.length > 1) {
      for (const q of this.players) {
        const s = this.project(q.x, q.y, 0);
        this.label(s.x, s.y + u * 0.42, q.id === this.meId ? `P${q.slot + 1} · you` : `P${q.slot + 1}`, this.lookOf(q).coat);
      }
    }

    // Upgrade pad labels.
    for (const up of this.upgrades) {
      const price = up.prices[up.level];
      if (price === undefined || up.menuOnly || !this.available(up)) continue;
      const cx = (up.x0 + up.x1) / 2;
      const cy = (up.y0 + up.y1) / 2;
      if (!this.onScreen(cx, cy)) continue;
      const s = this.project(cx, cy, 0.95);
      const title = up.id.startsWith('gold-') ? `${up.name} ${up.level + 1}` : up.prices.length > 1 && up.id !== 'worker' ? `${up.name} ${up.level + 1}/${up.prices.length}` : up.name;
      const fs = Math.max(11, u * 0.28);
      g.font = `${fs}px 'Lilita One', system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = fs * 0.25;
      g.strokeStyle = 'rgba(43,47,58,0.85)';
      g.strokeText(title, s.x, s.y - fs * 1.05);
      g.fillStyle = '#ffffff';
      g.fillText(title, s.x, s.y - fs * 1.05);
      this.label(s.x, s.y + fs * 0.25, `${price - up.paid} eeeddd`, 'rgba(201,141,23,0.95)');
    }

    // Guide arrow: where to go next.
    const p = this.player;
    let target: { x: number; y: number } | null = null;
    const carrying = p.stack + p.incoming;
    let isDrop = false;
    const center = (r: { x0: number; y0: number; x1: number; y1: number }) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 });
    if (this.mode === 'night' && p.stack > 0 && this.fuel < 40) {
      isDrop = true;
      target = center(FIRE_DROP);
    } else if (this.fish > 0) {
      isDrop = true;
      target = center(FISH_DROP);
    } else if (this.boss) {
      target = this.boss;
    } else if (this.chest && !this.chest.done) {
      isDrop = true;
      target = this.chest;
    } else if (carrying >= this.capacity || (p.stack > 0 && inCamp(p.x, p.y))) {
      isDrop = true;
      target = { x: (DROP.x0 + DROP.x1) / 2, y: (DROP.y0 + DROP.y1) / 2 };
      if (this.hasBelt) {
        const b = { x: (BELT_DROP.x0 + BELT_DROP.x1) / 2, y: (BELT_DROP.y0 + BELT_DROP.y1) / 2 };
        if (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(target.x - p.x, target.y - p.y)) target = b;
      }
    } else if (carrying === 0 || !inCamp(p.x, p.y)) {
      const gold = this.trees.find((t) => t.golden && !t.stump);
      target = gold ?? (inCamp(p.x, p.y) ? this.nearestTreeByRoute(p) : this.nearestTree(p.x, p.y, 60));
    }
    if (!target) return;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    // Bouncing marker over the target.
    const bounce = Math.abs(Math.sin(this.time * 4)) * u * 0.2;
    const mz = isDrop ? 0.6 : 2.6;
    const m = this.project(target.x, target.y, mz);
    if (d > 1.4) {
      g.beginPath();
      g.moveTo(m.x, m.y - bounce);
      g.lineTo(m.x - u * 0.22, m.y - u * 0.3 - bounce);
      g.lineTo(m.x - u * 0.09, m.y - u * 0.3 - bounce);
      g.lineTo(m.x - u * 0.09, m.y - u * 0.55 - bounce);
      g.lineTo(m.x + u * 0.09, m.y - u * 0.55 - bounce);
      g.lineTo(m.x + u * 0.09, m.y - u * 0.3 - bounce);
      g.lineTo(m.x + u * 0.22, m.y - u * 0.3 - bounce);
      g.closePath();
      g.fillStyle = '#ffd23a';
      g.fill();
      g.lineWidth = u * 0.05;
      g.strokeStyle = '#7a4a00';
      g.stroke();
    }
    if (d < 2.5) return;
    // Ground chevron around the player pointing at the target.
    const nx = dx / d;
    const ny = dy / d;
    const R = 1.05;
    const tip = this.project(p.x + nx * (R + 0.35), p.y + ny * (R + 0.35), 0);
    const l = this.project(p.x + nx * R - ny * 0.3, p.y + ny * R + nx * 0.3, 0);
    const mid = this.project(p.x + nx * (R + 0.1), p.y + ny * (R + 0.1), 0);
    const r = this.project(p.x + nx * R + ny * 0.3, p.y + ny * R - nx * 0.3, 0);
    g.globalAlpha = 0.65 + Math.sin(this.time * 5) * 0.25;
    g.beginPath();
    g.moveTo(tip.x, tip.y);
    g.lineTo(l.x, l.y);
    g.lineTo(mid.x, mid.y);
    g.lineTo(r.x, r.y);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = u * 0.04;
    g.strokeStyle = 'rgba(43,47,58,0.5)';
    g.stroke();
    g.globalAlpha = 1;
  }

  private drawSnowfall() {
    const g = this.g;
    if (this.land % 8) {
      weather(g, this.w, this.h, this.time, landAt(this.land).mood, 0, 0.4);
      return;
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    const storm = this.nightDark() > 0.3;
    for (const pass of storm ? [0, 0.37, 0.71] : [0]) {
      for (const f of this.flakes) {
        const v = storm ? f.v * 4 : f.v;
        const y = (f.y + pass + this.time * v) % 1;
        const wind = storm ? this.time * 0.35 + y * 0.3 : 0;
        const x = (f.x + pass + wind + Math.sin(this.time * 0.8 + f.ph) * 0.01 - (this.camX - this.camY) * 0.004 + 10) % 1;
        g.beginPath();
        g.arc(x * this.w, y * this.h, f.r * 0.8, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  private drawStick() {
    const s = this.input.stick;
    if (!s) return;
    const g = this.g;
    g.beginPath();
    g.arc(s.ox, s.oy, this.input.radius, 0, Math.PI * 2);
    g.fillStyle = 'rgba(43,47,58,0.15)';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.stroke();
    g.beginPath();
    g.arc(s.x, s.y, 24, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fill();
  }

  private drawCoins() {
    const g = this.g;
    const hud = this.hooks.moneyTarget();
    for (const c of this.coins) {
      if (c.t < 0) continue;
      const t = easeInOut(c.t);
      const target = c.toWorld ? this.project(c.toWorld.x, c.toWorld.y, c.toWorld.z) : hud;
      const x = lerp(c.x, target.x, t);
      const y = lerp(c.y, target.y, t) - Math.sin(Math.PI * t) * (c.toWorld ? 30 : 60);
      const r = (c.toWorld ? 10 : 13) * (1 - t * 0.3);
      coin(g, x, y, r, c.t * 9);
    }
  }
}

const goldTrees: Record<string, HTMLCanvasElement> = {};
/** A tree turned to gold, needles and all. */
function goldTree(seed: number, kind: 'broad' | 'pine' | 'snowpine' | 'palm') {
  const key = `${kind}${seed}`;
  if (!goldTrees[key]) {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 400;
    const g = c.getContext('2d')!;
    const draw = () => realTree(g, 160, 398, 400, seed, kind);
    draw();
    g.globalCompositeOperation = 'color';
    g.fillStyle = '#f0b01c';
    g.fillRect(0, 0, 320, 400);
    g.globalCompositeOperation = 'color-dodge';
    g.fillStyle = '#8a5a10';
    g.fillRect(0, 0, 320, 400);
    g.globalCompositeOperation = 'destination-in';
    draw();
    goldTrees[key] = c;
  }
  return goldTrees[key];
}

function paintAxe(g: CanvasRenderingContext2D, u: number) {
  solid(g, tube([[0, u * 0.14], [u * 0.015, -u * 0.2], [0, -u * 0.62]], [u * 0.08, u * 0.065, u * 0.07]), '#8a5a30', u * 0.02, 0.2);
  const head = new Path2D();
  head.moveTo(-u * 0.05, -u * 0.6);
  head.lineTo(u * 0.08, -u * 0.6);
  head.quadraticCurveTo(u * 0.18, -u * 0.62, u * 0.27, -u * 0.7);
  head.quadraticCurveTo(u * 0.34, -u * 0.52, u * 0.27, -u * 0.34);
  head.quadraticCurveTo(u * 0.18, -u * 0.44, u * 0.08, -u * 0.46);
  head.lineTo(-u * 0.05, -u * 0.46);
  head.closePath();
  solid(g, head, '#98a2ab', u * 0.04, 0.4);
}

/** The hats that need their own shape; (x, y) is the middle of the head and `u` sets the size. */
function paintHat(g: CanvasRenderingContext2D, x: number, y: number, u: number, style: string, color: string) {
  g.save();
  g.translate(x, y);
  g.scale(u, u);
  if (style === 'tophat') {
    solid(g, tube([[-0.28, -0.1], [0, -0.07], [0.28, -0.1]], [0.05, 0.08, 0.05]), color, 0.03, 0.24);
    solid(g, new Path2D('M-0.16 -0.1 L-0.18 -0.5 Q0 -0.55 0.18 -0.5 L0.16 -0.1 Q0 -0.05 -0.16 -0.1 Z'), color, 0.08, 0.3);
    solid(g, new Path2D('M-0.165 -0.2 Q0 -0.15 0.165 -0.2 L0.16 -0.11 Q0 -0.06 -0.16 -0.11 Z'), '#a8242a', 0.03);
  } else if (style === 'viking') {
    solid(g, new Path2D('M-0.23 -0.04 Q-0.23 -0.3 0 -0.33 Q0.23 -0.3 0.23 -0.04 Z'), color, 0.08, 0.4);
    for (const s of [-1, 1]) solid(g, tube([[s * 0.19, -0.13], [s * 0.35, -0.2], [s * 0.36, -0.42]], [0.1, 0.08, 0.01]), '#e8dab8', 0.03, 0.3);
    solid(g, tube([[-0.24, -0.05], [0.24, -0.05]], [0.07, 0.07]), '#8a7040', 0.02, 0.3);
  } else {
    solid(g, new Path2D('M-0.2 -0.06 L-0.23 -0.32 L-0.11 -0.2 L0 -0.36 L0.11 -0.2 L0.23 -0.32 L0.2 -0.06 Q0 -0.01 -0.2 -0.06 Z'), color, 0.04, 0.45);
    g.fillStyle = '#b0202c';
    g.beginPath();
    g.arc(0, -0.13, 0.034, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const FIG = 8;
const figures = new Map<string, { c: HTMLCanvasElement; hand: [number, number] }>();
/**
 * Draws a person from a small stock of ready-painted steps, since a busy camp has dozens of them.
 * Returns where the front hand is on screen.
 */
function drawFigure(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  scale: number,
  look: Look,
  face: number,
  walk: number,
  moving: boolean,
  hat: ((g: CanvasRenderingContext2D, x: number, y: number, u: number) => void) | null,
): [number, number] {
  const turn = Math.PI * 2;
  const step = moving ? Math.floor((((walk % turn) + turn) / turn) * FIG) % FIG : FIG;
  const k = `${look.shirt}${look.skin}${look.hat}${look.hatColor}${look.mask}${hat ? 1 : 0}|${face}|${step}|${Math.round(h * scale)}`;
  let f = figures.get(k);
  if (!f) {
    if (figures.size > 500) figures.clear();
    const c = document.createElement('canvas');
    c.width = Math.ceil(h * 1.1 * scale);
    c.height = Math.ceil(h * 1.45 * scale);
    const q = c.getContext('2d')!;
    q.scale(scale, scale);
    q.translate(h * 0.55, h * 1.38);
    const hand = person(q, 0, 0, h, look, { face, walk: ((step + 0.5) / FIG) * turn, stride: moving ? 0.6 : 0 });
    hat?.(q, face * h * 0.025, -h * 0.945, h * 0.62);
    f = { c, hand: [(hand[0] * h) / 100, (hand[1] * h) / 100] };
    figures.set(k, f);
  }
  g.drawImage(f.c, x - h * 0.55, y - h * 1.38, h * 1.1, h * 1.45);
  return [x + f.hand[0], y + f.hand[1]];
}

/** Where the i-th log sits on the counter (3 x 3 per layer). */
function pileSlot(i: number): V3 {
  const level = Math.min(4, Math.floor(i / 9));
  const k = i % 9;
  const col = k % 3;
  const row = Math.floor(k / 3);
  return {
    x: COUNTER.x0 + 0.22 + col * 0.28,
    y: COUNTER.y0 + 0.55 + row * 0.95,
    z: COUNTER.top + 0.1 + level * 0.19,
  };
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + c * amt)));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function beltLength() {
  let len = 0;
  for (let i = 0; i < BELT_PATH.length - 1; i++) {
    len += Math.hypot(BELT_PATH[i + 1].x - BELT_PATH[i].x, BELT_PATH[i + 1].y - BELT_PATH[i].y);
  }
  return len;
}

/** Point at distance d along the belt, and which axis that stretch runs along. */
function beltPoint(d: number): { x: number; y: number; axis: 'x' | 'y' } {
  for (let i = 0; i < BELT_PATH.length - 1; i++) {
    const a = BELT_PATH[i];
    const b = BELT_PATH[i + 1];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= seg || i === BELT_PATH.length - 2) {
      const t = Math.min(1, d / seg);
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), axis: Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? 'x' : 'y' };
    }
    d -= seg;
  }
  return { ...BELT_PATH[0], axis: 'x' };
}
