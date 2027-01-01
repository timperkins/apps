// The arena: a free-for-all where every bug fights every other bug until one is left.
// Pure simulation, run by solo play and by the device that hosts a friends' arena.
import { MAX_LEVEL, SPECIES, statsFor, type Card, type SpeciesId } from './bugs';

export const ARENA_R = 320;
export const COUNTDOWN = 3; // seconds before GO
const SHRINK_START = 45;
const SHRINK_END = 85;
const SAFE_MIN = 90;
const ZONE_DPS = 10;
const TIME_LIMIT = 150;
const BITE_CD = 0.55;
const BITE_REACH = 24;

export interface Input {
  mx: number; // -1..1
  my: number;
  bite: boolean; // held
  sp: number; // special presses so far
}
export const noInput = (): Input => ({ mx: 0, my: 0, bite: false, sp: 0 });

export interface Fighter {
  id: number;
  name: string;
  color: string;
  species: SpeciesId;
  level: number;
  bot: boolean;
  x: number;
  y: number;
  vx: number; // knockback
  vy: number;
  face: number;
  moving: boolean;
  hp: number;
  maxHp: number;
  atk: number;
  spd: number;
  size: number;
  biteCd: number;
  spCd: number;
  spMax: number;
  lastSp: number;
  dashT: number;
  dashHit: number[];
  shieldT: number;
  slowT: number;
  poisonT: number;
  poisonDps: number;
  stunT: number;
  biteAnim: number;
  alive: boolean;
  kos: number;
  place: number; // 0 while still in
  lastHitBy: number;
  input: Input;
  gang?: boolean;
  giant?: boolean;
  brain?: Brain;
}

export interface Minion {
  owner: number;
  x: number;
  y: number;
  face: number;
  t: number;
  biteCd: number;
}

export interface Shot {
  owner: number;
  kind: 'web' | 'stinger';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  dmg: number;
}

export type Ev =
  | { k: 'hit'; x: number; y: number; n: number; big?: boolean }
  | { k: 'ko'; id: number; by: number }
  | { k: 'sp'; id: number }
  | { k: 'heal'; x: number; y: number; n: number }
  | { k: 'block'; x: number; y: number };

export interface World {
  t: number;
  fighters: Fighter[];
  minions: Minion[];
  shots: Shot[];
  safeR: number;
  events: Ev[];
  over: boolean;
  winner: number; // fighter id, or -1
  rand: () => number;
}

export interface Entry {
  id: number;
  name: string;
  color: string;
  card: Card;
  bot: boolean;
  skill?: number; // bots: 0 (dozy) .. 1 (sharp)
  giant?: { size: number; hp: number }; // times its normal size and health
  gang?: boolean; // a bot that only goes after players
  might?: number; // how hard it hits (1 is normal)
}

export const COLORS = ['#ff5a5a', '#4aa8ff', '#ffd23f', '#54d96b', '#c77dff', '#ff9a3c', '#3fe0d0', '#ff7ac8'];

export function newWorld(entries: Entry[], rand: () => number = Math.random): World {
  const n = entries.length;
  const off = rand() * Math.PI * 2;
  const fighters = entries.map((e, i): Fighter => {
    const a = off + (i / n) * Math.PI * 2;
    const st = statsFor(e.card.species, e.card.level);
    if (e.giant) {
      st.size *= e.giant.size;
      st.maxHp = Math.round(st.maxHp * e.giant.hp);
    }
    return {
      id: e.id,
      name: e.name,
      color: e.color,
      species: e.card.species,
      level: e.card.level,
      bot: e.bot,
      x: Math.cos(a) * ARENA_R * 0.62,
      y: Math.sin(a) * ARENA_R * 0.62,
      vx: 0,
      vy: 0,
      face: a + Math.PI,
      moving: false,
      hp: st.maxHp,
      maxHp: st.maxHp,
      atk: st.atk * (e.might ?? 1),
      spd: st.spd,
      size: st.size,
      biteCd: 0,
      spCd: 2,
      spMax: SPECIES[e.card.species].cd,
      lastSp: 0,
      dashT: 0,
      dashHit: [],
      shieldT: 0,
      slowT: 0,
      poisonT: 0,
      poisonDps: 0,
      stunT: 0,
      biteAnim: 0,
      alive: true,
      kos: 0,
      place: 0,
      lastHitBy: -1,
      input: noInput(),
      gang: e.gang,
      giant: !!e.giant,
      brain: e.bot ? newBrain(e.skill ?? 0.5, rand) : undefined,
    };
  });
  return { t: -COUNTDOWN, fighters, minions: [], shots: [], safeR: ARENA_R, events: [], over: false, winner: -1, rand };
}

const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

export function safeRadius(t: number): number {
  if (t <= SHRINK_START) return ARENA_R;
  const k = Math.min(1, (t - SHRINK_START) / (SHRINK_END - SHRINK_START));
  return ARENA_R + (SAFE_MIN - ARENA_R) * k;
}

function nearestFoe(w: World, f: { x: number; y: number }, me: number, players = false): Fighter | null {
  let best: Fighter | null = null;
  let bd = Infinity;
  for (const o of w.fighters) {
    if (!o.alive || o.id === me || (players && o.bot)) continue;
    const d = dist(f.x, f.y, o.x, o.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

function damage(w: World, target: Fighter, amount: number, by: number, big = false): void {
  if (!target.alive || amount <= 0) return;
  // a gang never hurts its own
  if (target.gang && w.fighters.find((o) => o.id === by)?.gang) return;
  if (target.shieldT > 0) {
    w.events.push({ k: 'block', x: target.x, y: target.y });
    return;
  }
  const n = Math.max(1, Math.round(amount));
  target.hp -= n;
  if (by >= 0) target.lastHitBy = by;
  w.events.push({ k: 'hit', x: target.x, y: target.y, n, big });
  if (target.hp <= 0) knockOut(w, target);
}

function knockOut(w: World, f: Fighter): void {
  f.hp = 0;
  f.alive = false;
  const left = w.fighters.filter((o) => o.alive).length;
  f.place = left + 1;
  const by = w.fighters.find((o) => o.id === f.lastHitBy && o.id !== f.id);
  if (by) by.kos++;
  w.events.push({ k: 'ko', id: f.id, by: by ? by.id : -1 });
  w.minions = w.minions.filter((m) => m.owner !== f.id);
}

/** A player who left mid-round is out. */
export function forfeit(w: World, id: number): void {
  const f = w.fighters.find((o) => o.id === id);
  if (f?.alive && !w.over) {
    f.lastHitBy = -1;
    knockOut(w, f);
    finish(w);
  }
}

function push(f: Fighter, from: { x: number; y: number }, power: number): void {
  if (f.giant) power *= 0.25;
  const a = Math.atan2(f.y - from.y, f.x - from.x);
  f.vx += Math.cos(a) * power;
  f.vy += Math.sin(a) * power;
}

/** Bites whoever is in front, turning to the nearest bug in reach to help small thumbs. */
function bite(w: World, f: Fighter): void {
  const foe = nearestFoe(w, f, f.id, f.gang);
  if (foe && dist(f.x, f.y, foe.x, foe.y) < f.size + foe.size + BITE_REACH + 30) {
    f.face = Math.atan2(foe.y - f.y, foe.x - f.x);
  }
  f.biteCd = BITE_CD;
  f.biteAnim = 0.2;
  for (const o of w.fighters) {
    if (!o.alive || o.id === f.id) continue;
    const d = dist(f.x, f.y, o.x, o.y);
    if (d > f.size + o.size + BITE_REACH) continue;
    if (Math.abs(angDiff(Math.atan2(o.y - f.y, o.x - f.x), f.face)) > 1.1) continue;
    damage(w, o, f.atk, f.id);
    push(o, f, 110);
  }
}

function special(w: World, f: Fighter): void {
  f.spCd = f.spMax;
  w.events.push({ k: 'sp', id: f.id });
  const foe = nearestFoe(w, f, f.id, f.gang);
  const aimAt = (range: number) => {
    if (foe && dist(f.x, f.y, foe.x, foe.y) < range) f.face = Math.atan2(foe.y - f.y, foe.x - f.x);
  };
  switch (f.species) {
    case 'ant':
      for (let i = 0; i < 3; i++) {
        const a = f.face + (i - 1) * 1.2;
        w.minions.push({ owner: f.id, x: f.x + Math.cos(a) * 20, y: f.y + Math.sin(a) * 20, face: a, t: 5.5, biteCd: 0.3 });
      }
      break;
    case 'beetle':
      aimAt(260);
      f.dashT = 0.45;
      f.dashHit = [];
      break;
    case 'ladybug': {
      f.shieldT = 2.2;
      const heal = Math.min(f.maxHp - f.hp, Math.round(f.maxHp * 0.25));
      f.hp += heal;
      if (heal > 0) w.events.push({ k: 'heal', x: f.x, y: f.y, n: heal });
      break;
    }
    case 'spider':
      aimAt(420);
      w.shots.push({ owner: f.id, kind: 'web', x: f.x + Math.cos(f.face) * f.size, y: f.y + Math.sin(f.face) * f.size, vx: Math.cos(f.face) * 430, vy: Math.sin(f.face) * 430, t: 0.9, dmg: f.atk * 0.6 });
      break;
    case 'scorpion': {
      aimAt(f.size + 110);
      f.biteAnim = 0.35;
      for (const o of w.fighters) {
        if (!o.alive || o.id === f.id) continue;
        const d = dist(f.x, f.y, o.x, o.y);
        if (d > f.size + o.size + 85) continue;
        if (Math.abs(angDiff(Math.atan2(o.y - f.y, o.x - f.x), f.face)) > 0.5) continue;
        damage(w, o, f.atk * 1.2, f.id, true);
        if (o.alive && o.shieldT <= 0) {
          o.poisonT = 4;
          o.poisonDps = f.atk * 0.4;
        }
      }
      break;
    }
    case 'bee':
      aimAt(400);
      for (const da of [-0.22, 0, 0.22]) {
        const a = f.face + da;
        w.shots.push({ owner: f.id, kind: 'stinger', x: f.x + Math.cos(a) * f.size, y: f.y + Math.sin(a) * f.size, vx: Math.cos(a) * 540, vy: Math.sin(a) * 540, t: 0.6, dmg: f.atk * 0.75 });
      }
      break;
  }
}

/** Moves the arena on by dt seconds. */
export function step(w: World, dt: number): void {
  if (w.over) return;
  w.t += dt;
  if (w.t < 0) {
    // Countdown: bugs can turn but not move.
    for (const f of w.fighters) {
      if (f.brain) think(w, f, dt);
      if (f.input.mx || f.input.my) f.face = Math.atan2(f.input.my, f.input.mx);
      f.lastSp = f.input.sp;
    }
    return;
  }
  w.safeR = safeRadius(w.t);

  for (const f of w.fighters) {
    if (!f.alive) continue;
    if (f.brain) think(w, f, dt);
    f.biteCd = Math.max(0, f.biteCd - dt);
    f.spCd = Math.max(0, f.spCd - dt);
    f.biteAnim = Math.max(0, f.biteAnim - dt);
    f.shieldT = Math.max(0, f.shieldT - dt);
    f.slowT = Math.max(0, f.slowT - dt);
    f.stunT = Math.max(0, f.stunT - dt);
    const inp = f.input;
    const pressedSp = inp.sp > f.lastSp;
    f.lastSp = inp.sp;

    let speed = f.spd * (f.slowT > 0 ? 0.5 : 1) * (f.shieldT > 0 ? 0.55 : 1);
    let mx = 0;
    let my = 0;
    if (f.stunT <= 0) {
      const len = Math.hypot(inp.mx, inp.my);
      if (len > 0.15) {
        const k = Math.min(1, len) / len;
        mx = inp.mx * k;
        my = inp.my * k;
        f.face = Math.atan2(my, mx);
      }
      if (pressedSp && f.spCd <= 0) special(w, f);
      if (inp.bite && f.biteCd <= 0 && f.dashT <= 0) bite(w, f);
    }
    if (f.dashT > 0) {
      f.dashT -= dt;
      mx = Math.cos(f.face);
      my = Math.sin(f.face);
      speed = f.spd * 3.1;
      for (const o of w.fighters) {
        if (!o.alive || o.id === f.id || f.dashHit.includes(o.id)) continue;
        if (dist(f.x, f.y, o.x, o.y) < f.size + o.size + 6) {
          f.dashHit.push(o.id);
          damage(w, o, f.atk * 2, f.id, true);
          push(o, f, 420);
          o.stunT = Math.max(o.stunT, 0.5);
        }
      }
    }
    f.moving = mx !== 0 || my !== 0;
    f.x += (mx * speed + f.vx) * dt;
    f.y += (my * speed + f.vy) * dt;
    const drag = Math.exp(-6 * dt);
    f.vx *= drag;
    f.vy *= drag;

    // Stay on the stump.
    const r = Math.hypot(f.x, f.y);
    const maxR = ARENA_R - f.size;
    if (r > maxR) {
      f.x *= maxR / r;
      f.y *= maxR / r;
    }
    if (f.poisonT > 0) {
      f.poisonT -= dt;
      poisonTick(w, f, f.poisonDps * dt);
    }
    if (f.alive && r > w.safeR) poisonTick(w, f, ZONE_DPS * dt);
  }

  // Bugs bump instead of overlapping.
  const live = w.fighters.filter((f) => f.alive);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const d = dist(a.x, a.y, b.x, b.y) || 0.01;
      const min = a.size + b.size;
      if (d < min) {
        const o = (min - d) / 2;
        const ux = (a.x - b.x) / d;
        const uy = (a.y - b.y) / d;
        a.x += ux * o;
        a.y += uy * o;
        b.x -= ux * o;
        b.y -= uy * o;
      }
    }
  }

  // Little helper ants.
  for (const m of w.minions) {
    m.t -= dt;
    m.biteCd = Math.max(0, m.biteCd - dt);
    const owner = w.fighters.find((f) => f.id === m.owner);
    const foe = nearestFoe(w, m, m.owner, w.fighters.find((o) => o.id === m.owner)?.gang);
    if (!foe || !owner) {
      m.t = 0;
      continue;
    }
    const d = dist(m.x, m.y, foe.x, foe.y);
    m.face = Math.atan2(foe.y - m.y, foe.x - m.x);
    if (d > foe.size + 8) {
      m.x += Math.cos(m.face) * 200 * dt;
      m.y += Math.sin(m.face) * 200 * dt;
    } else if (m.biteCd <= 0) {
      m.biteCd = 0.6;
      damage(w, foe, 2.5 + owner.level * 0.4, owner.id);
    }
  }
  w.minions = w.minions.filter((m) => m.t > 0);

  // Webs and stingers.
  for (const s of w.shots) {
    s.t -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    for (const o of w.fighters) {
      if (!o.alive || o.id === s.owner) continue;
      if (dist(s.x, s.y, o.x, o.y) < o.size + 8) {
        damage(w, o, s.dmg, s.owner);
        if (s.kind === 'web' && o.shieldT <= 0) o.slowT = 3;
        push(o, s, s.kind === 'web' ? 40 : 80);
        s.t = 0;
        break;
      }
    }
    if (Math.hypot(s.x, s.y) > ARENA_R + 20) s.t = 0;
  }
  w.shots = w.shots.filter((s) => s.t > 0);

  finish(w);
}

// Poison and the shrinking ring chip away in small pieces; show a number about once a second.
function poisonTick(w: World, f: Fighter, amount: number): void {
  if (f.shieldT > 0 || !f.alive) return;
  const before = Math.ceil(f.hp);
  f.hp -= amount;
  const after = Math.ceil(f.hp);
  if (Math.floor(before / 5) !== Math.floor(after / 5)) w.events.push({ k: 'hit', x: f.x, y: f.y, n: 5 });
  if (f.hp <= 0) knockOut(w, f);
}

function finish(w: World): void {
  const live = w.fighters.filter((f) => f.alive);
  if (live.length <= 1 || w.t >= TIME_LIMIT) {
    w.over = true;
    // Out of time: rank whoever is left by health.
    live.sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp);
    live.forEach((f, i) => (f.place = i + 1));
    // If the last bugs went down together, the last one knocked out has place 1.
    w.winner = w.fighters.find((f) => f.place === 1)?.id ?? -1;
  }
}

// ---------------------------------------------------------------------------
// Bots
// ---------------------------------------------------------------------------
export interface Brain {
  skill: number;
  target: number;
  wanderA: number;
  rethink: number;
  sp: number;
}

function newBrain(skill: number, rand: () => number): Brain {
  return { skill, target: -1, wanderA: rand() * Math.PI * 2, rethink: 0, sp: 0 };
}

function think(w: World, f: Fighter, dt: number): void {
  const b = f.brain!;
  b.rethink -= dt;
  const inp = f.input;
  if (b.rethink > 0) return;
  // Dozy bots think less often, so they react slower.
  b.rethink = 0.12 + (1 - b.skill) * 0.35 + w.rand() * 0.1;
  const foe = nearestFoe(w, f, f.id, f.gang);
  inp.bite = false;
  if (!foe) {
    inp.mx = inp.my = 0;
    return;
  }
  const d = dist(f.x, f.y, foe.x, foe.y);
  let ax = (foe.x - f.x) / (d || 1);
  let ay = (foe.y - f.y) / (d || 1);
  const reach = f.size + foe.size + BITE_REACH;
  const ranged = f.species === 'spider' || f.species === 'bee';
  // Keep inside the safe ring.
  const r = Math.hypot(f.x, f.y);
  if (r > w.safeR - 30) {
    ax = -f.x / r;
    ay = -f.y / r;
  } else if (f.hp < f.maxHp * 0.3 && w.rand() < 0.5 - b.skill * 0.3) {
    // Run away for a bit.
    ax = -ax;
    ay = -ay;
  } else if (ranged && d < 120 && f.spCd < 1) {
    ax = -ax;
    ay = -ay;
  }
  const wob = (1 - b.skill) * 0.9;
  b.wanderA += (w.rand() - 0.5) * 1.5;
  inp.mx = ax + Math.cos(b.wanderA) * wob;
  inp.my = ay + Math.sin(b.wanderA) * wob;
  if (d < reach + 6) {
    inp.bite = w.rand() < 0.45 + b.skill * 0.5;
    if (d < reach - 6) inp.mx = inp.my = 0;
  }
  if (f.spCd <= 0 && w.t > 0 && w.rand() < 0.3 + b.skill * 0.5) {
    const want =
      (f.species === 'ant' && d < 180) ||
      (f.species === 'beetle' && d < 200) ||
      (f.species === 'ladybug' && f.hp < f.maxHp * 0.6 && d < 140) ||
      (f.species === 'spider' && d < 360) ||
      (f.species === 'scorpion' && d < f.size + foe.size + 75) ||
      (f.species === 'bee' && d < 320);
    if (want) {
      if (f.species !== 'ladybug') {
        inp.mx = foe.x - f.x;
        inp.my = foe.y - f.y;
      }
      inp.sp = ++b.sp;
    }
  }
}

/** Wild bugs near your level for solo play. */
export function wildEntries(level: number, count: number, startId: number, rand: () => number, skill: number): Entry[] {
  const kinds: SpeciesId[] = ['ant', 'beetle', 'ladybug', 'spider', 'scorpion', 'bee'];
  const names = ['Wild', 'Sneaky', 'Grumpy', 'Hungry', 'Bossy', 'Sly', 'Cranky'];
  const out: Entry[] = [];
  for (let i = 0; i < count; i++) {
    const species = kinds[Math.floor(rand() * kinds.length)];
    const lv = Math.max(1, Math.min(MAX_LEVEL, level + Math.floor(rand() * 3) - 1));
    out.push({
      id: startId + i,
      name: `${names[Math.floor(rand() * names.length)]} ${SPECIES[species].name.split(' ').pop()}`,
      color: COLORS[(startId + i) % COLORS.length],
      card: { name: '', species, level: lv },
      bot: true,
      skill,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Snapshots sent from the host to friends, kept small.
// ---------------------------------------------------------------------------
export interface FighterInfo {
  id: number;
  name: string;
  color: string;
  species: SpeciesId;
  level: number;
  maxHp: number;
  size: number;
  spMax: number;
  bot: boolean;
}
// [id, x, y, face*100, hp, flags, spCd*10, kos, place]
export type FSnap = [number, number, number, number, number, number, number, number, number];
export interface Snap {
  t: number;
  safeR: number;
  f: FSnap[];
  m: [number, number, number, number][]; // owner, x, y, face*100
  s: [number, number, number, number][]; // kind (0 web, 1 stinger), x, y, angle*100
  ev: Ev[];
}

export const F_MOVING = 1;
export const F_BITE = 2;
export const F_SHIELD = 4;
export const F_SLOW = 8;
export const F_POISON = 16;
export const F_DASH = 32;
export const F_STUN = 64;
export const F_ALIVE = 128;

export const infoOf = (f: Fighter): FighterInfo => ({ id: f.id, name: f.name, color: f.color, species: f.species, level: f.level, maxHp: f.maxHp, size: f.size, spMax: f.spMax, bot: f.bot });

export function flagsOf(f: Fighter): number {
  return (
    (f.moving ? F_MOVING : 0) |
    (f.biteAnim > 0 ? F_BITE : 0) |
    (f.shieldT > 0 ? F_SHIELD : 0) |
    (f.slowT > 0 ? F_SLOW : 0) |
    (f.poisonT > 0 ? F_POISON : 0) |
    (f.dashT > 0 ? F_DASH : 0) |
    (f.stunT > 0 ? F_STUN : 0) |
    (f.alive ? F_ALIVE : 0)
  );
}

export function snapOf(w: World): Snap {
  const r = (n: number) => Math.round(n);
  return {
    t: Math.round(w.t * 100) / 100,
    safeR: r(w.safeR),
    f: w.fighters.map((f) => [f.id, r(f.x), r(f.y), r(f.face * 100), Math.ceil(f.hp), flagsOf(f), Math.ceil(f.spCd * 10), f.kos, f.place]),
    m: w.minions.map((m) => [m.owner, r(m.x), r(m.y), r(m.face * 100)]),
    s: w.shots.map((s) => [s.kind === 'web' ? 0 : 1, r(s.x), r(s.y), r(Math.atan2(s.vy, s.vx) * 100)]),
    ev: w.events.map((e) => ('x' in e ? { ...e, x: r(e.x), y: r(e.y) } : e)),
  };
}
