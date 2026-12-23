// Stick Man Wars rules. The host's game runs everything here (moving, hits, crates, bots, lives) and sends
// everyone a snapshot; friends only send which buttons they are holding. No DOM, so it can run headless.

import { advanced, gameEvent, modOn, perk, type Card } from '../../hub/mods/state';

/** Advanced mode's power cards. */
export const CARDS: Card[] = [
  { id: 'dmg', icon: '👊', name: 'Harder hits', note: 'Hit a fifth harder.' },
  { id: 'fast', icon: '⚡', name: 'Faster hits', note: 'Attack 15% faster.' },
  { id: 'heart', icon: '💚', name: 'Tough ink', note: 'Hits hurt you 15% less.' },
  { id: 'run', icon: '👟', name: 'Fast legs', note: 'Run 12% faster.', max: 4 },
  { id: 'jump', icon: '🪽', name: 'One more jump', note: 'Jump once more in the air.', max: 3 },
  { id: 'heavy', icon: '🪨', name: 'Heavy feet', note: 'Get knocked back a quarter less.', max: 3 },
  { id: 'leech', icon: '🧛', name: 'Ink drinker', note: 'Every hit heals you a little.', max: 3 },
];
/** Mods and cards are for the real person here (they rest while friends are playing). */
const mod = (p: { bot: boolean } | null, id: string) => !!p && !p.bot && modOn(id);
const card = (p: { bot: boolean } | null, id: string) => (p && !p.bot ? perk(id) : 0);

export const MAX_PLAYERS = 6;
export const W = 1600, H = 900;
/** Below this (or far off the sides) you're knocked out. */
export const FALL_Y = 1080;
/** Slipping off by yourself costs this much health, not a life. A hit in the last FALL_KNOCK seconds means you were knocked off. */
const FALL_HURT = 40, FALL_KNOCK = 3;
export const GRAVITY = 2300, RUN = 380, ACCEL = 3200, AIR_ACCEL = 1900, JUMP = 860, JUMP2 = 760, MAX_FALL = 1300;
export const HALF_W = 13, BODY_H = 72;
export const MAX_HP = 100;
export const RESPAWN_TIME = 2, SAFE_TIME = 2;
export const COUNT_TIME = 3, END_TIME = 7;
export const LIVES_CHOICES = [1, 2, 3, 5, 7, 9];
export const STEP = 1 / 60;

/** Buttons, as bits. */
export const LEFT = 1, RIGHT = 2, JUMPB = 4, DOWN = 8, ATTACK = 16, PICK = 32;

export type Phase = 'lobby' | 'count' | 'fight' | 'end';

export interface Weapon {
  name: string; icon: string;
  /** melee reach or bullet speed */ reach: number; dmg: number; cd: number; kb: number;
  ranged?: 'bullet' | 'rocket' | 'spear'; ammo?: number;
}
export const FISTS = 0, SWORD = 1, HAMMER = 2, BLASTER = 3, BOOM = 4, SPEAR = 5, LASER = 6, MEGA = 7, THUNDER = 8;
export const WEAPONS: Weapon[] = [
  { name: 'Fists', icon: '👊', reach: 46, dmg: 7, cd: 0.32, kb: 260 },
  { name: 'Sword', icon: '🗡️', reach: 78, dmg: 15, cd: 0.42, kb: 380 },
  { name: 'Hammer', icon: '🔨', reach: 66, dmg: 26, cd: 0.85, kb: 720 },
  { name: 'Blaster', icon: '🔫', reach: 1150, dmg: 9, cd: 0.22, kb: 200, ranged: 'bullet', ammo: 16 },
  { name: 'Boom Tube', icon: '🚀', reach: 720, dmg: 30, cd: 1.0, kb: 820, ranged: 'rocket', ammo: 4 },
  { name: 'Spears', icon: '🔱', reach: 950, dmg: 18, cd: 0.6, kb: 480, ranged: 'spear', ammo: 6 },
  // shop-only weapons, bought with Stick Bucks
  { name: 'Laser Sword', icon: '⚔️', reach: 96, dmg: 21, cd: 0.36, kb: 460 },
  { name: 'Mega Blaster', icon: '💥', reach: 1300, dmg: 11, cd: 0.13, kb: 230, ranged: 'bullet', ammo: 40 },
  { name: 'Thunder Hammer', icon: '⚡', reach: 84, dmg: 34, cd: 0.75, kb: 950 },
];
/** Stick Bucks prices for a starting weapon. Fists are free. */
export const SHOP: { w: number; price: number; blurb: string }[] = [
  { w: SWORD, price: 100, blurb: 'A quick slash with longer reach.' },
  { w: SPEAR, price: 200, blurb: 'Throwing spears that arc through the air.' },
  { w: BLASTER, price: 250, blurb: 'Fast shots from far away.' },
  { w: HAMMER, price: 300, blurb: 'Slow, but sends people flying.' },
  { w: BOOM, price: 500, blurb: 'Rockets that explode. Careful up close!' },
  { w: LASER, price: 800, blurb: 'Long, fast and strong.' },
  { w: MEGA, price: 1200, blurb: 'Super-fast shots, lots of them.' },
  { w: THUNDER, price: 2000, blurb: 'The hardest hitter there is.' },
];
/** Stick Bucks earned. */
export const PAY_KO = 25, PAY_WIN = 100, PAY_PLAY = 20;
/** Crate kinds: weapons 1..5, then these. */
export const HEALTH = 10, JETPACK = 11, SHIELD = 12;
export const CRATE_KINDS = [SWORD, HAMMER, BLASTER, BOOM, SPEAR, HEALTH, JETPACK, SHIELD];
export const CRATE_WEIGHTS = [16, 10, 14, 7, 10, 14, 7, 7];
export const JETPACK_TIME = 7, SHIELD_TIME = 6;

export const COLORS = ['#e64545', '#2f7de0', '#2fb35a', '#f0a020', '#9b59d0', '#18b5c4', '#e85aa8', '#6b7280'];
export const BOT_NAMES = ['Scribbles', 'Doodle', 'Sketch', 'Crayon', 'Inky', 'Smudge', 'Squiggle', 'Pencil'];

export interface Plat { x: number; y: number; w: number; solid?: boolean }
export interface ArenaMap { name: string; sky: [string, string]; theme: 'city' | 'lava' | 'sky' | 'forest'; plats: Plat[] }

export const MAPS: ArenaMap[] = [
  {
    name: 'Rooftops', sky: ['#1d2b53', '#f08a5d'], theme: 'city',
    plats: [
      { x: 40, y: 760, w: 480, solid: true }, { x: 640, y: 800, w: 320, solid: true }, { x: 1080, y: 760, w: 480, solid: true },
      { x: 170, y: 570, w: 220 }, { x: 700, y: 590, w: 200 }, { x: 1210, y: 570, w: 220 },
      { x: 420, y: 400, w: 200 }, { x: 980, y: 400, w: 200 }, { x: 700, y: 240, w: 200 },
    ],
  },
  {
    name: 'Lava Island', sky: ['#2a0f12', '#a8321e'], theme: 'lava',
    plats: [
      { x: 250, y: 690, w: 1100, solid: true },
      { x: 330, y: 500, w: 250 }, { x: 1020, y: 500, w: 250 }, { x: 675, y: 330, w: 250 },
      { x: 90, y: 400, w: 150 }, { x: 1360, y: 400, w: 150 },
    ],
  },
  {
    name: 'Sky Islands', sky: ['#5fb4ff', '#d6f0ff'], theme: 'sky',
    plats: [
      { x: 90, y: 660, w: 340, solid: true }, { x: 630, y: 730, w: 340, solid: true }, { x: 1170, y: 660, w: 340, solid: true },
      { x: 380, y: 470, w: 220 }, { x: 1000, y: 470, w: 220 }, { x: 690, y: 300, w: 220 },
      { x: 60, y: 320, w: 160 }, { x: 1380, y: 320, w: 160 },
    ],
  },
  {
    name: 'Treehouse', sky: ['#0f3b2e', '#7cc47a'], theme: 'forest',
    plats: [
      { x: 0, y: 790, w: 1600, solid: true },
      { x: 120, y: 600, w: 260 }, { x: 1220, y: 600, w: 260 }, { x: 560, y: 620, w: 480 },
      { x: 330, y: 420, w: 230 }, { x: 1040, y: 420, w: 230 }, { x: 690, y: 250, w: 220 },
    ],
  },
];

export interface SP {
  id: number; name: string; color: string; bot: boolean;
  x: number; y: number; vx: number; vy: number; face: 1 | -1;
  hp: number; lives: number; weapon: number; ammo: number;
  ground: boolean; jumps: number; alive: boolean; out: boolean;
  /** host times */ atk: number; hurt: number; respawn: number; safe: number; jet: number; shield: number; drop: number;
  ko: number; falls: number; lastHitBy: number; lastHitAt: number;
  btn: number; prev: number;
  /** starting weapon (bought in the shop) */ gear: number;
}
export interface Bullet { id: number; owner: number; x: number; y: number; vx: number; vy: number; kind: number; life: number }
export interface Crate { id: number; x: number; y: number; vy: number; kind: number; ground: boolean; life: number }
export interface Settings { lives: number; map: number }

export interface Fx { k: 'hit' | 'boom' | 'ko' | 'pick' | 'shoot' | 'swing' | 'zap' | 'toast' | 'jump'; x?: number; y?: number; id?: number; text?: string; c?: string; to?: number }

/** One player in a snapshot. */
export type PackedP = [number, number, number, number, number, number, number, number, number, number, number, number, number, number];
/** 'in': b is the buttons held (older games); l is the last few ticks' buttons, numbered (see net/smooth.ts). */
export type ToHost = { t: 'hello'; name: string; gear: number } | { t: 'in'; b?: number; l?: [number, number][] } | { t: 'gear'; w: number };
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'full' }
  | { t: 'roster'; list: { id: number; name: string; color: string; bot: boolean }[] }
  /** time: the host's game time. ack: the number of the friend's last input the host used. */
  | { t: 's'; time: number; ack?: number; ph: Phase; left: number; set: Settings; win: string; p: PackedP[]; b: number[][]; c: number[][] }
  | { t: 'fx'; list: Fx[] };

const FLAG_ALIVE = 1, FLAG_GROUND = 2, FLAG_JET = 4, FLAG_SHIELD = 8, FLAG_SAFE = 16, FLAG_OUT = 32, FLAG_HURT = 64;

export function packP(p: SP, t: number): PackedP {
  const flags = (p.alive ? FLAG_ALIVE : 0) | (p.ground ? FLAG_GROUND : 0) | (t < p.jet ? FLAG_JET : 0) | (t < p.shield ? FLAG_SHIELD : 0)
    | (t < p.safe ? FLAG_SAFE : 0) | (p.out ? FLAG_OUT : 0) | (t < p.hurt ? FLAG_HURT : 0);
  return [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), p.face, Math.ceil(p.hp), p.lives, p.weapon, p.ammo, flags,
    Math.min(99, Math.round((t - p.atk) * 20)), p.ko, Math.max(0, Math.ceil(p.respawn - t))];
}

/** What a player's game needs to draw someone. */
export interface Seen {
  id: number; x: number; y: number; vx: number; vy: number; face: 1 | -1; hp: number; lives: number; weapon: number; ammo: number;
  alive: boolean; ground: boolean; jet: boolean; shield: boolean; safe: boolean; out: boolean; hurt: boolean; atkAge: number; ko: number; respawnIn: number;
}
export function unpackP(a: PackedP): Seen {
  const f = a[10];
  return {
    id: a[0], x: a[1], y: a[2], vx: a[3], vy: a[4], face: a[5] as 1 | -1, hp: a[6], lives: a[7], weapon: a[8], ammo: a[9],
    alive: !!(f & FLAG_ALIVE), ground: !!(f & FLAG_GROUND), jet: !!(f & FLAG_JET), shield: !!(f & FLAG_SHIELD), safe: !!(f & FLAG_SAFE),
    out: !!(f & FLAG_OUT), hurt: !!(f & FLAG_HURT), atkAge: a[11] / 20, ko: a[12], respawnIn: a[13],
  };
}

/** The parts of a body that walking changes. */
export type Body = Pick<SP, 'x' | 'y' | 'vx' | 'vy' | 'face' | 'ground' | 'jumps' | 'drop' | 'jet' | 'hurt' | 'btn' | 'prev'>;

/**
 * One tick of running, jumping, falling and landing for one player, using p.btn. The host runs it for
 * everyone; a friend runs it for their own player so it moves the moment they press. `act` is where the
 * host attacks and picks things up. Returns whether they jumped.
 */
export function walk(p: Body, map: ArenaMap, t: number, phase: Phase, dt: number, act?: (pressed: number) => void): boolean {
  const b = p.btn, pressed = b & ~p.prev;
  let jumped = false;
  p.prev = b;
  const stunned = t < p.hurt;
  const dir = stunned || phase === 'count' ? 0 : ((b & RIGHT) ? 1 : 0) - ((b & LEFT) ? 1 : 0);
  const counting = phase === 'count';
  if (!stunned && !counting) {
    const target = dir * RUN, a = p.ground ? ACCEL : AIR_ACCEL;
    if (p.vx < target) p.vx = Math.min(target, p.vx + a * dt);
    else if (p.vx > target) p.vx = Math.max(target, p.vx - a * dt);
    if (dir) p.face = dir as 1 | -1;
    if (pressed & JUMPB) {
      if (p.ground) { p.vy = -JUMP; p.ground = false; p.jumps = 1; jumped = true; }
      else if (p.jumps > 0 && t >= p.jet) { p.vy = -JUMP2; p.jumps--; jumped = true; }
    }
    if (t < p.jet && (b & JUMPB) && !p.ground) p.vy = Math.max(p.vy - 4200 * dt, -520);
    if ((pressed & DOWN) && p.ground) { p.drop = t + 0.25; p.ground = false; }
    act?.(pressed);
  } else if (p.ground) {
    p.vx *= Math.max(0, 1 - 8 * dt);
  }
  p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
  const oy = p.y;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.ground = false;
  if (p.vy >= 0) {
    for (const q of map.plats) {
      if (p.x + HALF_W * 0.6 < q.x || p.x - HALF_W * 0.6 > q.x + q.w) continue;
      if (oy <= q.y + 1 && p.y >= q.y && (q.solid || t >= p.drop || (b & DOWN) === 0 && t >= p.drop)) {
        if (!q.solid && t < p.drop) continue;
        p.y = q.y; p.vy = 0; p.ground = true; p.jumps = 1;
        break;
      }
    }
  }
  if (p.ground && !stunned && !dir) p.vx *= Math.max(0, 1 - 14 * dt);
  return jumped;
}

interface Bot { think: number; want: number; jumpHeld: number; aimSlop: number; target: number }

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Host {
  players = new Map<number, SP>();
  bullets: Bullet[] = [];
  crates: Crate[] = [];
  phase: Phase = 'lobby';
  /** host time the current phase ends */
  end = 0;
  win = '';
  set: Settings = { lives: 3, map: 0 };
  rosterDirty = true;
  /** called once per player when a match finishes, with whether they won */
  onMatchEnd: (id: number, won: boolean) => void = () => {};
  private bots = new Map<number, Bot>();
  private fx: Fx[] = [];
  private nextId = 1;
  private nextThing = 1;
  private t = 0;
  private acc = 0;
  private crateAt = 3;
  /** Advanced mode: the bot who is the Scribble King, and when the next rocket falls out of the sky. */
  private king = -1;
  private rainAt = 0;

  get map() { return MAPS[this.set.map]; }
  now() { return this.t; }

  add(name: string, bot = false): SP {
    const id = this.nextId++;
    const used = new Set([...this.players.values()].map((p) => p.color));
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[id % COLORS.length];
    const p: SP = {
      id, name: name.slice(0, 14) || 'Player', color, bot, x: 0, y: 0, vx: 0, vy: 0, face: 1, hp: MAX_HP,
      lives: this.set.lives, weapon: FISTS, ammo: 0, ground: false, jumps: 0, alive: true, out: false,
      atk: -9, hurt: 0, respawn: 0, safe: 0, jet: 0, shield: 0, drop: 0, ko: 0, falls: 0, lastHitBy: 0, lastHitAt: -99, btn: 0, prev: 0, gear: FISTS,
    };
    // joining in the middle of a match: watch until the next one
    if (this.phase === 'fight' || this.phase === 'count') { p.out = true; p.alive = false; p.lives = 0; }
    else this.spawn(p);
    this.players.set(id, p);
    if (bot) this.bots.set(id, { think: 0, want: 0, jumpHeld: 0, aimSlop: rand(-30, 30), target: -1 });
    this.rosterDirty = true;
    return p;
  }

  addBot() {
    if (this.players.size >= MAX_PLAYERS) return;
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? 'Bot';
    const b = this.add(name, true);
    const gear = [FISTS, FISTS, SWORD, SPEAR, BLASTER, HAMMER][Math.floor(Math.random() * 6)];
    this.setGear(b.id, gear);
    if (!b.out) this.spawn(b);
  }
  removeBot() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    const b = bots[bots.length - 1];
    if (b) this.remove(b.id);
  }
  remove(id: number) {
    this.players.delete(id);
    this.bots.delete(id);
    this.rosterDirty = true;
    if (this.phase === 'fight') this.checkWinner();
  }
  rename(id: number, name: string) {
    const p = this.players.get(id);
    if (p) { p.name = name.slice(0, 14) || 'Player'; this.rosterDirty = true; }
  }
  roster() { return [...this.players.values()].map((p) => ({ id: p.id, name: p.id === this.king ? `👑 ${p.name}` : p.name, color: p.color, bot: p.bot })); }
  setGear(id: number, w: number) {
    const p = this.players.get(id);
    if (!p || !(w >= 0 && w < WEAPONS.length) || !Number.isInteger(w)) return;
    p.gear = w;
    // in the lobby you get it straight away
    if (this.phase === 'lobby' && p.alive) { p.weapon = w; p.ammo = WEAPONS[w].ammo ?? 0; }
  }
  input(id: number, b: number) { const p = this.players.get(id); if (p && !p.bot) p.btn = b; }
  /** Runs before every game tick: the host hands out friends' inputs here, one per tick. */
  beforeStep: () => void = () => {};
  takeFx() { return this.fx.splice(0); }

  setLives(n: number) { if (this.phase === 'lobby') this.set = { ...this.set, lives: n }; }
  setMap(i: number) {
    if (this.phase !== 'lobby') return;
    this.set = { ...this.set, map: (i + MAPS.length) % MAPS.length };
    this.bullets = []; this.crates = [];
    for (const p of this.players.values()) this.spawn(p);
  }

  start() {
    if (this.phase !== 'lobby' || this.players.size < 2) return;
    this.phase = 'count';
    this.end = this.t + COUNT_TIME;
    this.bullets = []; this.crates = []; this.crateAt = this.t + COUNT_TIME + 2;
    this.rainAt = this.t + COUNT_TIME + 8;
    const king = advanced() ? [...this.players.values()].find((p) => p.bot)?.id ?? -1 : -1;
    if (king !== this.king) { this.king = king; this.rosterDirty = true; }
    const spots = this.spawnSpots();
    let i = 0;
    for (const p of this.players.values()) {
      p.lives = this.set.lives; p.ko = 0; p.falls = 0; p.out = false;
      this.spawn(p, spots[i++ % spots.length]);
      p.safe = this.end;
    }
  }

  private spawnSpots() {
    const m = this.map;
    const spots = m.plats.map((q) => ({ x: q.x + q.w / 2, y: q.y }));
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    return spots;
  }

  private spawn(p: SP, at?: { x: number; y: number }) {
    const s = at ?? this.spawnSpots()[0];
    p.x = s.x + rand(-30, 30); p.y = s.y - 160; p.vx = 0; p.vy = 0;
    p.hp = MAX_HP; p.alive = true; p.weapon = p.gear; p.ammo = WEAPONS[p.gear].ammo ?? 0; p.jet = 0; p.shield = 0;
    p.safe = this.t + SAFE_TIME; p.lastHitBy = 0; p.jumps = 1;
  }

  tick(dt: number) {
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
  }

  private step(dt: number) {
    this.beforeStep();
    this.t += dt;
    const t = this.t;
    if (this.phase === 'count' && t >= this.end) { this.phase = 'fight'; this.fx.push({ k: 'toast', text: 'FIGHT!' }); }
    if (this.phase === 'end' && t >= this.end) {
      this.phase = 'lobby'; this.win = ''; this.bullets = []; this.crates = [];
      for (const p of this.players.values()) { p.out = false; p.lives = this.set.lives; this.spawn(p); }
    }
    if ((this.phase === 'fight' || this.phase === 'lobby') && t >= this.crateAt) {
      this.crateAt = t + (this.phase === 'lobby' ? rand(4, 7) : rand(3.5, 6.5) * (6 / Math.max(3, this.players.size + 2)));
      if (this.crates.length < (modOn('crates') ? 12 : 6)) this.dropCrate();
      if (modOn('crates')) this.crateAt = t + 1.2;
    }
    if (advanced() && this.phase === 'fight' && t >= this.rainAt) {
      // rockets out of the sky
      this.rainAt = t + rand(5, 8);
      for (let k = 0; k < 3; k++) this.bullets.push({ id: this.nextThing++, owner: -1, x: rand(120, W - 120), y: -60 - k * 220, vx: 1, vy: 520, kind: BOOM, life: 4 });
      this.fx.push({ k: 'toast', text: '🚀 Rockets from the sky!' });
    }

    for (const [id, bot] of this.bots) { const p = this.players.get(id); if (p) this.think(p, bot, dt); }
    for (const p of this.players.values()) this.movePlayer(p, dt);
    this.moveBullets(dt);
    this.moveCrates(dt);
  }

  private dropCrate() {
    let r = Math.random() * CRATE_WEIGHTS.reduce((a, b) => a + b, 0), kind = CRATE_KINDS[0];
    for (let i = 0; i < CRATE_KINDS.length; i++) { r -= CRATE_WEIGHTS[i]; if (r <= 0) { kind = CRATE_KINDS[i]; break; } }
    // Advanced mode: weapons from the shop fall too
    if (advanced() && Math.random() < 0.25) kind = [LASER, MEGA, THUNDER][Math.floor(Math.random() * 3)];
    const q = this.map.plats[Math.floor(Math.random() * this.map.plats.length)];
    this.crates.push({ id: this.nextThing++, x: q.x + 20 + Math.random() * (q.w - 40), y: -40, vy: 0, kind, ground: false, life: 20 });
  }

  private movePlayer(p: SP, dt: number) {
    const t = this.t;
    if (!p.alive) {
      if (!p.out && t >= p.respawn && p.respawn > 0) { this.spawn(p); p.respawn = 0; }
      return;
    }
    // a friend whose next input hasn't arrived waits a tick (see InputQueue in net/smooth.ts)
    if (p.btn < 0) return;
    if (mod(p, 'airjumps')) p.jumps = 1;
    const was = p.ground, jumpsWere = p.jumps;
    const jumped = walk(p, this.map, t, this.phase, dt, (pressed) => {
      if (p.btn & ATTACK) this.attack(p);
      if (pressed & PICK) this.pickUp(p, true);
    });
    if (jumped && was) p.jumps += card(p, 'jump');
    else if (!p.ground && !was && jumpsWere > 1 && jumped) p.jumps = jumpsWere - 1;
    if (p.ground) p.jumps = Math.max(p.jumps, 1);
    // faster legs, moon jumps and slow bots
    if (t >= p.hurt) p.x += p.vx * dt * ((mod(p, 'quick') ? 0.6 : 0) + 0.12 * card(p, 'run') - (p.bot && modOn('sleepy') ? 0.5 : 0));
    if (mod(p, 'moon') && !p.ground) p.vy -= GRAVITY * 0.45 * dt;
    if (jumped) this.fx.push({ k: 'jump', x: p.x, y: p.y, id: p.id });
    this.pickUp(p, false);
    if (p.y > FALL_Y || p.x < -350 || p.x > W + 350 || p.y < -900) {
      // the Rescue balloon mod carries you back up
      if (mod(p, 'rescue')) { const q = this.map.plats[1]; p.x = q.x + q.w / 2; p.y = q.y - 260; p.vx = 0; p.vy = 0; }
      else if (p.y > FALL_Y && p.hp > FALL_HURT && t - p.lastHitAt > FALL_KNOCK) {
        // slipped off by yourself: it hurts, but a bubble carries you back up. Only being knocked off costs a life.
        const q = this.map.plats[1];
        p.x = q.x + q.w / 2; p.y = q.y - 260; p.vx = 0; p.vy = 0; p.jumps = 1; p.falls++;
        p.hp -= FALL_HURT; p.safe = t + 0.6;
        this.fx.push({ k: 'hit', x: p.x, y: p.y - BODY_H / 2, id: p.id, text: String(FALL_HURT) });
        this.fx.push({ k: 'toast', text: `${p.name} slipped off and floated back up` });
      } else this.knockOut(p, true);
    }
  }

  private attack(p: SP) {
    const t = this.t, w = WEAPONS[p.weapon];
    if (t - p.atk < w.cd * (mod(p, 'mega') ? 0.45 : 1) * 0.85 ** card(p, 'fast') || this.phase === 'count') return;
    p.atk = t;
    const cx = p.x, cy = p.y - BODY_H * 0.55;
    if (w.ranged) {
      const kind = p.weapon;
      const speed = w.reach;
      let vy = w.ranged === 'spear' ? -160 : 0;
      if (mod(p, 'aim')) {
        // aim assist: tilt the shot at the closest fighter in front
        let bd = 900;
        for (const o of this.players.values()) {
          const dx = (o.x - p.x) * p.face, dy = o.y - BODY_H / 2 - cy;
          if (o === p || !o.alive || dx < 30 || Math.hypot(dx, dy) > bd || Math.abs(dy) > dx * 1.2) continue;
          bd = Math.hypot(dx, dy);
          vy = (dy / dx) * speed - (w.ranged === 'spear' ? 350 * (dx / speed) : 0);
        }
      }
      this.bullets.push({ id: this.nextThing++, owner: p.id, x: cx + p.face * 24, y: cy - 4, vx: p.face * speed + p.vx * 0.3,
        vy, kind, life: w.ranged === 'rocket' ? 1.6 : 1.3 });
      this.fx.push({ k: 'shoot', x: cx, y: cy, id: p.id });
      if (!mod(p, 'ammo')) p.ammo--;
      if (w.ranged === 'rocket') p.vx -= p.face * 140;
      if (p.ammo <= 0) { p.weapon = FISTS; p.ammo = 0; this.fx.push({ k: 'toast', text: `Out of ammo!`, to: p.id }); }
      return;
    }
    this.fx.push({ k: p.weapon === THUNDER ? 'zap' : 'swing', x: cx + p.face * w.reach * 0.6, y: cy, id: p.id });
    for (const o of this.players.values()) {
      if (o === p || !o.alive) continue;
      const dx = (o.x - p.x) * p.face, dy = (o.y - BODY_H / 2) - cy;
      if (dx > -10 && dx < w.reach + HALF_W && Math.abs(dy) < BODY_H * 0.75) this.hurt(o, p, w.dmg, w.kb, p.face);
    }
  }

  private hurt(o: SP, by: SP | null, dmg: number, kb: number, dir: number, up = 0.45) {
    const t = this.t;
    if (t < o.safe || mod(o, 'god')) return;
    dmg *= (mod(by, 'mega') ? 3 : 1) * (1 + 0.2 * card(by, 'dmg')) * 0.85 ** card(o, 'heart') * (o.id === this.king ? 0.5 : 1) * (by?.id === this.king ? 1.25 : 1);
    kb *= 0.75 ** card(o, 'heavy') * (o.id === this.king ? 0.6 : 1);
    if (by && by !== o && card(by, 'leech')) by.hp = Math.min(MAX_HP, by.hp + 3 * card(by, 'leech'));
    if (t < o.shield) { dmg *= 0.25; kb *= 0.3; }
    // the more hurt you are, the further you fly
    const mult = 0.8 + (MAX_HP - o.hp) / 150;
    o.hp -= dmg;
    o.vx = dir * kb * mult;
    o.vy = Math.min(o.vy, -kb * up * mult - 120);
    o.ground = false;
    o.hurt = t + 0.12 + kb / 2400;
    if (by) { o.lastHitBy = by.id; o.lastHitAt = t; }
    this.fx.push({ k: 'hit', x: o.x, y: o.y - BODY_H / 2, id: o.id, text: String(Math.round(dmg)) });
    if (o.hp <= 0) this.knockOut(o, false);
  }

  private knockOut(p: SP, fell: boolean) {
    if (!p.alive) return;
    const t = this.t;
    p.alive = false; p.hp = 0;
    this.fx.push({ k: 'ko', x: Math.max(20, Math.min(W - 20, p.x)), y: Math.min(H - 20, Math.max(20, p.y - BODY_H / 2)), id: p.id, c: p.color });
    const by = t - p.lastHitAt < 6 ? this.players.get(p.lastHitBy) : undefined;
    if (by && by !== p) {
      by.ko++;
      if (!by.bot) gameEvent('ko');
      this.fx.push({ k: 'toast', text: `${by.name} knocked out ${p.name}${fell ? ' (off the edge!)' : '!'}` });
    } else {
      p.falls++;
      this.fx.push({ k: 'toast', text: fell ? `${p.name} fell off!` : `${p.name} is out!` });
    }
    if (this.phase === 'fight') {
      p.lives--;
      if (p.lives <= 0) { p.out = true; this.fx.push({ k: 'toast', text: `${p.name} is out of lives.` }); this.checkWinner(); return; }
    }
    p.respawn = t + RESPAWN_TIME;
  }

  private checkWinner() {
    if (this.phase !== 'fight') return;
    const left = [...this.players.values()].filter((p) => !p.out);
    if (left.length > 1) return;
    this.phase = 'end';
    this.end = this.t + END_TIME;
    this.win = left.length ? `${left[0].name} wins! 🏆` : 'Nobody wins!';
    for (const p of this.players.values()) this.onMatchEnd(p.id, left[0] === p);
  }

  private moveBullets(dt: number) {
    for (const b of this.bullets) {
      b.life -= dt;
      if (WEAPONS[b.kind].ranged === 'spear') b.vy += 700 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      const w = WEAPONS[b.kind];
      const owner = this.players.get(b.owner) ?? null;
      for (const o of this.players.values()) {
        if (o.id === b.owner || !o.alive) continue;
        if (Math.abs(b.x - o.x) < HALF_W + 6 && b.y > o.y - BODY_H - 4 && b.y < o.y + 2) {
          if (b.kind === BOOM) this.explode(b, owner);
          else this.hurt(o, owner, w.dmg, w.kb, Math.sign(b.vx) || 1, 0.3);
          b.life = 0;
          break;
        }
      }
      if (b.life > 0 && WEAPONS[b.kind].ranged !== 'bullet') {
        // rockets and spears stop on solid ground
        for (const q of this.map.plats) {
          if (q.solid && b.x > q.x && b.x < q.x + q.w && b.y > q.y && b.y < q.y + 40) { if (b.kind === BOOM) this.explode(b, owner); b.life = 0; break; }
        }
      }
      if (b.life <= 0 && b.kind === BOOM && b.life > -1) { this.explode(b, owner); b.life = -2; }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0 && b.x > -200 && b.x < W + 200 && b.y < FALL_Y);
  }

  private explode(b: Bullet, owner: SP | null) {
    if (b.life <= -1) return;
    b.life = -2;
    const w = WEAPONS[BOOM], R = 120;
    this.fx.push({ k: 'boom', x: b.x, y: b.y });
    for (const o of this.players.values()) {
      if (!o.alive) continue;
      const dx = o.x - b.x, dy = (o.y - BODY_H / 2) - b.y, d = Math.hypot(dx, dy);
      if (d > R) continue;
      const k = 1 - d / R * 0.6;
      // your own rocket can push you but only hurts a little
      this.hurt(o, o === owner ? null : owner, w.dmg * k * (o === owner ? 0.3 : 1), w.kb * k, Math.sign(dx) || 1, 0.7);
    }
  }

  private moveCrates(dt: number) {
    for (const c of this.crates) {
      c.life -= dt;
      if (c.ground) continue;
      const oy = c.y;
      c.vy = Math.min(900, c.vy + 1400 * dt);
      c.y += c.vy * dt;
      for (const q of this.map.plats) {
        if (c.x > q.x && c.x < q.x + q.w && oy <= q.y && c.y >= q.y) { c.y = q.y; c.vy = 0; c.ground = true; break; }
      }
    }
    this.crates = this.crates.filter((c) => c.life > 0 && c.y < FALL_Y);
  }

  private pickUp(p: SP, asked: boolean) {
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (Math.abs(c.x - p.x) > 30 || c.y < p.y - BODY_H - 10 || c.y > p.y + 20) continue;
      const isWeapon = c.kind < 10;
      // don't swap a better starting weapon for a crate one by walking over it
      // weapons are picked up by walking over them with empty hands, or pressing pick up
      if (isWeapon && !asked && p.weapon !== FISTS) continue;
      if (c.kind === HEALTH) p.hp = Math.min(MAX_HP, p.hp + 35);
      else if (c.kind === JETPACK) p.jet = this.t + JETPACK_TIME;
      else if (c.kind === SHIELD) p.shield = this.t + SHIELD_TIME;
      else { p.weapon = c.kind; p.ammo = WEAPONS[c.kind].ammo ?? 0; }
      const label = c.kind === HEALTH ? '❤️ +35' : c.kind === JETPACK ? '🎒 Jetpack!' : c.kind === SHIELD ? '🛡️ Shield!' : `${WEAPONS[c.kind].icon} ${WEAPONS[c.kind].name}`;
      this.fx.push({ k: 'pick', x: c.x, y: c.y, id: p.id, text: label });
      this.crates.splice(i, 1);
      return;
    }
  }

  // ---------- bots ----------
  private think(p: SP, bot: Bot, dt: number) {
    if (!p.alive) { p.btn = 0; return; }
    bot.think -= dt;
    bot.jumpHeld -= dt;
    const t = this.t;
    let b = 0;
    const w = WEAPONS[p.weapon];
    const foes = [...this.players.values()].filter((o) => o !== p && o.alive && t >= o.safe - 0.5);
    // pick a target now and then
    if (bot.think <= 0) {
      bot.think = rand(0.3, 0.7);
      let best = -1, bd = Infinity;
      for (const o of foes) { const d = Math.hypot(o.x - p.x, (o.y - p.y) * 1.5) + (o.id === bot.target ? -120 : 0); if (d < bd) { bd = d; best = o.id; } }
      bot.target = best;
      bot.aimSlop = rand(-40, 40);
    }
    const tgt = this.players.get(bot.target);
    let gx = W / 2, gy = 400;
    // grab a crate when it's closer than the fight, or when only holding fists
    const crate = this.crates.filter((c) => c.ground).sort((a, c) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
    const crateD = crate ? Math.hypot(crate.x - p.x, crate.y - p.y) : Infinity;
    const tgtD = tgt && tgt.alive ? Math.hypot(tgt.x - p.x, tgt.y - p.y) : Infinity;
    const wantCrate = crate && (crateD < 160 || (p.weapon === FISTS && crateD < tgtD * 1.3) || (crate.kind === HEALTH && p.hp < 50 && crateD < 600));
    if (wantCrate) { gx = crate.x; gy = crate.y; }
    else if (tgt && tgt.alive) {
      gx = tgt.x + (w.ranged ? -Math.sign(tgt.x - p.x || 1) * 260 : bot.aimSlop * 0.3); gy = tgt.y;
    }
    // walk toward the goal, stay on the map
    const dx = gx - p.x;
    let dir = Math.abs(dx) > 14 ? Math.sign(dx) : 0;
    const groundAhead = (x: number) => this.map.plats.some((q) => x > q.x && x < q.x + q.w && q.y >= p.y - 2 && q.y < p.y + 420);
    if (p.ground && dir && !groundAhead(p.x + dir * 50)) {
      // a gap: jump it if there's ground on the other side and we want to go there, otherwise stop
      if (this.map.plats.some((q) => q.y < p.y + 200 && q.y > p.y - 230 && (dir > 0 ? q.x > p.x && q.x < p.x + 360 : q.x + q.w < p.x && q.x + q.w > p.x - 360))) b |= JUMPB;
      else dir = 0;
    }
    if (!p.ground) {
      // falling: steer back over the nearest platform and double jump if below it
      const under = this.map.plats.some((q) => p.x > q.x && p.x < q.x + q.w && q.y > p.y);
      if (!under) {
        const near = this.map.plats.reduce((a, q) => (Math.abs(q.x + q.w / 2 - p.x) < Math.abs(a.x + a.w / 2 - p.x) ? q : a));
        dir = Math.sign(near.x + near.w / 2 - p.x);
        if (p.vy > 0 && p.jumps > 0 && p.y > near.y - 40) b |= JUMPB;
        if (t < p.jet) b |= JUMPB;
      }
    }
    if (dir > 0) b |= RIGHT; else if (dir < 0) b |= LEFT;
    // climb: jump when the goal is above
    if (p.ground && gy < p.y - 70 && Math.abs(dx) < 260 && bot.jumpHeld <= 0) { b |= JUMPB; bot.jumpHeld = 0.5; }
    else if (!p.ground && gy < p.y - 100 && p.vy > -100 && p.jumps > 0 && Math.abs(dx) < 220) b |= JUMPB;
    // drop down when the goal is below
    if (p.ground && gy > p.y + 70 && Math.abs(dx) < 140 && !this.map.plats.find((q) => q.solid && Math.abs(q.y - p.y) < 2 && p.x > q.x && p.x < q.x + q.w)) b |= DOWN;
    if (p.jet > t && gy < p.y - 40) b |= JUMPB;
    // fight
    if (tgt && tgt.alive && !wantCrate) {
      const fx = tgt.x - p.x, fy = tgt.y - p.y;
      if (w.ranged) {
        if (Math.abs(fy) < 50 && Math.abs(fx) < w.reach * 0.9) {
          if (Math.sign(fx) !== p.face) b = (b & ~(LEFT | RIGHT)) | (fx > 0 ? RIGHT : LEFT);
          else if (Math.random() < 0.6) b |= ATTACK;
        }
      } else if (Math.abs(fx) < w.reach + 10 && Math.abs(fy) < 55) {
        if (Math.sign(fx) !== p.face && Math.abs(fx) > 6) b = (b & ~(LEFT | RIGHT)) | (fx > 0 ? RIGHT : LEFT);
        else if (Math.random() < 0.35) b |= ATTACK;
      }
    }
    // hold a jump press for one tick only, so it registers as a press
    if ((p.prev & JUMPB) && (b & JUMPB) && t >= p.jet) b &= ~JUMPB;
    p.btn = b;
  }

  snapshot(): Extract<ToFriend, { t: 's' }> {
    const t = this.t;
    return {
      t: 's', time: Math.round(t * 1000) / 1000, ph: this.phase, left: Math.max(0, Math.round((this.end - t) * 10) / 10), set: this.set, win: this.win,
      p: [...this.players.values()].map((p) => packP(p, t)),
      b: this.bullets.map((b) => [b.id, Math.round(b.x), Math.round(b.y), b.kind, Math.sign(b.vx), Math.round(b.vy)]),
      c: this.crates.map((c) => [c.id, Math.round(c.x), Math.round(c.y), c.kind, c.life < 4 ? 1 : 0]),
    };
  }
}
