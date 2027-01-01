// Eight Crowns' rules. No DOM here: the host's game is the real one and friends get snapshots (like Zombie
// Invasion). The host walks through the story's steps (story.ts): find crown shards, peace seasons (gather and build),
// war seasons (keep the Crown Altar safe from the Hollow King's waves), feast nights (party games), council votes,
// the march north and the Hollow King himself.
import {
  ALTAR, BK, BUILDINGS, CAMP_R, HEIRS, KEEP, KEEP_Y, MAX_PLAYERS, NODES, NODE_INFO, PLOTS, PLOT_R, SHARDS, TOWN_R,
  blocked, heightAt, nextPoint, type Body, type Res,
} from './world';
import { armorBlock, armorMul, charmMul, LEG, LEGENDS, MAX_POWER, rollGear, weaponMul, type Gear, type Rarity } from './loot';
import { GROW, LANES, OMENS, ORD, ORDERS, POWERS, omenAt, orderCost, power, tier, upCost } from './kingdom';
import { CHOICE, DECREES, ENDING_STEP, STEPS, loopWar, stepAt, type Line, type StepKind } from './story';

export { MAX_PLAYERS };

// ---------- enemies and allies ----------
export const EK = { thornling: 0, archer: 1, golem: 2, knight: 3, king: 4, ram: 5, drummer: 6, wraith: 7, witch: 8, colossus: 9, soldier: 10, wolf: 11, ballista: 12, guest: 20 } as const;
export interface Def { name: string; hp: number; speed: number; dmg: number; cd: number; reach: number; r: number; xp: number; gold: number; ranged?: boolean; ally?: boolean }
export const DEFS: Record<number, Def> = {
  [EK.thornling]: { name: 'Thornling', hp: 45, speed: 3.7, dmg: 9, cd: 0.9, reach: 1.5, r: 0.45, xp: 10, gold: 2 },
  [EK.archer]: { name: 'Thorn Archer', hp: 55, speed: 3.0, dmg: 10, cd: 1.9, reach: 22, r: 0.45, xp: 14, gold: 3, ranged: true },
  [EK.golem]: { name: 'Iron Golem', hp: 650, speed: 2.0, dmg: 38, cd: 1.9, reach: 3.0, r: 1.3, xp: 60, gold: 15 },
  [EK.knight]: { name: 'The Thorn Knight', hp: 2600, speed: 2.9, dmg: 32, cd: 1.3, reach: 3.0, r: 0.8, xp: 250, gold: 60 },
  [EK.king]: { name: 'The Hollow King', hp: 9000, speed: 2.7, dmg: 42, cd: 1.6, reach: 3.6, r: 1.0, xp: 1200, gold: 300 },
  [EK.ram]: { name: 'Battering Ram', hp: 620, speed: 1.9, dmg: 70, cd: 1.8, reach: 2.4, r: 1.2, xp: 50, gold: 14 },
  [EK.drummer]: { name: 'War Drummer', hp: 150, speed: 2.8, dmg: 6, cd: 1.6, reach: 1.7, r: 0.5, xp: 35, gold: 9 },
  [EK.wraith]: { name: 'Fog Wraith', hp: 80, speed: 4.6, dmg: 15, cd: 1.1, reach: 1.7, r: 0.45, xp: 24, gold: 5 },
  [EK.witch]: { name: 'The Briar Witch', hp: 2300, speed: 2.6, dmg: 20, cd: 1.5, reach: 17, r: 0.7, xp: 280, gold: 70, ranged: true },
  [EK.colossus]: { name: 'The Iron Colossus', hp: 4200, speed: 1.6, dmg: 55, cd: 2.4, reach: 3.8, r: 1.9, xp: 340, gold: 90 },
  [EK.soldier]: { name: 'Soldier', hp: 140, speed: 4.3, dmg: 13, cd: 0.9, reach: 2.2, r: 0.4, xp: 0, gold: 0, ally: true },
  [EK.wolf]: { name: 'Wolf', hp: 130, speed: 7.5, dmg: 17, cd: 0.7, reach: 1.9, r: 0.5, xp: 0, gold: 0, ally: true },
  [EK.ballista]: { name: 'Ballista', hp: 220, speed: 0, dmg: 34, cd: 0.9, reach: 32, r: 0.9, xp: 0, gold: 0, ranged: true, ally: true },
  [EK.guest]: { name: 'Villager', hp: 1, speed: 4.4, dmg: 0, cd: 1.6, reach: 1.6, r: 0.4, xp: 0, gold: 0, ally: true },
};
/** Big things: knockback barely moves them, and shots hit them higher up. */
export const TALL = new Set<number>([EK.golem, EK.colossus]);
export const WARLORDS: number[] = [EK.knight, EK.witch, EK.colossus];
const HEAVY = new Set<number>([EK.golem, EK.king, EK.knight, EK.ram, EK.witch, EK.colossus]);
const GUESTS = ['Baker Tom', 'Old Wynn', 'Little Bea'];

// ---------- projectiles ----------
export const PK = { frost: 0, arrow: 1, note: 2, light: 3, enemyArrow: 4, thorn: 5, bolt: 6, tower: 7, ice: 8, ball: 9, gold: 10 } as const;
const PROJ_KINDS: Record<string, number> = { bolt: PK.frost, arrow: PK.arrow, note: PK.note };

// ---------- messages ----------
export type Sub = '' | 'prep' | 'wave' | 'rest' | 'lost' | 'won' | 'ready' | 'play' | 'done' | 'vote' | 'result' | 'fight' | 'reveal' | 'choice';
export interface Save { lvl: number; xp: number; gear?: number[]; fx?: number[] }
export type ToHost =
  | { t: 'hi'; name: string; heir: number; save?: Save }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; fly: number }
  | { t: 'atk'; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'sp'; dx: number; dz: number; tx: number; ty: number; tz: number }
  | { t: 'use' }
  | { t: 'build'; plot: number; kind: number }
  | { t: 'vote'; opt: number }
  | { t: 'heir'; heir: number }
  | { t: 'skip' }
  | { t: 'bell' }
  | { t: 'roll' }
  | { t: 'gear'; w: number; a: number; c: number; fx?: number[] }
  | { t: 'up'; plot: number; crest: number }
  | { t: 'order'; i: number }
  | { t: 'crown'; tx: number; tz: number };
export interface KState {
  step: number; sub: Sub; endAt: number; prog: number; need: number;
  wood: number; stone: number; gold: number; plots: number[]; shards: number; camps: number;
  altar: number; altarMax: number; wave: number; waves: number; decrees: number[]; ending: '' | 'heal' | 'defeat';
  griffins: boolean; down: number[]; vote: { q: string; a: [string, string]; b: [string, string]; n: [number, number]; mine?: number } | null;
  scores: [string, number][]; boss: number; free: number[];
  /** Each plot's building level (0 to 3, see kingdom.ts), and the plots whose building is broken right now. */
  lv: number[]; broken: number[];
  /** Wars: the orders on offer, the ones that are active, what the scouts see coming (kind, how many, ...) and from which gate. */
  orders: number[]; act: number[]; next: number[]; lane: number; omen: number; off: number;
}
export type ToFriend =
  | { t: 'welcome'; id: number; heir: number }
  | { t: 'full' }
  | { t: 'k'; k: KState }
  | { t: 'roster'; ps: [number, string, number, number][] }
  /** Snapshot. ps: id, heir, x, y, z, yaw, pitch, hp, max, swing, dead, fly, special, buffed (x100 for positions and
   *  angles). es: id, kind, x, y, z, yaw, hp %, attacks, frozen. pr: kind, x, y, z, yaw, pitch. it: id, kind, x, z. */
  | { t: 's'; time: number; ps: number[]; es: number[]; pr: number[]; it: number[] }
  | { t: 'me'; lvl: number; xp: number; kills: number; heir: number }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'dash'; dx: number; dz: number; secs: number; speed: number }
  | { t: 'kb'; vx: number; vz: number }
  | { t: 'fx'; k: string; x: number; y: number; z: number; r?: number; c?: number; n?: number }
  | { t: 'msg'; text: string }
  | { t: 'say'; lines: Line[]; chapter: string; title: string }
  | { t: 'cut'; id: 'intro' | 'reveal' | 'defeat' | 'heal' }
  | { t: 'feast'; winner: string; score: number }
  | { t: 'loot'; g: Gear };
export const PS = 15, ES = 9, PR = 6, IT = 4;

// ---------- what gets saved (the host's kingdom) ----------
export interface Kingdom { step: number; wood: number; stone: number; gold: number; plots: number[]; shards: number; decrees: number[]; ending: '' | 'heal' | 'defeat'; lv?: number[] }
export const newKingdom = (): Kingdom => ({ step: 0, wood: 0, stone: 0, gold: 20, plots: PLOTS.map(() => -1), shards: 0, decrees: [], ending: '', lv: PLOTS.map(() => 0) });
export function cleanKingdom(x: unknown): Kingdom {
  const k = newKingdom();
  if (!x || typeof x !== 'object') return k;
  const o = x as Partial<Kingdom>;
  const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  k.step = n(o.step, 9999); k.wood = n(o.wood, 1e7); k.stone = n(o.stone, 1e7); k.gold = n(o.gold, 1e7);
  k.shards = n(o.shards, 255);
  if (Array.isArray(o.plots)) k.plots = PLOTS.map((_, i) => { const v = Math.floor(Number(o.plots![i])); return v >= 0 && v < BUILDINGS.length ? v : -1; });
  if (Array.isArray(o.lv)) k.lv = PLOTS.map((_, i) => (k.plots[i] >= 0 ? n(o.lv![i], 3) : 0));
  if (Array.isArray(o.decrees)) k.decrees = o.decrees.slice(0, DECREES.length).map((v) => (v ? 1 : 0));
  k.ending = o.ending === 'heal' || o.ending === 'defeat' ? o.ending : '';
  return k;
}

// ---------- levels ----------
export const MAX_LVL = 30;
export const xpNeed = (lvl: number) => 80 + lvl * 60;
export const popcount = (n: number) => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };

export interface P {
  id: number; name: string; heir: number;
  x: number; y: number; z: number; yaw: number; pitch: number; fly: number;
  hp: number; dead: number; swing: number; sp: number; cd: number; spCd: number; buff: number; lastHurt: number; useCd: number;
  lvl: number; xp: number; kills: number;
  roll: number; gw: number; ga: number; gc: number;
  /** Legendary effects worn, how full the Crown Power is, and little timers for them. */
  fx: number[]; crown: number; hits: number; phoenix: number; safe: number;
}
interface E {
  id: number; kind: number; x: number; y: number; z: number; yaw: number; hp: number; max: number; body: Body;
  cd: number; atk: number; tgt: number; tgtAt: number; frozen: number; until: number; owner: number;
  group: 'war' | 'camp' | 'wild' | 'road' | 'boss' | 'ally' | 'guest'; camp: number; hx: number; hz: number; kbx: number; kbz: number;
  special: number; summoned: number; burn: number; burnBy: number; burnDmg: number; burnNext: number; speedMul: number;
}
interface Proj { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; team: number; owner: number; dmg: number; splash: number; freeze: number; hit: Set<number> }
interface Zone { x: number; z: number; r: number; dmg: number; next: number; until: number; owner: number; every: number; warnAt?: number; freeze?: number; follow?: number }
interface Item { id: number; kind: number; x: number; z: number; until: number }

const RESPAWN = 6;
const spawnPoint = (i: number): [number, number] => { const a = i * 2.4; return [ALTAR.x + Math.cos(a) * 6, ALTAR.z + 7 + Math.sin(a) * 2]; };
export const RING = { x: 0, z: 11, r: 3.6 };
/** First to this many points wins a feast game (no clock). */
export const FEAST_WIN = { catch: 15, hill: 30 };

export class Host {
  players = new Map<number, P>();
  ents = new Map<number, E>();
  k: Kingdom;
  sub: Sub = '';
  endAt = 0;
  prog = 0;
  wave = 0;
  altar = 0;
  altarMax = 3000;
  out: { to: number; m: ToFriend }[] = [];
  private projs: Proj[] = [];
  private zones: Zone[] = [];
  private items: Item[] = [];
  private queue: number[] = [];
  private spawnNext = 0;
  private nextId = 0;
  private nextE = 1;
  private nextItem = 1;
  private start = performance.now();
  /** A present for the kingdom, bought with O-coins. */
  gift() { this.k.gold += 150; this.k.wood += 100; this.k.stone += 100; this.kDirty = true; }
  private kDirty = true;
  private lastK = -10;
  private rosterDirty = false;
  private dirtyMe = new Set<number>();
  private down = new Map<number, number>(); // node id -> time it grows back
  private nodeHits = new Map<number, number>();
  private campUp = new Set<number>(); // shard camps that have spawned
  private campClear = 0; // bitmask: camps beaten
  private builtThisSeason = 0;
  private incomeAt = 5;
  private towerCd = new Map<number, number>();
  private soldierAt = new Map<string, number>();
  private scores = new Map<number, number>();
  private guestNames = new Map<number, string>();
  private votes = new Map<number, number>();
  private voteKind: 'council' | 'choice' | '' = '';
  private ringAt = 0;
  private wildAt = 0;
  private stepAt = 0;
  private kingPhase = 0;
  private lastWarnAt = 0;
  private bell = false;
  private broken = new Set<number>();
  private plotHp = new Map<number, number>();
  private offers: number[] = [];
  private act = new Set<number>();
  private nextWave: number[] = [];
  private lane = 0;
  private gustAt = 0;
  private diveAt = 0;
  private auraAt = 0;
  private chaining = false;

  constructor(saved?: Kingdom) {
    this.k = saved ? cleanKingdom(saved) : newKingdom();
    this.enterStep(this.k.step, true);
  }

  now() { return (performance.now() - this.start) / 1000; }
  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  toast(text: string) { this.send(-1, { t: 'msg', text }); }
  private fx(k: string, x: number, y: number, z: number, extra: { r?: number; c?: number; n?: number } = {}) { this.send(-1, { t: 'fx', k, x, y, z, ...extra }); }
  humans() { return this.players.size; }
  step() { return stepAt(this.k.step); }
  private scale() { return 0.55 + 0.45 * Math.max(1, this.players.size); }
  shardCount() { return popcount(this.k.shards); }
  private lv(i: number) { return this.k.lv?.[i] ?? 0; }
  /** Working buildings of a kind (broken ones don't count). */
  private works(key: string) { return PLOTS.filter((p) => this.k.plots[p.id] === BK[key] && !this.broken.has(p.id)); }
  count(key: string) { return this.works(key).length; }
  /** Added up strength of a kind: a level 3 building counts for more than two new ones. */
  private strength(key: string) { return this.works(key).reduce((a, p) => a + power(this.lv(p.id)), 0); }
  /** How many buildings of a kind picked a crest (0 or 1). */
  private crest(key: string, c: 0 | 1) { return this.works(key).filter((p) => this.lv(p.id) === 2 + c).length; }
  griffins() { return this.k.plots.includes(BK.roost); }
  /** Prices: trade guilds make everything cheaper. */
  private off() { return this.crest('market', 1) ? 0.85 : 1; }
  private omen() { return this.step().kind === 'war' ? omenAt(loopWar(this.k.step)) : -1; }
  private hasLeg(p: P, f: number) { return p.fx.includes(f); }
  private hasPower(p: P) { return !!(this.k.shards & (1 << p.heir)); }
  freeHeirs() { const used = new Set([...this.players.values()].map((p) => p.heir)); return HEIRS.map((_, i) => i).filter((i) => !used.has(i)); }

  maxHp(p: P) { return Math.round(HEIRS[p.heir].hp * (1 + 0.08 * (p.lvl - 1)) * (1 + 0.05 * this.shardCount()) * armorMul(p.ga) * (1 + 0.1 * Math.min(2, this.crest('bakery', 0)))); }
  dmgMul(p: P) {
    let m = weaponMul(p.gw) * (1 + 0.06 * (p.lvl - 1)) * (1 + 0.05 * this.shardCount()) * (1 + 0.12 * Math.min(3.4, this.strength('forge')) + 0.1 * Math.min(2, this.crest('forge', 0)));
    if (this.act.has(ORD.banners)) m *= 1.25;
    if (this.k.decrees[0] === 1) m *= 1.15;
    if (p.buff > this.now()) m *= 2;
    return m;
  }

  // ---------- people ----------
  join(name: string, heir: number, save?: Partial<Save>) {
    const id = this.nextId++;
    const free = this.freeHeirs();
    const h = free.includes(heir) ? heir : free[0] ?? 0;
    const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || lo)));
    const [sx, sz] = spawnPoint(id);
    const p: P = {
      id, name: String(name).slice(0, 14) || HEIRS[h].name, heir: h, x: sx, y: heightAt(sx, sz), z: sz, yaw: Math.PI, pitch: 0, fly: 0,
      hp: 1, dead: 0, swing: 0, sp: 0, cd: 0, spCd: 0, buff: 0, lastHurt: -99, useCd: 0,
      lvl: n(save?.lvl, 1, MAX_LVL), xp: n(save?.xp, 0, 1e6), kills: 0,
      roll: 0, gw: n(save?.gear?.[0], 0, MAX_POWER), ga: n(save?.gear?.[1], 0, MAX_POWER), gc: n(save?.gear?.[2], 0, MAX_POWER),
      fx: this.cleanFx(save?.fx), crown: 0, hits: 0, phoenix: 0, safe: 0,
    };
    this.players.set(id, p);
    p.hp = this.maxHp(p);
    this.send(id, { t: 'welcome', id, heir: h });
    const s = this.step();
    if (this.k.step === 0 && !this.k.shards) this.send(id, { t: 'cut', id: 'intro' });
    if (s.lines.length) this.send(id, { t: 'say', lines: s.lines, chapter: s.chapter, title: s.title });
    if (s.kind === 'boss') this.tpTo(p, KEEP.x, KEEP.z + 20);
    else this.send(id, { t: 'tp', x: p.x, y: p.y, z: p.z });
    this.rosterDirty = true; this.kDirty = true; this.dirtyMe.add(id);
    if (id !== 0) this.toast(`${p.name} joined as ${HEIRS[h].name} of the ${HEIRS[h].house.replace('House of the ', '')}`);
    return id;
  }

  private cleanFx(x: unknown) { return [0, 1, 2].map((i) => { const f = Array.isArray(x) ? Math.floor(Number(x[i]) || 0) : 0; return LEGENDS[f] && f && LEGENDS[f].slot === i ? f : 0; }); }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.votes.delete(id);
    this.scores.delete(id);
    for (const e of this.ents.values()) if (e.owner === id && e.group === 'ally') this.ents.delete(e.id);
    this.rosterDirty = true; this.kDirty = true;
    this.toast(`${p.name} left`);
  }

  private tpTo(p: P, x: number, z: number) {
    p.x = x; p.z = z; p.y = heightAt(x, z); p.fly = 0;
    this.send(p.id, { t: 'tp', x, y: p.y, z });
  }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    const t = this.now();
    switch (m.t) {
      case 'p':
        if (![m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) return;
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch; p.fly = m.fly && this.griffins() ? 1 : 0;
        break;
      case 'atk': this.attack(p, m, t); break;
      case 'sp': this.special(p, m, t); break;
      case 'use': this.use(p, t); break;
      case 'build': this.build(p, m.plot, m.kind); break;
      case 'up': this.upgrade(p, m.plot, m.crest); break;
      case 'order': this.buyOrder(p, m.i); break;
      case 'crown': this.crownPower(p, m, t); break;
      case 'vote':
        if (this.sub !== 'vote' && this.sub !== 'choice') return;
        this.votes.set(id, m.opt ? 1 : 0); this.kDirty = true;
        if (this.votes.size >= this.players.size) this.endAt = t + 1.5;
        break;
      case 'heir':
        if (this.freeHeirs().includes(m.heir)) { p.heir = m.heir; p.hp = this.maxHp(p); this.rosterDirty = true; this.dirtyMe.add(id); this.kDirty = true; }
        break;
      case 'skip': if (id === 0) this.skip(); break;
      case 'bell': this.ringBell(p); break;
      case 'roll': if (!p.dead) p.roll = t + 0.45; break;
      case 'gear': {
        const c = (v: unknown) => Math.max(0, Math.min(MAX_POWER, Math.floor(Number(v) || 0)));
        const frac = p.hp / this.maxHp(p);
        p.gw = c(m.w); p.ga = c(m.a); p.gc = c(m.c); p.fx = this.cleanFx(m.fx);
        p.hp = Math.max(1, Math.round(this.maxHp(p) * frac));
        break;
      }
    }
  }

  private gainXp(p: P, xp: number) {
    if (!xp) return;
    p.xp += xp;
    while (p.lvl < MAX_LVL && p.xp >= xpNeed(p.lvl)) {
      p.xp -= xpNeed(p.lvl); p.lvl++;
      p.hp = this.maxHp(p);
      this.fx('lvl', p.x, p.y + 1, p.z, { c: p.id, n: p.lvl });
      this.rosterDirty = true;
    }
    this.dirtyMe.add(p.id);
  }

  // ---------- fighting ----------
  private foes(team: number) { return [...this.ents.values()].filter((e) => (team === 1 ? !DEFS[e.kind].ally : DEFS[e.kind].ally && e.kind !== EK.guest)); }

  private hurtEnt(e: E, dmg: number, by: number, kx = 0, kz = 0) {
    if (e.hp <= 0) return;
    if (e.kind === EK.king && this.sub !== 'fight') return;
    const who = this.players.get(by);
    if (who && !DEFS[e.kind].ally) this.onHit(who, e, dmg);
    e.hp -= dmg;
    e.kbx += kx; e.kbz += kz;
    this.fx('hit', e.x, e.y + (TALL.has(e.kind) ? 2.2 : 1.2), e.z, { n: Math.round(dmg), c: DEFS[e.kind].ally ? 1 : 0 });
    if (e.kind === EK.king) {
      this.kDirty = true;
      if (e.hp <= e.max * 0.12) { e.hp = e.max * 0.12; this.beginReveal(); return; }
    }
    if (e.hp > 0) return;
    this.ents.delete(e.id);
    this.fx('ko', e.x, e.y, e.z, { c: e.kind });
    const d = DEFS[e.kind];
    if (!d.ally) {
      const killer = this.players.get(by);
      if (killer) { killer.kills++; this.gainXp(killer, d.xp); }
      // everyone close by shares some of it
      for (const q of this.players.values()) if (q.id !== by && Math.hypot(q.x - e.x, q.z - e.z) < 30) this.gainXp(q, Math.round(d.xp * 0.4));
      if (d.gold) { this.k.gold += Math.round(d.gold * (this.act.has(ORD.bounty) ? 3 : 1) * (killer && this.hasLeg(killer, LEG.gold) ? 2 : 1)); this.kDirty = true; }
      this.maybeDrop(e);
      if (e.kind === EK.knight) this.toast('⚔️ The Thorn Knight falls! Something small and wooden clatters to the ground...');
    }
  }

  /** Legendary weapons, and filling the Crown Power. */
  private onHit(p: P, e: E, dmg: number) {
    const base = Math.min(dmg, Math.max(0, e.hp)) / this.dmgMul(p);
    if (this.hasPower(p)) p.crown = Math.min(100, p.crown + (base / 16) * (this.hasLeg(p, LEG.crown) ? 1.6 : 1));
    if (this.chaining) return;
    const t = this.now();
    if (this.hasLeg(p, LEG.burn)) { if (e.burn < t) e.burnNext = t + 0.5; e.burn = t + 3; e.burnBy = p.id; e.burnDmg = 7 * this.dmgMul(p); }
    if (this.hasLeg(p, LEG.heal) && !p.dead) p.hp = Math.min(this.maxHp(p), p.hp + Math.min(this.maxHp(p) * 0.03, dmg * 0.06));
    if (this.hasLeg(p, LEG.storm) && ++p.hits % 6 === 0) {
      this.chaining = true;
      const near = this.foes(1).filter((f) => f !== e && Math.hypot(f.x - e.x, f.z - e.z) < 9).slice(0, 3);
      for (const f of near) { this.fx('zap', f.x, f.y, f.z); this.hurtEnt(f, 30 * this.dmgMul(p), p.id); }
      this.chaining = false;
    }
  }

  private hurtPlayer(p: P, dmg: number, from?: E) {
    if (p.dead) return;
    if (p.safe > this.now()) return;
    const s = this.step().kind;
    if (s === 'feast' || s === 'council' || s === 'ending' || (s === 'boss' && this.sub !== 'fight')) return;
    if (p.roll > this.now()) return;
    p.hp -= Math.round(dmg * (1 - armorBlock(p.ga)));
    p.lastHurt = this.now();
    this.send(p.id, { t: 'fx', k: 'hurt', x: p.x, y: p.y, z: p.z, c: p.id });
    if (from && this.hasLeg(p, LEG.thorns)) this.hurtEnt(from, 25 * this.dmgMul(p), p.id);
    if (p.hp <= 0 && this.hasLeg(p, LEG.phoenix) && this.now() > p.phoenix) {
      p.phoenix = this.now() + 60; p.hp = this.maxHp(p) * 0.6; p.safe = this.now() + 2;
      this.fx('phoenix', p.x, p.y, p.z, { r: 6 });
      return;
    }
    if (p.hp <= 0) {
      p.hp = 0; p.dead = this.now() + RESPAWN * (this.crest('bakery', 1) ? 0.5 : 1);
      this.fx('down', p.x, p.y, p.z, { c: p.id });
      this.toast(`${p.name} was knocked out!`);
    }
  }

  private attack(p: P, m: Extract<ToHost, { t: 'atk' }>, t: number) {
    if (p.dead || t < p.cd - 0.08) return;
    const h = HEIRS[p.heir];
    p.cd = t + h.atk.cd;
    p.swing++;
    const feast = this.step().kind === 'feast';
    const mul = this.dmgMul(p);
    const len = Math.hypot(m.dx, m.dz) || 1;
    const fx = m.dx / len, fz = m.dz / len;
    if (h.atk.kind === 'melee') {
      let hit = false;
      for (const e of this.ents.values()) {
        if (DEFS[e.kind].ally && e.kind !== EK.guest) continue;
        const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
        if (d > h.atk.reach + DEFS[e.kind].r || Math.abs(e.y - p.y) > 3.5) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
        if (d > 1 && ang > (h.atk.arc ?? 1.2)) continue;
        if (e.kind === EK.guest) { if (feast) { e.kbx += fx * 9; e.kbz += fz * 9; } continue; }
        this.hurtEnt(e, h.atk.dmg * mul, p.id, fx * 2, fz * 2);
        hit = true;
      }
      if (feast) this.bump(p, fx, fz, h.atk.reach + 0.6);
      if (!hit && !feast) this.gather(p, t, h.atk.reach + 0.8);
      return;
    }
    // shots
    const sl = Math.hypot(m.dx, m.dy, m.dz) || 1;
    const sp = h.atk.speed ?? 40;
    this.projs.push({
      kind: p.heir === 3 ? PK.light : PROJ_KINDS[h.atk.kind], x: m.ox, y: m.oy, z: m.oz,
      vx: (m.dx / sl) * sp, vy: (m.dy / sl) * sp, vz: (m.dz / sl) * sp, life: h.atk.reach / sp + 0.1, team: 1, owner: p.id,
      dmg: feast ? 0 : h.atk.dmg * mul, splash: 0, freeze: p.heir === 1 ? 0.6 : 0, hit: new Set(),
    });
  }

  /** Feast games: hitting someone bumps them away instead of hurting them. */
  private bump(p: P, fx: number, fz: number, reach: number) {
    for (const q of this.players.values()) {
      if (q.id === p.id) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > reach || d < 0.01) continue;
      if ((dx * fx + dz * fz) / d < 0.2) continue;
      this.send(q.id, { t: 'kb', vx: (dx / d) * 11, vz: (dz / d) * 11 });
    }
  }

  private special(p: P, m: Extract<ToHost, { t: 'sp' }>, t: number) {
    const h = HEIRS[p.heir];
    if (p.dead || t < p.spCd - 0.1) return;
    if (this.step().kind === 'feast' || this.step().kind === 'council') return;
    p.spCd = t + h.special.cd * charmMul(p.gc) * (this.crest('roost', 1) ? 0.85 : 1);
    p.sp++;
    this.dirtyMe.add(p.id);
    const mul = this.dmgMul(p);
    const len = Math.hypot(m.dx, m.dz) || 1;
    const fx = m.dx / len, fz = m.dz / len;
    const line = (dist: number, dmg: number, push: number) => {
      for (const e of this.foes(1)) {
        const dx = e.x - p.x, dz = e.z - p.z;
        const along = dx * fx + dz * fz, across = Math.abs(-dx * fz + dz * fx);
        if (along > -1 && along < dist && across < 2.2 + DEFS[e.kind].r) this.hurtEnt(e, dmg * mul, p.id, fx * push, fz * push);
      }
    };
    switch (h.role) {
      case 'knight':
        this.send(p.id, { t: 'dash', dx: fx, dz: fz, secs: 0.4, speed: 24 });
        line(10, 70, 9);
        this.fx('charge', p.x, p.y, p.z, { c: p.heir });
        break;
      case 'rogue':
        this.send(p.id, { t: 'dash', dx: fx, dz: fz, secs: 0.22, speed: 48 });
        line(11, 85, 1);
        this.fx('shadow', p.x, p.y, p.z, { c: p.heir });
        break;
      case 'mage':
        for (const e of this.foes(1)) if (Math.hypot(e.x - p.x, e.z - p.z) < 8) { this.hurtEnt(e, 45 * mul, p.id); e.frozen = t + 3; }
        this.fx('nova', p.x, p.y, p.z, { r: 8 });
        break;
      case 'ranger': {
        const tx = Number.isFinite(m.tx) ? m.tx : p.x + fx * 14, tz = Number.isFinite(m.tz) ? m.tz : p.z + fz * 14;
        this.zones.push({ x: tx, z: tz, r: 6, dmg: 26 * mul, next: t + 0.35, until: t + 2.4, owner: p.id, every: 0.4 });
        this.fx('rain', tx, heightAt(tx, tz), tz, { r: 6 });
        break;
      }
      case 'healer': {
        for (const q of this.players.values()) if (!q.dead && Math.hypot(q.x - p.x, q.z - p.z) < 11) { q.hp = Math.min(this.maxHp(q), q.hp + this.maxHp(q) * 0.45); }
        if (Math.hypot(p.x - ALTAR.x, p.z - ALTAR.z) < 16 && this.step().kind === 'war') { this.altar = Math.min(this.altarMax, this.altar + this.altarMax * 0.06); this.kDirty = true; }
        this.fx('heal', p.x, p.y, p.z, { r: 11 });
        break;
      }
      case 'bard':
        for (const q of this.players.values()) if (Math.hypot(q.x - p.x, q.z - p.z) < 13) q.buff = t + 8;
        this.fx('hymn', p.x, p.y, p.z, { r: 13 });
        break;
      case 'builder': {
        const x = p.x + fx * 2.5, z = p.z + fz * 2.5;
        this.spawn(EK.ballista, x, z, 'ally', { owner: p.id, until: t + 20, yaw: Math.atan2(fx, fz) });
        this.fx('build', x, heightAt(x, z), z);
        break;
      }
      case 'tamer':
        for (const s of [-1, 1]) this.spawn(EK.wolf, p.x - fz * s * 1.6, p.z + fx * s * 1.6, 'ally', { owner: p.id, until: t + 18 });
        this.fx('howl', p.x, p.y, p.z);
        break;
    }
  }

  // ---------- Crown Powers ----------
  /** Each heir's big power. It needs their own house's shard, and fills up as they fight. */
  private crownPower(p: P, m: { tx: number; tz: number }, t: number) {
    const kind = this.step().kind;
    if (p.dead || p.crown < 100 || !this.hasPower(p) || kind === 'feast' || kind === 'council') return;
    p.crown = 0; p.sp++;
    const mul = this.dmgMul(p), role = HEIRS[p.heir].role;
    const near = (r: number) => this.foes(1).filter((e) => Math.hypot(e.x - p.x, e.z - p.z) < r + DEFS[e.kind].r).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    void m;
    this.chaining = true; // powers don't set off legendary weapons
    switch (role) {
      case 'knight':
        p.safe = t + 4;
        for (const e of near(14)) { e.frozen = Math.max(e.frozen, t + (HEAVY.has(e.kind) ? 1.5 : 3.5)); this.hurtEnt(e, 120 * mul, p.id); }
        break;
      case 'mage': this.zones.push({ x: p.x, z: p.z, r: 11, dmg: 24 * mul, next: t + 0.2, until: t + 7, owner: p.id, every: 0.5, freeze: 0.8, follow: p.id }); break;
      case 'ranger':
        for (const e of near(45).slice(0, 12)) { this.fx('hunt', e.x, e.y, e.z); this.hurtEnt(e, 170 * mul, p.id); }
        break;
      case 'healer':
        for (const q of this.players.values()) { q.dead = 0; q.hp = this.maxHp(q); q.safe = t + 2; this.fx('heal', q.x, q.y, q.z, { r: 5 }); }
        if (kind === 'war') { this.altar = Math.min(this.altarMax, this.altar + this.altarMax * 0.25); this.kDirty = true; }
        break;
      case 'rogue': {
        const all = near(24).slice(0, 10);
        for (const e of all) { this.fx('shadow', e.x, e.y, e.z, { c: p.heir }); this.hurtEnt(e, 110 * mul, p.id); }
        const big = all.filter((e) => e.hp > 0).sort((a, b) => b.hp - a.hp)[0];
        if (big) this.hurtEnt(big, 300 * mul, p.id);
        break;
      }
      case 'bard': for (const q of this.players.values()) q.buff = Math.max(q.buff, t + 14); break;
      case 'builder':
        for (const s of [-1, 0, 1]) this.spawn(EK.ballista, p.x + s * 2.6, p.z + (s ? 0.8 : 2.4), 'ally', { owner: p.id, until: t + 24 });
        this.fixAll();
        break;
      case 'tamer': for (let i = 0; i < 6; i++) this.spawn(EK.wolf, p.x + Math.cos(i) * 2.2, p.z + Math.sin(i) * 2.2, 'ally', { owner: p.id, until: t + 22 }); break;
    }
    this.chaining = false;
    this.fx('crown', p.x, p.y, p.z, { r: 12, c: p.heir });
    this.toast(`${POWERS[role].icon} ${p.name}: ${POWERS[role].name}!`);
  }

  // ---------- gathering and building ----------
  private gather(p: P, t: number, reach: number) {
    if (t < p.useCd) return false;
    let best = -1, bd = Infinity;
    for (const n of NODES) {
      if (this.down.has(n.id)) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z) - NODE_INFO[n.kind].r * n.s;
      if (d < reach && d < bd) { bd = d; best = n.id; }
    }
    if (best < 0) return false;
    p.useCd = t + 0.32;
    const n = NODES[best], info = NODE_INFO[n.kind];
    const amount = info.give * (HEIRS[p.heir].role === 'builder' ? 2 : 1);
    this.k[info.res] += amount;
    const hits = (this.nodeHits.get(best) ?? 0) + 1;
    this.fx('gather', n.x, heightAt(n.x, n.z) + 1, n.z, { c: n.kind, n: amount });
    if (hits >= info.hits) {
      this.nodeHits.delete(best);
      this.down.set(best, t + info.respawn);
      this.fx('fell', n.x, heightAt(n.x, n.z), n.z, { c: n.kind });
    } else this.nodeHits.set(best, hits);
    this.kDirty = true;
    return true;
  }

  private use(p: P, t: number) {
    if (p.dead) return;
    if (this.tryShard(p)) return;
    for (const i of this.broken) if (t >= p.useCd && Math.hypot(PLOTS[i].x - p.x, PLOTS[i].z - p.z) < PLOT_R + 2.6) {
      // a few hammer blows fix it (builders are twice as fast)
      p.useCd = t + 0.32;
      const hp = Math.max(0, this.plotHp.get(i) ?? 0) + this.plotMax(i) * (HEIRS[p.heir].role === 'builder' ? 0.25 : 0.125);
      this.plotHp.set(i, hp);
      this.fx('gather', PLOTS[i].x, 2, PLOTS[i].z, { c: 1, n: Math.min(100, Math.round((hp / this.plotMax(i)) * 100)) });
      if (hp >= this.plotMax(i) * 0.99) { this.fixPlot(i); this.toast(`🔨 ${p.name} fixed a building!`); }
      return;
    }
    this.gather(p, t, 3.2);
  }

  private build(p: P, plot: number, kind: number) {
    const pl = PLOTS[plot], b = BUILDINGS[kind];
    if (!pl || !b || this.k.plots[plot] >= 0) return;
    const o = this.off(), c: Res = { wood: Math.ceil(b.cost.wood * o), stone: Math.ceil(b.cost.stone * o), gold: Math.ceil(b.cost.gold * o) };
    if (this.k.wood < c.wood || this.k.stone < c.stone || this.k.gold < c.gold) { this.send(p.id, { t: 'msg', text: 'Not enough wood, stone or gold yet!' }); return; }
    this.k.wood -= c.wood; this.k.stone -= c.stone; this.k.gold -= c.gold;
    this.k.plots[plot] = kind;
    (this.k.lv ??= PLOTS.map(() => 0))[plot] = 0;
    this.broken.delete(plot); this.plotHp.delete(plot);
    this.builtThisSeason++;
    this.kDirty = true;
    this.fx('built', pl.x, 0, pl.z, { c: kind });
    this.toast(`${p.name} built a ${b.name} ${b.icon}`);
    if (b.key === 'roost' && this.count('roost') === 1) this.toast('🦅 The griffins are back! Press G (or 🦅) to fly.');
  }

  /** Improves a building: level 2, then level 3 with one of its two crests. */
  private upgrade(p: P, plot: number, crest: number) {
    const kind = this.k.plots[plot], lv = this.lv(plot), st = this.step().kind;
    if (!(kind >= 0) || tier(lv) >= 2 || st === 'war' || st === 'feast' || st === 'boss') return;
    const c = upCost(kind, lv, this.off());
    if (this.k.wood < c.wood || this.k.stone < c.stone || this.k.gold < c.gold) { this.send(p.id, { t: 'msg', text: 'Not enough wood, stone or gold yet!' }); return; }
    this.k.wood -= c.wood; this.k.stone -= c.stone; this.k.gold -= c.gold;
    (this.k.lv ??= PLOTS.map(() => 0))[plot] = lv === 0 ? 1 : crest === 1 ? 3 : 2;
    this.builtThisSeason++;
    this.kDirty = true;
    this.fx('built', PLOTS[plot].x, 0, PLOTS[plot].z, { c: kind });
    const b = BUILDINGS[kind], to = this.k.lv![plot];
    this.toast(to === 1 ? `${p.name} improved a ${b.name} ${b.icon}` : `${p.name} raised a ${GROW[kind].crests[to - 2].name} ${GROW[kind].crests[to - 2].icon}`);
  }

  /** Is there still something to build or improve? (When the whole town is finished the bell can always ring.) */
  private canGrow() { return PLOTS.some((p) => this.k.plots[p.id] < 0 || tier(this.lv(p.id)) < 2); }

  // ---------- broken buildings ----------
  private plotMax(i: number) { return 420 * power(this.lv(i)) * (this.act.has(ORD.repair) ? 2 : 1); }
  private hitPlot(i: number, dmg: number) {
    if (this.k.plots[i] < 0 || this.broken.has(i)) return;
    const hp = (this.plotHp.get(i) ?? this.plotMax(i)) - dmg, p = PLOTS[i];
    this.plotHp.set(i, hp);
    this.fx('slam', p.x, 0, p.z, { r: 3 });
    if (hp > 0) return;
    this.broken.add(i); this.kDirty = true;
    this.fx('fell', p.x, 0, p.z, { c: 1 });
    this.toast(`💥 The ${BUILDINGS[this.k.plots[i]].name} in ${HEIRS[p.heir].name}'s district broke! Stand by it and use it (E or ✋) to fix it.`);
  }
  private fixPlot(i: number) { if (!this.broken.delete(i)) return; this.plotHp.delete(i); this.fx('built', PLOTS[i].x, 0, PLOTS[i].z, { c: this.k.plots[i] }); this.kDirty = true; }
  private fixAll() { for (const i of [...this.broken]) this.fixPlot(i); this.plotHp.clear(); }

  // ---------- orders ----------
  private newOffers() { this.offers = ORDERS.map((_, i) => i).filter((i) => !this.act.has(i)).sort(() => Math.random() - 0.5).slice(0, 3); }
  private buyOrder(p: P, i: number) {
    const s = this.step();
    if (s.kind !== 'war' || (this.sub !== 'prep' && this.sub !== 'rest') || !this.offers.includes(i)) return;
    const cost = orderCost(i, (s.war ?? 1) + loopWar(this.k.step), this.off());
    if (this.k.gold < cost) { this.send(p.id, { t: 'msg', text: `That costs 🪙 ${cost}. Beat enemies and gather gold for more!` }); return; }
    this.k.gold -= cost;
    this.offers = this.offers.filter((o) => o !== i);
    if (i === ORD.mercs) for (let n = 0; n < 4; n++) { const e = this.spawn(EK.soldier, -3 + n * 2, -8, 'ally', { camp: -5 }); const l = LANES[this.lane]; e.hx = l.x * 0.4 + n * 1.6 * l.dx; e.hz = l.z * 0.4 + n * 1.6 * l.dz; }
    else if (i === ORD.bless) { this.altar = Math.min(this.altarMax, this.altar + this.altarMax / 3); this.fx('heal', 0, 0, 0, { r: 8 }); }
    else this.act.add(i);
    if (i === ORD.repair) this.fixAll();
    this.toast(`${ORDERS[i].icon} ${p.name} ordered: ${ORDERS[i].name}!`);
    this.fx('order', p.x, p.y, p.z);
    this.kDirty = true;
  }

  private tryShard(p: P) {
    for (const s of SHARDS) {
      const bit = 1 << s.heir;
      if (this.k.shards & bit) continue;
      if (Math.hypot(p.x - s.x, p.z - s.z) > 3.2) continue;
      if (!(this.campClear & bit)) { this.send(p.id, { t: 'msg', text: 'Beat the Thornlings guarding it first!' }); return true; }
      this.k.shards |= bit;
      this.kDirty = true;
      this.fx('shard', s.x, heightAt(s.x, s.z) + 2, s.z, { c: s.heir });
      this.toast(`✨ ${p.name} recovered the ${s.name}! (${this.shardCount()} of 8) Every hero grows stronger.`);
      for (const q of this.players.values()) q.hp = this.maxHp(q);
      return true;
    }
    return false;
  }

  // ---------- spawning ----------
  private spawn(kind: number, x: number, z: number, group: E['group'], o: { camp?: number; owner?: number; until?: number; yaw?: number } = {}) {
    const d = DEFS[kind];
    const guard = kind === EK.soldier ? (this.count('barracks') ? 1 + 0.35 * (this.strength('barracks') / this.count('barracks') - 1) : 1) * (this.crest('barracks', 0) ? 3 : 1) : 1;
    const hp = d.ally ? Math.round(d.hp * guard) : Math.round(d.hp * this.scale() * (1 + 0.15 * loopWar(this.k.step)));
    const e: E = {
      id: this.nextE++, kind, x, y: heightAt(x, z), z, yaw: o.yaw ?? 0, hp, max: hp, body: { x, y: heightAt(x, z), z, vy: 0, ground: true },
      cd: 0, atk: 0, tgt: -1, tgtAt: 0, frozen: 0, until: o.until ?? 0, owner: o.owner ?? -1, group, camp: o.camp ?? -1, hx: x, hz: z, kbx: 0, kbz: 0,
      special: this.now() + 4, summoned: 0, burn: 0, burnBy: -1, burnDmg: 0, burnNext: 0, speedMul: 1,
    };
    this.ents.set(e.id, e);
    return e;
  }

  private clearGroup(...groups: E['group'][]) { for (const e of [...this.ents.values()]) if (groups.includes(e.group)) this.ents.delete(e.id); }

  // ---------- the story ----------
  private enterStep(i: number, loading = false) {
    this.k.step = i;
    const s = stepAt(i);
    const t = this.now();
    this.stepAt = t;
    this.prog = 0; this.wave = 0; this.queue = []; this.builtThisSeason = 0; this.bell = false;
    this.act.clear(); this.offers = []; this.nextWave = []; this.fixAll();
    this.scores.clear(); this.votes.clear(); this.voteKind = ''; this.items = s.kind === 'feast' ? [] : this.items.filter((it) => it.kind >= 2); this.guestNames.clear();
    this.clearGroup('war', 'guest', 'road', 'boss');
    for (const e of [...this.ents.values()]) if (e.kind === EK.soldier) this.ents.delete(e.id);
    this.sub = '';
    this.endAt = 0;
    switch (s.kind) {
      case 'peace': break; // no clock: someone rings the war bell when the town is ready
      case 'war':
        this.sub = 'prep'; // waits for the war bell
        this.altarMax = Math.round(3000 * this.scale() * (this.k.decrees[1] === 1 ? 1.5 : 1) * (1 + 0.2 * loopWar(i)));
        this.altar = this.altarMax;
        this.clearGroup('wild');
        this.scout();
        if (this.omen() >= 0) { const o = OMENS[this.omen()]; this.toast(`${o.icon} Omen: ${o.name}. ${o.about}`); }
        break;
      case 'feast':
        this.sub = 'ready'; this.endAt = t + 5;
        this.clearGroup('wild', 'camp'); this.campUp.clear();
        GUESTS.forEach((n, gi) => { const e = this.spawn(EK.guest, Math.cos(gi * 2) * 8, Math.sin(gi * 2) * 8 + 6, 'guest'); this.guestNames.set(e.id, n); });
        for (const p of this.players.values()) { const [x, z] = spawnPoint(p.id); this.tpTo(p, x, z + 2); this.scores.set(p.id, 0); }
        for (const g of this.guestNames.keys()) this.scores.set(-g, 0);
        break;
      case 'council': this.sub = 'vote'; this.voteKind = 'council'; break; // ends when every heir has voted
      case 'march':
        for (let n = 0; n < 6; n++) this.spawn(EK.thornling, (n % 3 - 1) * 8, -70 - n * 4, 'road');
        this.spawn(EK.golem, -6, -100, 'road'); this.spawn(EK.golem, 6, -100, 'road');
        break;
      case 'boss':
        this.sub = 'fight'; this.kingPhase = 0;
        this.spawn(EK.king, KEEP.x, KEEP.z - 12, 'boss', { yaw: 0 });
        for (const p of this.players.values()) this.tpTo(p, KEEP.x + (p.id % 4 - 1.5) * 2, KEEP.z + 20);
        this.clearGroup('wild', 'camp'); this.campUp.clear();
        break;
    }
    if (!loading || i === 0) {
      if (s.lines.length) this.send(-1, { t: 'say', lines: s.lines, chapter: s.chapter, title: s.title });
    } else if (s.lines.length) this.send(-1, { t: 'say', lines: s.lines.slice(-1), chapter: s.chapter, title: s.title });
    this.kDirty = true;
  }

  private nextStep() {
    this.enterStep(this.k.step + 1);
  }

  /** The host's "skip" button: ring the war bell early, start a feast now, end a vote, keep playing after the end. */
  skip() {
    const s = this.step(), t = this.now();
    if (s.kind === 'peace' && !this.endAt) { this.endAt = t + 3; this.toast('🔔 The war bell rings!'); }
    else if (s.kind === 'war' && (this.sub === 'prep' || this.sub === 'rest')) this.endAt = t + 0.05;
    else if (s.kind === 'feast' && this.sub === 'ready') this.endAt = t + 0.05;
    else if (s.kind === 'feast' && this.sub === 'play') this.endFeast(t);
    else if ((s.kind === 'council' && this.sub === 'vote') || this.sub === 'choice') this.endAt = t + 0.05;
    else if (this.sub === 'reveal') this.endAt = t;
    else if (s.kind === 'ending') this.nextStep();
    this.kDirty = true;
  }

  /** Anyone can ring the war bell (by the altar, or the button): start the war, the next wave, or the feast. Nothing runs on a clock. */
  ringBell(p?: P) {
    const s = this.step(), t = this.now();
    if (s.kind === 'peace') {
      if (this.endAt) return;
      const need = s.need ?? 3;
      if (p && this.builtThisSeason < need && this.canGrow()) { this.send(p.id, { t: 'msg', text: `Build or improve ${need - this.builtThisSeason} more first, then ring the bell.` }); return; }
      this.endAt = t + 3; this.toast(`🔔 ${p ? p.name : 'Someone'} rang the war bell!`);
    } else if (s.kind === 'war' && (this.sub === 'prep' || this.sub === 'rest')) { if (this.endAt) return; this.endAt = t + 1; if (p) this.toast(`🔔 ${p.name} rang the war bell!`); }
    else if (s.kind === 'feast' && this.sub === 'ready') this.endAt = t + 0.05;
    else return;
    this.kDirty = true;
  }

  // ---------- loot ----------
  private maybeDrop(e: E) {
    const chance = ([0.14, 0.2, 0.7, 1, 1, 0.6, 0.45, 0.3, 1, 1][e.kind] ?? 0) * (this.omen() === 0 ? 2 : 1) * (1 + 0.25 * Math.min(2, this.crest('market', 0)));
    if (Math.random() >= chance) return;
    const r = Math.random();
    let rarity: Rarity = e.kind === EK.golem ? (r < 0.15 ? 2 : r < 0.65 ? 1 : 0) : r < 0.03 ? 2 : r < 0.25 ? 1 : 0;
    if (WARLORDS.includes(e.kind)) {
      rarity = r < 0.4 + 0.1 * loopWar(this.k.step) ? 3 : 2;
      this.dropLoot(e.x + 1.5, e.z + 1, 1);
    }
    this.dropLoot(e.x, e.z, rarity);
  }
  private dropLoot(x: number, z: number, rarity: Rarity) {
    this.items.push({ id: this.nextItem++, kind: 2 + rarity, x, z, until: this.now() + 120 });
    this.fx('loot', x, heightAt(x, z) + 0.6, z, { c: rarity });
  }
  private lootTick(t: number) {
    if (!this.items.length || this.step().kind === 'feast') return;
    this.items = this.items.filter((it) => {
      if (it.kind < 2) return true;
      if (t > it.until) return false;
      for (const p of this.players.values()) {
        if (p.dead || Math.hypot(p.x - it.x, p.z - it.z) > 1.8) continue;
        this.send(p.id, { t: 'loot', g: rollGear((it.kind - 2) as Rarity, p.heir, p.lvl, this.shardCount()) });
        this.fx('pick', it.x, heightAt(it.x, it.z) + 0.6, it.z, { c: it.kind - 2 });
        return false;
      }
      return true;
    });
  }

  restartStory() {
    this.k = newKingdom();
    this.campClear = 0; this.campUp.clear(); this.down.clear();
    this.clearGroup('war', 'camp', 'wild', 'road', 'boss', 'guest');
    for (const p of this.players.values()) { const [x, z] = spawnPoint(p.id); this.tpTo(p, x, z); }
    this.enterStep(0);
    this.send(-1, { t: 'cut', id: 'intro' });
  }

  private beginReveal() {
    if (this.sub !== 'fight') return;
    this.sub = 'reveal';
    this.endAt = this.now() + 36;
    this.clearGroup('war', 'road');
    for (const e of [...this.ents.values()]) if (e.group === 'boss' && e.kind !== EK.king) this.ents.delete(e.id);
    this.projs = this.projs.filter((p) => p.team === 1);
    this.zones = [];
    this.send(-1, { t: 'cut', id: 'reveal' });
    this.kDirty = true;
  }

  private tally(): number {
    let a = 0, b = 0;
    for (const v of this.votes.values()) (v ? b++ : a++);
    if (a === b) return Math.random() < 0.5 ? 0 : 1;
    return b > a ? 1 : 0;
  }

  // ---------- the loop ----------
  tick(dt: number) {
    const t = this.now();
    const s = this.step();
    // knocked out heroes come back
    for (const p of this.players.values()) {
      if (p.dead && t >= p.dead) {
        p.dead = 0; p.hp = this.maxHp(p);
        if (s.kind === 'boss' || s.kind === 'march' && Math.hypot(p.x - KEEP.x, p.z - KEEP.z) < 60) this.tpTo(p, KEEP.x, KEEP.z + 20);
        else { const [x, z] = spawnPoint(p.id); this.tpTo(p, x, z); }
      }
      // healing: slowly anywhere when not hurt for a while, fast in town with a bakery
      if (!p.dead && t - p.lastHurt > 4) {
        const inTown = Math.hypot(p.x, p.z) < TOWN_R;
        const bakeries = this.count('bakery');
        const rate = 0.02 + (inTown && bakeries ? 0.05 * Math.min(4, this.strength('bakery')) * (this.k.decrees[0] === 0 ? 2 : 1) : 0);
        p.hp = Math.min(this.maxHp(p), p.hp + this.maxHp(p) * rate * dt);
      }
    }
    // trees and rocks grow back
    for (const [id, at] of this.down) if (t >= at) { this.down.delete(id); this.kDirty = true; }
    // villagers pay their taxes
    if (t >= this.incomeAt) {
      this.incomeAt = t + 5;
      const vill = (this.strength('house') + 2 * this.crest('house', 0)) * (this.k.decrees[0] === 0 ? 5 : 3);
      const inc = Math.round(vill + (this.strength('windmill') + 2.5 * this.crest('windmill', 0)) * 4 + this.strength('market') * 6);
      if (inc) { this.k.gold += inc; this.kDirty = true; }
    }
    this.storyTick(t, s.kind);
    this.lootTick(t);
    this.campsTick(t, s.kind);
    this.entsTick(t, dt, s.kind);
    this.projTick(dt);
    this.zoneTick(t);
    this.towersTick(t);
    if (this.sub === 'wave' && s.kind === 'war') this.defenseTick(t);
    // messages
    if (this.rosterDirty) {
      this.rosterDirty = false;
      this.send(-1, { t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.heir, p.lvl]) });
    }
    for (const id of this.dirtyMe) {
      const p = this.players.get(id);
      if (p) this.send(id, { t: 'me', lvl: p.lvl, xp: p.xp, kills: p.kills, heir: p.heir });
    }
    this.dirtyMe.clear();
    if ((this.kDirty && t - this.lastK > 0.2) || t - this.lastK > 2) {
      this.kDirty = false; this.lastK = t;
      this.send(-1, { t: 'k', k: this.kState() });
    }
  }

  private storyTick(t: number, kind: StepKind) {
    const s = this.step();
    switch (kind) {
      case 'shards':
        this.prog = this.shardCount();
        if (this.prog >= (s.need ?? 8) && !this.endAt) { this.endAt = t + 4; this.kDirty = true; }
        if (this.endAt && t >= this.endAt) this.nextStep();
        break;
      case 'peace':
        this.prog = this.builtThisSeason;
        if (this.prog >= (s.need ?? 3) && !this.bell) { this.bell = true; this.toast('🔔 Great building! Ring the war bell by the altar when you\'re ready.'); this.kDirty = true; }
        if (this.endAt && t >= this.endAt) this.nextStep();
        break;
      case 'war': this.warTick(t); break;
      case 'feast': this.feastTick(t); break;
      case 'council':
        if (this.sub === 'vote' && this.endAt && t >= this.endAt) {
          const c = s.council ?? 0;
          const r = this.tally();
          this.k.decrees[c] = r;
          const d = DECREES[c];
          this.toast(`📜 The council has decided: ${(r ? d.b : d.a)[0]}!`);
          this.sub = 'result'; this.endAt = t + 6; this.kDirty = true;
        } else if (this.sub === 'result' && t >= this.endAt) this.nextStep();
        break;
      case 'march':
        for (const p of this.players.values()) if (!p.dead && Math.hypot(p.x - KEEP.x, p.z - KEEP.z) < 32) { this.nextStep(); return; }
        break;
      case 'boss':
        if (this.sub === 'fight') {
          // everyone knocked out: the thorns push you back, and he gets some health back
          const ps = [...this.players.values()];
          if (ps.length && ps.every((p) => p.dead)) {
            const king = [...this.ents.values()].find((e) => e.kind === EK.king);
            if (king && t - this.lastWarnAt > 8) { king.hp = Math.min(king.max, king.hp + king.max * 0.2); this.lastWarnAt = t; this.toast('The Hollow King\'s thorns push you all back...'); this.kDirty = true; }
          }
        } else if (this.sub === 'reveal' && t >= this.endAt) {
          this.sub = 'choice'; this.voteKind = 'choice'; this.votes.clear(); this.endAt = 0; this.kDirty = true;
        } else if (this.sub === 'choice' && this.endAt && t >= this.endAt) {
          const r = this.tally();
          this.k.ending = r ? 'heal' : 'defeat';
          this.clearGroup('boss');
          this.send(-1, { t: 'cut', id: this.k.ending });
          this.enterStep(ENDING_STEP);
        }
        break;
    }
  }

  /** The scouts look ahead: what the next wave is made of, and which gate most of it heads for. */
  private scout() {
    const s = this.step(), W = (s.war ?? 1) + loopWar(this.k.step), waves = s.need ?? 3;
    this.nextWave = this.waveList(W, this.wave + 1, waves);
    this.lane = W < 2 || this.wave === 0 ? 0 : Math.floor(Math.random() * LANES.length);
    this.newOffers();
    this.kDirty = true;
  }

  /** Cauldrons, storm mills and griffins help out during a wave. */
  private defenseTick(t: number) {
    const foes = this.foes(1).filter((e) => e.group === 'war');
    if (t >= this.auraAt) {
      this.auraAt = t + 0.5;
      const drums = foes.filter((e) => e.kind === EK.drummer), blood = this.omen() === 0 ? 1.25 : 1;
      for (const e of foes) {
        const beat = e.kind !== EK.drummer && drums.some((d) => Math.hypot(d.x - e.x, d.z - e.z) < 11);
        e.speedMul = (beat ? 1.35 : 1) * blood * (this.act.has(ORD.caltrops) && Math.hypot(e.x, e.z) < TOWN_R ? 0.7 : 1);
        if (beat) e.hp = Math.min(e.max, e.hp + Math.min(e.max * 0.02, 12));
        if (this.act.has(ORD.cauldron) && Math.min(Math.abs(e.x), Math.abs(e.z)) < 8 && Math.abs(Math.hypot(e.x, e.z) - TOWN_R) < 7) { this.fx('boil', e.x, e.y, e.z); this.hurtEnt(e, 14 + e.max * 0.012, -1); }
      }
      for (const d of drums) if (Math.random() < 0.4) this.fx('drum', d.x, d.y, d.z, { r: 11 });
    }
    const mills = this.crest('windmill', 1);
    if (mills && t >= this.gustAt) {
      this.gustAt = t + 6;
      const close = foes.filter((e) => Math.hypot(e.x, e.z) < 13);
      if (close.length) { this.fx('gust', 0, 0, 0, { r: 13 }); for (const e of close) { const d = Math.hypot(e.x, e.z) || 1; this.hurtEnt(e, 12 * mills, -1, (e.x / d) * 14, (e.z / d) * 14); } }
    }
    const riders = this.works('roost').filter((p) => tier(this.lv(p.id)) >= 1);
    if (riders.length && foes.length && t >= this.diveAt) {
      this.diveAt = t + 7 / Math.min(3, riders.length);
      const e = foes.reduce((a, b) => (b.hp > a.hp ? b : a)), storm = this.crest('roost', 0) > 0;
      this.fx('dive', e.x, e.y, e.z, { c: storm ? 1 : 0 });
      for (const f of storm ? foes.filter((q) => Math.hypot(q.x - e.x, q.z - e.z) < 5) : [e]) this.hurtEnt(f, storm ? 85 : 95, -1);
    }
  }

  private warTick(t: number) {
    const s = this.step();
    const waves = s.need ?? 3;
    const W = (s.war ?? 1) + loopWar(this.k.step);
    if (this.sub === 'prep' || this.sub === 'rest') {
      if (this.endAt && t >= this.endAt) {
        this.wave++;
        this.sub = 'wave';
        this.queue = this.nextWave.length ? this.nextWave : this.waveList(W, this.wave, waves);
        this.nextWave = []; this.offers = [];
        this.spawnNext = t;
        this.toast(this.wave === waves ? `⚔️ The last wave! (${this.wave} of ${waves})` : `⚔️ Wave ${this.wave} of ${waves}!`);
        this.fx('horn', 0, 0, -60);
        this.militia();
        this.kDirty = true;
      }
    } else if (this.sub === 'wave') {
      const alive = [...this.ents.values()].filter((e) => e.group === 'war').length;
      if (this.queue.length && t >= this.spawnNext && alive < 45) {
        const kind = this.queue.shift()!;
        // most of a wave heads for the gate the scouts saw, the rest come from the north
        const l = LANES[Math.random() < 0.75 ? this.lane : 0], off = (Math.random() - 0.5) * (l === LANES[0] ? 46 : 22);
        this.spawn(kind, l.x + l.dx * off + (Math.random() - 0.5) * 6, l.z + l.dz * off + (Math.random() - 0.5) * 6, 'war');
        this.spawnNext = t + (kind === EK.golem || kind === EK.ram ? 1.2 : 0.55);
        if (WARLORDS.includes(kind)) { this.toast(`⚠️ ${DEFS[kind].name} rides out!`); this.fx('horn', 0, 0, -60); }
      }
      if (!this.queue.length && !alive) {
        if (this.wave >= waves) { this.sub = 'won'; this.endAt = t + 6; this.toast('🏆 Victory! The Crown Altar is safe!'); this.fx('win', 0, 0, 0); }
        else { this.sub = 'rest'; this.endAt = 0; this.toast(`Wave ${this.wave} beaten! Spend some gold on orders, then ring the war bell.`); this.scout(); }
        this.kDirty = true;
      }
    } else if (this.sub === 'won' && t >= this.endAt) this.nextStep();
    else if (this.sub === 'lost' && t >= this.endAt) {
      this.toast('Try again! The army regroups...');
      this.enterStep(this.k.step);
    }
    // soldiers march out of every barracks
    if (this.sub === 'wave' || this.sub === 'rest' || this.sub === 'prep') {
      for (const pl of PLOTS) {
        if (this.k.plots[pl.id] !== BK.barracks) continue;
        if (this.broken.has(pl.id)) continue;
        for (let n = 0; n < (tier(this.lv(pl.id)) ? 4 : 3); n++) {
          const key = `${pl.id}/${n}`;
          const live = [...this.ents.values()].some((e) => e.kind === EK.soldier && e.camp === pl.id * 10 + n);
          if (live) continue;
          if (t < (this.soldierAt.get(key) ?? 0)) continue;
          this.soldierAt.set(key, t + 20);
          const e = this.spawn(EK.soldier, pl.x * 0.85 + n, pl.z * 0.85, 'ally', { camp: pl.id * 10 + n });
          e.hx = -8 + ((pl.id * 3 + n) % 17); e.hz = -TOWN_R + 9 + ((pl.id + n) % 3) * 1.6;
        }
      }
    }
  }

  /** Militia houses send one villager with a pitchfork to every wave. */
  private militia() {
    for (const p of this.works('house').filter((q) => this.lv(q.id) === 3).slice(0, 6)) {
      if ([...this.ents.values()].some((e) => e.kind === EK.soldier && e.camp === -100 - p.id)) continue;
      const e = this.spawn(EK.soldier, p.x * 0.8, p.z * 0.8, 'ally', { camp: -100 - p.id }), l = LANES[this.lane];
      e.hx = l.x * 0.4 + ((p.id % 5) - 2) * 2 * l.dx; e.hz = l.z * 0.4 + ((p.id % 5) - 2) * 2 * l.dz;
    }
  }

  private waveList(W: number, w: number, waves: number) {
    const omen = this.omen();
    const n = (v: number) => Math.max(0, Math.round(v * (0.7 + 0.3 * Math.max(1, this.players.size)) * (this.k.decrees[1] === 0 && W >= 3 ? 0.75 : 1)));
    const out: number[] = [];
    for (let i = 0; i < n(4 + 2 * w + 2 * W); i++) out.push(EK.thornling);
    for (let i = 0; i < n(w + W - 1); i++) out.splice(Math.floor(Math.random() * out.length), 0, EK.archer);
    const golems = w >= 2 ? w - 1 + (W - 1) : W >= 2 ? 1 : 0;
    for (let i = 0; i < n(golems); i++) out.splice(Math.floor(out.length * (0.3 + 0.6 * Math.random())), 0, EK.golem);
    const mix = (kind: number, c: number) => { for (let i = 0; i < c; i++) out.splice(Math.floor(out.length * (0.2 + 0.7 * Math.random())), 0, kind); };
    // new faces join as the story goes on
    if (W >= 2) mix(EK.wraith, n(w - 1 + (W - 2)) + (omen === 1 ? n(3 + w) : 0));
    if (W >= 2 && w >= 2) mix(EK.drummer, 1 + (omen === 3 ? 2 : 0) + (W >= 4 ? 1 : 0));
    if (W >= 3 || (W === 2 && w === waves)) mix(EK.ram, Math.min(4, 1 + Math.floor((W - 2) / 2) + (omen === 2 ? 2 : 0)));
    if (omen === 2) mix(EK.golem, n(2));
    if (W >= 2 && w === waves) {
      const first = (W - 2) % WARLORDS.length;
      out.push(WARLORDS[first]);
      if (omen === 4) out.push(WARLORDS[(first + 1) % WARLORDS.length]);
    }
    return out;
  }

  private feastTick(t: number) {
    const s = this.step();
    if (this.sub === 'ready' && t >= this.endAt) { this.sub = 'play'; this.endAt = 0; this.ringAt = t + 1; this.kDirty = true; this.fx('horn', 0, 0, 0); }
    else if (this.sub === 'play') {
      const racers: { id: number; x: number; z: number }[] = [...this.players.values()].map((p) => ({ id: p.id, x: p.x, z: p.z }));
      for (const [g] of this.guestNames) { const e = this.ents.get(g); if (e) racers.push({ id: -g, x: e.x, z: e.z }); }
      if (s.feast === 'catch') {
        if (Math.random() < 0.12 * Math.max(2, racers.length) / 2 && this.items.length < 24) {
          const a = Math.random() * Math.PI * 2, r = 4.5 + Math.random() * 13;
          this.items.push({ id: this.nextItem++, kind: Math.random() < 0.12 ? 1 : 0, x: Math.cos(a) * r, z: Math.sin(a) * r, until: t + 9 });
        }
        this.items = this.items.filter((it) => {
          if (t > it.until) return false;
          for (const r of racers) {
            if (Math.hypot(r.x - it.x, r.z - it.z) < 1.5) {
              this.scores.set(r.id, (this.scores.get(r.id) ?? 0) + (it.kind ? 3 : 1));
              this.fx('catch', it.x, 0.8, it.z, { c: it.kind, n: r.id });
              this.kDirty = true;
              return false;
            }
          }
          return true;
        });
      } else if (t >= this.ringAt) {
        this.ringAt = t + 1;
        const inside = racers.filter((r) => Math.hypot(r.x - RING.x, r.z - RING.z) < RING.r);
        for (const r of inside) this.scores.set(r.id, (this.scores.get(r.id) ?? 0) + (inside.length === 1 ? 2 : 1));
        if (inside.length) this.kDirty = true;
      }
      if (Math.max(0, ...this.scores.values()) >= (s.feast === 'catch' ? FEAST_WIN.catch : FEAST_WIN.hill)) this.endFeast(t);
    } else if (this.sub === 'done' && t >= this.endAt) this.nextStep();
  }

  private endFeast(t: number) {
    this.sub = 'done'; this.endAt = t + 7; this.items = [];
    const best = [...this.scores].sort((a, b) => b[1] - a[1])[0];
    const name = best ? (best[0] >= 0 ? this.players.get(best[0])?.name : this.guestNames.get(-best[0])) ?? 'Someone' : 'Nobody';
    this.send(-1, { t: 'feast', winner: name, score: best?.[1] ?? 0 });
    this.k.gold += 60; this.kDirty = true;
    // the winner gets a prize
    if (best && best[0] >= 0) { const p = this.players.get(best[0]); if (p) this.send(p.id, { t: 'loot', g: rollGear(1, p.heir, p.lvl, this.shardCount()) }); }
  }

  private campsTick(t: number, kind: StepKind) {
    if (kind === 'feast' || kind === 'boss') return;
    // shard camps spawn when a hero gets close, and go away (to come back full) if everyone leaves
    for (const s of SHARDS) {
      const bit = 1 << s.heir;
      if ((this.k.shards & bit) || (this.campClear & bit)) continue;
      const near = [...this.players.values()].some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 48);
      if (!this.campUp.has(s.heir)) {
        if (!near) continue;
        this.campUp.add(s.heir);
        const order = SHARDS.indexOf(s);
        const level = Math.max(this.shardCount(), Math.floor(order / 3));
        const nTh = 3 + Math.min(5, level), nAr = 1 + Math.floor(level / 2), nGo = level >= 3 ? 1 + Math.floor((level - 3) / 3) : 0;
        const kinds = [...Array(nTh).fill(EK.thornling), ...Array(nAr).fill(EK.archer), ...Array(nGo).fill(EK.golem)];
        kinds.forEach((k, i) => { const a = (i / kinds.length) * Math.PI * 2; this.spawn(k, s.x + Math.cos(a) * 6.5, s.z + Math.sin(a) * 6.5, 'camp', { camp: s.heir }); });
        this.kDirty = true;
        continue;
      }
      const left = [...this.ents.values()].filter((e) => e.group === 'camp' && e.camp === s.heir).length;
      if (!left) { this.campClear |= bit; this.toast(`The ${s.name} is free! Grab it, and the treasure chest!`); this.dropLoot(s.x + 2.5, s.z + 2.5, Math.random() < 0.3 ? 2 : 1); this.kDirty = true; }
      else if (!near && ![...this.players.values()].some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 90)) {
        for (const e of [...this.ents.values()]) if (e.group === 'camp' && e.camp === s.heir) this.ents.delete(e.id);
        this.campUp.delete(s.heir);
      }
    }
    // walking into a free shard picks it up
    for (const p of this.players.values()) {
      if (p.dead) continue;
      for (const s of SHARDS) if (!(this.k.shards & (1 << s.heir)) && (this.campClear & (1 << s.heir)) && Math.hypot(p.x - s.x, p.z - s.z) < 2.6) this.tryShard(p);
    }
    // a few Thornlings roam the wilds (not in wars)
    if ((kind === 'shards' || kind === 'peace' || kind === 'ending' || kind === 'march') && t >= this.wildAt) {
      this.wildAt = t + 6;
      const wild = [...this.ents.values()].filter((e) => e.group === 'wild').length;
      if (wild < 4 + this.players.size * 2 && this.players.size) {
        const ps = [...this.players.values()];
        const p = ps[Math.floor(Math.random() * ps.length)];
        const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 20;
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (Math.hypot(x, z) > TOWN_R + 14 && Math.hypot(x, z) < 160 && !blocked(x, z, 0.5)) this.spawn(Math.random() < 0.25 ? EK.archer : EK.thornling, x, z, 'wild');
      }
    }
  }

  // ---------- enemies, soldiers, wolves, ballistas and the feast guests ----------
  private target(e: E, t: number): { x: number; z: number; r: number; id: number; kind: 'p' | 'e' | 'altar' | 'spot' | 'plot' } | null {
    const d = DEFS[e.kind];
    if (e.group === 'guest') return null;
    if (d.ally) {
      // allies go for the closest enemy near them (or near their owner)
      const owner = this.players.get(e.owner);
      const cx = e.kind === EK.wolf && owner ? owner.x : e.x, cz = e.kind === EK.wolf && owner ? owner.z : e.z;
      let best: E | null = null, bd = e.kind === EK.soldier ? 28 : e.kind === EK.ballista ? d.reach : 16;
      for (const f of this.ents.values()) {
        if (DEFS[f.kind].ally) continue;
        const dd = Math.hypot(f.x - cx, f.z - cz);
        if (dd < bd) { bd = dd; best = f; }
      }
      if (best) return { x: best.x, z: best.z, r: DEFS[best.kind].r, id: best.id, kind: 'e' };
      if (e.kind === EK.wolf && owner) return { x: owner.x, z: owner.z, r: 2.5, id: -1, kind: 'spot' };
      if (e.kind === EK.soldier) return { x: e.hx, z: e.hz, r: 0.5, id: -1, kind: 'spot' };
      return null;
    }
    // battering rams only care about buildings
    if (e.kind === EK.ram) {
      let id = -1, rd = Infinity;
      for (const p of PLOTS) { if (this.k.plots[p.id] < 0 || this.broken.has(p.id)) continue; const dd = Math.hypot(p.x - e.x, p.z - e.z); if (dd < rd) { rd = dd; id = p.id; } }
      if (id >= 0) return { x: PLOTS[id].x, z: PLOTS[id].z, r: PLOT_R, id, kind: 'plot' };
      return { x: ALTAR.x, z: ALTAR.z, r: 2.6, id: -1, kind: 'altar' };
    }
    // enemies: heroes and allies close by, otherwise the altar (wars), home (camps) or wandering
    const aggro = e.group === 'war' ? (e.kind === EK.golem || e.kind === EK.colossus ? 7 : e.kind === EK.wraith ? 26 : 13) : e.group === 'boss' ? 60 : 17;
    let best: { x: number; z: number; r: number; id: number; kind: 'p' | 'e' } | null = null, bd = aggro;
    for (const p of this.players.values()) {
      if (p.dead || (p.fly && p.y - heightAt(p.x, p.z) > 5)) continue;
      const dd = Math.hypot(p.x - e.x, p.z - e.z);
      if (dd < bd) { bd = dd; best = { x: p.x, z: p.z, r: 0.4, id: p.id, kind: 'p' }; }
    }
    for (const f of this.ents.values()) {
      if (!DEFS[f.kind].ally || f.kind === EK.guest) continue;
      const dd = Math.hypot(f.x - e.x, f.z - e.z);
      if (dd < bd) { bd = dd; best = { x: f.x, z: f.z, r: DEFS[f.kind].r, id: f.id, kind: 'e' }; }
    }
    if (best) return best;
    if (e.group === 'war') return { x: ALTAR.x, z: ALTAR.z, r: 2.6, id: -1, kind: 'altar' };
    if (e.group === 'camp' || e.group === 'road' || e.group === 'boss') return Math.hypot(e.x - e.hx, e.z - e.hz) > 3 ? { x: e.hx, z: e.hz, r: 0.5, id: -1, kind: 'spot' } : null;
    // wild ones wander
    if (t > e.tgtAt) { e.tgtAt = t + 5 + Math.random() * 5; e.hx = e.x + (Math.random() - 0.5) * 20; e.hz = e.z + (Math.random() - 0.5) * 20; }
    return { x: e.hx, z: e.hz, r: 1, id: -1, kind: 'spot' };
  }

  private moveEnt(e: E, tx: number, tz: number, speed: number, dt: number) {
    const [px, pz] = e.kind === EK.guest ? [tx, tz] : nextPoint(e.x, e.z, tx, tz);
    const dx = px - e.x, dz = pz - e.z, l = Math.hypot(dx, dz);
    if (l < 0.05) return;
    let a = Math.atan2(dx, dz);
    const r = DEFS[e.kind].r;
    const built = this.k.plots;
    const stepLen = speed * dt;
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const aa = a + off;
      const nx = e.x + Math.sin(aa) * stepLen, nz = e.z + Math.cos(aa) * stepLen;
      if (!blocked(nx, nz, r * 0.8, built)) { e.x = nx; e.z = nz; a = aa; break; }
    }
    e.yaw = a;
  }

  private entsTick(t: number, dt: number, kind: StepKind) {
    const feast = kind === 'feast';
    for (const e of [...this.ents.values()]) {
      if (!this.ents.has(e.id)) continue;
      const d = DEFS[e.kind];
      if (e.until && t >= e.until) { this.ents.delete(e.id); this.fx('poof', e.x, e.y, e.z); continue; }
      // knockback
      if (e.kbx || e.kbz) {
        const k = HEAVY.has(e.kind) ? 0.25 : 1;
        const nx = e.x + e.kbx * dt * 6 * k, nz = e.z + e.kbz * dt * 6 * k;
        if (!blocked(nx, nz, d.r * 0.8, this.k.plots)) { e.x = nx; e.z = nz; }
        e.kbx *= 0.82; e.kbz *= 0.82;
        if (Math.abs(e.kbx) + Math.abs(e.kbz) < 0.05) e.kbx = e.kbz = 0;
      }
      e.y = heightAt(e.x, e.z);
      if (e.burn > t && t >= e.burnNext) { e.burnNext = t + 0.5; this.chaining = true; this.hurtEnt(e, e.burnDmg, e.burnBy); this.chaining = false; if (!this.ents.has(e.id)) continue; }
      if (e.frozen > t) continue;
      if (e.kind === EK.wraith && t > e.special) this.wraithBlink(e, t);
      if (e.kind === EK.witch && t > e.special) this.witchHex(e, t);
      if (e.kind === EK.colossus && t > e.special) this.quake(e, t);
      if (e.kind === EK.guest) { this.guestTick(e, t, dt); continue; }
      if (e.kind === EK.king) { this.kingTick(e, t, dt); continue; }
      if (feast) continue;
      const tg = this.target(e, t);
      if (!tg) continue;
      const dist = Math.hypot(tg.x - e.x, tg.z - e.z);
      const reach = d.reach + tg.r;
      if (dist > reach || (tg.kind === 'spot')) {
        if (d.speed && (tg.kind !== 'spot' || dist > tg.r)) this.moveEnt(e, tg.x, tg.z, d.speed * e.speedMul * (e.kind === EK.soldier ? (tg.kind === 'spot' ? 0.8 : 1) * (this.crest('barracks', 1) ? 1.4 : 1) : 1), dt);
        continue;
      }
      e.yaw = Math.atan2(tg.x - e.x, tg.z - e.z);
      if (t < e.cd) continue;
      e.cd = t + d.cd;
      e.atk++;
      if (d.ranged) {
        const ty = tg.kind === 'p' ? (this.players.get(tg.id)?.y ?? 0) + 1.1 : heightAt(tg.x, tg.z) + 1;
        const oy = e.y + (e.kind === EK.ballista ? 1.2 : 1.4);
        const dx = tg.x - e.x, dy = ty - oy, dz = tg.z - e.z, l = Math.hypot(dx, dy, dz) || 1;
        const sp = e.kind === EK.ballista ? 46 : 26;
        this.projs.push({ kind: e.kind === EK.ballista ? PK.bolt : PK.enemyArrow, x: e.x, y: oy, z: e.z, vx: (dx / l) * sp, vy: (dy / l) * sp + 1.2, vz: (dz / l) * sp, life: 2, team: d.ally ? 1 : 0, owner: d.ally ? e.owner : -1, dmg: d.dmg, splash: 0, freeze: 0, hit: new Set() });
        continue;
      }
      if (tg.kind === 'plot') { this.hitPlot(tg.id, d.dmg); continue; }
      if (e.kind === EK.golem || e.kind === EK.colossus) {
        // a ground slam: hurts everyone close to where it lands
        this.fx('slam', tg.x, heightAt(tg.x, tg.z), tg.z, { r: 3 });
        this.areaHit(tg.x, tg.z, 3, d.dmg, 0, e);
        if (tg.kind === 'altar') this.hitAltar(d.dmg * 1.5);
        continue;
      }
      if (tg.kind === 'p') { const p = this.players.get(tg.id); if (p) this.hurtPlayer(p, d.dmg, e); }
      else if (tg.kind === 'e') { const f = this.ents.get(tg.id); if (f) this.hurtEnt(f, d.dmg * (d.ally && e.owner >= 0 ? this.dmgMulOf(e.owner) : 1) * (e.kind === EK.soldier ? (this.crest('barracks', 1) ? 2 : 1) * this.armory() : 1), d.ally ? e.owner : -1); }
      else if (tg.kind === 'altar') this.hitAltar(d.dmg);
      // the Thorn Knight's thorn burst
      if (e.kind === EK.knight && t > e.special) { e.special = t + 6; this.burst(e, 10, 22, 18); }
    }
  }

  private armory() { return this.crest('forge', 1) ? 1.4 : 1; }

  /** Fog Wraiths vanish and come back behind a hero. */
  private wraithBlink(e: E, t: number) {
    e.special = t + 4 + Math.random() * 2;
    let best: P | null = null, bd = 24;
    for (const p of this.players.values()) { if (p.dead || p.fly) continue; const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; best = p; } }
    if (!best || bd < 3) return;
    const x = best.x - Math.sin(best.yaw) * 2, z = best.z - Math.cos(best.yaw) * 2;
    if (blocked(x, z, 0.5, this.k.plots)) return;
    this.fx('poof', e.x, e.y, e.z);
    e.x = x; e.z = z; e.cd = t + 0.7;
    this.fx('poof', x, heightAt(x, z), z);
  }

  /** The Briar Witch plants thorn circles under everyone and calls Thornlings. */
  private witchHex(e: E, t: number) {
    e.special = t + 6; e.atk++;
    const near = [...this.players.values()].filter((p) => !p.dead && Math.hypot(p.x - e.x, p.z - e.z) < 32);
    for (const p of near.slice(0, 5)) this.warnZone(p.x, p.z, 3.4, 30, 1.15, t);
    if (++e.summoned % 2 === 0 && this.foes(1).length < 40) for (let i = 0; i < 3; i++) this.spawn(EK.thornling, e.x + Math.cos(i * 2) * 3, e.z + Math.sin(i * 2) * 3, e.group);
  }

  /** The Iron Colossus stamps: a big quake around it, then a ring of rocks further out. */
  private quake(e: E, t: number) {
    const near = [...this.players.values()].some((p) => !p.dead && Math.hypot(p.x - e.x, p.z - e.z) < 16);
    e.special = t + (near ? 6.5 : 2);
    if (!near) return;
    e.atk++;
    this.warnZone(e.x, e.z, 7, 45, 1.3, t);
    const off = Math.random() * 6;
    for (let i = 0; i < 6; i++) this.warnZone(e.x + Math.cos(off + i * 1.047) * 11, e.z + Math.sin(off + i * 1.047) * 11, 3, 32, 2.1, t);
  }

  private warnZone(x: number, z: number, r: number, dmg: number, secs: number, t: number) {
    this.zones.push({ x, z, r, dmg, next: t + secs, until: t + secs + 0.1, owner: -2, every: 5, warnAt: t });
    this.fx('warn', x, heightAt(x, z), z, { r });
  }

  private dmgMulOf(id: number) { const p = this.players.get(id); return p ? this.dmgMul(p) : 1; }

  private hitAltar(dmg: number) {
    if (this.sub !== 'wave' && this.sub !== 'rest') return;
    this.altar -= dmg;
    this.kDirty = true;
    if (this.altar <= 0) {
      this.altar = 0;
      this.sub = 'lost'; this.endAt = this.now() + 8;
      this.toast('💔 The Crown Altar has fallen! The shards are safe in Maren\'s hands... try again.');
      this.fx('lose', 0, 0, 0);
      this.clearGroup('war');
    } else if (this.now() - this.lastWarnAt > 8) {
      this.lastWarnAt = this.now();
      this.toast('⚠️ The Crown Altar is under attack!');
    }
  }

  /** Enemy damage in a circle: heroes and allies. */
  private areaHit(x: number, z: number, r: number, dmg: number, _push: number, from: E) {
    for (const p of this.players.values()) if (Math.hypot(p.x - x, p.z - z) < r + 0.4 && Math.abs(p.y - heightAt(x, z)) < 3) this.hurtPlayer(p, dmg);
    for (const f of [...this.ents.values()]) if (DEFS[f.kind].ally && f.kind !== EK.guest && f !== from && Math.hypot(f.x - x, f.z - z) < r + DEFS[f.kind].r) this.hurtEnt(f, dmg, -1);
  }

  private burst(e: E, n: number, speed: number, dmg: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      this.projs.push({ kind: PK.thorn, x: e.x, y: e.y + 1.2, z: e.z, vx: Math.sin(a) * speed, vy: 0, vz: Math.cos(a) * speed, life: 1.6, team: 0, owner: -1, dmg, splash: 0, freeze: 0, hit: new Set() });
    }
    this.fx('burst', e.x, e.y + 1, e.z);
  }

  private kingTick(e: E, t: number, dt: number) {
    if (this.sub !== 'fight') { e.yaw = 0; return; }
    const d = DEFS[e.kind];
    const frac = e.hp / e.max;
    // summons at 70% and 40%
    if (this.kingPhase === 0 && frac < 0.7 || this.kingPhase === 1 && frac < 0.4) {
      this.kingPhase++;
      this.toast(this.kingPhase === 1 ? 'The Hollow King: "Thorns, protect me!"' : 'The Hollow King: "Stop... please... I can\'t control them!"');
      for (let i = 0; i < 3 + this.players.size; i++) { const a = (i / 6) * Math.PI * 2; this.spawn(i % 3 === 2 ? EK.archer : EK.thornling, e.x + Math.cos(a) * 8, e.z + Math.sin(a) * 8 + 6, 'boss'); }
      if (this.kingPhase === 2) this.spawn(EK.golem, e.x, e.z + 14, 'boss');
    }
    // at the end he can't hold the crown back: thorn circles under everyone
    if (frac < 0.4 && t > e.summoned) { e.summoned = t + 5.5; for (const p of this.players.values()) if (!p.dead) { this.warnZone(p.x, p.z, 3, 30, 1.2, t); this.warnZone(p.x + (Math.random() - 0.5) * 9, p.z + (Math.random() - 0.5) * 9, 3, 30, 1.6, t); } }
    // thorn waves
    if (t > e.special) { e.special = t + (frac < 0.4 ? 3.6 : 5); this.burst(e, frac < 0.4 ? 20 : 14, 15, 22); }
    const tg = this.target(e, t);
    if (!tg || tg.kind !== 'p' && tg.kind !== 'e') { this.moveEnt(e, e.hx, e.hz, d.speed, dt); return; }
    const dist = Math.hypot(tg.x - e.x, tg.z - e.z);
    e.yaw = Math.atan2(tg.x - e.x, tg.z - e.z);
    // the big sword slam: a warning circle, then a blast a second later
    const pending = this.zones.find((z) => z.owner === -2 && z.r === 4.5);
    if (dist < 9 && !pending && t > e.cd) {
      e.cd = t + d.cd + 1.2;
      e.atk++;
      this.zones.push({ x: tg.x, z: tg.z, r: 4.5, dmg: d.dmg * 1.6, next: t + 1.1, until: t + 1.2, owner: -2, every: 5, warnAt: t });
      this.fx('warn', tg.x, heightAt(tg.x, tg.z), tg.z, { r: 4.5 });
    } else if (dist > d.reach) this.moveEnt(e, tg.x, tg.z, d.speed, dt);
  }

  private guestTick(e: E, t: number, dt: number) {
    const s = this.step();
    if (this.sub !== 'play') return;
    let tx = RING.x, tz = RING.z;
    if (s.feast === 'catch') {
      let bd = Infinity;
      for (const it of this.items) { const dd = Math.hypot(it.x - e.x, it.z - e.z) + (it.id % 5); if (dd < bd) { bd = dd; tx = it.x; tz = it.z; } }
      if (bd === Infinity) return;
    } else {
      tx += Math.sin(t + e.id) * 1.5; tz += Math.cos(t * 0.7 + e.id) * 1.5;
      // shove a hero out of the ring now and then
      if (t > e.cd) {
        for (const p of this.players.values()) {
          const dd = Math.hypot(p.x - e.x, p.z - e.z);
          if (dd < 1.8 && dd > 0.01) { this.send(p.id, { t: 'kb', vx: ((p.x - e.x) / dd) * 9, vz: ((p.z - e.z) / dd) * 9 }); e.cd = t + 2.2; e.atk++; break; }
        }
      }
    }
    const speed = DEFS[e.kind].speed * (0.8 + 0.1 * ((e.id * 7) % 3));
    this.moveEnt(e, tx, tz, speed, dt);
  }

  private projTick(dt: number) {
    const keep: Proj[] = [];
    for (const p of this.projs) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === PK.arrow || p.kind === PK.enemyArrow || p.kind === PK.tower) p.vy -= 4 * dt;
      p.life -= dt;
      let gone = p.life <= 0 || p.y < heightAt(p.x, p.z) - 0.2;
      if (!gone && p.team === 1) {
        if (p.dmg <= 0) {
          // feast shots bump people
          if (this.step().kind === 'feast') for (const q of this.players.values()) {
            if (q.id === p.owner || Math.hypot(q.x - p.x, q.z - p.z) > 1 || Math.abs(q.y + 1 - p.y) > 1.4) continue;
            const l = Math.hypot(p.vx, p.vz) || 1;
            this.send(q.id, { t: 'kb', vx: (p.vx / l) * 9, vz: (p.vz / l) * 9 });
            gone = true; break;
          }
          if (!gone) for (const [g] of this.guestNames) { const e = this.ents.get(g); if (e && Math.hypot(e.x - p.x, e.z - p.z) < 1) { const l = Math.hypot(p.vx, p.vz) || 1; e.kbx += (p.vx / l) * 7; e.kbz += (p.vz / l) * 7; gone = true; } }
        } else for (const e of this.ents.values()) {
          if (DEFS[e.kind].ally || p.hit.has(e.id)) continue;
          const r = DEFS[e.kind].r + 0.45;
          const tall = TALL.has(e.kind) || e.kind === EK.king;
          const cy = e.y + (TALL.has(e.kind) ? 2 : e.kind === EK.king ? 1.6 : 1);
          if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 < r * r && Math.abs(cy - p.y) < (tall ? 2.6 : 1.4)) {
            p.hit.add(e.id);
            if (p.freeze) e.frozen = Math.max(e.frozen, this.now() + p.freeze);
            this.hurtEnt(e, p.dmg, p.owner);
            if (p.splash) { this.fx('slam', p.x, heightAt(p.x, p.z), p.z, { r: p.splash }); for (const f of this.foes(1)) if (f !== e && Math.hypot(f.x - p.x, f.z - p.z) < p.splash) this.hurtEnt(f, p.dmg * 0.7, p.owner); }
            gone = true; break;
          }
        }
      } else if (!gone) {
        for (const q of this.players.values()) {
          if (q.dead || (q.x - p.x) ** 2 + (q.z - p.z) ** 2 > 0.7 || Math.abs(q.y + 1 - p.y) > 1.3) continue;
          this.hurtPlayer(q, p.dmg); gone = true; break;
        }
        if (!gone) for (const e of this.ents.values()) {
          if (!DEFS[e.kind].ally || e.kind === EK.guest || (e.x - p.x) ** 2 + (e.z - p.z) ** 2 > (DEFS[e.kind].r + 0.3) ** 2) continue;
          this.hurtEnt(e, p.dmg, -1); gone = true; break;
        }
      }
      if (!gone) keep.push(p);
    }
    this.projs = keep;
  }

  private zoneTick(t: number) {
    this.zones = this.zones.filter((z) => {
      const lead = z.follow === undefined ? undefined : this.players.get(z.follow);
      if (lead) { z.x = lead.x; z.z = lead.z; }
      if (t >= z.next) {
        z.next = t + z.every;
        if (z.follow !== undefined) this.fx('nova', z.x, heightAt(z.x, z.z), z.z, { r: z.r });
        if (z.owner === -2) {
          // the Hollow King's slam lands
          this.fx('slam', z.x, heightAt(z.x, z.z), z.z, { r: z.r });
          for (const p of this.players.values()) if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) this.hurtPlayer(p, z.dmg);
          for (const f of [...this.ents.values()]) if (DEFS[f.kind].ally && f.kind !== EK.guest && Math.hypot(f.x - z.x, f.z - z.z) < z.r) this.hurtEnt(f, z.dmg, -1);
        } else {
          for (const e of [...this.ents.values()]) if (!DEFS[e.kind].ally && Math.hypot(e.x - z.x, e.z - z.z) < z.r + DEFS[e.kind].r) { if (z.freeze) e.frozen = Math.max(e.frozen, t + (HEAVY.has(e.kind) ? z.freeze * 0.4 : z.freeze)); this.hurtEnt(e, z.dmg, z.owner); }
        }
      }
      return t < z.until;
    });
  }

  private towersTick(t: number) {
    for (const pl of PLOTS) {
      if (this.k.plots[pl.id] !== BK.tower || this.broken.has(pl.id)) continue;
      const lv = this.lv(pl.id), pw = power(lv);
      if (t < (this.towerCd.get(pl.id) ?? 0)) continue;
      let best: E | null = null, bd = 26 + 4 * pw;
      for (const e of this.ents.values()) {
        if (DEFS[e.kind].ally) continue;
        const d = Math.hypot(e.x - pl.x, e.z - pl.z);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) continue;
      this.towerCd.set(pl.id, t + (lv === 3 ? 1.9 : 1.1) * (this.act.has(ORD.fire) ? 0.5 : 1));
      const oy = 8.5, ty = best.y + 1;
      const dx = best.x - pl.x, dy = ty - oy, dz = best.z - pl.z, l = Math.hypot(dx, dy, dz) || 1;
      this.projs.push({ kind: lv === 2 ? PK.ice : lv === 3 ? PK.ball : PK.tower, x: pl.x, y: oy, z: pl.z, vx: (dx / l) * 44, vy: (dy / l) * 44 + 1.5, vz: (dz / l) * 44, life: 1.5, team: 1, owner: -1, dmg: 30 * pw * (1 + 0.12 * Math.min(3.4, this.strength('forge'))) * this.armory(), splash: lv === 3 ? 4.5 : 0, freeze: lv === 2 ? 0.9 : 0, hit: new Set() });
    }
  }

  // ---------- what friends see ----------
  kState(): KState {
    const s = this.step();
    const king = [...this.ents.values()].find((e) => e.kind === EK.king);
    let vote: KState['vote'] = null;
    if (this.voteKind) {
      const d = this.voteKind === 'council' ? DECREES[s.council ?? 0] : CHOICE;
      let a = 0, b = 0;
      for (const v of this.votes.values()) (v ? b++ : a++);
      vote = { q: d.q, a: d.a, b: d.b, n: [a, b] };
    }
    const names = (id: number) => (id >= 0 ? this.players.get(id)?.name : this.guestNames.get(-id)) ?? '?';
    let camps = 0;
    for (const c of this.campUp) camps |= 1 << c;
    return {
      step: this.k.step, sub: this.sub, endAt: this.endAt, prog: s.kind === 'shards' ? this.shardCount() : s.kind === 'peace' ? this.builtThisSeason : this.prog, need: s.need ?? 0,
      wood: this.k.wood, stone: this.k.stone, gold: this.k.gold, plots: this.k.plots, shards: this.k.shards, camps: camps | (this.campClear << 8),
      altar: Math.round(this.altar), altarMax: this.altarMax, wave: this.wave, waves: s.kind === 'war' ? s.need ?? 3 : 0, decrees: this.k.decrees, ending: this.k.ending,
      griffins: this.griffins(), down: [...this.down.keys()], vote, scores: [...this.scores].sort((a, b) => b[1] - a[1]).map(([id, v]) => [names(id), v]),
      boss: king ? Math.round((king.hp / king.max) * 100) : -1, free: this.freeHeirs(),
      lv: this.k.lv ?? [], broken: [...this.broken], orders: this.offers, act: [...this.act], next: this.countKinds(this.nextWave), lane: this.lane, omen: this.omen(), off: this.off(),
    };
  }

  private countKinds(q: number[]) { const m = new Map<number, number>(); for (const v of q) m.set(v, (m.get(v) ?? 0) + 1); return [...m].flat(); }

  /** The vote this player made (so their screen can show it). */
  myVote(id: number) { return this.votes.get(id); }

  snapshot(): Extract<ToFriend, { t: 's' }> {
    const r = (v: number) => Math.round(v * 100);
    const t = this.now();
    const ps: number[] = [];
    for (const p of this.players.values()) ps.push(p.id, p.heir, r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.pitch), Math.round(p.hp), this.maxHp(p), p.swing, p.dead ? 1 : 0, p.fly, p.sp, (p.buff > t ? 1 : 0) | (p.safe > t ? 2 : 0), this.hasPower(p) ? Math.floor(p.crown) : -1);
    const es: number[] = [];
    for (const e of this.ents.values()) es.push(e.id, e.kind, r(e.x), r(e.y), r(e.z), r(e.yaw), Math.max(0, Math.round((e.hp / e.max) * 100)), e.atk, e.frozen > t ? 1 : 0);
    const pr: number[] = [];
    for (const p of this.projs) pr.push(p.kind, r(p.x), r(p.y), r(p.z), r(Math.atan2(p.vx, p.vz)), r(Math.atan2(p.vy, Math.hypot(p.vx, p.vz))));
    const it: number[] = [];
    for (const i of this.items) it.push(i.id, i.kind, r(i.x), r(i.z));
    return { t: 's', time: t, ps, es, pr, it };
  }

  save(): Kingdom { return { ...this.k, plots: [...this.k.plots], decrees: [...this.k.decrees], lv: [...(this.k.lv ?? [])] }; }
}

export { STEPS, KEEP_Y, CAMP_R };
