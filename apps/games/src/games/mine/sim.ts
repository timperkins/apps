// Mine's rules, from Tim's handwritten page. You start in a lobby with 3 start portals; stepping into one starts a
// round with whoever is in it. The map is 300 × 300 blocks and 100 high, full of ore. Mine, sell ore for blocks,
// tools and weapons, and fight: last one standing wins. The map shrinks 25 blocks every 5 minutes, and right away
// once only 2 people are left. If you're knocked out you go to a room with a vending machine, a computer and a TV
// that shows the round still going (whoever holds the remote picks what it shows; Shift steals the remote).
//
// No DOM here: the host's game is the real one and friends get snapshots. Bots fill the empty spots.
import { Crowd, type Place, type Walker } from '../../hub/crowd';
import { personName } from '../../hub/people';
import { cleanCharacter, randomCharacter, type Character } from '../../hub/character';
import {
  ARENA, B, BLOCKS, BORDER_DPS, COUNTDOWN, FIST_DMG, HIT_REACH, HP_MAX, ITEM, ITEMS, ITEM_INDEX, MAX_PLAYERS, MIN_SIZE, ORES, ORE_BY_ID, OVER_SECS,
  PORTALS, REACH, SHRINK_BY, SHRINK_EVERY, best, breakTime, type Item,
} from './data';
import { BODY_H, LOBBY, ORE_STAND, PAD, PADS, RING, ROOM, World, collides, padOf, step, type Body } from './world';

export { MAX_PLAYERS };
export type Where = 'lobby' | 'arena' | 'room';
/** What someone has in their hand, for everyone else to see (item index, or one of these). */
export const HELD = { none: -1, soda: -2, chips: -3, remote: -4 } as const;

// ---------- messages ----------
export type ToHost =
  /** Something bought with O-coins for this round. */
  | { t: 'boost'; b: string }
  | { t: 'hi'; name: string; look?: Character }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; h: number; q: number }
  | { t: 'dig'; x: number; y: number; z: number }
  | { t: 'put'; x: number; y: number; z: number; item: string }
  | { t: 'hit'; id: number }
  | { t: 'shoot'; x: number; y: number; z: number; dx: number; dy: number; dz: number; pow: number }
  | { t: 'buy'; item: string }
  | { t: 'sell'; ore: string }
  | { t: 'eat'; item: string }
  | { t: 'fall'; d: number }
  | { t: 'swing' }
  | { t: 'remote'; a: 'take' | 'steal' | 'drop' }
  | { t: 'tv'; f: number; yaw: number; pitch: number; dist: number }
  | { t: 'nom'; k: 'sip' | 'crunch' | 'slurp' | 'vend' }
  | { t: 'lobby' };
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'roster'; ps: [number, string, Character, number][] }
  /** You've moved to another place (q counts moves, so old positions are ignored). */
  | { t: 'go'; w: Where; m: number; seed: number; x: number; y: number; z: number; q: number }
  /** Blocks that changed in a round's map: index, block, index, block... */
  | { t: 'edits'; m: number; e: number[]; all?: boolean }
  /** Snapshot. ps: people where you are; ap: people in the round (for the TV). PS numbers each: id, x, y, z, yaw, pitch (x100), hp, held, swing. pr: arrows x, y, z, vx, vy, vz (x100). */
  | { t: 's'; time: number; ps: number[]; ap?: number[]; pr?: number[] }
  /** Each pad: people on it, when the round starts (host time, 0 if not counting), people still in its round (-1 if none). */
  | { t: 'pads'; pads: [number, number, number][] }
  | { t: 'round'; m: number; border: number; shrinkAt: number; alive: number; total: number; over: boolean; winner: string; startedAt: number }
  | { t: 'inv'; items: Record<string, number>; ores: Record<string, number>; coins: number }
  | { t: 'kb'; vx: number; vy: number; vz: number }
  | { t: 'fx'; k: 'break' | 'hit' | 'boom' | 'shoot' | 'swing' | 'put' | 'sip' | 'crunch' | 'slurp' | 'vend' | 'ko'; x: number; y: number; z: number; b?: number; c?: number }
  | { t: 'msg'; text: string }
  | { t: 'kill'; n: number }
  | { t: 'feed'; text: string }
  | { t: 'out'; place: number; by: string }
  | { t: 'over'; winner: string; id: number }
  | { t: 'tv'; holder: number; f: number; yaw: number; pitch: number; dist: number };
export const PS = 9;

// ---------- the host ----------
interface Bot {
  goal: [number, number, number]; target: number; think: number; dig: [number, number, number] | null; digT: number;
  stuckT: number; detour: number; lastX: number; lastZ: number; shop: number; pillarFrom: number; hitCd: number; err: number;
}
export interface P {
  id: number; name: string; look: Character; bot: boolean;
  where: Where; m: number; q: number;
  x: number; y: number; z: number; yaw: number; pitch: number; held: number; swing: number;
  hp: number; lastHurt: number; regen: number; hitCd: number; lastBy: number;
  items: Record<string, number>; ores: Record<string, number>; coins: number; kills: number;
  body: Body; kx: number; kz: number; ai: Bot | null;
}
interface Arrow { x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; dmg: number; life: number }
interface Tnt { x: number; y: number; z: number; at: number }
export interface Match {
  m: number; seed: number; world: World;
  people: Set<number>; startedAt: number; total: number;
  half: number; shrinkAt: number; shrunkFor2: boolean; minAt: number;
  edits: Map<number, number>; pending: number[];
  arrows: Arrow[]; tnts: Tnt[];
  over: boolean; overAt: number; winner: string; places: number;
  tv: { holder: number; f: number; yaw: number; pitch: number; dist: number };
  dirty: boolean;
}

const START_ITEMS = () => ({ pick0: 1, apple: 2 } as Record<string, number>);
const CENTER = ARENA / 2;
/** What there is to look at in the lobby. */
const SIGHTS: Place[] = [
  { x: ORE_STAND.x + 0.5, y: ORE_STAND.z - 0.5, r: 3, from: [0.5, Math.PI - 0.5], kind: 'shop' },
  { x: RING.x, y: RING.z, r: RING.r * 0.55, kind: 'ring' },
  { x: RING.x, y: RING.z, r: RING.r + 1 },
  // the portal signs, and the big MINE sign
  ...PADS.map(([x, z]): Place => ({ x: x + PAD / 2, y: z + PAD / 2, r: PAD / 2 + 2.4, from: [0.6, Math.PI - 0.6] })),
  { x: LOBBY.sx / 2, y: 1, r: 19, from: [1.2, 1.94] },
];

export class Host {
  players = new Map<number, P>();
  matches: (Match | null)[] = Array.from({ length: PORTALS }, () => null);
  /** When each pad's round starts (0: nobody on it). */
  padAt: number[] = Array.from({ length: PORTALS }, () => 0);
  botFill = 4;
  out: { to: number; m: ToFriend }[] = [];
  readonly lobby = new World('lobby');
  readonly room = new World('room');
  private nextId = 0;
  private nextBot = 1000;
  private start = performance.now();
  private dirtyInv = new Set<number>();
  private rosterDirty = false;
  private padsKey = '';
  private lastSlow = 0;
  /** Tim: 17 to 20 computer players (28 to 33 when there is no school) walking around the lobby and into the portals. */
  readonly crowd: Crowd<Character> = new Crowd<Character>({
    near: 0.5, gap: 1.1, id: () => this.nextBot++, look: () => randomCharacter(), names: () => [...this.players.values()].map((p) => p.name),
    // strolling stays off the pads
    spot: () => [2 + Math.random() * (LOBBY.sx - 4), 16 + Math.random() * (LOBBY.sz - 18)],
    places: () => SIGHTS, free: (x, z) => !collides(this.lobby, x, LOBBY.floor, z) && padOf(x, z) < 0,
    reach: 2, who: (id) => { const p = this.players.get(id); return p?.where === 'lobby' ? { x: p.x, y: p.z } : null; },
    door: () => [LOBBY.spawn[0] + (Math.random() - 0.5) * 6, LOBBY.spawn[2] + Math.random() * 3],
    gates: () => PADS.map(([x, z]) => ({ x: x + PAD / 2, y: z + PAD / 2, r: PAD / 2 - 0.4 })),
    hot: () => this.padAt.findIndex((at) => at > 0),
    // while a round is about to start they wait on the pad; otherwise they're off through the portal
    enter: (_, i) => (this.padAt[i] ? 'stay' : 'gone'),
    born: (w) => { this.walker(w); },
    left: (w) => { if (this.players.get(w.id)?.where === 'lobby') { this.players.delete(w.id); this.rosterDirty = true; } },
  });

  now() { return (performance.now() - this.start) / 1000; }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }

  private to(id: number, m: ToFriend) { const p = this.players.get(id); if (p && !p.bot) this.out.push({ to: id, m }); }
  private toAll(m: ToFriend) { this.out.push({ to: -1, m }); }
  private toMatch(mt: Match, m: ToFriend) { for (const id of mt.people) this.to(id, m); }
  private toWhere(w: Where, mi: number, m: ToFriend) { for (const p of this.players.values()) if (p.where === w && (w === 'lobby' || p.m === mi)) this.to(p.id, m); }
  private msg(id: number, text: string) { this.to(id, { t: 'msg', text }); }

  // ---------- people coming and going ----------
  join(name: string, look?: Character): number {
    const id = this.nextId++;
    const [x, y, z] = LOBBY.spawn;
    const p: P = {
      id, name: String(name || 'Miner').slice(0, 14), look: cleanCharacter(look), bot: false,
      where: 'lobby', m: -1, q: 0, x, y, z, yaw: Math.PI, pitch: 0, held: -1, swing: 0,
      hp: HP_MAX, lastHurt: 0, regen: 0, hitCd: 0, lastBy: -1,
      items: START_ITEMS(), ores: {}, coins: 0, kills: 0,
      body: { x, y, z, vy: 0, ground: true, fallFrom: y }, kx: 0, kz: 0, ai: null,
    };
    this.players.set(id, p);
    this.out.push({ to: id, m: { t: 'welcome', id } });
    this.rosterDirty = true;
    this.goLobby(p, false);
    this.padsKey = '';
    return id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.where === 'arena') this.knockOut(p, null, true);
    const mt = p.m >= 0 ? this.matches[p.m] : null;
    if (mt) { mt.people.delete(id); if (mt.tv.holder === id) this.setHolder(mt, -1); }
    this.players.delete(id);
    this.rosterDirty = true;
  }

  private walker(w: Walker<Character>) {
    this.players.set(w.id, {
      id: w.id, name: w.name, look: w.look, bot: true, where: 'lobby', m: -1, q: 0,
      x: w.x, y: LOBBY.floor, z: w.y, yaw: Math.random() * 6, pitch: 0, held: -1, swing: 0,
      hp: HP_MAX, lastHurt: 0, regen: 0, hitCd: 0, lastBy: -1, items: {}, ores: {}, coins: 0, kills: 0,
      body: { x: w.x, y: LOBBY.floor, z: w.y, vy: 0, ground: true, fallFrom: LOBBY.floor }, kx: 0, kz: 0, ai: null,
    });
    this.rosterDirty = true;
  }

  private walk(dt: number) {
    this.crowd.step(dt);
    for (const w of this.crowd.list) {
      const p = this.players.get(w.id);
      if (!p) continue;
      if (w.down) continue;
      if (p.hp <= 0) { p.hp = HP_MAX; p.body = { x: w.x, y: LOBBY.floor, z: w.y, vy: 0, ground: true, fallFrom: LOBBY.floor }; }
      const b = p.body, moving = !!(w.dx || w.dy);
      step(this.lobby, b, w.dx, w.dy, moving && Math.random() < dt * 0.15, 3.2 + (w.id % 5) * 0.3, dt);
      if (Math.abs(p.kx) + Math.abs(p.kz) > 0.1) { for (const [kx, kz] of [[p.kx * dt, 0], [0, p.kz * dt]]) if (!collides(this.lobby, b.x + kx, b.y, b.z + kz)) { b.x += kx; b.z += kz; } const k = Math.exp(-dt * 8); p.kx *= k; p.kz *= k; }
      if (w.face) p.yaw = Math.atan2(w.face.x - b.x, w.face.y - b.z);
      else if (moving) p.yaw = Math.atan2(w.dx, w.dy);
      const foe = w.foe >= 0 ? this.players.get(w.foe) : undefined;
      if (foe && Math.random() < dt * 1.3 && Math.hypot(foe.x - b.x, foe.z - b.z) < 2.6) this.melee(p, foe);
      p.x = w.x = b.x; p.y = b.y; p.z = w.y = b.z;
    }
  }

  private addBot(mt: Match, who?: Walker<Character>): P {
    const id = who?.id ?? this.nextBot++;
    const p: P = {
      id, name: who?.name ?? personName([...this.players.values()].map((p) => p.name)), look: who?.look ?? randomCharacter(), bot: true, where: 'arena', m: mt.m, q: 0,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, held: ITEM_INDEX.pick0, swing: 0,
      hp: HP_MAX, lastHurt: 0, regen: 0, hitCd: 0, lastBy: -1,
      items: START_ITEMS(), ores: {}, coins: 0, kills: 0,
      body: { x: 0, y: 0, z: 0, vy: 0, ground: false, fallFrom: 0 }, kx: 0, kz: 0,
      ai: { goal: [CENTER, 40, CENTER], target: -1, think: 0, dig: null, digT: 0, stuckT: 0, detour: 0, lastX: 0, lastZ: 0, shop: 10 + Math.random() * 10, pillarFrom: -1, hitCd: 0, err: 0.4 + Math.random() * 0.5 },
    };
    this.players.set(id, p);
    this.rosterDirty = true;
    return p;
  }

  private moveTo(p: P, w: Where, m: number, x: number, y: number, z: number) {
    p.where = w; p.m = m; p.q++;
    p.x = x; p.y = y; p.z = z;
    p.body = { x, y, z, vy: 0, ground: false, fallFrom: y };
    p.kx = p.kz = 0;
    const mt = m >= 0 ? this.matches[m] : null;
    this.to(p.id, { t: 'go', w, m, seed: mt?.seed ?? 0, x, y, z, q: p.q });
    if (mt && w !== 'lobby') {
      const e: number[] = [];
      for (const [i, b] of mt.edits) e.push(i, b);
      this.to(p.id, { t: 'edits', m, e, all: true });
      this.sendRound(mt);
      this.to(p.id, { t: 'tv', ...mt.tv });
    }
  }

  private goLobby(p: P, msg = true) {
    const old = p.m >= 0 ? this.matches[p.m] : null;
    if (old) { old.people.delete(p.id); if (old.tv.holder === p.id) this.setHolder(old, -1); }
    const [x, y, z] = LOBBY.spawn;
    p.held = -1;
    this.moveTo(p, 'lobby', -1, x + (Math.random() - 0.5) * 4, y, z + (Math.random() - 0.5) * 2);
    this.padsKey = '';
    if (msg) this.msg(p.id, 'Back in the lobby. Step into a portal to play!');
  }

  private goRoom(p: P, mt: Match) {
    const [x, y, z] = ROOM.spawn;
    p.held = -1;
    mt.people.add(p.id);
    this.moveTo(p, 'room', mt.m, x + (Math.random() - 0.5) * 6, y, z + (Math.random() - 0.5) * 2);
  }

  // ---------- rounds ----------
  private startRound(pad: number, ids: number[]) {
    const seed = (Math.random() * 1e9) | 0;
    const mt: Match = {
      m: pad, seed, world: new World('arena', seed), people: new Set(), startedAt: this.now(), total: 0,
      half: ARENA / 2, shrinkAt: this.now() + SHRINK_EVERY, shrunkFor2: false, minAt: 0,
      edits: new Map(), pending: [], arrows: [], tnts: [],
      over: false, overAt: 0, winner: '', places: 0,
      tv: { holder: -1, f: -1, yaw: 0.6, pitch: 0.45, dist: 9 }, dirty: true,
    };
    this.matches[pad] = mt;
    const fighters = ids.map((id) => this.players.get(id)!).filter(Boolean);
    const bots = Math.max(0, Math.min(MAX_PLAYERS, this.botFill) - fighters.length);
    // whoever is standing on the pad and really wants to play goes first; the rest stay behind
    const keen = this.crowd.ready(pad).slice(0, bots);
    for (const w of keen) this.crowd.drop(w);
    for (let i = 0; i < bots; i++) fighters.push(this.addBot(mt, keen[i]));
    // spread everyone around a big circle, so you have time to mine before anyone finds you
    const a0 = Math.random() * Math.PI * 2;
    fighters.forEach((p, i) => {
      const a = a0 + (i / fighters.length) * Math.PI * 2;
      const r = fighters.length === 1 ? 0 : 95;
      const x = Math.floor(CENTER + Math.cos(a) * r) + 0.5, z = Math.floor(CENTER + Math.sin(a) * r) + 0.5;
      const y = mt.world.standY(x, z);
      p.hp = HP_MAX; p.items = START_ITEMS(); p.ores = {}; p.coins = 0; p.kills = 0; p.lastBy = -1; p.held = ITEM_INDEX.pick0;
      mt.people.add(p.id);
      this.moveTo(p, 'arena', pad, x, y, z);
      p.yaw = Math.atan2(CENTER - x, CENTER - z);
      if (p.ai) p.ai.goal = [x + (Math.random() - 0.5) * 30, 28 + Math.random() * 25, z + (Math.random() - 0.5) * 30];
      this.dirtyInv.add(p.id);
    });
    mt.total = fighters.length;
    mt.tv.f = fighters[0]?.id ?? -1;
    this.padAt[pad] = 0;
    this.padsKey = '';
    this.toMatch(mt, { t: 'msg', text: `⛏️ Round on! ${fighters.length} miners. Mine ore, sell it in the shop (B), and be the last one standing!` });
    this.sendRound(mt);
  }

  private sendRound(mt: Match) { mt.dirty = true; }

  private alive(mt: Match) { return [...mt.people].map((id) => this.players.get(id)!).filter((p) => p && p.where === 'arena' && p.m === mt.m); }

  private shrink(mt: Match, why: string) {
    const was = mt.half;
    mt.half = Math.max(MIN_SIZE / 2, mt.half - SHRINK_BY / 2);
    mt.shrinkAt = this.now() + SHRINK_EVERY;
    if (mt.half !== was) {
      const size = Math.round(mt.half * 2);
      this.toMatch(mt, { t: 'msg', text: `🟥 ${why} The map shrank to ${size} × ${size}!` });
      if (mt.half <= MIN_SIZE / 2) mt.minAt = this.now();
    }
    this.sendRound(mt);
  }

  private knockOut(p: P, by: P | null, left = false) {
    const mt = this.matches[p.m];
    if (!mt || p.where !== 'arena') return;
    const place = this.alive(mt).length;
    mt.places++;
    // what you mined goes to whoever knocked you out
    if (by && by !== p) {
      by.kills++;
      for (const [k, v] of Object.entries(p.ores)) by.ores[k] = (by.ores[k] ?? 0) + v;
      by.coins += Math.floor(p.coins / 2);
      this.dirtyInv.add(by.id);
      if (!by.bot) { this.msg(by.id, `You knocked out ${p.name}! Their ore is yours.`); this.to(by.id, { t: 'kill', n: by.kills }); }
    }
    this.toMatch(mt, { t: 'fx', k: 'ko', x: p.x, y: p.y, z: p.z, c: p.id });
    this.toMatch(mt, { t: 'feed', text: by && by !== p ? `${by.name} ⚔️ ${p.name}` : left ? `${p.name} left` : `${p.name} is out` });
    p.items = {}; p.ores = {}; p.coins = 0; p.hp = HP_MAX;
    if (p.bot || left) { p.where = 'lobby'; mt.people.delete(p.id); if (p.bot) this.players.delete(p.id); this.rosterDirty = true; }
    else {
      this.to(p.id, { t: 'out', place, by: by && by !== p ? by.name : '' });
      this.goRoom(p, mt);
    }
    this.dirtyInv.add(p.id);
    const left2 = this.alive(mt);
    if (left2.length === 2 && !mt.shrunkFor2) { mt.shrunkFor2 = true; this.shrink(mt, 'Only 2 left!'); }
    if (left2.length <= 1 && !mt.over) this.endRound(mt, left2[0] ?? null);
    this.sendRound(mt);
  }

  private endRound(mt: Match, w: P | null) {
    mt.over = true;
    mt.overAt = this.now() + OVER_SECS;
    mt.winner = w?.name ?? '';
    this.toMatch(mt, { t: 'over', winner: mt.winner, id: w?.id ?? -1 });
    this.sendRound(mt);
  }

  private closeRound(mt: Match) {
    for (const id of [...mt.people]) {
      const p = this.players.get(id);
      if (!p) continue;
      if (p.bot) { this.players.delete(id); this.rosterDirty = true; continue; }
      this.goLobby(p);
    }
    this.matches[mt.m] = null;
    this.padsKey = '';
  }

  // ---------- blocks ----------
  private setBlock(mt: Match, x: number, y: number, z: number, b: number) {
    if (!mt.world.inside(x, y, z)) return;
    mt.world.set(x, y, z, b);
    const i = (y * mt.world.sz + z) * mt.world.sx + x;
    mt.edits.set(i, b);
    mt.pending.push(i, b);
  }

  private dig(p: P, x: number, y: number, z: number) {
    const mt = this.matches[p.m];
    if (!mt || p.where !== 'arena' || mt.over) return;
    const w = mt.world;
    const b = w.get(x, y, z);
    if (b === B.air || !w.inside(x, y, z)) return;
    const d = BLOCKS[b];
    const fix = () => this.to(p.id, { t: 'edits', m: mt.m, e: [(y * w.sz + z) * w.sx + x, b] });
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - (p.y + 1.5), z + 0.5 - p.z) > REACH + 2) return fix();
    if (!isFinite(breakTime(b, best(p.items, 'pick')))) { fix(); this.msg(p.id, `${d.name} needs a better pickaxe!`); return; }
    this.setBlock(mt, x, y, z, B.air);
    mt.tnts = mt.tnts.filter((t) => !(t.x === x && t.y === y && t.z === z));
    this.toMatch(mt, { t: 'fx', k: 'break', x, y, z, b, c: p.id });
    if (d.drop) {
      if (ORE_BY_ID[d.drop]) p.ores[d.drop] = (p.ores[d.drop] ?? 0) + 1;
      else p.items[d.drop] = (p.items[d.drop] ?? 0) + 1;
      this.dirtyInv.add(p.id);
    }
  }

  private put(p: P, x: number, y: number, z: number, item: string) {
    const mt = this.matches[p.m];
    const it = ITEM[item];
    if (!mt || p.where !== 'arena' || mt.over || !it?.block || (p.items[item] ?? 0) <= 0) return;
    const w = mt.world;
    if (!w.inside(x, y, z) || w.get(x, y, z) !== B.air) return;
    if (Math.hypot(x + 0.5 - p.x, y + 0.5 - (p.y + 1.5), z + 0.5 - p.z) > REACH + 2) return;
    // not inside anyone
    for (const q of this.alive(mt)) {
      if (x + 1 > q.x - 0.3 && x < q.x + 0.3 && z + 1 > q.z - 0.3 && z < q.z + 0.3 && y + 1 > q.y && y < q.y + BODY_H) {
        if (q.id !== p.id || it.block !== B.tnt) return this.to(p.id, { t: 'edits', m: mt.m, e: [(y * w.sz + z) * w.sx + x, B.air] });
      }
    }
    p.items[item]--;
    if (p.items[item] <= 0) delete p.items[item];
    this.dirtyInv.add(p.id);
    this.setBlock(mt, x, y, z, it.block);
    this.toMatch(mt, { t: 'fx', k: 'put', x, y, z, b: it.block, c: p.id });
    if (it.block === B.tnt) mt.tnts.push({ x, y, z, at: this.now() + 3 });
  }

  private boom(mt: Match, x: number, y: number, z: number, by: number) {
    const R = 3.3;
    for (let dy = -4; dy <= 4; dy++) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy + dz * dz > R * R) continue;
      const bx = x + dx, by2 = y + dy, bz = z + dz;
      const b = mt.world.get(bx, by2, bz);
      if (b === B.air || b === B.bedrock || b === B.obsidian || !mt.world.inside(bx, by2, bz)) continue;
      if (b === B.tnt && (dx || dy || dz)) { const t = mt.tnts.find((t) => t.x === bx && t.y === by2 && t.z === bz); if (t) t.at = Math.min(t.at, this.now() + 0.25); continue; }
      this.setBlock(mt, bx, by2, bz, B.air);
    }
    this.toMatch(mt, { t: 'fx', k: 'boom', x: x + 0.5, y: y + 0.5, z: z + 0.5, c: by });
    const owner = this.players.get(by) ?? null;
    for (const q of this.alive(mt)) {
      const d = Math.hypot(q.x - x - 0.5, q.y + 0.9 - y - 0.5, q.z - z - 0.5);
      if (d > 5.5) continue;
      const k = 1 - d / 5.5;
      this.hurt(q, 70 * k, owner, (q.x - x - 0.5) / (d || 1) * 12 * k, 7 * k, (q.z - z - 0.5) / (d || 1) * 12 * k);
    }
  }

  // ---------- fighting ----------
  private hurt(q: P, dmg: number, by: P | null, kx = 0, ky = 0, kz = 0, armor = true) {
    if (q.where === 'lobby') return this.practice(q, dmg, by, kx, ky, kz);
    if (q.where !== 'arena') return;
    const mt = this.matches[q.m];
    if (!mt || mt.over) return;
    const guard = armor ? best(q.items, 'armor')?.guard ?? 0 : 0;
    const d = Math.max(1, Math.round(dmg * (1 - guard)));
    q.hp -= d;
    q.lastHurt = this.now();
    if (by) q.lastBy = by.id;
    this.toMatch(mt, { t: 'fx', k: 'hit', x: q.x, y: q.y + 1.2, z: q.z, b: d, c: q.id });
    if (kx || ky || kz) {
      if (q.bot) { q.kx += kx; q.kz += kz; q.body.vy = Math.max(q.body.vy, ky); q.body.ground = false; }
      else this.to(q.id, { t: 'kb', vx: kx, vy: ky, vz: kz });
    }
    if (q.hp <= 0) this.knockOut(q, by ?? (q.lastBy >= 0 ? this.players.get(q.lastBy) ?? null : null));
  }

  /** Tim: "in waiting rooms you can fight if it is about a way of fighting". Only practice: you lose nothing, and walk in again through the door. */
  private practice(q: P, dmg: number, by: P | null, kx: number, ky: number, kz: number) {
    if (!by || q.hp <= 0) return;
    const d = Math.max(18, Math.round(dmg)), w = q.bot ? this.crowd.list.find((v) => v.id === q.id) : undefined;
    q.hp -= d; q.lastHurt = this.now();
    this.toWhere('lobby', -1, { t: 'fx', k: 'hit', x: q.x, y: q.y + 1.2, z: q.z, b: d, c: q.id });
    if (w) { this.crowd.provoke(w, by.id); q.kx += kx; q.kz += kz; } else this.to(q.id, { t: 'kb', vx: kx, vy: ky, vz: kz });
    if (q.hp > 0) return;
    this.toWhere('lobby', -1, { t: 'fx', k: 'ko', x: q.x, y: q.y, z: q.z });
    if (w) { this.crowd.knock(w, 3); return; }
    q.hp = HP_MAX; this.goLobby(q, false); this.msg(q.id, `${by.name} won that one! It’s only practice.`);
  }

  private melee(p: P, q: P) {
    const t = this.now();
    if (t < p.hitCd || p.where === 'room' || q.where !== p.where || p.m !== q.m || q.id === p.id) return;
    if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > HIT_REACH + 1.2) return;
    p.hitCd = t + 0.42;
    const sword = best(p.items, 'sword');
    const dmg = sword?.dmg ?? FIST_DMG;
    const d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    p.swing++;
    this.hurt(q, dmg, p, ((q.x - p.x) / d) * 7, 5, ((q.z - p.z) / d) * 7);
  }

  private shoot(p: P, m: Extract<ToHost, { t: 'shoot' }>) {
    const mt = this.matches[p.m];
    if (!mt || p.where !== 'arena' || mt.over || !(p.items.bow > 0) || !(p.items.arrows > 0)) return;
    p.items.arrows--;
    if (p.items.arrows <= 0) delete p.items.arrows;
    this.dirtyInv.add(p.id);
    const l = Math.hypot(m.dx, m.dy, m.dz) || 1, pow = Math.max(0.2, Math.min(1, m.pow));
    const v = 18 + 34 * pow;
    mt.arrows.push({ x: m.x, y: m.y, z: m.z, vx: (m.dx / l) * v, vy: (m.dy / l) * v, vz: (m.dz / l) * v, owner: p.id, dmg: (ITEM.bow.dmg ?? 20) * pow, life: 4 });
    this.toMatch(mt, { t: 'fx', k: 'shoot', x: m.x, y: m.y, z: m.z, c: p.id });
  }

  private setHolder(mt: Match, id: number) {
    const was = mt.tv.holder;
    mt.tv.holder = id;
    const pw = this.players.get(was);
    if (pw && pw.held === HELD.remote) pw.held = -1;
    const pn = this.players.get(id);
    if (pn) pn.held = HELD.remote;
    for (const pid of mt.people) { const q = this.players.get(pid); if (q?.where === 'room') this.to(pid, { t: 'tv', ...mt.tv }); }
  }

  // ---------- messages from people ----------
  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    const mt = p.m >= 0 ? this.matches[p.m] : null;
    switch (m.t) {
      case 'p': {
        if (m.q !== p.q) return;
        const ok = [m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite);
        if (!ok) return;
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch;
        if (p.held !== HELD.remote || m.h !== HELD.none) p.held = m.h | 0;
        if (p.held === HELD.remote && mt?.tv.holder !== p.id) p.held = -1;
        break;
      }
      case 'dig': this.dig(p, m.x | 0, m.y | 0, m.z | 0); break;
      case 'put': this.put(p, m.x | 0, m.y | 0, m.z | 0, String(m.item)); break;
      case 'hit': { const q = this.players.get(m.id); if (q) this.melee(p, q); break; }
      case 'shoot': this.shoot(p, m); break;
      case 'boost':
        if (m.b === 'pick') p.items.pick2 = 1;
        else if (m.b === 'armor') { p.items.armor1 = 1; p.items.sword1 = 1; }
        else { p.coins += 30; p.items.apple = (p.items.apple ?? 0) + 2; }
        this.dirtyInv.add(p.id); break;
      case 'swing': p.swing++; break;
      case 'buy': this.buy(p, String(m.item)); break;
      case 'sell': this.sell(p, String(m.ore)); break;
      case 'eat': {
        const it = ITEM[m.item];
        if (p.where !== 'arena' || it?.kind !== 'food' || !(p.items[m.item] > 0) || p.hp >= HP_MAX) return;
        p.items[m.item]--;
        if (p.items[m.item] <= 0) delete p.items[m.item];
        p.hp = Math.min(HP_MAX, p.hp + (it.heal ?? 0));
        this.dirtyInv.add(p.id);
        break;
      }
      case 'fall': {
        const dmg = Math.round(Math.max(0, Math.min(40, m.d) - 3.5) * 7);
        if (dmg > 0) this.hurt(p, dmg, null, 0, 0, 0, false);
        break;
      }
      case 'remote': {
        if (!mt || p.where !== 'room') return;
        if (m.a === 'take' && mt.tv.holder < 0) this.setHolder(mt, p.id);
        else if (m.a === 'steal' && mt.tv.holder >= 0 && mt.tv.holder !== p.id) {
          // Tim: Shift steals the remote, and it doesn't show how
          const was = mt.tv.holder;
          this.setHolder(mt, p.id);
          this.msg(was, '📺 Hey! Someone took the remote…');
        } else if (m.a === 'drop' && mt.tv.holder === p.id) this.setHolder(mt, -1);
        break;
      }
      case 'tv': {
        if (!mt || mt.tv.holder !== p.id) return;
        mt.tv.f = m.f | 0;
        mt.tv.yaw = Number(m.yaw) || 0;
        mt.tv.pitch = Math.max(0.05, Math.min(1.4, Number(m.pitch) || 0.4));
        mt.tv.dist = Math.max(3, Math.min(40, Number(m.dist) || 9));
        for (const pid of mt.people) if (pid !== p.id && this.players.get(pid)?.where === 'room') this.to(pid, { t: 'tv', ...mt.tv });
        break;
      }
      case 'nom': {
        if (!mt || p.where !== 'room') return;
        for (const pid of mt.people) if (pid !== p.id && this.players.get(pid)?.where === 'room') this.to(pid, { t: 'fx', k: m.k, x: p.x, y: p.y + 1.5, z: p.z, c: p.id });
        break;
      }
      case 'lobby': {
        if (p.where === 'arena') this.knockOut(p, null, false);
        if (p.where !== 'lobby') this.goLobby(p);
        break;
      }
    }
  }

  private buy(p: P, id: string) {
    const it = ITEM[id];
    if (!it?.price || p.where !== 'arena') return;
    const once = it.kind === 'pick' || it.kind === 'sword' || it.kind === 'armor' || it.kind === 'bow';
    if (once && (p.items[id] ?? 0) > 0) return;
    if (p.coins < it.price) { if (!p.bot) this.msg(p.id, `You need 🪙 ${it.price - p.coins} more for the ${it.name}.`); return; }
    p.coins -= it.price;
    p.items[id] = (p.items[id] ?? 0) + (it.count ?? 1);
    this.dirtyInv.add(p.id);
  }

  private sell(p: P, ore: string) {
    if (p.where !== 'arena') return;
    let got = 0;
    for (const o of ORES) {
      if (ore && o.id !== ore) continue;
      const n = p.ores[o.id] ?? 0;
      got += n * o.price;
      delete p.ores[o.id];
    }
    if (!got) return;
    p.coins += got;
    this.dirtyInv.add(p.id);
    if (!p.bot) this.msg(p.id, `Sold for 🪙 ${got}!`);
  }

  // ---------- every tick ----------
  tick(dt: number) {
    const t = this.now();
    this.walk(dt);
    for (const p of this.players.values()) if (p.where === 'lobby' && p.hp > 0 && p.hp < HP_MAX && t - p.lastHurt > 5) p.hp = HP_MAX;
    // the lobby pads
    for (let i = 0; i < PORTALS; i++) {
      const on = [...this.players.values()].filter((p) => !p.bot && p.where === 'lobby' && padOf(p.x, p.z) === i && p.y < 4);
      const mt = this.matches[i];
      if (mt) {
        // a round is already going on this pad: stepping in takes you to watch it
        for (const p of on) { this.goRoom(p, mt); this.msg(p.id, 'That round is still going, so you’re watching it on TV. Use the computer to go back.'); }
        continue;
      }
      if (!on.length) { this.padAt[i] = 0; continue; }
      if (!this.padAt[i]) this.padAt[i] = t + COUNTDOWN;
      else if (t >= this.padAt[i]) this.startRound(i, on.map((p) => p.id));
    }
    for (const mt of this.matches) if (mt) this.tickMatch(mt, t, dt);
    // the lobby's pad signs
    const pads = PADS.map((_, i): [number, number, number] => {
      const on = [...this.players.values()].filter((p) => !p.bot && p.where === 'lobby' && padOf(p.x, p.z) === i && p.y < 4).length + (this.padAt[i] ? Math.min(this.botFill, this.crowd.ready(i).length) : 0);
      const mt = this.matches[i];
      return [on, this.padAt[i], mt ? (mt.over ? 0 : this.alive(mt).length) : -1];
    });
    const key = JSON.stringify(pads);
    if (key !== this.padsKey) { this.padsKey = key; this.toWhere('lobby', -1, { t: 'pads', pads }); }
    if (this.rosterDirty) {
      this.rosterDirty = false;
      this.toAll({ t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.look, p.bot ? 1 : 0]) });
    }
    for (const id of this.dirtyInv) {
      const p = this.players.get(id);
      if (p && !p.bot) this.to(id, { t: 'inv', items: { ...p.items }, ores: { ...p.ores }, coins: p.coins });
    }
    this.dirtyInv.clear();
    if (t - this.lastSlow > 1) { this.lastSlow = t; for (const mt of this.matches) if (mt) mt.dirty = true; }
    for (const mt of this.matches) {
      if (!mt?.dirty) continue;
      mt.dirty = false;
      this.toMatch(mt, { t: 'round', m: mt.m, border: mt.half, shrinkAt: mt.shrinkAt, alive: this.alive(mt).length, total: mt.total, over: mt.over, winner: mt.winner, startedAt: mt.startedAt });
    }
  }

  private tickMatch(mt: Match, t: number, dt: number) {
    if (mt.over) { if (t >= mt.overAt) this.closeRound(mt); return; }
    if (t >= mt.shrinkAt) this.shrink(mt, '5 minutes went by.');
    const alive = this.alive(mt);
    if (!alive.length) { this.endRound(mt, null); return; }
    for (const p of alive) {
      if (p.bot) this.tickBot(p, mt, alive, dt, t);
      // outside the border hurts, more each time it shrinks
      const out = Math.max(Math.abs(p.x - CENTER), Math.abs(p.z - CENTER)) > mt.half;
      const overtime = mt.minAt && t - mt.minAt > 120 ? 1 : 0;
      if (out || overtime) {
        p.regen += dt * (out ? BORDER_DPS * (1 + (ARENA / 2 - mt.half) / 40) : 2);
        if (p.regen >= 1) { const d = Math.floor(p.regen); p.regen -= d; this.hurt(p, d, null, 0, 0, 0, false); }
      } else if (p.hp < HP_MAX && t - p.lastHurt > 8) {
        p.regen += dt * 0.8;
        if (p.regen >= 1) { p.regen -= 1; p.hp = Math.min(HP_MAX, p.hp + 1); }
      }
      if (p.y < -10) this.hurt(p, 100, null, 0, 0, 0, false);
    }
    if (mt.over) return;
    // TNT
    for (const tn of [...mt.tnts]) {
      if (t < tn.at) continue;
      mt.tnts.splice(mt.tnts.indexOf(tn), 1);
      if (mt.world.get(tn.x, tn.y, tn.z) !== B.tnt) continue;
      this.setBlock(mt, tn.x, tn.y, tn.z, B.air);
      this.boom(mt, tn.x, tn.y, tn.z, -1);
    }
    // arrows
    for (const a of mt.arrows) {
      const n = 3;
      for (let s = 0; s < n && a.life > 0; s++) {
        const h = dt / n;
        a.vy -= 16 * h;
        a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
        a.life -= h;
        if (mt.world.get(a.x, a.y, a.z) !== B.air) { a.life = 0; break; }
        for (const q of alive) {
          if (q.id === a.owner) continue;
          if (Math.abs(q.x - a.x) < 0.45 && Math.abs(q.z - a.z) < 0.45 && a.y > q.y && a.y < q.y + BODY_H + 0.1) {
            const l = Math.hypot(a.vx, a.vz) || 1;
            this.hurt(q, a.dmg, this.players.get(a.owner) ?? null, (a.vx / l) * 5, 3, (a.vz / l) * 5);
            a.life = 0;
            break;
          }
        }
      }
    }
    mt.arrows = mt.arrows.filter((a) => a.life > 0);
    if (mt.pending.length) {
      const e = mt.pending;
      mt.pending = [];
      this.toMatch(mt, { t: 'edits', m: mt.m, e });
    }
  }

  // ---------- bots ----------
  private tickBot(p: P, mt: Match, alive: P[], dt: number, t: number) {
    const ai = p.ai!, w = mt.world;
    // they earn a bit as they go (as if they'd sold what they dug) and shop now and then
    p.coins += dt * 0.7;
    ai.shop -= dt;
    if (ai.shop <= 0) {
      ai.shop = 15 + Math.random() * 15;
      const order = ['pick1', 'sword1', 'armor1', 'pick2', 'sword2', 'bow', 'arrows', 'armor2', 'pick3', 'sword3', 'apple', 'armor3', 'sword4'];
      for (const id of order) {
        const it = ITEM[id];
        const once = it.kind !== 'food' && it.kind !== 'arrows';
        if (once && p.items[id]) continue;
        if (id === 'arrows' && (p.items.arrows ?? 0) > 20) continue;
        if (p.coins >= (it.price ?? 0)) { this.buy(p, id); p.coins = Math.floor(p.coins); break; }
      }
      this.sell(p, '');
    }
    if (p.hp < 45 && (p.items.apple ?? 0) > 0 && t - p.lastHurt > 1) { p.items.apple--; p.hp = Math.min(HP_MAX, p.hp + 25); }
    // pick someone to go after
    ai.think -= dt;
    if (ai.think <= 0) {
      ai.think = 0.6 + Math.random() * 0.6;
      const hunt = t - mt.startedAt > 200 || mt.half < ARENA / 2 - 20 || alive.length <= 2;
      let bestD = hunt ? Infinity : 22, target = -1;
      for (const q of alive) {
        if (q === p) continue;
        const d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.5, q.z - p.z);
        if (d < bestD) { bestD = d; target = q.id; }
      }
      if (ai.target !== target) ai.dig = null;
      ai.target = target;
    }
    const tgt = ai.target >= 0 ? this.players.get(ai.target) : undefined;
    const inside = (x: number, z: number) => Math.max(Math.abs(x - CENTER), Math.abs(z - CENTER)) < mt.half - 2;
    ai.detour -= dt;
    if (tgt && tgt.where === 'arena' && tgt.m === mt.m) { if (ai.detour <= 0) ai.goal = [tgt.x, tgt.y, tgt.z]; }
    else {
      ai.target = -1;
      const [gx, , gz] = ai.goal;
      if (!inside(gx, gz) || Math.hypot(gx - p.x, gz - p.z) < 1.5) {
        const r = Math.max(4, mt.half - 6);
        ai.goal = [CENTER + (Math.random() * 2 - 1) * r, 18 + Math.random() * 40, CENTER + (Math.random() * 2 - 1) * r];
        ai.dig = null;
      }
    }
    if (!inside(p.x, p.z)) ai.goal = [CENTER, w.standY(CENTER, CENTER), CENTER];
    // fight
    if (tgt && ai.target >= 0) {
      const d = Math.hypot(tgt.x - p.x, tgt.y - p.y, tgt.z - p.z);
      ai.hitCd -= dt;
      if (d < 3.1 && ai.hitCd <= 0) { ai.hitCd = 0.5 + ai.err * 0.6; this.melee(p, tgt); }
      else if (d > 7 && d < 30 && p.items.bow && p.items.arrows && ai.hitCd <= 0 && Math.random() < dt * 0.8) {
        ai.hitCd = 1.4;
        const ox = p.x, oy = p.y + 1.5, oz = p.z;
        const tx = tgt.x + (Math.random() - 0.5) * ai.err * 2, ty = tgt.y + 1 + d * 0.06, tz = tgt.z + (Math.random() - 0.5) * ai.err * 2;
        this.shoot(p, { t: 'shoot', x: ox, y: oy, z: oz, dx: tx - ox, dy: ty - oy, dz: tz - oz, pow: 1 });
      }
      p.held = ITEM_INDEX[best(p.items, 'sword')?.id ?? 'pick0'];
    } else p.held = ITEM_INDEX[best(p.items, 'pick')?.id ?? 'pick0'];
    // walk, digging through whatever's in the way
    const b = p.body;
    const [gx, gy, gz] = ai.goal;
    let dx = gx - b.x, dz = gz - b.z;
    const hd = Math.hypot(dx, dz);
    if (hd > 0.01) { dx /= hd; dz /= hd; }
    const by = Math.floor(b.y + 0.01);
    let mx = 0, mz = 0, jump = false;
    if (ai.dig) {
      const [x, y, z] = ai.dig;
      const blk = w.get(x, y, z);
      const tm = breakTime(blk, best(p.items, 'pick'));
      if (blk === B.air) ai.dig = null;
      else if (!isFinite(tm)) { ai.dig = null; ai.goal = [b.x + (Math.random() - 0.5) * 30, gy, b.z + (Math.random() - 0.5) * 30]; }
      else {
        ai.digT += dt;
        if (Math.random() < dt * 3) p.swing++;
        if (ai.digT >= tm) { ai.dig = null; this.dig(p, x, y, z); }
      }
    } else {
      const wantDown = gy < b.y - 1.2, wantUp = gy > b.y + 1.6;
      const sx = Math.floor(b.x), sz = Math.floor(b.z);
      const fx = Math.floor(b.x + dx * 0.75), fz = Math.floor(b.z + dz * 0.75);
      const solidAt = (x: number, y: number, z: number) => w.get(x, y, z) !== B.air;
      const digAt = (x: number, y: number, z: number) => { if (w.get(x, y, z) === B.bedrock) return false; ai.dig = [x, y, z]; ai.digT = 0; return true; };
      const go = () => { mx = dx; mz = dz; };
      if (wantUp && hd < 2.2) {
        // right underneath: build a pillar up
        if (solidAt(sx, by + 2, sz)) digAt(sx, by + 2, sz);
        else if (b.ground) { jump = true; ai.pillarFrom = by; }
      } else if (wantDown && hd < 1.2) {
        // right on top: dig straight down
        if (b.ground) digAt(sx, by - 1, sz);
      } else {
        const head = solidAt(fx, by + 1, fz), feet = solidAt(fx, by, fz);
        if (wantUp) {
          // a staircase up
          if (solidAt(sx, by + 2, sz)) digAt(sx, by + 2, sz);
          else if (solidAt(fx, by + 2, fz)) digAt(fx, by + 2, fz);
          else if (head) digAt(fx, by + 1, fz);
          else { jump = feet && b.ground; go(); }
        } else if (wantDown) {
          // a staircase down
          if (head) digAt(fx, by + 1, fz);
          else if (feet) digAt(fx, by, fz);
          else if (b.ground && solidAt(fx, by - 1, fz)) digAt(fx, by - 1, fz);
          else go();
        } else if (head) digAt(fx, by + 1, fz);
        else if (feet && !solidAt(fx, by + 2, fz) && !solidAt(sx, by + 2, sz)) { jump = b.ground; go(); }
        else if (feet) digAt(fx, by, fz);
        else go();
      }
      // pillar up under yourself at the top of a jump
      if (ai.pillarFrom >= 0 && !b.ground && b.y >= ai.pillarFrom + 1.05) {
        const px = Math.floor(b.x), pz = Math.floor(b.z);
        if (w.get(px, ai.pillarFrom, pz) === B.air && !alive.some((q) => q !== p && Math.floor(q.x) === px && Math.floor(q.z) === pz)) this.setBlock(mt, px, ai.pillarFrom, pz, B.cobble);
        ai.pillarFrom = -1;
      }
      if (b.ground && b.vy <= 0 && ai.pillarFrom >= 0 && b.y < ai.pillarFrom + 0.5) ai.pillarFrom = -1;
    }
    const spd = tgt ? 4.6 : 3.8;
    if (Math.abs(p.kx) + Math.abs(p.kz) > 0.05) {
      const nx = b.x + p.kx * dt, nz = b.z + p.kz * dt;
      if (!collides(w, nx, b.y, nz)) { b.x = nx; b.z = nz; }
      const k = Math.exp(-dt * (b.ground ? 8 : 1.5));
      p.kx *= k; p.kz *= k;
    }
    const fell = step(w, b, mx, mz, jump, spd, dt);
    if (fell > 4) this.hurt(p, Math.round((fell - 3.5) * 7), null, 0, 0, 0, false);
    if (p.where !== 'arena') return;
    // stuck for a while: try somewhere else
    if (Math.hypot(b.x - ai.lastX, b.z - ai.lastZ) > 0.6 || ai.dig) { ai.lastX = b.x; ai.lastZ = b.z; ai.stuckT = 0; }
    else if ((ai.stuckT += dt) > 3) { ai.stuckT = 0; ai.detour = 2.5; ai.dig = null; ai.goal = [b.x + (Math.random() - 0.5) * 16, b.y + (Math.random() - 0.3) * 6, b.z + (Math.random() - 0.5) * 16]; }
    p.x = b.x; p.y = b.y; p.z = b.z;
    if (hd > 0.1) p.yaw = Math.atan2(dx, dz);
    p.pitch = tgt ? Math.atan2(tgt.y - p.y, hd || 1) : ai.dig ? -0.3 : 0;
  }

  // ---------- what everyone sees ----------
  private pack(list: Iterable<P>): number[] {
    const out: number[] = [];
    for (const p of list) out.push(p.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 100), Math.round(p.pitch * 100), Math.round(p.hp), p.held, p.swing);
    return out;
  }

  /** One snapshot per person (everyone sees the people in the same place as them). */
  snapshots(): { to: number; m: ToFriend }[] {
    const time = this.now();
    const lobby = [...this.players.values()].filter((p) => p.where === 'lobby' && p.hp > 0);
    const lobbyPs = this.pack(lobby);
    const byMatch = this.matches.map((mt) => {
      if (!mt) return null;
      const all = [...mt.people].map((id) => this.players.get(id)!).filter(Boolean);
      return {
        arena: this.pack(all.filter((p) => p.where === 'arena')),
        room: this.pack(all.filter((p) => p.where === 'room')),
        pr: mt.arrows.flatMap((a) => [a.x, a.y, a.z, a.vx, a.vy, a.vz].map((v) => Math.round(v * 100))),
      };
    });
    const out: { to: number; m: ToFriend }[] = [];
    for (const p of this.players.values()) {
      if (p.bot) continue;
      const mm = p.m >= 0 ? byMatch[p.m] : null;
      if (p.where === 'lobby' || !mm) out.push({ to: p.id, m: { t: 's', time, ps: lobbyPs } });
      else if (p.where === 'arena') out.push({ to: p.id, m: { t: 's', time, ps: mm.arena, pr: mm.pr } });
      else out.push({ to: p.id, m: { t: 's', time, ps: mm.room, ap: mm.arena, pr: mm.pr } });
    }
    return out;
  }
}

/** Used by the headless check: how many rounds are going. */
export const roundsGoing = (h: Host) => h.matches.filter(Boolean).length;
export type { Item };
export { ITEMS, PAD };
