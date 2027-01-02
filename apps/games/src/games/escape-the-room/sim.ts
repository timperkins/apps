// Escape the Room rules. The host's game runs everything here (rooms, puzzles, traps, assassins, Crowe, bots)
// and sends everyone a snapshot; friends send only the buttons they hold. No DOM, so it can run headless.
import { personName } from '../../hub/people';
import {
  BOLT_DMG, BOLT_SPEED, BOLTS_PER, BOOM_R, COLORS, FUSE, ITEM_INFO, LEVELS, MAX_HP, MAX_PLAYERS, RADIUS, SHIELD_SPEED,
  SPEED, STEP, T, TK_COST, TK_HOLD_DRAIN, TK_MAX, TK_RANGE, TK_REGEN, VILLAIN, itemKind,
  type AssassinKind, type Item, type ItemStr, type Level, type ThingDef,
} from './data';

// ---------- buttons ----------
export const UP = 1, DOWN = 2, LEFT = 4, RIGHT = 8, USE = 16, PULL = 32, PUSH = 64, THROW = 128, LEV = 256, SHOOT = 512, SHIELD = 1024, GREN = 2048;

export type Phase = 'lobby' | 'story' | 'play' | 'dead' | 'won';

// ---------- tiles ----------
export const VOID = 0, FLOOR = 1, WALL = 2, SHELF = 3, TABLE = 4, BARS = 5, GLASS = 6;

export type TKind = ThingDef['k'] | 'fire' | 'candle' | 'crack' | 'pit' | 'exit' | 'trip';
export interface PThing { k: TKind; ch: string; tx: number; ty: number; def: ThingDef | null }

export interface Parsed {
  lv: Level; w: number; h: number;
  tiles: Uint8Array;
  things: PThing[];
  /** thing index on each tile, or -1 */
  at: Int16Array;
  spawns: { x: number; y: number }[];
  crates: { x: number; y: number }[];
  items: { x: number; y: number; item: ItemStr }[];
  foes: { x: number; y: number; kind: AssassinKind | 'boss' }[];
  exit: number;
  device: number;
}

/** Agency HQ, where everyone waits while the host picks a level. */
export const LOBBY: Level = {
  name: 'Agency HQ', place: 'The Lantern Agency', evil: '', floor: '#3a4a63', wall: '#1d2638',
  map: [
    '################',
    '#kkkk......kkkk#',
    '#..............#',
    '#..@..t..t..@..#',
    '#..............#',
    '#..@...C....@..#',
    '#..............#',
    '#t....@..@....t#',
    '################',
  ],
  things: {}, intro: [], outro: [], taunt: '',
};

export const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); };
const center = (tx: number, ty: number) => ({ x: tx * T + T / 2, y: ty * T + T / 2 });

export function parse(lv: Level): Parsed {
  const h = lv.map.length, w = Math.max(...lv.map.map((r) => r.length));
  const tiles = new Uint8Array(w * h), at = new Int16Array(w * h).fill(-1);
  const p: Parsed = { lv, w, h, tiles, things: [], at, spawns: [], crates: [], items: [], foes: [], exit: -1, device: -1 };
  const addThing = (k: TKind, ch: string, tx: number, ty: number, def: ThingDef | null) => {
    at[ty * w + tx] = p.things.length;
    if (k === 'exit') p.exit = p.things.length;
    if (k === 'device') p.device = p.things.length;
    p.things.push({ k, ch, tx, ty, def });
  };
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const ch = lv.map[ty][tx] ?? ' ';
    const i = ty * w + tx;
    tiles[i] = FLOOR;
    const c = center(tx, ty);
    switch (ch) {
      case ' ': tiles[i] = VOID; break;
      case '#': tiles[i] = WALL; break;
      case 'k': tiles[i] = SHELF; break;
      case 't': tiles[i] = TABLE; break;
      case '|': tiles[i] = BARS; break;
      case 'w': tiles[i] = GLASS; break;
      case '.': break;
      case '@': p.spawns.push(c); break;
      case 'X': addThing('exit', ch, tx, ty, null); break;
      case 'C': p.crates.push(c); break;
      case 'h': p.items.push({ ...c, item: 'heart' }); break;
      case 'g': addThing('gas', ch, tx, ty, { k: 'gas' }); break;
      case 'f': addThing('fire', ch, tx, ty, null); break;
      case 'c': addThing('candle', ch, tx, ty, null); break;
      case '%': addThing('crack', ch, tx, ty, null); break;
      case '^': addThing('pit', ch, tx, ty, null); break;
      case 'r': addThing('trip', ch, tx, ty, null); break;
      case 'z': p.foes.push({ ...c, kind: 'blade' }); break;
      case 'y': p.foes.push({ ...c, kind: 'bow' }); break;
      case 'x': p.foes.push({ ...c, kind: 'bomb' }); break;
      default: {
        const def = lv.things[ch];
        if (!def) break;
        if (def.k === 'item') p.items.push({ ...c, item: def.item });
        else if (def.k === 'boss') p.foes.push({ ...c, kind: 'boss' });
        else addThing(def.k, ch, tx, ty, def);
      }
    }
  }
  if (!p.spawns.length) p.spawns.push(center(1, 1));
  return p;
}

/** Where everyone starts: the @ marks, then spots next to them. */
export function spawnSpot(lv: Parsed, n: number) {
  const s = lv.spawns[n % lv.spawns.length];
  const round = Math.floor(n / lv.spawns.length);
  return { x: s.x + (round % 2 ? 14 : -14) * round, y: s.y };
}

/** A starting state for every thing. */
export function initialState(lv: Parsed): number[] {
  return lv.things.map((t) => {
    switch (t.k) {
      case 'fire': case 'crack': case 'pit': case 'trip': return 1;
      case 'ptube': return t.def && 'by' in t.def && t.def.by ? 0 : 1;
      case 'tube': return t.def && 'items' in t.def && t.def.items?.length ? 1 : 0;
      case 'gen': return 4;
      case 'exit': return lv.device < 0 ? 1 : 0;
      default: return 0;
    }
  });
}

const tileAt = (lv: Parsed, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h ? VOID : lv.tiles[ty * lv.w + tx]);
const thingAt = (lv: Parsed, tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= lv.w || ty >= lv.h ? -1 : lv.at[ty * lv.w + tx]);

/** Can't walk here. */
export function solidWalk(lv: Parsed, st: number[], tx: number, ty: number): boolean {
  if (tileAt(lv, tx, ty) !== FLOOR) return true;
  const i = thingAt(lv, tx, ty);
  if (i < 0) return false;
  const th = lv.things[i];
  switch (th.k) {
    case 'door': case 'pit': case 'crack': return st[i] !== (th.k === 'door' ? 1 : 0);
    case 'plate': case 'ptube': case 'gas': case 'fire': case 'exit': case 'trip': return false;
    default: return true;
  }
}

/** Stops flying things (bolts, thrown crates, grenades). Bars, tables and pits let them through. */
export function solidFly(lv: Parsed, st: number[], tx: number, ty: number): boolean {
  const tile = tileAt(lv, tx, ty);
  if (tile === VOID || tile === WALL || tile === SHELF || tile === GLASS) return true;
  const i = thingAt(lv, tx, ty);
  if (i < 0) return false;
  const th = lv.things[i];
  switch (th.k) {
    case 'door': return st[i] !== 1;
    case 'crack': return st[i] === 1;
    case 'secret': case 'vent': case 'keypad': case 'lever': case 'button': case 'device': case 'gen': case 'note': case 'candle': case 'tube': return true;
    default: return false;
  }
}

/** Blocks seeing (telekinesis and assassins need to see). Glass and bars don't. */
export function blocksSight(lv: Parsed, st: number[], tx: number, ty: number): boolean {
  const tile = tileAt(lv, tx, ty);
  if (tile === VOID || tile === WALL || tile === SHELF) return true;
  const i = thingAt(lv, tx, ty);
  if (i < 0) return false;
  const th = lv.things[i];
  if (th.k === 'door') return st[i] !== 1;
  if (th.k === 'crack') return st[i] === 1;
  return th.k === 'secret' || th.k === 'vent' || th.k === 'keypad';
}

export function canSee(lv: Parsed, st: number[], ax: number, ay: number, bx: number, by: number): boolean {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 10);
  const atx = Math.floor(ax / T), aty = Math.floor(ay / T), btx = Math.floor(bx / T), bty = Math.floor(by / T);
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if ((tx === atx && ty === aty) || (tx === btx && ty === bty)) continue;
    if (blocksSight(lv, st, tx, ty)) return false;
  }
  return true;
}


/** Can E do something with this thing right now? */
export function usable(lv: Parsed, st: number[], i: number) {
  const th = lv.things[i], s = st[i];
  switch (th.k) {
    case 'door': return !s && !(th.def?.k === 'door' && th.def.hidden);
    case 'drawer': return !s;
    case 'lever': case 'button': case 'tube': case 'candle': case 'note': return true;
    case 'secret': return s === 1;
    case 'vent': case 'keypad': case 'device': return !s;
    case 'fire': return s === 1;
    case 'exit': return !s;
    default: return false;
  }
}

/** The thing E would use: the closest one in reach, preferring the one you face. -1 if none. */
export function useTargetOf(lv: Parsed, st: number[], p: { x: number; y: number; face: number }): number {
  let best = -1, bestScore = Infinity;
  const tx0 = Math.floor(p.x / T), ty0 = Math.floor(p.y / T);
  for (let ty = ty0 - 2; ty <= ty0 + 2; ty++) for (let tx = tx0 - 2; tx <= tx0 + 2; tx++) {
    const i = thingAt(lv, tx, ty);
    if (i < 0 || !usable(lv, st, i)) continue;
    const cx = tx * T + T / 2, cy = ty * T + T / 2, d = Math.hypot(cx - p.x, cy - p.y);
    if (d > 64) continue;
    const score = d + angDiff(Math.atan2(cy - p.y, cx - p.x), p.face) * 14;
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}

/** What telekinesis would grab, from what a player's game can see: index into objs or foes. */
export function tkTargetOf(lv: Parsed, st: number[], p: { x: number; y: number; face: number }, objs: { x: number; y: number; held: number }[], foes: { x: number; y: number; boss: boolean }[], me: number) {
  let best: { o?: number; f?: number } | null = null, bestScore = Infinity;
  const consider = (x: number, y: number, pick: { o?: number; f?: number }) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d > TK_RANGE || d < 4) return;
    const a = angDiff(Math.atan2(y - p.y, x - p.x), p.face);
    if (a > 0.62 || !canSee(lv, st, p.x, p.y, x, y)) return;
    const score = d * (1 + a * 1.5);
    if (score < bestScore) { bestScore = score; best = pick; }
  };
  objs.forEach((o, i) => { if (!o.held || o.held === me) { if (o.held !== me) consider(o.x, o.y, { o: i }); } });
  foes.forEach((f, i) => { if (!f.boss) consider(f.x, f.y, { f: i }); });
  return best as { o?: number; f?: number } | null;
}

// ---------- moving ----------

export interface Body { x: number; y: number; face: number }

/** The direction the buttons point, or null. */
export function dirOf(b: number): number | null {
  const dx = (b & RIGHT ? 1 : 0) - (b & LEFT ? 1 : 0), dy = (b & DOWN ? 1 : 0) - (b & UP ? 1 : 0);
  if (!dx && !dy) return null;
  return Math.atan2(dy, dx);
}

/** Pushes a circle out of the solid tiles around it. */
function collide(lv: Parsed, st: number[], b: { x: number; y: number }, r: number, solid = solidWalk) {
  const x0 = Math.floor((b.x - r) / T), x1 = Math.floor((b.x + r) / T), y0 = Math.floor((b.y - r) / T), y1 = Math.floor((b.y + r) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!solid(lv, st, tx, ty)) continue;
    const nx = Math.max(tx * T, Math.min(b.x, tx * T + T)), ny = Math.max(ty * T, Math.min(b.y, ty * T + T));
    let dx = b.x - nx, dy = b.y - ny;
    const d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d < 0.001) {
      // the center is inside the tile: push out the shortest way
      const cx = tx * T + T / 2, cy = ty * T + T / 2;
      dx = b.x - cx; dy = b.y - cy;
      if (Math.abs(dx) > Math.abs(dy)) b.x = dx > 0 ? tx * T + T + r : tx * T - r;
      else b.y = dy > 0 ? ty * T + T + r : ty * T - r;
      continue;
    }
    b.x = nx + (dx / d) * r;
    b.y = ny + (dy / d) * r;
  }
}

/** One tick of walking. The same code runs on the host and (for your own player) on a friend's device. */
export function walk(b: Body, btn: number, lv: Parsed, st: number[], dt: number, shield: boolean) {
  const a = dirOf(btn);
  if (a === null) return;
  b.face = a;
  const sp = shield ? SHIELD_SPEED : SPEED;
  b.x += Math.cos(a) * sp * dt;
  collide(lv, st, b, RADIUS);
  b.y += Math.sin(a) * sp * dt;
  collide(lv, st, b, RADIUS);
}

// ---------- what goes over the network ----------

export interface Fx {
  k: 'toast' | 'say' | 'boom' | 'hit' | 'block' | 'pick' | 'puff' | 'burn' | 'tube' | 'zap' | 'keypad' | 'click' | 'fall' | 'bad' | 'shoot' | 'tk' | 'spray' | 'win' | 'dead' | 'whoosh' | 'code';
  x?: number; y?: number; x2?: number; y2?: number; text?: string; who?: string; to?: number; i?: number; c?: string;
}

/** [id, x, y, face*100, hp, flags, tk, held] */
export type PackedP = number[];
export const PF_ALIVE = 1, PF_SHIELD = 2, PF_HURT = 4, PF_BOT = 8;
/** objects: [id, kind (0 crate, 1 item, 2 grenade), x, y, item index or fuse tenths, held by (0 none)] */
export const ITEM_LIST = Object.keys(ITEM_INFO) as Item[];
/** foes: [id, kind (0 blade, 1 bow, 2 bomb, 3 boss), x, y, hp, face*100, flags (1 stunned, 2 shielded, 4 alert)] */
export const FOE_KINDS: (AssassinKind | 'boss')[] = ['blade', 'bow', 'bomb', 'boss'];

export type ToHost =
  | { t: 'hello'; name: string }
  | { t: 'in'; l: [number, number][] }
  | { t: 'code'; i: number; code: string };

export interface Snap {
  t: 's'; time: number; ack?: number; ph: Phase; lv: number; line: number; left: number;
  st: number[]; bag: [string, number][]; codes: string[]; papers: number; bolts: number;
  p: PackedP[]; o: number[][]; f: number[][]; b: number[][]; done: number[];
}
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'full' }
  | { t: 'roster'; list: { id: number; name: string; color: string; bot: boolean }[] }
  | Snap
  | { t: 'fx'; list: Fx[] };

// ---------- the host's game ----------

interface P {
  id: number; name: string; color: string; bot: boolean;
  x: number; y: number; face: number; hp: number; alive: boolean;
  tk: number; held: number; btn: number; prev: number;
  hurtAt: number; gasAt: number; shootAt: number; downUntil: number;
  /** bots */ think: number; path: { x: number; y: number }[];
}
interface Obj {
  id: number; kind: 0 | 1 | 2; x: number; y: number; vx: number; vy: number;
  item: ItemStr; home: { x: number; y: number };
  /** grenades: host time it goes off (0: not lit) */ boomAt: number;
  held: number; pull: number; dmg: number; by: number;
  toss: { x: number; y: number; t: number } | null;
}
interface Foe {
  id: number; kind: AssassinKind | 'boss'; x: number; y: number; hp: number; face: number;
  cd: number; stun: number; vx: number; vy: number; alert: boolean;
  path: { x: number; y: number }[]; think: number; wander: { x: number; y: number } | null; spawnAt: number;
}
interface Bolt { id: number; x: number; y: number; vx: number; vy: number; foe: boolean; life: number; dmg: number }

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const FOE_HP: Record<string, number> = { blade: 2, bow: 2, bomb: 2, boss: 14 };

export class Host {
  players = new Map<number, P>();
  phase: Phase = 'lobby';
  level = -1;
  line = 0;
  lv: Parsed = parse(LOBBY);
  st: number[] = initialState(this.lv);
  bag = new Map<Item, number>();
  /** unburned papers, by code */ papers: string[] = [];
  codes: string[] = [];
  objs: Obj[] = [];
  foes: Foe[] = [];
  bolts: Bolt[] = [];
  /** levels finished this session (the host also keeps its own list) */ done = new Set<number>();
  rosterDirty = true;
  deadAt = 0;
  levelTime = 0;
  /** called on the host when a level is won (for stats) */
  onWin: (level: number) => void = () => {};
  onDeath: () => void = () => {};
  private tubes = new Map<number, ItemStr[]>();
  private timers = new Map<number, number>();
  private trapUntil = new Map<string, number>();
  private fx: Fx[] = [];
  private nextId = 1;
  private t = 0;
  private acc = 0;
  private taunted = false;
  private sigs = new Set<string>();

  now() { return this.t; }
  takeFx() { return this.fx.splice(0); }
  beforeStep: () => void = () => {};

  // ---------- players ----------
  add(name: string, bot = false) {
    const id = this.nextId++;
    const used = new Set([...this.players.values()].map((p) => p.color));
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[id % COLORS.length];
    const s = spawnSpot(this.lv, this.players.size);
    const p: P = {
      id, name: name.slice(0, 14) || 'Agent', color, bot, x: s.x, y: s.y, face: 0, hp: MAX_HP, alive: true,
      tk: TK_MAX, held: 0, btn: 0, prev: 0, hurtAt: -9, gasAt: -9, shootAt: -9, downUntil: 0, think: 0, path: [],
    };
    this.players.set(id, p);
    this.rosterDirty = true;
    return p;
  }
  addBot() {
    if (this.players.size >= MAX_PLAYERS) return;
    const used = new Set([...this.players.values()].map((p) => p.name));
    this.add(personName(used), true);
  }
  removeBot() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    const b = bots[bots.length - 1];
    if (b) this.remove(b.id);
  }
  remove(id: number) {
    const p = this.players.get(id);
    if (p?.held) this.drop(p);
    this.players.delete(id);
    this.rosterDirty = true;
  }
  rename(id: number, name: string) {
    const p = this.players.get(id);
    if (p) { p.name = name.slice(0, 14) || 'Agent'; this.rosterDirty = true; }
  }
  roster() { return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot })); }
  input(id: number, b: number) { const p = this.players.get(id); if (p && !p.bot) p.btn = b; }
  humans() { return [...this.players.values()].filter((p) => !p.bot); }

  // ---------- levels ----------
  /** Host picks a level: the story starts. */
  pick(level: number) {
    if (this.phase !== 'lobby' || !(level >= 0 && level < LEVELS.length)) return;
    this.level = level;
    this.load();
    this.phase = 'story';
    this.line = 0;
  }
  /** Next story line (host). */
  next() {
    if (this.phase === 'story') {
      if (++this.line >= LEVELS[this.level].intro.length) { this.phase = 'play'; this.levelTime = 0; this.fx.push({ k: 'toast', text: `🔦 ${LEVELS[this.level].name}: escape, and stop Crowe!` }); }
    } else if (this.phase === 'won') {
      if (++this.line >= LEVELS[this.level].outro.length) this.toLobby();
    }
  }
  toLobby() {
    this.phase = 'lobby';
    this.level = -1;
    this.lv = parse(LOBBY);
    this.resetWorld();
  }
  restart() { if (this.phase === 'play' || this.phase === 'dead') { this.load(); this.phase = 'play'; this.levelTime = 0; } }

  private load() {
    this.lv = parse(LEVELS[this.level]);
    this.resetWorld();
  }
  private resetWorld() {
    const lv = this.lv;
    this.st = initialState(lv);
    this.bag.clear(); this.papers = []; this.codes = [];
    this.objs = []; this.foes = []; this.bolts = []; this.tubes.clear(); this.timers.clear(); this.trapUntil.clear();
    this.taunted = false;
    lv.things.forEach((th, i) => { if (th.k === 'tube' && th.def?.k === 'tube' && th.def.items?.length) this.tubes.set(i, [...th.def.items]); });
    for (const c of lv.crates) this.addObj(0, c.x, c.y, '');
    for (const it of lv.items) this.addObj(itemKind(it.item) === 'grenade' ? 2 : 1, it.x, it.y, it.item);
    for (const f of lv.foes) this.addFoe(f.kind, f.x, f.y);
    let n = 0;
    for (const p of this.players.values()) {
      const s = spawnSpot(lv, n++);
      Object.assign(p, { x: s.x, y: s.y, hp: MAX_HP, alive: true, tk: TK_MAX, held: 0, downUntil: 0, path: [] });
    }
  }
  private addObj(kind: 0 | 1 | 2, x: number, y: number, item: ItemStr): Obj {
    const o: Obj = { id: this.nextId++, kind, x, y, vx: 0, vy: 0, item, home: { x, y }, boomAt: 0, held: 0, pull: 0, dmg: 0, by: 0, toss: null };
    this.objs.push(o);
    return o;
  }
  private addFoe(kind: AssassinKind | 'boss', x: number, y: number) {
    this.foes.push({ id: this.nextId++, kind, x, y, hp: FOE_HP[kind], face: Math.PI / 2, cd: rand(1, 2.5), stun: 0, vx: 0, vy: 0, alert: false, path: [], think: 0, wander: null, spawnAt: 10 });
  }

  // ---------- the bag ----------
  private give(item: ItemStr, p?: P) {
    const k = itemKind(item);
    if (k === 'heart') {
      const who = p ?? this.humans()[0];
      if (who) { who.hp = Math.min(MAX_HP, who.hp + 2); this.fx.push({ k: 'pick', x: who.x, y: who.y, text: '+2 ❤️' }); }
      return;
    }
    if (k === 'paper') this.papers.push(item.split(':')[1] ?? '');
    this.bag.set(k, (this.bag.get(k) ?? 0) + (k === 'bolts' ? BOLTS_PER : 1));
    if (k === 'crossbow' && !this.bag.get('bolts')) this.bag.set('bolts', BOLTS_PER);
    const info = ITEM_INFO[k];
    this.fx.push({ k: 'pick', x: p?.x, y: p?.y, text: `${info.icon} ${info.name}${k === 'bolts' ? ` ×${BOLTS_PER}` : ''}` });
  }
  private has(k: Item) { return (this.bag.get(k) ?? 0) > 0; }
  private take(k: Item, n = 1) { this.bag.set(k, Math.max(0, (this.bag.get(k) ?? 0) - n)); }

  // ---------- signals ----------
  private computeSigs() {
    const s = new Set<string>();
    const lv = this.lv;
    lv.things.forEach((th, i) => {
      const d = th.def;
      if (!d) return;
      if (d.k === 'lever' && this.st[i]) s.add(d.sig);
      else if (d.k === 'plate' && this.st[i]) s.add(d.sig);
      else if (d.k === 'button' && this.st[i]) s.add(d.sig);
      else if (d.k === 'keypad' && this.st[i]) s.add(d.sig);
    });
    if (lv.foes.some((f) => f.kind === 'boss') && !this.foes.some((f) => f.kind === 'boss')) s.add('boss');
    this.sigs = s;
  }
  sigOn(s: string) { return this.sigs.has(s); }

  // ---------- the clock ----------
  tick(dt: number) {
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
  }

  private step(dt: number) {
    this.beforeStep();
    this.t += dt;
    const t = this.t;
    const playing = this.phase === 'play' || this.phase === 'lobby';
    if (this.phase === 'dead' && t >= this.deadAt) { this.load(); this.phase = 'play'; this.levelTime = 0; this.fx.push({ k: 'toast', text: '🔁 Starting the level over!' }); }
    for (const p of this.players.values()) {
      if (p.bot && playing) this.botThink(p, dt);
      const pressed = p.btn & ~p.prev;
      if (p.alive && (playing || this.phase === 'dead')) {
        if (this.phase !== 'dead') walk(p, p.btn, this.lv, this.st, dt, this.shieldUp(p));
        if (playing) this.actions(p, pressed, dt);
      }
      if (!p.alive && p.bot && p.downUntil && t > p.downUntil) this.reviveBot(p);
      p.prev = p.btn;
    }
    if (!playing) return;
    this.levelTime += dt;
    if (this.phase === 'play' && !this.taunted && this.levelTime > 25 && LEVELS[this.level]?.taunt) {
      this.taunted = true;
      this.fx.push({ k: 'say', who: VILLAIN, text: LEVELS[this.level].taunt });
    }
    this.updateThings(dt);
    this.updateObjs(dt);
    this.updateBolts(dt);
    for (const f of [...this.foes]) this.foeThink(f, dt);
    this.hazards();
    this.checkExit();
  }

  private shieldUp(p: P) { return !!(p.btn & SHIELD) && this.has('shield'); }

  // ---------- actions ----------
  private actions(p: P, pressed: number, dt: number) {
    p.tk = Math.min(TK_MAX, p.tk + (p.held ? -TK_HOLD_DRAIN : TK_REGEN) * dt);
    const held = p.held ? this.objs.find((o) => o.id === p.held) : undefined;
    if (p.held && !held) p.held = 0;
    if (held) {
      if (p.tk <= 0 && held.boomAt === 0) this.drop(p);
      else {
        const hx = p.x + Math.cos(p.face) * 30, hy = p.y + Math.sin(p.face) * 30;
        held.x += (hx - held.x) * Math.min(1, dt * 14);
        held.y += (hy - held.y) * Math.min(1, dt * 14);
        held.vx = held.vy = 0;
      }
    }
    if (pressed & USE) this.use(p);
    if (pressed & SHOOT) this.shoot(p);
    if (pressed & GREN) this.grenade(p);
    if (pressed & LEV) this.levitate(p);
    if (pressed & THROW) this.throwIt(p);
    if (pressed & PULL) this.pull(p);
    if (pressed & PUSH) this.push(p);
  }

  /** What telekinesis would grab: the nearest thing you are facing that you can see. */
  tkTarget(p: { x: number; y: number; face: number; id: number }, foesToo: boolean): { o?: Obj; f?: Foe } | null {
    let best: { o?: Obj; f?: Foe } | null = null, bestScore = Infinity;
    const consider = (x: number, y: number, pick: { o?: Obj; f?: Foe }) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d > TK_RANGE || d < 4) return;
      const a = angDiff(Math.atan2(y - p.y, x - p.x), p.face);
      if (a > 0.62) return;
      if (!canSee(this.lv, this.st, p.x, p.y, x, y)) return;
      const score = d * (1 + a * 1.5);
      if (score < bestScore) { bestScore = score; best = pick; }
    };
    for (const o of this.objs) if (!o.held || o.held === p.id) { if (o.held !== p.id) consider(o.x, o.y, { o }); }
    if (foesToo) for (const f of this.foes) if (f.kind !== 'boss') consider(f.x, f.y, { f });
    return best;
  }

  private spend(p: P) {
    if (p.tk < TK_COST) { this.fx.push({ k: 'bad', to: p.id, text: '🌀 Telekinesis needs a moment to charge' }); return false; }
    p.tk -= TK_COST;
    return true;
  }

  private pull(p: P) {
    const tg = this.tkTarget(p, true);
    if (!tg) { this.fx.push({ k: 'bad', to: p.id, text: 'Nothing to pull. Face something first.' }); return; }
    if (!this.spend(p)) return;
    if (tg.o) { tg.o.pull = p.id; tg.o.toss = null; this.fx.push({ k: 'tk', x: p.x, y: p.y, x2: tg.o.x, y2: tg.o.y, c: p.color }); }
    else if (tg.f) {
      const f = tg.f, a = Math.atan2(p.y - f.y, p.x - f.x);
      f.vx = Math.cos(a) * 420; f.vy = Math.sin(a) * 420; f.stun = 0.9;
      this.fx.push({ k: 'tk', x: p.x, y: p.y, x2: f.x, y2: f.y, c: p.color });
    }
  }

  private push(p: P) {
    const tg = this.tkTarget(p, true);
    if (!tg) { this.fx.push({ k: 'bad', to: p.id, text: 'Nothing to push. Face something first.' }); return; }
    if (!this.spend(p)) return;
    const vx = Math.cos(p.face) * 760, vy = Math.sin(p.face) * 760;
    if (tg.o) { const o = tg.o; o.vx = vx; o.vy = vy; o.pull = 0; o.toss = null; o.dmg = o.kind === 0 ? 1 : 0; o.by = p.id; this.fx.push({ k: 'tk', x: p.x, y: p.y, x2: o.x, y2: o.y, c: p.color }); }
    else if (tg.f) { const f = tg.f; f.vx = vx; f.vy = vy; f.stun = 1.4; this.fx.push({ k: 'tk', x: p.x, y: p.y, x2: f.x, y2: f.y, c: p.color }); }
  }

  private throwIt(p: P) {
    let o = p.held ? this.objs.find((q) => q.id === p.held) : undefined;
    if (!o) {
      const tg = this.tkTarget(p, false);
      if (!tg?.o) { this.fx.push({ k: 'bad', to: p.id, text: 'Nothing to throw. Levitate something (L) or face it.' }); return; }
      if (!this.spend(p)) return;
      o = tg.o;
      o.x = p.x + Math.cos(p.face) * 26; o.y = p.y + Math.sin(p.face) * 26;
    }
    p.held = 0;
    o.held = 0; o.pull = 0; o.toss = null;
    o.vx = Math.cos(p.face) * 900; o.vy = Math.sin(p.face) * 900;
    o.dmg = o.kind === 0 ? 2 : 1; o.by = p.id;
    this.fx.push({ k: 'whoosh', x: o.x, y: o.y });
  }

  private levitate(p: P) {
    if (p.held) { this.drop(p, true); return; }
    const tg = this.tkTarget(p, false);
    if (!tg?.o) { this.fx.push({ k: 'bad', to: p.id, text: 'Nothing to levitate. Face a crate or an item.' }); return; }
    if (!this.spend(p)) return;
    for (const q of this.players.values()) if (q.held === tg.o.id) q.held = 0;
    tg.o.held = p.id; tg.o.pull = 0; tg.o.vx = tg.o.vy = 0; tg.o.toss = null;
    p.held = tg.o.id;
    this.fx.push({ k: 'tk', x: p.x, y: p.y, x2: tg.o.x, y2: tg.o.y, c: p.color });
  }

  /** Put down what you're levitating, in front of you (onto a pit fills it). */
  private drop(p: P, inFront = false) {
    const o = this.objs.find((q) => q.id === p.held);
    p.held = 0;
    if (!o) return;
    o.held = 0;
    if (inFront) {
      const tx = Math.floor((p.x + Math.cos(p.face) * 40) / T), ty = Math.floor((p.y + Math.sin(p.face) * 40) / T);
      if (!solidFly(this.lv, this.st, tx, ty) || this.isPit(tx, ty)) { o.x = tx * T + T / 2; o.y = ty * T + T / 2; }
    }
    this.settle(o);
  }

  private isPit(tx: number, ty: number) {
    const i = thingAt(this.lv, tx, ty);
    return i >= 0 && this.lv.things[i].k === 'pit' && this.st[i] === 1;
  }

  /** Something stopped moving: over a pit it falls in. */
  private settle(o: Obj) {
    const tx = Math.floor(o.x / T), ty = Math.floor(o.y / T);
    if (!this.isPit(tx, ty) || o.held) return;
    const i = thingAt(this.lv, tx, ty);
    if (o.kind === 0) {
      this.st[i] = 0;
      this.objs = this.objs.filter((q) => q !== o);
      this.fx.push({ k: 'fall', x: tx * T + T / 2, y: ty * T + T / 2, text: 'Bridge!' });
    } else if (o.kind === 1) {
      this.fx.push({ k: 'fall', x: o.x, y: o.y, text: 'It floated back' });
      o.x = o.home.x; o.y = o.home.y; o.vx = o.vy = 0;
    } else {
      this.objs = this.objs.filter((q) => q !== o);
      this.fx.push({ k: 'fall', x: o.x, y: o.y });
    }
  }

  private shoot(p: P) {
    if (!this.has('crossbow')) { this.fx.push({ k: 'bad', to: p.id, text: 'You need a crossbow 🏹' }); return; }
    if (!this.has('bolts')) { this.fx.push({ k: 'bad', to: p.id, text: 'Out of bolts! Search for more.' }); return; }
    if (this.t - p.shootAt < 0.45) return;
    p.shootAt = this.t;
    this.take('bolts');
    this.fireBolt(p.x, p.y, p.face, false, BOLT_DMG);
  }
  private fireBolt(x: number, y: number, a: number, foe: boolean, dmg: number) {
    const sp = foe ? 430 : BOLT_SPEED;
    this.bolts.push({ id: this.nextId++, x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, foe, life: 2, dmg });
    this.fx.push({ k: 'shoot', x, y });
  }

  private grenade(p: P) {
    const held = this.objs.find((o) => o.id === p.held);
    if (held) {
      if (held.kind === 2) { this.drop(p, true); this.fx.push({ k: 'toast', to: p.id, text: 'Grenade down. Get away!' }); }
      else this.fx.push({ k: 'bad', to: p.id, text: 'Your hands are full: press L to put it down.' });
      return;
    }
    if (!this.has('grenade')) { this.fx.push({ k: 'bad', to: p.id, text: 'No grenades 💣' }); return; }
    this.take('grenade');
    const o = this.addObj(2, p.x + Math.cos(p.face) * 30, p.y + Math.sin(p.face) * 30, 'grenade');
    o.boomAt = this.t + FUSE;
    o.held = p.id; p.held = o.id;
    this.fx.push({ k: 'click', x: p.x, y: p.y, text: 'Pin pulled! T to throw, G to put down' });
  }

  // ---------- using things (E) ----------
  useTarget(p: { x: number; y: number; face: number }) { return useTargetOf(this.lv, this.st, p); }

  private use(p: P) {
    const i = this.useTarget(p);
    if (i < 0) return;
    const th = this.lv.things[i], d = th.def, c = center(th.tx, th.ty);
    const say = (text: string) => this.fx.push({ k: 'toast', to: p.id, text });
    switch (th.k) {
      case 'door': {
        if (d?.k !== 'door') return;
        if (d.key) {
          if (this.has(d.key)) { this.take(d.key); this.st[i] = 1; this.fx.push({ k: 'click', x: c.x, y: c.y, text: 'Unlocked!' }); }
          else say(`🔒 Locked. It needs the ${ITEM_INFO[d.key].name}.`);
        } else say('🔒 This door is opened by something else: a lever, a button or a code.');
        return;
      }
      case 'drawer': {
        this.st[i] = 1;
        const items = d?.k === 'drawer' ? d.items ?? [] : [];
        if (!items.length) say('🗄️ Empty. Just dust and an old sock.');
        for (const it of items) this.give(it, p);
        this.fx.push({ k: 'click', x: c.x, y: c.y });
        return;
      }
      case 'lever': this.st[i] = this.st[i] ? 0 : 1; this.fx.push({ k: 'click', x: c.x, y: c.y, text: this.st[i] ? 'Clunk!' : 'Clink' }); return;
      case 'button': this.timers.set(i, this.t + (d?.k === 'button' ? d.time : 5)); this.st[i] = 1; this.fx.push({ k: 'click', x: c.x, y: c.y, text: 'Tick tock…' }); return;
      case 'secret': {
        this.st[i] = 2;
        const items = d?.k === 'secret' ? d.items ?? [] : [];
        if (!items.length) say('A secret compartment… empty!');
        for (const it of items) this.give(it, p);
        return;
      }
      case 'vent':
        if (!this.has('screwdriver')) { say('🔩 The vent cover is screwed shut. A screwdriver would help.'); return; }
        this.st[i] = 1;
        this.fx.push({ k: 'click', x: c.x, y: c.y, text: 'Unscrewed!' });
        for (const it of (d?.k === 'vent' ? d.items ?? [] : [])) this.give(it, p);
        return;
      case 'keypad': this.fx.push({ k: 'keypad', to: p.id, i }); return;
      case 'tube': {
        const inside = this.tubes.get(i);
        if (inside?.length) {
          for (const it of inside) this.give(it, p);
          this.tubes.delete(i); this.st[i] = 0;
          this.fx.push({ k: 'tube', x: c.x, y: c.y, text: 'Pop! A capsule.' });
          return;
        }
        const held = this.objs.find((o) => o.id === p.held);
        if (held && held.kind === 1) {
          p.held = 0;
          this.objs = this.objs.filter((o) => o !== held);
          this.sendTube(i, [held.item]);
          return;
        }
        say('📨 A pneumatic tube. Levitate an item (L) and press E here to send it.');
        return;
      }
      case 'candle': case 'fire':
        if (this.papers.length) { this.burnPaper(p, c); return; }
        if (th.k === 'fire') {
          if (this.has('extinguisher')) this.extinguish(p);
          else say('🔥 Too hot! A fire extinguisher would put it out.');
        } else say('🕯️ A candle. Good for reading hidden ink.');
        return;
      case 'note': say(d?.k === 'note' ? d.text : ''); return;
      case 'device': {
        if (d?.k !== 'device') return;
        if (d.mode === 'boom') { say(`💥 The ${d.name} is too strong to switch off. Blow it up!`); return; }
        const need = (d.by ?? []).filter((s) => !this.sigOn(s));
        if (need.length) {
          const all = d.by?.length ?? 0;
          say(need.includes('boss') ? `🚀 Crowe is guarding the ${d.name}! Beat him first.` : `⚙️ The ${d.name} won't stop yet (${all - need.length}/${all} switches ready).`);
          return;
        }
        this.stopDevice(i);
        return;
      }
      case 'exit': say(`🚪 The escape hatch is locked until you stop the ${this.deviceName()}.`); return;
    }
  }

  private deviceName() { const d = this.lv.things[this.lv.device]?.def; return d?.k === 'device' ? d.name : 'machine'; }

  private stopDevice(i: number) {
    if (this.st[i]) return;
    this.st[i] = 1;
    const c = center(this.lv.things[i].tx, this.lv.things[i].ty);
    this.fx.push({ k: 'zap', x: c.x, y: c.y, text: `${this.deviceName()} stopped!` });
    this.fx.push({ k: 'toast', text: `✅ You stopped the ${this.deviceName()}! The escape hatch is open.` });
    if (this.lv.exit >= 0) this.st[this.lv.exit] = 1;
  }

  private burnPaper(p: P, c: { x: number; y: number }) {
    const code = this.papers.shift()!;
    this.take('paper');
    if (!this.codes.includes(code)) this.codes.push(code);
    this.fx.push({ k: 'burn', x: c.x, y: c.y });
    this.fx.push({ k: 'code', text: code });
    this.fx.push({ k: 'toast', text: `🔥 The paper burns… hidden numbers appear: ${code.split('').join(' ')}` });
    void p;
  }

  private extinguish(p: P) {
    let n = 0;
    this.lv.things.forEach((th, i) => {
      if (th.k !== 'fire' || !this.st[i]) return;
      const c = center(th.tx, th.ty);
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < 72 || (d < 150 && angDiff(Math.atan2(c.y - p.y, c.x - p.x), p.face) < 0.5)) { this.st[i] = 0; n++; }
    });
    this.fx.push({ k: 'spray', x: p.x, y: p.y, x2: p.x + Math.cos(p.face) * 110, y2: p.y + Math.sin(p.face) * 110, text: n ? 'Fssshhh!' : '' });
  }

  private sendTube(from: number, items: ItemStr[]) {
    const th = this.lv.things[from];
    const link = th.def?.k === 'tube' ? th.def.link : '';
    const to = this.lv.things.findIndex((q) => q.ch === link && q.k === 'tube');
    if (to < 0) return;
    this.tubes.set(to, [...(this.tubes.get(to) ?? []), ...items]);
    this.st[to] = 1;
    if (from !== to && !this.tubes.get(from)?.length) this.st[from] = 0;
    const a = center(th.tx, th.ty), b = center(this.lv.things[to].tx, this.lv.things[to].ty);
    this.fx.push({ k: 'tube', x: a.x, y: a.y, x2: b.x, y2: b.y, text: 'Whoosh! Sent by tube.' });
  }

  /** Friend or host typed a code on a keypad. */
  enterCode(pid: number, i: number, code: string) {
    const th = this.lv.things[i];
    if (!th || th.def?.k !== 'keypad' || this.st[i] || this.phase !== 'play') return;
    const c = center(th.tx, th.ty);
    if (String(code) === th.def.code) { this.st[i] = 1; this.fx.push({ k: 'click', x: c.x, y: c.y, text: '✅ Beep! Code accepted.' }); }
    else this.fx.push({ k: 'bad', to: pid, x: c.x, y: c.y, text: '❌ Wrong code. Bzzt!' });
  }

  // ---------- the world moving ----------
  private updateThings(dt: number) {
    const lv = this.lv, t = this.t;
    // floor plates: anyone standing on them, or a crate resting there
    lv.things.forEach((th, i) => {
      if (th.k === 'plate') {
        const on = [...this.players.values()].some((p) => p.alive && Math.floor(p.x / T) === th.tx && Math.floor(p.y / T) === th.ty)
          || this.foes.some((f) => Math.floor(f.x / T) === th.tx && Math.floor(f.y / T) === th.ty)
          || this.objs.some((o) => o.kind === 0 && !o.held && Math.floor(o.x / T) === th.tx && Math.floor(o.y / T) === th.ty);
        if (on && !this.st[i]) this.fx.push({ k: 'click', x: th.tx * T + T / 2, y: th.ty * T + T / 2 });
        this.st[i] = on ? 1 : 0;
      } else if (th.k === 'button') {
        const until = this.timers.get(i) ?? 0;
        this.st[i] = t < until ? 1 : 0;
      } else if (th.k === 'trip' && this.st[i]) {
        const c = center(th.tx, th.ty);
        if ([...this.players.values()].some((p) => p.alive && Math.hypot(p.x - c.x, p.y - c.y) < 18)) {
          this.st[i] = 0;
          const o = this.addObj(2, c.x, c.y, 'grenade');
          o.boomAt = t + 2.2;
          this.fx.push({ k: 'click', x: c.x, y: c.y, text: '⚠️ Tripwire! Grenade!' });
        }
      }
    });
    this.computeSigs();
    lv.things.forEach((th, i) => {
      const d = th.def;
      if (!d) return;
      if (d.k === 'door' && d.by) {
        const open = d.by.every((s) => this.sigs.has(s)) ? 1 : 0;
        // a closing door never shuts on someone
        if (!open && this.st[i] && [...this.players.values()].some((p) => p.alive && Math.floor(p.x / T) === th.tx && Math.floor(p.y / T) === th.ty)) return;
        if (open !== this.st[i]) this.fx.push({ k: 'click', x: th.tx * T + T / 2, y: th.ty * T + T / 2 });
        this.st[i] = open;
      } else if (d.k === 'secret' && d.by && !this.st[i] && this.sigs.has(d.by)) {
        this.st[i] = 1;
        this.fx.push({ k: 'zap', x: th.tx * T + T / 2, y: th.ty * T + T / 2, text: 'A secret compartment opened!' });
      } else if (d.k === 'gas') {
        let on: boolean;
        if (d.trap) {
          if (d.by && this.sigs.has(d.by)) this.trapUntil.set(d.by, t + 3);
          on = !!d.by && t < (this.trapUntil.get(d.by) ?? 0);
        } else {
          on = !(d.by && this.sigs.has(d.by)) && ((t + th.tx * 0.9 + th.ty * 0.15) % 4.4) < 2.2;
        }
        if (on && !this.st[i]) this.fx.push({ k: 'puff', x: th.tx * T + T / 2, y: th.ty * T + T / 2 });
        this.st[i] = on ? 1 : 0;
      } else if (d.k === 'tube' && d.sendBy && this.sigs.has(d.sendBy) && this.tubes.get(i)?.length) {
        const items = this.tubes.get(i)!;
        this.tubes.delete(i);
        this.sendTube(i, items);
      } else if (d.k === 'ptube') {
        this.st[i] = !d.by || this.sigs.has(d.by) ? 1 : 0;
      }
    });
    // people tubes: step in and whoosh
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const i = thingAt(lv, Math.floor(p.x / T), Math.floor(p.y / T));
      if (i < 0 || lv.things[i].k !== 'ptube' || !this.st[i]) continue;
      const def = lv.things[i].def;
      const to = lv.things.findIndex((q) => q.k === 'ptube' && q.ch === (def?.k === 'ptube' ? def.link : ''));
      if (to < 0) continue;
      const dest = lv.things[to];
      // come out next to the other tube
      const opts = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => ({ tx: dest.tx + dx, ty: dest.ty + dy })).filter((q) => !solidWalk(lv, this.st, q.tx, q.ty));
      const o = opts[0] ?? { tx: dest.tx, ty: dest.ty + 1 };
      this.fx.push({ k: 'whoosh', x: p.x, y: p.y, text: 'Whooosh!' });
      p.x = o.tx * T + T / 2; p.y = o.ty * T + T / 2;
      p.face = Math.atan2(o.ty - dest.ty, o.tx - dest.tx);
      const h = this.objs.find((q) => q.id === p.held);
      if (h) { h.x = p.x; h.y = p.y; }
    }
  }

  private updateObjs(dt: number) {
    const t = this.t;
    for (const o of [...this.objs]) {
      if (!this.objs.includes(o)) continue;
      if (o.boomAt && t >= o.boomAt) { this.explode(o.x, o.y, o.by); this.objs = this.objs.filter((q) => q !== o); for (const p of this.players.values()) if (p.held === o.id) p.held = 0; continue; }
      if (o.held) continue;
      if (o.toss) {
        const k = Math.min(1, dt / Math.max(0.01, o.toss.t));
        o.x += (o.toss.x - o.x) * k; o.y += (o.toss.y - o.y) * k; o.toss.t -= dt;
        if (o.toss.t <= 0) { o.toss = null; this.settle(o); }
        continue;
      }
      if (o.pull) {
        const p = this.players.get(o.pull);
        if (!p || !p.alive) { o.pull = 0; continue; }
        const a = Math.atan2(p.y - o.y, p.x - o.x), d = Math.hypot(p.x - o.x, p.y - o.y);
        if (d < 32) {
          o.pull = 0;
          if (o.kind === 1) { this.give(o.item, p); this.objs = this.objs.filter((q) => q !== o); }
          else if (o.kind === 2 && !p.held) { o.held = p.id; p.held = o.id; }
          else this.settle(o);
          continue;
        }
        const sp = Math.min(d, 560 * dt);
        this.moveObj(o, Math.cos(a) * sp, Math.sin(a) * sp, true);
        continue;
      }
      const speed = Math.hypot(o.vx, o.vy);
      if (speed > 1) {
        const n = Math.ceil((speed * dt) / 8);
        let hit = false;
        for (let s = 0; s < n && !hit; s++) hit = this.moveObj(o, (o.vx * dt) / n, (o.vy * dt) / n, false);
        if (o.dmg) {
          for (const f of this.foes) if (Math.hypot(f.x - o.x, f.y - o.y) < 26) {
            this.hurtFoe(f, o.dmg, Math.atan2(o.vy, o.vx));
            o.vx *= -0.2; o.vy *= -0.2; o.dmg = 0; break;
          }
          if (o.dmg) this.lv.things.forEach((th, i) => {
            if (th.k === 'gen' && this.st[i] > 0 && Math.hypot(th.tx * T + T / 2 - o.x, th.ty * T + T / 2 - o.y) < 34) { this.hurtGen(i, o.dmg * 1); o.vx *= -0.2; o.vy *= -0.2; o.dmg = 0; }
          });
        }
        const k = Math.exp(-dt * (o.kind === 2 ? 2.4 : 1.4));
        o.vx *= k; o.vy *= k;
        if (Math.hypot(o.vx, o.vy) < 40) { o.vx = o.vy = 0; o.dmg = 0; this.settle(o); }
      }
      // walking over items picks them up
      if (o.kind === 1 && speed < 200) {
        for (const p of this.players.values()) if (p.alive && !p.bot && Math.hypot(p.x - o.x, p.y - o.y) < 24) { this.give(o.item, p); this.objs = this.objs.filter((q) => q !== o); break; }
      } else if (o.kind === 2 && !o.boomAt && speed < 200) {
        for (const p of this.players.values()) if (p.alive && !p.bot && Math.hypot(p.x - o.x, p.y - o.y) < 24) { this.give('grenade', p); this.objs = this.objs.filter((q) => q !== o); break; }
      }
    }
  }

  /** Moves a thing one small step. Returns true if it hit something. */
  private moveObj(o: Obj, dx: number, dy: number, soft: boolean): boolean {
    const nx = o.x + dx, ny = o.y + dy;
    const tx = Math.floor(nx / T), ty = Math.floor(ny / T);
    const i = thingAt(this.lv, tx, ty);
    // an item flying into a tube station goes down the tube
    if (i >= 0 && this.lv.things[i].k === 'tube' && o.kind === 1 && !soft) {
      this.objs = this.objs.filter((q) => q !== o);
      this.sendTube(i, [o.item]);
      return true;
    }
    if (solidFly(this.lv, this.st, tx, ty) || (o.kind === 0 && tileAt(this.lv, tx, ty) === BARS)) {
      if (o.kind === 2) {
        // grenades bounce
        if (solidFly(this.lv, this.st, Math.floor(nx / T), Math.floor(o.y / T))) o.vx *= -0.5; else o.vy *= -0.5;
      } else { o.vx = 0; o.vy = 0; if (o.dmg) this.fx.push({ k: 'hit', x: o.x, y: o.y }); o.dmg = 0; }
      return true;
    }
    o.x = nx; o.y = ny;
    return false;
  }

  private updateBolts(dt: number) {
    for (const b of [...this.bolts]) {
      b.life -= dt;
      const n = 3;
      let dead = b.life <= 0;
      for (let s = 0; s < n && !dead; s++) {
        b.x += (b.vx * dt) / n; b.y += (b.vy * dt) / n;
        const tx = Math.floor(b.x / T), ty = Math.floor(b.y / T);
        if (solidFly(this.lv, this.st, tx, ty)) {
          const i = thingAt(this.lv, tx, ty);
          if (i >= 0 && this.lv.things[i].k === 'gen' && !b.foe) this.hurtGen(i, 1);
          this.fx.push({ k: 'hit', x: b.x, y: b.y });
          dead = true; break;
        }
        if (b.foe) {
          for (const p of this.players.values()) if (p.alive && Math.hypot(p.x - b.x, p.y - b.y) < RADIUS + 4) { this.hurt(p, b.dmg, Math.atan2(-b.vy, -b.vx)); dead = true; break; }
        } else {
          for (const f of this.foes) if (Math.hypot(f.x - b.x, f.y - b.y) < (f.kind === 'boss' ? 24 : 16)) { this.hurtFoe(f, b.dmg, Math.atan2(b.vy, b.vx)); dead = true; break; }
        }
      }
      if (dead) this.bolts = this.bolts.filter((q) => q !== b);
    }
  }

  private explode(x: number, y: number, by: number) {
    this.fx.push({ k: 'boom', x, y });
    for (const p of this.players.values()) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (p.alive && d < BOOM_R) this.hurt(p, 2, Math.atan2(y - p.y, x - p.x));
    }
    for (const f of [...this.foes]) if (Math.hypot(f.x - x, f.y - y) < BOOM_R + 8) {
      const a = Math.atan2(f.y - y, f.x - x);
      this.hurtFoe(f, 3, a);
    }
    this.lv.things.forEach((th, i) => {
      const c = center(th.tx, th.ty), d = Math.hypot(c.x - x, c.y - y);
      if (d > BOOM_R + 22) return;
      if (th.k === 'crack' && this.st[i]) { this.st[i] = 0; this.fx.push({ k: 'zap', x: c.x, y: c.y, text: 'The cracked wall broke!' }); }
      else if (th.k === 'gen') this.hurtGen(i, 4);
      else if (th.k === 'device' && th.def?.k === 'device' && th.def.mode === 'boom') this.stopDevice(i);
    });
    for (const o of this.objs) {
      if (o.held) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d > 4 && d < BOOM_R * 1.4) { const a = Math.atan2(o.y - y, o.x - x); o.vx += Math.cos(a) * 300; o.vy += Math.sin(a) * 300; }
    }
    void by;
  }

  private hurtGen(i: number, n: number) {
    if (this.st[i] <= 0) return;
    this.st[i] = Math.max(0, this.st[i] - n);
    const c = center(this.lv.things[i].tx, this.lv.things[i].ty);
    this.fx.push({ k: 'hit', x: c.x, y: c.y });
    if (!this.st[i]) {
      const left = this.lv.things.filter((th, j) => th.k === 'gen' && this.st[j] > 0).length;
      this.fx.push({ k: 'zap', x: c.x, y: c.y, text: 'Generator destroyed!' });
      this.fx.push({ k: 'toast', text: left ? `⚡ Generator down! ${left} to go.` : '⚡ All generators down! Crowe\'s force field is gone. Get him!' });
      if (!left) this.fx.push({ k: 'say', who: VILLAIN, text: 'My force field! No, no, NO!' });
    }
  }

  private gensLeft() { return this.lv.things.some((th, i) => th.k === 'gen' && this.st[i] > 0); }

  private hurtFoe(f: Foe, n: number, a: number) {
    if (f.kind === 'boss' && this.gensLeft()) { this.fx.push({ k: 'block', x: f.x, y: f.y, text: 'Force field!' }); return; }
    f.hp -= n;
    f.vx = Math.cos(a) * 260; f.vy = Math.sin(a) * 260; f.stun = Math.max(f.stun, f.kind === 'boss' ? 0.3 : 0.5);
    f.alert = true;
    this.fx.push({ k: 'hit', x: f.x, y: f.y });
    if (f.hp <= 0) this.foeDown(f);
  }

  private foeDown(f: Foe) {
    this.foes = this.foes.filter((q) => q !== f);
    if (f.kind === 'boss') {
      this.fx.push({ k: 'zap', x: f.x, y: f.y, text: 'Crowe is caught!' });
      this.fx.push({ k: 'say', who: VILLAIN, text: 'Ow! Fine, FINE! I give up! But you will never stop the launch in time!' });
      this.fx.push({ k: 'toast', text: '🚀 Quick, stop the Gloom Rocket at the launch console!' });
    } else {
      this.fx.push({ k: 'puff', x: f.x, y: f.y, text: 'Assassin down!' });
      if (Math.random() < 0.35) this.addObj(1, f.x, f.y, Math.random() < 0.5 ? 'bolts' : 'heart');
    }
  }

  private hurt(p: P, n: number, fromA: number) {
    if (!p.alive || this.t - p.hurtAt < 0.6) return;
    if (this.shieldUp(p) && angDiff(fromA, p.face) < 1.1) { this.fx.push({ k: 'block', x: p.x, y: p.y, text: 'Blocked!' }); return; }
    p.hurtAt = this.t;
    p.hp -= n;
    this.fx.push({ k: 'hit', x: p.x, y: p.y, to: undefined, i: p.id });
    if (p.hp <= 0) this.die(p);
  }

  private die(p: P) {
    p.hp = 0; p.alive = false;
    if (p.held) this.drop(p);
    if (p.bot) { p.downUntil = this.t + 8; this.fx.push({ k: 'puff', x: p.x, y: p.y, text: `${p.name} is down for a bit` }); return; }
    if (this.phase === 'lobby') { p.hp = MAX_HP; p.alive = true; return; }
    this.phase = 'dead';
    this.deadAt = this.t + 3;
    this.onDeath();
    this.fx.push({ k: 'dead', x: p.x, y: p.y, text: `${p.name} was caught! Starting the level over…` });
  }

  private reviveBot(p: P) {
    const h = this.humans().find((q) => q.alive);
    if (!h) return;
    Object.assign(p, { x: h.x, y: h.y, hp: MAX_HP, alive: true, downUntil: 0, path: [] });
  }

  private hazards() {
    const t = this.t;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
      // gas: any puffing vent close by
      for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
        const i = thingAt(this.lv, x, y);
        if (i < 0 || this.lv.things[i].k !== 'gas' || !this.st[i]) continue;
        if (Math.hypot(x * T + T / 2 - p.x, y * T + T / 2 - p.y) < 34 && t - p.gasAt > 0.7) {
          p.gasAt = t;
          p.hurtAt = -9;
          this.hurt(p, 1, p.face + Math.PI);
          if (p.alive) this.fx.push({ k: 'bad', to: p.id, text: '☠️ Gas! Wait until it stops puffing.' });
        }
      }
      const i = thingAt(this.lv, tx, ty);
      if (i >= 0 && this.lv.things[i].k === 'fire' && this.st[i] && t - p.gasAt > 0.7) {
        p.gasAt = t; p.hurtAt = -9;
        this.hurt(p, 1, p.face + Math.PI);
      }
    }
  }

  private checkExit() {
    if (this.phase !== 'play' || this.lv.exit < 0 || !this.st[this.lv.exit]) return;
    const ex = this.lv.things[this.lv.exit];
    for (const p of this.players.values()) {
      if (!p.alive || p.bot) continue;
      if (Math.floor(p.x / T) === ex.tx && Math.floor(p.y / T) === ex.ty) {
        this.phase = 'won';
        this.line = 0;
        this.done.add(this.level);
        this.onWin(this.level);
        this.fx.push({ k: 'win', text: `${p.name} escaped! Level complete!` });
        return;
      }
    }
  }

  // ---------- assassins and Crowe ----------
  private nearestTarget(f: Foe, range: number) {
    let best: P | null = null, bd = range;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - f.x, p.y - f.y);
      if (d < bd && canSee(this.lv, this.st, f.x, f.y, p.x, p.y)) { bd = d; best = p; }
    }
    return best;
  }

  /** Shortest walk on the tile grid (for assassins and bots). */
  private path(fx: number, fy: number, gx: number, gy: number, max = 500): { x: number; y: number }[] {
    const lv = this.lv, w = lv.w;
    const s = Math.floor(fy / T) * w + Math.floor(fx / T), g = Math.floor(gy / T) * w + Math.floor(gx / T);
    if (s === g) return [];
    const prev = new Map<number, number>([[s, -1]]);
    const q = [s];
    let found = false;
    for (let qi = 0; qi < q.length && qi < max; qi++) {
      const c = q[qi];
      if (c === g) { found = true; break; }
      const cx = c % w, cy = Math.floor(c / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, n = ny * w + nx;
        if (prev.has(n) || (n !== g && solidWalk(lv, this.st, nx, ny))) continue;
        prev.set(n, c); q.push(n);
      }
    }
    if (!found && !prev.has(g)) return [];
    const out: { x: number; y: number }[] = [];
    for (let c = g; c !== s && c >= 0; c = prev.get(c)!) out.unshift({ x: (c % w) * T + T / 2, y: Math.floor(c / w) * T + T / 2 });
    return out;
  }

  private stepToward(b: { x: number; y: number; face: number }, path: { x: number; y: number }[], sp: number, dt: number) {
    const n = path[0];
    if (!n) return;
    const d = Math.hypot(n.x - b.x, n.y - b.y);
    if (d < 6) { path.shift(); return; }
    const a = Math.atan2(n.y - b.y, n.x - b.x);
    b.face = a;
    b.x += Math.cos(a) * Math.min(d, sp * dt);
    collide(this.lv, this.st, b, RADIUS);
    b.y += Math.sin(a) * Math.min(d, sp * dt);
    collide(this.lv, this.st, b, RADIUS);
  }

  private foeThink(f: Foe, dt: number) {
    if (this.phase !== 'play') return;
    if (f.stun > 0) {
      f.stun -= dt;
      const sp = Math.hypot(f.vx, f.vy);
      if (sp > 1) {
        const ox = f.x, oy = f.y;
        f.x += f.vx * dt; f.y += f.vy * dt;
        collide(this.lv, this.st, f, RADIUS, (lv, st, tx, ty) => solidWalk(lv, st, tx, ty) && !this.isPit(tx, ty));
        // slammed into a wall
        if (sp > 500 && Math.hypot(f.x - ox - f.vx * dt, f.y - oy - f.vy * dt) > 2) { f.vx = f.vy = 0; this.hurtFoe(f, 1, 0); if (!this.foes.includes(f)) return; }
        const k = Math.exp(-dt * 3.2);
        f.vx *= k; f.vy *= k;
      }
      // pushed into a pit
      if (this.isPit(Math.floor(f.x / T), Math.floor(f.y / T)) && f.kind !== 'boss') {
        this.fx.push({ k: 'fall', x: f.x, y: f.y, text: 'Aaaah! (into the pit)' });
        this.foeDown(f);
      }
      return;
    }
    const t = this.t;
    const tg = this.nearestTarget(f, f.kind === 'boss' ? 14 * T : 8 * T);
    if (tg && !f.alert) { f.alert = true; this.fx.push({ k: 'bad', x: f.x, y: f.y - 20, text: '!' }); }
    if (!tg) f.alert = false;
    f.cd -= dt;
    f.think -= dt;
    const fire = this.lv.things[thingAt(this.lv, Math.floor(f.x / T), Math.floor(f.y / T))];
    if (fire?.k === 'fire' && this.st[this.lv.at[Math.floor(f.y / T) * this.lv.w + Math.floor(f.x / T)]]) { f.hp -= dt; if (f.hp <= 0) { this.foeDown(f); return; } }
    if (!tg) {
      // wander about
      if (f.think <= 0) {
        f.think = rand(2, 4);
        const tx = Math.floor(f.x / T) + Math.round(rand(-3, 3)), ty = Math.floor(f.y / T) + Math.round(rand(-3, 3));
        f.path = solidWalk(this.lv, this.st, tx, ty) ? [] : this.path(f.x, f.y, tx * T + T / 2, ty * T + T / 2, 120);
      }
      this.stepToward(f, f.path, 55, dt);
      return;
    }
    const d = Math.hypot(tg.x - f.x, tg.y - f.y), a = Math.atan2(tg.y - f.y, tg.x - f.x);
    f.face = a;
    const keep = f.kind === 'blade' ? 0 : f.kind === 'boss' ? 5 * T : f.kind === 'bow' ? 4.5 * T : 5 * T;
    if (f.think <= 0) {
      f.think = 0.4;
      if (d > keep + T) f.path = this.path(f.x, f.y, tg.x, tg.y, 600);
      else if (d < keep - T && keep) {
        const bx = f.x - Math.cos(a) * 2 * T, by = f.y - Math.sin(a) * 2 * T;
        f.path = solidWalk(this.lv, this.st, Math.floor(bx / T), Math.floor(by / T)) ? [] : [{ x: bx, y: by }];
      } else f.path = [];
    }
    const sp = f.kind === 'blade' ? 118 : f.kind === 'boss' ? 70 : 90;
    if (f.kind === 'blade' && d < 30) f.path = [];
    this.stepToward(f, f.path, sp, dt);
    f.face = a;
    if (f.kind === 'blade') {
      if (d < 34 && f.cd <= 0) { f.cd = 0.9; this.hurt(tg, 1, Math.atan2(f.y - tg.y, f.x - tg.x)); this.fx.push({ k: 'hit', x: tg.x, y: tg.y }); }
    } else if (f.kind === 'bow') {
      if (f.cd <= 0) { f.cd = rand(1.6, 2.2); this.fireBolt(f.x, f.y, a + rand(-0.06, 0.06), true, 1); }
    } else {
      if (f.cd <= 0) {
        f.cd = f.kind === 'boss' ? rand(3, 4) : rand(3.8, 4.8);
        const o = this.addObj(2, f.x, f.y, 'grenade');
        o.boomAt = t + 2.4;
        o.toss = { x: tg.x + rand(-20, 20), y: tg.y + rand(-20, 20), t: 0.7 };
        this.fx.push({ k: 'whoosh', x: f.x, y: f.y });
      }
      if (f.kind === 'boss') {
        f.spawnAt -= dt;
        if (f.spawnAt <= 0 && this.foes.length < 4) {
          f.spawnAt = 13;
          const kinds: AssassinKind[] = ['blade', 'bow', 'bomb'];
          const k = kinds[Math.floor(Math.random() * 3)];
          this.addFoe(k, f.x + rand(-20, 20), f.y + rand(-20, 20));
          this.fx.push({ k: 'say', who: VILLAIN, text: 'Assassins, to me!' });
        }
      }
    }
  }

  // ---------- bots: helper agents with their own crossbow ----------
  private botThink(p: P, dt: number) {
    if (!p.alive) { p.btn = 0; return; }
    p.btn = 0;
    p.think -= dt;
    const lead = this.humans().filter((q) => q.alive).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    // shoot the nearest assassin it can see
    let foe: Foe | null = null, fd = 7 * T;
    for (const f of this.foes) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < fd && canSee(this.lv, this.st, p.x, p.y, f.x, f.y)) { fd = d; foe = f; } }
    if (foe && this.phase === 'play' && this.t - p.shootAt > 1.1) {
      p.shootAt = this.t;
      p.face = Math.atan2(foe.y - p.y, foe.x - p.x);
      this.fireBolt(p.x, p.y, p.face + rand(-0.08, 0.08), false, 1);
    }
    if (!lead) return;
    const d = Math.hypot(lead.x - p.x, lead.y - p.y);
    if (p.think <= 0) {
      p.think = 0.5;
      p.path = d > 2.5 * T ? this.path(p.x, p.y, lead.x, lead.y, 700) : [];
      if (d > 14 * T) { p.x = lead.x; p.y = lead.y; p.path = []; }
    }
    // walk with the same buttons a person would press, so the same rules apply
    const n = p.path[0];
    if (n) {
      if (Math.hypot(n.x - p.x, n.y - p.y) < 8) p.path.shift();
      else {
        const dx = n.x - p.x, dy = n.y - p.y;
        p.btn = (dx > 4 ? RIGHT : dx < -4 ? LEFT : 0) | (dy > 4 ? DOWN : dy < -4 ? UP : 0);
      }
    }
  }

  // ---------- snapshot ----------
  snapshot(): Snap {
    const t = this.t;
    return {
      t: 's', time: t, ph: this.phase, lv: this.level, line: this.line, left: Math.max(0, Math.ceil(this.deadAt - t)),
      st: this.st.slice(), bag: [...this.bag.entries()].filter(([, n]) => n > 0), codes: this.codes.slice(), papers: this.papers.length, bolts: this.bag.get('bolts') ?? 0,
      p: [...this.players.values()].map((p) => [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.face * 100), p.hp,
        (p.alive ? PF_ALIVE : 0) | (this.shieldUp(p) ? PF_SHIELD : 0) | (t - p.hurtAt < 0.4 ? PF_HURT : 0) | (p.bot ? PF_BOT : 0), Math.round(p.tk), p.held]),
      o: this.objs.map((o) => [o.id, o.kind, Math.round(o.x), Math.round(o.y), o.kind === 1 ? ITEM_LIST.indexOf(itemKind(o.item)) : o.boomAt ? Math.max(1, Math.ceil((o.boomAt - t) * 10)) : 0, o.held]),
      f: this.foes.map((f) => [f.id, FOE_KINDS.indexOf(f.kind), Math.round(f.x), Math.round(f.y), f.hp, Math.round(f.face * 100),
        (f.stun > 0 ? 1 : 0) | (f.kind === 'boss' && this.gensLeft() ? 2 : 0) | (f.alert ? 4 : 0)]),
      b: this.bolts.map((b) => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.foe ? 1 : 0]),
      done: [...this.done],
    };
  }
}

/** A player in a snapshot, unpacked. */
export interface Seen { id: number; x: number; y: number; face: number; hp: number; alive: boolean; shield: boolean; hurt: boolean; bot: boolean; tk: number; held: number }
export function unpackP(a: PackedP): Seen {
  return { id: a[0], x: a[1], y: a[2], face: a[3] / 100, hp: a[4], alive: !!(a[5] & PF_ALIVE), shield: !!(a[5] & PF_SHIELD), hurt: !!(a[5] & PF_HURT), bot: !!(a[5] & PF_BOT), tk: a[6], held: a[7] };
}

export { LEVELS };
