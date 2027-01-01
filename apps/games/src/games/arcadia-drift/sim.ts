// Arcadia Drift rules. The host's device runs this; friends send inputs and draw the host's snapshots.
// No DOM here.
import {
  ENEMIES, HEROES, MAX_PLAYERS, PRIZES, TILE, UPGRADES, newProgress, tokensLine, upgradeCost,
  type EnemyKind, type Progress, type SceneId, type ZoneId,
} from './data';
import {
  HUB_START, HUB_THINGS, T, TOKENS_R, breakable, caveMap, hubMap, isSolid, lineClear, moveCircle, rng, tileAt, type Cave, type TileMap,
} from './maps';
import { newTower, stepTower, towerJoin, towerView, type TowerState, type TowerView } from './tower';
import { newSnake, snakeJoin, snakeView, stepSnake, type SnakeState, type SnakeView } from './snake';
import { breakerJoin, breakerView, newBreaker, stepBreaker, type BreakerState, type BreakerView } from './breaker';

import { CARTS, bossOf, cartOf, floorName, hasLink, offer, LINKS, type Bag, type CartId } from './carts';

export const PR = 13; // player radius

export interface Input {
  mx: number;
  my: number;
  /** Aim direction (0, 0 means "aim for me"). */
  ax: number;
  ay: number;
  atk: number;
  /** Press counters: a change means a new press. */
  spc: number;
  use: number;
  roll: number;
}
export const noInput = (): Input => ({ mx: 0, my: 0, ax: 0, ay: 0, atk: 0, spc: 0, use: 0, roll: 0 });

/** The part of a player that walking needs, so a friend's device can move its own hero the same way. */
export interface Mover {
  x: number;
  y: number;
  face: number;
  rollT: number;
  rollCd: number;
  rvx: number;
  rvy: number;
  seenRoll: number;
  dashT: number;
  dvx: number;
  dvy: number;
  boostT: number;
}

export interface Player extends Mover {
  id: number;
  name: string;
  hero: number;
  bot: boolean;
  hp: number;
  maxHp: number;
  down: number;
  inv: number;
  atkCd: number;
  spcCd: number;
  atkAnim: number;
  input: Input;
  seenSpc: number;
  seenUse: number;
  dashHit: Set<number>;
  bumpCd: number;
  kills: number;
  /** Power cartridges, and the picks still waiting for an answer. */
  bag: Bag;
  offers: CartId[][];
  pickT: number;
  /** Firewall bubble: up or not, and seconds until it grows back. */
  shield: boolean;
  shieldT: number;
  orbT: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cd: number;
  t: number;
  face: number;
  hit: number;
  /** Bosses: 0 asleep, 1 awake. Tele: seconds until a slam lands. */
  awake: number;
  tele: number;
  phase: number;
  kx: number;
  ky: number;
  /** Golden: bigger, tougher, and drops a chest. */
  elite: boolean;
  burn: number;
  burnBy: number;
  burnT: number;
  slow: number;
  /** Rust Rex's charge, and how long he's dizzy after hitting a wall. */
  vx: number;
  vy: number;
  run: number;
  dizzy: number;
}

export interface Shot {
  id: number;
  kind: 'bolt' | 'orb' | 'laser' | 'ball' | 'grav' | 'arrow' | 'bullet' | 'ebolt' | 'cube' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  enemy: boolean;
  owner: number;
  pierce: number;
  r: number;
  hitIds?: number[];
}

export interface Pickup {
  id: number;
  kind: 'ticket' | 'cube' | 'heart' | 'key' | 'chest';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

export interface Ally {
  id: number;
  kind: 'turret' | 'pet';
  x: number;
  y: number;
  life: number;
  cd: number;
  owner: number;
  face: number;
}

export type Ev =
  | { k: 'tile'; i: number; v: number }
  | { k: 'hit'; x: number; y: number; d: number; c?: number }
  | { k: 'die'; x: number; y: number; e: EnemyKind }
  | { k: 'boom'; x: number; y: number; r: number; c: number }
  | { k: 'sw'; p: number; hero: number }
  | { k: 'hurt'; p: number }
  | { k: 'down'; p: number }
  | { k: 'up'; p: number }
  | { k: 'pick'; p: number; what: Pickup['kind'] }
  | { k: 'say'; who: string; text: string; p?: number }
  | { k: 'toast'; text: string; p?: number }
  | { k: 'scene'; id: SceneId }
  | { k: 'open'; p: number; what: 'shop' | 'bench' }
  | { k: 'heal'; x: number; y: number }
  | { k: 'sfx'; s: string; p?: number }
  | { k: 'spc'; p: number; hero: number }
  | { k: 'wave'; n: number }
  | { k: 'offer'; p: number; ids: CartId[]; left: number }
  | { k: 'cart'; p: number; id: string; link?: string }
  | { k: 'floor'; n: number }
  | { k: 'win' };


export interface State {
  t: number;
  zone: ZoneId;
  seed: number;
  map: TileMap | null;
  cave: Cave | null;
  tileHp: Map<number, number>;
  /** Tile changes since the zone was made, so a friend joining late gets the same map. */
  changes: Map<number, number>;
  players: Player[];
  enemies: Enemy[];
  shots: Shot[];
  pickups: Pickup[];
  allies: Ally[];
  prog: Progress;
  keys: number;
  portal: { x: number; y: number } | null;
  warp: { to: ZoneId; t: number; by: number; floor?: number } | null;
  tower: TowerState | null;
  snake: SnakeState | null;
  brk: BreakerState | null;
  bossId: number;
  events: Ev[];
  nid: number;
  talkN: number;
  flow: Int32Array | null;
  flowT: number;
  /** Zone changes, so the host can send the new map to friends. */
  zoneRev: number;
  homeT: number;
  /** Blockdeep floor (1 is the top), and the way down once the boss is beaten. */
  floor: number;
  stairs: { x: number; y: number } | null;
  /** Shared second chances on the deeper floors. */
  lives: number;
}

const rnd = Math.random;

export function newState(prog: Progress = newProgress()): State {
  const s: State = {
    t: 0, zone: 'hub', seed: 1, map: hubMap(), cave: null, tileHp: new Map(), changes: new Map(),
    players: [], enemies: [], shots: [], pickups: [], allies: [], prog, keys: 0, portal: null, warp: null,
    tower: null, snake: null, brk: null, bossId: -1, events: [], nid: 1, talkN: 0, flow: null, flowT: 0, zoneRev: 0, homeT: 0, floor: 1, stairs: null, lives: 3,
  };
  return s;
}

// ---------- players ----------

export const playerSpeed = (s: State, hero: number) => HEROES[hero].speed * (1 + 0.06 * s.prog.up.speed);
export const playerMaxHp = (s: State, hero: number) => HEROES[hero].hp + 20 * s.prog.up.heart;
const dmgMult = (s: State, p?: Player) => (1 + 0.15 * s.prog.up.power) * (p?.bag.rage && p.hp < p.maxHp * (hasLink(p.bag, 'comeback') ? 0.7 : 0.4) ? 1 + 0.4 * p.bag.rage : 1);
const asleep = (e: Enemy) => !!ENEMIES[e.kind].boss && !e.awake;

const humans = (s: State) => s.players.filter((p) => !p.bot);

export function addPlayer(s: State, id: number, name: string, hero: number, bot = false): Player | null {
  if (!bot && humans(s).length >= MAX_PLAYERS) return null;
  const h = Math.max(0, Math.min(HEROES.length - 1, hero | 0));
  const p: Player = {
    id, name, hero: h, bot, x: HUB_START.x, y: HUB_START.y, face: Math.PI / 2, rollT: 0, rollCd: 0, rvx: 0, rvy: 0, seenRoll: 0,
    dashT: 0, dvx: 0, dvy: 0, boostT: 0, hp: 0, maxHp: 0, down: 0, inv: 0, atkCd: 0, spcCd: 0, atkAnim: 0, input: noInput(),
    seenSpc: 0, seenUse: 0, dashHit: new Set(), bumpCd: 0, kills: 0, bag: {}, offers: [], pickT: 0, shield: false, shieldT: 0, orbT: 0,
  };
  p.maxHp = playerMaxHp(s, h);
  p.hp = p.maxHp;
  s.players.push(p);
  placePlayer(s, p, s.players.length - 1);
  // a friend joining in the middle of a cabinet gets a climber, a serpent or a paddle
  if (s.tower) towerJoin(s, s.tower, p);
  if (s.snake) snakeJoin(s.snake, p);
  if (s.brk) breakerJoin(s, s.brk, p);
  // and in the deep caves, cartridges to catch up
  if (s.zone === 'blockdeep') for (let i = 0; i < Math.min(6, s.floor); i++) giveOffer(s, p);
  return p;
}

export function removePlayer(s: State, id: number) {
  s.players = s.players.filter((p) => p.id !== id);
  s.tower?.bodies.delete(id);
  s.snake?.snakes.delete(id);
}

export function setHero(s: State, id: number, hero: number) {
  const p = s.players.find((x) => x.id === id);
  if (!p || s.zone !== 'hub') return;
  p.hero = Math.max(0, Math.min(HEROES.length - 1, hero | 0));
  p.maxHp = playerMaxHp(s, p.hero);
  p.hp = p.maxHp;
}

function placePlayer(s: State, p: Player, i: number) {
  const base = s.zone === 'hub' ? HUB_START : s.zone === 'blockdeep' && s.cave ? s.cave.start : HUB_START;
  const a = (i / 8) * Math.PI * 2;
  const rr = i === 0 ? 0 : 34;
  p.x = base.x + Math.cos(a) * rr;
  p.y = base.y + Math.sin(a) * rr;
  if (s.map) {
    // nudge out of anything solid
    for (let k = 0; k < 8 && isSolid(tileAt(s.map, Math.floor(p.x / TILE), Math.floor(p.y / TILE))); k++) { p.x = base.x; p.y = base.y + k * 4; }
  }
}

/** Walking, rolling and dashing. Shared by the host and a friend's own prediction. */
export function stepMove(map: TileMap | null, zone: ZoneId, m: Mover, input: Input, speed: number, dt: number) {
  if (!map) return;
  if (m.rollCd > 0) m.rollCd -= dt;
  if (input.roll !== m.seenRoll) {
    m.seenRoll = input.roll;
    if (m.rollCd <= 0) {
      const l = Math.hypot(input.mx, input.my);
      const a = l > 0.2 ? Math.atan2(input.my, input.mx) : m.face;
      m.rvx = Math.cos(a);
      m.rvy = Math.sin(a);
      m.rollT = 0.28;
      m.rollCd = 0.9;
    }
  }
  let vx: number, vy: number;
  let sp = speed;
  if (m.boostT > 0) { sp *= 1.7; m.boostT -= dt; }
  if (m.dashT > 0) {
    vx = m.dvx; vy = m.dvy; m.dashT -= dt;
  } else if (m.rollT > 0) {
    vx = m.rvx * sp * 2.5; vy = m.rvy * sp * 2.5; m.rollT -= dt;
  } else {
    let mx = input.mx, my = input.my;
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    vx = mx * sp; vy = my * sp;
    if (l > 0.15 && !input.atk) m.face = Math.atan2(my, mx);
  }
  [m.x, m.y] = moveCircle(map, m.x, m.y, vx * dt, vy * dt, PR);
  if (zone === 'hub') {
    // Tokens is solid
    const tk = HUB_THINGS.find((t) => t.kind === 'tokens')!;
    const dx = m.x - tk.x, dy = m.y - tk.y, d = Math.hypot(dx, dy), min = TOKENS_R + PR;
    if (d < min && d > 0.01) { m.x = tk.x + (dx / d) * min; m.y = tk.y + (dy / d) * min; }
  }
}

// ---------- zones ----------

const ZONE_NAMES: Record<ZoneId, string> = { hub: 'the Old Arcade', blockdeep: 'Blockdeep Caverns', tower: 'the Glitch Tower', snake: 'Pixel Serpents', breaker: 'Heart Breaker' };
export const zoneName = (z: ZoneId) => ZONE_NAMES[z];

function sceneOnce(s: State, id: SceneId) {
  if (s.prog.seen.includes(id)) return;
  s.prog.seen.push(id);
  s.events.push({ k: 'scene', id });
}

// ---------- power cartridges ----------

const n0 = (v: number | undefined) => v ?? 0;
function giveOffer(s: State, p: Player) {
  // work out the three when it's their turn, so two waiting picks can't offer more than fits
  p.offers.push([]);
  if (p.offers.length === 1) openOffer(s, p);
}
function openOffer(s: State, p: Player) {
  while (p.offers.length) {
    const ids = offer(p.bag);
    if (ids.length) {
      p.offers[0] = ids;
      p.pickT = 14;
      s.events.push({ k: 'offer', p: p.id, ids, left: p.offers.length });
      return;
    }
    p.offers.shift();
  }
}
/** A player picked a cartridge from the three on offer. */
export function pickCart(s: State, pid: number, id: string) {
  const p = s.players.find((x) => x.id === pid);
  const c = cartOf(id);
  if (!p || !c || !p.offers.length || !p.offers[0].includes(c.id)) return;
  const had = LINKS.filter((l) => hasLink(p.bag, l.id)).length;
  p.bag[c.id] = n0(p.bag[c.id]) + 1;
  p.offers.shift();
  p.inv = Math.max(p.inv, 1);
  const links = LINKS.filter((l) => hasLink(p.bag, l.id));
  const made = links.length > had ? links.find((l) => l.a === c.id || l.b === c.id) : undefined;
  s.events.push({ k: 'cart', p: p.id, id: c.id, link: made?.id });
  if (made && humans(s).length > 1) s.events.push({ k: 'toast', text: `${p.name} linked ${made.icon} ${made.name}!` });
  if (c.id === 'wall') p.shield = true;
  openOffer(s, p);
}

export function enterZone(s: State, zone: ZoneId, floor = 1) {
  s.floor = zone === 'blockdeep' ? Math.max(1, floor) : 1;
  if (zone !== 'blockdeep' || s.floor === 1) { s.lives = 3; for (const p of s.players) { p.bag = {}; p.offers = []; p.shield = false; } }
  s.stairs = null;
  s.zone = zone;
  s.zoneRev++;
  s.enemies = [];
  s.shots = [];
  s.pickups = [];
  s.allies = [];
  s.tileHp.clear();
  s.changes.clear();
  s.portal = null;
  s.warp = null;
  s.tower = null;
  s.snake = null;
  s.brk = null;
  s.cave = null;
  s.keys = 0;
  s.bossId = -1;
  s.flow = null;
  s.homeT = 0;
  s.seed = (Math.random() * 1e9) | 0;
  // from level 2 the tower has a twist, tucked into the seed's last two bits (the friends build their map from it)
  if (zone === 'tower') s.seed = (s.seed & ~3) | (s.prog.lv.tower ? 1 + ((s.prog.lv.tower - 1) % 3) : 0);
  if (zone === 'hub') {
    s.map = hubMap();
    sceneOnce(s, 'intro');
  } else if (zone === 'blockdeep') {
    s.cave = caveMap(s.seed);
    s.map = s.cave.map;
    const n = humans(s).length;
    for (const sp of s.cave.spawns) spawnEnemy(s, deeper(sp.kind, s.floor), sp.x, sp.y, n, rnd() < 0.05 + 0.02 * s.floor);
    for (const c of s.cave.chests) addPickup(s, 'chest', c.x, c.y, 0, 0);
    for (const k of s.cave.keys) addPickup(s, 'key', k.x, k.y, 0, 0);
    const boss = spawnEnemy(s, bossOf(s.floor), s.cave.boss.x, s.cave.boss.y, n);
    s.bossId = boss.id;
    s.events.push({ k: 'floor', n: s.floor });
    for (const p of s.players) giveOffer(s, p);
    if (s.floor > 1) s.events.push({ k: 'toast', text: `Floor ${s.floor}: ${floorName(s.floor)}. The team has ${s.lives} ${s.lives === 1 ? 'life' : 'lives'} left.` });
    sceneOnce(s, 'blockdeep_in');
  } else {
    s.map = null;
    s.players.forEach((p) => { p.inv = 0; p.atkCd = 0; p.atkAnim = 0; p.seenUse = p.input.use; p.seenSpc = p.input.spc; });
    if (zone === 'tower') { s.tower = newTower(s); sceneOnce(s, 'tower_in'); }
    else if (zone === 'snake') { s.snake = newSnake(s); sceneOnce(s, 'snake_in'); }
    else if (zone === 'breaker') { s.brk = newBreaker(s); sceneOnce(s, 'breaker_in'); }
  }
  s.players.forEach((p, i) => {
    p.down = 0;
    p.maxHp = playerMaxHp(s, p.hero);
    p.hp = p.maxHp;
    p.inv = 1.5;
    p.rollT = 0; p.dashT = 0; p.boostT = 0;
    p.spcCd = 0;
    if (zone === 'hub' || zone === 'blockdeep') placePlayer(s, p, i);
  });
}

// ---------- spawning ----------

/** Deeper floors swap some of the usual glitches for nastier ones. */
function deeper(kind: EnemyKind, floor: number): EnemyKind {
  const roll = rnd();
  if (roll > 0.12 + floor * 0.12) return kind;
  const pool: EnemyKind[] = floor === 1 ? ['bomber'] : floor === 2 ? ['bomber', 'blob'] : ['bomber', 'blob', 'guard'];
  return pool[Math.floor(rnd() * pool.length)];
}
const floorHp = (s: State) => 1 + 0.5 * (s.floor - 1) + 0.12 * (s.floor - 1) ** 2;
const floorDmg = (s: State) => 1 + 0.15 * (s.floor - 1);

function spawnEnemy(s: State, kind: EnemyKind, x: number, y: number, players: number, elite = false): Enemy {
  const d = ENEMIES[kind];
  const scale = d.boss ? 0.55 + 0.45 * Math.max(1, players) : 0.75 + 0.25 * Math.max(1, players);
  const hp = Math.round(d.hp * scale * floorHp(s) * (elite ? 3 : 1));
  const e: Enemy = { id: s.nid++, kind, x, y, hp, maxHp: hp, cd: 0.5 + rnd(), t: rnd() * 10, face: Math.PI, hit: 0, awake: 0, tele: 0, phase: 0, kx: 0, ky: 0, elite, burn: 0, burnBy: -1, burnT: 0, slow: 0, vx: 0, vy: 0, run: 0, dizzy: 0 };
  s.enemies.push(e);
  return e;
}

function addPickup(s: State, kind: Pickup['kind'], x: number, y: number, vx: number, vy: number) {
  s.pickups.push({ id: s.nid++, kind, x, y, vx, vy, age: 0 });
}

function scatter(s: State, kind: Pickup['kind'], x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, v = 60 + rnd() * 120;
    addPickup(s, kind, x, y, Math.cos(a) * v, Math.sin(a) * v);
  }
}

// ---------- the step ----------

export function step(s: State, dt: number) {
  s.t += dt;
  if (s.warp) {
    s.warp.t -= dt;
    if (s.warp.t <= 0) { enterZone(s, s.warp.to, s.warp.floor); return; }
  }
  if (s.tower) { stepTower(s, s.tower, dt); return; }
  if (s.snake) { stepSnake(s, s.snake, dt); return; }
  if (s.brk) { stepBreaker(s, s.brk, dt); return; }
  // picking a cartridge on your own stops the caves. With friends, you're safe while you pick (and it picks for you
  // if you take ages).
  if (s.zone === 'blockdeep') {
    const people = humans(s);
    if (people.length === 1 && people[0].offers.length) return;
    for (const p of people) if (p.offers.length) { p.inv = Math.max(p.inv, 0.5); p.pickT -= dt; if (p.pickT <= 0) pickCart(s, p.id, p.offers[0][0]); }
  }
  for (const p of s.players) { stepPlayer(s, p, dt); if (s.zone === 'blockdeep') stepBag(s, p, dt); }
  stepEnemies(s, dt);
  stepShots(s, dt);
  stepAllies(s, dt);
  stepPickups(s, dt);
}

function stepPlayer(s: State, p: Player, dt: number) {
  const inp = p.input;
  if (p.inv > 0) p.inv -= dt;
  if (p.atkCd > 0) p.atkCd -= dt;
  if (p.spcCd > 0) p.spcCd -= dt * (1 + 0.3 * n0(p.bag.quick));
  if (p.atkAnim > 0) p.atkAnim -= dt;
  if (p.bumpCd > 0) p.bumpCd -= dt;
  if (p.down > 0) {
    // friends standing close pick you up faster
    const helpers = s.players.filter((o) => o !== p && o.down <= 0 && (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < 70 * 70).length;
    p.down -= dt * (1 + helpers * 2.5);
    p.seenSpc = inp.spc; p.seenUse = inp.use; p.seenRoll = inp.roll;
    if (p.down <= 0) {
      p.down = 0;
      p.hp = Math.round(p.maxHp * 0.6);
      p.inv = 2;
      s.events.push({ k: 'up', p: p.id });
    }
    return;
  }
  const rolling = p.rollT > 0;
  stepMove(s.map, s.zone, p, inp, playerSpeed(s, p.hero), dt);
  if (!rolling && p.rollT > 0 && p.bag.step && s.zone === 'blockdeep') {
    explode(s, p.x, p.y, 62 + 10 * p.bag.step, 16 * p.bag.step * dmgMult(s, p), false, p);
    if (hasLink(p.bag, 'phase') && p.bag.wall) p.shield = true;
  }
  if (p.dashT > 0 || p.boostT > 0) contactHits(s, p);
  if (inp.use !== p.seenUse) { p.seenUse = inp.use; use(s, p); }
  if (inp.spc !== p.seenSpc) { p.seenSpc = inp.spc; if (p.spcCd <= 0 && s.zone !== 'hub') special(s, p); }
  if (inp.atk && p.atkCd <= 0 && s.zone !== 'hub') attack(s, p);
}

/** The cartridges that work by themselves: the bubble growing back, and the cubes going round. */
function stepBag(s: State, p: Player, dt: number) {
  if (p.bag.wall && !p.shield) { p.shieldT -= dt; if (p.shieldT <= 0) p.shield = true; }
  const n = n0(p.bag.orbit);
  if (!n || p.down > 0) return;
  p.orbT -= dt;
  if (p.orbT > 0) return;
  p.orbT = 0.3;
  const m = dmgMult(s, p);
  const shoots = hasLink(p.bag, 'cannon') && Math.floor(s.t / 0.3) % 3 === 0;
  for (let i = 0; i < n; i++) {
    const [ox, oy] = orbitAt(p.x, p.y, i, n, s.t);
    let near: Enemy | null = null, bd = 300 * 300;
    for (const e of [...s.enemies]) {
      if (asleep(e)) continue;
      const d = (e.x - ox) ** 2 + (e.y - oy) ** 2;
      if (d < (ENEMIES[e.kind].r + 14) ** 2) hurtEnemy(s, e, 9 * m, (e.x - p.x) * 2, (e.y - p.y) * 2, p, true);
      else if (d < bd) { bd = d; near = e; }
    }
    if (shoots && near && s.map && lineClear(s.map, ox, oy, near.x, near.y)) {
      const a = Math.atan2(near.y - oy, near.x - ox);
      s.shots.push({ id: s.nid++, kind: 'laser', x: ox, y: oy, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, life: 0.6, dmg: 8 * m, enemy: false, owner: p.id, pierce: 0, r: 4 });
    }
  }
}
/** Where orbiting cube `i` of `n` is (the picture uses this too). */
export const orbitAt = (x: number, y: number, i: number, n: number, t: number): [number, number] => {
  const a = t * 2.6 + (i / n) * Math.PI * 2;
  return [x + Math.cos(a) * 58, y + Math.sin(a) * 58];
};

function aimAt(s: State, p: Player, range: number): number {
  if (Math.abs(p.input.ax) + Math.abs(p.input.ay) > 0.05) return Math.atan2(p.input.ay, p.input.ax);
  let best: Enemy | null = null, bd = range * range;
  for (const e of s.enemies) {
    if (asleep(e)) continue;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bd && (!s.map || lineClear(s.map, p.x, p.y, e.x, e.y))) { bd = d; best = e; }
  }
  return best ? Math.atan2(best.y - p.y, best.x - p.x) : p.face;
}

function attack(s: State, p: Player) {
  const h = HEROES[p.hero];
  p.atkCd = h.rate / (1 + 0.18 * n0(p.bag.haste));
  p.atkAnim = 0.22;
  const a = aimAt(s, p, h.attack === 'melee' ? 130 : 380);
  p.face = a;
  const dmg = h.dmg * dmgMult(s, p);
  for (let i = 0; i < n0(p.bag.echo); i++) {
    const b = a + [0.22, -0.22, 0.44][i];
    s.shots.push({ id: s.nid++, kind: 'bolt', x: p.x + Math.cos(b) * 16, y: p.y + Math.sin(b) * 16, vx: Math.cos(b) * 520, vy: Math.sin(b) * 520, life: 0.6, dmg: Math.max(3, dmg * 0.45), enemy: false, owner: p.id, pierce: 0, r: 5, hitIds: [] });
  }
  s.events.push({ k: 'sw', p: p.id, hero: p.hero });
  if (h.attack === 'melee') {
    for (const e of s.enemies) {
      if (asleep(e)) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > h.reach + ENEMIES[e.kind].r + 6) continue;
      let da = Math.atan2(dy, dx) - a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) < 1.25 || d < ENEMIES[e.kind].r + PR + 4) hurtEnemy(s, e, dmg, Math.cos(a) * 160, Math.sin(a) * 160, p);
    }
    // mining: the block in front of you
    if (s.map) {
      const tx = Math.floor((p.x + Math.cos(a) * (PR + 14)) / TILE), ty = Math.floor((p.y + Math.sin(a) * (PR + 14)) / TILE);
      hurtTile(s, tx, ty, dmg);
    }
  } else {
    const kind: Shot['kind'] = h.special === 'grav' ? 'bolt' : h.special === 'heal' ? 'orb' : h.special === 'turret' ? 'laser' : h.special === 'cannon' ? 'bullet' : 'arrow';
    const sp = h.reach;
    s.shots.push({ id: s.nid++, kind, x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.85, dmg, enemy: false, owner: p.id, pierce: h.pierce ?? 0, r: kind === 'orb' ? 9 : 5, hitIds: [] });
  }
}

function special(s: State, p: Player) {
  const h = HEROES[p.hero];
  p.spcCd = h.specialCd;
  const m = dmgMult(s, p);
  const a = aimAt(s, p, 420);
  s.events.push({ k: 'spc', p: p.id, hero: p.hero });
  switch (h.special) {
    case 'spin':
      p.atkAnim = 0.45;
      for (const e of [...s.enemies]) if (!asleep(e) && Math.hypot(e.x - p.x, e.y - p.y) < 95 + ENEMIES[e.kind].r) hurtEnemy(s, e, 30 * m, (e.x - p.x) * 3, (e.y - p.y) * 3, p);
      s.events.push({ k: 'boom', x: p.x, y: p.y, r: 95, c: 0 });
      if (s.map) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) hurtTile(s, Math.floor(p.x / TILE) + dx, Math.floor(p.y / TILE) + dy, 20 * m);
      break;
    case 'dash':
      p.dashT = 0.2; p.dvx = Math.cos(a) * 950; p.dvy = Math.sin(a) * 950; p.face = a; p.inv = Math.max(p.inv, 0.3); p.dashHit.clear();
      break;
    case 'boost':
      p.boostT = 2.6; p.dashHit.clear();
      break;
    case 'grav':
      s.shots.push({ id: s.nid++, kind: 'grav', x: p.x, y: p.y, vx: Math.cos(a) * 330, vy: Math.sin(a) * 330, life: 0.7, dmg: 48 * m, enemy: false, owner: p.id, pierce: 99, r: 10 });
      break;
    case 'cannon':
      s.shots.push({ id: s.nid++, kind: 'ball', x: p.x, y: p.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, life: 1.1, dmg: 50 * m, enemy: false, owner: p.id, pierce: 0, r: 10 });
      break;
    case 'heal':
      for (const o of s.players) {
        if (Math.hypot(o.x - p.x, o.y - p.y) > 170) continue;
        if (o.down > 0) { o.down = 0; o.hp = Math.round(o.maxHp * 0.5); o.inv = 1.5; s.events.push({ k: 'up', p: o.id }); }
        else o.hp = Math.min(o.maxHp, o.hp + 45);
      }
      s.events.push({ k: 'heal', x: p.x, y: p.y });
      break;
    case 'turret':
      s.allies.push({ id: s.nid++, kind: 'turret', x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 24, life: 9, cd: 0, owner: p.id, face: a });
      break;
    case 'pet':
      s.allies.push({ id: s.nid++, kind: 'pet', x: p.x, y: p.y, life: 12, cd: 0, owner: p.id, face: a });
      break;
  }
}

function contactHits(s: State, p: Player) {
  const m = dmgMult(s);
  for (const e of s.enemies) {
    if (p.dashHit.has(e.id) || asleep(e)) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < ENEMIES[e.kind].r + PR + 10) {
      p.dashHit.add(e.id);
      hurtEnemy(s, e, (p.dashT > 0 ? 26 : 16) * m, (e.x - p.x) * 6, (e.y - p.y) * 6, p);
    }
  }
  // turbo hits each enemy again after a moment
  if (p.boostT > 0 && p.bumpCd <= 0) { p.bumpCd = 0.45; p.dashHit.clear(); }
}

function use(s: State, p: Player) {
  if (s.zone === 'hub') {
    let best: (typeof HUB_THINGS)[number] | null = null, bd = 78 * 78;
    for (const th of HUB_THINGS) {
      const ty = th.kind === 'cab' ? th.y + TILE * 0.6 : th.y;
      const d = (th.x - p.x) ** 2 + (ty - p.y) ** 2;
      if (d < bd) { bd = d; best = th; }
    }
    if (!best) return;
    if (best.kind === 'tokens') s.events.push({ k: 'say', who: 'Tokens', text: tokensSays(s), p: p.id });
    else if (best.kind === 'shop' || best.kind === 'bench') s.events.push({ k: 'open', p: p.id, what: best.kind });
    else if (best.kind === 'cab') {
      const w = best.world;
      const need = CAB_NEED[w];
      if (s.prog.shards < need) {
        s.events.push({ k: 'say', who: 'Tokens', text: CAB_LOCKED[w], p: p.id });
        return;
      }
      if (s.warp && s.warp.to === w) { s.warp = null; s.events.push({ k: 'toast', text: `${p.name} stopped the jump.` }); return; }
      s.warp = { to: w, t: 2.5, by: p.id };
      s.events.push({ k: 'toast', text: `${p.name} is jumping everyone into ${zoneName(w)}!` });
    }
  } else if (s.zone === 'blockdeep') {
    if (s.portal && Math.hypot(s.portal.x - p.x, s.portal.y - p.y) < 70) {
      if (!s.warp) { s.warp = { to: 'hub', t: 1.5, by: p.id }; s.events.push({ k: 'toast', text: 'Heading home to the arcade…' }); }
    } else if (s.stairs && Math.hypot(s.stairs.x - p.x, s.stairs.y - p.y) < 70 && !s.warp) {
      s.warp = { to: 'blockdeep', t: 2, by: p.id, floor: s.floor + 1 };
      s.events.push({ k: 'toast', text: `${p.name} is taking everyone down to floor ${s.floor + 1}!` });
    }
  }
}

/** Memory Shards each cabinet needs before it wakes up. */
export const CAB_NEED: Record<'blockdeep' | 'tower' | 'snake' | 'breaker', number> = { blockdeep: 0, tower: 1, snake: 2, breaker: 3 };
const CAB_LOCKED: Record<'blockdeep' | 'tower' | 'snake' | 'breaker', string> = {
  blockdeep: '',
  tower: 'The Glitch Tower needs power from a Memory Shard. Try Blockdeep Caverns first!',
  snake: 'Pixel Serpents is still asleep. Climb the Glitch Tower to wake it up!',
  breaker: 'That\'s Milo\'s own cabinet. It needs all three Memory Shards to turn on.',
};

let tokensCount = 0;
function tokensSays(s: State) {
  const lines = tokensLines(s.prog.shards + (s.prog.finale ? 1 : 0));
  return lines[tokensCount++ % lines.length];
}
const tokensLines = (sh: number) => [0, 1, 2].map((n) => tokensLine(sh, n));

// ---------- tiles ----------

function setTile(s: State, tx: number, ty: number, v: number) {
  if (!s.map) return;
  const i = ty * s.map.w + tx;
  s.map.t[i] = v;
  s.changes.set(i, v);
  s.events.push({ k: 'tile', i, v });
}

function hurtTile(s: State, tx: number, ty: number, dmg: number) {
  if (!s.map) return;
  const v = tileAt(s.map, tx, ty);
  if (!breakable(v)) return;
  const i = ty * s.map.w + tx;
  const hp = (s.tileHp.get(i) ?? (v === T.stone ? 34 : v === T.ore ? 40 : v === T.glitch ? 26 : 60)) - dmg;
  const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
  if (hp > 0) { s.tileHp.set(i, hp); s.events.push({ k: 'hit', x: cx, y: cy, d: 0, c: v }); return; }
  s.tileHp.delete(i);
  setTile(s, tx, ty, T.floor);
  s.events.push({ k: 'boom', x: cx, y: cy, r: 18, c: v });
  if (v === T.ore) { scatter(s, 'ticket', cx, cy, 2 + Math.floor(rnd() * 2)); scatter(s, 'cube', cx, cy, 1); }
  else if (v === T.glitch) { scatter(s, 'cube', cx, cy, 1); if (rnd() < 0.25) spawnEnemy(s, 'glitchling', cx, cy, humans(s).length); }
  else if (v === T.stone && rnd() < 0.06) scatter(s, 'cube', cx, cy, 1);
  s.flowT = 0;
}

// ---------- enemies ----------

/** `by` is whose hit it was; `quiet` hits (fire, zaps, cubes, blasts) don't set off more cartridges. */
function hurtEnemy(s: State, e: Enemy, dmg: number, kx: number, ky: number, by?: Player, quiet = false) {
  if (e.hp <= 0) return;
  // a Mirror Guard's shield stops nearly everything from the front: get behind it, or use your special
  if (e.kind === 'guard' && !quiet && e.dizzy <= 0 && Math.hypot(kx, ky) > 1) {
    const from = Math.atan2(-ky, -kx);
    if (Math.cos(from - e.face) > 0.45 && dmg < 25) { dmg *= 0.15; e.hit = 0.05; s.events.push({ k: 'boom', x: e.x + Math.cos(e.face) * 14, y: e.y + Math.sin(e.face) * 14, r: 16, c: 0 }); }
  }
  if (e.dizzy > 0) dmg *= 2;
  const b = by?.bag;
  if (b && !quiet) {
    if (b.crit && rnd() < 0.12 * b.crit) { dmg *= 2.5; if (hasLink(b, 'speedrun')) by!.spcCd = Math.max(0, by!.spcCd - 0.7); }
    if (b.burn) { e.burn = 3; e.burnBy = by!.id; }
    if (b.frost) e.slow = Math.max(e.slow, 1 + 0.6 * b.frost);
    const storm = hasLink(b, 'storm');
    if (b.zap && (storm || rnd() < 0.25 * b.zap)) {
      let left = storm ? 3 : 1;
      for (const o of [...s.enemies]) {
        if (left <= 0) break;
        if (o === e || o.hp <= 0 || asleep(o) || Math.hypot(o.x - e.x, o.y - e.y) > 150) continue;
        left--;
        s.events.push({ k: 'boom', x: o.x, y: o.y - 8, r: 20, c: 0 });
        hurtEnemy(s, o, dmg * 0.6, 0, 0, by, true);
      }
    }
  }
  const d = Math.max(1, Math.round(dmg));
  e.hp -= d;
  e.hit = 0.12;
  const heavy = ENEMIES[e.kind].boss ? 0.05 : e.kind === 'golem' ? 0.35 : 1;
  e.kx += kx * heavy;
  e.ky += ky * heavy;
  if (ENEMIES[e.kind].boss) e.awake = 1;
  s.events.push({ k: 'hit', x: e.x, y: e.y - ENEMIES[e.kind].r, d });
  if (e.hp <= 0) killEnemy(s, e, by);
}

function killEnemy(s: State, e: Enemy, by?: Player) {
  const def = ENEMIES[e.kind];
  s.events.push({ k: 'die', x: e.x, y: e.y, e: e.kind });
  s.enemies = s.enemies.filter((x) => x !== e);
  const n = Math.max(0, Math.round(def.loot * (0.5 + rnd()) * (e.elite ? 3 : 1) * (1 + 0.3 * n0(by?.bag.magnet)) * (1 + 0.15 * (s.floor - 1))));
  scatter(s, 'ticket', e.x, e.y, Math.min(n, 30));
  if (s.zone === 'blockdeep' && rnd() < 0.3) scatter(s, 'cube', e.x, e.y, 1);
  if (rnd() < 0.08) scatter(s, 'heart', e.x, e.y, 1);
  if (e.elite) addPickup(s, 'chest', e.x, e.y, 0, 0);
  if (e.kind === 'blob') for (const d of [-1, 1]) spawnEnemy(s, 'glitchling', e.x + d * 12, e.y, humans(s).length);
  if (e.kind === 'bomber') blast(s, e);
  if (by) {
    by.kills++;
    if (by.bag.vamp) by.hp = Math.min(by.maxHp, by.hp + 3 * by.bag.vamp * (hasLink(by.bag, 'comeback') && by.hp < by.maxHp * 0.7 ? 2 : 1));
    if (by.bag.pop) {
      const fire = hasLink(by.bag, 'fireworks');
      explode(s, e.x, e.y, (fire ? 100 : 66) + 8 * by.bag.pop, 14 * by.bag.pop * dmgMult(s, by), false, by, fire);
    }
  }
  if (def.boss && e.id === s.bossId) {
    scatter(s, 'cube', e.x, e.y, 8 + 2 * s.floor);
    // whoever is left in the hall goes with the boss
    s.shots = s.shots.filter((h) => !h.enemy);
    const cx = s.cave ? s.cave.boss.x : e.x, cy = s.cave ? s.cave.boss.y : e.y;
    s.portal = { x: cx - 80, y: cy };
    s.stairs = { x: cx + 80, y: cy };
    const best = s.floor > s.prog.deep;
    if (best) s.prog.deep = s.floor;
    s.events.push({ k: 'say', who: 'Tokens', text: `You did it! ${def.name.replace(/^The /, 'The ')} is down! Take the portal home and keep everything, or take the stairs down to floor ${s.floor + 1} with all your cartridges. It gets tougher down there!` });
    if (s.prog.shards < 1) { s.prog.shards = 1; s.events.push({ k: 'scene', id: 'blockdeep_win' }); }
    else if (best) s.events.push({ k: 'toast', text: `🏆 New record: floor ${s.floor} beaten!` });
    s.events.push({ k: 'win' });
  }
}

/** A Fuse Bug goes off: it hurts everybody close, glitches too, and breaks blocks. */
function blast(s: State, e: Enemy) {
  s.events.push({ k: 'boom', x: e.x, y: e.y, r: 84, c: 3 });
  for (const p of s.players) if (Math.hypot(p.x - e.x, p.y - e.y) < 84) hurtPlayer(s, p, ENEMIES.bomber.dmg);
  for (const o of [...s.enemies]) if (o !== e && o.hp > 0 && !asleep(o) && Math.hypot(o.x - e.x, o.y - e.y) < 90) hurtEnemy(s, o, 45, 0, 0, undefined, true);
  if (s.map) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) hurtTile(s, Math.floor(e.x / TILE) + dx, Math.floor(e.y / TILE) + dy, 60);
}

/** Walking distances (in tiles) to the nearest player, or to the beacon in the Glitch Tide. */
function buildFlow(s: State) {
  const m = s.map!;
  const flow = new Int32Array(m.w * m.h).fill(-1);
  const q: number[] = [];
  const seed = (x: number, y: number) => {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), i = ty * m.w + tx;
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h || flow[i] === 0) return;
    flow[i] = 0;
    q.push(i);
  };
  for (const p of s.players) if (p.down <= 0) seed(p.x, p.y);
  for (let k = 0; k < q.length; k++) {
    const c = q[k], cx = c % m.w, cy = (c / m.w) | 0;
    if (flow[c] > 40) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const n = ny * m.w + nx;
      if (flow[n] >= 0 || isSolid(m.t[n])) continue;
      flow[n] = flow[c] + 1;
      q.push(n);
    }
  }
  s.flow = flow;
}

function flowDir(s: State, x: number, y: number): [number, number] | null {
  const m = s.map!, f = s.flow;
  if (!f) return null;
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const here = f[ty * m.w + tx];
  let best = here < 0 ? 1e9 : here, bx = 0, by = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
    const v = f[ny * m.w + nx];
    // diagonals only if both sides are open, so nobody cuts a corner into a wall
    if (dx && dy && (isSolid(m.t[ty * m.w + nx]) || isSolid(m.t[ny * m.w + tx]))) continue;
    if (v >= 0 && v < best) { best = v; bx = dx; by = dy; }
  }
  if (!bx && !by) return null;
  const cx = (tx + bx + 0.5) * TILE, cy = (ty + by + 0.5) * TILE;
  const l = Math.hypot(cx - x, cy - y) || 1;
  return [(cx - x) / l, (cy - y) / l];
}

function hurtPlayer(s: State, p: Player, dmg: number) {
  if (p.down > 0 || p.inv > 0 || p.rollT > 0 || p.dashT > 0) return;
  if (p.shield) {
    p.shield = false; p.shieldT = 14 - 3 * n0(p.bag.wall); p.inv = 0.6;
    s.events.push({ k: 'boom', x: p.x, y: p.y, r: 34, c: 0 });
    return;
  }
  p.hp -= Math.round(dmg * floorDmg(s));
  p.inv = 0.45;
  s.events.push({ k: 'hurt', p: p.id });
  if (p.hp <= 0) {
    p.hp = 0;
    p.down = 7;
    s.events.push({ k: 'down', p: p.id });
    // the deeper floors are for keeps: a few second chances for the whole team, then home with everything you found
    if (s.zone === 'blockdeep' && s.floor > 1 && !s.portal && s.players.every((o) => o.bot || o.down > 0)) {
      s.lives--;
      if (s.lives <= 0) { if (!s.warp) s.warp = { to: 'hub', t: 3, by: p.id }; s.events.push({ k: 'say', who: 'Tokens', text: `What a run! You made it to floor ${s.floor}. I pulled you out, and you keep every ticket and cube.` }); }
      else s.events.push({ k: 'toast', text: `Everyone is down! ${s.lives} ${s.lives === 1 ? 'life' : 'lives'} left.` });
    }
  }
}

const BOSS_TIP: Partial<Record<EnemyKind, string>> = {
  warden: 'That\'s the Cube Warden! Watch for the glowing ring before it slams. Roll out of the way!',
  prism: 'The Prism Queen! She blinks around the room and paints it with light. Find the gaps, and stay close when she lands!',
  rex: 'It\'s Rust Rex! He charges in a straight line. Get him to run into a pillar or a wall, and hit him while he\'s dizzy!',
};

function stepEnemies(s: State, dt: number) {
  const m = s.map;
  if (!m) return;
  s.flowT -= dt;
  if (s.flowT <= 0) { buildFlow(s); s.flowT = 0.4; }
  const alive = s.players.filter((p) => p.down <= 0);
  for (const e of [...s.enemies]) {
    const def = ENEMIES[e.kind];
    e.t += dt;
    if (e.hit > 0) e.hit -= dt;
    if (e.hp <= 0) continue;
    if (e.cd > 0) e.cd -= dt;
    if (e.slow > 0) e.slow -= dt;
    if (e.dizzy > 0) e.dizzy -= dt;
    if (e.burn > 0) {
      e.burn -= dt; e.burnT -= dt;
      if (e.burnT <= 0) {
        e.burnT = 0.5;
        const by = s.players.find((p) => p.id === e.burnBy);
        hurtEnemy(s, e, 4 * Math.max(1, n0(by?.bag.burn)), 0, 0, by, true);
        if (e.hp <= 0) continue;
      }
    }
    // knockback slides
    if (Math.abs(e.kx) + Math.abs(e.ky) > 1) {
      [e.x, e.y] = moveCircle(m, e.x, e.y, e.kx * dt, e.ky * dt, Math.min(def.r, 14));
      e.kx *= Math.exp(-10 * dt); e.ky *= Math.exp(-10 * dt);
    }
    // pick a target
    let tgt: { x: number; y: number } | null = null, td = Infinity, tp: Player | null = null;
    for (const p of alive) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < td) { td = d; tgt = p; tp = p; }
    }
    const aggro = def.boss ? 2000 : 360;
    let chase = tgt !== null && td < aggro;
    if (def.boss) {
      if (!e.awake && s.cave && alive.some((p) => p.x > s.cave!.bossRoom.x0 && p.x < s.cave!.bossRoom.x1 && p.y > s.cave!.bossRoom.y0 && p.y < s.cave!.bossRoom.y1)) {
        e.awake = 1;
        s.events.push({ k: 'say', who: 'Tokens', text: BOSS_TIP[e.kind] ?? '' });
      }
      if (!e.awake) continue;
    }
    if (!tgt || !chase) {
      // wander a little
      const a = e.t * 0.7 + e.id;
      [e.x, e.y] = moveCircle(m, e.x, e.y, Math.cos(a) * 20 * dt, Math.sin(a) * 20 * dt, Math.min(def.r, 14));
      continue;
    }
    const dx = tgt.x - e.x, dy = tgt.y - e.y;
    const look = Math.atan2(dy, dx);
    if (e.kind === 'guard') {
      // slow to turn, so you can run around the shield
      let d = look - e.face;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      e.face += Math.max(-1.5 * dt, Math.min(1.5 * dt, d));
    } else e.face = look;
    let mvx = 0, mvy = 0;
    const reach = PR + def.r + 4;
    const see = lineClear(m, e.x, e.y, tgt.x, tgt.y);
    if (def.ranged) {
      const want = 210;
      if (see && td < 420) {
        const dir = td > want ? 1 : td < want - 60 ? -1 : 0;
        mvx = (dx / td) * dir; mvy = (dy / td) * dir;
        // circle a bit
        mvx += Math.cos(e.face + Math.PI / 2) * 0.4 * Math.sin(e.t);
        mvy += Math.sin(e.face + Math.PI / 2) * 0.4 * Math.sin(e.t);
        if (e.cd <= 0) {
          e.cd = 1.7;
          s.shots.push({ id: s.nid++, kind: 'ebolt', x: e.x, y: e.y, vx: (dx / td) * 270, vy: (dy / td) * 270, life: 2, dmg: def.dmg, enemy: true, owner: e.id, pierce: 0, r: 7 });
        }
      } else {
        const f = flowDir(s, e.x, e.y);
        if (f) [mvx, mvy] = f; else if (td > 0) { mvx = dx / td; mvy = dy / td; }
      }
    } else if (td > reach) {
      if (see || e.kind === 'heart') { mvx = dx / td; mvy = dy / td; }
      else { const f = flowDir(s, e.x, e.y); if (f) [mvx, mvy] = f; else { mvx = dx / td; mvy = dy / td; } }
      if (e.kind === 'bat') { mvx += Math.cos(e.t * 6 + e.id) * 0.7; mvy += Math.sin(e.t * 5 + e.id) * 0.7; }
    } else if (e.kind === 'bomber') {
      if (e.tele <= 0) e.tele = 0.55;
    } else if (e.cd <= 0 && !def.boss) {
      e.cd = e.kind === 'golem' ? 1.4 : 0.9;
      if (tp) hurtPlayer(s, tp, def.dmg);
    }
    if (e.kind === 'bomber' && e.tele > 0) { e.tele -= dt; mvx = mvy = 0; if (e.tele <= 0) { e.hp = 0; killEnemy(s, e); continue; } }
    if (e.kind === 'warden') wardenBrain(s, e, tgt, td, dt);
    if (e.kind === 'prism') { prismBrain(s, e, tgt); }
    if (e.kind === 'rex') { if (rexBrain(s, e, tgt, dt)) continue; }
    if (e.kind === 'heart') heartBrain(s, e, tp ?? alive[0] ?? null, dt);
    const sp = def.speed * (e.tele > 0 ? 0.2 : 1) * (e.slow > 0 ? (def.boss ? 0.8 : 0.5) : 1) * (e.dizzy > 0 ? 0 : 1) * (e.elite ? 1.15 : 1);
    const ox = e.x, oy = e.y;
    [e.x, e.y] = moveCircle(m, e.x, e.y, mvx * sp * dt, mvy * sp * dt, Math.min(def.r, 14));
    // blocked by a barricade or a block? chew through it
    if ((mvx || mvy) && Math.hypot(e.x - ox, e.y - oy) < sp * dt * 0.3 && e.cd <= 0) {
      const tx = Math.floor((e.x + mvx * (def.r + 10)) / TILE), ty = Math.floor((e.y + mvy * (def.r + 10)) / TILE);
      const v = tileAt(m, tx, ty);
      if (v === T.barricade) { e.cd = 0.8; hurtTile(s, tx, ty, def.dmg); }
    }
  }
  // enemies push each other apart a little
  const es = s.enemies;
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const a = es[i], b = es[j];
    const dx = b.x - a.x, dy = b.y - a.y, min = (ENEMIES[a.kind].r + ENEMIES[b.kind].r) * 0.8;
    const d2 = dx * dx + dy * dy;
    if (d2 > min * min || d2 < 0.01) continue;
    const d = Math.sqrt(d2), push = (min - d) * 0.5;
    const ax = (dx / d) * push, ay = (dy / d) * push;
    if (!ENEMIES[a.kind].boss) [a.x, a.y] = moveCircle(m, a.x, a.y, -ax, -ay, Math.min(ENEMIES[a.kind].r, 14));
    if (!ENEMIES[b.kind].boss) [b.x, b.y] = moveCircle(m, b.x, b.y, ax, ay, Math.min(ENEMIES[b.kind].r, 14));
  }
}

function wardenBrain(s: State, e: Enemy, tgt: { x: number; y: number }, td: number, dt: number) {
  const n = humans(s).length;
  if (e.tele > 0) {
    e.tele -= dt;
    if (e.tele <= 0) {
      s.events.push({ k: 'boom', x: e.x, y: e.y, r: 175, c: 1 });
      for (const p of s.players) if (Math.hypot(p.x - e.x, p.y - e.y) < 175) hurtPlayer(s, p, 26);
      if (s.map) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) hurtTile(s, Math.floor(e.x / TILE) + dx, Math.floor(e.y / TILE) + dy, 15);
    }
    return;
  }
  // summon helpers at two thirds and one third health
  const third = e.hp / e.maxHp;
  if ((e.phase === 0 && third < 0.66) || (e.phase === 1 && third < 0.33)) {
    e.phase++;
    for (let i = 0; i < 3 + n; i++) spawnEnemy(s, i % 3 === 2 ? 'bat' : 'glitchling', e.x + Math.cos(i) * 70, e.y + Math.sin(i) * 70, n);
    s.events.push({ k: 'say', who: 'Cube Warden', text: e.phase === 1 ? 'BLOCKS… PROTECT… THE KEY…' : 'YOU… WILL NOT… GET… THE MEMORY…' });
  }
  if (e.cd > 0) return;
  const pick = Math.floor(e.t * 7) % 3;
  if (pick === 0 || td < 150) {
    e.tele = 1.0;
    e.cd = 2.6;
  } else {
    e.cd = 2.2;
    const base = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    const ring = pick === 1;
    const count = ring ? 12 : 5;
    for (let i = 0; i < count; i++) {
      const a = ring ? (i / count) * Math.PI * 2 + e.t : base + (i - 2) * 0.2;
      s.shots.push({ id: s.nid++, kind: 'cube', x: e.x, y: e.y, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250, life: 2.2, dmg: 14, enemy: true, owner: e.id, pierce: 0, r: 9 });
    }
  }
}

/** Prism Queen: blinks to a new spot, then paints spirals, crosses or fans of light. Faster as she cracks. */
function prismBrain(s: State, e: Enemy, tgt: { x: number; y: number }) {
  const f = e.hp / e.maxHp;
  if ((e.phase === 0 && f < 0.6) || (e.phase === 1 && f < 0.25)) {
    e.phase++;
    for (let i = 0; i < 2 + humans(s).length; i++) spawnEnemy(s, 'guard', e.x + Math.cos(i * 2) * 80, e.y + Math.sin(i * 2) * 80, 1);
    s.events.push({ k: 'say', who: 'Prism Queen', text: e.phase === 1 ? 'So many colors… and nobody ever looked.' : 'Look at me! LOOK AT ME!' });
  }
  const shoot = (a: number, sp: number) => s.shots.push({ id: s.nid++, kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 2.6, dmg: 13, enemy: true, owner: e.id, pierce: 0, r: 8 });
  // a spiral that keeps going between her other tricks
  if (e.run > 0) {
    e.run--;
    if (e.run % 5 === 0) for (let i = 0; i < 2 + e.phase; i++) shoot(e.run * 0.075 + (i / (2 + e.phase)) * Math.PI * 2, 190);
  }
  if (e.cd > 0) return;
  const trick = Math.floor(e.t * 3) % 3;
  e.cd = 2.6 - e.phase * 0.5;
  if (trick === 0 && s.cave) {
    const b = s.cave.bossRoom;
    s.events.push({ k: 'boom', x: e.x, y: e.y, r: 60, c: 2 });
    for (let k = 0; k < 20; k++) {
      const x = b.x0 + 70 + rnd() * (b.x1 - b.x0 - 140), y = b.y0 + 70 + rnd() * (b.y1 - b.y0 - 140);
      if (s.map && isSolid(tileAt(s.map, Math.floor(x / TILE), Math.floor(y / TILE)))) continue;
      e.x = x; e.y = y; break;
    }
    s.events.push({ k: 'boom', x: e.x, y: e.y, r: 60, c: 2 });
    e.cd = 0.9;
  } else if (trick === 1) e.run = 120;
  else { const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); for (let i = -3; i <= 3; i++) shoot(a + i * 0.16, 260); }
}

/** Rust Rex: lines up, charges, and gets dizzy when he hits a wall (double damage). True while he's charging. */
function rexBrain(s: State, e: Enemy, tgt: { x: number; y: number }, dt: number): boolean {
  if (e.dizzy > 0) return false;
  const f = e.hp / e.maxHp;
  if ((e.phase === 0 && f < 0.6) || (e.phase === 1 && f < 0.3)) {
    e.phase++;
    for (let i = 0; i < 2 + humans(s).length; i++) spawnEnemy(s, 'bomber', e.x + Math.cos(i * 2) * 90, e.y + Math.sin(i * 2) * 90, 1);
    s.events.push({ k: 'say', who: 'Rust Rex', text: e.phase === 1 ? 'GRRRIND… GEARS… STILL… TURN!' : 'CREAK… NOT… SCRAP… YET!' });
  }
  if (e.run > 0) {
    e.run -= dt;
    const ox = e.x, oy = e.y;
    [e.x, e.y] = moveCircle(s.map!, e.x, e.y, e.vx * dt, e.vy * dt, 14);
    for (const p of s.players) if (Math.hypot(p.x - e.x, p.y - e.y) < ENEMIES.rex.r + PR) hurtPlayer(s, p, 26);
    if (Math.hypot(e.x - ox, e.y - oy) < Math.hypot(e.vx, e.vy) * dt * 0.5) {
      e.run = 0; e.dizzy = 3; e.cd = 3.4;
      s.events.push({ k: 'boom', x: e.x, y: e.y, r: 160, c: 3 });
      s.events.push({ k: 'toast', text: 'Rust Rex is dizzy! Double damage!' });
    }
    return true;
  }
  if (e.tele > 0) {
    e.tele -= dt;
    e.face = Math.atan2(e.vy, e.vx); // he can't turn once he's lined up
    if (e.tele <= 0) { e.run = 1.6; e.cd = 2.4; }
    return false;
  }
  if (e.cd > 0) return false;
  if (Math.floor(e.t * 2) % 3 === 2) {
    // a shower of bolts between charges
    e.cd = 1.8;
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + e.t; s.shots.push({ id: s.nid++, kind: 'cube', x: e.x, y: e.y, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, life: 2.2, dmg: 14, enemy: true, owner: e.id, pierce: 0, r: 9 }); }
  } else { e.tele = 0.75 - e.phase * 0.12; const a = Math.atan2(tgt.y - e.y, tgt.x - e.x); e.vx = Math.cos(a) * 560; e.vy = Math.sin(a) * 560; e.face = a; }
  return false;
}

function heartBrain(s: State, e: Enemy, tp: Player | null, dt: number) {
  void dt;
  const n = humans(s).length;
  const third = e.hp / e.maxHp;
  if ((e.phase === 0 && third < 0.7) || (e.phase === 1 && third < 0.4) || (e.phase === 2 && third < 0.15)) {
    e.phase++;
    for (let i = 0; i < 3 + n; i++) spawnEnemy(s, i % 2 ? 'crawler' : 'glitchling', e.x + 30, e.y + (i - 3) * 30, n);
    const lines = ['Why… does everyone… leave?', 'I just… wanted… someone… to PLAY with me!', 'Please… don\'t… turn… me… off…'];
    s.events.push({ k: 'say', who: 'Glitch Heart', text: lines[e.phase - 1] });
  }
  if (e.cd > 0) return;
  e.cd = 2.4 - Math.min(1, e.phase * 0.3);
  if (Math.floor(e.t) % 2 === 0) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + e.t * 0.6;
      s.shots.push({ id: s.nid++, kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, life: 3, dmg: 12, enemy: true, owner: e.id, pierce: 0, r: 8 });
    }
  } else if (tp) {
    const a = Math.atan2(tp.y - e.y, tp.x - e.x);
    for (let i = -2; i <= 2; i++) s.shots.push({ id: s.nid++, kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a + i * 0.14) * 300, vy: Math.sin(a + i * 0.14) * 300, life: 2.5, dmg: 12, enemy: true, owner: e.id, pierce: 0, r: 8 });
  }
}

// ---------- shots, helpers, pickups ----------

function explode(s: State, x: number, y: number, r: number, dmg: number, pull: boolean, by?: Player, fire = false) {
  s.events.push({ k: 'boom', x, y, r, c: pull ? 2 : 3 });
  for (const e of [...s.enemies]) {
    if (asleep(e)) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > r + ENEMIES[e.kind].r) continue;
    if (pull && s.map && !ENEMIES[e.kind].boss) [e.x, e.y] = moveCircle(s.map, e.x, e.y, (x - e.x) * 0.6, (y - e.y) * 0.6, Math.min(ENEMIES[e.kind].r, 14));
    if (fire) { e.burn = 3; e.burnBy = by?.id ?? -1; }
    hurtEnemy(s, e, dmg, 0, 0, by, true);
  }
  if (s.map) {
    const rr = Math.ceil(r / TILE);
    for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr) hurtTile(s, Math.floor(x / TILE) + dx, Math.floor(y / TILE) + dy, dmg * 0.6);
  }
}

function stepShots(s: State, dt: number) {
  const keep: Shot[] = [];
  for (const sh of s.shots) {
    sh.life -= dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;
    let dead = sh.life <= 0;
    if (s.map && !dead) {
      const tx = Math.floor(sh.x / TILE), ty = Math.floor(sh.y / TILE);
      const v = tileAt(s.map, tx, ty);
      if (isSolid(v)) {
        dead = true;
        if (!sh.enemy) hurtTile(s, tx, ty, sh.dmg * (sh.kind === 'laser' ? 1.5 : 1));
        else if (v === T.barricade) hurtTile(s, tx, ty, sh.dmg);
      }
    }
    if (!dead && sh.enemy) {
      for (const p of s.players) {
        if (p.down > 0) continue;
        if (Math.hypot(p.x - sh.x, p.y - sh.y) < PR + sh.r) { hurtPlayer(s, p, sh.dmg); dead = true; break; }
      }
    } else if (!dead) {
      for (const e of s.enemies) {
        if (asleep(e) || sh.hitIds?.includes(e.id)) continue;
        if (Math.hypot(e.x - sh.x, e.y - sh.y) < ENEMIES[e.kind].r + sh.r) {
          if (sh.kind === 'ball' || sh.kind === 'grav') { dead = true; break; }
          hurtEnemy(s, e, sh.dmg, sh.vx * 0.25, sh.vy * 0.25, s.players.find((p) => p.id === sh.owner));
          sh.hitIds?.push(e.id);
          if (sh.pierce-- <= 0) { dead = true; break; }
        }
      }
    }
    if (dead && !sh.enemy && (sh.kind === 'ball' || sh.kind === 'grav')) explode(s, sh.x, sh.y, sh.kind === 'ball' ? 80 : 110, sh.dmg, sh.kind === 'grav', s.players.find((p) => p.id === sh.owner));
    if (!dead) keep.push(sh);
  }
  s.shots = keep;
}

function stepAllies(s: State, dt: number) {
  const m = s.map;
  for (const a of s.allies) {
    a.life -= dt;
    if (a.cd > 0) a.cd -= dt;
    let best: Enemy | null = null, bd = (a.kind === 'turret' ? 400 : 500) ** 2;
    for (const e of s.enemies) {
      if (asleep(e)) continue;
      const d = (e.x - a.x) ** 2 + (e.y - a.y) ** 2;
      if (d < bd && (!m || lineClear(m, a.x, a.y, e.x, e.y))) { bd = d; best = e; }
    }
    if (a.kind === 'turret') {
      if (best) {
        a.face = Math.atan2(best.y - a.y, best.x - a.x);
        if (a.cd <= 0) {
          a.cd = 0.22;
          s.shots.push({ id: s.nid++, kind: 'laser', x: a.x, y: a.y, vx: Math.cos(a.face) * 650, vy: Math.sin(a.face) * 650, life: 0.7, dmg: 6 * dmgMult(s), enemy: false, owner: a.owner, pierce: 0, r: 4 });
        }
      }
    } else if (m) {
      const owner = s.players.find((p) => p.id === a.owner);
      const tgt = best ?? owner;
      if (tgt) {
        const dx = tgt.x - a.x, dy = tgt.y - a.y, d = Math.hypot(dx, dy) || 1;
        a.face = Math.atan2(dy, dx);
        const stop = best ? ENEMIES[best.kind].r + 12 : 40;
        if (d > stop) [a.x, a.y] = moveCircle(m, a.x, a.y, (dx / d) * 230 * dt, (dy / d) * 230 * dt, 9);
        else if (best && a.cd <= 0) { a.cd = 0.45; hurtEnemy(s, best, 12 * dmgMult(s), dx * 2, dy * 2, owner, true); }
      }
    }
  }
  s.allies = s.allies.filter((a) => a.life > 0);
}

function stepPickups(s: State, dt: number) {
  const m = s.map;
  const keep: Pickup[] = [];
  for (const k of s.pickups) {
    k.age += dt;
    if (Math.abs(k.vx) + Math.abs(k.vy) > 1 && m) {
      [k.x, k.y] = moveCircle(m, k.x, k.y, k.vx * dt, k.vy * dt, 6);
      k.vx *= Math.exp(-4 * dt); k.vy *= Math.exp(-4 * dt);
    }
    let taken = false;
    if (k.age > 0.35) {
      for (const p of s.players) {
        if (p.down > 0) continue;
        const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
        if (k.kind !== 'chest' && k.kind !== 'key' && d < 110 + 130 * n0(p.bag.magnet) && d > 1) { k.x += (dx / d) * 300 * dt; k.y += (dy / d) * 300 * dt; }
        if (d < PR + 14) { take(s, p, k); taken = true; break; }
      }
    }
    if (!taken && k.age < 60) keep.push(k);
    else if (!taken && (k.kind === 'key' || k.kind === 'chest')) keep.push(k);
  }
  s.pickups = keep;
}

function take(s: State, p: Player, k: Pickup) {
  s.events.push({ k: 'pick', p: p.id, what: k.kind });
  if (k.kind === 'ticket') s.prog.tickets += 1;
  else if (k.kind === 'cube') s.prog.cubes += 1;
  else if (k.kind === 'heart') p.hp = Math.min(p.maxHp, p.hp + 30);
  else if (k.kind === 'chest') { giveOffer(s, p); scatter(s, 'ticket', k.x, k.y, 6); scatter(s, 'cube', k.x, k.y, 2); if (rnd() < 0.5) scatter(s, 'heart', k.x, k.y, 1); }
  else if (k.kind === 'key') {
    s.keys++;
    if (s.keys >= 3) {
      s.events.push({ k: 'say', who: 'Tokens', text: 'All 3 Pixel Keys! The Warden\'s gate is open. It\'s on the far right side of the caverns.' });
      if (s.map) for (let i = 0; i < s.map.t.length; i++) if (s.map.t[i] === T.gate) setTile(s, i % s.map.w, (i / s.map.w) | 0, T.floor);
    } else s.events.push({ k: 'toast', text: `${p.name} found a Pixel Key! (${s.keys} of 3)` });
  }
}

// ---------- shop and workbench ----------

export function buy(s: State, pid: number, what: 'prize' | 'up', id: string): string {
  const p = s.players.find((x) => x.id === pid);
  const who = p?.name ?? 'Someone';
  if (what === 'prize') {
    const pz = PRIZES.find((x) => x.id === id);
    if (!pz || s.prog.prizes.includes(id)) return '';
    if (s.prog.tickets < pz.cost) return `Not enough tickets for the ${pz.name}.`;
    s.prog.tickets -= pz.cost;
    s.prog.prizes.push(id);
    s.events.push({ k: 'toast', text: `${who} got the ${pz.name} for the arcade!` });
    s.events.push({ k: 'pick', p: pid, what: 'chest' });
    return '';
  }
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) return '';
  const lvl = s.prog.up[u.id];
  if (lvl >= u.max) return '';
  const c = upgradeCost(u, lvl);
  if (s.prog.cubes < c.cubes || s.prog.tickets < c.tickets) return `You need ${c.cubes} cubes and ${c.tickets} tickets.`;
  s.prog.cubes -= c.cubes;
  s.prog.tickets -= c.tickets;
  s.prog.up[u.id] = lvl + 1;
  for (const o of s.players) { const was = o.maxHp; o.maxHp = playerMaxHp(s, o.hero); o.hp += o.maxHp - was; }
  s.events.push({ k: 'toast', text: `${who} crafted ${u.name} ${lvl + 1}!` });
  s.events.push({ k: 'pick', p: pid, what: 'chest' });
  return '';
}

// ---------- what gets drawn (and sent to friends) ----------

export interface VP {
  id: number; name: string; hero: number; bot: boolean; x: number; y: number; face: number; hp: number; max: number;
  down: number; roll: boolean; inv: boolean; atk: number; boost: boolean; spc: number;
  /** The Firewall bubble is up; power cartridges, in the order of CARTS. */
  shield: boolean; bag: number[];
}
export interface VE { id: number; kind: EnemyKind; x: number; y: number; hp: number; max: number; face: number; hit: boolean; tele: number; awake: boolean; elite: boolean; burn: boolean; slow: boolean; dizzy: boolean }
export interface VS { id: number; kind: Shot['kind']; x: number; y: number; a: number }
export interface VK { id: number; kind: Pickup['kind']; x: number; y: number }
export interface VA { id: number; kind: Ally['kind']; x: number; y: number; face: number }

export interface View {
  t: number;
  zone: ZoneId;
  rev: number;
  players: VP[];
  enemies: VE[];
  shots: VS[];
  pickups: VK[];
  allies: VA[];
  prog: Progress;
  keys: number;
  portal: { x: number; y: number } | null;
  warp: { to: ZoneId; t: number } | null;
  floor: number;
  lives: number;
  stairs: { x: number; y: number } | null;
  /** The arcade-game cabinets' own things (the tower, the serpents, the bricks). */
  tower: TowerView | null;
  snake: SnakeView | null;
  brk: BreakerView | null;
}

export function toView(s: State): View {
  return {
    t: s.t,
    zone: s.zone,
    rev: s.zoneRev,
    players: s.players.map((p) => ({
      id: p.id, name: p.name, hero: p.hero, bot: p.bot, x: p.x, y: p.y, face: p.face,
      hp: p.hp, max: p.maxHp, down: p.down, roll: p.rollT > 0 || p.dashT > 0, inv: p.inv > 0, atk: Math.max(0, p.atkAnim), boost: p.boostT > 0,
      spc: Math.max(0, p.spcCd), shield: p.shield, bag: CARTS.map((c) => n0(p.bag[c.id])),
    })),
    enemies: s.enemies.map((e) => ({ id: e.id, kind: e.kind, x: e.x, y: e.y, hp: e.hp, max: e.maxHp, face: e.face, hit: e.hit > 0, tele: Math.max(0, e.tele), awake: !!e.awake, elite: e.elite, burn: e.burn > 0, slow: e.slow > 0, dizzy: e.dizzy > 0 })),
    shots: s.shots.map((h) => ({ id: h.id, kind: h.kind, x: h.x, y: h.y, a: Math.atan2(h.vy, h.vx) })),
    pickups: s.pickups.map((k) => ({ id: k.id, kind: k.kind, x: k.x, y: k.y })),
    allies: s.allies.map((a) => ({ id: a.id, kind: a.kind, x: a.x, y: a.y, face: a.face })),
    prog: s.prog,
    keys: s.keys,
    portal: s.portal,
    warp: s.warp ? { to: s.warp.to, t: s.warp.t } : null,
    floor: s.floor, lives: s.lives, stairs: s.stairs,
    tower: s.tower ? towerView(s.tower) : null,
    snake: s.snake ? snakeView(s.snake) : null,
    brk: s.brk ? breakerView(s.brk) : null,
  };
}

// Packed for the network: numbers rounded, short arrays instead of objects.
const r1 = (v: number) => Math.round(v);
const r2 = (v: number) => Math.round(v * 100) / 100;
const KINDS_S: Shot['kind'][] = ['bolt', 'orb', 'laser', 'ball', 'grav', 'arrow', 'bullet', 'ebolt', 'cube', 'spark'];
const KINDS_E: EnemyKind[] = ['glitchling', 'golem', 'wisp', 'bat', 'warden', 'heart', 'crawler', 'bomber', 'guard', 'blob', 'prism', 'rex'];
const KINDS_K: Pickup['kind'][] = ['ticket', 'cube', 'heart', 'key', 'chest'];
const ZONES: ZoneId[] = ['hub', 'blockdeep', 'tower', 'snake', 'breaker'];

export type Packed = ReturnType<typeof packView>;

export function packView(v: View) {
  return {
    t: r2(v.t),
    z: ZONES.indexOf(v.zone),
    rv: v.rev,
    pl: v.players.map((p) => [p.id, p.name, p.hero, p.bot ? 1 : 0, r1(p.x), r1(p.y), r2(p.face), r1(p.hp), r1(p.max), r2(p.down), (p.roll ? 1 : 0) | (p.inv ? 2 : 0) | (p.boost ? 4 : 0) | (p.shield ? 8 : 0), r2(p.atk), r2(p.spc), p.bag.join('')] as const),
    en: v.enemies.map((e) => [e.id, KINDS_E.indexOf(e.kind), r1(e.x), r1(e.y), r1(e.hp), r1(e.max), r2(e.face), (e.hit ? 1 : 0) | (e.awake ? 2 : 0) | (e.elite ? 4 : 0) | (e.burn ? 8 : 0) | (e.slow ? 16 : 0) | (e.dizzy ? 32 : 0), r2(e.tele)] as const),
    sh: v.shots.map((h) => [h.id, KINDS_S.indexOf(h.kind), r1(h.x), r1(h.y), r2(h.a)] as const),
    pk: v.pickups.map((k) => [k.id, KINDS_K.indexOf(k.kind), r1(k.x), r1(k.y)] as const),
    al: v.allies.map((a) => [a.id, a.kind === 'pet' ? 1 : 0, r1(a.x), r1(a.y), r2(a.face)] as const),
    pg: v.prog,
    k: v.keys,
    fl: v.floor,
    lf: v.lives,
    st: v.stairs ? [r1(v.stairs.x), r1(v.stairs.y)] : null,
    po: v.portal ? [r1(v.portal.x), r1(v.portal.y)] : null,
    w: v.warp ? [ZONES.indexOf(v.warp.to), r2(v.warp.t)] : null,
    tw: v.tower,
    sn: v.snake,
    bk: v.brk,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function unpackView(d: any): View | null {
  if (!d || typeof d !== 'object' || !Array.isArray(d.pl)) return null;
  const n = (x: unknown) => Number(x) || 0;
  return {
    t: n(d.t),
    zone: ZONES[n(d.z)] ?? 'hub',
    rev: n(d.rv),
    players: d.pl.map((p: any[]) => ({
      id: n(p[0]), name: String(p[1] ?? '').slice(0, 16), hero: Math.max(0, Math.min(HEROES.length - 1, n(p[2]))), bot: !!p[3], x: n(p[4]), y: n(p[5]), face: n(p[6]),
      hp: n(p[7]), max: n(p[8]) || 1, down: n(p[9]), roll: !!(p[10] & 1), inv: !!(p[10] & 2), boost: !!(p[10] & 4),
      atk: n(p[11]), spc: n(p[12]), shield: !!(p[10] & 8), bag: [...String(p[13] ?? '')].map(n),
    })),
    enemies: (d.en ?? []).map((e: any[]) => ({ id: n(e[0]), kind: KINDS_E[n(e[1])] ?? 'glitchling', x: n(e[2]), y: n(e[3]), hp: n(e[4]), max: n(e[5]) || 1, face: n(e[6]), hit: !!(e[7] & 1), awake: !!(e[7] & 2), tele: n(e[8]), elite: !!(e[7] & 4), burn: !!(e[7] & 8), slow: !!(e[7] & 16), dizzy: !!(e[7] & 32) })),
    shots: (d.sh ?? []).map((h: any[]) => ({ id: n(h[0]), kind: KINDS_S[n(h[1])] ?? 'bolt', x: n(h[2]), y: n(h[3]), a: n(h[4]) })),
    pickups: (d.pk ?? []).map((k: any[]) => ({ id: n(k[0]), kind: KINDS_K[n(k[1])] ?? 'ticket', x: n(k[2]), y: n(k[3]) })),
    allies: (d.al ?? []).map((a: any[]) => ({ id: n(a[0]), kind: a[1] ? 'pet' : 'turret', x: n(a[2]), y: n(a[3]), face: n(a[4]) })),
    prog: { ...newProgress(), ...(d.pg ?? {}) },
    keys: n(d.k),
    floor: n(d.fl) || 1,
    lives: n(d.lf),
    stairs: Array.isArray(d.st) ? { x: n(d.st[0]), y: n(d.st[1]) } : null,
    portal: Array.isArray(d.po) ? { x: n(d.po[0]), y: n(d.po[1]) } : null,
    warp: Array.isArray(d.w) ? { to: ZONES[n(d.w[0])] ?? 'hub', t: n(d.w[1]) } : null,
    // the cabinets' own parts are checked where they're drawn
    tower: d.tw && typeof d.tw === 'object' ? d.tw : null,
    snake: d.sn && typeof d.sn === 'object' ? d.sn : null,
    brk: d.bk && typeof d.bk === 'object' ? d.bk : null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Builds the zone's map on a friend's device: the same seed makes the same caverns, then the changes so far. */
export function zoneMap(zone: ZoneId, seed: number, changes: [number, number][]): TileMap | null {
  const m = zone === 'hub' ? hubMap() : zone === 'blockdeep' ? caveMap(seed).map : null;
  if (m) for (const [i, v] of changes) if (i >= 0 && i < m.t.length) m.t[i] = v;
  return m;
}

export { rng };
