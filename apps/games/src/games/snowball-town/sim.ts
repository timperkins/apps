// Snowball Town: all the rules. No DOM, so scripts/snowball-check.ts can play whole rounds in Node.
//
// Every device runs its own copy of the town. You move your own snowball, so it never waits for the network, and the
// host moves the computer ones. Things that happen between snowballs go out as small messages (`out`) and come back in
// through `hear`: whoever does something sends it, and whoever it happens to decides what it costs.
// The clock `T` says everything else: which town it is, whether it's rolling, fighting or prizes, and where cars are.
import { personName } from '../../hub/people';
import {
  ARENA, BOTS, CYCLE, FIGHT, FILL, HALF, hurt, INTRO, KINDS, makeTown, manHp, manSize, mixSeed, place, ROLL, START, START_R, type Item,
} from './data';

export interface Ball {
  u: string; name: string; bot: boolean;
  /** Moved by this device. */
  mine: boolean;
  x: number; z: number; r: number; vx: number; vz: number;
  /** Which way it's looking. */
  dir: number;
  in: { x: number; z: number };
  dash: number; wait: number; shield: number;
  /** How many things are stuck to it. */
  stuff: number;
  hp: number; max: number; out: number; // out: when it was knocked out (0 = still in)
  throwWait: number; koBy: string;
  /** Computer players: what they're after. */
  ai: { t: number; x: number; z: number; side: number; skill: number; stuck: number; dodge: number; item: number; skip: number };
  /** Best size this round and how many snowballs it rolled over. */
  best: number; took: number; kos: number;
  /** Seconds since we last heard from them (only for snowballs on other devices). */
  quiet: number;
}
export interface Shot { id: string; u: string; k: number; item: number; x: number; z: number; y: number; vx: number; vz: number; t: number; secs: number; size: number; dmg: number; h: number }
export type Phase = 'roll' | 'fight' | 'over';

export type Ev =
  | { k: 'pick'; u: string; item: number } | { k: 'over'; a: string; v: string; x: number; z: number; r: number } | { k: 'bump'; u: string; x: number; z: number; hard: boolean }
  | { k: 'throw'; u: string } | { k: 'ow'; v: string; by: string; dmg: number; x: number; z: number } | { k: 'ko'; v: string; by: string } | { k: 'dash'; u: string }
  | { k: 'phase'; p: Phase; n: number } | { k: 'spawn'; u: string };
export type Out =
  | ['took', { u: string; ids: number[] }] | ['hit', { a: string; v: string }] | ['spill', { a: string; v: string; vol: number }]
  | ['thr', { id: string; u: string; k: number; item: number; x: number; z: number; y: number; vx: number; vz: number; secs: number; size: number; dmg: number; h: number }]
  | ['ow', { v: string; by: string; dmg: number; x: number; z: number; id?: string }] | ['bonk', { a: string; v: string; dmg: number; dx: number; dz: number }]
  | ['ko', { v: string; by: string; at: number }] | ['end', { n: number; rank: string[] }] | ['fresh', { n: number }]
  | ['sync', { n: number; T: number; list: [string, number[]][] }];
/** What one snowball tells the others about itself, 15 times a second. */
export type Tell = [u: string, x: number, z: number, r: number, dir: number, hp: number, out: number, shield: number, dash: number, stuff: number, best: number, took: number, kos: number, name: string];

/** Mods and power cards, for your own snowball only. */
export interface Boost { reach: number; speed: number; grab: number; grow: number; hp: number; dmg: number; quick: number; god: boolean }
export const PLAIN: Boost = { reach: 0, speed: 1, grab: 1, grow: 1, hp: 1, dmg: 1, quick: 1, god: false };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const near = (a: number, b: number) => { let d = (b - a) % 6.283185; if (d > Math.PI) d -= 6.283185; if (d < -Math.PI) d += 6.283185; return d; };
export const BIGGER = 1.12; // this much bigger rolls right over you
export const speedOf = (r: number) => 6.4 + 0.72 * Math.min(r, 12);

export class Sim {
  T = 0; n = 0; phase: Phase = 'roll';
  items: Item[] = []; balls = new Map<string, Ball>(); shots: Shot[] = [];
  events: Ev[] = []; out: Out[] = [];
  /** Runs the computer snowballs and the clock (true when you're alone, too). */
  host = true;
  /** Who won, best first. Filled in when the fight ends. */
  rank: string[] = [];
  boost: Boost = { ...PLAIN };
  /** Computer players are quicker and smarter. */
  tough = false;
  me: Ball | null = null;
  private spot = { x: 0, z: 0, rot: 0 };
  private shotN = 0; private quiet = 0; private endRank: string[] | null = null;
  /** Things that can be picked up, by map square, so a frame doesn't have to look at all thousand. */
  private grid = new Map<number, Item[]>(); private movers: Item[] = [];
  private rand: () => number;

  constructor(public base: number, public myId = 'me', rand: () => number = Math.random) { this.rand = rand; this.town(); }

  // ---------- rounds ----------
  static at(T: number): { n: number; t: number; phase: Phase } {
    const n = Math.floor(T / CYCLE), t = T - n * CYCLE;
    return { n, t, phase: t < ROLL ? 'roll' : t < ROLL + FIGHT ? 'fight' : 'over' };
  }
  get t() { return this.T - this.n * CYCLE; }
  /** Seconds left in this part of the round. */
  get left() { const t = this.t; return this.phase === 'roll' ? ROLL - t : this.phase === 'fight' ? ROLL + FIGHT - t : CYCLE - t; }
  /** The snowmen are getting up: nobody can move yet. */
  get intro() { return this.phase === 'fight' ? Math.max(0, INTRO - (this.t - ROLL)) : 0; }

  private town() {
    this.items = makeTown(mixSeed(this.base, this.n));
    this.grid.clear(); this.movers = [];
    for (const it of this.items) { if (it.path) this.movers.push(it); else { const c = this.cell(it.x, it.z); let l = this.grid.get(c); if (!l) this.grid.set(c, (l = [])); l.push(it); } }
    this.shots = []; this.rank = []; this.endRank = null;
  }
  private cell = (x: number, z: number) => (Math.floor(x / 8) + 64) * 256 + Math.floor(z / 8) + 64;

  /** Another room, or the host said so: a different set of towns. */
  rebase(base: number) { if (base === this.base) return; this.base = base; this.newRound(this.n); }

  private newRound(n: number) {
    this.n = n; this.town();
    for (const b of this.balls.values()) this.fresh(b, true);
  }

  private fresh(b: Ball, start: boolean) {
    const order = [...this.balls.keys()].sort(), s = START[Math.max(0, order.indexOf(b.u)) % START.length];
    const top = start ? 0 : Math.max(0, ...[...this.balls.values()].filter((o) => o !== b).map((o) => o.r));
    b.r = Math.max(START_R, top * 0.4); b.x = s.x; b.z = s.z;
    if (!start) this.safeSpot(b);
    Object.assign(b, { vx: 0, vz: 0, dash: 0, wait: 0, shield: 3, stuff: 0, hp: 1, max: 1, out: 0, throwWait: 0, koBy: '', best: b.r, took: 0, kos: 0 });
    b.ai.t = 0;
    if (this.phase !== 'roll') { b.out = b.mine ? this.T : 0; }
    this.events.push({ k: 'spawn', u: b.u });
  }
  /** Somewhere no big snowball is close to. */
  private safeSpot(b: Ball) {
    let best = -1;
    for (const s of START) {
      let d = 60; for (const o of this.balls.values()) if (o !== b && o.r > b.r) d = Math.min(d, Math.hypot(o.x - s.x, o.z - s.z) - o.r);
      d += this.rand() * 8; if (d > best) { best = d; b.x = s.x; b.z = s.z; }
    }
  }

  private make(u: string, name: string, bot: boolean, mine: boolean): Ball {
    const b: Ball = {
      u, name, bot, mine, x: 0, z: 0, r: START_R, vx: 0, vz: 0, dir: 0, in: { x: 0, z: 0 }, dash: 0, wait: 0, shield: 0, stuff: 0, hp: 1, max: 1, out: 0, throwWait: 0, koBy: '',
      ai: { t: 0, x: 0, z: 0, side: 1, skill: 0.62 + this.rand() * 0.3, stuck: 0, dodge: 0, item: -1, skip: -1 }, best: START_R, took: 0, kos: 0, quiet: 0,
    };
    this.balls.set(u, b);
    return b;
  }

  /** You come into the town. In the middle of a round you start a bit bigger, and in a fight you watch until the next one. */
  enter(name: string) {
    if (this.me) return;
    this.me = this.make(this.myId, name, false, true);
    const early = this.phase === 'roll' && this.t < 4;
    this.fresh(this.me, early);
  }
  leave() { this.balls.delete(this.myId); this.me = null; this.drop(this.myId); }
  private drop(u: string) { for (const it of this.items) if (it.o === u) it.o = '#'; }

  /** Starts the next town right now. */
  restart(n = this.n + 1) { this.T = n * CYCLE; this.sync(); }
  /** The clock may have moved into another round or part. */
  private sync() {
    const w = Sim.at(this.T);
    if (w.n !== this.n) { this.phase = w.phase; this.newRound(w.n); this.events.push({ k: 'phase', p: w.phase, n: w.n }); if (w.phase === 'fight') this.snowmen(); return; }
    if (w.phase === this.phase) return;
    this.phase = w.phase;
    if (w.phase === 'fight') this.snowmen();
    if (w.phase === 'over') this.finish();
    this.events.push({ k: 'phase', p: w.phase, n: w.n });
  }
  /** The host's clock. Small differences are eased away, big ones jumped over. */
  clock(T: number) {
    if (!Number.isFinite(T) || T < 0) return;
    const d = T - this.T;
    if (Math.abs(d) > 0.8) { this.T = T; this.sync(); } else this.T += d * 0.05;
  }

  private snowmen() {
    // clear the square for the ring
    for (const it of this.items) if (!it.o) { place(it, this.T, this.spot); if (it.path || Math.hypot(this.spot.x, this.spot.z) < ARENA + KINDS[it.k].c + 2) it.o = '#'; }
    const all = [...this.balls.values()].sort((a, b) => (a.u < b.u ? -1 : 1));
    all.forEach((b, i) => {
      b.max = Math.round(manHp(b.r) * (b === this.me ? this.boost.hp : 1));
      if (!b.mine) return;
      const a = (i / all.length) * 6.283185;
      b.x = Math.sin(a) * ARENA * 0.68; b.z = Math.cos(a) * ARENA * 0.68; b.dir = a + Math.PI;
      Object.assign(b, { vx: 0, vz: 0, dash: 0, wait: 0, shield: 0, hp: b.max, out: 0, throwWait: 0.4 + this.rand() * 0.5 });
    });
  }
  standings(): Ball[] {
    return [...this.balls.values()].sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || (a.out ? b.out - a.out : b.hp / b.max - a.hp / a.max) || b.r - a.r);
  }
  private finish() {
    this.rank = this.endRank ?? this.standings().map((b) => b.u); this.shots = [];
    if (this.host && !this.endRank) this.out.push(['end', { n: this.n, rank: this.rank }]);
  }

  // ---------- computer snowballs ----------
  private bots() {
    let people = 0; const bots: Ball[] = [];
    for (const b of this.balls.values()) if (b.bot) bots.push(b); else people++;
    const want = Math.max(0, FILL - people);
    if (bots.length < want && this.phase === 'roll') {
      for (let i = 0; i < BOTS; i++) if (!this.balls.has(`b${i}`)) { this.fresh(this.make(`b${i}`, personName([...this.balls.values()].map((b) => b.name)), true, true), this.t < 4); break; }
    } else if (bots.length > want && this.phase === 'roll') {
      const b = bots.sort((x, y) => x.r - y.r)[0]; this.balls.delete(b.u); this.drop(b.u);
    }
  }

  private think(b: Ball, dt: number) {
    const a = b.ai; a.t -= dt; a.dodge -= dt;
    if (this.phase === 'fight') { this.thinkFight(b); return; }
    if (a.stuck > 0.35) { a.stuck = -0.8; a.side = this.rand() < 0.5 ? -1 : 1; a.skip = a.item; a.t = 0; }
    let flee: Ball | null = null, prey: Ball | null = null, fd = 1e9, pd = 1e9;
    for (const o of this.balls.values()) {
      if (o === b) continue;
      const d = Math.hypot(o.x - b.x, o.z - b.z) - o.r - b.r;
      if (o.r > b.r * BIGGER && b.shield < 0.5 && d < 5 + o.r * 1.4 && d < fd) { flee = o; fd = d; }
      // they go easy on people: a computer snowball only chases one that comes close
      if (b.r > o.r * BIGGER * 1.05 && o.shield <= 0 && d < (o.bot ? 14 : this.tough ? 18 : 6) + b.r && d < pd) { prey = o; pd = d; }
    }
    if (flee) {
      const d = Math.hypot(b.x - flee.x, b.z - flee.z) || 1; let x = (b.x - flee.x) / d, z = (b.z - flee.z) / d;
      if (Math.abs(b.x + x * 10) > HALF) x = -x * 0.3, z = Math.sign(z || 1); if (Math.abs(b.z + z * 10) > HALF) z = -z * 0.3, x = Math.sign(x || 1);
      b.in.x = x; b.in.z = z; if (fd < 3 && this.rand() < dt * 3 * a.skill) this.dash(b);
      a.t = Math.min(a.t, 0.3);
    } else if (prey && b.r > 0.9) {
      b.in.x = prey.x - b.x; b.in.z = prey.z - b.z; if (pd < 5 && this.rand() < dt * a.skill * 1.5) this.dash(b); a.t = Math.min(a.t, 0.3);
    } else {
      if (a.t <= 0) {
        a.t = 0.55 + this.rand() * 0.6;
        let best = -1;
        for (const it of this.items) {
          const k = KINDS[it.k];
          if (it.o || k.need > b.r || it.i === a.skip) continue;
          place(it, this.T, this.spot);
          const d = Math.hypot(this.spot.x - b.x, this.spot.z - b.z), s = Math.min(k.vol, b.r ** 3 * 0.4) / (d + 3 + b.r) * (0.6 + this.rand() * 0.8);
          if (s > best) { best = s; a.x = this.spot.x; a.z = this.spot.z; a.item = it.i; }
        }
        if (best < 0) { a.x = (this.rand() - 0.5) * 140; a.z = (this.rand() - 0.5) * 140; a.t = 3; }
      }
      b.in.x = a.x - b.x; b.in.z = a.z - b.z;
      if (Math.hypot(b.in.x, b.in.z) < 0.4) a.t = 0;
    }
    if (a.stuck < 0) { a.stuck += dt; const x = b.in.x; b.in.x = -b.in.z * a.side; b.in.z = x * a.side; }
    const l = Math.hypot(b.in.x, b.in.z) || 1, pace = this.tough ? 1 : 0.72 + a.skill * 0.2;
    b.in.x = (b.in.x / l) * pace; b.in.z = (b.in.z / l) * pace;
  }

  private thinkFight(b: Ball) {
    const a = b.ai, foe = this.foe(b);
    if (!foe) { b.in.x = b.in.z = 0; return; }
    const dx = foe.x - b.x, dz = foe.z - b.z, d = Math.hypot(dx, dz) || 1;
    if (a.t <= 0) { a.t = 0.7 + this.rand(); a.side = this.rand() < 0.5 ? -1 : 1; }
    const go = d > 24 ? 0.8 : d < 12 ? -0.6 : 0.1;
    b.in.x = (dx / d) * go - (dz / d) * a.side * 0.6; b.in.z = (dz / d) * go + (dx / d) * a.side * 0.6;
    const c = Math.hypot(b.x, b.z); if (c > ARENA * 0.85) { b.in.x -= (b.x / c) * 0.8; b.in.z -= (b.z / c) * 0.8; }
    if (a.dodge <= 0) for (const s of this.shots) {
      if (s.u === b.u || Math.hypot(s.x - b.x, s.z - b.z) > 13) continue;
      a.dodge = 1.4; if (this.rand() < (this.tough ? 0.7 : 0.3)) this.dash(b); break;
    }
    if (this.rand() < (this.tough ? 0.06 : 0.028)) this.throwAt(b, (this.tough ? 1.5 : 4.5) * (1.3 - a.skill));
  }

  /** Who a snowman throws at: the closest one, but mostly the way it's looking. */
  foe(b: Ball): Ball | null {
    let best: Ball | null = null, bs = 1e9;
    for (const o of this.balls.values()) {
      if (o === b || o.out) continue;
      const d = Math.hypot(o.x - b.x, o.z - b.z), off = Math.abs(near(b.dir, Math.atan2(o.x - b.x, o.z - b.z)));
      const s = d * (1 + off * 0.45); if (s < bs) { bs = s; best = o; }
    }
    return best;
  }

  // ---------- things you do ----------
  dash(b: Ball): boolean {
    if (b.wait > 0 || b.out || this.phase === 'over' || this.intro) return false;
    const l = Math.hypot(b.in.x, b.in.z);
    if (l > 0.1) { b.vx = b.in.x / l; b.vz = b.in.z / l; } else { b.vx = Math.sin(b.dir); b.vz = Math.cos(b.dir); }
    const v = speedOf(b.r) * 2.3; b.vx *= v; b.vz *= v;
    b.dash = 0.42; b.wait = this.phase === 'fight' ? 2.2 : 4;
    this.events.push({ k: 'dash', u: b.u });
    return true;
  }

  throwAt(b: Ball, wobble = 0): boolean {
    if (this.phase !== 'fight' || this.intro || b.out || b.throwWait > 0) return false;
    const foe = this.foe(b); if (!foe) return false;
    const mine = b === this.me ? this.boost : PLAIN;
    b.throwWait = (b.bot ? 0.9 : 0.62) / mine.quick;
    // one of your own things, the bigger the better; when they're all gone it's plain snow
    let it: Item | null = null;
    if (b.stuff > 0) { let c = 0, best = -1; for (const o of this.items) if (o.o === b.u) { const s = KINDS[o.k].vol ** 0.5 * (0.3 + this.rand()); c++; if (s > best) { best = s; it = o; } } b.stuff = c; }
    const R = manSize(b.r), k = it ? it.k : -1;
    let tx = foe.x + foe.vx * 0.25 + (this.rand() - 0.5) * wobble * 2, tz = foe.z + foe.vz * 0.25 + (this.rand() - 0.5) * wobble * 2;
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz) || 1, v = 33, sx = b.x + (dx / d) * R, sz = b.z + (dz / d) * R;
    b.dir = Math.atan2(dx, dz);
    const secs = Math.max(0.25, (d + 5) / v), h = 1.5 + d * 0.1;
    const m = { id: `${b.u}-${++this.shotN}`, u: b.u, k, item: it ? it.i : -1, x: sx, z: sz, y: R * 2.1, vx: (dx / d) * v, vz: (dz / d) * v, secs, size: it ? 0.6 + Math.cbrt(KINDS[k].vol) * 0.55 : 0.8, dmg: hurt(k) * mine.dmg, h };
    this.out.push(['thr', m]); this.fly(m);
    return true;
  }
  private fly(m: Extract<Out, ['thr', unknown]>[1]) {
    if (m.item >= 0 && this.items[m.item]) this.items[m.item].o = '#';
    this.shots.push({ ...m, t: 0 }); this.events.push({ k: 'throw', u: m.u });
    if (this.shots.length > 60) this.shots.shift();
  }

  // ---------- what the others say ----------
  hear([k, d]: Out) {
    if (!d || typeof d !== 'object') return;
    if (k === 'took') { if (Array.isArray(d.ids)) for (const i of d.ids) this.take(this.items[i], d.u); }
    if (k === 'hit') { const v = this.balls.get(d.v); if (v?.mine) this.rolledOver(v, d.a); }
    if (k === 'spill') this.spill(d.a, d.v, Number(d.vol) || 0);
    if (k === 'thr' && [d.x, d.z, d.vx, d.vz, d.secs].every(Number.isFinite)) this.fly(d);
    if (k === 'ow') { this.shots = this.shots.filter((s) => s.id !== d.id); this.events.push({ k: 'ow', v: d.v, by: d.by, dmg: d.dmg, x: d.x, z: d.z }); }
    if (k === 'bonk') { const v = this.balls.get(d.v); if (v?.mine) this.bonked(v, d.a, d.dmg, d.dx, d.dz); }
    if (k === 'ko') this.knocked(d.v, d.by, d.at);
    if (k === 'end' && d.n === this.n && Array.isArray(d.rank)) { this.endRank = d.rank; if (this.phase !== 'over') { this.T = this.n * CYCLE + ROLL + FIGHT; this.sync(); } else this.rank = d.rank; }
    if (k === 'fresh' && d.n > this.n && d.n <= this.n + 3) this.restart(d.n);
    if (k === 'sync') {
      this.clock(d.T);
      if (d.n === this.n && Array.isArray(d.list)) for (const [u, ids] of d.list) for (const i of ids) { const it = this.items[i]; if (it && u !== this.myId) it.o = u; }
    }
  }
  /** Everything a newcomer needs to know about the town. */
  news(): Out {
    const by = new Map<string, number[]>();
    for (const it of this.items) if (it.o) { let l = by.get(it.o); if (!l) by.set(it.o, (l = [])); l.push(it.i); }
    return ['sync', { n: this.n, T: this.T, list: [...by] }];
  }
  tell(b: Ball): Tell {
    const f = (v: number) => Math.round(v * 100) / 100;
    return [b.u, f(b.x), f(b.z), f(b.r), f(b.dir), Math.round(b.hp), f(b.out), b.shield > 0 ? 1 : 0, b.dash > 0 ? 1 : 0, b.stuff, f(b.best), b.took, b.kos, b.name];
  }
  /** Someone else's snowball, as they said it is. */
  told(w: Tell, bot: boolean, dt: number) {
    if (![w[1], w[2], w[3]].every(Number.isFinite) || w[0] === this.myId) return;
    let b = this.balls.get(w[0]);
    if (!b) { b = this.make(w[0], String(w[13]).slice(0, 14), bot, false); b.x = w[1]; b.z = w[2]; if (this.phase === 'fight') b.max = manHp(w[3]); this.events.push({ k: 'spawn', u: b.u }); }
    b.mine = false; b.bot = bot; b.name = String(w[13]).slice(0, 14);
    if (dt > 0) { const k = Math.min(1, dt * 10); b.vx += ((w[1] - b.x) / dt - b.vx) * k; b.vz += ((w[2] - b.z) / dt - b.vz) * k; if (Math.hypot(b.vx, b.vz) > 80) b.vx = b.vz = 0; }
    b.x = clamp(w[1], -HALF, HALF); b.z = clamp(w[2], -HALF, HALF); b.r = clamp(w[3], 0.3, 20); b.dir = w[4]; b.hp = w[5];
    if (!w[6] || !b.out) b.out = w[6];
    b.shield = w[7]; b.dash = w[8]; b.stuff = w[9]; b.best = w[10]; b.took = w[11]; b.kos = w[12];
    if (this.phase === 'fight') b.max = Math.max(b.max, b.hp);
  }
  /** Takes away everybody who hasn't been heard from for a while. `ids` are the ones heard from just now. */
  keep(ids: Set<string>, dt: number) {
    for (const [u, b] of this.balls) {
      b.quiet = b.mine || ids.has(u) || this.phase === 'over' ? 0 : b.quiet + dt;
      if (b.quiet > 2.5) { this.balls.delete(u); this.drop(u); }
    }
  }

  // ---------- what happens between things ----------
  private take(it: Item | undefined, u: string) { if (it && it.o !== '#' && it.o !== u) { it.o = u; this.events.push({ k: 'pick', u, item: it.i }); } }
  /** Little ones grow faster than the biggest, so being rolled over is never the end. */
  private grow(b: Ball, vol: number) {
    let top = b.r; for (const o of this.balls.values()) if (o.r > top) top = o.r;
    vol *= 1 + Math.min(1.5, (top / b.r - 1) * 0.6);
    b.r = Math.cbrt(b.r ** 3 + vol * (b === this.me ? this.boost.grow : 1)); b.best = Math.max(b.best, b.r);
  }

  private rolledOver(v: Ball, a: string) {
    if (v.shield > 0 || this.phase !== 'roll' || (v === this.me && this.boost.god)) return;
    const by = this.balls.get(a), top = Math.max(...[...this.balls.values()].map((b) => b.r)), left = Math.min(v.r, Math.max(START_R, v.r * 0.45, top * 0.32));
    const vol = Math.max(0, v.r ** 3 - left ** 3);
    v.r = left; v.stuff = 0; v.shield = 4; v.dash = 0; v.wait = 0;
    // it pops out the other way with a head start
    const dx = v.x - (by?.x ?? 0), dz = v.z - (by?.z ?? 0), d = Math.hypot(dx, dz) || 1, s = speedOf(by?.r ?? v.r) * 2.4;
    v.vx = (dx / d) * s; v.vz = (dz / d) * s; v.dash = 0.5; v.ai.t = 0;
    this.out.push(['spill', { a, v: v.u, vol }]); this.spill(a, v.u, vol);
  }
  private spill(a: string, v: string, vol: number) {
    const A = this.balls.get(a), V = this.balls.get(v);
    for (const it of this.items) if (it.o === v) it.o = a;
    if (A?.mine) { A.r = Math.cbrt(A.r ** 3 + clamp(vol, 0, 3000) * 0.7); A.best = Math.max(A.best, A.r); A.took++; A.stuff = this.items.reduce((n, it) => n + (it.o === a ? 1 : 0), 0); }
    this.events.push({ k: 'over', a, v, x: V?.x ?? 0, z: V?.z ?? 0, r: A?.r ?? 1 });
  }

  private wound(v: Ball, by: string, dmg: number, x: number, z: number, id?: string) {
    if (v.out || this.phase !== 'fight') return;
    if (v === this.me && this.boost.god) dmg = 0;
    v.hp = Math.max(0, v.hp - dmg);
    this.out.push(['ow', { v: v.u, by, dmg, x, z, id }]); this.events.push({ k: 'ow', v: v.u, by, dmg, x, z });
    if (v.hp <= 0) { this.out.push(['ko', { v: v.u, by, at: this.T }]); this.knocked(v.u, by, this.T); }
  }
  private knocked(v: string, by: string, at: number) {
    const V = this.balls.get(v), A = this.balls.get(by);
    if (V) { V.out = at || this.T; V.hp = 0; V.koBy = by; V.stuff = 0; }
    if (A?.mine) A.kos++;
    this.drop(v); this.events.push({ k: 'ko', v, by });
  }
  private bonked(v: Ball, a: string, dmg: number, dx: number, dz: number) {
    v.vx = dx * 30; v.vz = dz * 30; v.dash = 0.3;
    this.wound(v, a, clamp(dmg, 0, 40), v.x - dx * manSize(v.r), v.z - dz * manSize(v.r));
  }

  // ---------- every step ----------
  step(dt: number) {
    this.T += dt; this.sync();
    if (this.host) this.bots();
    const fight = this.phase === 'fight';
    for (const b of this.balls.values()) { if (b.bot) b.mine = this.host; if (b.mine) { if (b.bot) this.think(b, dt); this.move(b, dt); } }
    if (this.phase === 'roll') for (const b of this.balls.values()) if (b.mine) this.gather(b, dt);
    this.touch();
    if (fight) this.fly1(dt);
    if (fight && this.host && !this.intro) {
      let up = 0; for (const b of this.balls.values()) if (!b.out) up++;
      this.quiet = up <= 1 ? this.quiet + dt : 0;
      if (this.quiet > 1.6) { this.quiet = 0; this.T = this.n * CYCLE + ROLL + FIGHT; this.sync(); }
    }
  }

  private move(b: Ball, dt: number) {
    b.dash -= dt; b.wait -= dt; b.shield = Math.max(0, b.shield - dt); b.throwWait -= dt;
    const still = this.phase === 'over' || this.intro > 0 || b.out > 0, l = Math.max(1, Math.hypot(b.in.x, b.in.z));
    const v = still ? 0 : (this.phase === 'fight' ? 12 : speedOf(b.r)) * (b === this.me ? this.boost.speed : 1), k = 1 - Math.exp(-dt * (b.dash > 0 ? 1.2 : 5.5));
    b.vx += ((b.in.x / l) * v - b.vx) * k; b.vz += ((b.in.z / l) * v - b.vz) * k;
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (Math.hypot(b.vx, b.vz) > 0.6 && b.throwWait < 0.35) b.dir += near(b.dir, Math.atan2(b.vx, b.vz)) * Math.min(1, dt * 10);
    if (this.phase === 'roll') { const m = HALF - b.r * 0.6; b.x = clamp(b.x, -m, m); b.z = clamp(b.z, -m, m); }
    else { const c = Math.hypot(b.x, b.z), m = ARENA - 1.5; if (c > m) { b.x *= m / c; b.z *= m / c; } }
  }

  /** Rolls over things: small ones stick, big ones stop you. */
  private gather(b: Ball, dt: number) {
    const mine = b === this.me ? this.boost : PLAIN, v = Math.hypot(b.vx, b.vz);
    if (v > 1 && b.r < 1.6) this.grow(b, dt * 0.012 * b.r); // fresh snow
    const got: number[] = [], reach = b.r + 6.5 + mine.reach;
    let hit = false;
    const test = (it: Item) => {
      if (it.o) return;
      const k = KINDS[it.k]; place(it, this.T, this.spot);
      const dx = b.x - this.spot.x, dz = b.z - this.spot.z, d = Math.hypot(dx, dz);
      if (k.need <= b.r * mine.grab) {
        if (d < b.r + k.c * 0.7 + mine.reach) { this.take(it, b.u); got.push(it.i); b.stuff++; this.grow(b, k.vol); }
      } else if (d < b.r * 0.85 + k.c) {
        const p = b.r * 0.85 + k.c, nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0, into = b.vx * nx + b.vz * nz;
        b.x = this.spot.x + nx * p; b.z = this.spot.z + nz * p;
        if (into < 0) { const back = into < -7 ? 1.45 : 1; b.vx -= into * nx * back; b.vz -= into * nz * back; if (into < -4) this.events.push({ k: 'bump', u: b.u, x: this.spot.x + nx * k.c, z: this.spot.z + nz * k.c, hard: into < -9 }); }
        if (it.path?.kind === 'loop') { b.vx += nx * 6; b.vz += nz * 6; }
        hit = true;
      }
    };
    const n = Math.ceil(reach / 8), cx = Math.floor(b.x / 8), cz = Math.floor(b.z / 8);
    for (let x = cx - n; x <= cx + n; x++) for (let z = cz - n; z <= cz + n; z++) { const l = this.grid.get((x + 64) * 256 + z + 64); if (l) for (const it of l) test(it); }
    for (const it of this.movers) test(it);
    if (b.bot && b.ai.stuck >= 0) b.ai.stuck = hit ? b.ai.stuck + dt : Math.max(0, b.ai.stuck - dt);
    if (got.length) this.out.push(['took', { u: b.u, ids: got }]);
  }

  private hitAt = new Map<string, number>();
  private touch() {
    const all = [...this.balls.values()], fight = this.phase === 'fight';
    if (this.phase === 'over') return;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.out || b.out || (!a.mine && !b.mine)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, R = fight ? (manSize(a.r) + manSize(b.r)) * 0.8 : (a.r + b.r) * 0.92;
      if (d > R) continue;
      const nx = dx / d, nz = dz / d, key = a.u + b.u, ready = this.T - (this.hitAt.get(key) ?? -9) > 0.5 || this.T < (this.hitAt.get(key) ?? 0);
      if (!fight) {
        const big = a.r > b.r * BIGGER ? a : b.r > a.r * BIGGER ? b : null;
        if (big) {
          const small = big === a ? b : a;
          if (big.mine && small.shield <= 0 && ready) { this.hitAt.set(key, this.T); if (small.mine) this.rolledOver(small, big.u); else this.out.push(['hit', { a: big.u, v: small.u }]); }
          continue; // a protected little one slips right past
        }
      }
      // about the same size: they bounce apart
      const push = (R - d) * (a.mine && b.mine ? 0.5 : 1);
      if (a.mine) { a.x -= nx * push; a.z -= nz * push; } if (b.mine) { b.x += nx * push; b.z += nz * push; }
      if (!ready) continue;
      this.hitAt.set(key, this.T);
      this.events.push({ k: 'bump', u: a.mine ? a.u : b.u, x: a.x + nx * a.r, z: a.z + nz * a.r, hard: true });
      if (fight) for (const [me, you, s] of [[a, b, 1], [b, a, -1]] as const) {
        if (!me.mine || me.dash <= 0 || this.intro) continue;
        const dmg = (9 + manSize(me.r) * 1.2) * (me === this.me ? this.boost.dmg : 1);
        me.dash = 0; me.vx *= -0.3; me.vz *= -0.3;
        if (you.mine) this.bonked(you, me.u, dmg, nx * s, nz * s); else this.out.push(['bonk', { a: me.u, v: you.u, dmg, dx: nx * s, dz: nz * s }]);
      } else { if (a.mine) { a.vx -= nx * 11; a.vz -= nz * 11; } if (b.mine) { b.vx += nx * 11; b.vz += nz * 11; } }
    }
  }

  private fly1(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt;
      let gone = s.t > s.secs + 0.15;
      for (const b of this.balls.values()) {
        if (b.u === s.u || b.out || Math.hypot(b.x - s.x, b.z - s.z) > manSize(b.r) * 0.85 + s.size * 0.5) continue;
        // whoever is hit counts it on their own device; for everyone else it's just gone
        gone = true;
        if (b.mine) { const f = b.dash > 0 ? 0.35 : 1; this.wound(b, s.u, clamp(s.dmg, 0, 60) * f, s.x, s.z, s.id); if (!b.out) { b.vx += s.vx * 0.12; b.vz += s.vz * 0.12; } }
        break;
      }
      if (gone) this.shots.splice(i, 1);
    }
  }
  /** How high a thrown thing is right now. */
  static height(s: Shot) { const f = Math.min(1, s.t / s.secs); return s.y * (1 - f) + 1.2 * f + Math.sin(f * Math.PI) * s.h; }
}
