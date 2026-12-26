import {
  BUDDY_LINES,
  BUDDY_NAMES,
  BULLY_LINES,
  CAPTAIN_LINES,
  COP_ACTIVE_GRACE,
  COP_NICE_LINES,
  COP_PAY,
  COP_SEE_STEAL,
  COP_SHIFT_PAY,
  COP_TANK_PAY,
  MAX_JAILED,
  RANK_ARMY,
  RANK_LIKED,
  RANK_SHIRT,
  RANK_SPY,
  RANK_SUIT,
  TOWN_STEAL_MAX,
  TOWN_STEAL_MIN,
  TOWN_ROBBED_LINES,
  LIKED_LINES,
  SMART,
  STEAL_MAX,
  STEAL_MIN,
  STEAL_SHARE,
  STOLE_LINES,
  COP_LINES,
  DRIVER_LINES,
  GUARD_IDLE,
  HELLO_LINES,
  LOST_LINES,
  RENT_PRICE,
  RENT_SECONDS,
  BUY_PRICE,
  SHOP_ITEMS,
  TIRED_LINES,
  TROOP_LINES,
  VAULT_CASH,
  VAULT_REFILL,
  ARMY_WEAPONS,
  ArmyWeapon,
  CALL_COOLDOWN,
  HELP_FOR_BOOST,
  BOOST_HP,
  BOOST_DMG,
  MAX_BOOST,
  STEALER_CHANCE,
  SCARED_LINES,
  ALLY_LINES,
  BASE_STEALERS,
} from './data';
import { copLevel, copMultiplier } from './iso';
import {
  GameMap,
  ROAD_BASES,
  SHIP_START,
  T,
  buildBank,
  buildJail,
  jailTick,
  COURSE,
  COURSE2,
  buildCity,
  drivable,
  idx,
  isPlatform,
  tileAt,
  walkable,
  structureAt,
  setBroken,
  Structure,
} from './map';
import { sfx } from './audio';

export type PersonKind =
  | 'player'
  | 'ped'
  | 'bully'
  | 'driver'
  | 'cop'
  | 'guard'
  | 'grenider'
  | 'heater'
  | 'lazor'
  | 'captain'
  | 'sailor'
  | 'buddy'; // the one you broke out of jail

export interface Person {
  id: number;
  kind: PersonKind;
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  kx: number;
  ky: number;
  hp: number;
  maxHp: number;
  speed: number;
  walk: number;
  moving: boolean;
  ko: number;
  gone: boolean;
  hit: number;
  punch: number; // swing animation timer
  attackCd: number;
  say: string;
  sayT: number;
  sayCd: number;
  hostile: boolean;
  chase: number;
  tired: boolean;
  flee: number;
  sleeping: boolean;
  onShip: boolean;
  home: { x: number; y: number };
  target: { x: number; y: number } | null;
  stuck: number;
  detour: { x: number; y: number; t: number } | null;
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
  mult: number;
  burn: number;
  vz: number;
  air: number; // seconds since your feet left the ground (0 = standing)
  land: number; // landing animation timer
  stolen: number; // money a bully grabbed from you
  townLoot: number; // money a bully grabbed from a towns person
  mark: Person | null; // the towns person a stealer is sneaking up on
  perp: Person | null; // the stealer a cop is chasing
  perpT: number;
  name: string;
  ally: boolean; // called in with S: a cop or soldier on your side
  caller: number; // the hero who called them
  life: number; // seconds an ally stays
  foe: Person | null; // a stealer fighting back against an ally
  hide: { x: number; y: number; t: number } | null; // a villager running home from a bad guy
}

export type VehicleKind = 'car' | 'bus' | 'cop' | 'army' | 'tank' | 'ship' | 'sports';

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  x: number;
  y: number;
  angle: number;
  speed: number;
  len: number;
  wid: number;
  hgt: number;
  color: string;
  driver: 'ai' | 'player' | 'none' | 'cop' | 'army' | 'ally';
  dir: { x: number; y: number };
  lane: number;
  hp: number;
  maxHp: number;
  broken: number;
  rental: number;
  mine: boolean;
  lot: boolean;
  troops: number;
  dropT: number;
  fireCd: number;
  turret: number;
  stuck: number;
  backT: number;
  leaving: boolean;
  gone: boolean;
  hit: number;
  copOut: boolean;
  inter: number;
  shells: boolean; // a tank from the army base: FIRE shoots shells instead of nets
  caller: number; // ally truck: who called it
}

export interface Shot {
  kind: 'grenade' | 'laser' | 'flame' | 'shell' | 'net' | 'arrow';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  dmg: number;
  mine?: boolean; // a player's shot
  by?: number; // which player fired it
  side?: 'ally' | 'stealer'; // fired by an ally (hits stealers and bad guys) or an archer tower
}

export interface Fx {
  kind: 'text' | 'boom' | 'smoke' | 'splash';
  x: number;
  y: number;
  z: number;
  t: number;
  life: number;
  text: string;
  color: string;
  size: number;
}

export interface Scene {
  map: GameMap;
  people: Person[];
  vehicles: Vehicle[];
  shots: Shot[];
  fx: Fx[];
}

export interface Input {
  mx: number; // world-space move
  my: number;
  mag: number;
  punch: boolean;
  fire: boolean;
  jump: boolean;
  use: boolean;
}

export interface Hint {
  text: string;
  label: string;
  act: (() => void) | null;
}

export interface SaveData {
  money: number;
  owned: string[];
  upgrades: Record<string, number>;
  wearing: string | null;
  ownsCar: boolean;
  time: number;
  cop?: CopJob;
  jailed?: number;
  jailed2?: number;
}

/** The cop job from Tim's pages. Times are seconds of active work; ranks come from stealers taken down. */
export interface CopJob {
  onDuty: boolean;
  everCop: boolean;
  active: number; // seconds you were actually working, ever
  duty: number; // seconds on duty, ever
  catches: number; // stealers caught on the job (paid)
  busted: number; // every stealer you took down, on the job or not: this sets your rank
  liked: boolean; // RANK_LIKED: stealers leave you alone and steal from towns people instead
  gear: boolean; // RANK_SHIRT: a normal t-shirt, navy green patterned glasses and hat; you lose the mask (for now)
  suit: boolean; // RANK_SUIT: a cop suit (shirt, hat, shorts, badge)
  tank: boolean; // RANK_ARMY: join the army (or work in a tank)
  spy: boolean; // RANK_SPY: rob banks (2x the parkour) without getting noticed
  wearGear: boolean;
  ride: 'tank' | 'army';
  weapon: ArmyWeapon; // Tim's page: in the army you choose your weapon
  help: number; // how much you helped since the cops last leveled up
  boost: number; // how many times you got stronger and tougher with them
}

export function freshCop(): CopJob {
  return {
    onDuty: false,
    everCop: false,
    active: 0,
    duty: 0,
    catches: 0,
    busted: 0,
    liked: false,
    gear: false,
    suit: false,
    tank: false,
    spy: false,
    wearGear: true,
    ride: 'tank',
    weapon: 'net',
    help: 0,
    boost: 0,
  };
}

const SKINS = ['#f2c9a0', '#e0ac7e', '#c68a5a', '#8d5a3a', '#f7d8b8'];
const HAIRS = ['#3b2a1e', '#1c1c1c', '#a0662e', '#e6c35c', '#7a3b1c', '#9e9e9e'];
const SHIRTS = ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4dd0e1', '#f06292', '#aed581', '#fff176'];
const PANTS = ['#3e4a61', '#5d4037', '#455a64', '#37474f', '#6d4c41'];
const CAR_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#f5f5f5', '#6d4c41'];
const ROAD_FIRST = ROAD_BASES[0];
const ROAD_LAST = ROAD_BASES[ROAD_BASES.length - 1];

let nextId = 1;
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
function angDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function makePerson(kind: PersonKind, x: number, y: number, mult = 1): Person {
  const p: Person = {
    id: nextId++,
    kind,
    x,
    y,
    z: 0,
    fx: 0,
    fy: 1,
    kx: 0,
    ky: 0,
    hp: 40,
    maxHp: 40,
    speed: 1.4,
    walk: Math.random() * 10,
    moving: false,
    ko: 0,
    gone: false,
    hit: 0,
    punch: 0,
    attackCd: 0,
    say: '',
    sayT: 0,
    sayCd: Math.random() * 4,
    hostile: false,
    chase: 0,
    tired: false,
    flee: 0,
    sleeping: false,
    onShip: false,
    home: { x, y },
    target: null,
    stuck: 0,
    detour: null,
    shirt: pick(SHIRTS),
    pants: pick(PANTS),
    skin: pick(SKINS),
    hair: pick(HAIRS),
    mult,
    burn: 0,
    vz: 0,
    air: 0,
    land: 0,
    stolen: 0,
    townLoot: 0,
    mark: null,
    perp: null,
    perpT: 0,
    name: '',
    ally: false,
    caller: 0,
    life: 0,
    foe: null,
    hide: null,
  };
  const set = (hp: number, speed: number) => {
    p.hp = p.maxHp = hp;
    p.speed = speed;
  };
  const toughSpeed = Math.min(mult, 1.4);
  switch (kind) {
    case 'player':
      set(100, 4);
      break;
    case 'bully':
      set(50, 2.6);
      p.shirt = '#424242';
      break;
    case 'cop':
      set(60 * mult, 3.5 * toughSpeed);
      p.shirt = '#2a4d9b';
      p.pants = '#1b2f5e';
      break;
    case 'guard':
      set(60, 3.2);
      p.shirt = '#6d6d6d';
      p.pants = '#3a3a3a';
      break;
    case 'grenider':
      set(70 * mult, 2.4 * toughSpeed);
      p.shirt = '#6b7a3a';
      p.pants = '#4a5528';
      break;
    case 'heater':
      set(80 * mult, 2.6 * toughSpeed);
      p.shirt = '#7a6a3a';
      p.pants = '#4a5528';
      break;
    case 'lazor':
      set(60 * mult, 2.5 * toughSpeed);
      p.shirt = '#55603a';
      p.pants = '#3c4426';
      break;
    case 'captain':
      set(300, 3);
      p.shirt = '#1a2a52';
      p.pants = '#1a2a52';
      p.hair = '#e8e8e8';
      break;
    case 'sailor':
      set(60, 3);
      p.shirt = '#f5f5f5';
      p.pants = '#2a3f7a';
      break;
    case 'buddy':
      set(90, 4.3);
      p.shirt = '#ef6c00';
      p.pants = '#37474f';
      p.name = pick(BUDDY_NAMES);
      break;
  }
  return p;
}

export function makeVehicle(kind: VehicleKind, x: number, y: number, angle: number): Vehicle {
  const v: Vehicle = {
    id: nextId++,
    kind,
    x,
    y,
    angle,
    speed: 0,
    len: 1.9,
    wid: 1.0,
    hgt: 0.5,
    color: pick(CAR_COLORS),
    driver: 'none',
    dir: { x: Math.cos(angle), y: Math.sin(angle) },
    lane: 0,
    hp: 100,
    maxHp: 100,
    broken: 0,
    rental: 0,
    mine: false,
    lot: false,
    troops: 0,
    dropT: 0,
    fireCd: 2,
    turret: angle,
    stuck: 0,
    backT: 0,
    leaving: false,
    gone: false,
    hit: 0,
    copOut: false,
    inter: -1,
    shells: false,
    caller: 0,
  };
  if (kind === 'bus') Object.assign(v, { len: 3.8, wid: 1.25, hgt: 1.1, color: '#f9a825', hp: 200, maxHp: 200 });
  if (kind === 'army') Object.assign(v, { len: 3.8, wid: 1.3, hgt: 1.15, color: '#5b6b35', hp: 300, maxHp: 300 });
  if (kind === 'cop') Object.assign(v, { color: '#f5f5f5', hp: 140, maxHp: 140 });
  if (kind === 'sports') Object.assign(v, { color: '#d81b60', hgt: 0.42 });
  if (kind === 'tank') Object.assign(v, { len: 2.6, wid: 1.7, hgt: 0.6, color: '#5d6b3a', hp: 500, maxHp: 500 });
  if (kind === 'ship') Object.assign(v, { len: 8, wid: 3, hgt: 0.6, color: '#8d4a2b', hp: 9999, maxHp: 9999 });
  return v;
}

function maxSpeed(v: Vehicle): number {
  switch (v.kind) {
    case 'bus':
    case 'army':
      return 7;
    case 'tank':
      return 3;
    case 'ship':
      return 6;
    case 'sports':
      return 12;
    case 'cop':
      return 10;
    default:
      return 9.5;
  }
}

export function inRect(v: Vehicle, x: number, y: number, pad = 0): boolean {
  const dx = x - v.x;
  const dy = y - v.y;
  const c = Math.cos(-v.angle);
  const s = Math.sin(-v.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= v.len / 2 + pad && Math.abs(ly) <= v.wid / 2 + pad;
}

function local(v: Vehicle, lx: number, ly: number) {
  const c = Math.cos(v.angle);
  const s = Math.sin(v.angle);
  return { x: v.x + lx * c - ly * s, y: v.y + lx * s + ly * c };
}

function corners(v: Vehicle, x = v.x, y = v.y, angle = v.angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const out: { x: number; y: number }[] = [];
  for (const [a, b] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
    [1, 0],
    [-1, 0],
  ]) {
    const lx = (a * v.len) / 2;
    const ly = (b * v.wid) / 2;
    out.push({ x: x + lx * c - ly * s, y: y + lx * s + ly * c });
  }
  return out;
}

/** How many can play together: the host's phone and three friends. */
export const MAX_HEROES = 4;
/** What each player wears. */
export const HERO_LOOKS = [
  { shirt: '#222', pants: '#30343c', skin: '#f2c9a0' },
  { shirt: '#c62828', pants: '#1a237e', skin: '#c98d5f' },
  { shirt: '#2e7d32', pants: '#4e342e', skin: '#f2c9a0' },
  { shirt: '#f9a825', pants: '#37474f', skin: '#8d5a3c' },
];

/** One robber. When friends play along there are up to four; the Game's player/vehicle/... fields point at the selected one. */
export interface Hero {
  id: number; // 0 = this phone (or the host), 1 to 3 = friends
  player: Person;
  vehicle: Vehicle | null;
  inVent: boolean;
  lift: { t: number; driver: Person; car: Vehicle } | null;
  invuln: number;
  flameT: number;
  ground: number; // the height the player would land on
  regen: number;
  hint: Hint | null;
  wearing: string | null;
  overlay: { title: string; sub: string; t: number } | null;
  menuReq: 'shop' | 'lot' | null; // a menu the friend's phone should open
  course: number; // highest jail platform reached since the last fall
  duty: boolean; // working as a cop (or in the army) right now
  bad: boolean; // a cop saw this one do something bad: only they get chased
  weapon: ArmyWeapon;
  callCd: number; // seconds until S can call cops or troops again
}

/** How long you stay bent down after a landing (only for show, you can move and jump right away). */
export const LAND_TIME = 0.2;

export const IDLE: Input = { mx: 0, my: 0, mag: 0, punch: false, fire: false, jump: false, use: false };

function makeHero(id: number, x: number, y: number): Hero {
  const p = makePerson('player', x, y);
  const look = HERO_LOOKS[id] ?? HERO_LOOKS[1];
  p.shirt = look.shirt;
  p.pants = look.pants;
  p.skin = look.skin;
  return { id, player: p, vehicle: null, inVent: false, lift: null, invuln: 0, flameT: 0, ground: 0, regen: 0, hint: null, wearing: null, overlay: null, menuReq: null, course: 0, duty: false, bad: false, weapon: 'net', callCd: 0 };
}

export class Game {
  city: Scene;
  bank: Scene;
  jail: Scene;
  jailClock = 0;
  trophyT = 0; // seconds until the jail trophy can be won again
  scene: Scene;
  heroes: Hero[];
  cur: Hero;
  get player() {
    return this.cur.player;
  }
  get vehicle() {
    return this.cur.vehicle;
  }
  set vehicle(v: Vehicle | null) {
    this.cur.vehicle = v;
  }
  get inVent() {
    return this.cur.inVent;
  }
  set inVent(v: boolean) {
    this.cur.inVent = v;
  }
  get lift() {
    return this.cur.lift;
  }
  set lift(v: Hero['lift']) {
    this.cur.lift = v;
  }
  get invuln() {
    return this.cur.invuln;
  }
  set invuln(v: number) {
    this.cur.invuln = v;
  }
  get flameT() {
    return this.cur.flameT;
  }
  set flameT(v: number) {
    this.cur.flameT = v;
  }
  get ground() {
    return this.cur.ground;
  }
  set ground(v: number) {
    this.cur.ground = v;
  }
  get regen() {
    return this.cur.regen;
  }
  set regen(v: number) {
    this.cur.regen = v;
  }
  get hint() {
    return this.cur.hint;
  }
  set hint(v: Hint | null) {
    this.cur.hint = v;
  }
  get wearing() {
    return this.cur.wearing;
  }
  set wearing(v: string | null) {
    this.cur.wearing = v;
  }
  get overlay() {
    return this.cur.overlay;
  }
  set overlay(v: Hero['overlay']) {
    this.cur.overlay = v;
  }
  ship: Vehicle;
  captainDown = false;
  money = 250;
  wanted = 0;
  calm = 0;
  crimeCd = 0;
  time = 0;
  shownLevel = 1;
  owned = new Set<string>();
  upgrades: Record<string, number> = { shoes: 0, gloves: 0, vest: 0 };
  disguiseCd = 0;
  ownsCar = false;
  myCar: Vehicle | null = null;
  vaults: Record<string, number> = {}; // seconds until each bank's vault refills
  bankId = '';
  bankReturn = { x: 0, y: 0 };
  alarm = false;
  banners: { text: string; t: number; color: string }[] = [];
  /** Fx and sounds made this frame, so the host can pass them to the friend's phone. */
  fxLog: Fx[] | null = null;
  copT = 0;
  armyT = 10;
  tankT = 0;
  cam = { x: 0, y: 0 };
  menu: 'shop' | 'lot' | null = null;
  onSave: (() => void) | null = null;
  cop: CopJob = freshCop();
  shiftActive = 0; // active seconds this shift, for the pay
  lastActive = -99;
  jailed = 2; // stealers locked up in the jail
  jailed2 = 0; // ones you broke out that the cops caught again: they're in the 2nd jail
  jailNo: 1 | 2 = 1; // which jail you're in
  jail2Name = ''; // who is in the 2nd jail
  breakoutPending = false; // finished the jail course: someone walks out with you
  copTank: Vehicle | null = null;

  constructor(save?: SaveData | null) {
    this.city = { map: buildCity(), people: [], vehicles: [], shots: [], fx: [] };
    this.bank = { map: buildBank(), people: [], vehicles: [], shots: [], fx: [] };
    this.jail = { map: buildJail(), people: [], vehicles: [], shots: [], fx: [] };
    this.scene = this.city;
    const s = this.city.map.spawns.player[0];
    this.cur = makeHero(0, s.x, s.y);
    this.heroes = [this.cur];
    if (save) {
      this.money = save.money;
      save.owned.forEach((o) => this.owned.add(o));
      Object.assign(this.upgrades, save.upgrades);
      this.wearing = save.wearing && this.owned.has(save.wearing) ? save.wearing : null;
      this.ownsCar = save.ownsCar;
      this.time = save.time ?? 0;
      this.shownLevel = copLevel(this.time);
      if (save.cop) {
        this.cop = { ...freshCop(), ...save.cop, onDuty: false };
        // older saves only counted catches on the job
        this.cop.busted = Math.max(this.cop.busted, this.cop.catches);
        this.cur.weapon = this.cop.weapon;
      }
      if (typeof save.jailed === 'number') this.jailed = save.jailed;
      if (typeof save.jailed2 === 'number') this.jailed2 = save.jailed2;
    }
    this.applyUpgrades();
    this.player.hp = this.player.maxHp;
    this.ship = makeVehicle('ship', SHIP_START.x, SHIP_START.y, SHIP_START.angle);
    this.city.vehicles.push(this.ship);
    this.spawnCrew();
    for (const p of this.city.map.spawns.lotCars ?? []) {
      const v = makeVehicle(Math.random() < 0.3 ? 'sports' : 'car', p.x, p.y, Math.PI / 2);
      v.lot = true;
      this.city.vehicles.push(v);
    }
    for (let i = 0; i < 16; i++) this.spawnTraffic(i < 3 ? 'bus' : 'car', true);
    for (let i = 0; i < 26; i++) this.spawnPed(true);
    if (this.ownsCar) this.callMyCar(true);
    this.cam = { x: this.player.x, y: this.player.y };
  }

  save(): SaveData {
    return {
      money: Math.floor(this.money),
      owned: [...this.owned],
      upgrades: this.upgrades,
      wearing: this.heroes[0].wearing,
      ownsCar: this.ownsCar,
      time: this.time,
      cop: this.cop,
      jailed: this.jailed,
      jailed2: this.jailed2,
    };
  }

  get vaultT() {
    return this.vaults[this.bankId] ?? 0;
  }

  set vaultT(v: number) {
    this.vaults[this.bankId] = v;
  }

  get mult() {
    return copMultiplier(this.time);
  }

  /** Is the current player working as a cop (or in the army)? Each player has their own job. */
  get onDuty() {
    return this.cur.duty;
  }

  /** How hard a punch lands: gloves, plus the boosts from helping the cops. */
  get punchDmg() {
    return 20 + this.upgrades.gloves * 12 + this.cop.boost * BOOST_DMG;
  }

  get hasTool() {
    return this.owned.has('screwdriver') || this.owned.has('wrench');
  }

  applyUpgrades() {
    for (const h of this.heroes) {
      h.player.speed = 4 + this.upgrades.shoes * 0.9;
      // helping the cops when they level up makes you tougher too
      h.player.maxHp = 100 + this.upgrades.vest * 50 + this.cop.boost * BOOST_HP;
    }
  }

  // ---------- heroes (up to 4 players) ----------

  get multi() {
    return this.heroes.length > 1;
  }

  select(h: Hero) {
    this.cur = h;
  }

  /** Run fn as hero h, then switch back. */
  as<T>(h: Hero, fn: () => T): T {
    const prev = this.cur;
    this.cur = h;
    try {
      return fn();
    } finally {
      this.cur = prev;
    }
  }

  heroPos(h: Hero) {
    return h.vehicle ?? h.player;
  }

  nearestHero(x: number, y: number, badOnly = false): Hero {
    let best = this.heroes[0];
    let bd = Infinity;
    if (badOnly && !this.heroes.some((h) => h.bad && !h.overlay)) badOnly = false;
    for (const h of this.heroes) {
      if (h.overlay || (badOnly && !h.bad)) continue;
      const p = this.heroPos(h);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  /** Distance to the closest robber. */
  heroDist(o: { x: number; y: number }) {
    let bd = Infinity;
    for (const h of this.heroes) bd = Math.min(bd, dist(this.heroPos(h), o));
    return bd;
  }

  heroOf(p: Person): Hero | undefined {
    return this.heroes.find((h) => h.player === p);
  }

  isCarried(p: Person) {
    return this.heroes.some((h) => h.lift?.driver === p);
  }

  /** A friend joins next to player 1, as the first number that's free. */
  addHero(id = [1, 2, 3].find((n) => !this.heroes.some((q) => q.id === n)) ?? 1): Hero {
    const p0 = this.heroes[0].player;
    const h = makeHero(id, p0.x, p0.y);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0, 0],
    ]) {
      if (this.canWalk(h.player, p0.x + dx, p0.y + dy) && !this.heroes.some((q) => dist(q.player, { x: p0.x + dx, y: p0.y + dy }) < 0.6)) {
        h.player.x = p0.x + dx;
        h.player.y = p0.y + dy;
        break;
      }
    }
    this.heroes.push(h);
    this.applyUpgrades();
    h.player.hp = h.player.maxHp;
    this.banner(`Player ${id + 1} joined!`, '#80deea');
    return h;
  }

  removeHero(h: Hero) {
    if (h.id === 0) return;
    this.as(h, () => {
      if (this.vehicle) {
        this.vehicle.driver = 'none';
        this.vehicle.speed = 0;
      }
      if (this.lift) this.lift.driver.gone = true;
    });
    this.heroes = this.heroes.filter((x) => x !== h);
    this.cur = this.heroes[0];
    this.banner(`Player ${h.id + 1} left.`, '#ffcc80');
  }

  openMenu(m: 'shop' | 'lot') {
    if (this.cur.id === 0) this.menu = m;
    else this.cur.menuReq = m;
  }

  banner(text: string, color = '#fff') {
    this.banners.push({ text, t: 3.2, color });
    if (this.banners.length > 3) this.banners.shift();
  }

  fx(kind: Fx['kind'], x: number, y: number, z: number, text = '', color = '#fff', life = 0.8, size = 1) {
    const f: Fx = { kind, x, y, z, t: 0, life, text, color, size };
    this.scene.fx.push(f);
    this.fxLog?.push(f);
  }

  say(p: Person, text: string, t = 2.2) {
    p.say = text;
    p.sayT = t;
  }

  // ---------- spawning ----------

  spawnCrew() {
    const deck = (lx: number, ly: number) => local(this.ship, lx, ly);
    const helm = this.helmPos();
    const cap = makePerson('captain', helm.x, helm.y);
    cap.onShip = true;
    const a = deck(1.5, 0.6);
    const b = deck(-0.5, -0.7);
    const s1 = makePerson('sailor', a.x, a.y);
    const s2 = makePerson('sailor', b.x, b.y);
    s1.onShip = s2.onShip = true;
    this.city.people.push(cap, s1, s2);
  }

  helmPos() {
    return local(this.ship, -this.ship.len / 2 + 1.1, 0);
  }

  randomSidewalk(minD: number, maxD: number): { x: number; y: number } | null {
    const m = this.city.map;
    const c = this.vehicle ?? this.player;
    for (let tries = 0; tries < 40; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = minD + Math.random() * (maxD - minD);
      const x = Math.floor(c.x + Math.cos(a) * d);
      const y = Math.floor(c.y + Math.sin(a) * d);
      const t = tileAt(m, x, y);
      if (t === T.Sidewalk || t === T.Plaza) return { x: x + 0.5, y: y + 0.5 };
    }
    return null;
  }

  spawnPed(anywhere = false) {
    const pos = anywhere ? this.randomSidewalk(2, 40) : this.randomSidewalk(13, 22);
    if (!pos) return;
    // Tim's page: more stealers
    const p = makePerson(Math.random() < (this.smart ? STEALER_CHANCE * SMART : STEALER_CHANCE) ? 'bully' : 'ped', pos.x, pos.y);
    if (p.kind === 'bully' && this.smart) {
      // 2x more smart and harder: twice the health, quicker on their feet
      p.hp = p.maxHp = p.maxHp * SMART;
      p.speed *= 1.3;
    }
    this.city.people.push(p);
  }

  spawnTraffic(kind: 'car' | 'bus', anywhere = false) {
    const c = this.vehicle ?? this.player;
    for (let tries = 0; tries < 30; tries++) {
      const horiz = Math.random() < 0.5;
      const base = pick(ROAD_BASES);
      const pos = ROAD_FIRST + 2 + Math.random() * (ROAD_LAST - ROAD_FIRST - 2);
      const sign = Math.random() < 0.5 ? 1 : -1;
      const dir = horiz ? { x: sign, y: 0 } : { x: 0, y: sign };
      const lane = base + (sign > 0 ? (horiz ? 1.5 : 0.5) : horiz ? 0.5 : 1.5);
      const x = horiz ? pos : lane;
      const y = horiz ? lane : pos;
      // stay away from intersections and the player
      const along = horiz ? x : y;
      if (ROAD_BASES.some((b) => Math.abs(along - (b + 1)) < 2)) continue;
      const d = Math.hypot(x - c.x, y - c.y);
      if (!anywhere && (d < 14 || d > 30)) continue;
      if (anywhere && (d < 5 || d > 30)) continue;
      if (this.city.vehicles.some((o) => Math.hypot(o.x - x, o.y - y) < 5)) continue;
      const v = makeVehicle(kind, x, y, Math.atan2(dir.y, dir.x));
      v.driver = 'ai';
      v.dir = dir;
      v.lane = lane;
      v.speed = 3;
      this.city.vehicles.push(v);
      return;
    }
  }

  spawnCop(onRoad = false, calm = false): Person | undefined {
    const c = this.vehicle ?? this.player;
    const police = this.city.map.spawns.police.reduce((a, b) => (dist(a, c) < dist(b, c) ? a : b));
    let pos = this.randomSidewalk(9, 15);
    if (!pos || Math.random() < 0.2) pos = dist(police, c) < 25 ? police : pos;
    if (!pos) return;
    if (onRoad) {
      const v = makeVehicle('cop', pos.x, pos.y, Math.atan2(c.y - pos.y, c.x - pos.x));
      // put the car on the nearest road
      const rp = this.nearestRoad(pos.x, pos.y);
      if (!rp) return;
      v.x = rp.x;
      v.y = rp.y;
      v.driver = 'cop';
      this.city.vehicles.push(v);
      return;
    }
    const p = makePerson('cop', pos.x, pos.y, this.mult);
    p.hostile = !calm;
    this.city.people.push(p);
    return p;
  }

  nearestRoad(x: number, y: number) {
    const m = this.city.map;
    for (let r = 0; r < 6; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const tx = Math.floor(x) + dx;
          const ty = Math.floor(y) + dy;
          if (tileAt(m, tx, ty) === T.Road) return { x: tx + 0.5, y: ty + 0.5 };
        }
    return null;
  }

  spawnArmy(kind: 'army' | 'tank') {
    const c = this.vehicle ?? this.player;
    // Arrive along a road from the far side.
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2;
      const rp = this.nearestRoad(c.x + Math.cos(a) * 18, c.y + Math.sin(a) * 18);
      if (!rp) continue;
      const v = makeVehicle(kind, rp.x, rp.y, Math.atan2(c.y - rp.y, c.x - rp.x));
      v.driver = 'army';
      v.troops = kind === 'army' ? 3 + Math.min(3, copLevel(this.time) - 1) : 0;
      this.city.vehicles.push(v);
      this.banner(kind === 'army' ? 'The army is coming!' : 'A TANK is rolling in!', '#c5e1a5');
      sfx('alarm');
      return;
    }
  }

  // ---------- world queries ----------

  canWalk(p: Person, x: number, y: number): boolean {
    const r = 0.26;
    const m = this.scene.map;
    const inVent = p.kind === 'player' && !!this.heroOf(p)?.inVent;
    const ship = this.scene === this.city ? this.ship : null;
    for (const [ox, oy] of [
      [-r, -r],
      [r, -r],
      [-r, r],
      [r, r],
    ]) {
      const px = x + ox;
      const py = y + oy;
      const onDeck = ship !== null && inRect(ship, px, py, -0.2);
      if (p.onShip) {
        if (!onDeck) return false;
        continue;
      }
      if (onDeck) continue;
      const t = tileAt(m, px, py);
      // you can stand on crates and counters once you've jumped high enough
      if (p.kind === 'player' && !inVent && isPlatform(t) && p.z >= m.heights[idx(m, Math.floor(px), Math.floor(py))] - 0.12) continue;
      if (!walkable(t, inVent)) return false;
    }
    return true;
  }

  movePerson(p: Person, dx: number, dy: number): boolean {
    let ok = true;
    if (dx !== 0) {
      if (this.canWalk(p, p.x + dx, p.y)) p.x += dx;
      else ok = false;
    }
    if (dy !== 0) {
      if (this.canWalk(p, p.x, p.y + dy)) p.y += dy;
      else ok = false;
    }
    return ok;
  }

  canDrive(v: Vehicle, x: number, y: number, angle: number): boolean {
    const m = this.scene.map;
    for (const c of corners(v, x, y, angle)) {
      const t = tileAt(m, c.x, c.y);
      if (v.kind === 'ship' ? t !== T.Water : !drivable(t)) return false;
    }
    if (v.kind !== 'ship' && inRect(this.ship, x, y, 0.3)) return false;
    return true;
  }

  hostilesNear(r: number): number {
    const c = this.vehicle ?? this.player;
    let n = 0;
    for (const p of this.scene.people)
      if (p.hostile && !p.ally && p.ko === 0 && !p.gone && p.kind !== 'bully' && dist(p, c) < r) n++;
    for (const v of this.scene.vehicles)
      if ((v.driver === 'cop' || v.driver === 'army') && !v.gone && dist(v, c) < r) n++;
    return n;
  }

  // ---------- crime ----------

  /** Is a police officer close enough to see what you just did? */
  copSees(): boolean {
    if (this.scene !== this.city) return false;
    const c = this.vehicle ?? this.player;
    for (const p of this.city.people) if (p.kind === 'cop' && p.ko === 0 && dist(p, c) < 11) return true;
    for (const v of this.city.vehicles) if (v.kind === 'cop' && v.driver === 'cop' && dist(v, c) < 13) return true;
    return false;
  }

  /** Police only get angry when they see a crime; big crimes (bank, ship) always count. */
  crime(n: number, why: string, big = false) {
    if (!big && !this.copSees()) return;
    if (this.onDuty) {
      if (!big) {
        // cops on the job get a warning for little things
        if (this.crimeCd <= 0) this.banner("Careful, officer! Cops don't do that.", '#90caf9');
        this.crimeCd = 6;
        return;
      }
      this.endShift(false);
      this.banner("You're fired for today! Cops don't rob banks.", '#ffab91');
    }
    // Tim's page: in 2 players only the one the cops saw gets chased
    this.cur.bad = true;
    if (!big && this.crimeCd > 0) return;
    this.crimeCd = 6;
    const before = this.wanted;
    this.wanted = Math.min(5, this.wanted + n);
    this.calm = 0;
    if (this.wanted > before) {
      this.banner(`${why} ${'★'.repeat(this.wanted)}`, '#ffd54f');
      sfx('siren');
    }
    for (const p of this.city.people) if (p.kind === 'cop' && p.ko === 0 && !p.ally) p.hostile = true;
  }

  clearWanted() {
    this.wanted = 0;
    this.calm = 0;
    for (const h of this.heroes) h.bad = false;
    for (const p of this.city.people) {
      if (p.ally) continue;
      if (p.kind === 'cop' || p.kind === 'grenider' || p.kind === 'heater' || p.kind === 'lazor') {
        p.hostile = false;
        p.chase = 0;
      }
    }
    for (const v of this.city.vehicles) if (v.driver === 'cop' || v.driver === 'army') v.leaving = true;
  }

  // ---------- player actions ----------

  setOutfit(id: string | null) {
    if (id && !this.owned.has(id)) return;
    if (id === this.wearing) id = null;
    this.wearing = id;
    sfx('cloth');
    if (this.wanted > 0) {
      if (this.disguiseCd > 0) {
        this.banner('Wait a bit before changing again.', '#ffcc80');
      } else if (this.hostilesNear(7) > 0) {
        this.banner('They saw you change! Get out of sight first.', '#ffab91');
      } else {
        this.wanted = Math.max(0, this.wanted - 2);
        this.disguiseCd = 30;
        this.banner(this.wanted === 0 ? 'Disguise worked! The cops lost you.' : 'Disguise worked! Fewer cops now.', '#a5d6a7');
        for (const p of this.city.people) if (p.hostile && p.kind !== 'bully' && p.ko === 0 && Math.random() < 0.7) this.say(p, pick(LOST_LINES));
        if (this.wanted === 0) this.clearWanted();
      }
    }
    this.onSave?.();
  }

  buy(id: string): string {
    const item = SHOP_ITEMS.find((i) => i.id === id);
    if (!item) return '';
    const level = this.upgrades[id] ?? 0;
    const price = item.kind === 'upgrade' ? item.price * (level + 1) : item.price;
    if (item.kind === 'upgrade' && level >= (item.max ?? 1)) return 'Already maxed out!';
    if ((item.kind === 'tool' || item.kind === 'disguise' || item.kind === 'weapon') && this.owned.has(id)) return 'You already have it.';
    if (item.kind === 'heal' && this.player.hp >= this.player.maxHp) return "You're not hungry.";
    if (this.money < price) return 'Not enough money!';
    this.money -= price;
    sfx('cash');
    if (item.kind === 'upgrade') {
      this.upgrades[id] = level + 1;
      this.applyUpgrades();
      if (id === 'vest') this.player.hp = this.player.maxHp;
    } else if (item.kind === 'heal') {
      this.player.hp = this.player.maxHp;
    } else {
      this.owned.add(id);
    }
    this.onSave?.();
    return `Bought ${item.name}!`;
  }

  priceOf(id: string): number {
    const item = SHOP_ITEMS.find((i) => i.id === id)!;
    return item.kind === 'upgrade' ? item.price * ((this.upgrades[id] ?? 0) + 1) : item.price;
  }

  lotDeal(kind: 'rent' | 'buy'): string {
    const price = kind === 'rent' ? RENT_PRICE : BUY_PRICE;
    if (kind === 'buy' && this.ownsCar) return 'You already own a car! Call it from your phone.';
    if (this.money < price) return 'Not enough money!';
    this.money -= price;
    sfx('cash');
    const pl = this.player;
    const drop = this.city.map.spawns.lotDrop.reduce((a, b) => (dist(a, pl) < dist(b, pl) ? a : b));
    const v = makeVehicle(kind === 'buy' ? 'sports' : 'car', drop.x, drop.y, 0);
    if (kind === 'buy') {
      v.mine = true;
      v.color = '#d81b60';
      this.ownsCar = true;
      this.myCar = v;
    } else {
      v.rental = RENT_SECONDS;
      v.color = '#26a69a';
    }
    this.city.vehicles.push(v);
    if (this.cur.id === 0) this.menu = null;
    this.enterVehicle(v);
    this.onSave?.();
    return '';
  }

  callMyCar(silent = false) {
    if (!this.ownsCar) return;
    if (this.scene !== this.city) {
      this.banner('Go outside first.', '#ffcc80');
      return;
    }
    if (this.myCar && !this.myCar.gone && this.myCar.broken === 0 && this.vehicle === this.myCar) return;
    if (this.myCar) this.myCar.gone = true;
    const c = this.player;
    const rp = this.nearestRoad(c.x, c.y) ?? { x: c.x, y: c.y };
    const v = makeVehicle('sports', rp.x, rp.y, 0);
    v.mine = true;
    v.color = '#d81b60';
    this.myCar = v;
    this.city.vehicles.push(v);
    if (!silent) {
      this.banner('Your car is here!', '#a5d6a7');
      sfx('horn');
    }
  }

  enterVehicle(v: Vehicle) {
    this.vehicle = v;
    v.driver = 'player';
    this.player.x = v.x;
    this.player.y = v.y;
    sfx('door');
  }

  exitVehicle() {
    const v = this.vehicle;
    if (!v) return;
    if (v.kind === 'ship') {
      const h = this.helmPos();
      this.player.x = h.x;
      this.player.y = h.y;
      v.driver = 'none';
      v.speed = 0;
      this.vehicle = null;
      return;
    }
    const tries = [
      [0, v.wid / 2 + 0.5],
      [0, -v.wid / 2 - 0.5],
      [v.len / 2 + 0.5, 0],
      [-v.len / 2 - 0.5, 0],
      [0, v.wid / 2 + 1.2],
      [0, -v.wid / 2 - 1.2],
    ];
    for (const [lx, ly] of tries) {
      const p = local(v, lx, ly);
      if (this.canWalk(this.player, p.x, p.y)) {
        this.player.x = p.x;
        this.player.y = p.y;
        v.driver = 'none';
        this.vehicle = null;
        sfx('door');
        return;
      }
    }
    this.banner("No room to get out here!", '#ffcc80');
  }

  grabDriver(v: Vehicle) {
    v.driver = 'none';
    v.speed = 0;
    const d = makePerson('driver', v.x, v.y);
    this.lift = { t: 0.7, driver: d, car: v };
    this.scene.people.push(d);
    d.z = 1;
    sfx('lift');
    this.crime(1, 'Car stolen!');
  }

  punch() {
    const pl = this.player;
    if (pl.attackCd > 0 || this.vehicle || this.lift) return;
    pl.attackCd = 0.33;
    pl.punch = 0.2;
    sfx('swing');
    const dmg = this.punchDmg;
    let best: Person | null = null;
    let bestD = 1.25;
    for (const p of this.scene.people) {
      if (p === pl || p.ko > 0 || p.gone || p.z > 0.8 !== pl.z > 0.8) continue;
      const d = dist(p, pl);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    // Tim's page: you can hurt the other players (and they can hurt you)
    const other = this.heroes
      .filter((h) => h !== this.cur && !h.vehicle && !h.overlay && !h.inVent && dist(h.player, pl) < Math.min(bestD, 1.1))
      .sort((a, b) => dist(a.player, pl) - dist(b.player, pl))[0];
    if (other) {
      this.hurtHero(other, dmg * 0.6, pl.x, pl.y);
      return;
    }
    if (best) {
      this.hitPerson(best, dmg, pl.x, pl.y, true);
      return;
    }
    // break houses, stealer huts and archer towers
    if (this.scene === this.city && !this.inVent) {
      const st = structureAt(this.city.map, pl.x + pl.fx * 0.75, pl.y + pl.fy * 0.75);
      if (st) {
        this.fx('text', pl.x + pl.fx * 0.7, pl.y + pl.fy * 0.7, 1.2, 'THUD!', '#ffcc80');
        sfx('punch');
        this.hitStructure(st, dmg * 0.6, true);
        return;
      }
    }
    for (const v of this.scene.vehicles) {
      if (v.gone || v.kind === 'ship' || v.driver === 'player') continue;
      if (inRect(v, pl.x + pl.fx * 0.6, pl.y + pl.fy * 0.6, 0.35)) {
        this.hitVehicle(v, dmg * 0.6);
        this.fx('text', pl.x + pl.fx * 0.6, pl.y + pl.fy * 0.6, 1, 'BONK!', '#ffeb3b');
        if (v.driver === 'cop' || v.kind === 'tank' || v.kind === 'army') this.crime(1, 'You punched a police car!');
        return;
      }
    }
  }

  fireFlamer(dt: number) {
    if (!this.owned.has('flamer') || this.vehicle || this.inVent || this.lift) return;
    const pl = this.player;
    pl.punch = 0.1;
    this.flameT -= dt;
    while (this.flameT <= 0) {
      this.flameT += 0.04;
      const a = Math.atan2(pl.fy, pl.fx) + (Math.random() - 0.5) * 0.45;
      this.scene.shots.push({
        kind: 'flame',
        x: pl.x + pl.fx * 0.4,
        y: pl.y + pl.fy * 0.4,
        z: pl.z + 0.8,
        vx: Math.cos(a) * 6,
        vy: Math.sin(a) * 6,
        vz: 0.4,
        t: 0.45,
        dmg: 4,
        mine: true,
        by: this.cur.id,
      });
    }
    if (Math.random() < dt * 6) sfx('flame');
  }

  /** A player's flame touching someone: cartoon "HOT!", no gore. */
  flameHit(s: Shot) {
    for (const h of this.heroes) {
      if (h === this.cur || h.overlay || h.inVent || dist(this.heroPos(h), s) > 0.5) continue;
      s.t = 0;
      if (h.player.burn <= 0) {
        h.player.burn = 0.5;
        this.hurtHero(h, s.dmg * 2, h.player.x, h.player.y);
      }
      return;
    }
    for (const p of this.scene.people) {
      if (p === this.player || p.ko > 0 || p.gone || p.ally || dist(p, s) > 0.5) continue;
      p.hp -= s.dmg;
      p.hit = 0.12;
      s.t = 0;
      if (p.burn <= 0) {
        p.burn = 0.7;
        this.fx('text', p.x, p.y, 1.8 + p.z, pick(['HOT!', 'YOW!', 'TOASTY!', 'OUCH!']), '#ffab40');
        // same reactions as getting punched, without the knockback
        const hp = p.hp;
        this.hitPerson(p, 0, p.x, p.y, true, true);
        p.hp = hp;
      }
      if (p.hp <= 0) this.knockOut(p);
      return;
    }
    for (const v of this.scene.vehicles) {
      if (v.gone || v.kind === 'ship' || v.driver === 'player') continue;
      if (inRect(v, s.x, s.y, 0.1)) {
        this.hitVehicle(v, s.dmg * 0.6);
        s.t = 0;
        if (v.driver === 'cop' || v.kind === 'tank' || v.kind === 'army') this.crime(1, 'You torched a police car!');
        return;
      }
    }
  }

  hitPerson(p: Person, dmg: number, fromX: number, fromY: number, byPlayer: boolean, quiet = false) {
    p.hp -= dmg;
    p.hit = 0.25;
    if (!quiet) {
      const d = Math.hypot(p.x - fromX, p.y - fromY) || 1;
      p.kx = ((p.x - fromX) / d) * 4;
      p.ky = ((p.y - fromY) / d) * 4;
      this.fx('text', p.x, p.y, 1.6 + p.z, pick(['POW!', 'BAM!', 'WHAM!', 'BOP!']), '#ffeb3b');
      sfx('punch');
    }
    if (p.sleeping) {
      p.sleeping = false;
      this.alarm = true;
    }
    if (byPlayer) {
      switch (p.kind) {
        case 'ped':
        case 'driver':
          p.flee = 5;
          if (Math.random() < 0.5) this.say(p, pick(['Ow!', 'Help!', 'Hey!', 'Rude!']));
          this.crime(1, 'A cop saw that!');
          break;
        case 'bully':
          // a liked hero gets no fight back: they just run
          if (this.cop.liked) p.flee = Math.max(p.flee, 3);
          else p.hostile = true;
          break;
        case 'cop':
          this.crime(1, 'You punched a cop!');
          p.hostile = true;
          break;
        case 'guard':
          this.alarm = true;
          break;
        case 'captain':
        case 'sailor':
          for (const q of this.city.people) if (q.onShip) q.hostile = true;
          break;
      }
    }
    if (p.hp <= 0) {
      if (byPlayer && p.kind === 'bully' && this.onDuty) this.jailPerson(p, true);
      else {
        if (byPlayer && p.kind === 'bully') this.bust();
        this.knockOut(p);
      }
    }
  }

  knockOut(p: Person) {
    p.ko = p.kind === 'ped' || p.kind === 'bully' || p.kind === 'driver' ? 7 : p.kind === 'buddy' ? 4 : 5;
    p.hostile = false;
    p.say = '';
    this.fx('text', p.x, p.y, 2, 'KO!', '#ff8a65', 1.1, 1.3);
    this.giveBack(p);
    if ((p.kind === 'ped' || p.kind === 'bully') && Math.random() < 0.6) {
      const cash = 5 + Math.floor(Math.random() * (p.kind === 'bully' ? 60 : 25));
      this.money += cash;
      this.fx('text', p.x, p.y, 2.6, `+$${cash}`, '#a5d6a7', 1.2);
      sfx('coin');
    }
    if (p.kind === 'cop') {
      // beat a cop and they drop their lunch money (more as cops get tougher)
      const cash = Math.round((50 + Math.floor(Math.random() * 51)) * p.mult);
      this.money += cash;
      this.fx('text', p.x, p.y, 2.6, `+$${cash}`, '#a5d6a7', 1.4, 1.2);
      sfx('cash');
      this.onSave?.();
    }
    if (p.kind === 'captain') {
      this.captainDown = true;
      this.crime(2, 'You beat the captain!', true);
      this.banner('The ship is yours! Go to the wheel at the back.', '#80deea');
      for (const q of this.city.people)
        if (q.onShip && q !== p && q.ko === 0) {
          this.say(q, 'Abandon ship!');
          q.hostile = false;
          q.flee = 1.2;
        }
    }
  }

  hitVehicle(v: Vehicle, dmg: number) {
    if (v.kind === 'ship' || v.broken > 0) return;
    v.hp -= dmg;
    v.hit = 0.2;
    if (v.hp <= 0) {
      v.broken = 1;
      v.speed = 0;
      this.fx('boom', v.x, v.y, 0.5, '', '#ffb74d', 0.8, 1.4);
      this.fx('text', v.x, v.y, 1.6, v.kind === 'tank' ? 'TANK DOWN!' : 'CLUNK!', '#ffcc80', 1.2, 1.2);
      sfx('boom');
      const rider = this.heroes.find((h) => h.vehicle === v);
      if (rider)
        this.as(rider, () => {
          this.exitVehicle();
          this.banner(this.multi ? `Player ${rider.id + 1}'s ride broke down!` : 'Your ride broke down!', '#ffab91');
        });
      if (v.driver === 'cop' || v.driver === 'army') {
        v.driver = 'none';
        v.leaving = false;
      }
      if (v === this.myCar) this.banner('Your car broke. Call a new one from your phone.', '#ffcc80');
    }
  }

  damagePlayer(dmg: number, big = true) {
    if (this.overlay) return;
    const v = this.vehicle;
    if (v && v.kind !== 'ship') {
      this.hitVehicle(v, dmg);
      return;
    }
    if (big) {
      if (this.invuln > 0) return;
      this.invuln = 0.45;
    }
    this.player.hp -= dmg;
    this.player.hit = 0.25;
    this.regen = 0;
    if (big) sfx('hurt');
    if (this.player.hp <= 0) this.playerDown();
  }

  playerDown() {
    const busted = (this.wanted > 0 && this.cur.bad) || this.scene === this.bank;
    const lose = Math.floor(this.money * (busted ? 0.5 : 0.1));
    this.money -= lose;
    this.overlay = {
      title: busted ? 'BUSTED!' : 'KNOCKED OUT!',
      sub: lose > 0 ? `${this.multi ? 'Your team' : 'You'} dropped $${lose}. Back home you go.` : 'Back home you go.',
      t: 3,
    };
    if (this.multi) this.banner(`Player ${this.cur.id + 1} got ${busted ? 'busted' : 'knocked out'}!`, '#ffab91');
    sfx('busted');
    // in 2 player mode the friend gets kicked out of the bank too
    if (this.scene !== this.city) this.leaveBank(false);
    this.dropHero(this.cur);
    if (busted) {
      for (const b of this.city.people)
        if (b.kind === 'buddy' && !b.gone) {
          b.gone = true;
          this.jailed = Math.min(MAX_JAILED, this.jailed + 1);
          this.banner(`${b.name} got sent back to jail.`, '#ffab91');
        }
    }
    const s = this.city.map.spawns.player[0];
    this.player.x = s.x + this.cur.id;
    this.player.y = s.y;
    this.player.hp = this.player.maxHp;
    this.player.ko = 0;
    // in 2 players the cops keep chasing your friend if they did something bad too
    if (this.heroes.some((h) => h !== this.cur && h.bad)) this.cur.bad = false;
    else this.clearWanted();
    this.city.people = this.city.people.filter((p) => !['cop', 'grenider', 'heater', 'lazor'].includes(p.kind) || dist(p, s) > 20);
    this.city.vehicles = this.city.vehicles.filter((v) => !(v.driver === 'cop' || v.driver === 'army' || (v.kind === 'tank' && v.broken === 0)));
    this.city.shots = [];
    this.onSave?.();
  }

  /** Let go of cars, drivers and vents before a robber is moved somewhere else. */
  dropHero(h: Hero) {
    if (h.vehicle) {
      h.vehicle.driver = 'none';
      h.vehicle.speed = 0;
      h.vehicle = null;
    }
    if (h.lift) {
      h.lift.driver.z = 0;
      h.lift.driver.flee = 4;
      h.lift = null;
    }
    h.inVent = false;
    h.player.z = 0;
    h.player.vz = 0;
    h.player.air = h.player.land = 0;
    h.player.kx = h.player.ky = 0;
    h.ground = 0;
  }

  /** Put every robber at (x, y), side by side. */
  placeHeroes(x: number, y: number) {
    this.heroes.forEach((h, i) => {
      this.dropHero(h);
      h.player.x = x + [0, 0.8, -0.8, 1.6][i];
      h.player.y = y;
      if (i && !this.canWalk(h.player, h.player.x, y)) h.player.x = x;
    });
    this.cam = { x, y };
  }

  enterBank(doorX: number, doorY: number) {
    // banks have two door tiles side by side; name the bank by its left one
    const m = this.city.map;
    const left = m.places.get(idx(m, doorX - 1, doorY)) === 'bank' ? doorX - 1 : doorX;
    this.bankId = `${left},${doorY}`;
    this.bankReturn = { x: left + 1, y: doorY + 1.5 };
    this.bank = { map: buildBank(this.cop.spy), people: [], vehicles: [], shots: [], fx: [] };
    for (const g of this.bank.map.spawns.guards) {
      const p = makePerson('guard', g.x, g.y);
      this.bank.people.push(p);
    }
    for (const g of this.bank.map.spawns.sleepers) {
      const p = makePerson('guard', g.x, g.y);
      p.sleeping = true;
      this.bank.people.push(p);
    }
    this.alarm = false;
    this.scene = this.bank;
    const e = this.bank.map.spawns.entry[0];
    this.placeHeroes(e.x, e.y);
    sfx('door');
    this.banner(
      this.vaultT > 0
        ? 'The vault is empty right now. Come back later.'
        : this.cop.spy
          ? "Spy mode: the guards won't notice you. Twice the crates and lasers, so don't touch the lasers!"
          : "Sneak past the guards, then jump across the crates. Don't touch the lasers!",
      '#fff59d',
    );
  }

  /** The platforms of the jail you're in. */
  get course() {
    return this.jail.map.plats ?? COURSE;
  }

  enterJail(doorX: number, doorY: number, no: 1 | 2 = 1) {
    this.bankReturn = { x: doorX + 0.5, y: doorY + 1.5 };
    this.jailNo = no;
    this.jail = { map: buildJail(no === 2 ? COURSE2 : COURSE), people: [], vehicles: [], shots: [], fx: [] };
    this.jailClock = 0;
    this.scene = this.jail;
    const e = this.jail.map.spawns.entry[0];
    this.placeHeroes(e.x, e.y);
    for (const h of this.heroes) h.course = 0;
    sfx('door');
    const locked = no === 2 ? this.jailed2 : this.jailed;
    const n = this.course.length;
    this.banner(
      locked > 0 && !this.onDuty
        ? no === 2
          ? `Your friend is locked up in the 2nd jail. Only ${n} platforms to break them out!`
          : `${locked} stealer${locked === 1 ? ' is' : 's are'} locked up here. Finish all ${n} platforms to break one out!`
        : `${n} platforms to the golden trophy. Fall in the pit and you start over!`,
      '#fff59d',
    );
  }

  /** Just landed (or standing) on something in the jail. */
  jailLand(t: number, landed: boolean) {
    const pl = this.player;
    const m = this.jail.map;
    const h = this.cur;
    if (t === T.Pit && pl.z <= 0.02) {
      // fell in the pit: back to the start
      const s = m.spawns.start[0];
      this.fx('text', pl.x, pl.y, 0.8, 'WHOOPS!', '#ffab91', 1.1, 1.2);
      sfx('splash');
      pl.x = s.x + [0, 0.8, -0.8, 0.4][h.id];
      pl.y = s.y;
      pl.z = 0;
      pl.vz = 0;
      pl.kx = pl.ky = 0;
      if (h.course > 0) this.banner(`${this.multi ? `Player ${h.id + 1} fell` : 'You fell'} at platform ${h.course}. Back to the start!`, '#ffab91');
      h.course = 0;
      return;
    }
    // springy pads throw you up high
    if (t === T.Bounce) {
      pl.vz = 9;
      sfx('boing');
      this.fx('text', pl.x, pl.y, pl.z + 1.4, 'BOING!', '#ff8a80', 0.6);
    }
    const n = m.course?.[idx(m, Math.floor(pl.x), Math.floor(pl.y))] ?? 0;
    if (n > h.course && (landed || n === h.course + 1)) {
      h.course = n;
      const total = this.course.length;
      const done = n === total;
      this.fx('text', pl.x, pl.y, pl.z + 2, done ? 'FINISH!' : `${n}/${total}`, done ? '#ffd54f' : '#fff', 1, done ? 1.5 : 1);
      sfx(done ? 'cash' : 'coin');
      if (done) this.banner(`You made it across all ${total} platforms! Grab the trophy!`, '#ffd54f');
    }
  }

  winTrophy() {
    const prize = this.jailNo === 2 ? 250 : 1000;
    this.money += prize;
    this.trophyT = 60;
    this.cur.course = 0;
    const pl = this.player;
    this.fx('text', pl.x, pl.y, 2.4, `+$${prize}`, '#a5d6a7', 1.6, 1.5);
    this.banner(`${this.multi ? `Player ${this.cur.id + 1} won` : 'You won'} the golden trophy! +$${prize}`, '#ffd54f');
    sfx('cash');
    // ...and you can break someone out, who helps you afterwards
    const hasBuddy = this.city.people.some((b) => b.kind === 'buddy' && !b.gone);
    if (this.onDuty) this.banner("Cops don't break people out of jail!", '#90caf9');
    else if (this.jailNo === 2 && this.jailed2 > 0 && !hasBuddy && !this.breakoutPending) {
      this.jailed2--;
      this.breakoutPending = true;
      this.banner('You unlocked the cell! Your friend is breaking out with you. Head for the exit!', '#ffcc80');
    } else if (this.jailNo === 1 && this.jailed > 0 && !hasBuddy && !this.breakoutPending) {
      this.jailed--;
      this.breakoutPending = true;
      this.banner('You unlocked a cell! Someone is breaking out with you. Head for the exit!', '#ffcc80');
    }
    this.onSave?.();
  }

  leaveBank(cops = true) {
    const fromJail = this.scene === this.jail;
    this.scene = this.city;
    const e = this.bankReturn;
    this.placeHeroes(e.x, e.y);
    sfx('door');
    if (fromJail && this.breakoutPending) {
      this.breakoutPending = false;
      const b = makePerson('buddy', e.x + 0.8, e.y + 0.6);
      if (!this.canWalk(b, b.x, b.y)) {
        b.x = e.x;
        b.y = e.y;
      }
      this.city.people.push(b);
      if (this.jailNo === 2) b.name = this.jail2Name || b.name;
      this.say(b, 'Thanks for breaking me out! I will help you now.', 3);
      this.banner(
        `You broke ${b.name} out of jail! The cops aren't mad at you, but they will chase ${b.name} to put them in the 2nd jail. Help them get away!`,
        '#ffcc80',
      );
      this.copsChaseBuddy(b);
    }
    if (cops && this.wanted > 0) for (let i = 0; i < 2; i++) this.spawnCop();
  }

  /** Cops nearby, plus two more, go after the one you broke out. */
  copsChaseBuddy(b: Person) {
    for (const c of this.city.people)
      if (c.kind === 'cop' && c.ko === 0 && !c.gone && !c.perp && dist(c, b) < 20) {
        c.perp = b;
        c.perpT = 0;
      }
    for (let i = 0; i < 2; i++) {
      const c = this.spawnCop(false, true);
      if (c) {
        c.perp = b;
        c.perpT = 0;
      }
    }
  }

  /** A cop caught the one you broke out: off to the 2nd jail. */
  jail2Person(b: Person) {
    b.gone = true;
    this.jailed2 = Math.min(MAX_JAILED, this.jailed2 + 1);
    this.jail2Name = b.name;
    for (const c of this.city.people) if (c.perp === b) c.perp = null;
    this.fx('smoke', b.x, b.y, 0.3, '', '#ddd', 0.6);
    this.fx('text', b.x, b.y, 2.2, 'TO JAIL 2!', '#90caf9', 1.3, 1.2);
    this.banner(`The cops caught ${b.name} and put them in the 2nd jail. Only ${COURSE2.length} platforms to break them out!`, '#90caf9');
    sfx('unlock');
    this.onSave?.();
  }

  robVault() {
    this.money += VAULT_CASH;
    this.vaultT = VAULT_REFILL;
    if (this.cop.spy && !this.alarm) {
      // a spy slips the cash out and nobody notices
      this.fx('text', this.player.x, this.player.y, 2.4, `+$${VAULT_CASH}`, '#a5d6a7', 1.6, 1.5);
      this.banner(`Spy job done: $${VAULT_CASH}, and nobody noticed. Sneak back out!`, '#a5d6a7');
      sfx('cash');
      this.onSave?.();
      return;
    }
    this.alarm = true;
    this.fx('text', this.player.x, this.player.y, 2.4, `+$${VAULT_CASH}`, '#a5d6a7', 1.6, 1.5);
    this.banner(`You grabbed $${VAULT_CASH}! The alarm is ringing!`, '#a5d6a7');
    sfx('cash');
    sfx('alarm');
    this.crime(3, 'Bank robbed!', true);
    for (const h of this.heroes) h.bad = true; // everyone in the bank was in on it
    this.onSave?.();
  }

  // ---------- stealers, jail and the cop job ----------

  /** Once you can work in a tank, the stealers get 2x more smart and harder. */
  get smart() {
    return this.cop.tank;
  }

  /** A bully who just hurt you grabs some of your money and runs. Cops who saw it go after them. */
  bullySteal(p: Person) {
    const cap = this.smart ? STEAL_MAX * SMART : STEAL_MAX;
    const amount = Math.min(Math.floor(this.money), cap, Math.max(STEAL_MIN, Math.floor(this.money * STEAL_SHARE)));
    if (amount <= 0) return;
    this.money -= amount;
    p.stolen += amount;
    p.hostile = false;
    p.flee = 8;
    this.say(p, pick(STOLE_LINES));
    const pl = this.player;
    this.fx('text', pl.x, pl.y, 2.4, `-$${amount}`, '#ff8a80', 1.2);
    let seen = false;
    for (const c of this.city.people) {
      if (c.kind !== 'cop' || c.ko > 0 || c.gone || (c.hostile && this.wanted > 0)) continue;
      if (dist(c, pl) < COP_SEE_STEAL) {
        c.perp = p;
        c.perpT = 0;
        this.say(c, pick(['Stop, thief!', 'I saw that!', "You're going to jail!"]));
        seen = true;
      }
    }
    this.banner(seen ? `A stealer took $${amount}! A cop saw it!` : `A stealer took $${amount}! Get it back!`, seen ? '#90caf9' : '#ffab91');
    if (seen) sfx('siren');
    for (const b of this.city.people) if (b.kind === 'buddy' && !b.gone && b.ko === 0) b.perp = p;
  }

  /**
   * A stealer (once you're liked) sneaks up on a towns person and grabs their money.
   * Returns true while they're busy with it.
   */
  townSteal(p: Person, toward: (x: number, y: number) => void): boolean {
    const m = p.mark;
    if (!m || m.gone || m.ko > 0 || m.kind !== 'ped' || dist(m, p) > 14) {
      p.mark = null;
      if (p.attackCd > 0 || p.townLoot > 0) return false;
      let best: Person | null = null;
      let bd = 10;
      for (const q of this.city.people) {
        if (q.kind !== 'ped' || q.ko > 0 || q.gone || q.flee > 0) continue;
        const d = dist(q, p);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      p.mark = best;
      return !!best;
    }
    if (dist(m, p) > 0.8) {
      toward(m.x, m.y);
      return true;
    }
    // grab!
    const amount = TOWN_STEAL_MIN + Math.floor(Math.random() * (TOWN_STEAL_MAX - TOWN_STEAL_MIN + 1));
    p.townLoot += amount;
    p.mark = null;
    p.flee = 8;
    p.attackCd = 12;
    m.flee = 4;
    this.say(m, pick(TOWN_ROBBED_LINES), 3);
    this.say(p, pick(STOLE_LINES));
    this.fx('text', m.x, m.y, 2.4, `-$${amount}`, '#ff8a80', 1.2);
    for (const c of this.city.people) {
      if (c.kind !== 'cop' || c.ko > 0 || c.gone || c.perp || (c.hostile && this.wanted > 0)) continue;
      if (dist(c, m) < COP_SEE_STEAL) {
        c.perp = p;
        c.perpT = 0;
        this.say(c, pick(['Stop, thief!', 'I saw that!']));
      }
    }
    if (this.heroDist(m) < 16) this.banner(`A stealer robbed a towns person of $${amount}! Catch them!`, '#ffcc80');
    return true;
  }

  /** Money a stealer was carrying comes back to you. */
  giveBack(p: Person) {
    if (p.townLoot > 0) {
      this.fx('text', p.x, p.y, 3.2, `$${p.townLoot} back to the towns person!`, '#a5d6a7', 1.4);
      p.townLoot = 0;
    }
    if (p.stolen <= 0) return;
    this.money += p.stolen;
    this.fx('text', p.x, p.y, 2.8, `+$${p.stolen} back!`, '#a5d6a7', 1.4);
    sfx('coin');
    p.stolen = 0;
  }

  /** Off to jail: the stealer is gone, your money comes back, and on the job you get paid. */
  jailPerson(p: Person, byPlayer: boolean) {
    p.gone = true;
    p.hostile = false;
    this.fx('smoke', p.x, p.y, 0.3, '', '#ddd', 0.6);
    this.fx('text', p.x, p.y, 2.2, 'TO JAIL!', '#90caf9', 1.3, 1.2);
    this.giveBack(p);
    this.jailed = Math.min(MAX_JAILED, this.jailed + 1);
    for (const c of this.scene.people) if (c.perp === p) c.perp = null;
    if (byPlayer) this.bust();
    if (byPlayer && this.onDuty) {
      const pay = (this.vehicle && this.vehicle === this.copTank) || this.inArmy ? COP_TANK_PAY : COP_PAY;
      this.money += pay;
      this.cop.catches++;
      this.lastActive = this.time;
      this.fx('text', p.x, p.y, 3, `Caught! +$${pay}`, '#ffd54f', 1.4, 1.2);
      sfx('cash');
      this.onSave?.();
    } else sfx('unlock');
  }

  startShift() {
    if (this.wanted > 0) {
      this.clearWanted();
      this.banner('You turn yourself in... and the cops give you a job instead!', '#90caf9');
    } else this.banner(this.cop.everCop ? 'Back on duty, cop!' : 'You got a job: COP! Catch the stealers (punch them) for money.', '#90caf9');
    this.cur.duty = true;
    if (this.cur.id === 0) this.cop.onDuty = true;
    this.cop.everCop = true;
    this.shiftActive = 0;
    this.lastActive = this.time;
    sfx('unlock');
    this.onSave?.();
  }

  endShift(paid = true) {
    if (!this.onDuty) return;
    this.cur.duty = false;
    if (this.cur.id === 0) this.cop.onDuty = false;
    const pay = paid ? Math.round(this.shiftActive * COP_SHIFT_PAY) : 0;
    this.shiftActive = 0;
    if (this.copTank) {
      const t = this.copTank;
      for (const h of this.heroes) if (h.vehicle === t) this.as(h, () => this.exitVehicle());
      t.gone = true;
      this.copTank = null;
    }
    if (paid) {
      this.money += pay;
      this.banner(`Shift over. Your pay: $${pay}.`, '#a5d6a7');
      if (pay > 0) sfx('cash');
    }
    this.onSave?.();
  }

  isWorking() {
    return this.time - this.lastActive < COP_ACTIVE_GRACE;
  }

  updateCopJob(dt: number) {
    const c = this.cop;
    if (!this.heroes.some((h) => h.duty)) return;
    c.duty += dt;
    if (this.isWorking()) {
      c.active += dt;
      this.shiftActive += dt;
      // a minute of real work counts as helping
      if (Math.floor(c.active / 60) > Math.floor((c.active - dt) / 60)) c.help++;
    }
  }

  /** You took down a stealer: count it toward your next rank. */
  bust() {
    this.cop.busted++;
    this.cop.help++;
    this.checkRanks();
    this.onSave?.();
  }

  /** Stealers left to take down before the next rank, and what it is (null once you're a spy). */
  nextRank(): { left: number; name: string } | null {
    const ranks: [number, string][] = [
      [RANK_LIKED, 'liked'],
      [RANK_SHIRT, 't-shirt'],
      [RANK_SUIT, 'cop suit'],
      [RANK_ARMY, 'army'],
      [RANK_SPY, 'spy'],
    ];
    for (const [at, name] of ranks) if (this.cop.busted < at) return { left: at - this.cop.busted, name };
    return null;
  }

  /** Tim's second page: the more stealers you take down, the more you get. */
  checkRanks() {
    const c = this.cop;
    const reward = (text: string) => {
      this.banner(text, '#ffd54f');
      sfx('cash');
      for (const p of this.city.people) if (p.kind === 'cop' && p.ko === 0 && this.heroDist(p) < 14) this.say(p, 'Here you go!', 3);
    };
    if (!c.liked && c.busted >= RANK_LIKED) {
      c.liked = true;
      for (const p of this.city.people) if (p.kind === 'bully') p.hostile = false;
      reward(`${RANK_LIKED} stealers down! Everyone likes you now. Stealers won't steal from you any more... but they will steal from towns people. Stop them!`);
    }
    if (!c.gear && c.busted >= RANK_SHIRT) {
      c.gear = c.wearGear = true;
      reward('2 more! The cops give you a t-shirt, navy green patterned glasses and a hat. You lose the mask (for now).');
    }
    if (!c.suit && c.busted >= RANK_SUIT) {
      c.suit = c.wearGear = true;
      reward('You got a real COP SUIT: shirt, hat, shorts and a badge!');
    }
    if (!c.tank && c.busted >= RANK_ARMY) {
      c.tank = true;
      reward('You can join the ARMY (or work in a TANK). Pick on your phone, get it at the Police Station. But the stealers just got 2x more smart and harder!');
    }
    if (!c.spy && c.busted >= RANK_SPY) {
      c.spy = true;
      reward('You are a SPY now! Rob any bank without the guards noticing, but it has twice the parkour. Touch a laser and they will!');
    }
  }

  /** What a calm cop says when you walk by. It gets nicer the more (and more steadily) you work. */
  copLine(): string {
    const c = this.cop;
    if (!c.everCop) return pick(['Evening.', 'Stay out of trouble!', 'Nice day for a walk.', 'Hello, citizen.', 'Need a job? Come by the station!']);
    const steady = c.duty > 0 ? c.active / c.duty : 0;
    if (c.gear && steady >= 0.7) return 'Great job, you will be a great cop!';
    if (c.active >= 90 && steady >= 0.6) return pick(COP_NICE_LINES);
    return 'Keep working or else!';
  }

  /** 0 = stern, 1 = big smile. The farther you go and the more you work, the more cops smile when you walk near. */
  copSmile(): number {
    return clamp(this.cop.busted / RANK_ARMY, 0, 1);
  }

  /** In the army you fight on foot with a net blaster. */
  get inArmy() {
    return this.onDuty && this.cop.tank && this.cop.ride === 'army';
  }


  getCopTank(shells = false) {
    if (this.copTank && !this.copTank.gone && this.copTank.broken === 0) {
      this.banner('Your tank is parked nearby.', '#c5e1a5');
      return;
    }
    const pl = this.player;
    const rp = this.nearestRoad(pl.x, pl.y + 2) ?? { x: pl.x, y: pl.y + 2 };
    const v = makeVehicle('tank', rp.x, rp.y, 0);
    v.color = shells ? '#55663a' : '#2f4b45';
    v.mine = true;
    v.shells = shells;
    this.copTank = v;
    this.city.vehicles.push(v);
    this.enterVehicle(v);
    this.banner(
      shells
        ? 'Raid time! FIRE (F) shoots shells: knock down stealer huts and archer towers. S calls troops.'
        : 'Tank time! FIRE (F) shoots nets at stealers. Catches pay double.',
      '#c5e1a5',
    );
    sfx('cannon');
  }

  fireNet() {
    const v = this.vehicle;
    if (v && v === this.copTank) {
      if (v.fireCd > 0) return;
      v.fireCd = 0.6;
      const a = v.turret;
      const mz = local({ ...v, angle: a }, v.len * 0.6, 0);
      if (v.shells) {
        v.fireCd = 1.2;
        this.scene.shots.push({ kind: 'shell', x: mz.x, y: mz.y, z: 0.9, vx: Math.cos(a) * 9, vy: Math.sin(a) * 9, vz: 0, t: 1.1, dmg: 40, mine: true, by: this.cur.id });
        sfx('cannon');
      } else this.scene.shots.push({ kind: 'net', x: mz.x, y: mz.y, z: 0.9, vx: Math.cos(a) * 10, vy: Math.sin(a) * 10, vz: 0, t: 1, dmg: 0, mine: true, by: this.cur.id });
    } else if (!v && this.inArmy) {
      // army: a net blaster on foot
      const pl = this.player;
      if (pl.attackCd > 0) return;
      pl.attackCd = 0.5;
      pl.punch = 0.15;
      this.scene.shots.push({ kind: 'net', x: pl.x + pl.fx * 0.4, y: pl.y + pl.fy * 0.4, z: 0.9, vx: pl.fx * 9, vy: pl.fy * 9, vz: 0, t: 0.9, dmg: 0, mine: true, by: this.cur.id });
    } else return;
    this.lastActive = this.time;
    sfx('throw');
  }

  netHit(s: Shot) {
    for (const p of this.scene.people) {
      if (p.kind !== 'bully' || p.ko > 0 || p.gone || dist(p, s) > 0.6) continue;
      s.t = 0;
      p.hp -= p.maxHp / SMART + 1; // smart ones take 2 nets
      p.hit = 0.25;
      this.fx('text', p.x, p.y, 1.8, 'NET!', '#e0f2f1');
      if (p.hp <= 0) this.jailPerson(p, true);
      else p.flee = 4;
      return;
    }
  }

  /** The one you broke out of jail: follows you and goes after anyone who steals from you. */
  updateBuddy(p: Person, dt: number) {
    const h = this.nearestHero(p.x, p.y);
    const me = this.heroPos(h);
    const d = dist(p, me);
    if (this.scene !== this.city) return;
    if (d > 16) {
      p.x = me.x + 0.8;
      p.y = me.y + 0.8;
      if (!this.canWalk(p, p.x, p.y)) {
        p.x = me.x;
        p.y = me.y;
      }
    }
    // a bully having a go at you? that's the one
    if (!p.perp)
      for (const b of this.city.people)
        if (b.kind === 'bully' && b.ko === 0 && !b.gone && (b.hostile || b.stolen > 0) && dist(b, me) < 7) {
          p.perp = b;
          p.perpT = 0;
          this.say(p, pick(BUDDY_LINES));
          break;
        }
    if (this.wanted > 0 && !p.perp) {
      // the cops are chasing you: lure the closest one away
      let cop: Person | null = null;
      let cd = 9;
      for (const c of this.city.people)
        if (c.kind === 'cop' && c.hostile && c.ko === 0 && !c.gone && dist(c, me) < cd) {
          cd = dist(c, me);
          cop = c;
        }
      if (cop) {
        const dc = dist(p, cop) || 1;
        if (dc > 3.5) this.stepToward(p, (cop.x - p.x) / dc, (cop.y - p.y) / dc, p.speed * 1.2, dt);
        else this.stepToward(p, (p.x - me.x) / (d || 1), (p.y - me.y) / (d || 1), p.speed, dt);
        if (p.sayCd <= 0) {
          this.say(p, pick(["Over here, coppers!", "Can't catch me!", 'Run, I got this!']));
          p.sayCd = 6;
        }
        return;
      }
    }
    const t = p.perp;
    if (t && (t.gone || t.ko > 0 || (p.perpT += dt) > 12)) p.perp = null;
    if (p.perp) {
      const tt = p.perp;
      const dd = dist(p, tt) || 1;
      if (dd > 0.8) this.stepToward(p, (tt.x - p.x) / dd, (tt.y - p.y) / dd, p.speed, dt);
      else if (p.attackCd <= 0) {
        p.attackCd = 0.6;
        p.punch = 0.2;
        this.hitPerson(tt, 22, p.x, p.y, false);
        if (tt.ko > 0) this.say(p, 'Got your money back!');
      }
      return;
    }
    if (d > 1.8) {
      const k = d > 5 ? 1.3 : 1;
      this.stepToward(p, (me.x - p.x) / d, (me.y - p.y) / d, p.speed * k, dt);
    } else p.moving = false;
    if (p.sayCd <= 0 && d < 2.5 && Math.random() < dt * 0.05) {
      this.say(p, pick(['Nice day!', "Where to, boss?", 'I got your back.']));
      p.sayCd = 20;
    }
  }

  // ---------- Tim's 4th page: hacks, backup, army weapons, breaking buildings ----------

  /** Secret hack (Shift+H, or Shift+H then a number): catch that many stealers instantly. */
  hack(n: number): number {
    n = clamp(Math.floor(n), 0, 20);
    if (n <= 0) return 0;
    if (this.scene !== this.city) {
      this.banner('Hacks only work out in the city.', '#ffcc80');
      return 0;
    }
    const me = this.vehicle ?? this.player;
    const near = this.city.people.filter((p) => p.kind === 'bully' && !p.gone).sort((a, b) => dist(a, me) - dist(b, me));
    let caught = 0;
    for (const p of near.slice(0, n)) {
      this.zapCatch(p);
      caught++;
    }
    // not enough stealers around? the hack finds more
    while (caught < n) {
      const pos = this.randomSidewalk(3, 10) ?? { x: me.x, y: me.y };
      const b = makePerson('bully', pos.x, pos.y);
      this.city.people.push(b);
      this.zapCatch(b);
      caught++;
    }
    this.banner(`Secret hack! You caught ${n} stealer${n === 1 ? '' : 's'}!`, '#b388ff');
    return caught;
  }

  zapCatch(p: Person) {
    this.fx('text', p.x, p.y, 2.8, 'HACKED!', '#b388ff', 1.2, 1.1);
    this.jailPerson(p, true);
  }

  /** S: a cop calls more cops, a soldier calls troops. They raid the stealers (and any bad guy). */
  callBackup(): boolean {
    const h = this.cur;
    if (!h.duty) {
      this.banner('Only cops and soldiers can call for backup. Get a job at the Police Station or the Army base.', '#ffcc80');
      return false;
    }
    if (this.scene !== this.city) {
      this.banner('Go outside first.', '#ffcc80');
      return false;
    }
    if (h.callCd > 0) {
      this.banner(`Backup is busy. Try again in ${Math.ceil(h.callCd)}s.`, '#ffcc80');
      return false;
    }
    h.callCd = CALL_COOLDOWN;
    const army = this.inArmy || (this.vehicle !== null && this.vehicle === this.copTank && this.vehicle.shells);
    if (army) {
      const c = this.vehicle ?? this.player;
      let ok = false;
      for (let tries = 0; tries < 30 && !ok; tries++) {
        const a = Math.random() * Math.PI * 2;
        const rp = this.nearestRoad(c.x + Math.cos(a) * 16, c.y + Math.sin(a) * 16);
        if (!rp) continue;
        const v = makeVehicle('army', rp.x, rp.y, Math.atan2(c.y - rp.y, c.x - rp.x));
        v.driver = 'ally';
        v.color = '#4e6b3a';
        v.troops = 4;
        v.caller = h.id;
        this.city.vehicles.push(v);
        ok = true;
      }
      if (!ok) for (let i = 0; i < 4; i++) this.spawnAlly(pick(['grenider', 'heater', 'lazor'] as const));
      this.banner('Troops are on the way! They will raid the stealers.', '#c5e1a5');
    } else {
      for (let i = 0; i < 3; i++) this.spawnAlly('cop');
      this.banner('Backup is coming! The cops will raid the stealers.', '#90caf9');
    }
    sfx('siren');
    this.lastActive = this.time;
    return true;
  }

  spawnAlly(kind: 'cop' | 'grenider' | 'heater' | 'lazor', at?: { x: number; y: number }): boolean {
    const p = makePerson(kind, 0, 0, Math.max(1, this.mult));
    const c = this.vehicle ?? this.player;
    const spots = [at, this.randomSidewalk(5, 10), this.randomSidewalk(2, 6), { x: c.x + 1, y: c.y }, { x: c.x - 1, y: c.y }, { x: c.x, y: c.y + 1 }];
    const pos = spots.find((s) => s && this.canWalk(p, s.x, s.y));
    if (!pos) return false;
    p.x = pos.x;
    p.y = pos.y;
    p.home = { x: pos.x, y: pos.y };
    p.ally = true;
    p.caller = this.cur.id;
    p.life = 90;
    p.hp = p.maxHp = p.maxHp * 1.5;
    this.say(p, pick(ALLY_LINES));
    this.city.people.push(p);
    return true;
  }

  /** The truck that brings your troops: drives to you, drops them off and leaves. */
  allyTruckAI(v: Vehicle, dt: number) {
    const caller = this.heroes.find((h) => h.id === v.caller) ?? this.heroes[0];
    const target = this.heroPos(caller);
    const d = dist(v, target);
    if (this.scene !== this.city) return;
    if (v.leaving) {
      const a = Math.atan2(v.y - target.y, v.x - target.x);
      v.angle += clamp(angDiff(v.angle, a), -2 * dt, 2 * dt);
      v.speed += clamp(6 - v.speed, -10 * dt, 5 * dt);
      if (!this.moveVehicle(v, dt, false)) v.angle += 1.5 * dt;
      if (d > 28) v.gone = true;
      return;
    }
    v.dropT += dt;
    const close = d < 7 || v.dropT > 7; // stuck behind houses? drop them off where it is
    if (v.backT > 0 && !close) {
      v.backT -= dt;
      v.speed = -3;
      v.angle += 1.8 * dt;
      this.moveVehicle(v, dt, false);
      return;
    }
    if (!close) {
      const a = Math.atan2(target.y - v.y, target.x - v.x);
      v.angle += clamp(angDiff(v.angle, a), -2.4 * dt, 2.4 * dt);
      v.speed += clamp(5 - v.speed, -12 * dt, 6 * dt);
      if (!this.moveVehicle(v, dt, false) || v.stuck > 0.6) {
        v.backT = 0.7;
        v.stuck = 0;
      }
      return;
    }
    v.speed = 0;
    v.fireCd -= dt;
    if (v.fireCd <= 0 && v.troops > 0) {
      v.fireCd = 0.45;
      v.troops--;
      const s = local(v, -v.len / 2 + 0.4 + Math.random(), v.wid / 2 + 0.5);
      const prev = this.cur;
      this.cur = caller;
      this.spawnAlly(pick(['grenider', 'heater', 'lazor'] as const), s);
      this.cur = prev;
      if (v.troops === 0) v.leaving = true;
    }
  }

  /** A called-in cop or soldier: catch stealers, fight bad guys, raid stealer bases. */
  updateAlly(p: Person, dt: number) {
    p.life -= dt;
    if (p.life <= 0 || this.scene !== this.city) {
      p.gone = true;
      this.fx('smoke', p.x, p.y, 0.3, '', '#ddd', 0.6);
      return;
    }
    const caller = this.heroes.find((h) => h.id === p.caller) ?? this.heroes[0];
    const me = this.heroPos(caller);
    let tx = 0;
    let ty = 0;
    let bd = 14;
    let tp: Person | null = null;
    let th: Hero | null = null;
    let ts: Structure | null = null;
    let catchIt: Person | null = null;
    for (const q of this.city.people) {
      if (q.kind !== 'bully' || q.gone) continue;
      const d = dist(q, p);
      if (q.ko > 0) {
        if (d < 9 && (!catchIt || d < dist(catchIt, p))) catchIt = q;
        continue;
      }
      if (d < bd) {
        bd = d;
        tp = q;
      }
    }
    for (const h of this.heroes) {
      if (!h.bad || h.duty || h.overlay || h.inVent) continue;
      const hp = this.heroPos(h);
      const d = dist(hp, p);
      if (d < bd) {
        bd = d;
        tp = null;
        th = h;
      }
    }
    if (tp) {
      tx = tp.x;
      ty = tp.y;
    } else if (th) {
      const hp = this.heroPos(th);
      tx = hp.x;
      ty = hp.y;
    } else if (catchIt) {
      tx = catchIt.x;
      ty = catchIt.y;
      bd = dist(catchIt, p);
    } else {
      // raid: the closest hut or tower, then the closest stealer base
      let sd = 16;
      for (const st of this.city.map.structures ?? []) {
        if (st.broken || st.kind === 'house') continue;
        const cx = clamp(p.x, st.x0, st.x1 + 1);
        const cy = clamp(p.y, st.y0, st.y1 + 1);
        const d = Math.hypot(cx - p.x, cy - p.y);
        if (d < sd) {
          sd = d;
          ts = st;
          tx = cx;
          ty = cy;
        }
      }
      bd = sd;
      if (!ts) {
        let best: { x: number; y: number } | null = null;
        let bdd = 60;
        for (const [i, b] of (this.city.map.bases ?? []).entries()) {
          const alive = (this.city.map.structures ?? []).some((st) => st.base === i && !st.broken);
          const d = dist(b, me);
          if (alive && d < bdd) {
            bdd = d;
            best = b;
          }
        }
        const goal = best ?? me;
        const d = dist(goal, p);
        if (d > (best ? 3 : 2.5)) this.stepToward(p, (goal.x - p.x) / d, (goal.y - p.y) / d, p.speed, dt);
        else p.moving = false;
        return;
      }
    }
    if (p.sayCd <= 0 && bd < 10) {
      this.say(p, pick(tp || catchIt ? ['Stop, thief!', 'Freeze, stealer!', 'Got you now!'] : th ? ['Freeze, bad guy!', 'Stop right there!'] : ['Knock it down!', 'Raid!', 'Take the tower!']));
      p.sayCd = 6 + Math.random() * 4;
    }
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.fx = dx / d;
    p.fy = dy / d;
    if (!tp && !th && catchIt) {
      // take a knocked out stealer to jail
      if (d > 1) this.stepToward(p, dx / d, dy / d, p.speed, dt);
      else {
        this.say(p, 'Off to jail!');
        this.jailPerson(catchIt, false);
        this.cop.help++;
      }
      return;
    }
    const ranged = p.kind !== 'cop';
    const want = p.kind === 'grenider' ? 5 : p.kind === 'lazor' ? 6 : p.kind === 'heater' ? 1.6 : 0.8;
    // backup sprints after whoever they're chasing
    if (d > want + 0.4) this.stepToward(p, dx / d, dy / d, p.speed * (d > 2 ? 1.35 : 1), dt);
    else if (ranged && d < want - 1.5) this.stepToward(p, -dx / d, -dy / d, p.speed, dt);
    else p.moving = false;
    if (p.attackCd > 0 || d > want + 2.5) return;
    if (ranged) {
      this.troopAttack(p, { x: tx, y: ty }, 'ally');
      if (p.kind === 'heater') p.attackCd = 0.12;
      return;
    }
    if (d > 1.3) return;
    p.attackCd = 0.8;
    p.punch = 0.2;
    if (tp) {
      this.hitPerson(tp, 20 * p.mult, p.x, p.y, false);
      tp.foe = p;
    } else if (th) {
      const hero = th;
      this.as(hero, () => {
        this.fx('text', hero.player.x, hero.player.y, 1.8, 'POW!', '#ff8a65');
        this.damagePlayer(10);
      });
    } else if (ts) {
      this.fx('text', tx, ty, 1.2, 'THUD!', '#ffcc80');
      this.hitStructure(ts, 15, false);
    }
  }

  /** A player gets hurt by another player. Hitting a friend who did nothing wrong is a crime (if a cop sees). */
  hurtHero(h: Hero, dmg: number, fromX: number, fromY: number) {
    const attacker = this.cur;
    const victim = h.player;
    this.fx('text', victim.x, victim.y, 1.8, pick(['POW!', 'BAM!', 'OOF!']), '#ff8a65');
    sfx('punch');
    if (!(attacker.duty && h.bad)) this.crime(1, `You hit Player ${h.id + 1}!`);
    const d = Math.hypot(victim.x - fromX, victim.y - fromY) || 1;
    this.as(h, () => {
      this.damagePlayer(dmg);
      if (!h.vehicle) {
        victim.kx = ((victim.x - fromX) / d) * 3.5;
        victim.ky = ((victim.y - fromY) / d) * 3.5;
      }
    });
  }

  structCenter(st: Structure) {
    return { x: (st.x0 + st.x1 + 1) / 2, y: (st.y0 + st.y1 + 1) / 2 };
  }

  /** Damage a building. Smashing houses is a crime (if a cop sees). Stealer huts and towers pay. */
  hitStructure(st: Structure, dmg: number, byPlayer: boolean) {
    if (st.broken || dmg <= 0) return;
    st.hp -= dmg;
    st.hit = 0.2;
    if (byPlayer && st.kind === 'house') this.crime(1, 'You smashed a house!');
    if (st.hp > 0) return;
    const m = this.city.map;
    setBroken(m, st, true);
    const c = this.structCenter(st);
    this.fx('boom', c.x, c.y, 0.5, '', '#ffb74d', 0.9, 1.6);
    this.fx('text', c.x, c.y, 2.2, st.kind === 'tower' ? 'TOWER DOWN!' : st.kind === 'hut' ? 'HUT DOWN!' : 'CRASH!', '#ffcc80', 1.3, 1.3);
    for (let i = 0; i < 4; i++) this.fx('smoke', st.x0 + Math.random() * (st.x1 - st.x0 + 1), st.y0 + Math.random() * (st.y1 - st.y0 + 1), 0.4, '', '#bcaaa4', 1.4);
    sfx('boom');
    if (st.kind === 'house') return;
    if (byPlayer) {
      const pay = st.kind === 'tower' ? 120 : 60;
      this.money += pay;
      this.fx('text', c.x, c.y, 3, `+$${pay}`, '#a5d6a7', 1.4);
      this.cop.help++;
    }
    const left = (m.structures ?? []).filter((s) => s.base === st.base && !s.broken).length;
    if (left === 0) {
      this.money += 300;
      this.cop.help += 2;
      this.banner('Stealer base destroyed! +$300', '#ffd54f');
      sfx('cash');
      const b = m.bases?.[st.base];
      if (b) for (const p of this.city.people) if (p.kind === 'bully' && p.ko === 0 && dist(p, b) < 10) p.flee = 6;
    } else this.banner(`${st.kind === 'tower' ? 'Archer tower' : 'Stealer hut'} down! ${left} more in this base.`, '#ffcc80');
    this.onSave?.();
  }

  /** Who an explosion hurts: 'law' (cops and army), 'mine' (a player's), 'ally' (your backup). */
  blast(x: number, y: number, r: number, dmg: number, side: 'law' | 'mine' | 'ally') {
    this.fx('boom', x, y, 0.2, '', '#ffb74d', 0.7, r);
    this.fx('text', x, y, 1.4, 'BOOM!', '#ffcc80', 0.9, 1.2);
    sfx('boom');
    const me = this.cur;
    for (const h of this.heroes) {
      const target = this.heroPos(h);
      if (h.inVent || h.overlay || dist(target, { x, y }) >= r + (h.vehicle ? 0.6 : 0)) continue;
      if (side === 'law' && !h.bad) continue;
      if (side === 'ally' && (!h.bad || h.duty)) continue;
      if (side === 'mine' && h === me) continue;
      if (side === 'mine') this.hurtHero(h, dmg * 0.6, x, y);
      else this.as(h, () => this.damagePlayer(dmg));
    }
    for (const p of this.scene.people) {
      if (p.ko > 0 || p.gone || p.onShip) continue;
      const d = dist(p, { x, y });
      if (d >= r) continue;
      const civ = p.kind === 'ped' || p.kind === 'bully' || p.kind === 'driver';
      if (side === 'mine' && !p.ally) this.hitPerson(p, dmg, x, y, true);
      else if (side === 'ally' && p.kind === 'bully') this.hitPerson(p, dmg, x, y, false);
      else if (civ) {
        p.flee = 4;
        p.kx = ((p.x - x) / (d || 1)) * 5;
        p.ky = ((p.y - y) / (d || 1)) * 5;
      }
    }
    if (this.scene !== this.city) return;
    const seen = new Set<Structure>();
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) > r + 0.5) continue;
        const st = structureAt(this.city.map, tx, ty);
        if (st) seen.add(st);
      }
    for (const st of seen) {
      if (side === 'ally' && st.kind === 'house') continue;
      this.hitStructure(st, dmg * 1.5, side === 'mine');
    }
  }

  /** In the army you pick your weapon (on the phone, or Q). */
  setWeapon(id: string) {
    const w = ARMY_WEAPONS.find((a) => a.id === id);
    if (!w) return;
    this.cur.weapon = w.id;
    if (this.cur.id === 0) this.cop.weapon = w.id;
    this.banner(`Weapon: ${w.name}`, '#c5e1a5');
    sfx('cloth');
    this.onSave?.();
  }

  cycleWeapon() {
    const i = ARMY_WEAPONS.findIndex((a) => a.id === this.cur.weapon);
    this.setWeapon(ARMY_WEAPONS[(i + 1) % ARMY_WEAPONS.length].id);
  }

  /** Fire your army weapon on foot. */
  fireArmy(dt: number) {
    const pl = this.player;
    const by = this.cur.id;
    const w = this.cur.weapon;
    if (w === 'flame') {
      pl.punch = 0.1;
      this.flameT -= dt;
      while (this.flameT <= 0) {
        this.flameT += 0.04;
        const a = Math.atan2(pl.fy, pl.fx) + (Math.random() - 0.5) * 0.45;
        this.scene.shots.push({ kind: 'flame', x: pl.x + pl.fx * 0.4, y: pl.y + pl.fy * 0.4, z: pl.z + 0.8, vx: Math.cos(a) * 6.5, vy: Math.sin(a) * 6.5, vz: 0.4, t: 0.5, dmg: 5, mine: true, by });
      }
      if (Math.random() < dt * 6) sfx('flame');
      this.lastActive = this.time;
      return;
    }
    if (pl.attackCd > 0) return;
    pl.punch = 0.15;
    if (w === 'net') {
      pl.attackCd = 0.5;
      this.scene.shots.push({ kind: 'net', x: pl.x + pl.fx * 0.4, y: pl.y + pl.fy * 0.4, z: 0.9, vx: pl.fx * 9, vy: pl.fy * 9, vz: 0, t: 0.9, dmg: 0, mine: true, by });
      sfx('throw');
    } else if (w === 'laser') {
      pl.attackCd = 0.3;
      this.scene.shots.push({ kind: 'laser', x: pl.x + pl.fx * 0.4, y: pl.y + pl.fy * 0.4, z: 0.9, vx: pl.fx * 12, vy: pl.fy * 12, vz: 0, t: 0.8, dmg: 14, mine: true, by });
      sfx('laser');
    } else {
      pl.attackCd = 1.1;
      const flight = 0.9;
      this.scene.shots.push({ kind: 'grenade', x: pl.x, y: pl.y, z: 1, vx: (pl.fx * 5) / flight, vy: (pl.fy * 5) / flight, vz: 5.5, t: 3, dmg: 30, mine: true, by });
      sfx('throw');
    }
    this.lastActive = this.time;
  }

  /** A player's shot flying through the world. */
  mineShot(s: Shot, dt: number) {
    const m = this.scene.map;
    const t = tileAt(m, s.x, s.y);
    if (s.kind === 'grenade') {
      s.vz -= 12 * dt;
      s.z += s.vz * dt;
    }
    const wall = !walkable(t, false) && t !== T.Water;
    if (s.kind === 'grenade' || s.kind === 'shell') {
      const hitSomeone =
        s.kind === 'shell' &&
        (this.scene.people.some((p) => p.ko === 0 && !p.gone && !p.ally && p.kind !== 'ped' && p.kind !== 'driver' && dist(p, s) < 0.6) ||
          this.heroes.some((h) => h !== this.cur && !h.overlay && dist(this.heroPos(h), s) < 0.6));
      if ((s.kind === 'grenade' && s.z <= 0) || wall || hitSomeone || s.t <= 0) {
        this.blast(s.x, s.y, s.kind === 'shell' ? 1.8 : 1.6, s.dmg, 'mine');
        s.t = 0;
      }
      return;
    }
    if (wall) {
      const st = this.scene === this.city ? structureAt(this.city.map, s.x, s.y) : null;
      if (st && (s.kind === 'flame' || s.kind === 'laser')) this.hitStructure(st, s.dmg, true);
      s.t = 0;
      return;
    }
    if (s.kind === 'net') this.netHit(s);
    else if (s.kind === 'laser') this.laserHit(s);
    else this.flameHit(s);
  }

  /** A player's laser zap. */
  laserHit(s: Shot) {
    for (const h of this.heroes) {
      if (h === this.cur || h.overlay || h.inVent || dist(this.heroPos(h), s) > 0.5) continue;
      s.t = 0;
      this.hurtHero(h, s.dmg, s.x - s.vx * 0.05, s.y - s.vy * 0.05);
      return;
    }
    for (const p of this.scene.people) {
      if (p === this.player || p.ko > 0 || p.gone || p.ally || dist(p, s) > 0.5) continue;
      s.t = 0;
      this.fx('text', p.x, p.y, 1.8, 'ZAP!', '#80deea');
      this.hitPerson(p, s.dmg, s.x - s.vx * 0.05, s.y - s.vy * 0.05, true, true);
      return;
    }
    for (const v of this.scene.vehicles) {
      if (v.gone || v.kind === 'ship' || v.driver === 'player') continue;
      if (inRect(v, s.x, s.y, 0.1)) {
        this.hitVehicle(v, s.dmg * 0.6);
        s.t = 0;
        if (v.driver === 'cop' || v.kind === 'tank' || v.kind === 'army') this.crime(1, 'You zapped a police car!');
        return;
      }
    }
  }

  /** Shots fired by your backup: they only hurt stealers, bad guys and stealer buildings. */
  allyShot(s: Shot, dt: number) {
    const m = this.scene.map;
    if (s.kind === 'grenade') {
      s.vz -= 12 * dt;
      s.z += s.vz * dt;
      if (s.z <= 0) {
        this.blast(s.x, s.y, 1.5, s.dmg, 'ally');
        s.t = 0;
      }
      return;
    }
    const t = tileAt(m, s.x, s.y);
    if (!walkable(t, false) && t !== T.Water) {
      const st = this.scene === this.city ? structureAt(this.city.map, s.x, s.y) : null;
      if (st && st.kind !== 'house') this.hitStructure(st, s.dmg * 1.5, false);
      s.t = 0;
      return;
    }
    for (const p of this.scene.people) {
      if (p.kind !== 'bully' || p.ko > 0 || p.gone || dist(p, s) > 0.5) continue;
      this.hitPerson(p, s.dmg, s.x - s.vx * 0.05, s.y - s.vy * 0.05, false, s.kind === 'flame');
      s.t = 0;
      return;
    }
    for (const h of this.heroes) {
      if (!h.bad || h.duty || h.overlay || h.inVent || dist(this.heroPos(h), s) > 0.45) continue;
      this.as(h, () => this.damagePlayer(s.dmg, s.kind === 'laser'));
      s.t = 0;
      return;
    }
  }

  /** Arrows from the archer towers: they hit cops, soldiers and anyone the stealers don't like. */
  arrowShot(s: Shot, dt: number) {
    const m = this.scene.map;
    s.z = Math.max(0.6, s.z + s.vz * dt);
    const i = idx(m, Math.floor(s.x), Math.floor(s.y));
    if (tileAt(m, s.x, s.y) !== T.Water && !walkable(tileAt(m, s.x, s.y), false) && (m.heights[i] || 1) > s.z) {
      s.t = 0;
      return;
    }
    for (const h of this.heroes) {
      if (h.overlay || h.inVent || !this.stealersHate(h) || dist(this.heroPos(h), s) > 0.45) continue;
      const hp = this.heroPos(h);
      this.as(h, () => this.damagePlayer(s.dmg));
      this.fx('text', hp.x, hp.y, 1.6, 'THWACK!', '#d7ccc8');
      s.t = 0;
      return;
    }
    for (const p of this.scene.people) {
      if (!p.ally || p.ko > 0 || p.gone || dist(p, s) > 0.45) continue;
      p.hp -= s.dmg;
      p.hit = 0.2;
      if (p.hp <= 0) this.knockOut(p);
      s.t = 0;
      return;
    }
  }

  /** Stealers (and their towers) go after cops, soldiers, and robbers they don't like yet. */
  stealersHate(h: Hero) {
    return h.duty || !this.cop.liked;
  }

  /** The closest spot next to a house, for a scared villager to run inside. */
  houseNear(p: Person): { x: number; y: number } | null {
    const m = this.city.map;
    let best: { x: number; y: number } | null = null;
    let bd = 13;
    const px = Math.floor(p.x);
    const py = Math.floor(p.y);
    for (let y = py - 12; y <= py + 12; y++)
      for (let x = px - 12; x <= px + 12; x++) {
        const st = structureAt(m, x, y);
        if (!st || st.kind !== 'house') continue;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const t = tileAt(m, x + dx, y + dy);
          if (!walkable(t, false) || t === T.Road) continue;
          const d = Math.hypot(x + dx + 0.5 - p.x, y + dy + 0.5 - p.y);
          if (d < bd) {
            bd = d;
            best = { x: x + dx + 0.5, y: y + dy + 0.5 };
          }
        }
      }
    return best;
  }

  /** Every 10 minutes the cops level up. If you helped enough, you get stronger and tougher too. */
  levelUpBoost() {
    const c = this.cop;
    if (c.help >= HELP_FOR_BOOST && c.boost < MAX_BOOST) {
      c.boost++;
      this.applyUpgrades();
      for (const h of this.heroes) h.player.hp = h.player.maxHp;
      this.banner(`You helped the cops enough, so you leveled up too! Stronger and tougher (power ${c.boost}).`, '#ffd54f');
      sfx('cash');
    } else if (c.everCop && c.boost < MAX_BOOST) {
      this.banner(`Help the cops more (${c.help}/${HELP_FOR_BOOST}) to level up with them next time.`, '#90caf9');
    }
    c.help = 0;
    this.onSave?.();
  }

  /** Stealer bases: stealers come out, archer towers shoot, broken buildings get rebuilt later. */
  updateBases(dt: number) {
    const m = this.city.map;
    for (const st of m.structures ?? []) {
      st.hit = Math.max(0, st.hit - dt);
      const c = this.structCenter(st);
      if (st.broken) {
        st.brokenT += dt;
        if (st.brokenT > 180 && this.heroDist(c) > 24) setBroken(m, st, false);
        continue;
      }
      if (st.kind !== 'tower' || this.heroDist(c) > 26) continue;
      st.fireCd -= dt;
      if (st.fireCd > 0) continue;
      st.fireCd = 2.2;
      let target: { x: number; y: number } | null = null;
      let bd = 9;
      for (const h of this.heroes) {
        if (h.overlay || h.inVent || !this.stealersHate(h)) continue;
        const hp = this.heroPos(h);
        if (dist(hp, c) < bd) {
          bd = dist(hp, c);
          target = hp;
        }
      }
      for (const p of this.city.people)
        if (p.ally && p.ko === 0 && dist(p, c) < bd) {
          bd = dist(p, c);
          target = p;
        }
      if (!target) continue;
      const d = dist(target, c) || 1;
      const sp = 10;
      const tt = d / sp + 0.15;
      this.scene.shots.push({ kind: 'arrow', x: c.x, y: c.y, z: st.h, vx: ((target.x - c.x) / d) * sp, vy: ((target.y - c.y) / d) * sp, vz: (0.9 - st.h) / (d / sp), t: tt, dmg: 7, side: 'stealer' });
      sfx('throw');
    }
    for (const [i, b] of (m.bases ?? []).entries()) {
      if (this.heroDist(b) > 34) continue;
      if (!(m.structures ?? []).some((st) => st.base === i && !st.broken)) continue;
      b.spawnT -= dt;
      if (b.spawnT > 0) continue;
      b.spawnT = 8;
      const near = this.city.people.filter((p) => p.kind === 'bully' && !p.gone && dist(p, b) < 9).length;
      if (near >= BASE_STEALERS) continue;
      const p = makePerson('bully', b.x, b.y);
      for (let k = 0; k < 8 && !this.canWalk(p, p.x, p.y); k++) {
        p.x = b.x + (Math.random() - 0.5) * 6;
        p.y = b.y + (Math.random() - 0.5) * 6;
      }
      if (!this.canWalk(p, p.x, p.y)) continue;
      if (this.smart) {
        p.hp = p.maxHp = p.maxHp * SMART;
        p.speed *= 1.3;
      }
      this.city.people.push(p);
    }
  }

  // ---------- hints / use ----------

  computeHint(): Hint | null {
    const pl = this.player;
    const m = this.scene.map;
    if (this.lift) return null;
    const v = this.vehicle;
    if (v) {
      if (v.kind === 'ship') return { text: 'Steer the ship on the water', label: 'Leave wheel', act: () => this.exitVehicle() };
      return { text: '', label: 'Get out', act: () => this.exitVehicle() };
    }
    const tx = Math.floor(pl.x);
    const ty = Math.floor(pl.y);
    // nearby tiles
    let near: { t: number; x: number; y: number; d: number } | null = null;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        const t = tileAt(m, x, y);
        if (t === T.Door || t === T.Grate || t === T.Locked || t === T.Vault || t === T.Trophy) {
          const d = Math.hypot(x + 0.5 - pl.x, y + 0.5 - pl.y);
          const prio = t === T.Grate ? -0.2 : 0;
          if (d < 1.25 && (!near || d + prio < near.d)) near = { t, x, y, d: d + prio };
        }
      }
    if (this.inVent) {
      if (tileAt(m, pl.x, pl.y) === T.Grate)
        return { text: 'You are hiding in the vent', label: 'Climb out', act: () => this.toggleVent() };
      return { text: 'Crawling through the vent. The guards cannot see you.', label: '', act: null };
    }
    if (near) {
      const i = idx(m, near.x, near.y);
      if (near.t === T.Door) {
        const place = m.places.get(i);
        if (place === 'bank') return { text: 'The Bank', label: 'Go in', act: () => this.enterBank(near.x, near.y) };
        if (place === 'jail') return { text: 'The Jail: a HUGE parkour course', label: 'Go in', act: () => this.enterJail(near.x, near.y) };
        if (place === 'jail2')
          return {
            text: this.jailed2 > 0 ? 'Jail 2: your friend is locked up here (4 platforms)' : 'Jail 2: a little parkour course',
            label: 'Go in',
            act: () => this.enterJail(near.x, near.y, 2),
          };
        if (place === 'exit') return { text: this.scene === this.jail ? 'Leave the jail' : 'Leave the bank', label: 'Go out', act: () => this.leaveBank() };
        if (place === 'shop') return { text: 'Tools, disguises and upgrades', label: 'Shop', act: () => this.openMenu('shop') };
        if (place === 'lot') return { text: 'Rent or buy a car', label: 'Car lot', act: () => this.openMenu('lot') };
        if (place === 'army') {
          const c = this.cop;
          if (!c.tank) return { text: `Army base: take down ${RANK_ARMY - c.busted} more stealers to join the army`, label: '', act: null };
          if (!this.onDuty || c.ride !== 'army')
            return {
              text: 'Army base: join the army. Pick your weapon on the phone, S calls troops.',
              label: 'Join army',
              act: () => {
                c.ride = 'army';
                if (!this.onDuty) this.startShift();
                this.banner(`You joined the army! FIRE uses your ${ARMY_WEAPONS.find((w) => w.id === this.cur.weapon)?.name}. Q or the phone changes it. S calls troops.`, '#c5e1a5');
              },
            };
          if (!this.copTank || this.copTank.gone || this.copTank.broken > 0)
            return { text: 'Army base: take a tank and raid the stealer bases', label: 'Get tank', act: () => this.getCopTank(true) };
          return { text: 'Army base: your tank is out. S calls troops.', label: '', act: null };
        }
        if (place === 'police') {
          if (!this.onDuty)
            return { text: this.wanted > 0 ? 'Police Station: turn yourself in and get a cop job' : 'Police Station: get a job as a cop', label: 'Cop job', act: () => this.startShift() };
          if (this.cop.tank && this.cop.ride === 'tank' && (!this.copTank || this.copTank.gone || this.copTank.broken > 0) && this.cur.id === 0)
            return { text: 'Police Station: your tank is ready (switch to the army on your phone)', label: 'Get tank', act: () => this.getCopTank() };
          return { text: `Police Station: end your shift (pay $${Math.round(this.shiftActive * COP_SHIFT_PAY)})`, label: 'Clock out', act: () => this.endShift() };
        }
        if (place === 'home')
          return {
            text: 'Home sweet home',
            label: 'Rest',
            act: () => {
              if (this.wanted > 0) this.banner("Can't rest with cops after you!", '#ffab91');
              else {
                this.player.hp = this.player.maxHp;
                this.banner('All rested up!', '#a5d6a7');
              }
            },
          };
      }
      if (near.t === T.Grate) {
        if (!this.hasTool) return { text: 'A vent. You need a screwdriver or wrench (from the Shop).', label: '', act: null };
        return { text: 'A vent grate', label: 'Into vent', act: () => this.toggleVent() };
      }
      if (near.t === T.Locked) {
        if (!this.hasTool) return { text: 'Locked! You need a screwdriver or wrench.', label: '', act: null };
        return {
          text: 'A locked door',
          label: 'Unlock',
          act: () => {
            m.tiles[i] = T.Floor;
            m.heights[i] = 0;
            m.restricted[i] = 1;
            sfx('unlock');
            if (!this.cop.spy && this.scene.people.some((g) => g.kind === 'guard' && !g.sleeping && g.ko === 0 && dist(g, pl) < 7)) {
              this.alarm = true;
              this.banner('A guard saw you!', '#ffab91');
            }
          },
        };
      }
      if (near.t === T.Trophy) {
        const pt = this.cur;
        // the trophy sits next to platform 34, so you have to finish the course to reach it
        if (this.trophyT > 0) return { text: `Trophy won! Try again in ${Math.ceil(this.trophyT)}s`, label: '', act: null };
        if (pt.course < this.course.length) return { text: `The golden trophy! Get here by jumping across all ${this.course.length} platforms.`, label: '', act: null };
        return { text: 'The golden trophy!', label: 'Grab it!', act: () => this.winTrophy() };
      }
      if (near.t === T.Vault) {
        if (this.vaultT > 0) return { text: `The vault is empty. It refills in ${Math.ceil(this.vaultT / 60)} min.`, label: '', act: null };
        return { text: 'The VAULT!', label: 'Steal!', act: () => this.robVault() };
      }
    }
    // ship wheel
    if (this.scene === this.city && dist(pl, this.helmPos()) < 1.3) {
      if (!this.captainDown) return { text: 'Defeat the captain to take the ship!', label: '', act: null };
      if (this.ship.driver === 'player') return { text: 'Your friend is steering!', label: '', act: null };
      return { text: 'The ship wheel', label: 'Drive ship', act: () => this.enterVehicle(this.ship) };
    }
    // vehicles
    let car: Vehicle | null = null;
    let carD = 1.9;
    for (const v of this.scene.vehicles) {
      if (v.gone || v.kind === 'ship' || (v.kind === 'tank' && v !== this.copTank) || v.broken > 0) continue;
      if (v.driver === 'cop' || v.driver === 'army' || v.driver === 'ally' || v.driver === 'player') continue;
      const d = inRect(v, pl.x, pl.y, 0.9) ? 0.5 : dist(v, pl);
      if (d < carD) {
        car = v;
        carD = d;
      }
    }
    if (car) {
      const c = car;
      if (c.driver === 'ai') return { text: 'Pick up the driver and take the car', label: 'Steal car', act: () => this.grabDriver(c) };
      if (c.lot)
        return {
          text: 'A car for sale',
          label: 'Steal car',
          act: () => {
            c.lot = false;
            this.crime(1, 'You stole from the car lot!');
            this.enterVehicle(c);
          },
        };
      return { text: c.rental > 0 ? `Rental: ${Math.ceil(c.rental)}s left` : c.mine ? 'Your car' : '', label: 'Get in', act: () => this.enterVehicle(c) };
    }
    return null;
  }

  toggleVent() {
    const pl = this.player;
    if (!this.inVent) {
      const g = this.findTile(T.Grate, pl.x, pl.y, 1.4);
      if (!g) return;
      pl.x = g.x + 0.5;
      pl.y = g.y + 0.5;
      this.inVent = true;
      sfx('vent');
    } else {
      this.inVent = false;
      sfx('vent');
    }
  }

  findTile(t: number, x: number, y: number, r: number) {
    const m = this.scene.map;
    let best: { x: number; y: number } | null = null;
    let bd = r;
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (tileAt(m, tx, ty) !== t) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d < bd) {
          bd = d;
          best = { x: tx, y: ty };
        }
      }
    return best;
  }

  // ---------- update ----------

  /** inputs[i] belongs to heroes[i]. One player: a single input. */
  update(dt: number, inputs: Input | Input[]) {
    const ins = Array.isArray(inputs) ? inputs : [inputs];
    if (this.menu && !this.multi) return;
    const solo = this.heroes[0];
    if (!this.multi && solo.overlay) {
      solo.overlay.t -= dt;
      if (solo.overlay.t <= 0) solo.overlay = null;
      return;
    }
    this.time += dt;
    this.crimeCd = Math.max(0, this.crimeCd - dt);
    this.updateCopJob(dt);
    this.disguiseCd = Math.max(0, this.disguiseCd - dt);
    for (const k in this.vaults) this.vaults[k] = Math.max(0, this.vaults[k] - dt);
    for (const b of this.banners) b.t -= dt;
    this.banners = this.banners.filter((b) => b.t > 0);

    const lvl = copLevel(this.time);
    if (lvl > this.shownLevel) {
      this.shownLevel = lvl;
      this.banner(`10 more minutes! Cops are now 25% tougher (level ${lvl}).`, '#90caf9');
      sfx('siren');
      this.levelUpBoost();
    }

    this.heroes.forEach((h, i) => {
      this.select(h);
      if (h.overlay) {
        h.overlay.t -= dt;
        if (h.overlay.t <= 0) h.overlay = null;
        return;
      }
      if (h.id === 0 && this.menu) return; // shopping
      this.invuln = Math.max(0, this.invuln - dt);
      h.callCd = Math.max(0, h.callCd - dt);
      this.updatePlayer(dt, ins[i] ?? IDLE);
    });
    for (const p of this.scene.people) {
      // cops and troops go after the player who did something bad, not their friend
      const law = !p.ally && p.hostile && (p.kind === 'cop' || p.kind === 'grenider' || p.kind === 'heater' || p.kind === 'lazor');
      this.select(this.nearestHero(p.x, p.y, law));
      this.updatePerson(p, dt);
    }
    for (const v of this.scene.vehicles) {
      this.select(this.nearestHero(v.x, v.y, v.driver === 'cop' || v.driver === 'army'));
      this.updateVehicle(v, dt);
    }
    this.updateShots(dt);
    this.updateFx(dt);
    this.trophyT = Math.max(0, this.trophyT - dt);
    if (this.scene === this.jail) {
      this.jailClock += dt;
      jailTick(this.jail.map, this.jailClock);
    }
    this.runOvers();
    if (this.scene === this.city) {
      this.select(pick(this.heroes));
      this.spawner(dt);
      this.updateBases(dt);
    }
    this.scene.people = this.scene.people.filter((p) => !p.gone);
    this.scene.vehicles = this.scene.vehicles.filter((v) => !v.gone);

    for (const h of this.heroes) {
      // regenerate health slowly
      h.regen += dt;
      if (h.regen > 5) h.player.hp = Math.min(h.player.maxHp, h.player.hp + dt * 4);
    }

    // wanted cools down when no one is close to any robber
    if (this.wanted > 0 && this.scene === this.city) {
      const seen = this.heroes.some((h) => h.bad && this.as(h, () => this.hostilesNear(13) > 0));
      if (!seen) this.calm += dt;
      else this.calm = Math.max(0, this.calm - dt * 0.5);
      if (this.calm > 18) {
        this.wanted--;
        this.calm = 0;
        if (this.wanted === 0) {
          this.clearWanted();
          this.banner('You got away!', '#a5d6a7');
        } else this.banner(`Laying low... ${'★'.repeat(this.wanted)}`, '#fff59d');
      }
    }

    this.heroes.forEach((h, i) => {
      this.select(h);
      if (h.overlay || (h.id === 0 && this.menu)) {
        h.hint = null;
        return;
      }
      this.hint = this.computeHint();
      if (ins[i]?.use && this.hint?.act) this.hint.act();
    });

    this.select(this.heroes[0]);
    const c = this.vehicle ?? this.player;
    const k = Math.min(1, dt * 6);
    this.cam.x += (c.x - this.cam.x) * k;
    this.cam.y += (c.y - this.cam.y) * k;
  }

  updatePlayer(dt: number, input: Input) {
    const pl = this.player;
    pl.attackCd = Math.max(0, pl.attackCd - dt);
    pl.punch = Math.max(0, pl.punch - dt);
    pl.hit = Math.max(0, pl.hit - dt);
    pl.land = Math.max(0, pl.land - dt);
    if (this.lift || this.vehicle || this.inVent) pl.air = pl.land = 0;
    if (this.lift) {
      const L = this.lift;
      L.t -= dt;
      L.driver.x = pl.x;
      L.driver.y = pl.y;
      L.driver.z = 1.15;
      if (L.t <= 0) {
        // put the driver down beside you, then hop in
        const side = local(L.car, 0, -L.car.wid / 2 - 0.9);
        const d = L.driver;
        d.x = side.x;
        d.y = side.y;
        if (!this.canWalk(d, d.x, d.y)) {
          d.x = pl.x;
          d.y = pl.y;
        }
        d.z = 0;
        d.flee = 4;
        this.say(d, pick(DRIVER_LINES));
        this.lift = null;
        this.enterVehicle(L.car);
      }
      return;
    }
    if (input.mag > 0.1 || input.punch || input.fire) this.lastActive = this.time;
    if (this.vehicle) {
      if (input.fire && this.vehicle === this.copTank) this.fireNet();
      this.drive(this.vehicle, dt, input);
      if (this.vehicle) {
        if (this.vehicle.kind === 'ship') {
          const h = this.helmPos();
          pl.x = h.x;
          pl.y = h.y;
          pl.z = this.ship.hgt;
        } else {
          pl.x = this.vehicle.x;
          pl.y = this.vehicle.y;
        }
      }
      return;
    }
    // knocked back by a punch or a bonk
    if (Math.abs(pl.kx) + Math.abs(pl.ky) > 0.05) {
      this.movePerson(pl, pl.kx * dt, pl.ky * dt);
      pl.kx *= Math.pow(0.02, dt);
      pl.ky *= Math.pow(0.02, dt);
    }
    if (input.punch) this.punch();
    if (input.fire) {
      if (this.inArmy) this.fireArmy(dt);
      else this.fireFlamer(dt);
    }
    if (input.mag > 0.1) {
      const sp = pl.speed * (this.inVent ? 0.6 : 1) * Math.min(1, input.mag);
      this.movePerson(pl, input.mx * sp * dt, input.my * sp * dt);
      pl.fx = input.mx;
      pl.fy = input.my;
      pl.walk += dt * sp * 3;
      pl.moving = true;
    } else pl.moving = false;
    // height: on top of vents, on the ship's deck, on a crate, or in the air
    const m = this.scene.map;
    const t = tileAt(m, pl.x, pl.y);
    if (this.inVent) {
      pl.z = t === T.Vent ? 1.3 : 0.5;
      pl.vz = 0;
      this.ground = pl.z;
      return;
    }
    const deck = this.scene === this.city && inRect(this.ship, pl.x, pl.y) ? this.ship.hgt : 0;
    let ground = 0;
    for (const [ox, oy] of [
      [-0.26, -0.26],
      [0.26, -0.26],
      [-0.26, 0.26],
      [0.26, 0.26],
    ]) {
      const ct = tileAt(m, pl.x + ox, pl.y + oy);
      if (isPlatform(ct)) ground = Math.max(ground, m.heights[idx(m, Math.floor(pl.x + ox), Math.floor(pl.y + oy))]);
    }
    if (ground > pl.z + 0.2) ground = 0; // can't be inside a crate
    ground = Math.max(ground, deck);
    if (deck > 0 && pl.z < deck) pl.z = deck; // step up onto the ship
    this.ground = ground;
    const onGround = pl.z <= ground + 0.01;
    if (input.jump && onGround) {
      pl.vz = 5.4;
      pl.land = 0;
      sfx('jump');
      this.fx('text', pl.x, pl.y, pl.z + 1.9, 'HUP!', '#fff', 0.45, 0.7);
      // dust where you pushed off
      for (const side of [-0.18, 0.18]) this.fx('smoke', pl.x + side, pl.y - side, pl.z, '', '#d7ccc8', 0.3);
    }
    pl.vz -= 15 * dt;
    pl.z += pl.vz * dt;
    if (pl.z <= ground) {
      const landed = pl.vz < -1;
      pl.z = ground;
      pl.vz = 0;
      if (pl.air > 0.2 && t !== T.Pit && t !== T.Bounce) {
        // feet hit the ground: bend your knees, kick up some dust
        pl.land = LAND_TIME;
        sfx('land');
        for (const side of [-0.3, 0.3]) this.fx('smoke', pl.x + side, pl.y - side, pl.z, '', '#d7ccc8', 0.35);
      }
      pl.air = 0;
      if (this.scene === this.jail) this.jailLand(t, landed);
    } else pl.air += dt;
    // the laser floor in the vault room
    if (t === T.Laser && pl.z < 0.15 && this.invuln <= 0) {
      this.fx('text', pl.x, pl.y, 1.8, 'ZAP!', '#ff5252');
      sfx('laser');
      this.damagePlayer(8);
      if (!this.alarm) {
        this.alarm = true;
        this.banner('You touched a laser! The alarm is ringing. Jump across the crates!', '#ffab91');
        sfx('alarm');
      }
    }
  }

  drive(v: Vehicle, dt: number, input: Input) {
    if (v.rental > 0) {
      v.rental -= dt;
      if (v.rental <= 0) {
        this.banner('Rental time is up! The car goes back to the lot.', '#ffcc80');
        this.exitVehicle();
        v.gone = true;
        return;
      }
    }
    const max = v === this.copTank ? 6.5 : maxSpeed(v);
    if (v === this.copTank) {
      v.fireCd = Math.max(0, v.fireCd - dt);
      if (input.mag > 0.1) v.turret += clamp(angDiff(v.turret, Math.atan2(input.my, input.mx)), -4 * dt, 4 * dt);
    }
    if (input.mag > 0.1) {
      const target = Math.atan2(input.my, input.mx);
      const diff = angDiff(v.angle, target);
      const turn = (v.kind === 'ship' ? 1.4 : 3.4) * dt * clamp(Math.abs(v.speed) / 3 + 0.3, 0.3, 1);
      v.angle += clamp(diff, -turn, turn);
      const want = Math.abs(diff) < 1.6 ? max * Math.min(1, input.mag) : 1.5;
      v.speed += clamp(want - v.speed, -14 * dt, (v.kind === 'ship' ? 2.5 : 9) * dt);
    } else {
      v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 7 * dt);
    }
    const bx = v.x;
    const by = v.y;
    this.moveVehicle(v, dt, true);
    // a friend standing on the deck sails along
    if (v.kind === 'ship')
      for (const h of this.heroes)
        if (h !== this.cur && !h.vehicle && inRect({ ...v, x: bx, y: by }, h.player.x, h.player.y, 0.3)) {
          h.player.x += v.x - bx;
          h.player.y += v.y - by;
        }
  }

  moveVehicle(v: Vehicle, dt: number, isPlayer: boolean) {
    const nx = v.x + Math.cos(v.angle) * v.speed * dt;
    const ny = v.y + Math.sin(v.angle) * v.speed * dt;
    if (!this.canDrive(v, nx, ny, v.angle)) {
      if (isPlayer && Math.abs(v.speed) > 5) {
        this.fx('text', nx, ny, 1, 'CRASH!', '#ffcc80');
        sfx('crash');
        this.hitVehicle(v, Math.abs(v.speed) * 1.2);
      }
      v.speed = -v.speed * 0.25;
      v.stuck += dt;
      return false;
    }
    // bump into other vehicles
    for (const o of this.scene.vehicles) {
      if (o === v || o.gone || o.kind === 'ship') continue;
      const r = (Math.min(v.len, v.wid) + Math.min(o.len, o.wid)) / 2 + 0.25;
      if (Math.hypot(o.x - nx, o.y - ny) < r && Math.hypot(o.x - nx, o.y - ny) < Math.hypot(o.x - v.x, o.y - v.y)) {
        if (Math.abs(v.speed) > 4 && isPlayer) {
          this.fx('text', (o.x + nx) / 2, (o.y + ny) / 2, 1, 'CRASH!', '#ffcc80');
          sfx('crash');
          this.hitVehicle(o, Math.abs(v.speed) * 3);
          this.hitVehicle(v, Math.abs(v.speed) * 1.5);
          if (o.driver === 'ai') o.speed = 0;
          if (o.driver === 'cop' || o.kind === 'tank' || o.kind === 'army') this.crime(1, 'You crashed into the police!');
        }
        v.speed = -v.speed * 0.3;
        return false;
      }
    }
    v.x = nx;
    v.y = ny;
    v.stuck = 0;
    return true;
  }

  runOvers() {
    for (const v of this.scene.vehicles) {
      if (v.gone || v.kind === 'ship' || Math.abs(v.speed) < 2.2) continue;
      const driver = v.driver === 'player' ? this.heroes.find((h) => h.vehicle === v) : undefined;
      // robbers on foot get bonked by traffic (but not by their friend's car)
      for (const h of this.heroes) {
        const p = h.player;
        if (h.vehicle || h.inVent || h.overlay || h.lift || driver || p.z > 0.35) continue; // jumped over it!
        if (!inRect(v, p.x, p.y, 0.25)) continue;
        this.as(h, () => {
          const big = v.kind === 'bus' || v.kind === 'army' || v.kind === 'tank';
          if (this.invuln <= 0) {
            this.fx('text', p.x, p.y, 1.6, big ? 'BONK!!' : 'BONK!', '#ff8a65', 1, 1.2);
            sfx('crash');
          }
          this.damagePlayer((big ? 22 : 12) + Math.abs(v.speed) * 1.5);
          const side = local(v, 0, 1);
          const sx = side.x - v.x;
          const sy = side.y - v.y;
          const s = (p.x - v.x) * sx + (p.y - v.y) * sy > 0 ? 1 : -1;
          p.kx = sx * s * 6;
          p.ky = sy * s * 6;
        });
      }
      for (const p of this.scene.people) {
        if (p.ko > 0 || p.gone || p.onShip || p.z > 0.8) continue;
        if (!inRect(v, p.x, p.y, 0.25)) continue;
        if (driver) {
          this.as(driver, () => {
            this.fx('text', p.x, p.y, 1.6, 'BONK!', '#ff8a65');
            sfx('crash');
            this.hitPerson(p, 45, v.x, v.y, false);
            if (p.kind === 'ped' || p.kind === 'driver') this.crime(1, 'Watch where you drive!');
            if (p.kind === 'cop') this.crime(1, 'You bumped a cop!');
          });
        } else if (p.kind === 'ped' || p.kind === 'bully' || p.kind === 'driver') {
          // traffic just shoves people out of the way
          const side = local(v, 0, 1);
          p.kx = (side.x - v.x) * 3;
          p.ky = (side.y - v.y) * 3;
        }
      }
    }
  }

  updatePerson(p: Person, dt: number) {
    if (p.kind === 'player') return;
    p.hit = Math.max(0, p.hit - dt);
    p.burn = Math.max(0, p.burn - dt);
    p.punch = Math.max(0, p.punch - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.sayT = Math.max(0, p.sayT - dt);
    p.sayCd = Math.max(0, p.sayCd - dt);
    if (this.isCarried(p)) return;
    // knockback
    if (Math.abs(p.kx) + Math.abs(p.ky) > 0.05) {
      this.movePerson(p, p.kx * dt, p.ky * dt);
      p.kx *= Math.pow(0.02, dt);
      p.ky *= Math.pow(0.02, dt);
    }
    if (p.ko > 0) {
      p.ko -= dt;
      if (p.ko <= 0) {
        if (p.kind === 'buddy') {
          p.ko = 0;
          p.hp = p.maxHp;
          this.say(p, "I'm okay!");
        } else if (p.kind === 'ped' || p.kind === 'bully' || p.kind === 'driver') {
          p.ko = 0;
          p.hp = p.maxHp * 0.6;
          p.flee = 6;
          this.say(p, pick(['Ouch...', 'What happened?', 'My head!']));
        } else if (p.kind === 'captain') {
          // the captain gives up and swims for shore
          p.gone = true;
          this.fx('splash', p.x + 1.8, p.y, 0, 'SPLASH!', '#b3e5fc', 1);
          sfx('splash');
        } else {
          p.gone = true;
          this.fx('smoke', p.x, p.y, 0.3, '', '#ddd', 0.6);
        }
      }
      return;
    }
    if (p.onShip && p.kind === 'sailor' && this.captainDown && p.flee > 0) {
      p.flee -= dt;
      if (p.flee <= 0) {
        p.gone = true;
        this.fx('splash', p.x + 1.5, p.y, 0, 'SPLASH!', '#b3e5fc', 1);
        sfx('splash');
      }
      return;
    }
    const pl = this.player;
    const target = this.vehicle ?? pl;
    const dP = dist(p, target);
    let mx = 0;
    let my = 0;
    let speed = p.speed;
    const toward = (tx: number, ty: number) => {
      const d = Math.hypot(tx - p.x, ty - p.y) || 1;
      mx = (tx - p.x) / d;
      my = (ty - p.y) / d;
    };
    const away = (tx: number, ty: number) => {
      toward(tx, ty);
      mx = -mx;
      my = -my;
    };
    const meleeRange = this.vehicle ? Math.max(this.vehicle.wid, 1) * 0.7 + 0.4 : 0.85;
    const melee = (dmg: number, cd: number) => {
      if (dP < meleeRange) {
        mx = my = 0;
        if (p.attackCd <= 0) {
          p.attackCd = cd;
          p.punch = 0.2;
          if (this.vehicle) {
            if (this.vehicle.kind !== 'ship') {
              this.hitVehicle(this.vehicle, dmg);
              this.fx('text', target.x, target.y, 1.2, 'BONK!', '#ffeb3b');
            }
          } else if (!this.inVent) {
            this.fx('text', pl.x, pl.y, 1.8, pick(['POW!', 'OOF!', 'BAM!']), '#ff8a65');
            this.damagePlayer(dmg);
            const d = dP || 1;
            pl.kx = ((pl.x - p.x) / d) * 3;
            pl.ky = ((pl.y - p.y) / d) * 3;
            sfx('punch');
          }
        }
      }
    };

    // smart stealers sidestep the tank's nets
    if (p.kind === 'bully' && this.smart && !p.detour)
      for (const sh of this.scene.shots) {
        if (sh.kind !== 'net' || dist(sh, p) > 3) continue;
        if ((p.x - sh.x) * sh.vx + (p.y - sh.y) * sh.vy <= 0) continue;
        const l = Math.hypot(sh.vx, sh.vy) || 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        p.detour = { x: (-sh.vy / l) * side, y: (sh.vx / l) * side, t: 0.45 };
        break;
      }

    if (p.ally) {
      this.updateAlly(p, dt);
      return;
    }

    switch (p.kind) {
      case 'ped':
      case 'driver':
      case 'bully': {
        // Tim's page: villagers are afraid of a bad guy and run home
        if (p.kind !== 'bully' && this.scene === this.city) {
          if (!p.hide && p.flee <= 0) {
            const bad = this.heroes.some((h) => h.bad && !h.duty && !h.overlay && dist(this.heroPos(h), p) < 7);
            if (bad) {
              const spot = this.houseNear(p);
              if (spot) p.hide = { ...spot, t: 9 };
              else p.flee = 4;
              if (p.sayCd <= 0) {
                this.say(p, pick(SCARED_LINES));
                p.sayCd = 6;
              }
            }
          }
          if (p.hide) {
            p.hide.t -= dt;
            if (dist(p, p.hide) < 0.55) {
              p.gone = true; // made it inside
              this.fx('text', p.x, p.y, 1.4, 'SLAM!', '#d7ccc8', 0.8);
              break;
            }
            if (p.hide.t <= 0) {
              p.hide = null;
              p.flee = 4;
            } else {
              toward(p.hide.x, p.hide.y);
              speed = 3.4;
              break;
            }
          }
        }
        // a stealer fights back against your backup: you have to beat them
        if (p.kind === 'bully' && p.foe && p.flee <= 0) {
          const f = p.foe;
          if (f.gone || f.ko > 0 || dist(f, p) > 8) p.foe = null;
          else {
            toward(f.x, f.y);
            if (dist(f, p) < 0.85) {
              mx = my = 0;
              if (p.attackCd <= 0) {
                p.attackCd = 1;
                p.punch = 0.2;
                f.hp -= this.smart ? 12 : 6;
                f.hit = 0.25;
                this.fx('text', f.x, f.y, 1.6, 'POW!', '#ff8a65');
                if (f.hp <= 0) this.knockOut(f);
              }
            }
            break;
          }
        }
        if (p.flee > 0) {
          p.flee -= dt;
          away(pl.x, pl.y);
          speed = p.kind === 'bully' && this.smart ? 4.2 : 3;
          // a stealer with your money keeps running until they're out of sight (and no cop is right behind them)
          if (p.flee <= 0 && (p.stolen > 0 || p.townLoot > 0)) {
            const chased = this.scene.people.some((c) => c.perp === p && c.kind === 'cop' && dist(c, p) < 10);
            if (dP > 12 && !chased) {
              p.gone = true;
              if (p.stolen > 0) this.banner(`A stealer got away with $${p.stolen}.`, '#ffab91');
            } else p.flee = 1.5;
          }
          break;
        }
        if (p.kind === 'bully' && this.cop.liked) {
          // you're liked now: stealers leave you alone and go after towns people instead
          p.hostile = false;
          if (this.scene === this.city && this.townSteal(p, toward)) break;
        } else if (p.kind === 'bully' && !this.vehicle && !this.inVent) {
          const notice = this.smart ? 3.5 * SMART : 3.5;
          if (!p.hostile && dP < notice && this.scene === this.city) {
            p.hostile = true;
            this.say(p, pick(BULLY_LINES));
          }
          if (p.hostile) {
            if (dP > (this.smart ? 16 : 11)) p.hostile = false;
            // smart ones come at you from behind
            if (this.smart && dP > 2.5) toward(pl.x - pl.fx * 1.5, pl.y - pl.fy * 1.5);
            else toward(pl.x, pl.y);
            const before = p.attackCd;
            melee(6, 1.0);
            if (p.attackCd > before) this.bullySteal(p);
            break;
          }
        } else if (p.kind === 'bully') p.hostile = false;
        if (dP < 2.3 && !this.vehicle && p.sayCd <= 0 && p.kind !== 'bully') {
          this.say(p, pick(this.cop.liked ? LIKED_LINES : HELLO_LINES));
          p.sayCd = 10 + Math.random() * 8;
        }
        this.wander(p, dt, 5);
        return;
      }
      case 'cop': {
        if (p.perp) {
          const t = p.perp;
          p.perpT += dt;
          if (t.gone || p.perpT > (t.kind === 'buddy' ? 45 : 25)) p.perp = null;
          else if (t.kind === 'buddy' && (t.ko > 0 || dist(p, t) < 1.1)) {
            this.say(p, 'Got you! Off to the 2nd jail.');
            this.jail2Person(t);
            p.perp = null;
            mx = my = 0;
            break;
          } else if (t.ko > 0 || dist(p, t) < 1.1) {
            this.say(p, 'Got you! Off to jail.');
            this.jailPerson(t, false);
            p.perp = null;
            mx = my = 0;
            break;
          } else {
            toward(t.x, t.y);
            speed *= 1.35; // cops sprint after a thief
            if (p.sayCd <= 0) {
              this.say(p, pick(['Stop, thief!', 'Freeze!', 'Come back with that money!']));
              p.sayCd = 5;
            }
            break;
          }
        }
        if (!p.hostile || this.wanted === 0)
          for (const b of this.scene.people)
            if (b.kind === 'bully' && (b.stolen > 0 || b.townLoot > 0) && b.ko === 0 && !b.gone && dist(b, p) < 6) {
              p.perp = b;
              p.perpT = 0;
              break;
            }
        if (!p.hostile || this.wanted === 0 || !this.cur.bad) {
          p.hostile = false;
          p.chase = 0;
          p.tired = false;
          if (dP < 2.3 && !this.vehicle && p.sayCd <= 0) {
            this.say(p, this.copLine(), 3);
            p.sayCd = 12;
          }
          this.wander(p, dt, 6);
          if (dP > 26) p.gone = true;
          return;
        }
        p.chase += dt;
        if (!p.tired && p.chase > 22) {
          p.tired = true;
          this.say(p, TIRED_LINES[0], 3);
        }
        if (p.tired) {
          speed *= 0.42;
          if (p.sayCd <= 0) {
            this.say(p, pick(TIRED_LINES), 2.5);
            p.sayCd = 5;
          }
          if (p.chase > 45) {
            p.tired = false;
            p.chase = 0;
            this.say(p, 'Okay, I got my breath back!');
          }
        } else if (p.sayCd <= 0 && dP < 9) {
          this.say(p, pick(COP_LINES));
          p.sayCd = 6 + Math.random() * 5;
        }
        if (this.inVent || this.scene !== this.city) {
          mx = my = 0;
          break;
        }
        // the one you broke out distracts cops that get close to them
        const buddy = this.scene === this.city ? this.city.people.find((b) => b.kind === 'buddy' && !b.gone && b.ko === 0) : undefined;
        if (buddy && dist(p, buddy) < Math.min(5, dP)) {
          toward(buddy.x, buddy.y);
          if (p.sayCd <= 0) {
            this.say(p, pick(['Hey, you! Get back here!', 'Who are YOU?', 'Stop right there!']));
            p.sayCd = 5;
          }
          break;
        }
        toward(target.x, target.y);
        melee(8 * p.mult, 1.1);
        break;
      }
      case 'guard': {
        if (p.sleeping) {
          if (this.alarm) {
            p.sleeping = false;
            this.say(p, 'Huh?! Wha?!');
          }
          return;
        }
        if (!this.alarm && !this.inVent && !this.cop.spy && dP < 4.2) {
          const ti = idx(this.scene.map, Math.floor(pl.x), Math.floor(pl.y));
          if (this.scene.map.restricted[ti]) {
            this.alarm = true;
            this.banner('A guard spotted you! Use the vents to sneak.', '#ffab91');
            sfx('alarm');
          } else if (p.sayCd <= 0 && dP < 2.5) {
            this.say(p, pick(GUARD_IDLE));
            p.sayCd = 9;
          }
        }
        if (this.alarm) {
          if (this.inVent) {
            if (p.sayCd <= 0) {
              this.say(p, pick(LOST_LINES));
              p.sayCd = 6;
            }
            this.wander(p, dt, 2);
            return;
          }
          if (p.sayCd <= 0) {
            this.say(p, pick(['Stop, thief!', 'Halt!', 'Get back here!']));
            p.sayCd = 6;
          }
          toward(pl.x, pl.y);
          melee(9, 1.1);
          break;
        }
        this.wander(p, dt, 3);
        return;
      }
      case 'buddy':
        this.updateBuddy(p, dt);
        return;
      case 'captain':
      case 'sailor': {
        const onDeck = this.scene === this.city && !this.vehicle && inRect(this.ship, pl.x, pl.y, 0.3);
        if (onDeck && !p.hostile) {
          p.hostile = true;
          this.say(p, p.kind === 'captain' ? pick(CAPTAIN_LINES) : 'Intruder!');
        }
        if (!onDeck) p.hostile = false;
        if (p.hostile) {
          if (p.kind === 'captain' && p.sayCd <= 0) {
            this.say(p, pick(CAPTAIN_LINES));
            p.sayCd = 5;
          }
          toward(pl.x, pl.y);
          melee(p.kind === 'captain' ? 14 : 7, p.kind === 'captain' ? 1.2 : 1);
        } else {
          this.wander(p, dt, 1.5);
          return;
        }
        break;
      }
      case 'grenider':
      case 'heater':
      case 'lazor': {
        if (!p.hostile || this.wanted === 0 || !this.cur.bad) {
          this.wander(p, dt, 6);
          if (dP > 22) p.gone = true;
          return;
        }
        if (p.sayCd <= 0 && dP < 12) {
          this.say(p, pick(TROOP_LINES));
          p.sayCd = 9 + Math.random() * 6;
        }
        const want = p.kind === 'grenider' ? 5 : p.kind === 'lazor' ? 6 : 1.6;
        if (dP > want + 0.5) toward(target.x, target.y);
        else if (dP < want - 1.5) away(target.x, target.y);
        p.fx = (target.x - p.x) / (dP || 1);
        p.fy = (target.y - p.y) / (dP || 1);
        if (p.attackCd <= 0 && dP < want + 2.5 && !this.inVent) {
          this.troopAttack(p, target);
        }
        break;
      }
    }
    if (mx !== 0 || my !== 0) this.stepToward(p, mx, my, speed, dt);
    else p.moving = false;
  }

  troopAttack(p: Person, target: { x: number; y: number }, side?: 'ally') {
    const m = p.mult;
    const d = dist(p, target) || 1;
    const dx = (target.x - p.x) / d;
    const dy = (target.y - p.y) / d;
    if (p.kind === 'grenider') {
      p.attackCd = 2.6;
      const flight = 1.1;
      this.scene.shots.push({
        kind: 'grenade',
        x: p.x,
        y: p.y,
        z: 1,
        vx: (target.x - p.x) / flight,
        vy: (target.y - p.y) / flight,
        vz: 5.5,
        t: 3,
        dmg: 18 * m,
        side,
      });
      sfx('throw');
    } else if (p.kind === 'lazor') {
      p.attackCd = 1.3;
      this.scene.shots.push({ kind: 'laser', x: p.x + dx * 0.4, y: p.y + dy * 0.4, z: 0.9, vx: dx * 11, vy: dy * 11, vz: 0, t: 1.2, dmg: 9 * m, side });
      sfx('laser');
    } else {
      p.attackCd = 0.08;
      if (d < 3) {
        const spread = (Math.random() - 0.5) * 0.5;
        const a = Math.atan2(dy, dx) + spread;
        this.scene.shots.push({ kind: 'flame', x: p.x + dx * 0.4, y: p.y + dy * 0.4, z: 0.8, vx: Math.cos(a) * 5, vy: Math.sin(a) * 5, vz: 0.5, t: 0.45, dmg: 1.4 * m, side });
        if (Math.random() < 0.1) sfx('flame');
      }
    }
  }

  stepToward(p: Person, mx: number, my: number, speed: number, dt: number) {
    if (p.detour) {
      p.detour.t -= dt;
      mx = p.detour.x;
      my = p.detour.y;
      if (p.detour.t <= 0) p.detour = null;
    }
    const ok = this.movePerson(p, mx * speed * dt, my * speed * dt);
    p.fx = mx;
    p.fy = my;
    p.walk += dt * speed * 3;
    p.moving = true;
    if (!ok) {
      p.stuck += dt;
      if (p.stuck > 0.5 && !p.detour) {
        const s = Math.random() < 0.5 ? 1 : -1;
        p.detour = { x: -my * s, y: mx * s, t: 0.8 + Math.random() };
        p.stuck = 0;
      }
    } else p.stuck = Math.max(0, p.stuck - dt);
  }

  wander(p: Person, dt: number, range: number) {
    const m = this.scene.map;
    if (!p.target || dist(p, p.target) < 0.3 || p.stuck > 1) {
      p.stuck = 0;
      for (let i = 0; i < 10; i++) {
        const x = p.home.x + (Math.random() - 0.5) * range * 2;
        const y = p.home.y + (Math.random() - 0.5) * range * 2;
        const t = tileAt(m, x, y);
        const ok =
          p.onShip
            ? inRect(this.ship, x, y, -0.4)
            : this.scene === this.city
              ? t === T.Sidewalk || t === T.Plaza || (t === T.Grass && p.kind !== 'ped')
              : walkable(t, false);
        if (ok) {
          p.target = { x, y };
          break;
        }
      }
      if (Math.random() < 0.3) {
        p.moving = false;
        return;
      }
    }
    if (!p.target) return;
    const d = dist(p, p.target) || 1;
    const before = { x: p.x, y: p.y };
    this.movePerson(p, ((p.target.x - p.x) / d) * p.speed * 0.5 * dt * 1.6, ((p.target.y - p.y) / d) * p.speed * 0.5 * dt * 1.6);
    if (before.x === p.x && before.y === p.y) p.stuck += dt;
    p.fx = (p.target.x - p.x) / d;
    p.fy = (p.target.y - p.y) / d;
    p.walk += dt * 3;
    p.moving = true;
    // peds slowly drift their home along with them
    if (!p.onShip && this.scene === this.city) {
      p.home.x += (p.x - p.home.x) * dt * 0.05;
      p.home.y += (p.y - p.home.y) * dt * 0.05;
    }
  }

  updateVehicle(v: Vehicle, dt: number) {
    v.hit = Math.max(0, v.hit - dt);
    if (v.broken > 0) {
      v.broken += dt;
      v.speed = 0;
      if (Math.random() < dt * 3) this.fx('smoke', v.x, v.y, v.hgt + 0.3, '', '#9e9e9e', 1.2);
      if (v.broken > 25 && this.heroDist(v) > 14) v.gone = true;
      return;
    }
    if (v.driver === 'player') return;
    if (v.driver === 'ai') this.trafficAI(v, dt);
    else if (v.driver === 'cop' || v.driver === 'army') this.chaseAI(v, dt);
    else if (v.driver === 'ally') this.allyTruckAI(v, dt);
    else {
      v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 8 * dt);
      if (Math.abs(v.speed) > 0.05) this.moveVehicle(v, dt, false);
      if (v.rental > 0) {
        v.rental -= dt;
        if (v.rental <= 0) v.gone = true;
      }
    }
  }

  trafficAI(v: Vehicle, dt: number) {
    const horiz = v.dir.x !== 0;
    const cruise = v.kind === 'bus' ? 3.6 : 5;
    // brake for vehicles ahead
    let blocked = false;
    for (const o of this.scene.vehicles) {
      if (o === v || o.gone) continue;
      const rx = o.x - v.x;
      const ry = o.y - v.y;
      const ahead = rx * v.dir.x + ry * v.dir.y;
      const side = Math.abs(rx * v.dir.y - ry * v.dir.x);
      if (ahead > 0 && ahead < (v.len + o.len) / 2 + 1.2 && side < 1.0) blocked = true;
    }
    const want = blocked ? 0 : cruise;
    v.speed += clamp(want - v.speed, -12 * dt, 4 * dt);
    const prevAlong = horiz ? v.x : v.y;
    v.x += v.dir.x * v.speed * dt;
    v.y += v.dir.y * v.speed * dt;
    // ease into the lane
    if (horiz) v.y += clamp(v.lane - v.y, -3 * dt, 3 * dt);
    else v.x += clamp(v.lane - v.x, -3 * dt, 3 * dt);
    const along = horiz ? v.x : v.y;
    const sign = horiz ? v.dir.x : v.dir.y;
    const crossBase = ROAD_BASES.reduce((best, rb) => (Math.abs(rb + 1 - v.lane) < Math.abs(best + 1 - v.lane) ? rb : best), ROAD_BASES[0]);
    for (const b of ROAD_BASES) {
      const c = b + 1;
      if (prevAlong === along || (prevAlong - c) * (along - c) > 0) continue;
      const bx = horiz ? b : crossBase;
      const by = horiz ? crossBase : b;
      const key = bx * 100 + by;
      if (v.inter === key) break;
      v.inter = key;
      const can = (dx: number, dy: number) =>
        !((dx > 0 && bx >= ROAD_LAST) || (dx < 0 && bx <= ROAD_FIRST) || (dy > 0 && by >= ROAD_LAST) || (dy < 0 && by <= ROAD_FIRST));
      const straight = horiz ? { x: sign, y: 0 } : { x: 0, y: sign };
      const left = { x: straight.y, y: -straight.x };
      const right = { x: -straight.y, y: straight.x };
      const opts: { x: number; y: number }[] = [];
      if (can(straight.x, straight.y)) opts.push(straight, straight);
      if (can(left.x, left.y)) opts.push(left);
      if (can(right.x, right.y)) opts.push(right);
      if (opts.length === 0) opts.push(straight);
      const nd = pick(opts);
      if (nd !== straight) {
        v.dir = nd;
        if (horiz) {
          v.lane = b + (nd.y > 0 ? 0.5 : 1.5);
          v.x = c;
        } else {
          v.lane = b + (nd.x > 0 ? 1.5 : 0.5);
          v.y = c;
        }
      }
      break;
    }
    const ta = Math.atan2(v.dir.y, v.dir.x);
    v.angle += clamp(angDiff(v.angle, ta), -6 * dt, 6 * dt);
    if (this.heroDist(v) > 34) v.gone = true;
  }

  chaseAI(v: Vehicle, dt: number) {
    const target = this.vehicle ?? this.player;
    const d = dist(v, target);
    if (this.scene !== this.city) return;
    if (v.leaving || this.wanted === 0 || !this.cur.bad) {
      v.leaving = true;
      const a = Math.atan2(v.y - target.y, v.x - target.x);
      v.angle += clamp(angDiff(v.angle, a), -2 * dt, 2 * dt);
      v.speed += clamp(6 - v.speed, -10 * dt, 5 * dt);
      if (!this.moveVehicle(v, dt, false)) v.angle += 1.5 * dt;
      if (d > 26) v.gone = true;
      return;
    }
    if (v.kind === 'tank') {
      v.turret += clamp(angDiff(v.turret, Math.atan2(target.y - v.y, target.x - v.x)), -1.5 * dt, 1.5 * dt);
      v.fireCd -= dt;
      if (v.fireCd <= 0 && d < 11 && !this.inVent) {
        v.fireCd = 3.6 / Math.min(this.mult, 1.6);
        const mz = local({ ...v, angle: v.turret }, v.len * 0.7, 0);
        this.scene.shots.push({
          kind: 'shell',
          x: mz.x,
          y: mz.y,
          z: 0.9,
          vx: Math.cos(v.turret) * 8,
          vy: Math.sin(v.turret) * 8,
          vz: 0,
          t: d / 8 + 0.1,
          dmg: 25 * this.mult,
        });
        sfx('cannon');
      }
    }
    const stopAt = v.kind === 'army' ? 7 : v.kind === 'tank' ? 6 : this.vehicle ? 0 : 2.5;
    if (v.backT > 0) {
      v.backT -= dt;
      v.speed = -3;
      v.angle += 1.8 * dt;
      this.moveVehicle(v, dt, false);
      return;
    }
    const a = Math.atan2(target.y - v.y, target.x - v.x);
    v.angle += clamp(angDiff(v.angle, a), -2.4 * dt, 2.4 * dt);
    const tired = v.kind === 'cop' && this.time % 60 > 45; // cop cars ease off now and then
    const want = d > stopAt ? maxSpeed(v) * (v.kind === 'cop' ? Math.min(this.mult, 1.3) * (tired ? 0.55 : 0.8) : 0.7) : 0;
    v.speed += clamp(want - v.speed, -12 * dt, 6 * dt);
    if (!this.moveVehicle(v, dt, false) || v.stuck > 0.6) {
      v.backT = 0.7;
      v.stuck = 0;
    }
    // cop cars ram the player's car
    if (v.kind === 'cop' && this.vehicle && d < 1.8 && v.hit <= 0) {
      this.hitVehicle(this.vehicle, 10 * this.mult);
      v.hit = 1;
      this.fx('text', target.x, target.y, 1.2, 'BUMP!', '#90caf9');
      sfx('crash');
    }
    if (d <= stopAt + 0.5 && Math.abs(v.speed) < 1) {
      if (v.kind === 'cop' && !v.copOut && !this.vehicle) {
        v.copOut = true;
        const s = local(v, 0, v.wid / 2 + 0.5);
        const c = makePerson('cop', s.x, s.y, this.mult);
        c.hostile = true;
        if (this.canWalk(c, s.x, s.y)) this.city.people.push(c);
      }
      if (v.kind === 'army' && v.troops > 0) {
        v.dropT -= dt;
        if (v.dropT <= 0) {
          v.dropT = 0.45;
          v.troops--;
          const s = local(v, -v.len / 2 + 0.4 + Math.random(), v.wid / 2 + 0.5);
          const kind = pick(['grenider', 'heater', 'lazor'] as const);
          const t = makePerson(kind, s.x, s.y, this.mult);
          t.hostile = true;
          if (this.canWalk(t, s.x, s.y)) this.city.people.push(t);
          if (v.troops === 0) v.leaving = true;
        }
      }
    }
  }

  updateShots(dt: number) {
    const m = this.scene.map;
    for (const s of this.scene.shots) {
      s.t -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.mine) {
        const h = this.heroes.find((x) => x.id === s.by) ?? this.heroes[0];
        this.as(h, () => this.mineShot(s, dt));
        continue;
      }
      if (s.side === 'ally') {
        this.allyShot(s, dt);
        continue;
      }
      if (s.kind === 'arrow') {
        this.arrowShot(s, dt);
        continue;
      }
      if (s.kind === 'grenade') {
        s.vz -= 12 * dt;
        s.z += s.vz * dt;
        if (s.z <= 0) {
          this.blast(s.x, s.y, 1.5, s.dmg, 'law');
          s.t = 0;
        }
        continue;
      }
      if (tileAt(m, s.x, s.y) !== T.Water && !walkable(tileAt(m, s.x, s.y), false)) {
        if (s.kind === 'shell') this.blast(s.x, s.y, 1.6, s.dmg, 'law');
        s.t = 0;
        continue;
      }
      let hit = false;
      for (const h of this.heroes) {
        const target = this.heroPos(h);
        const hitR = h.vehicle ? Math.max(h.vehicle.wid, 0.8) * 0.6 : 0.45;
        // the cops and the army only go after the one who did something bad
        if (h.overlay || h.inVent || !h.bad || dist(s, target) >= hitR) continue;
        if (s.kind === 'shell') this.blast(s.x, s.y, 1.6, s.dmg, 'law');
        else
          this.as(h, () => {
            this.damagePlayer(s.dmg, s.kind === 'laser');
            if (s.kind === 'laser') this.fx('text', target.x, target.y, 1.5, 'ZAP!', '#80deea');
          });
        s.t = 0;
        hit = true;
        break;
      }
      if (!hit && s.t <= 0 && s.kind === 'shell') this.blast(s.x, s.y, 1.6, s.dmg, 'law');
    }
    this.scene.shots = this.scene.shots.filter((s) => s.t > 0);
  }

  updateFx(dt: number) {
    for (const f of this.scene.fx) f.t += dt;
    this.scene.fx = this.scene.fx.filter((f) => f.t < f.life);
  }

  spawner(dt: number) {
    const people = this.city.people;
    const peds = people.filter((p) => p.kind === 'ped' || p.kind === 'bully' || p.kind === 'driver');
    for (const p of peds) if (this.heroDist(p) > 30) p.gone = true;
    if (peds.length < 24 && Math.random() < dt * 3) this.spawnPed();

    const traffic = this.city.vehicles.filter((v) => v.driver === 'ai');
    if (traffic.length < 15 && Math.random() < dt * 2) this.spawnTraffic(Math.random() < 0.2 ? 'bus' : 'car');

    // police
    const lvl = copLevel(this.time);
    const cops = people.filter((p) => p.kind === 'cop' && p.ko === 0 && p.hostile).length;
    const copCars = this.city.vehicles.filter((v) => v.kind === 'cop' && v.driver === 'cop' && !v.leaving).length;
    const wantCops = this.wanted > 0 ? Math.min(12, Math.round(this.wanted * 1.5 * (1 + 0.25 * (lvl - 1)))) : 0;
    const wantCars = this.wanted >= 2 ? Math.min(4, this.wanted - 1) : 0;
    this.copT -= dt;
    if (this.copT <= 0) {
      this.copT = 2.5;
      // a few calm police officers walk the beat when you're not in trouble
      const patrol = people.filter((p) => p.kind === 'cop' && !p.hostile).length;
      if (this.wanted === 0 && patrol < 4) this.spawnCop(false, true);
      if (cops < wantCops) this.spawnCop();
      if (copCars < wantCars) this.spawnCop(true);
    }
    // army
    if (this.wanted >= 4) {
      this.armyT -= dt;
      const troops = people.filter((p) => (p.kind === 'grenider' || p.kind === 'heater' || p.kind === 'lazor') && p.ko === 0).length;
      if (this.armyT <= 0 && troops < 6) {
        this.armyT = 35;
        this.spawnArmy('army');
      }
    } else this.armyT = Math.min(this.armyT, 8);
    if (this.wanted >= 5) {
      this.tankT -= dt;
      const tanks = this.city.vehicles.filter((v) => v.kind === 'tank' && v.broken === 0).length;
      if (this.tankT <= 0 && tanks === 0) {
        this.tankT = 50;
        this.spawnArmy('tank');
      }
    }
  }
}
