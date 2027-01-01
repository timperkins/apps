// Snatchlings rules. No DOM: the host runs this; guests only draw snapshots of it.
import { advanced, modOn, perk, type Card } from '../../hub/mods/state';
import { BASES, CREATURES, LANE_Y, MAX_BASES, PEDS, W, rollCreature, type Rect } from './data';

/** Advanced mode's power cards. */
export const CARDS: Card[] = [
  { id: 'fast', icon: '👟', name: 'Quick feet', note: 'Run 12% faster.' },
  { id: 'arms', icon: '💪', name: 'Strong arms', note: 'Run 20% faster while you carry a snatchling.' },
  { id: 'food', icon: '🍪', name: 'Snatchling snacks', note: 'Your snatchlings earn a quarter more.' },
  { id: 'reach', icon: '🥊', name: 'Long bonk', note: 'Bonk from farther away.' },
  { id: 'shop', icon: '🏷️', name: 'Good deals', note: 'Everything costs you 12% less.' },
  { id: 'lock', icon: '🔒', name: 'Better lock', note: 'Your door stays locked 15 seconds longer.' },
];
/** The host's own player: the one the mods and cards work for. */
const mod = (p: { id: number }, id: string) => p.id === 0 && modOn(id);
const card = (p: { id: number }, id: string) => (p.id === 0 ? perk(id) : 0);
/** What this player pays for a snatchling. */
export const priceFor = (p: { id: number }, cid: number) => Math.ceil(CREATURES[cid].price * 0.88 ** card(p, 'shop'));

/** Advanced mode: how often a golden rush of rare snatchlings comes by, and how long it lasts. */
const RUSH_EVERY = 70;
const RUSH_TIME = 12;

export const SPEED = 270;
export const CARRY_SPEED = 165;
export const R = 22; // player radius
const REACH = 62;
const BONK_REACH = 70;
const BONK_COOLDOWN = 1.4;
const STUN = 1.3;
const LOCK_TIME = 40;
const LOCK_COOLDOWN = 20;
const PARADE_SPEED = 60;
const PARADE_EVERY = 2.4;
const START_CASH = 100;

export interface Input { mx: number; my: number; grab: number; bonk: number }

export interface Player {
  id: number;
  name: string;
  color: string;
  bot: boolean;
  x: number;
  y: number;
  base: number;
  cash: number;
  /** Carrying a stolen creature from this base and pedestal. */
  carry: { base: number; ped: number } | null;
  stunUntil: number;
  bonkAt: number;
  steals: number;
  input: Input;
  seen: { grab: number; bonk: number };
  sellArm: { ped: number; until: number } | null;
  face: number; // -1 left, 1 right
}

export interface Base {
  owner: number; // player id, or -1 when nobody has it
  peds: number[]; // creature index, or -1 when empty
  /** Pedestals whose creature is being carried off by a thief right now. */
  out: boolean[];
  lockedUntil: number;
  lockReadyAt: number;
}

export interface Walker { uid: number; cid: number; x: number }

export type GameEvent =
  | { k: 'buy'; p: number; cid: number }
  | { k: 'steal'; p: number; victim: number; cid: number }
  | { k: 'stolen'; p: number; victim: number; cid: number; /** What the owner is paid back. */ cash: number } // made it home
  | { k: 'bonk'; p: number; target: number }
  | { k: 'save'; p: number; thief: number; cid: number }
  | { k: 'lock'; p: number }
  | { k: 'sell'; p: number; cid: number; cash: number }
  | { k: 'spawn'; cid: number }
  | { k: 'rush' }
  | { k: 'king'; p: number; cash: number }
  | { k: 'full'; p: number }
  | { k: 'poor'; p: number };

export interface State {
  t: number;
  players: Player[];
  bases: Base[];
  parade: Walker[];
  nextWalker: number;
  uid: number;
  events: GameEvent[];
  seed: number;
  /** Advanced mode: the computer snatcher who is the Snatch King (-1 for nobody) and when bonking him pays again. */
  king: number;
  kingPays: number;
  /** Advanced mode: when the next golden rush starts, and when this one ends. */
  rushAt: number;
  rushUntil: number;
}

export function newState(): State {
  return {
    t: 0,
    players: [],
    bases: Array.from({ length: MAX_BASES }, () => ({ owner: -1, peds: Array(PEDS).fill(-1), out: Array(PEDS).fill(false), lockedUntil: 0, lockReadyAt: 0 })),
    parade: [],
    nextWalker: 0,
    uid: 1,
    events: [],
    seed: (Math.random() * 2 ** 31) | 0,
    king: -1,
    kingPays: 0,
    rushAt: 45,
    rushUntil: 0,
  };
}

export function rand(s: State) {
  // mulberry32, so headless tests can be repeatable
  let t = (s.seed = (s.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Adds a player in a free base (a bot gives up its base for a person if every base is taken). Returns false if full. */
export function addPlayer(s: State, id: number, name: string, color: string, bot: boolean): boolean {
  let b = s.bases.findIndex((x) => x.owner < 0 && x.peds.every((p) => p < 0));
  if (b < 0) b = s.bases.findIndex((x) => x.owner < 0);
  if (b < 0 && !bot) {
    const victim = [...s.players].reverse().find((p) => p.bot);
    if (!victim) return false;
    b = victim.base;
    removePlayer(s, victim.id);
  }
  if (b < 0) return false;
  const base = s.bases[b];
  base.owner = id;
  base.peds = Array(PEDS).fill(-1);
  base.out = Array(PEDS).fill(false);
  base.lockedUntil = 0;
  base.lockReadyAt = 0;
  // everyone starts with one little earner
  base.peds[0] = Math.floor(rand(s) * 3);
  // anyone carrying from this base drops it (it was just reset)
  for (const p of s.players) if (p.carry?.base === b) p.carry = null;
  const sp = BASES[b].spawn;
  s.players.push({
    id, name: name.slice(0, 14) || 'Player', color, bot, x: sp.x, y: sp.y, base: b, cash: START_CASH, carry: null,
    stunUntil: 0, bonkAt: 0, steals: 0, input: { mx: 0, my: 0, grab: 0, bonk: 0 }, seen: { grab: 0, bonk: 0 }, sellArm: null, face: 1,
  });
  return true;
}

/** A player leaving drops what they carry. Their creatures stay behind with nobody guarding them. */
export function removePlayer(s: State, id: number) {
  const p = s.players.find((x) => x.id === id);
  if (!p) return;
  dropCarry(s, p);
  s.bases[p.base].owner = -1;
  s.bases[p.base].lockedUntil = 0;
  s.players = s.players.filter((x) => x !== p);
}

function dropCarry(s: State, p: Player) {
  if (!p.carry) return;
  s.bases[p.carry.base].out[p.carry.ped] = false;
  p.carry = null;
}

export const inRect = (r: Rect, x: number, y: number, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
const d2 = (ax: number, ay: number, bx: number, by: number) => (ax - bx) ** 2 + (ay - by) ** 2;

/** Which base (if any) this spot is inside. */
export function baseAt(x: number, y: number): number {
  for (let i = 0; i < BASES.length; i++) if (inRect(BASES[i].rect, x, y)) return i;
  return -1;
}

export function income(s: State, b: number) {
  const base = s.bases[b];
  let sum = 0;
  for (let i = 0; i < PEDS; i++) if (base.peds[i] >= 0 && !base.out[i]) sum += CREATURES[base.peds[i]].income;
  const o = { id: base.owner };
  return sum * (mod(o, 'rich') ? 5 : 1) * (1 + 0.25 * card(o, 'food'));
}

export const isLocked = (s: State, b: number) => s.bases[b].lockedUntil > s.t;

export type Action =
  | { kind: 'buy'; walker: Walker; ok: boolean }
  | { kind: 'steal'; base: number; ped: number }
  | { kind: 'sell'; ped: number; armed: boolean }
  | { kind: 'lock' }
  | { kind: 'none'; hint: string };

/** What the grab button does for this player right now. Guests use it for the button label too. */
export function action(s: State, p: Player): Action {
  if (p.stunUntil > s.t) return { kind: 'none', hint: 'Bonked!' };
  const here = baseAt(p.x, p.y);
  const mine = s.bases[p.base];
  const freePed = mine.peds.indexOf(-1);
  if (p.carry) {
    if (here === p.base && freePed < 0) {
      const ped = nearestPed(s, p, p.base, (i) => mine.peds[i] >= 0 && !mine.out[i]);
      if (ped >= 0) return { kind: 'sell', ped, armed: p.sellArm?.ped === ped && p.sellArm.until > s.t };
      return { kind: 'none', hint: 'Base full! Sell one to make room' };
    }
    return { kind: 'none', hint: 'Run it home!' };
  }
  if (here === p.base) {
    const b = BASES[p.base].button;
    if (d2(p.x, p.y, b.x, b.y) < REACH ** 2 && mine.lockReadyAt <= s.t) return { kind: 'lock' };
    const ped = nearestPed(s, p, p.base, (i) => mine.peds[i] >= 0 && !mine.out[i]);
    if (ped >= 0) return { kind: 'sell', ped, armed: p.sellArm?.ped === ped && p.sellArm.until > s.t };
  } else if (here >= 0) {
    const theirs = s.bases[here];
    const ped = nearestPed(s, p, here, (i) => theirs.peds[i] >= 0 && !theirs.out[i]);
    if (ped >= 0) return { kind: 'steal', base: here, ped };
  } else {
    let best: Walker | null = null, bd = REACH ** 2;
    for (const w of s.parade) {
      const d = d2(p.x, p.y, w.x, LANE_Y);
      if (d < bd) { bd = d; best = w; }
    }
    if (best) return { kind: 'buy', walker: best, ok: p.cash >= priceFor(p, best.cid) && freePed >= 0 };
  }
  return { kind: 'none', hint: '' };
}

function nearestPed(s: State, p: Player, b: number, ok: (i: number) => boolean) {
  let best = -1, bd = REACH ** 2;
  BASES[b].peds.forEach((q, i) => {
    const d = d2(p.x, p.y, q.x, q.y);
    if (d < bd && ok(i)) { bd = d; best = i; }
  });
  return best;
}

function grab(s: State, p: Player) {
  const a = action(s, p);
  const mine = s.bases[p.base];
  if (a.kind === 'buy') {
    const free = mine.peds.indexOf(-1);
    if (free < 0) return s.events.push({ k: 'full', p: p.id });
    if (p.cash < priceFor(p, a.walker.cid)) return s.events.push({ k: 'poor', p: p.id });
    p.cash -= priceFor(p, a.walker.cid);
    mine.peds[free] = a.walker.cid;
    s.parade = s.parade.filter((w) => w !== a.walker);
    s.events.push({ k: 'buy', p: p.id, cid: a.walker.cid });
  } else if (a.kind === 'steal') {
    s.bases[a.base].out[a.ped] = true;
    p.carry = { base: a.base, ped: a.ped };
    s.events.push({ k: 'steal', p: p.id, victim: s.bases[a.base].owner, cid: s.bases[a.base].peds[a.ped] });
  } else if (a.kind === 'sell') {
    if (!a.armed) {
      p.sellArm = { ped: a.ped, until: s.t + 2 };
      return;
    }
    const cid = mine.peds[a.ped];
    const cash = Math.floor(priceFor(p, cid) / 2);
    mine.peds[a.ped] = -1;
    p.cash += cash;
    p.sellArm = null;
    s.events.push({ k: 'sell', p: p.id, cid, cash });
  } else if (a.kind === 'lock') {
    const time = LOCK_TIME + 15 * card(p, 'lock');
    mine.lockedUntil = s.t + time;
    mine.lockReadyAt = s.t + time + LOCK_COOLDOWN;
    s.events.push({ k: 'lock', p: p.id });
  }
}

function bonk(s: State, p: Player) {
  if (p.bonkAt > s.t || p.stunUntil > s.t) return;
  let target: Player | null = null, bd = (BONK_REACH * (mod(p, 'mega') ? 2.6 : 1) * (1 + 0.2 * card(p, 'reach'))) ** 2;
  for (const q of s.players) {
    if (q === p || q.stunUntil > s.t || mod(q, 'god')) continue;
    const d = d2(p.x, p.y, q.x, q.y);
    if (d < bd) { bd = d; target = q; }
  }
  p.bonkAt = s.t + BONK_COOLDOWN * (mod(p, 'mega') ? 0.3 : 1);
  if (!target) return;
  target.stunUntil = s.t + STUN * (mod(p, 'mega') ? 2.5 : 1);
  // knock them back a little
  const dx = target.x - p.x, dy = target.y - p.y, len = Math.hypot(dx, dy) || 1;
  target.x += (dx / len) * 40;
  target.y += (dy / len) * 40;
  s.events.push({ k: 'bonk', p: p.id, target: target.id });
  if (target.id === s.king && s.kingPays <= s.t && !p.bot) {
    // the Snatch King drops a bag of cash
    const cash = Math.floor(50 + income(s, p.base) * 20);
    s.kingPays = s.t + 10;
    p.cash += cash;
    s.events.push({ k: 'king', p: p.id, cash });
  }
  if (target.carry) {
    const base = s.bases[target.carry.base];
    s.events.push({ k: 'save', p: p.id, thief: target.id, cid: base.peds[target.carry.ped] });
    dropCarry(s, target);
  }
}

/** Walls this player bumps into: every base wall, plus locked doors of other people's bases. */
function solids(s: State, p: Player): Rect[] {
  const out: Rect[] = [];
  BASES.forEach((b, i) => {
    out.push(...b.walls);
    if (i !== p.base && isLocked(s, i)) out.push(b.door);
  });
  return out;
}

function collide(p: Player, rects: Rect[]) {
  for (const r of rects) {
    const cx = Math.max(r.x, Math.min(p.x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(p.y, r.y + r.h));
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
    if (d < R) {
      if (d > 0.001) {
        p.x = cx + (dx / d) * R;
        p.y = cy + (dy / d) * R;
      } else {
        // centre inside the wall: push out the short way
        const left = p.x - r.x, right = r.x + r.w - p.x, up = p.y - r.y, down = r.y + r.h - p.y;
        const m = Math.min(left, right, up, down);
        if (m === left) p.x = r.x - R; else if (m === right) p.x = r.x + r.w + R; else if (m === up) p.y = r.y - R; else p.y = r.y + r.h + R;
      }
    }
  }
}

/** One tick of walking for one player. Friends run this for their own player so it moves the moment they press. */
export function movePlayer(s: State, p: Player, dt: number, stunned = p.stunUntil > s.t) {
  if (!stunned) {
    let { mx, my } = p.input;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    const sp = (p.carry ? (mod(p, 'arms') ? SPEED : CARRY_SPEED * (1 + 0.2 * card(p, 'arms'))) : SPEED)
      * (mod(p, 'quick') ? 1.6 : 1) * (1 + 0.12 * card(p, 'fast')) * (p.bot && modOn('sleepy') ? 0.5 : 1) * (p.id === s.king ? 1.2 : 1);
    p.x += mx * sp * dt;
    p.y += my * sp * dt;
    if (Math.abs(mx) > 0.1) p.face = mx > 0 ? 1 : -1;
  }
  p.x = Math.max(R, Math.min(W - R, p.x));
  p.y = Math.max(R, Math.min(1200 - R, p.y));
  collide(p, solids(s, p));
}

export function step(s: State, dt: number) {
  s.t += dt;
  // the parade
  if (advanced() && s.t >= s.rushAt) {
    s.rushAt = s.t + RUSH_EVERY;
    s.rushUntil = s.t + RUSH_TIME;
    s.events.push({ k: 'rush' });
  }
  const rush = s.t < s.rushUntil;
  s.nextWalker -= dt * (rush ? 2 : 1);
  if (s.nextWalker <= 0) {
    s.nextWalker = PARADE_EVERY * (0.7 + rand(s) * 0.6);
    // in a rush, or with Lucky parade on, the best of a few picks walks out
    let cid = rollCreature(() => rand(s));
    for (let k = (rush ? 5 : 0) + (modOn('lucky') ? 5 : 0); k > 0; k--) cid = Math.max(cid, rollCreature(() => rand(s)));
    s.parade.push({ uid: s.uid++, cid, x: -40 });
    const r = CREATURES[cid].rarity;
    if (r === 'legendary' || r === 'mythic' || r === 'cosmic') s.events.push({ k: 'spawn', cid });
  }
  for (const w of s.parade) w.x += PARADE_SPEED * dt;
  s.parade = s.parade.filter((w) => w.x < W + 40);

  for (const p of s.players) {
    const stunned = p.stunUntil > s.t;
    if (p.input.grab !== p.seen.grab) { p.seen.grab = p.input.grab; if (!stunned) grab(s, p); }
    if (p.input.bonk !== p.seen.bonk) { p.seen.bonk = p.input.bonk; bonk(s, p); }
    if (p.sellArm && p.sellArm.until < s.t) p.sellArm = null;
    movePlayer(s, p, dt, stunned);
    // made it home with a stolen creature
    if (p.carry && baseAt(p.x, p.y) === p.base) {
      const mine = s.bases[p.base];
      const free = mine.peds.indexOf(-1);
      if (free >= 0) {
        const from = s.bases[p.carry.base];
        const cid = from.peds[p.carry.ped];
        from.peds[p.carry.ped] = -1;
        from.out[p.carry.ped] = false;
        mine.peds[free] = cid;
        // the owner gets the whole price back, so losing a favorite isn't the end
        const owner = s.players.find((o) => o.id === from.owner);
        const cash = owner ? priceFor(owner, cid) : 0;
        if (owner) owner.cash += cash;
        s.events.push({ k: 'stolen', p: p.id, victim: from.owner, cid, cash });
        p.carry = null;
        p.steals++;
      }
    }
  }
  if (modOn('door')) { const me = s.players.find((p) => p.id === 0); if (me) s.bases[me.base].lockedUntil = s.t + 1; }
  // income
  for (const p of s.players) p.cash += income(s, p.base) * dt;
}

// ---------- snapshots for guests ----------

export interface Snap {
  t: number;
  pl: [id: number, name: string, color: string, x: number, y: number, base: number, cash: number, carryBase: number, carryPed: number, stun: number, steals: number, face: number, bot: number, bonkIn: number, sell: number][];
  b: [owner: number, peds: number[], out: number, lockLeft: number, lockReadyIn: number][];
  pa: [uid: number, cid: number, x: number][];
  ev: GameEvent[];
}

export function snapshot(s: State): Snap {
  return {
    t: Math.round(s.t * 1000) / 1000,
    pl: s.players.map((p) => [p.id, p.name, p.color, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, p.base, Math.floor(p.cash), p.carry?.base ?? -1, p.carry?.ped ?? -1,
      Math.max(0, Math.round((p.stunUntil - s.t) * 10) / 10), p.steals, p.face, p.bot ? 1 : 0, Math.max(0, Math.round((p.bonkAt - s.t) * 10) / 10), p.sellArm && p.sellArm.until > s.t ? p.sellArm.ped : -1]),
    b: s.bases.map((b) => [b.owner, [...b.peds], b.out.reduce((m, o, i) => m | (o ? 1 << i : 0), 0),
      Math.max(0, Math.ceil(b.lockedUntil - s.t)), Math.max(0, Math.ceil(b.lockReadyAt - s.t))]),
    pa: s.parade.map((w) => [w.uid, w.cid, Math.round(w.x)]),
    ev: s.events,
  };
}

/** Rebuilds a State from a snapshot, close enough to draw it and work out the button label. */
export function fromSnap(n: Snap): State {
  const s = newState();
  s.t = n.t;
  s.players = n.pl.map(([id, name, color, x, y, base, cash, cb, cp, stun, steals, face, bot, bonkIn, sell]) => ({
    id, name, color, x, y, base, cash, carry: cb >= 0 ? { base: cb, ped: cp } : null, stunUntil: n.t + stun, bonkAt: n.t + bonkIn, steals, face,
    bot: !!bot, input: { mx: 0, my: 0, grab: 0, bonk: 0 }, seen: { grab: 0, bonk: 0 }, sellArm: sell >= 0 ? { ped: sell, until: n.t + 1 } : null,
  }));
  s.bases = n.b.map(([owner, peds, out, lockLeft, lockReady]) => ({
    owner, peds: [...peds], out: peds.map((_, i) => !!(out & (1 << i))), lockedUntil: n.t + lockLeft, lockReadyAt: n.t + lockReady,
  }));
  s.parade = n.pa.map(([uid, cid, x]) => ({ uid, cid, x }));
  return s;
}
