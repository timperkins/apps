// Cook's rules. The host's game runs this (solo games too); friends send their position and what they do,
// and get snapshots, block changes and their own bakery's numbers back. No DOM, so it can run headless.
import { personName } from '../../hub/people';
import type { Character } from '../../hub/character';
import {
  B, D, DIG_FLOOR, GY, H, HOUSES, PLAZA, PLOTS, RIVAL_SPOTS, TOWN_SHOP, W, World, atTownShop, rivalAt, dirOf, findPath, inBox, inTownShop, isCrop, isDecor, isDoor,
  mulberry, overlaps, raycast, standable, type Plot,
} from './world';
import {
  COLORS, CRAFTS, CROPS, FIRST, FOODS, GOALS, ITEM, JOBS, LAST, RECIPE, RECIPES, RIVALS, SHOP, USED_TO_BE, WAGE_EVERY,
  UPGRADES, WEAPONS, add, farmEvery, has, isItem, itemForBlock, noUps, priceOf, type Inv, type ItemId, type Job, type UpId, type Ups,
} from './data';

export const STEP = 1 / 20;
export const MAX_PLAYERS = 6;
export const REACH = 7;
export type Phase = 'lobby' | 'play' | 'end';
export const NPC_KIND = { villager: 0, worker: 1, guard: 2, dragon: 3, baker: 4, keeper: 5 } as const;

// ---------- messages ----------
export type PSnap = [id: number, x: number, y: number, z: number, yaw: number, pitch: number, held: number, loot: number];
export type NSnap = [id: number, kind: number, x: number, y: number, z: number, yaw: number, look: number, icon: string, label: string];
export type OSnap = [idx: number, recipe: number, frac: number];
export interface WorkerInfo { id: number; name: string; job: Job; stars: number; wage: number; past: string; status: string; mode: 'me' | 'chest'; recipe: ItemId | 'auto'; payIn: number }
export interface Seeker { id: number; name: string; stars: number; wage: number; past: string }
export interface MeState {
  plot: number; inv: Inv; em: number; loot: number; open: boolean; menu: ItemId[]; workers: WorkerInfo[];
  flowers: number; sign: boolean; missing: string[]; unreachable: boolean; served: number; up: Ups; decor: number;
}
export interface BoardRow { id: number; name: string; look?: Character; color: number; bot: boolean; plot: number; em: number; served: number; workers: number }
export type Act =
  | { k: 'place'; x: number; y: number; z: number; item: ItemId; dir: number }
  | { k: 'break'; x: number; y: number; z: number }
  | { k: 'use'; x: number; y: number; z: number; item: ItemId | null }
  | { k: 'craft'; id: string }
  | { k: 'buy'; id: string }
  | { k: 'upgrade'; id: UpId }
  | { k: 'hit'; item: ItemId; yaw: number; pitch: number }
  | { k: 'cook'; i: number; r: ItemId }
  | { k: 'put'; i: number; item: ItemId; n: number }
  | { k: 'take'; i: number; item: ItemId; n: number }
  | { k: 'putAll'; i: number }
  | { k: 'hire'; npc: number; job: Job }
  | { k: 'fire'; w: number }
  | { k: 'mode'; w: number; mode: 'me' | 'chest' }
  | { k: 'recipe'; w: number; r: ItemId | 'auto' }
  | { k: 'menu'; food: ItemId; on: boolean }
  | { k: 'goal'; g: number }
  | { k: 'start' }
  | { k: 'bot'; add: boolean }
  | { k: 'keep' };
export type ToHost =
  | { t: 'hi'; name: string; look?: Character }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; held: number; n: number }
  | { t: 'a'; a: Act };
export type ToFriend =
  | { t: 'welcome'; id: number; seed: number; edits: number[]; doors: number[]; chests: [number, Inv][]; rchests: [number, number][] }
  | { t: 's'; T: number; p: PSnap[]; n: NSnap[]; o: OSnap[] }
  | { t: 'b'; e: number[]; d: number[] }
  | { t: 'me'; me: MeState }
  | { t: 'board'; list: BoardRow[]; phase: Phase; goal: number; winner: string; seekers: Seeker[] }
  | { t: 'chest'; i: number; inv: Inv }
  | { t: 'rchest'; i: number; n: number }
  | { t: 'toast'; text: string; snd?: string }
  | { t: 'tp'; x: number; y: number; z: number; n: number }
  | { t: 'stat'; label: string; n: number }
  | { t: 'full' };

const r2 = (v: number) => Math.round(v * 100) / 100;
const dist = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => Math.hypot(ax - bx, ay - by, az - bz);
const FOOD_IDX = (id: ItemId) => RECIPES.findIndex((r) => r.id === id);
export const HELD_IDS = Object.keys(ITEM) as ItemId[];

// ---------- people walking about ----------
interface Mover {
  x: number; y: number; z: number; yaw: number;
  path: [number, number, number][] | null; pi: number;
  /** No path: walk straight there (through walls). Workers do this so they never just stand around. */
  ghost: { x: number; y: number; z: number } | null;
  speed: number;
  goalKey: string;
  repathT: number;
}
const mover = (x: number, y: number, z: number, speed: number): Mover => ({ x, y, z, yaw: 0, path: null, pi: 0, ghost: null, speed, goalKey: '', repathT: 0 });

interface Player {
  id: number; name: string; look?: Character; color: number; bot: boolean; plot: number;
  x: number; y: number; z: number; yaw: number; pitch: number; held: number;
  inv: Inv; em: number; loot: number; lootFrom: number; served: number; stolen: number;
  open: boolean; menu: Set<ItemId>; tpN: number; dirty: boolean;
  up: Ups; hitT: number; safeT: number;
  brain: Brain | null;
}

type NpcRole = 'wander' | 'customer' | 'seeker' | 'worker' | 'guard' | 'baker' | 'keeper';
interface Npc {
  id: number; kind: number; role: NpcRole; m: Mover; look: number; icon: string; label: string;
  // customers
  bakery?: number; // plot index, or 100 + rival index
  want?: ItemId; wait?: number; cstate?: 'go' | 'wait' | 'leave'; spot?: [number, number, number];
  // seekers and workers
  name?: string; stars?: number; wage?: number; past?: string;
  owner?: number; job?: Job; status?: string; mode?: 'me' | 'chest'; recipe?: ItemId | 'auto'; payT?: number;
  task?: string; taskT?: number; carry?: Inv; timer?: number; target?: number; cookOven?: number;
  // guards
  rival?: number; chase?: number; lostT?: number; home?: [number, number, number][];
  idleT?: number; atRegister?: boolean;
  /** Bonked by a weapon: stands still seeing stars until then. */
  stunT?: number;
}

interface BakeryScan {
  registers: [number, number, number][]; ovens: number[]; chests: number[]; menus: number; signs: number; flowers: number; farmland: number[]; doors: number; decor: number;
}

interface Brain {
  level: number; step: number; t: number; mat: number; heistT: number; heist: number; task: string;
}

export class Host {
  w: World;
  phase: Phase = 'lobby';
  goal = 1; // index into GOALS
  winner = '';
  T = 0;
  players = new Map<number, Player>();
  npcs = new Map<number, Npc>();
  chests = new Map<number, Inv>(); // storage chests in the lots
  rchests = new Map<number, number>(); // emeralds in the rival bakeries' chests
  ovens = new Map<number, { until: number; total: number; r: ItemId; by: number; worker: number }>();
  scans: BakeryScan[] = PLOTS.map(() => ({ registers: [], ovens: [], chests: [], menus: 0, signs: 0, flowers: 0, farmland: [], doors: 0, decor: 0 }));
  unreachable = new Map<number, number>(); // plot → until when customers can't find the register
  private nextNpc = 1;
  private edits: number[] = [];
  private doorEdits: number[] = [];
  private allEdits = new Map<number, number>();
  private npcDoors = new Map<number, number>();
  private custT = 3; private seekT = 2; private scanT = 0; private boardT = 0; private growT = 0; private refillT = 0; private treeT = 0;
  private rnd: () => number;
  /** Where messages go. fast: the fast lane. */
  out: (id: number, m: ToFriend, fast?: boolean) => void = () => {};
  /** Something happened worth a profile stat. */
  onStat: (id: number, label: string, n: number) => void = () => {};

  constructor(public seed: number) {
    this.w = new World(seed);
    this.rnd = mulberry(seed ^ 0x5eed);
    this.w.onChange = (x, y, z) => {
      const i = this.w.idx(x, y, z), b = this.w.data[i];
      this.edits.push(i, b);
      this.allEdits.set(i, b);
    };
    this.w.onDoor = (i) => {
      const d = this.w.doors.get(i);
      this.doorEdits.push(i, d ? d.dir : -1, d?.open ? 1 : 0);
    };
    for (const rv of RIVAL_SPOTS) for (const c of rv.chests) this.rchests.set(this.w.idx(c.x, c.y, c.z), Math.ceil(RIVALS[rv.i].cap / rv.chests.length / 2));
    // rival bakers, protectors and a few villagers out for a walk
    for (const rv of RIVAL_SPOTS) {
      const def = RIVALS[rv.i];
      this.spawnNpc('baker', NPC_KIND.baker, rv.register.x + 0.5, GY, rv.register.z - rv.face + 0.5, 1.5, { rival: rv.i, label: def.name });
      const home: [number, number, number][] = [
        [rv.x0 + 2, GY, rv.z0 + 2], [rv.x0 + rv.size - 3, GY, rv.z0 + rv.size - 3], [rv.x0 + 2, 10, rv.z0 + 3], [rv.x0 + rv.size - 3, 10, rv.z0 + rv.size - 3],
      ];
      for (let g = 0; g < def.guards; g++) {
        const h = home[g % home.length];
        this.spawnNpc('guard', NPC_KIND.guard, h[0] + 0.5, h[1], h[2] + 0.5, def.speed, { rival: rv.i, home, label: `${def.name} protector`, icon: '🛡️' });
      }
      if (rv.i === 4) this.spawnNpc('guard', NPC_KIND.dragon, rv.x0 + 5.5, GY + 2, rv.z0 + 5.5, 4.6, { rival: rv.i, home, label: 'Ember the bakery dragon', icon: '🐉' });
    }
    // the shopkeeper of the Town Shop
    this.spawnNpc('keeper', NPC_KIND.keeper, TOWN_SHOP.keeper.x + 0.5, GY, TOWN_SHOP.keeper.z + 0.5, 1.5, { label: 'Town Shop: furniture, upgrades, weapons', icon: '🛒' });
    for (let i = 0; i < 5; i++) { const h = HOUSES[i % HOUSES.length]; this.spawnNpc('wander', NPC_KIND.villager, h.door.x + 0.5, GY, h.door.z + (h.z0 < 95 ? 1.5 : -0.5), 1.8, {}); }
    for (let i = 0; i < 2; i++) this.spawnSeeker();
  }

  /** Everything to remember about this town (the blocks are kept as changes to the town the seed makes). Friends who joined are left out. */
  keep() {
    const { w, rnd: _r, out: _o, onStat: _s, edits: _e, doorEdits: _d, players, ...rest } = this;
    const mine = new Map([...players].filter(([id, p]) => id === 0 || p.bot));
    return { ...rest, players: mine, allEdits: this.allEdits, doors: new Map(w.doors) };
  }
  /** Puts a kept town back into a new one made from the same seed. */
  restore(k: ReturnType<Host['keep']>) {
    const { doors, ...rest } = k;
    for (const [i, b] of rest.allEdits) { const c = this.w.xyz(i); this.w.set(c.x, c.y, c.z, b); }
    this.w.doors.clear();
    for (const [i, d] of doors) this.w.setDoor(i, d.dir, d.open);
    Object.assign(this, rest);
    for (const n of [...this.npcs.values()]) if (n.role === 'worker' && n.owner !== undefined && !this.players.has(n.owner)) this.npcs.delete(n.id);
    this.edits = []; this.doorEdits = [];
    const p = this.players.get(0);
    if (p) { p.dirty = true; this.out(0, this.welcome(0)); }
    this.boardT = 0;
  }

  private spawnNpc(role: NpcRole, kind: number, x: number, y: number, z: number, speed: number, extra: Partial<Npc>): Npc {
    const n: Npc = { id: this.nextNpc++, kind, role, m: mover(x, y, z, speed), look: Math.floor(this.rnd() * 100000), icon: '', label: '', ...extra };
    this.npcs.set(n.id, n);
    return n;
  }
  private spawnSeeker() {
    const stars = [1, 2, 2, 3, 3, 3, 4, 4, 5][Math.floor(this.rnd() * 9)];
    const name = `${FIRST[Math.floor(this.rnd() * FIRST.length)]} ${LAST[Math.floor(this.rnd() * LAST.length)]}`;
    const x = PLAZA.x + (this.rnd() - 0.5) * 8, z = PLAZA.z - 7 + (this.rnd() - 0.5) * 3;
    this.spawnNpc('seeker', NPC_KIND.villager, x, GY, z, 1.8, {
      name, stars, wage: 2 + stars * 2 + Math.floor(this.rnd() * 3), past: USED_TO_BE[Math.floor(this.rnd() * USED_TO_BE.length)],
      icon: '📜', label: `${name} ${'★'.repeat(stars)}`,
    });
  }

  // ---------- players ----------
  freePlot() { for (let i = 0; i < PLOTS.length; i++) if (![...this.players.values()].some((p) => p.plot === i)) return i; return -1; }
  addPlayer(id: number, name: string, bot = false, level = 1, look?: Character): Player | null {
    const plot = this.freePlot();
    if (plot < 0) return null;
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = plot % COLORS.length; if (used.has(color)) color = [0, 1, 2, 3, 4, 5].find((c) => !used.has(c)) ?? 0;
    const s = PLOTS[plot].spawn;
    const p: Player = {
      id, name: name.slice(0, 16) || 'Baker', look, color, bot, plot, x: s.x, y: GY, z: s.z, yaw: PLOTS[plot].face === 1 ? 0 : Math.PI, pitch: 0, held: -1,
      inv: { planks: 48, brick: 32, glass: 16, cobble: 16, log: 4, register: 1, menu: 1, oven: 1, chest: 1, door: 1, ladder: 6, hoe: 1, wheat: 6, carrot: 4 },
      em: 20, loot: 0, lootFrom: -1, served: 0, stolen: 0, open: true, menu: new Set(FOODS), tpN: 0, dirty: true, up: noUps(), hitT: 0, safeT: 0,
      brain: bot ? { level, step: 0, t: 0, mat: [B.BRICK, B.PLANKS, B.STONE_BRICK, B.WOOL_WHITE, B.WOOL_PINK][id % 5], heistT: 60 + this.rnd() * 60, heist: -1, task: 'build' } : null,
    };
    this.players.set(id, p);
    if (!bot) this.out(id, this.welcome(id));
    this.boardT = 0;
    return p;
  }
  removePlayer(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    for (const n of [...this.npcs.values()]) if (n.role === 'worker' && n.owner === id) this.quit(n, '');
    this.players.delete(id);
    this.boardT = 0;
  }
  addBot(level: number) {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = personName(used);
    let id = 100; while (this.players.has(id)) id++;
    return this.addPlayer(id, name, true, level);
  }
  removeBot() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    if (bots.length) this.removePlayer(bots[bots.length - 1].id);
  }
  welcome(id: number): ToFriend {
    const edits: number[] = [];
    for (const [i, b] of this.allEdits) edits.push(i, b);
    const doors: number[] = [];
    for (const [i, d] of this.w.doors) doors.push(i, d.dir, d.open ? 1 : 0);
    return { t: 'welcome', id, seed: this.seed, edits, doors, chests: [...this.chests], rchests: [...this.rchests] };
  }
  setPos(id: number, m: Extract<ToHost, { t: 'p' }>) {
    const p = this.players.get(id);
    if (!p || p.bot || m.n !== p.tpN) return;
    if (![m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) return;
    p.x = Math.max(0, Math.min(W, m.x)); p.y = Math.max(0, Math.min(H + 4, m.y)); p.z = Math.max(0, Math.min(D, m.z));
    p.yaw = m.yaw; p.pitch = m.pitch; p.held = m.held | 0;
  }
  private tp(p: Player, x: number, y: number, z: number) {
    p.x = x; p.y = y; p.z = z; p.tpN++;
    if (!p.bot) this.out(p.id, { t: 'tp', x, y, z, n: p.tpN });
    else if (p.brain) { const m = this.botMovers.get(p.id); if (m) { m.x = x; m.y = y; m.z = z; m.path = null; m.ghost = null; m.goalKey = ''; } }
  }
  toast(id: number, text: string, snd?: string) { const p = this.players.get(id); if (p && !p.bot) this.out(id, { t: 'toast', text, snd }); }
  toastAll(text: string, snd?: string) { for (const p of this.players.values()) if (!p.bot) this.out(p.id, { t: 'toast', text, snd }); }

  // ---------- who may build where ----------
  ownerOfLot(x: number, z: number): number { for (let i = 0; i < PLOTS.length; i++) if (inBox(PLOTS[i].lot, x, z)) return i; return -1; }
  canBuild(p: Player, x: number, y: number, z: number) {
    const pl = PLOTS[p.plot];
    if (!pl || y >= H - 1) return false;
    if (inBox(pl.patch, x, z)) return y >= DIG_FLOOR;
    if (inBox(pl.lot, x, z)) return y >= 15;
    return false;
  }
  private inRival(x: number, y: number, z: number) { for (const rv of RIVAL_SPOTS) if (inBox(rv.box, x, z) && y >= 8 && y <= 26) return rv.i; return -1; }
  private nearPlayer(p: Player, x: number, y: number, z: number, r = REACH + 1.5) { return p.bot || dist(p.x, p.y + 1.6, p.z, x + 0.5, y + 0.5, z + 0.5) <= r; }
  private bodyIn(x: number, y: number, z: number) {
    for (const p of this.players.values()) if (overlaps(x, y, z, p.x, p.y, p.z)) return true;
    return false;
  }

  // ---------- actions ----------
  act(id: number, a: Act) {
    const p = this.players.get(id);
    if (!p || !a || typeof a !== 'object') return;
    const w = this.w;
    const isHost = id === 0;
    switch (a.k) {
      case 'start': if (isHost && this.phase === 'lobby') { this.phase = 'play'; this.toastAll('The bakeries are open! Build, bake and sell.', 'go'); this.boardT = 0; } return;
      case 'goal': if (isHost && this.phase === 'lobby') { this.goal = Math.max(0, Math.min(GOALS.length - 1, a.g | 0)); this.boardT = 0; } return;
      case 'bot': if (isHost && this.phase === 'lobby') { if (a.add) this.addBot(this.botLevel); else this.removeBot(); } return;
      case 'keep': if (isHost && this.phase === 'end') { this.phase = 'play'; this.goal = GOALS.length - 1; this.winner = ''; this.boardT = 0; } return;
    }
    if (this.phase === 'end') return;
    const x = Math.floor((a as { x?: number }).x ?? 0), y = Math.floor((a as { y?: number }).y ?? 0), z = Math.floor((a as { z?: number }).z ?? 0);
    switch (a.k) {
      case 'place': {
        if (this.phase !== 'play' || !isItem(a.item) || !has(p.inv, a.item) || !this.nearPlayer(p, x, y, z)) return this.fixBlock(p, x, y, z);
        const def = ITEM[a.item];
        if (def.block === undefined || !this.canBuild(p, x, y, z)) { this.toastNo(p, x, z); return this.fixBlock(p, x, y, z); }
        const here = w.get(x, y, z);
        if (here !== B.AIR && here !== B.FLOWERS && !isCrop(here)) return this.fixBlock(p, x, y, z);
        if (def.block !== B.FLOWERS && def.block !== B.LADDER && this.bodyIn(x, y, z)) return this.fixBlock(p, x, y, z);
        if (def.block === B.DOOR) {
          if (w.get(x, y + 1, z) !== B.AIR || !this.canBuild(p, x, y + 1, z) || this.bodyIn(x, y + 1, z)) return this.fixBlock(p, x, y, z);
          w.set(x, y, z, B.DOOR); w.set(x, y + 1, z, B.DOOR_TOP);
          w.setDoor(w.idx(x, y, z), ((a.dir | 0) % 4 + 4) % 4, false);
        } else w.set(x, y, z, def.block);
        if (def.block === B.CHEST) this.chests.set(w.idx(x, y, z), {});
        add(p.inv, a.item, -1);
        p.dirty = true;
        return;
      }
      case 'break': {
        if (this.phase !== 'play' || !this.nearPlayer(p, x, y, z)) return this.fixBlock(p, x, y, z);
        const b = w.get(x, y, z);
        if (b === B.AIR || b === B.BEDROCK || b === B.WATER) return;
        if (rivalAt(x, y, z) >= 0) {
          if (b === B.CHEST) { this.toast(p.id, 'Their emerald chests are too strong to break. Open them instead!', 'no'); return this.fixBlock(p, x, y, z); }
          this.breakRival(x, y, z);
          return;
        }
        const tree = (b === B.LOG || b === B.LEAVES) && this.ownerOfLot(x, z) < 0 && this.inRival(x, y, z) < 0 && !inTownShop(x, z);
        if (!tree && !this.canBuild(p, x, y, z)) {
          if (isCrop(b) && this.ownerOfLot(x, z) === p.plot) { /* harvest your own crops anywhere in your lot */ } else { this.toastNo(p, x, z); return this.fixBlock(p, x, y, z); }
        }
        this.breakBlock(p, x, y, z);
        return;
      }
      case 'use': {
        if (!this.nearPlayer(p, x, y, z)) return;
        const b = w.get(x, y, z);
        if (isDoor(b)) {
          const di = w.doorAt(x, y, z), d = w.doors.get(di);
          if (d) w.setDoor(di, d.dir, !d.open);
          return;
        }
        if (b === B.CHEST && this.rchests.has(w.idx(x, y, z))) { this.steal(p, w.idx(x, y, z)); return; }
        if (b === B.OPEN_SIGN && this.ownerOfLot(x, z) === p.plot) { p.open = !p.open; p.dirty = true; this.toast(id, p.open ? 'Your bakery is OPEN.' : 'Your bakery is CLOSED. No new customers will come.'); return; }
        if (this.phase !== 'play') return;
        if (isCrop(b) && this.ownerOfLot(x, z) === p.plot) { this.breakBlock(p, x, y, z); return; }
        if (a.item === 'hoe' && (b === B.GRASS || b === B.DIRT) && w.get(x, y + 1, z) === B.AIR && this.ownerOfLot(x, z) === p.plot && !inBox(PLOTS[p.plot].patch, x, z) && y === 15) {
          w.set(x, y, z, B.FARMLAND);
          return;
        }
        return;
      }
      case 'craft': {
        const c = CRAFTS.find((q) => q.id === a.id);
        if (!c || !c.need.every(([it, n]) => has(p.inv, it, n))) return;
        for (const [it, n] of c.need) add(p.inv, it, -n);
        add(p.inv, c.out, c.n);
        p.dirty = true;
        return;
      }
      case 'buy': {
        const s = SHOP.find((q) => q.id === a.id);
        if (!s || p.em < s.cost) return;
        if (s.tab && !p.bot && !atTownShop(p.x, p.y, p.z)) { this.toast(id, 'Walk to the 🛒 Town Shop in the middle of town to buy that.', 'no'); return; }
        if (s.max && (p.inv[s.out] ?? 0) + (s.out === 'openSign' ? this.scans[p.plot].signs : 0) >= s.max) { this.toast(id, 'You already have one.'); return; }
        p.em -= s.cost;
        add(p.inv, s.out, s.n);
        if (s.tab === 'weapons') this.toast(id, `${ITEM[s.out].icon} You got the ${ITEM[s.out].name}! Hold it and click (or tap ⛏) to bonk.`, 'hire');
        p.dirty = true; this.boardT = 0;
        return;
      }
      case 'upgrade': {
        const u = UPGRADES.find((q) => q.id === a.id);
        if (!u) return;
        const lvl = p.up[u.id];
        if (lvl >= 3) { this.toast(id, `${u.name} is already as good as it gets.`); return; }
        if (p.em < u.cost[lvl]) return;
        if (!p.bot && !atTownShop(p.x, p.y, p.z)) { this.toast(id, 'Walk to the 🛒 Town Shop in the middle of town to buy upgrades.', 'no'); return; }
        p.em -= u.cost[lvl];
        p.up[u.id] = lvl + 1;
        this.toast(id, `${u.icon} ${u.name} level ${lvl + 1}!`, 'hire');
        p.dirty = true; this.boardT = 0;
        return;
      }
      case 'hit': this.hit(p, a); return;
      case 'cook': {
        const i = a.i | 0, { x: ox, y: oy, z: oz } = w.xyz(i);
        const r = RECIPE.get(a.r);
        if (!r || w.get(ox, oy, oz) !== B.OVEN || this.ovens.has(i) || !this.nearPlayer(p, ox, oy, oz)) return;
        if (!r.need.every(([it, n]) => has(p.inv, it, n))) return;
        for (const [it, n] of r.need) add(p.inv, it, -n);
        const secs = r.secs / (1 + 0.3 * p.up.oven);
        this.ovens.set(i, { until: this.T + secs, total: secs, r: r.id, by: id, worker: 0 });
        p.dirty = true;
        return;
      }
      case 'put': case 'take': case 'putAll': {
        const i = a.i | 0, inv = this.chests.get(i);
        if (!inv) return;
        const c = w.xyz(i);
        if (!this.nearPlayer(p, c.x, c.y, c.z) || this.ownerOfLot(c.x, c.z) !== p.plot) return;
        if (a.k === 'putAll') {
          for (const it of [...CROPS, ...FOODS]) { const n = p.inv[it] ?? 0; if (n > 0) { add(inv, it, n); add(p.inv, it, -n); } }
        } else {
          if (!isItem(a.item)) return;
          const from = a.k === 'put' ? p.inv : inv, to = a.k === 'put' ? inv : p.inv;
          const n = Math.min(Math.max(1, a.n | 0), from[a.item] ?? 0);
          if (n <= 0) return;
          add(from, a.item, -n); add(to, a.item, n);
        }
        p.dirty = true;
        this.sendChest(i);
        return;
      }
      case 'hire': {
        const n = this.npcs.get(a.npc | 0);
        if (!n || n.role !== 'seeker' || !(a.job in JOBS) || this.phase !== 'play') return;
        if (dist(p.x, p.y, p.z, n.m.x, n.m.y, n.m.z) > REACH + 2 && !p.bot) return;
        const count = [...this.npcs.values()].filter((q) => q.role === 'worker' && q.owner === id && q.job === a.job).length;
        if (count >= JOBS[a.job].max) { this.toast(id, `You already have ${JOBS[a.job].max} ${JOBS[a.job].name.toLowerCase()}${JOBS[a.job].max > 1 ? 's' : ''}.`); return; }
        n.role = 'worker'; n.kind = NPC_KIND.worker; n.owner = id; n.job = a.job; n.payT = this.T + WAGE_EVERY;
        n.mode = 'chest'; n.recipe = 'auto'; n.task = ''; n.timer = 0; n.status = 'Walking to your bakery'; n.icon = JOBS[a.job].icon;
        n.look = (n.look % 1000) + ['farmer', 'chef', 'cashier', 'boss'].indexOf(a.job) * 1000 + 1000;
        n.label = `${n.name} ${'★'.repeat(n.stars ?? 1)}`;
        n.m.speed = 2.4 + (n.stars ?? 1) * 0.25;
        this.toast(id, `${n.name} is your new ${JOBS[a.job].name.toLowerCase()}! Wage: ${n.wage} emeralds every 5 minutes.`, 'hire');
        this.onStat(id, 'Workers hired', 1);
        p.dirty = true;
        this.boardT = 0;
        return;
      }
      case 'fire': {
        const n = this.npcs.get(a.w | 0);
        if (n && n.role === 'worker' && n.owner === id) { this.quit(n, `${n.name} packed up and left.`); p.dirty = true; }
        return;
      }
      case 'mode': { const n = this.npcs.get(a.w | 0); if (n && n.owner === id && n.job === 'farmer') { n.mode = a.mode === 'chest' ? 'chest' : 'me'; p.dirty = true; } return; }
      case 'recipe': { const n = this.npcs.get(a.w | 0); if (n && n.owner === id && n.job === 'chef' && (a.r === 'auto' || RECIPE.has(a.r))) { n.recipe = a.r; n.task = ''; p.dirty = true; } return; }
      case 'menu': { if (FOODS.includes(a.food)) { if (a.on) p.menu.add(a.food); else if (p.menu.size > 1) p.menu.delete(a.food); p.dirty = true; } return; }
    }
  }
  botLevel = 1;
  private toastNo(p: Player, x: number, z: number) {
    const o = this.ownerOfLot(x, z);
    this.toast(p.id, o >= 0 && o !== p.plot ? 'That’s someone else’s bakery.' : 'Build on your own gray patch (or your lot).', 'no');
  }
  /** Tell a player the real block back after a refused change (their game guessed it would work). */
  private fixBlock(p: Player, x: number, y: number, z: number) {
    if (p.bot || !this.w.in(x, y, z)) return;
    const i = this.w.idx(x, y, z), j = this.w.idx(x, Math.min(H - 1, y + 1), z);
    this.out(p.id, { t: 'b', e: [i, this.w.data[i], j, this.w.data[j]], d: [] });
  }
  private breakBlock(p: Player, x: number, y: number, z: number) {
    const w = this.w, b = w.get(x, y, z), i = w.idx(x, y, z);
    if (b === B.DOOR || b === B.DOOR_TOP) {
      const di = w.doorAt(x, y, z), c = w.xyz(di);
      w.set(c.x, c.y + 1, c.z, B.AIR); w.set(c.x, c.y, c.z, B.AIR);
      add(p.inv, 'door', 1);
    } else {
      if (isCrop(b)) add(p.inv, CROPS[b - B.WHEAT_CROP], 1);
      else if (b === B.LEAVES) { if (this.rnd() < 0.15) add(p.inv, 'log', 1); }
      else { const it = itemForBlock(b); if (it) add(p.inv, it, 1); }
      if (b === B.CHEST) { const inv = this.chests.get(i); if (inv) for (const k of Object.keys(inv) as ItemId[]) add(p.inv, k, inv[k]!); this.chests.delete(i); }
      if (b === B.OVEN) this.ovens.delete(i);
      w.set(x, y, z, B.AIR);
      // a crop or flower sitting on it pops off too
      const up = w.get(x, y + 1, z);
      if (isCrop(up)) { w.set(x, y + 1, z, B.AIR); add(p.inv, CROPS[up - B.WHEAT_CROP], 1); }
      if (up === B.FLOWERS) { w.set(x, y + 1, z, B.AIR); add(p.inv, 'flowers', 1); }
    }
    p.dirty = true;
  }
  /** Rival bakeries: blocks you break come back by themselves 1 to 2 minutes later. */
  private repairs = new Map<number, { b: number; dir: number; at: number }>();
  private repairT = 0;
  private breakRival(x: number, y: number, z: number) {
    const w = this.w, b = w.get(x, y, z);
    const note = (i: number, blk: number, dir = 0) => { if (!this.repairs.has(i)) this.repairs.set(i, { b: blk, dir, at: this.T + 60 + this.rnd() * 60 }); };
    if (isDoor(b)) {
      const di = w.doorAt(x, y, z), c = w.xyz(di), d = w.doors.get(di);
      const at = this.T + 60 + this.rnd() * 60;
      if (!this.repairs.has(di)) this.repairs.set(di, { b: B.DOOR, dir: d?.dir ?? 0, at });
      const ti = w.idx(c.x, c.y + 1, c.z);
      if (!this.repairs.has(ti)) this.repairs.set(ti, { b: B.DOOR_TOP, dir: 0, at });
      w.set(c.x, c.y + 1, c.z, B.AIR); w.set(c.x, c.y, c.z, B.AIR);
      return;
    }
    note(w.idx(x, y, z), b);
    w.set(x, y, z, B.AIR);
  }
  private repairStep() {
    const w = this.w;
    for (const [i, r] of this.repairs) {
      if (this.T < r.at) continue;
      const c = w.xyz(i);
      if (w.data[i] !== B.AIR && w.data[i] !== r.b) { this.repairs.delete(i); continue; }
      // wait until nobody is standing in the way
      if (this.bodyIn(c.x, c.y, c.z) || (r.b === B.DOOR && this.bodyIn(c.x, c.y + 1, c.z))) continue;
      let npcHere = false;
      for (const n of this.npcs.values()) if (Math.floor(n.m.x) === c.x && Math.floor(n.m.z) === c.z && c.y >= Math.floor(n.m.y) && c.y <= Math.floor(n.m.y) + 1) npcHere = true;
      if (npcHere) continue;
      if (r.b === B.DOOR_TOP) { if (this.repairs.has(w.idx(c.x, c.y - 1, c.z))) continue; this.repairs.delete(i); continue; }
      w.set(c.x, c.y, c.z, r.b);
      if (r.b === B.DOOR) {
        w.set(c.x, c.y + 1, c.z, B.DOOR_TOP);
        this.repairs.delete(w.idx(c.x, c.y + 1, c.z));
        w.setDoor(i, r.dir, false);
      }
      this.repairs.delete(i);
    }
  }
  private steal(p: Player, i: number) {
    const n = this.rchests.get(i) ?? 0;
    const c = this.w.xyz(i), rv = this.inRival(c.x, c.y, c.z);
    if (n <= 0) { this.toast(p.id, 'This chest is empty. It fills up again slowly.'); return; }
    this.rchests.set(i, 0);
    this.broadcast({ t: 'rchest', i, n: 0 });
    if (p.loot > 0 && p.lootFrom !== rv) { /* emeralds from two bakeries: they all count as hot */ }
    p.loot += n; p.lootFrom = rv; p.dirty = true;
    this.toast(p.id, `You grabbed ${n} emeralds! Get back to your lot before a protector catches you.`, 'steal');
  }
  /** A weapon swing (or a thrown pie): stuns the nearest protector in front of you, or bonks another baker. */
  private hit(p: Player, a: Extract<Act, { k: 'hit' }>) {
    const wpn = isItem(a.item) ? WEAPONS[a.item] : undefined;
    if (!wpn || !has(p.inv, a.item) || this.phase !== 'play' || !Number.isFinite(a.yaw) || !Number.isFinite(a.pitch) || this.T < p.hitT) return;
    p.hitT = this.T + wpn.cool;
    const ex = p.x, ey = p.y + 1.6, ez = p.z, d = dirOf(a.yaw, a.pitch);
    const wall = raycast(this.w, ex, ey, ez, d.x, d.y, d.z, wpn.reach);
    const maxT = wall ? wall.t + 0.3 : wpn.reach;
    const along = (x: number, y: number, z: number, r: number) => {
      const vx = x - ex, vy = y - ey, vz = z - ez, t = vx * d.x + vy * d.y + vz * d.z;
      if (t < 0 || t > maxT + 0.4) return -1;
      return Math.hypot(vx - d.x * t, vy - d.y * t, vz - d.z * t) <= r ? t : -1;
    };
    let bestT = Infinity, npc: Npc | null = null, pl: Player | null = null;
    for (const n of this.npcs.values()) {
      if (n.role !== 'guard') continue;
      const t = along(n.m.x, n.m.y + 0.9, n.m.z, n.kind === NPC_KIND.dragon ? 1.4 : 0.9);
      if (t >= 0 && t < bestT) { bestT = t; npc = n; pl = null; }
    }
    for (const q of this.players.values()) {
      if (q === p) continue;
      const t = along(q.x, q.y + 0.9, q.z, 0.9);
      if (t >= 0 && t < bestT) { bestT = t; pl = q; npc = null; }
    }
    const name = ITEM[a.item].name;
    if (npc) {
      const dragon = npc.kind === NPC_KIND.dragon, secs = Math.round(wpn.stun * (dragon ? 0.6 : 1) * 10) / 10;
      npc.stunT = this.T + secs; npc.chase = undefined; npc.icon = '💫'; npc.m.path = null; npc.m.ghost = null;
      this.toast(p.id, `${wpn.thrown ? 'Splat!' : 'Bonk!'} ${dragon ? 'Ember the dragon' : 'The protector'} is seeing stars for ${secs} seconds.`, wpn.thrown ? 'pie' : 'bonk');
      this.onStat(p.id, 'Protectors bonked', 1);
      return;
    }
    if (pl) {
      if (this.T < pl.safeT) { this.toast(p.id, `${pl.name} is still dizzy. Give them a moment.`); return; }
      pl.safeT = this.T + 2.5;
      // knocked back a couple of blocks, as far as there's room
      const hx = d.x, hz = d.z, hm = Math.hypot(hx, hz) || 1;
      for (const k of [2.5, 2, 1.5, 1, 0.5]) {
        const nx = pl.x + hx / hm * k, nz = pl.z + hz / hm * k;
        if (!this.w.solid(Math.floor(nx), Math.floor(pl.y + 0.1), Math.floor(nz)) && !this.w.solid(Math.floor(nx), Math.floor(pl.y + 1.1), Math.floor(nz))) { this.tp(pl, nx, pl.y, nz); break; }
      }
      if (pl.loot > 0) {
        const half = Math.ceil(pl.loot / 2);
        pl.loot -= half; p.loot += half; p.lootFrom = pl.lootFrom; pl.dirty = true; p.dirty = true;
        if (!pl.loot) pl.lootFrom = -1;
        this.toast(p.id, `${wpn.thrown ? 'Splat!' : 'Bonk!'} You knocked ${half} stolen emeralds out of ${pl.name}. Get them home!`, 'steal');
        this.toast(pl.id, `${p.name} hit you with a ${name} and grabbed ${half} of your stolen emeralds!`, 'caught');
      } else {
        this.toast(p.id, `${wpn.thrown ? 'Splat!' : 'Bonk!'} You hit ${pl.name}.`, wpn.thrown ? 'pie' : 'bonk');
        this.toast(pl.id, `${p.name} hit you with a ${name}!`, 'bonk');
      }
      return;
    }
    if (wpn.thrown) this.toast(p.id, 'The pie missed.', 'pie');
  }
  private sendChest(i: number) { const inv = this.chests.get(i); if (inv) this.broadcast({ t: 'chest', i, inv }); }
  broadcast(m: ToFriend, fast = false) { for (const p of this.players.values()) if (!p.bot) this.out(p.id, m, fast); }

  // ---------- stock: storage chests in your lot, then your pockets ----------
  private stock(plot: number, it: ItemId) {
    let n = 0;
    for (const i of this.scans[plot].chests) n += this.chests.get(i)?.[it] ?? 0;
    const p = this.ownerOf(plot);
    return n + (p?.inv[it] ?? 0);
  }
  private takeStock(plot: number, it: ItemId) {
    for (const i of this.scans[plot].chests) { const inv = this.chests.get(i); if (inv && (inv[it] ?? 0) > 0) { add(inv, it, -1); this.sendChest(i); return true; } }
    const p = this.ownerOf(plot);
    if (p && (p.inv[it] ?? 0) > 0) { add(p.inv, it, -1); p.dirty = true; return true; }
    return false;
  }
  ownerOf(plot: number) { for (const p of this.players.values()) if (p.plot === plot) return p; return null; }

  // ---------- the main loop ----------
  step(dt: number) {
    this.T += dt;
    const w = this.w;
    if ((this.scanT -= dt) <= 0) { this.scanT = 1; this.scanAll(); }
    // ovens
    for (const [i, o] of this.ovens) {
      if (this.T < o.until || o.worker) continue;
      this.ovens.delete(i);
      const p = this.players.get(o.by);
      if (!p) continue;
      const c = this.w.xyz(i), plot = this.ownerOfLot(c.x, c.z);
      if (plot === p.plot && this.toChest(plot, o.r)) this.toast(p.id, `${ITEM[o.r].icon} ${ITEM[o.r].name} is ready and went in your storage chest.`, 'ding');
      else { add(p.inv, o.r, 1); p.dirty = true; this.toast(p.id, `${ITEM[o.r].icon} ${ITEM[o.r].name} is ready! Put it in a storage chest to sell it.`, 'ding'); }
    }
    if (this.phase === 'play') {
      // crops sprout on farmland
      if ((this.growT -= dt) <= 0) {
        this.growT = 1;
        for (const [k, s] of this.scans.entries()) for (const i of s.farmland) {
          const c = w.xyz(i), soil = this.ownerOf(k)?.up.soil ?? 0;
          if (w.get(c.x, c.y + 1, c.z) === B.AIR && this.rnd() < (1 + 0.5 * soil) / 22) w.set(c.x, c.y + 1, c.z, B.WHEAT_CROP + Math.floor(this.rnd() * 4));
        }
      }
      // rival chests fill up again
      if ((this.refillT -= dt) <= 0) {
        this.refillT = 1;
        for (const rv of RIVAL_SPOTS) {
          const def = RIVALS[rv.i];
          if (Math.floor(this.T) % def.refill !== 0) continue;
          for (const c of rv.chests) {
            const i = w.idx(c.x, c.y, c.z), n = this.rchests.get(i) ?? 0;
            if (n < Math.ceil(def.cap / rv.chests.length)) { const add1 = def.per[0] + Math.floor(this.rnd() * (def.per[1] - def.per[0] + 1)); this.rchests.set(i, Math.min(Math.ceil(def.cap / rv.chests.length), n + Math.ceil(add1 / 3))); this.broadcast({ t: 'rchest', i, n: this.rchests.get(i)! }); }
          }
        }
      }
      // broken rival bakeries fix themselves
      if ((this.repairT -= dt) <= 0) { this.repairT = 1; this.repairStep(); }
      // cut trees grow back
      if ((this.treeT -= dt) <= 0) {
        this.treeT = 20;
        for (const t of w.trees) if (w.get(t.x, GY, t.z) === B.AIR && w.get(t.x, GY + 1, t.z) === B.AIR && !this.bodyIn(t.x, GY, t.z) && this.rnd() < 0.3) w.growTree(t.x, t.z, t.h);
      }
      // customers
      if ((this.custT -= dt) <= 0) { this.custT = this.spawnCustomer(); }
      if ((this.seekT -= dt) <= 0) {
        this.seekT = 25 + this.rnd() * 20;
        if ([...this.npcs.values()].filter((n) => n.role === 'seeker').length < 3) this.spawnSeeker();
      }
    }
    // players: stolen emeralds count once you're home
    for (const p of this.players.values()) {
      if (p.loot > 0 && inBox(PLOTS[p.plot].lot, Math.floor(p.x), Math.floor(p.z)) && p.y >= 8) {
        p.em += p.loot; p.stolen += p.loot;
        this.onStat(p.id, 'Emeralds stolen', p.loot);
        this.toast(p.id, `Home safe! +${p.loot} stolen emeralds.`, 'coins');
        p.loot = 0; p.lootFrom = -1; p.dirty = true; this.boardT = 0;
      }
    }
    for (const p of this.players.values()) if (p.brain) this.botStep(p, dt);
    for (const n of this.npcs.values()) this.npcStep(n, dt);
    // doors villagers opened close behind them
    for (const [i, t] of this.npcDoors) {
      if (this.T - t < 1.2) continue;
      const c = w.xyz(i);
      if (w.get(c.x, c.y, c.z) !== B.DOOR) { this.npcDoors.delete(i); continue; }
      let busy = this.bodyIn(c.x, c.y, c.z);
      for (const n of this.npcs.values()) if (Math.floor(n.m.x) === c.x && Math.floor(n.m.z) === c.z && Math.abs(n.m.y - c.y) < 1.5) busy = true;
      if (busy) continue;
      const d = w.doors.get(i);
      if (d) w.setDoor(i, d.dir, false);
      this.npcDoors.delete(i);
    }
    // win
    if (this.phase === 'play' && GOALS[this.goal] > 0) {
      for (const p of this.players.values()) if (p.em >= GOALS[this.goal]) {
        this.phase = 'end'; this.winner = p.name; this.boardT = 0;
        this.onStat(p.id, 'Games won', 1);
        this.toastAll(`${p.name} reached ${GOALS[this.goal]} emeralds and wins!`, 'win');
        break;
      }
    }
    this.flush();
  }

  private flush() {
    if (this.edits.length || this.doorEdits.length) {
      this.broadcast({ t: 'b', e: this.edits, d: this.doorEdits });
      this.edits = []; this.doorEdits = [];
    }
    // snapshot
    const p: PSnap[] = [...this.players.values()].map((q) => [q.id, r2(q.x), r2(q.y), r2(q.z), r2(q.yaw), r2(q.pitch), q.held, q.loot]);
    const n: NSnap[] = [...this.npcs.values()].map((q) => [q.id, q.kind, r2(q.m.x), r2(q.m.y), r2(q.m.z), r2(q.m.yaw), q.look, q.icon, q.label]);
    const o: OSnap[] = [...this.ovens].map(([i, ov]) => [i, FOOD_IDX(ov.r), r2(1 - Math.max(0, ov.until - this.T) / ov.total)]);
    this.broadcast({ t: 's', T: r2(this.T), p, n, o }, true);
    for (const q of this.players.values()) if (q.dirty && !q.bot) { q.dirty = false; this.out(q.id, { t: 'me', me: this.meState(q) }); }
    if ((this.boardT -= STEP) <= 0) {
      this.boardT = 1;
      const list: BoardRow[] = [...this.players.values()].map((q) => ({
        id: q.id, name: q.name, look: q.look, color: q.color, bot: q.bot, plot: q.plot, em: q.em, served: q.served,
        workers: [...this.npcs.values()].filter((x) => x.role === 'worker' && x.owner === q.id).length,
      }));
      const seekers: Seeker[] = [...this.npcs.values()].filter((x) => x.role === 'seeker').map((x) => ({ id: x.id, name: x.name!, stars: x.stars!, wage: x.wage!, past: x.past! }));
      this.broadcast({ t: 'board', list, phase: this.phase, goal: GOALS[this.goal], winner: this.winner, seekers });
    }
  }

  meState(p: Player): MeState {
    const s = this.scans[p.plot];
    const missing: string[] = [];
    if (!s.registers.length) missing.push('a 💰 Cash Register');
    if (!s.menus) missing.push('a 📋 Menu Board');
    const workers: WorkerInfo[] = [...this.npcs.values()].filter((n) => n.role === 'worker' && n.owner === p.id).map((n) => ({
      id: n.id, name: n.name!, job: n.job!, stars: n.stars!, wage: n.wage!, past: n.past!, status: n.status ?? '', mode: n.mode ?? 'me', recipe: n.recipe ?? 'auto', payIn: Math.max(0, Math.round((n.payT ?? 0) - this.T)),
    }));
    return {
      plot: p.plot, inv: p.inv, em: p.em, loot: p.loot, open: p.open, menu: [...p.menu], workers, flowers: s.flowers, sign: s.signs > 0, missing,
      unreachable: (this.unreachable.get(p.plot) ?? 0) > this.T, served: p.served, up: p.up, decor: s.decor,
    };
  }

  private scanAll() {
    const w = this.w;
    PLOTS.forEach((pl, k) => {
      const s: BakeryScan = { registers: [], ovens: [], chests: [], menus: 0, signs: 0, flowers: 0, farmland: [], doors: 0, decor: 0 };
      for (let z = pl.lot.z0; z <= pl.lot.z1; z++) for (let x = pl.lot.x0; x <= pl.lot.x1; x++) {
        const deep = inBox(pl.patch, x, z) ? DIG_FLOOR : 15;
        for (let y = deep; y < H - 1; y++) {
          const b = w.data[w.idx(x, y, z)];
          if (b === B.AIR) continue;
          if (b === B.REGISTER) s.registers.push([x, y, z]);
          else if (b === B.OVEN) s.ovens.push(w.idx(x, y, z));
          else if (b === B.CHEST) { s.chests.push(w.idx(x, y, z)); if (!this.chests.has(w.idx(x, y, z))) this.chests.set(w.idx(x, y, z), {}); }
          else if (b === B.MENU) s.menus++;
          else if (b === B.OPEN_SIGN) s.signs++;
          else if (b === B.FLOWERS) s.flowers++;
          else if (b === B.FARMLAND) s.farmland.push(w.idx(x, y, z));
          else if (b === B.DOOR) s.doors++;
          else if (isDecor(b)) s.decor++;
        }
      }
      const was = this.scans[k];
      const changed = was.registers.length !== s.registers.length || was.menus !== s.menus || was.signs !== s.signs || was.flowers !== s.flowers || was.decor !== s.decor;
      this.scans[k] = s;
      if (changed) { const o = this.ownerOf(k); if (o) o.dirty = true; }
    });
  }

  // ---------- customers ----------
  private appeal(plot: number) {
    const p = this.ownerOf(plot), s = this.scans[plot];
    if (!p || !s.registers.length || !s.menus || (s.signs && !p.open)) return 0;
    if ((this.unreachable.get(plot) ?? 0) > this.T) return 0;
    const here = [...this.npcs.values()].filter((n) => n.role === 'customer' && n.bakery === plot).length;
    if (here >= 5) return 0;
    return customerBoost(s.flowers, s.signs > 0, s.decor, p.up.sign) / 100;
  }
  /** Sends a villager to a bakery. Returns the seconds until the next one. */
  private spawnCustomer(): number {
    const weights = PLOTS.map((_, i) => this.appeal(i));
    const total = weights.reduce((a, b) => a + b, 0);
    const rivalW = 0.6;
    let x = this.rnd() * (total + rivalW);
    let bakery = -1;
    for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0 && weights[i] > 0) { bakery = i; break; } }
    if (bakery < 0) bakery = 100 + Math.floor(this.rnd() * 4);
    const h = HOUSES[Math.floor(this.rnd() * HOUSES.length)];
    const sz = h.door.z + (h.z0 < 95 ? 1 : -1);
    const n = this.spawnNpc('customer', NPC_KIND.villager, h.door.x + 0.5, GY, sz + 0.5, 2.2, { bakery, cstate: 'go', wait: 0 });
    if (bakery < 100) {
      const p = this.ownerOf(bakery)!;
      const menu = [...p.menu];
      n.want = menu[Math.floor(this.rnd() * menu.length)];
      n.icon = ITEM[n.want].icon;
      const reg = this.scans[bakery].registers[0];
      if (!this.goNear(n, reg[0], reg[1], reg[2], 1, 26000)) {
        this.unreachable.set(bakery, this.T + 20);
        const o = this.ownerOf(bakery); if (o) o.dirty = true;
        n.bakery = 100; n.icon = '';
        const rv = RIVAL_SPOTS[0]; this.goNear(n, rv.register.x, GY, rv.register.z + rv.face, 1, 26000);
      }
    } else {
      const rv = RIVAL_SPOTS[bakery - 100];
      n.want = 'bread'; n.icon = '🍞';
      if (!this.goNear(n, rv.register.x, GY, rv.register.z + rv.face, 1, 26000)) { this.npcs.delete(n.id); }
    }
    const busy = PLOTS.reduce((a, _, i) => a + (this.appeal(i) > 0 ? 1 : 0), 0);
    return Math.max(2.2, 7 - busy * 0.8 - total * 0.3) * (0.7 + this.rnd() * 0.6);
  }
  /** Who's checking out at this bakery: a cashier at the register, or a player standing near it. Returns seconds per customer (0: nobody). */
  private checkoutSpeed(plot: number, reg: [number, number, number]) {
    let best = 0;
    for (const n of this.npcs.values()) if (n.role === 'worker' && n.job === 'cashier' && n.atRegister && this.ownerOf(plot)?.id === n.owner) {
      const s = 4.5 / (n.stars ?? 1) / this.bossBoost(n.owner!);
      if (!best || s < best) best = s;
    }
    for (const p of this.players.values()) if (p.plot === plot && dist(p.x, p.y, p.z, reg[0] + 0.5, reg[1], reg[2] + 0.5) < 3.6) { if (!best || 1.5 < best) best = 1.5; }
    return best / (1 + 0.3 * (this.ownerOf(plot)?.up.register ?? 0));
  }
  private regT = new Map<number, number>();
  private customerStep(n: Npc, dt: number) {
    if (n.cstate === 'go') {
      if (this.walk(n, dt)) { n.cstate = 'wait'; n.wait = 0; }
      return;
    }
    if (n.cstate === 'leave') {
      if (this.walk(n, dt)) this.npcs.delete(n.id);
      return;
    }
    // waiting at the register
    n.wait! += dt;
    const leave = (happy: boolean) => {
      n.cstate = 'leave'; n.icon = happy ? '😋' : '😞';
      const h = HOUSES[Math.floor(this.rnd() * HOUSES.length)];
      if (!this.goNear(n, h.door.x, GY, h.door.z + (h.z0 < 95 ? 1 : -1), 1, 26000)) this.npcs.delete(n.id);
    };
    if (n.bakery! >= 100) { if (n.wait! > 3) leave(true); return; }
    const plot = n.bakery!, p = this.ownerOf(plot), reg = this.scans[plot].registers[0];
    if (!p || !reg) { leave(false); return; }
    if (n.wait! > 50) { leave(false); return; }
    // first in line only
    const line = [...this.npcs.values()].filter((q) => q.role === 'customer' && q.bakery === plot && q.cstate === 'wait').sort((a, b) => b.wait! - a.wait!);
    if (line[0] !== n) return;
    const speed = this.checkoutSpeed(plot, reg);
    if (!speed) return;
    if (!this.stock(plot, n.want!)) {
      // out of what they wanted: anything else on the menu?
      const other = [...p.menu].find((f) => this.stock(plot, f) > 0);
      if (other && n.wait! > 6) { n.want = other; n.icon = ITEM[other].icon; }
      return;
    }
    const t = (this.regT.get(plot) ?? 0) + dt;
    this.regT.set(plot, t);
    if (t < speed) return;
    this.regT.set(plot, 0);
    if (!this.takeStock(plot, n.want!)) return;
    const price = priceOf(n.want!);
    p.em += price; p.served++; p.dirty = true; this.boardT = Math.min(this.boardT, 0.3);
    this.onStat(p.id, 'Food sold', 1);
    this.toast(p.id, `+${price} 💎 for ${ITEM[n.want!].icon} ${ITEM[n.want!].name}`, 'coins');
    leave(true);
  }

  // ---------- walking ----------
  /** Sets a path to near a spot. Returns false when there's no way there. */
  private goNear(n: Npc, x: number, y: number, z: number, near: number, maxNodes = 8000) {
    return this.route(n.m, x, y, z, near, maxNodes, false);
  }
  private route(m: Mover, x: number, y: number, z: number, near: number, maxNodes: number, ghostOk: boolean) {
    const key = `${x},${y},${z},${near}`;
    m.goalKey = key; m.pi = 0; m.ghost = null;
    const path = findPath(this.w, m.x, m.y, m.z, x, y, z, maxNodes, near);
    if (path) { m.path = path; return true; }
    m.path = null;
    if (ghostOk) { m.ghost = { x: x + 0.5, y, z: z + 0.5 }; return true; }
    return false;
  }
  /** Moves along the path. True when there. */
  private walk(n: Npc, dt: number) { return this.moveM(n.m, dt); }
  private moveM(m: Mover, dt: number): boolean {
    const w = this.w;
    if (m.ghost) {
      const dx = m.ghost.x - m.x, dy = m.ghost.y - m.y, dz = m.ghost.z - m.z, d = Math.hypot(dx, dy, dz);
      if (d < 0.15) { m.ghost = null; return true; }
      const s = Math.min(d, m.speed * dt);
      m.x += dx / d * s; m.y += dy / d * s; m.z += dz / d * s;
      if (Math.hypot(dx, dz) > 0.05) m.yaw = Math.atan2(-dx, -dz);
      return false;
    }
    if (!m.path) return true;
    if (m.pi >= m.path.length) { m.path = null; return true; }
    const [cx, cy, cz] = m.path[m.pi];
    // the way got blocked (someone built there): find a new way
    if (!standable(w, cx, cy, cz)) {
      m.repathT -= dt;
      if (m.repathT <= 0) {
        m.repathT = 0.6;
        const last = m.path[m.path.length - 1];
        const p2 = findPath(w, m.x, m.y, m.z, last[0], last[1], last[2], 6000);
        if (p2) { m.path = p2; m.pi = 0; } else { m.ghost = { x: last[0] + 0.5, y: last[1], z: last[2] + 0.5 }; m.path = null; }
      }
      return false;
    }
    // open doors on the way
    for (const yy of [cy, cy + 1]) {
      const di = w.doorAt(cx, yy, cz);
      if (di >= 0) { const d = w.doors.get(di); if (d && !d.open) w.setDoor(di, d.dir, true); this.npcDoors.set(di, this.T); }
    }
    const tx = cx + 0.5, tz = cz + 0.5;
    const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
    const s = m.speed * dt;
    if (Math.abs(cy - m.y) > 0.02) m.y += Math.sign(cy - m.y) * Math.min(Math.abs(cy - m.y), s * (cy > m.y ? 1.6 : 2.2));
    if (d <= s) { m.x = tx; m.z = tz; if (Math.abs(cy - m.y) < 0.05) { m.y = cy; m.pi++; } }
    else { m.x += dx / d * s; m.z += dz / d * s; m.yaw = Math.atan2(-dx, -dz); }
    return false;
  }

  // ---------- villagers, workers, protectors ----------
  private npcStep(n: Npc, dt: number) {
    switch (n.role) {
      case 'customer': this.customerStep(n, dt); return;
      case 'worker': this.workerStep(n, dt); return;
      case 'guard': this.guardStep(n, dt); return;
      case 'baker': n.m.yaw = RIVAL_SPOTS[n.rival!].face === 1 ? 0 : Math.PI; return;
      case 'keeper': n.m.yaw = 0; return;
      case 'wander': case 'seeker': {
        if (!this.walk(n, dt)) return;
        n.idleT = (n.idleT ?? 0) - dt;
        if (n.idleT > 0) return;
        n.idleT = 2 + this.rnd() * 5;
        if (n.role === 'seeker') this.goNear(n, PLAZA.x - 10 + Math.floor(this.rnd() * 20), GY, PLAZA.z - 9 + Math.floor(this.rnd() * 4), 0, 3000);
        else { const h = HOUSES[Math.floor(this.rnd() * HOUSES.length)]; this.goNear(n, h.door.x + Math.floor(this.rnd() * 5) - 2, GY, h.door.z + (h.z0 < 95 ? 2 : -2), 1, 8000); }
        return;
      }
    }
  }

  private bossBoost(owner: number) { for (const n of this.npcs.values()) if (n.role === 'worker' && n.owner === owner && n.job === 'boss') return 1.25; return 1; }
  private quit(n: Npc, why: string) {
    if (why && n.owner !== undefined) this.toast(n.owner, why);
    // put down what they were carrying
    const o = n.owner !== undefined ? this.players.get(n.owner) : null;
    if (o && n.carry) { for (const k of Object.keys(n.carry) as ItemId[]) add(o.inv, k, n.carry[k]!); o.dirty = true; }
    for (const [i, ov] of this.ovens) if (ov.worker === n.id) this.ovens.delete(i);
    n.role = 'wander'; n.kind = NPC_KIND.villager; n.icon = ''; n.label = ''; n.owner = undefined; n.carry = undefined; n.atRegister = false;
    const h = HOUSES[Math.floor(this.rnd() * HOUSES.length)];
    if (!this.goNear(n, h.door.x, GY, h.door.z + (h.z0 < 95 ? 1 : -1), 1, 20000)) this.npcs.delete(n.id);
    setTimeout(() => this.npcs.delete(n.id), 40000);
    this.boardT = 0;
  }
  /** Go to a spot in the lot; returns true when there. Ghost-walks when there's no way, so workers never get stuck. */
  private task(n: Npc, key: string, x: number, y: number, z: number, near: number, dt: number) {
    if (n.m.goalKey !== key) { this.route(n.m, x, y, z, near, 5000, true); n.m.goalKey = key; }
    return this.walk(n, dt);
  }
  private workerStep(n: Npc, dt: number) {
    const owner = this.players.get(n.owner!);
    if (!owner) { this.quit(n, ''); return; }
    // wages
    if (this.phase === 'play' && this.T >= n.payT!) {
      if (owner.em >= n.wage!) { owner.em -= n.wage!; n.payT = this.T + WAGE_EVERY; owner.dirty = true; this.toast(owner.id, `Paid ${n.name} ${n.wage} 💎.`); }
      else { this.quit(n, `${n.name} quit: you couldn’t pay their ${n.wage} emerald wage.`); owner.dirty = true; return; }
    }
    const plot = owner.plot, pl = PLOTS[plot], s = this.scans[plot];
    const boost = this.bossBoost(owner.id) * (0.6 + n.stars! * 0.2);
    const setStatus = (st: string) => { if (n.status !== st) { n.status = st; owner.dirty = true; } };
    const centre: [number, number, number] = [pl.patch.x0 + 4, GY, pl.patch.z0 + 4];
    const wanderIn = (cells: number[], label: string) => {
      setStatus(label);
      if (n.task !== 'wander' || this.walk(n, dt)) {
        n.taskT = (n.taskT ?? 0) - dt;
        if (n.task === 'wander' && n.taskT > 0) return;
        n.task = 'wander'; n.taskT = 1.5 + this.rnd() * 2;
        if (cells.length) { const c = this.w.xyz(cells[Math.floor(this.rnd() * cells.length)]); this.route(n.m, c.x, c.y + 1, c.z, 1, 4000, true); }
        else this.route(n.m, centre[0] + Math.floor(this.rnd() * 5) - 2, centre[1], centre[2] + Math.floor(this.rnd() * 5) - 2, 1, 4000, true);
        n.m.goalKey = 'wander';
      }
    };
    n.atRegister = false;
    switch (n.job) {
      case 'farmer': {
        if (!s.farmland.length) { wanderIn([], 'Needs farmland: use a hoe on the grass behind your patch'); return; }
        if (n.task === 'deliver') {
          const ci = s.chests[0];
          if (ci === undefined) { this.giveOwner(owner, n); n.task = ''; return; }
          const c = this.w.xyz(ci);
          setStatus('Putting a crop in a storage chest');
          if (this.task(n, `deliver${ci}`, c.x, c.y, c.z, 1, dt) || dist(n.m.x, n.m.y, n.m.z, c.x + 0.5, c.y, c.z + 0.5) < 2) {
            const inv = this.chests.get(ci);
            if (inv && n.carry) { for (const k of Object.keys(n.carry) as ItemId[]) add(inv, k, n.carry[k]!); this.sendChest(ci); }
            n.carry = undefined; n.task = ''; n.m.goalKey = '';
          }
          return;
        }
        if (n.task === 'pick') {
          const c = this.w.xyz(n.target!);
          setStatus('Picking a crop');
          if (this.task(n, `pick${n.target}`, c.x, c.y + 1, c.z, 1, dt)) {
            const up = this.w.get(c.x, c.y + 1, c.z);
            const crop = isCrop(up) ? CROPS[up - B.WHEAT_CROP] : CROPS[Math.floor(this.rnd() * 4)];
            if (isCrop(up)) this.w.set(c.x, c.y + 1, c.z, B.AIR);
            n.carry = { [crop]: 1 };
            n.timer = 0; n.m.goalKey = '';
            if (n.mode === 'chest' && this.toChest(plot, crop)) { n.carry = undefined; n.task = ''; }
            else { this.giveOwner(owner, n); n.task = ''; }
          }
          return;
        }
        n.timer = (n.timer ?? 0) + dt * this.bossBoost(owner.id) * (1 + 0.2 * owner.up.soil);
        if (n.timer >= farmEvery(n.stars!)) {
          // pick a grown crop if there is one
          const grown = s.farmland.filter((i) => { const c = this.w.xyz(i); return isCrop(this.w.get(c.x, c.y + 1, c.z)); });
          const list = grown.length ? grown : s.farmland;
          n.target = list[Math.floor(this.rnd() * list.length)];
          n.task = 'pick';
          return;
        }
        wanderIn(s.farmland, `Tending the farm (next crop in ${Math.ceil(farmEvery(n.stars!) - n.timer)}s)`);
        return;
      }
      case 'chef': {
        if (!s.ovens.length) { wanderIn([], 'Needs an oven in your bakery'); return; }
        if (!s.chests.length) { wanderIn([], 'Needs a storage chest for ingredients'); return; }
        if (n.task === 'store') {
          const ci = s.chests[0], c = this.w.xyz(ci);
          setStatus(`Putting ${this.carryName(n)} in a storage chest`);
          if (this.task(n, `store${ci}`, c.x, c.y, c.z, 1, dt) || dist(n.m.x, n.m.y, n.m.z, c.x + 0.5, c.y, c.z + 0.5) < 2) {
            const inv = this.chests.get(ci);
            if (inv && n.carry) { for (const k of Object.keys(n.carry) as ItemId[]) add(inv, k, n.carry[k]!); this.sendChest(ci); }
            n.carry = undefined; n.task = ''; n.m.goalKey = '';
          }
          return;
        }
        if (n.task === 'cook') {
          const oi = n.cookOven!, c = this.w.xyz(oi);
          if (this.w.get(c.x, c.y, c.z) !== B.OVEN) { n.task = 'store'; return; }
          const ov = this.ovens.get(oi);
          if (!ov) {
            // walk there, then start cooking
            setStatus(`Taking ${this.carryName(n)} to the oven`);
            if (this.task(n, `oven${oi}`, c.x, c.y, c.z, 1, dt) || dist(n.m.x, n.m.y, n.m.z, c.x + 0.5, c.y, c.z + 0.5) < 2) {
              const r = RECIPE.get(n.target as unknown as ItemId)!;
              const secs = r.secs / boost / (1 + 0.3 * owner.up.oven);
              this.ovens.set(oi, { until: this.T + secs, total: secs, r: r.id, by: owner.id, worker: n.id });
              n.carry = undefined;
            }
            return;
          }
          setStatus(`Cooking ${ITEM[ov.r].icon} ${ITEM[ov.r].name}`);
          if (this.T >= ov.until) { this.ovens.delete(oi); n.m.goalKey = ''; if (this.toChest(plot, ov.r)) { n.carry = undefined; n.task = ''; } else { n.carry = { [ov.r]: 1 }; n.task = 'store'; } }
          return;
        }
        // choose what to cook and fetch it
        const r = this.chooseRecipe(n, owner, plot);
        if (!r) {
          const want = n.recipe !== 'auto' ? RECIPE.get(n.recipe as ItemId) : null;
          wanderIn([], want ? `Waiting for ${want.need.map(([it, k]) => `${k} ${ITEM[it].icon}`).join(' + ')} in a storage chest` : 'Waiting for crops in a storage chest');
          return;
        }
        const ci = s.chests.find((i) => r.need.some(([it]) => (this.chests.get(i)?.[it] ?? 0) > 0)) ?? s.chests[0];
        const c = this.w.xyz(ci);
        setStatus(`Getting ingredients for ${ITEM[r.id].icon} ${ITEM[r.id].name}`);
        if (this.task(n, `fetch${ci}`, c.x, c.y, c.z, 1, dt) || dist(n.m.x, n.m.y, n.m.z, c.x + 0.5, c.y, c.z + 0.5) < 2) {
          // take the ingredients from any chest
          if (!r.need.every(([it, k]) => this.chestCount(plot, it) >= k)) { n.m.goalKey = ''; return; }
          for (const [it, k] of r.need) for (let j = 0; j < k; j++) this.takeFromChests(plot, it);
          const free = s.ovens.find((i) => !this.ovens.has(i)) ?? s.ovens[0];
          n.carry = Object.fromEntries(r.need) as Inv;
          n.cookOven = free; n.target = r.id as unknown as number; n.task = 'cook'; n.m.goalKey = '';
        }
        return;
      }
      case 'cashier': {
        const reg = s.registers[0];
        if (!reg) { wanderIn([], 'Needs a cash register'); return; }
        const spot = this.cashierSpot(plot, reg);
        if (this.task(n, `reg${spot.join(',')}`, spot[0], spot[1], spot[2], 0, dt) || dist(n.m.x, n.m.y, n.m.z, spot[0] + 0.5, spot[1], spot[2] + 0.5) < 1.3) {
          n.atRegister = true;
          n.m.yaw = Math.atan2(-(reg[0] - spot[0]), -(reg[2] - spot[2]));
          const line = [...this.npcs.values()].filter((q) => q.role === 'customer' && q.bakery === plot && q.cstate === 'wait').length;
          setStatus(line ? `Checking out customers (${line} waiting)` : 'At the register, waiting for customers');
        } else setStatus('Walking to the register');
        return;
      }
      case 'boss': {
        const team = [...this.npcs.values()].filter((q) => q.role === 'worker' && q.owner === owner.id && q !== n);
        if (!team.length) { wanderIn([], 'Bossing nobody around (hire some workers!)'); return; }
        if (n.task !== 'check' || this.walk(n, dt)) {
          n.taskT = (n.taskT ?? 0) - dt;
          if (n.task === 'check' && n.taskT > 0) return;
          const t = team[Math.floor(this.rnd() * team.length)];
          n.task = 'check'; n.taskT = 3;
          this.route(n.m, Math.floor(t.m.x), Math.floor(t.m.y), Math.floor(t.m.z), 1, 4000, true);
          n.m.goalKey = 'check';
          setStatus(`Checking on ${t.name}: everyone works 25% faster`);
        }
        return;
      }
    }
  }
  private carryName(n: Npc) { const k = n.carry ? Object.keys(n.carry)[0] as ItemId : null; return k ? `${ITEM[k].icon} ${ITEM[k].name}` : 'food'; }
  private giveOwner(owner: Player, n: Npc) {
    if (!n.carry) return;
    for (const k of Object.keys(n.carry) as ItemId[]) { add(owner.inv, k, n.carry[k]!); this.toast(owner.id, `${n.name} brought you ${ITEM[k].icon} ${ITEM[k].name}.`); }
    n.carry = undefined; owner.dirty = true;
  }
  /** Puts something straight into one of a lot's storage chests. False when the lot has no chest. */
  private toChest(plot: number, it: ItemId, n = 1) {
    const ci = this.scans[plot].chests[0];
    const inv = ci === undefined ? undefined : this.chests.get(ci);
    if (!inv) return false;
    add(inv, it, n); this.sendChest(ci!);
    return true;
  }
  private chestCount(plot: number, it: ItemId) { let k = 0; for (const i of this.scans[plot].chests) k += this.chests.get(i)?.[it] ?? 0; return k; }
  private takeFromChests(plot: number, it: ItemId) {
    for (const i of this.scans[plot].chests) { const inv = this.chests.get(i); if (inv && (inv[it] ?? 0) > 0) { add(inv, it, -1); this.sendChest(i); return; } }
  }
  private chooseRecipe(n: Npc, owner: Player, plot: number) {
    const can = (r: typeof RECIPES[number]) => r.need.every(([it, k]) => this.chestCount(plot, it) >= k);
    if (n.recipe !== 'auto') { const r = RECIPE.get(n.recipe as ItemId); return r && can(r) ? r : null; }
    const ok = RECIPES.filter((r) => owner.menu.has(r.id) && can(r));
    if (!ok.length) return null;
    // the menu item you have least of, priciest first on ties
    ok.sort((a, b) => this.chestCount(plot, a.id) - this.chestCount(plot, b.id) || b.price - a.price);
    return ok[0];
  }
  /** Where a cashier stands: next to the register, on the side away from the customers. */
  cashierSpot(plot: number, reg: [number, number, number]): [number, number, number] {
    const [x, y, z] = reg, face = PLOTS[plot].face;
    const opts: [number, number, number][] = [[x, y, z - face], [x - 1, y, z], [x + 1, y, z], [x, y, z + face]];
    for (const o of opts) if (standable(this.w, o[0], o[1], o[2])) return o;
    return [x, y + 1, z];
  }

  private guardStep(n: Npc, dt: number) {
    const rv = RIVAL_SPOTS[n.rival!];
    const dragon = n.kind === NPC_KIND.dragon;
    // look for thieves inside the bakery
    let target: Player | null = n.chase !== undefined ? this.players.get(n.chase) ?? null : null;
    const inside = (p: Player) => inBox(rv.box, Math.floor(p.x), Math.floor(p.z)) && p.y >= 8 && p.y <= 26;
    if (this.phase !== 'play') target = null;
    // bonked: seeing stars, can't chase anyone
    if (n.stunT !== undefined) {
      if (this.T < n.stunT) { n.chase = undefined; return; }
      n.stunT = undefined; n.icon = dragon ? '🐉' : '🛡️'; n.m.path = null; n.m.ghost = null; n.idleT = 0;
    }
    if (!target && this.phase === 'play') {
      for (const p of this.players.values()) {
        if (!inside(p)) continue;
        const d = dist(p.x, p.y, p.z, n.m.x, n.m.y, n.m.z);
        if (d < 13 - 3 * p.up.socks && (!target || d < dist(target.x, target.y, target.z, n.m.x, n.m.y, n.m.z))) target = p;
      }
      if (target) { n.chase = target.id; n.lostT = 0; n.icon = '❗'; if (!target.bot) this.toast(target.id, `A protector of the ${RIVALS[rv.i].name} sees you! Run!`, 'alarm'); }
    }
    if (target) {
      if (!inside(target)) { n.lostT! += dt; if (n.lostT! > 1.5) { n.chase = undefined; n.icon = dragon ? '🐉' : '🛡️'; target = null; } }
      else n.lostT = 0;
    }
    if (target) {
      const d = dist(target.x, target.y, target.z, n.m.x, n.m.y, n.m.z);
      if (d < 1.1) { this.caught(target, rv.i); n.chase = undefined; n.icon = dragon ? '🐉' : '🛡️'; return; }
      dt *= 1 - 0.08 * target.up.socks;
      if (dragon) {
        n.m.ghost = { x: target.x, y: target.y + 0.5, z: target.z };
        n.m.path = null;
        this.moveM(n.m, dt);
        return;
      }
      n.m.repathT -= dt;
      if (n.m.repathT <= 0 || !n.m.path) {
        n.m.repathT = 0.5;
        const p = findPath(this.w, n.m.x, n.m.y, n.m.z, Math.floor(target.x), Math.floor(target.y + 0.2), Math.floor(target.z), 3000, 0);
        if (p) { n.m.path = p; n.m.pi = 0; n.m.ghost = null; }
        else { n.m.path = null; n.m.ghost = { x: target.x, y: target.y, z: target.z }; }
      }
      this.moveM(n.m, dt);
      return;
    }
    // patrol
    if (!this.walk(n, dt)) return;
    n.idleT = (n.idleT ?? 0) - dt;
    if (n.idleT > 0) return;
    n.idleT = 2 + this.rnd() * 3;
    const h = n.home![Math.floor(this.rnd() * n.home!.length)];
    if (dragon) { n.m.ghost = { x: rv.x0 + 1.5 + this.rnd() * (rv.size - 3), y: GY + 2 + this.rnd() * 2, z: rv.z0 + 1.5 + this.rnd() * (rv.size - 3) }; return; }
    this.goNear(n, h[0], h[1], h[2], 1, 3000);
  }
  private caught(p: Player, rv: number) {
    const spot = RIVAL_SPOTS[rv];
    if (p.loot > 0) {
      // the emeralds go back in the chests
      const per = Math.ceil(p.loot / spot.chests.length);
      for (const c of spot.chests) { const i = this.w.idx(c.x, c.y, c.z); this.rchests.set(i, (this.rchests.get(i) ?? 0) + per); this.broadcast({ t: 'rchest', i, n: this.rchests.get(i)! }); }
      this.toast(p.id, `Caught by the ${RIVALS[rv].name}’s protector! The ${p.loot} emeralds went back in their chests.`, 'caught');
      p.loot = 0; p.lootFrom = -1; p.dirty = true;
    } else this.toast(p.id, `The ${RIVALS[rv].name}’s protector threw you out!`, 'caught');
    this.tp(p, spot.door.x + 0.5, GY, spot.door.z + spot.face * 4 + 0.5);
  }

  // ---------- computer bakers ----------
  botMovers = new Map<number, Mover>();
  /** The bot's bakery, as [dx, y, dzFromFront, block] (front = the street side). */
  private blueprint(mat: number): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    for (let y = GY; y <= GY + 3; y++) for (let dx = 0; dx <= 8; dx++) for (let dz = 0; dz <= 8; dz++) {
      const edge = dx === 0 || dx === 8 || dz === 0 || dz === 8;
      if (!edge) continue;
      if (dz === 0 && dx === 4 && y <= GY + 1) continue; // the door
      const win = (y === GY + 1 || y === GY + 2) && ((dz === 0 && (dx === 2 || dx === 6)) || ((dx === 0 || dx === 8) && dz === 4));
      out.push([dx, y, dz, win ? B.GLASS : (dx === 0 || dx === 8) && (dz === 0 || dz === 8) ? B.LOG : mat]);
    }
    for (let dx = -1; dx <= 9; dx++) for (let dz = -1; dz <= 9; dz++) if (dx >= 0 && dx <= 8 && dz >= 0 && dz <= 8) out.push([dx, GY + 4, dz, dx === 4 && dz === 4 ? B.LAMP : B.PLANKS]);
    return out;
  }
  private botCell(p: Player, dx: number, dz: number) {
    const pl = PLOTS[p.plot];
    return { x: pl.patch.x0 + dx, z: pl.face === 1 ? pl.patch.z1 - dz : pl.patch.z0 + dz };
  }
  private botStep(p: Player, dt: number) {
    const br = p.brain!;
    let m = this.botMovers.get(p.id);
    if (!m) { m = mover(p.x, p.y, p.z, 3.6 + br.level * 0.3); this.botMovers.set(p.id, m); }
    const arrived = this.moveM(m, dt);
    p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = 0;
    if (this.phase !== 'play') return;
    br.t -= dt;
    const pl = PLOTS[p.plot], s = this.scans[p.plot];
    const goTo = (x: number, y: number, z: number, near = 1) => { if (m!.goalKey !== `${x},${y},${z},${near}`) this.route(m!, x, y, z, near, 9000, true); };
    const frontOut = this.botCell(p, 4, -2);
    const inside = this.botCell(p, 4, 2);
    const setHeld = (it: ItemId | null) => { p.held = it ? HELD_IDS.indexOf(it) : -1; };
    const place = (x: number, y: number, z: number, b: number, dir = 0) => {
      const it = (Object.keys(ITEM) as ItemId[]).find((k) => ITEM[k].block === b)!;
      if (!has(p.inv, it)) add(p.inv, it, 1); // bots bring their own blocks
      setHeld(it);
      this.act(p.id, { k: 'place', x, y, z, item: it, dir });
    };
    // a heist now and then (not on easy)
    if (br.task !== 'heist' && br.level >= 1 && s.registers.length) {
      br.heistT -= dt;
      if (br.heistT <= 0) { br.heistT = 140 - br.level * 30 + this.rnd() * 60; br.task = 'heist'; br.heist = Math.min(3, Math.floor(this.rnd() * (br.level + 1))); br.step = 0; }
    }
    if (br.task === 'heist') {
      const rv = RIVAL_SPOTS[br.heist];
      if (br.step === 0) { goTo(rv.chests[0].x, rv.chests[0].y, rv.chests[0].z + (rv.face === 1 ? 1 : -1), 1); if (arrived && m.goalKey) br.step = 1; if (p.loot > 0) br.step = 2; return; }
      if (br.step === 1) { const c = rv.chests.find((q) => (this.rchests.get(this.w.idx(q.x, q.y, q.z)) ?? 0) > 0) ?? rv.chests[0]; this.act(p.id, { k: 'use', x: c.x, y: c.y, z: c.z, item: null }); br.step = 2; m.goalKey = ''; return; }
      goTo(Math.floor(pl.spawn.x), GY, Math.floor(pl.spawn.z) - pl.face, 0);
      if (p.loot === 0 && br.step === 2 && (arrived || inBox(pl.lot, Math.floor(p.x), Math.floor(p.z)))) { br.task = 'run'; br.step = 0; }
      return;
    }
    if (br.t > 0) return;
    const pace = [0.9, 0.5, 0.3, 0.18][br.level] ?? 0.5;
    br.t = pace;
    if (br.task === 'build') {
      const bp = this.blueprint(br.mat);
      // the next missing block, bottom up
      const next = bp.find(([dx, y, dz, b]) => { const c = this.botCell(p, dx, dz); return this.w.get(c.x, y, c.z) !== b; });
      if (!next) { br.task = 'furnish'; br.step = 0; return; }
      const c = this.botCell(p, next[0], next[2]);
      // stand outside the front while the walls go up, then do the roof from there too
      goTo(frontOut.x, GY, frontOut.z, 1);
      if (overlaps(c.x, next[1], c.z, p.x, p.y, p.z)) return;
      if (this.w.get(c.x, next[1], c.z) !== B.AIR) { this.w.set(c.x, next[1], c.z, B.AIR); }
      place(c.x, next[1], c.z, next[3]);
      return;
    }
    if (br.task === 'furnish') {
      const items: [number, number, number, number, number][] = [
        [4, GY, 0, B.DOOR, 0], [4, GY, 3, B.REGISTER, 0], [1, GY, 7, B.OVEN, 0], [2, GY, 7, B.OVEN, 0], [7, GY, 7, B.CHEST, 0], [6, GY, 7, B.CHEST, 0],
        [4, GY + 2, 7, B.MENU, 0], [3, GY + 3, 0, B.OPEN_SIGN, 0], [0, GY, -1, B.FLOWERS, 0], [8, GY, -1, B.FLOWERS, 0], [1, GY, -1, B.FLOWERS, 0], [7, GY, -1, B.FLOWERS, 0],
      ];
      const it = items[br.step];
      if (!it) { br.task = 'farm'; br.step = 0; return; }
      const c = this.botCell(p, it[0], it[2]);
      const dirFace = pl.face === 1 ? 0 : 2;
      if (it[3] === B.OPEN_SIGN) { if (p.em >= 15 || br.level >= 2) { this.w.set(c.x, it[1], c.z, B.AIR); place(c.x, it[1], c.z, it[3]); } br.step++; return; }
      if (it[3] === B.MENU) this.w.set(c.x, it[1], c.z, B.AIR);
      goTo(it[2] >= 1 ? inside.x : frontOut.x, GY, it[2] >= 1 ? inside.z : frontOut.z, 1);
      if (this.w.get(c.x, it[1], c.z) === it[3] || overlaps(c.x, it[1], c.z, p.x, p.y, p.z)) { if (this.w.get(c.x, it[1], c.z) === it[3]) br.step++; return; }
      place(c.x, it[1], c.z, it[3], it[3] === B.DOOR ? dirFace : 0);
      if (this.w.get(c.x, it[1], c.z) === it[3]) br.step++;
      return;
    }
    if (br.task === 'farm') {
      // hoe two rows of the farm strip
      const cells: [number, number][] = [];
      for (let x = pl.farm.x0; x <= pl.farm.x1; x++) for (const z of [pl.farm.z0 + 1, pl.farm.z1 - 1]) cells.push([x, z]);
      const c = cells.find(([x, z]) => this.w.get(x, 15, z) !== B.FARMLAND);
      if (!c) { br.task = 'run'; return; }
      goTo(c[0], GY, c[1] + (pl.face === 1 ? 1 : -1), 2);
      setHeld('hoe');
      this.act(p.id, { k: 'use', x: c[0], y: 15, z: c[1], item: 'hoe' });
      return;
    }
    // running the bakery: hire, harvest, cook, sell
    br.t = pace * 2;
    const seekers = [...this.npcs.values()].filter((q) => q.role === 'seeker');
    const mine = [...this.npcs.values()].filter((q) => q.role === 'worker' && q.owner === p.id);
    const want: Job | null = !mine.some((q) => q.job === 'farmer') ? 'farmer' : !mine.some((q) => q.job === 'chef') ? 'chef' : !mine.some((q) => q.job === 'cashier') ? 'cashier' : mine.length < 2 + br.level * 2 ? (['farmer', 'chef'] as Job[])[Math.floor(this.rnd() * 2)] : null;
    const reg = s.registers[0];
    const waiting = [...this.npcs.values()].some((q) => q.role === 'customer' && q.bakery === p.plot && q.cstate === 'wait');
    const hasCashier = mine.some((q) => q.job === 'cashier');
    // customers waiting and nobody at the till: serve them first
    if (reg && waiting && !hasCashier && FOODS.some((f) => this.stock(p.plot, f) > 0)) {
      const spot = this.cashierSpot(p.plot, reg); goTo(spot[0], spot[1], spot[2], 0);
      br.t = pace;
      return;
    }
    if (want && seekers.length && p.em >= 30) {
      const sk = seekers.sort((a, b) => b.stars! - a.stars!)[0];
      this.act(p.id, { k: 'hire', npc: sk.id, job: want });
      const hired = this.npcs.get(sk.id);
      if (hired?.owner === p.id && hired.job === 'farmer') hired.mode = 'chest';
      return;
    }
    // spend spare emeralds at the Town Shop
    if (p.em > 110) {
      const u = (['register', 'oven', 'sign', 'soil'] as const).map((id) => UPGRADES.find((q) => q.id === id)!).find((q) => p.up[q.id] < Math.min(3, br.level + 1) && q.cost[p.up[q.id]] <= p.em - 70);
      if (u) { this.act(p.id, { k: 'upgrade', id: u.id }); return; }
    }
    if (p.em > 80 && s.flowers < 10) {
      for (let dx = 0; dx <= 8; dx++) {
        if (dx >= 3 && dx <= 5) continue;
        const c = this.botCell(p, dx, -1);
        if (this.w.get(c.x, GY, c.z) !== B.AIR || this.w.get(c.x, GY - 1, c.z) === B.AIR) continue;
        if (!has(p.inv, 'flowers')) { p.em -= 5; add(p.inv, 'flowers', 1); }
        place(c.x, GY, c.z, B.FLOWERS);
        break;
      }
    }
    // harvest a grown crop
    const grown = s.farmland.find((i) => { const c = this.w.xyz(i); return isCrop(this.w.get(c.x, c.y + 1, c.z)); });
    const crops = CROPS.reduce((a, c) => a + (p.inv[c] ?? 0), 0);
    if (grown !== undefined && crops < 8 && !mine.some((q) => q.job === 'farmer')) {
      const c = this.w.xyz(grown);
      goTo(c.x, c.y + 1, c.z, 1);
      if (dist(p.x, p.y, p.z, c.x + 0.5, c.y + 1, c.z + 0.5) < 2.5) this.act(p.id, { k: 'break', x: c.x, y: c.y + 1, z: c.z });
      return;
    }
    // cook something
    const oven = s.ovens.find((i) => !this.ovens.has(i));
    const r = RECIPES.filter((q) => q.need.every(([it, k]) => has(p.inv, it, k))).sort((a, b) => b.price - a.price)[0];
    if (oven !== undefined && r && !mine.some((q) => q.job === 'chef')) {
      const c = this.w.xyz(oven);
      goTo(c.x, c.y, c.z, 1);
      if (dist(p.x, p.y, p.z, c.x + 0.5, c.y, c.z + 0.5) < 2.5) this.act(p.id, { k: 'cook', i: oven, r: r.id });
      return;
    }
    // food and crops in a chest
    const foods = [...FOODS, ...CROPS].filter((f) => (p.inv[f] ?? 0) > 0);
    if (foods.length && s.chests.length && (mine.some((q) => q.job === 'chef') || FOODS.some((f) => (p.inv[f] ?? 0) > 0))) {
      const ci = s.chests[0], c = this.w.xyz(ci);
      goTo(c.x, c.y, c.z, 1);
      if (dist(p.x, p.y, p.z, c.x + 0.5, c.y, c.z + 0.5) < 2.5) this.act(p.id, { k: 'putAll', i: ci });
      return;
    }
    // buy crops if the farm is slow
    if (crops < 2 && p.em >= 10 && !mine.some((q) => q.job === 'farmer')) { this.act(p.id, { k: 'buy', id: (['wheat', 'carrot', 'pumpkin', 'melon'] as const)[Math.floor(this.rnd() * 4)] }); return; }
    // otherwise stand at the register
    if (reg && !hasCashier) { const spot = this.cashierSpot(p.plot, reg); goTo(spot[0], spot[1], spot[2], 0); }
    else goTo(inside.x, GY, inside.z, 2);
  }
}

/** The customers' appeal for a bakery, for the HUD. */
export function customerBoost(flowers: number, sign: boolean, decor = 0, billboard = 0) {
  return Math.round((sign ? 2 : 1) * (1 + 0.08 * Math.min(12, flowers)) * (1 + 0.05 * Math.min(10, decor)) * (1 + 0.15 * billboard) * 100);
}
export const plotOf = (i: number): Plot => PLOTS[i];
