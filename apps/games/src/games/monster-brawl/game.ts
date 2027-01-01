// Blocky Monster Brawl: the simulation. No DOM or three.js here, just numbers.
// Monsters fight on a round island of blocks floating over a void. Every hit adds damage %,
// and the more damage a monster has, the further the next hit sends it flying.
// Fall off (or get knocked out of the sky) and you lose a life. Last monster standing wins.

import { advanced, modOn, offerCards, perk, resetPerks, withOthers, type Card } from '../../hub/mods/state';

export type SpecialKind = 'slam' | 'dash' | 'fireball' | 'freeze' | 'chomp' | 'blink' | 'spikes' | 'gust';
export type Theme = 'meadow' | 'lava' | 'ice';
export type PowerKind = 'giant' | 'speed' | 'heal';
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface MonsterDef {
  id: string;
  name: string;
  desc: string;
  color: string;
  accent: string;
  speed: number; // units per second
  weight: number; // heavier monsters fly less far
  power: number; // multiplies hit damage and knockback
  jumps: number; // including the first jump
  gravity: number; // multiplier
  size: number; // body scale
  special: SpecialKind;
  specialName: string;
  cooldown: number; // seconds
}

export const MONSTERS: MonsterDef[] = [
  {
    id: 'rocko', name: 'Rocko', desc: 'A heavy rock golem. Slow, but very hard to knock away.',
    color: '#8a8478', accent: '#5fd16b', speed: 4.6, weight: 1.45, power: 1.2, jumps: 2, gravity: 1.1, size: 1.2,
    special: 'slam', specialName: 'Ground Pound', cooldown: 4,
  },
  {
    id: 'zip', name: 'Zip', desc: 'A tiny lightning bug. Super fast, and Zap Dash saves you from falling.',
    color: '#ffd23f', accent: '#3a2a10', speed: 7.2, weight: 0.8, power: 0.9, jumps: 2, gravity: 1, size: 0.85,
    special: 'dash', specialName: 'Zap Dash', cooldown: 2.2,
  },
  {
    id: 'blaze', name: 'Blaze', desc: 'A baby fire dragon that shoots fireballs from far away.',
    color: '#e8533a', accent: '#ffb347', speed: 5.6, weight: 1, power: 1, jumps: 2, gravity: 1, size: 1,
    special: 'fireball', specialName: 'Fireball', cooldown: 1.3,
  },
  {
    id: 'frosty', name: 'Frosty', desc: 'A fluffy yeti. Ice Breath freezes monsters in place.',
    color: '#e8f4ff', accent: '#5aa8e8', speed: 5.2, weight: 1.2, power: 1.05, jumps: 2, gravity: 1, size: 1.1,
    special: 'freeze', specialName: 'Ice Breath', cooldown: 4,
  },
  {
    id: 'chomp', name: 'Chomp', desc: 'A big-mouthed swamp slime. Big Chomp bites really hard.',
    color: '#5bbf4a', accent: '#f04a6a', speed: 5.4, weight: 1.1, power: 1.15, jumps: 2, gravity: 1, size: 1,
    special: 'chomp', specialName: 'Big Chomp', cooldown: 2.8,
  },
  {
    id: 'boo', name: 'Boo', desc: 'A floaty ghost with three jumps. Spook Blink pops up behind enemies.',
    color: '#b89cff', accent: '#3a1a6a', speed: 5.6, weight: 0.85, power: 0.95, jumps: 3, gravity: 0.72, size: 0.95,
    special: 'blink', specialName: 'Spook Blink', cooldown: 3.2,
  },
  {
    id: 'pokey', name: 'Pokey', desc: 'A grumpy cactus. Spike Pop hits everyone close by, all at once.',
    color: '#3fae5a', accent: '#ff7ac2', speed: 5, weight: 1.25, power: 1.05, jumps: 2, gravity: 1, size: 1.05,
    special: 'spikes', specialName: 'Spike Pop', cooldown: 3.4,
  },
  {
    id: 'gusty', name: 'Gusty', desc: 'A puffy storm cloud. Big Blow barely hurts, but it pushes monsters a long way.',
    color: '#8fb4e8', accent: '#ffe24a', speed: 5.8, weight: 0.9, power: 0.9, jumps: 3, gravity: 0.8, size: 0.95,
    special: 'gust', specialName: 'Big Blow', cooldown: 3.6,
  },
];

// Advanced mode: pick one of these every time you knock someone out
const CARDS: Card[] = [
  { id: 'power', icon: '👊', name: 'Big fists', note: 'You hit 15% harder.' },
  { id: 'speed', icon: '👟', name: 'Quick feet', note: 'You run faster.', max: 4 },
  { id: 'weight', icon: '🪨', name: 'Heavy', note: 'You fly less far when you get hit.' },
  { id: 'jump', icon: '🦘', name: 'One more jump', note: 'Jump one more time in the air.', max: 3 },
  { id: 'special', icon: '✨', name: 'Special again', note: 'Your special is ready sooner.', max: 4 },
  { id: 'reach', icon: '🥊', name: 'Long arms', note: 'Your punches reach farther.', max: 3 },
  { id: 'heal', icon: '💚', name: 'Snack', note: 'Every knock-out takes 40% damage off you.', max: 2 },
];
const KING_LIVES = 4;

export const ARENA_R = 7.6; // starting island radius, in blocks
const CELLS = 8; // block cells go from -CELLS..CELLS
const GRAVITY = 26;
const JUMP_V = 9.6;
const KO_Y = -13;
const KO_SIDE = 24;
const LIVES = 3;
const CRUMBLE_START = 35; // seconds until the edge starts falling away
const CRUMBLE_EVERY = 22;
const SHAKE_TIME = 2.5;
const RINGS = [ARENA_R, 6.2, 4.8, 3.3];

export interface Input {
  mx: number; // -1..1, +x is right
  mz: number; // -1..1, +z is towards the camera
  jump: boolean; // true on the frame it was pressed
  attack: boolean;
  special: boolean;
}
export const NO_INPUT: Input = { mx: 0, mz: 0, jump: false, attack: false, special: false };

export interface Fighter {
  idx: number;
  color: number; // which player colour: a player's slot, or a free one for a bot
  def: MonsterDef;
  human: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  face: number; // angle, 0 = facing +z
  dmg: number;
  lives: number;
  out: boolean; // no lives left
  dead: boolean; // waiting to respawn
  respawnT: number;
  onGround: boolean;
  jumpsLeft: number;
  attackT: number; // >0 while the punch animation plays
  attackHit: boolean;
  attackCd: number;
  specialCd: number;
  specialT: number; // >0 while a special is going on
  slam: 0 | 1 | 2; // 1 rising, 2 diving
  dashHit: Set<number>;
  hitstun: number;
  frozen: number;
  invuln: number;
  flash: number;
  giant: number;
  fast: number;
  walk: number; // walk animation phase
  kos: number;
  falls: number;
  lastHitBy: number;
  lastHitT: number;
  // bot brain
  think: number;
  wantJump: boolean;
}

export interface Projectile {
  x: number; y: number; z: number;
  vx: number; vz: number;
  owner: number;
  life: number;
}

export interface Crate {
  id: number;
  kind: PowerKind;
  x: number; y: number; z: number;
  vy: number;
  landed: boolean;
  life: number;
}

export interface Block {
  i: number; j: number;
  state: 0 | 1 | 2 | 3; // solid, shaking, falling, gone
  t: number;
  y: number;
  vy: number;
  spin: number;
  /** Seconds until a trapdoor block comes back (Advanced mode). */
  back?: number;
}

export type GameEvent =
  | { type: 'hit'; x: number; y: number; z: number; power: number; color: string }
  | { type: 'ko'; idx: number; by: number; x: number; z: number }
  | { type: 'out'; idx: number }
  | { type: 'jump'; idx: number; air: boolean }
  | { type: 'land'; idx: number }
  | { type: 'special'; idx: number; kind: SpecialKind }
  | { type: 'spikes'; x: number; y: number; z: number }
  | { type: 'gust'; x: number; y: number; z: number; face: number }
  | { type: 'shock'; x: number; z: number; r: number }
  | { type: 'freeze'; x: number; z: number; face: number }
  | { type: 'blink'; fromX: number; fromZ: number; x: number; z: number }
  | { type: 'fireboom'; x: number; y: number; z: number }
  | { type: 'crumble' }
  | { type: 'warn' }
  | { type: 'pickup'; idx: number; kind: PowerKind }
  | { type: 'respawn'; idx: number };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Game {
  fighters: Fighter[] = [];
  blocks: Block[] = [];
  grid = new Map<string, Block>();
  shots: Projectile[] = [];
  crates: Crate[] = [];
  events: GameEvent[] = [];
  time = 0;
  countdown = 3.2; // "3, 2, 1, BRAWL!"
  ring = 0; // how many rings have fallen
  nextCrumble = CRUMBLE_START;
  nextCrate = 9;
  crateId = 0;
  over = false;
  nextTrap = 10;
  winner = -1;
  difficulty: Difficulty;
  theme: Theme;

  constructor(picks: { def: MonsterDef; human: boolean; slot?: number }[], difficulty: Difficulty, theme: Theme) {
    this.difficulty = difficulty;
    this.theme = theme;
    for (let i = -CELLS; i <= CELLS; i++)
      for (let j = -CELLS; j <= CELLS; j++) {
        if (Math.hypot(i, j) > ARENA_R) continue;
        const b: Block = { i, j, state: 0, t: 0, y: 0, vy: 0, spin: 0 };
        this.blocks.push(b);
        this.grid.set(i + ',' + j, b);
      }
    const n = picks.length;
    const taken = new Set(picks.map((p, i) => p.slot ?? (p.human ? i : -1)).filter((c) => c >= 0));
    const colors = picks.map((p, i) => {
      const c = p.slot ?? (p.human ? i : -1);
      if (c >= 0) return c;
      let free = 0;
      while (taken.has(free)) free++;
      taken.add(free);
      return free;
    });
    picks.forEach((p, idx) => {
      const a = (idx / n) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * 3.2, z = Math.sin(a) * 3.2;
      this.fighters.push({
        idx, color: colors[idx], def: p.def, human: p.human,
        x, y: 0, z, vx: 0, vy: 0, vz: 0, face: Math.atan2(-x, -z),
        dmg: 0, lives: LIVES, out: false, dead: false, respawnT: 0, onGround: true, jumpsLeft: p.def.jumps,
        attackT: 0, attackHit: true, attackCd: 0, specialCd: 0, specialT: 0, slam: 0, dashHit: new Set(),
        hitstun: 0, frozen: 0, invuln: 0, flash: 0, giant: 0, fast: 0, walk: 0,
        kos: 0, falls: 0, lastHitBy: -1, lastHitT: 0, think: 0, wantJump: false,
      });
    });
    this.crownKing();
  }

  /** The mods and cards are only yours, never the bots'. */
  private mine = (f: Fighter, id: string) => f.human && modOn(id);
  private card = (f: Fighter, id: string) => (f.human ? perk(id) : 0);
  private adv = () => advanced() && !withOthers();

  /** Advanced mode: one bot is the king, bigger, stronger and with one more life. */
  private crownKing() {
    resetPerks();
    const bots = this.fighters.filter((f) => !f.human);
    if (!this.adv() || !bots.length) return;
    const k = bots[Math.floor(Math.random() * bots.length)];
    k.def = { ...k.def, name: `👑 King ${k.def.name}`, size: k.def.size * 1.25, power: k.def.power * 1.2, weight: k.def.weight * 1.35 };
    k.lives = KING_LIVES;
  }

  /** Advanced mode: a few blocks shake, drop away and grow back a little later. */
  private stepTraps(dt: number) {
    for (const b of this.blocks) if (b.back !== undefined) {
      b.back -= dt;
      if (b.back <= 0) {
        b.back = undefined;
        if (Math.hypot(b.i, b.j) <= RINGS[this.ring]) { b.state = 0; b.y = 0; b.vy = 0; b.spin = 0; }
      }
    }
    if (!this.adv()) return;
    this.nextTrap -= dt;
    if (this.nextTrap > 0) return;
    this.nextTrap = rand(6, 10);
    const free = this.blocks.filter((b) => b.state === 0 && Math.hypot(b.i, b.j) <= RINGS[this.ring] - 0.5);
    for (let k = 0; k < 4 && free.length > 12; k++) {
      const b = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      b.state = 1; b.t = 1.6; b.back = 7;
    }
  }

  solidAt(x: number, z: number): boolean {
    const b = this.grid.get(Math.round(x) + ',' + Math.round(z));
    return !!b && b.state <= 1;
  }
  safeAt(x: number, z: number): boolean {
    const b = this.grid.get(Math.round(x) + ',' + Math.round(z));
    return !!b && b.state === 0;
  }
  /** Radius of the island that is still safe to stand on. */
  safeRadius(): number {
    return RINGS[Math.min(this.ring + (this.blocks.some((b) => b.state === 1 && b.back === undefined) ? 1 : 0), RINGS.length - 1)] - 0.6;
  }
  alive(): Fighter[] {
    return this.fighters.filter((f) => !f.out);
  }
  scale(f: Fighter): number {
    return f.def.size * (f.giant > 0 ? 1.5 : 1) * (this.mine(f, 'tiny') ? 0.6 : 1);
  }
  /** Seconds until the next ring of blocks starts shaking, or -1 if no more will fall. */
  crumbleIn(): number {
    return this.ring + 1 >= RINGS.length ? -1 : Math.max(0, this.nextCrumble - this.time);
  }

  step(dt: number, inputs: Input[]) {
    this.events.length = 0;
    if (this.over) {
      this.stepBlocks(dt);
      return;
    }
    if (this.countdown > 0) {
      this.countdown -= dt;
      this.stepBlocks(dt);
      return;
    }
    this.time += dt;

    // the island shrinks
    if (this.ring + 1 < RINGS.length && this.time >= this.nextCrumble) {
      const r = RINGS[this.ring + 1];
      for (const b of this.blocks) if (Math.hypot(b.i, b.j) > r && (b.state === 0 || b.back !== undefined)) { b.back = undefined; if (b.state < 2) b.state = 1; b.t = SHAKE_TIME; }
      this.ring++;
      this.nextCrumble = this.time + CRUMBLE_EVERY;
      this.events.push({ type: 'warn' });
    }
    this.stepBlocks(dt);
    this.stepTraps(dt);

    // power-up crates fall from the sky
    this.nextCrate -= dt;
    if (this.nextCrate <= 0) {
      this.nextCrate = modOn('crates') ? 1.5 : this.adv() ? rand(5, 9) : rand(9, 14);
      const r = this.safeRadius() - 0.5;
      if (r > 0.5) {
        const a = rand(0, Math.PI * 2), d = rand(0, r);
        const kinds: PowerKind[] = ['giant', 'speed', 'heal', 'heal'];
        this.crates.push({
          id: this.crateId++, kind: kinds[Math.floor(Math.random() * kinds.length)],
          x: Math.round(Math.cos(a) * d), y: 14, z: Math.round(Math.sin(a) * d), vy: 0, landed: false, life: 14,
        });
      }
    }

    for (const f of this.fighters) this.stepFighter(f, dt, inputs[f.idx] ?? NO_INPUT);
    this.pushApart();
    this.stepShots(dt);
    this.stepCrates(dt);

    // Over when one monster is left, or when every human player is out.
    const left = this.alive();
    const humans = this.fighters.filter((f) => f.human);
    if (left.length <= 1 || (humans.length > 0 && humans.every((f) => f.out))) {
      this.over = true;
      // the monster with the most lives and least damage wins
      this.winner = left.length ? [...left].sort((a, b) => b.lives - a.lives || a.dmg - b.dmg)[0].idx : -1;
    }
  }

  private stepBlocks(dt: number) {
    for (const b of this.blocks) {
      if (b.state === 1) {
        b.t -= dt;
        if (b.t <= 0) {
          b.state = 2;
          b.vy = rand(-1, 0);
          b.spin = rand(-2, 2);
          this.events.push({ type: 'crumble' });
        }
      } else if (b.state === 2) {
        b.vy -= GRAVITY * 0.6 * dt;
        b.y += b.vy * dt;
        if (b.y < -40) b.state = 3;
      }
    }
  }

  private stepFighter(f: Fighter, dt: number, inp: Input) {
    if (f.out) return;
    if (f.dead) {
      f.respawnT -= dt;
      if (f.respawnT <= 0) this.respawn(f);
      return;
    }
    const d = f.def;
    f.attackCd -= dt;
    f.specialCd -= dt;
    f.invuln -= dt;
    f.flash -= dt;
    f.giant -= dt;
    f.fast -= dt;
    f.lastHitT -= dt;
    if (f.attackT > 0) {
      f.attackT -= dt;
      if (!f.attackHit && f.attackT < 0.14) {
        f.attackHit = true;
        this.punch(f, f.specialT > 0 && d.special === 'blink' ? 1.6 : 1);
      }
    }

    const stunned = f.hitstun > 0 || f.frozen > 0;
    f.hitstun -= dt;
    f.frozen -= dt;
    if (this.mine(f, 'giant')) f.giant = Math.max(f.giant, 1);
    const speed = d.speed * (1 + this.card(f, 'speed') * 0.08) * (this.mine(f, 'fast') ? 1.5 : 1) * (this.mine(f, 'tiny') ? 1.25 : 1) * (!f.human && modOn('sleepy') ? 0.5 : 1) * (f.fast > 0 ? 1.45 : 1) * (f.giant > 0 ? 0.9 : 1);
    const ice = this.theme === 'ice';

    if (f.specialT > 0) {
      f.specialT -= dt;
      this.stepSpecial(f, dt);
    } else if (!stunned) {
      let mx = inp.mx, mz = inp.mz;
      const len = Math.hypot(mx, mz);
      if (len > 1) { mx /= len; mz /= len; }
      if (len > 0.15) f.face = Math.atan2(mx, mz);
      const tx = mx * speed, tz = mz * speed;
      const accel = f.onGround ? (ice ? 7 : 40) : 14;
      f.vx += clamp(tx - f.vx, -accel * dt, accel * dt);
      f.vz += clamp(tz - f.vz, -accel * dt, accel * dt);
      if (f.onGround && len > 0.15) f.walk += dt * speed * 2.2;

      if (inp.jump && f.jumpsLeft > 0) {
        const air = !f.onGround;
        f.vy = JUMP_V * (air ? 0.95 : 1) * (this.mine(f, 'moon') ? 1.2 : 1);
        f.jumpsLeft--;
        f.onGround = false;
        f.slam = 0;
        this.events.push({ type: 'jump', idx: f.idx, air });
      }
      if (inp.attack && f.attackCd <= 0) {
        f.attackT = 0.26;
        f.attackHit = false;
        f.attackCd = this.mine(f, 'quick') ? 0.27 : 0.38;
      }
      if (inp.special && f.specialCd <= 0) this.startSpecial(f);
    } else if (f.onGround) {
      // sliding after a hit
      const fr = ice ? 1.2 : 9;
      f.vx -= f.vx * Math.min(1, fr * dt);
      f.vz -= f.vz * Math.min(1, fr * dt);
    }

    if (!stunned && f.specialT <= 0 && f.onGround && Math.hypot(inp.mx, inp.mz) < 0.15) {
      const fr = ice ? 1.2 : 14;
      f.vx -= f.vx * Math.min(1, fr * dt);
      f.vz -= f.vz * Math.min(1, fr * dt);
    }
    if (!f.onGround && stunned) {
      f.vx -= f.vx * Math.min(1, 0.35 * dt);
      f.vz -= f.vz * Math.min(1, 0.35 * dt);
    }

    // gravity, except during a dash
    const dashing = f.specialT > 0 && d.special === 'dash';
    if (!dashing) f.vy -= GRAVITY * d.gravity * (this.mine(f, 'moon') ? 0.6 : 1) * dt;
    if (f.slam === 2) f.vy = Math.min(f.vy, -26);
    const prevY = f.y;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;

    const wasGround = f.onGround;
    f.onGround = false;
    if (f.y <= 0 && prevY >= -0.05 && this.solidAt(f.x, f.z)) {
      f.y = 0;
      if (f.vy < 0) f.vy = 0;
      f.onGround = true;
      f.jumpsLeft = this.jumps(f);
      if (!wasGround) {
        this.events.push({ type: 'land', idx: f.idx });
        if (f.slam === 2) this.slamLand(f);
      }
      f.slam = 0;
    }

    if (f.y < KO_Y || Math.abs(f.x) > KO_SIDE || Math.abs(f.z) > KO_SIDE || f.y > 30) this.knockOut(f);
  }

  private jumps = (f: Fighter) => f.def.jumps + this.card(f, 'jump') + (this.mine(f, 'moon') ? 3 : 0);

  private respawn(f: Fighter) {
    f.dead = false;
    // drop back onto a safe block near the middle
    const r = Math.max(0, this.safeRadius() - 1.2);
    for (let tries = 0; tries < 30; tries++) {
      const a = rand(0, Math.PI * 2), d = rand(0, r);
      const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
      if (this.safeAt(x, z)) { f.x = x; f.z = z; break; }
      f.x = 0; f.z = 0;
    }
    f.y = 7;
    f.vx = f.vy = f.vz = 0;
    f.dmg = 0;
    f.invuln = 2.5;
    f.hitstun = f.frozen = 0;
    f.specialT = 0;
    f.slam = 0;
    f.giant = f.fast = 0;
    f.jumpsLeft = this.jumps(f);
    this.events.push({ type: 'respawn', idx: f.idx });
  }

  private knockOut(f: Fighter) {
    if (!this.mine(f, 'god')) f.lives--;
    f.falls++;
    const by = f.lastHitT > 0 ? f.lastHitBy : -1;
    if (by >= 0 && by !== f.idx) {
      const w = this.fighters[by];
      w.kos++;
      if (w.human) {
        w.dmg = Math.max(0, w.dmg - perk('heal') * 40);
        if (this.alive().filter((o) => o !== w && o.lives > 0).length) offerCards(`You knocked out ${f.def.name}!`, CARDS);
      }
    }
    this.events.push({ type: 'ko', idx: f.idx, by, x: clamp(f.x, -12, 12), z: clamp(f.z, -12, 12) });
    f.dead = true;
    f.respawnT = 1.8;
    f.vx = f.vy = f.vz = 0;
    f.y = -50;
    if (f.lives <= 0) {
      f.out = true;
      this.events.push({ type: 'out', idx: f.idx });
    }
  }

  private dirOf(f: Fighter) {
    return { dx: Math.sin(f.face), dz: Math.cos(f.face) };
  }

  /** Damage and launch `v`. Knockback grows with v's damage % and shrinks with its weight. */
  hit(att: Fighter, v: Fighter, dmg: number, kb: number, dx: number, dz: number, up = 0.5): boolean {
    if (v.dead || v.out || v.invuln > 0 || v === att || this.mine(v, 'god')) return false;
    const pw = att.def.power * (att.giant > 0 ? 1.4 : 1) * (1 + this.card(att, 'power') * 0.15) * (this.mine(att, 'mega') ? 2.2 : 1);
    const weight = v.def.weight * (1 + this.card(v, 'weight') * 0.18) * (v.giant > 0 ? 1.6 : 1);
    v.dmg = Math.min(999, v.dmg + dmg * pw);
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const k = ((kb + v.dmg * 0.13 * (kb / 7)) * pw) / weight;
    v.vx = dx * k;
    v.vz = dz * k;
    v.vy = k * up + 1.8;
    v.onGround = false;
    v.slam = 0;
    if (v.specialT > 0 && v.def.special !== 'blink') v.specialT = 0;
    v.hitstun = 0.12 + k * 0.022;
    v.frozen = 0;
    v.flash = 0.18;
    v.lastHitBy = att.idx;
    v.lastHitT = 4;
    this.events.push({ type: 'hit', x: v.x, y: v.y + 0.8, z: v.z, power: k, color: att.def.accent });
    return true;
  }

  private punch(f: Fighter, mult: number) {
    const { dx, dz } = this.dirOf(f);
    const reach = 1.25 + 0.45 * this.scale(f) + this.card(f, 'reach') * 0.35;
    for (const v of this.fighters) {
      if (v === f || v.dead || v.out) continue;
      const ox = v.x - f.x, oz = v.z - f.z;
      const dist = Math.hypot(ox, oz);
      if (dist > reach || Math.abs(v.y - f.y) > 1.5) continue;
      if (dist > 0.5 && (ox * dx + oz * dz) / dist < 0.25) continue;
      this.hit(f, v, 7 * mult, 5 * mult, dx * 0.6 + (ox / (dist || 1)) * 0.4, dz * 0.6 + (oz / (dist || 1)) * 0.4);
    }
  }

  private startSpecial(f: Fighter) {
    const d = f.def;
    f.specialCd = d.cooldown * Math.pow(0.82, this.card(f, 'special')) * (this.mine(f, 'quick') ? 0.35 : 1);
    this.events.push({ type: 'special', idx: f.idx, kind: d.special });
    const { dx, dz } = this.dirOf(f);
    switch (d.special) {
      case 'slam':
        if (f.onGround) { f.vy = 12; f.slam = 1; f.onGround = false; }
        else f.slam = 2;
        break;
      case 'dash':
        f.specialT = 0.24;
        f.dashHit.clear();
        f.vx = dx * 26; f.vz = dz * 26; f.vy = 0;
        f.jumpsLeft = Math.max(f.jumpsLeft, 1);
        break;
      case 'fireball':
        this.shots.push({ x: f.x + dx * 0.8, y: f.y + 0.8 * this.scale(f), z: f.z + dz * 0.8, vx: dx * 15, vz: dz * 15, owner: f.idx, life: 1.1 });
        break;
      case 'freeze': {
        this.events.push({ type: 'freeze', x: f.x, z: f.z, face: f.face });
        for (const v of this.fighters) {
          if (v === f || v.dead || v.out || v.invuln > 0) continue;
          const ox = v.x - f.x, oz = v.z - f.z, dist = Math.hypot(ox, oz);
          if (dist > 3.6 || Math.abs(v.y - f.y) > 2) continue;
          if (dist > 0.4 && (ox * dx + oz * dz) / dist < 0.45) continue;
          this.hit(f, v, 6, 1.5, ox, oz, 0.2);
          v.hitstun = 0;
          v.frozen = 1.4;
          v.vx *= 0.3; v.vz *= 0.3;
        }
        break;
      }
      case 'spikes': {
        const r = 2.7 * this.scale(f);
        this.events.push({ type: 'spikes', x: f.x, y: f.y, z: f.z });
        for (const v of this.fighters) {
          if (v === f || v.dead || v.out) continue;
          const ox = v.x - f.x, oz = v.z - f.z;
          if (Math.hypot(ox, oz) > r || Math.abs(v.y - f.y) > 2) continue;
          this.hit(f, v, 10, 7, ox || 0.01, oz, 0.6);
        }
        break;
      }
      case 'gust':
        this.events.push({ type: 'gust', x: f.x, y: f.y, z: f.z, face: f.face });
        for (const v of this.fighters) {
          if (v === f || v.dead || v.out) continue;
          const ox = v.x - f.x, oz = v.z - f.z, dist = Math.hypot(ox, oz);
          if (dist > 5 || Math.abs(v.y - f.y) > 2.2) continue;
          if (dist > 0.4 && (ox * dx + oz * dz) / dist < 0.5) continue;
          this.hit(f, v, 3, 11, dx, dz, 0.4);
        }
        break;
      case 'chomp':
        f.specialT = 0.28;
        f.dashHit.clear();
        f.vx = dx * 13; f.vz = dz * 13;
        f.attackT = 0.28; f.attackHit = true;
        break;
      case 'blink': {
        let best: Fighter | null = null, bd = 9;
        for (const v of this.fighters) {
          if (v === f || v.dead || v.out) continue;
          const dist = Math.hypot(v.x - f.x, v.z - f.z);
          if (dist < bd) { bd = dist; best = v; }
        }
        const fromX = f.x, fromZ = f.z;
        if (best) {
          const ox = best.x - f.x, oz = best.z - f.z, len = Math.hypot(ox, oz) || 1;
          f.x = best.x + (ox / len) * 1.1;
          f.z = best.z + (oz / len) * 1.1;
          f.y = Math.max(f.y, best.y);
          f.face = Math.atan2(-ox, -oz);
          f.attackT = 0.26; f.attackHit = false;
          f.specialT = 0.3;
        } else {
          f.x += dx * 4; f.z += dz * 4;
        }
        f.vx = f.vz = 0;
        f.vy = Math.max(f.vy, 2);
        this.events.push({ type: 'blink', fromX, fromZ, x: f.x, z: f.z });
        break;
      }
    }
  }

  private stepSpecial(f: Fighter, _dt: number) {
    const { dx, dz } = this.dirOf(f);
    if (f.def.special === 'dash') {
      f.vx = dx * 26; f.vz = dz * 26; f.vy = 0;
      for (const v of this.fighters) {
        if (v === f || f.dashHit.has(v.idx) || v.dead || v.out) continue;
        if (Math.hypot(v.x - f.x, v.z - f.z) < 1.1 && Math.abs(v.y - f.y) < 1.4) {
          f.dashHit.add(v.idx);
          this.hit(f, v, 9, 6, dx, dz, 0.55);
        }
      }
      if (f.specialT <= 0) { f.vx *= 0.3; f.vz *= 0.3; }
    } else if (f.def.special === 'chomp') {
      if (f.specialT < 0.16 && f.dashHit.size === 0) {
        f.dashHit.add(-1);
        const reach = 1.9 * this.scale(f);
        for (const v of this.fighters) {
          if (v === f || v.dead || v.out) continue;
          const ox = v.x - f.x, oz = v.z - f.z, dist = Math.hypot(ox, oz);
          if (dist > reach || Math.abs(v.y - f.y) > 1.6) continue;
          if (dist > 0.5 && (ox * dx + oz * dz) / dist < 0.2) continue;
          this.hit(f, v, 14, 10, dx, dz, 0.6);
        }
        f.vx *= 0.2; f.vz *= 0.2;
      }
    }
  }

  private slamLand(f: Fighter) {
    const r = 3.4 * this.scale(f) / f.def.size;
    this.events.push({ type: 'shock', x: f.x, z: f.z, r });
    for (const v of this.fighters) {
      if (v === f || v.dead || v.out) continue;
      const ox = v.x - f.x, oz = v.z - f.z, dist = Math.hypot(ox, oz);
      if (dist > r || v.y > 1.5) continue;
      this.hit(f, v, 12, 9, ox || 0.01, oz, 0.7);
    }
  }

  private pushApart() {
    const fs = this.fighters.filter((f) => !f.dead && !f.out);
    for (let a = 0; a < fs.length; a++)
      for (let b = a + 1; b < fs.length; b++) {
        const A = fs[a], B = fs[b];
        if (Math.abs(A.y - B.y) > 1.2) continue;
        const ox = B.x - A.x, oz = B.z - A.z, dist = Math.hypot(ox, oz);
        const min = 0.45 * (this.scale(A) + this.scale(B));
        if (dist >= min || dist === 0) continue;
        const push = (min - dist) / 2 / dist;
        A.x -= ox * push; A.z -= oz * push;
        B.x += ox * push; B.z += oz * push;
      }
  }

  private stepShots(dt: number) {
    for (const s of this.shots) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      const owner = this.fighters[s.owner];
      for (const v of this.fighters) {
        if (v.idx === s.owner || v.dead || v.out) continue;
        if (Math.hypot(v.x - s.x, v.z - s.z) < 0.5 + 0.4 * this.scale(v) && s.y > v.y - 0.3 && s.y < v.y + 2 * this.scale(v)) {
          if (this.hit(owner, v, 7, 5, s.vx, s.vz, 0.45)) s.life = 0;
        }
      }
      if (s.life <= 0) this.events.push({ type: 'fireboom', x: s.x, y: s.y, z: s.z });
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  private stepCrates(dt: number) {
    for (const c of this.crates) {
      if (!c.landed) {
        c.vy -= GRAVITY * 0.5 * dt;
        c.y += c.vy * dt;
        if (c.y <= 0 && c.y > -0.5 && this.solidAt(c.x, c.z)) { c.y = 0; c.vy = 0; c.landed = true; }
      } else {
        c.life -= dt;
        if (!this.solidAt(c.x, c.z)) c.landed = false;
      }
      if (c.y < -30) c.life = 0;
      for (const f of this.fighters) {
        if (f.dead || f.out || c.life <= 0) continue;
        if (Math.hypot(f.x - c.x, f.z - c.z) < 0.9 && Math.abs(f.y - c.y) < 1.4) {
          c.life = 0;
          if (c.kind === 'giant') f.giant = 10;
          else if (c.kind === 'speed') f.fast = 9;
          else f.dmg = Math.max(0, f.dmg - 40);
          this.events.push({ type: 'pickup', idx: f.idx, kind: c.kind });
        }
      }
    }
    this.crates = this.crates.filter((c) => c.life > 0);
  }

  // ---------- bots ----------

  botInput(f: Fighter, dt: number): Input {
    const inp: Input = { mx: 0, mz: 0, jump: false, attack: false, special: false };
    if (f.dead || f.out || this.countdown > 0 || this.over) return inp;
    const lvl = this.difficulty === 'easy' ? 0 : this.difficulty === 'normal' ? 1 : 2;
    const skill = [0.45, 0.75, 1][lvl];

    // 1. Recover when falling off the island.
    const over = this.solidAt(f.x, f.z);
    if (!f.onGround && (!over || f.y < 0)) {
      const len = Math.hypot(f.x, f.z) || 1;
      inp.mx = -f.x / len;
      inp.mz = -f.z / len;
      if (f.vy < 1 && f.jumpsLeft > 0 && f.y < 0.8) inp.jump = true;
      else if (f.jumpsLeft === 0 && f.def.special === 'dash' && f.specialCd <= 0 && f.y > -3) {
        f.face = Math.atan2(inp.mx, inp.mz);
        inp.special = true;
      }
      return inp;
    }

    // 2. Pick a target: the closest monster, preferring ones with lots of damage.
    let target: Fighter | null = null, bestScore = Infinity;
    for (const v of this.fighters) {
      if (v === f || v.dead || v.out) continue;
      const dist = Math.hypot(v.x - f.x, v.z - f.z);
      const score = dist - v.dmg * 0.02 + (v.invuln > 0 ? 6 : 0);
      if (score < bestScore) { bestScore = score; target = v; }
    }

    // grab power-ups that are close
    let goalX = target ? target.x : 0, goalZ = target ? target.z : 0;
    for (const c of this.crates) {
      if (c.landed && Math.hypot(c.x - f.x, c.z - f.z) < 4 && Math.random() < skill) { goalX = c.x; goalZ = c.z; }
    }
    // stay off shaking edge blocks and away from the rim
    const safeR = this.safeRadius() - 0.4;
    const gl = Math.hypot(goalX, goalZ);
    if (gl > safeR) { goalX *= safeR / gl; goalZ *= safeR / gl; }

    let ox = goalX - f.x, oz = goalZ - f.z;
    const dist = Math.hypot(ox, oz);
    if (dist > 0.01) { ox /= dist; oz /= dist; }
    const tDist = target ? Math.hypot(target.x - f.x, target.z - f.z) : 99;

    const slow = [0.7, 0.9, 1][lvl];
    if (tDist > 1.1 || !target) { inp.mx = ox * slow; inp.mz = oz * slow; }
    else if (target) {
      // close enough: turn to face it
      inp.mx = (target.x - f.x) * 0.2;
      inp.mz = (target.z - f.z) * 0.2;
    }
    // if the next step is off the edge, go back toward the middle
    const ax = f.x + inp.mx * 1.1, az = f.z + inp.mz * 1.1;
    if (!this.safeAt(ax, az) || Math.hypot(ax, az) > safeR + 0.3) {
      const len = Math.hypot(f.x, f.z) || 1;
      inp.mx = -f.x / len; inp.mz = -f.z / len;
    }

    f.think -= dt;
    if (f.think > 0 || !target) return inp;
    f.think = [0.42, 0.24, 0.12][lvl] + Math.random() * 0.12;

    const facing = (Math.sin(f.face) * (target.x - f.x) + Math.cos(f.face) * (target.z - f.z)) / (tDist || 1);
    if (tDist < 1.7 && facing > 0.2 && Math.random() < skill + 0.1) inp.attack = true;
    if (f.specialCd <= 0 && Math.random() < skill) {
      const s = f.def.special;
      const tTowardEdge = Math.hypot(target.x, target.z) > Math.hypot(f.x, f.z);
      if (s === 'fireball' && tDist < 9 && facing > 0.85) inp.special = true;
      if (s === 'dash' && tDist > 1.5 && tDist < 5 && facing > 0.9 && tTowardEdge) inp.special = true;
      if (s === 'slam' && tDist < 2.6 && f.onGround) inp.special = true;
      if (s === 'freeze' && tDist < 3 && facing > 0.6) inp.special = true;
      if (s === 'chomp' && tDist < 2.4 && facing > 0.7 && target.dmg > 20) inp.special = true;
      if (s === 'spikes' && tDist < 2.4) inp.special = true;
      if (s === 'gust' && tDist < 4.2 && facing > 0.75 && tTowardEdge) inp.special = true;
      if (s === 'blink' && tDist > 2.5 && tDist < 8) inp.special = true;
    }
    // hop over to dodge now and then
    if (f.onGround && Math.random() < 0.06 * skill) inp.jump = true;
    if (target.attackT > 0 && tDist < 2 && f.onGround && Math.random() < 0.25 * skill) inp.jump = true;
    return inp;
  }
}

// ---------- playing together: the host's game is the real one, friends copy it ----------

const r2 = (v: number) => Math.round(v * 100) / 100;
const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'face', 'dmg', 'lives', 'attackT', 'specialT', 'slam', 'hitstun', 'frozen', 'invuln', 'flash', 'giant', 'fast', 'walk', 'kos', 'falls', 'specialCd'] as const;
type NumField = (typeof FIELDS)[number];

export interface Snap {
  t: number; cd: number; ring: number; nc: number; over: boolean; win: number;
  f: number[][]; // FIELDS, then flags (out, dead, onGround, human)
  b: string; // every block's state
  mb: number[][]; // shaking or falling blocks: [index, y, t, spin]
  s: Projectile[];
  c: Crate[];
}

export function snapGame(g: Game): Snap {
  return {
    t: r2(g.time), cd: r2(g.countdown), ring: g.ring, nc: r2(g.nextCrumble), over: g.over, win: g.winner,
    f: g.fighters.map((f) => [...FIELDS.map((k) => r2(f[k] as number)), (f.out ? 1 : 0) | (f.dead ? 2 : 0) | (f.onGround ? 4 : 0) | (f.human ? 8 : 0)]),
    b: g.blocks.map((b) => b.state).join(''),
    mb: g.blocks.flatMap((b, n) => (b.state === 1 || b.state === 2 ? [[n, r2(b.y), r2(b.t), r2(b.spin)]] : [])),
    s: g.shots.map((s) => ({ ...s, x: r2(s.x), y: r2(s.y), z: r2(s.z) })),
    c: g.crates.map((c) => ({ ...c, x: r2(c.x), y: r2(c.y), z: r2(c.z) })),
  };
}

export function applySnap(g: Game, s: Snap) {
  g.time = s.t; g.countdown = s.cd; g.ring = s.ring; g.nextCrumble = s.nc; g.over = s.over; g.winner = s.win;
  s.f.forEach((row, i) => {
    const f = g.fighters[i];
    if (!f) return;
    FIELDS.forEach((k, j) => { (f[k as NumField] as number) = row[j]; });
    const fl = row[FIELDS.length];
    f.out = !!(fl & 1); f.dead = !!(fl & 2); f.onGround = !!(fl & 4); f.human = !!(fl & 8);
  });
  for (let n = 0; n < g.blocks.length; n++) {
    const b = g.blocks[n];
    b.state = Number(s.b[n]) as Block['state'];
    if (b.state === 0) b.y = 0;
  }
  for (const [n, y, t, spin] of s.mb) {
    const b = g.blocks[n];
    if (b) { b.y = y; b.t = t; b.spin = spin; }
  }
  g.shots = s.s;
  g.crates = s.c;
}

/** Between snapshots a friend keeps things moving so it looks smooth. */
export function coast(g: Game, dt: number) {
  for (const f of g.fighters) {
    if (f.dead || f.out) continue;
    f.x += f.vx * dt; f.z += f.vz * dt;
    if (!f.onGround) f.y += f.vy * dt;
    for (const k of ['attackT', 'specialT', 'hitstun', 'frozen', 'invuln', 'flash', 'specialCd'] as const) f[k] = Math.max(0, f[k] - dt);
    if (f.onGround && Math.hypot(f.vx, f.vz) > 0.8) f.walk += dt * f.def.speed * 2.2;
  }
  for (const s of g.shots) { s.x += s.vx * dt; s.z += s.vz * dt; }
}
