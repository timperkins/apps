// Steal! rules. The host's computer runs this. Friends walk their own player around and send the host
// where they are and what they did; the host checks it, keeps health, hearts and inventories, runs the
// animals, the monsters and the bots, and sends everyone what changed.
import type { Character } from '../../hub/character';
import type { BotLevel } from '../2p-games/match';
import {
  B, EYE, H, W, D, World, body, dirOf, liquid, overlaps, rayBody, rngOf, step, type Body,
} from './world';
import {
  ITEM_IDS, RECIPE_BY_ID, bestTier, breakTime, count, dropFor, itemDef, itemIndex, type ItemId, type Slot, type Station,
} from './items';

export const MAX_HP = 20; // 10 hearts of health
export const START_HEARTS = 3;
export const HOTBAR = 10, BAG = 30, SLOTS = HOTBAR + BAG;
export const RESPAWN = 4;
export const REACH = 4.5;
export const SLOW_TIME = 300; // 5 minutes
export const BEAM_TIME = 5;
export const DAY_LEN = 480; // seconds for a whole day and night
export const MAX_PLAYERS = 6;
export const COLORS = [
  { name: 'Red', color: '#e0453a', dark: '#9a2620' },
  { name: 'Blue', color: '#3d74e0', dark: '#23479a' },
  { name: 'Green', color: '#3fb950', dark: '#237a30' },
  { name: 'Yellow', color: '#f2c335', dark: '#a8801a' },
  { name: 'Purple', color: '#9b59d0', dark: '#62308e' },
  { name: 'Orange', color: '#f08a24', dark: '#a8580f' },
];
/** Blocks (survive mode): last until the morning after this many nights. */
export const NIGHTS = 5;
/** Day 1, 2, 3…: the game starts in the morning and each day runs to the next morning, so night N is the end of day N. */
export const dayNum = (t: number) => Math.floor(t / DAY_LEN) + 1;
/** Friendly things to shout in Blocks, where nobody fights. */
export const CHEERS = ['Over here!', 'Help!', 'Nice one!', 'Follow me!', 'Watch out!', 'Night is coming!', 'I found diamonds!', 'Let’s build a house!', 'Monsters!', 'Good night!'];
export const TAUNTS = ['Your hearts are mine!', 'Too slow!', 'Nice try!', 'Catch me if you can!', 'Ha ha ha!', 'Boo!', 'Come at me!', 'Bye bye!', 'Easy!', 'Steal!'];

/** 0 midnight … 0.5 noon. The game starts in the morning. */
export const dayTime = (t: number) => (t / DAY_LEN + 0.3) % 1;
/** How bright the sun is, 0.15 (night) to 1 (day). */
export const daylight = (t: number) => { const d = dayTime(t); const s = Math.sin((d - 0.25) * Math.PI * 2); return Math.max(0.15, Math.min(1, 0.55 + s * 1.2)); };
export const isNight = (t: number) => daylight(t) < 0.45;
/** How much slower you are after dying this many times in 5 minutes. */
export const slowFor = (deaths: number) => deaths <= 0 ? 1 : Math.max(0.35, 0.85 - (deaths - 1) * 0.15);

// ---------- animals and monsters ----------
export type MobKind = 'chicken' | 'cow' | 'pig' | 'wolf' | 'zombie' | 'skeleton' | 'spider' | 'villager';
export const MOB_KINDS: MobKind[] = ['chicken', 'cow', 'pig', 'wolf', 'zombie', 'skeleton', 'spider', 'villager'];
interface MobInfo { name: string; hp: number; speed: number; w: number; h: number; hostile: boolean; dmg: number; drops: [ItemId, number, number][] }
export const MOB: Record<MobKind, MobInfo> = {
  chicken: { name: 'Chicken', hp: 4, speed: 0.55, w: 0.25, h: 0.7, hostile: false, dmg: 0, drops: [['feather', 1, 2], ['raw_chicken', 1, 1]] },
  cow: { name: 'Cow', hp: 10, speed: 0.5, w: 0.45, h: 1.3, hostile: false, dmg: 0, drops: [['leather', 0, 2], ['raw_beef', 1, 3]] },
  pig: { name: 'Pig', hp: 10, speed: 0.5, w: 0.45, h: 0.9, hostile: false, dmg: 0, drops: [['raw_pork', 1, 3]] },
  wolf: { name: 'Wolf', hp: 8, speed: 0.75, w: 0.3, h: 0.85, hostile: false, dmg: 3, drops: [] },
  zombie: { name: 'Zombie', hp: 20, speed: 0.55, w: 0.3, h: 1.8, hostile: true, dmg: 3, drops: [['flesh', 0, 2]] },
  skeleton: { name: 'Skeleton', hp: 20, speed: 0.6, w: 0.3, h: 1.8, hostile: true, dmg: 3, drops: [['bone', 0, 2], ['arrow', 0, 3]] },
  spider: { name: 'Spider', hp: 16, speed: 0.8, w: 0.6, h: 0.8, hostile: true, dmg: 2, drops: [['string', 0, 2]] },
  villager: { name: 'Villager', hp: 20, speed: 0.4, w: 0.3, h: 1.8, hostile: false, dmg: 0, drops: [['bread', 0, 1]] },
};
/** What tames a wolf (they love meat and bones). */
export const WOLF_FOOD: ItemId[] = ['bone', 'raw_beef', 'steak', 'raw_pork', 'cooked_pork', 'raw_chicken', 'cooked_chicken'];

type Target = { p: number } | { m: number } | null;
interface Mob {
  id: number; kind: MobKind; b: Body; yaw: number; hp: number; max: number;
  owner: number; // tamed by this player (-1: wild)
  target: Target; wander: number; walk: boolean; flee: number; fleeFrom: { x: number; z: number };
  cd: number; hurtT: number; burnT: number; homeX: number; homeZ: number; stuck: number; lastX: number; lastZ: number; think: number;
}
interface Drop { id: number; item: ItemId; n: number; x: number; y: number; z: number; vy: number; age: number; wait: number }
interface Arrow { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; mob: number; dmg: number; life: number }

export interface SimPlayer {
  slot: number; name: string; look?: Character; bot: boolean; color: number; spawn: number;
  b: Body; yaw: number; pitch: number; held: number; life: number;
  hp: number; alive: boolean; out: boolean; respawnAt: number;
  inv: Slot[]; hearts: number; fuel: number;
  deaths: number; slowUntil: number; beamUntil: number;
  hitCd: number; lastBy: number; lastByAt: number; hurtAt: number; kills: number; totalDeaths: number;
  dirty: boolean; regenT: number; lavaT: number;
  shield: boolean; crouch: boolean; tauntAt: number; eatAt: number;
  /** who this player hit last (for their wolves) */
  hitWho: Target; hitWhoAt: number;
  ai?: Bot;
}
interface Bot {
  mode: 'roam' | 'hunt' | 'flee'; target: number; tx: number; tz: number; until: number;
  work: number; gear: number; side: number; sideT: number; brk: number; brkCell: string;
  lastX: number; lastZ: number; think: number; stuck: number; prey: number;
}

// ---------- what goes over the network ----------
export type PlayerView = [slot: number, color: number, x: number, y: number, z: number, yaw: number, pitch: number, held: number, flags: number, hp: number, hearts: number];
export type MobView = [id: number, kind: number, x: number, y: number, z: number, yaw: number, flags: number, owner: number, hp: number];
export interface Snap {
  t: 'S'; phase: Phase; time: number;
  ps: PlayerView[];
  mobs: MobView[];
  drops: [number, number, number, number, number, number][]; // id, item index, x, y, z, n
  arrows: [number, number, number, number, number, number][];
  score: [number, number, number, number][]; // slot, kills (Blocks: monsters beaten), hearts, deaths
  winner: number;
  /** Blocks: true while the game is the survive version. */
  survive?: 1;
  /** The game was won and everyone plays on. */
  endless?: 1;
  secret: number; // who secretly did double damage (only shown when the game is over)
}
export type Phase = 'play' | 'over';
export interface Me { t: 'me'; inv: Slot[]; hp: number; alive: boolean; out: boolean; respawn: number; hearts: number; slow: number; slowLeft: number; beamLeft: number; color: number; fuel: number }
export type ToFriend =
  | Snap | Me
  | { t: 'B'; l: [number, number, number, number][] } // x, y, z, block
  | { t: 'tp'; x: number; y: number; z: number; life: number; yaw?: number }
  | { t: 'kb'; x: number; y: number; z: number }
  | { t: 'say'; m: string; c?: number }
  | { t: 'snd'; s: string; x: number; y: number; z: number }
  | { t: 'err'; m: string }
  | { t: 'names'; l: [slot: number, name: string, look?: Character][] }
  | { t: 'bub'; slot: number; m: string };
export type Action =
  | { t: 'p'; x: number; y: number; z: number; yw: number; pt: number; h: number; l: number; sh?: number; c?: number }
  | { t: 'name'; name: string }
  | { t: 'taunt' }
  | { t: 'more' } // the host: keep playing in this world after the end
  | { t: 'place'; x: number; y: number; z: number; s: number }
  | { t: 'break'; x: number; y: number; z: number }
  | { t: 'hit'; target: number }
  | { t: 'hitMob'; id: number }
  | { t: 'shoot'; dx: number; dy: number; dz: number; pw: number }
  | { t: 'eat' }
  | { t: 'craft'; id: string; n: number }
  | { t: 'swap'; a: number; b: number }
  | { t: 'toss'; s: number }
  | { t: 'fall'; d: number };

/** Bot skill for Really easy, Easy, Mid and Hard. */
const BOT_SKILL = [
  { dmg: 0.3, swing: 1.3, reach: 2.4, sight: 10, speed: 0.6, work: 0.35, kb: 0.4, flee: false, beam: 60 },
  { dmg: 0.5, swing: 0.8, reach: 2.8, sight: 16, speed: 0.75, work: 0.6, kb: 0.6, flee: false, beam: 90 },
  { dmg: 0.75, swing: 0.45, reach: 3.1, sight: 28, speed: 0.9, work: 1, kb: 0.85, flee: true, beam: 150 },
  { dmg: 1, swing: 0.15, reach: 3.4, sight: 60, speed: 1, work: 1.6, kb: 1, flee: true, beam: 400 },
];
/** What bots get as they "mine and craft" (seconds of work for each step). */
const BOT_GEAR: [number, ItemId, number][] = [
  [20, 'sword1', 1], [45, 'pick1', 1], [80, 'sword2', 1], [100, 'bread', 3], [160, 'iron_armor', 1], [200, 'sword3', 1],
  [260, 'bread', 3], [330, 'bow', 1], [335, 'arrow', 16], [420, 'sword4', 1], [520, 'diamond_armor', 1], [600, 'golden_apple', 2],
];

export const FLAG = { alive: 1, out: 2, bot: 4, beam: 8, shield: 16, crouch: 32, iron: 64, diamond: 128 } as const;
export const MFLAG = { hurt: 1, tamed: 2, angry: 4 } as const;

/** Output from the sim: who gets what. slot -1 means everyone. */
export type Out = (slot: number, m: ToFriend) => void;

export class Sim {
  w: World;
  players = new Map<number, SimPlayer>();
  mobs = new Map<number, Mob>();
  phase: Phase = 'play';
  /** The game was won and the host chose to stay: nobody can win or be out anymore. */
  endless = false;
  time = 0;
  winner = -1;
  secret = -1;
  drops: Drop[] = [];
  arrows: Arrow[] = [];
  /** Every block changed since the world was made, for friends who join late. */
  changes = new Map<number, [number, number, number, number]>();
  /** Chests people put down (no free goodies in those). */
  private placedChests = new Set<number>();
  private nid = 1;
  private pending: [number, number, number, number][] = [];
  private spawnT = 0;
  private started = 0;
  private rnd: () => number;
  private sk: (typeof BOT_SKILL)[number];

  /**
   * `survive` is Blocks (Tim's page: "like Steal except you don't fight, you survive. You don't get slow when
   * destroyed but you DROP 1 item from your inventory"): nobody can hurt another player, dying drops one stack
   * and nothing else, and everyone tries to last until the morning after night ${NIGHTS}.
   */
  constructor(seed: number, players: { slot: number; name: string; bot: boolean; look?: Character }[], private out: Out, botLevel: BotLevel = 1, readonly survive = false) {
    this.sk = BOT_SKILL[botLevel];
    this.rnd = rngOf(seed ^ 0x5eed);
    this.w = new World(seed);
    players.slice(0, MAX_PLAYERS).forEach((p) => this.addPlayer(p));
    players.slice(MAX_PLAYERS).forEach((p) => this.addPlayer(p));
    this.started = [...this.players.values()].filter((p) => !p.out).length;
    // one player, nobody knows who, does double damage
    const list = [...this.players.values()].filter((p) => !p.out);
    if (list.length && !survive) this.secret = list[Math.floor(this.rnd() * list.length)].slot;
    // villagers live in the villages
    for (const v of this.w.villages) for (let i = 0; i < 3; i++) this.addMob('villager', v.x + 0.5 + (i - 1) * 2, v.z + 3.5);
    this.say(survive ? `Blocks! Nobody fights. Mine, build and survive ${NIGHTS} nights together.` : 'Steal! Get all the hearts. Beat someone to steal one of theirs.');
    this.out(-1, { t: 'snd', s: 'horn', x: 0, y: 0, z: 0 });
  }

  addPlayer(p: { slot: number; name: string; bot: boolean; look?: Character }) {
    const used = new Set([...this.players.values()].map((q) => q.spawn));
    let spawn = 0; while (used.has(spawn)) spawn++;
    const full = spawn >= MAX_PLAYERS;
    const at = full ? { x: W / 2, y: 140, z: D / 2 } : this.w.spawnPoint(spawn);
    const sp: SimPlayer = {
      slot: p.slot, name: p.name, look: p.look, bot: p.bot, color: full ? 0 : spawn, spawn: full ? -1 : spawn,
      b: body(at.x, at.y, at.z), yaw: 0, pitch: 0, held: 0, life: 1,
      hp: MAX_HP, alive: !full, out: full, respawnAt: 0,
      inv: Array(SLOTS).fill(null), hearts: full ? 0 : START_HEARTS, fuel: 0,
      deaths: 0, slowUntil: 0, beamUntil: 0,
      hitCd: 0, lastBy: -1, lastByAt: -99, hurtAt: -99, kills: 0, totalDeaths: 0, dirty: true, regenT: 0, lavaT: 0,
      shield: false, crouch: false, tauntAt: -9, eatAt: -9, hitWho: null, hitWhoAt: -99,
    };
    // face the middle of the world
    sp.yaw = Math.atan2(at.x - W / 2, at.z - D / 2);
    if (p.bot) sp.ai = { mode: 'roam', target: -1, tx: at.x, tz: at.z, until: 0, work: 0, gear: 0, side: 0, sideT: 0, brk: 0, brkCell: '', lastX: 0, lastZ: 0, think: 0, stuck: 0, prey: -1 };
    this.players.set(p.slot, sp);
    this.out(p.slot, { t: 'tp', x: sp.b.x, y: sp.b.y, z: sp.b.z, life: sp.life, yaw: sp.yaw });
    if (this.changes.size) this.out(p.slot, { t: 'B', l: [...this.changes.values()] });
    if (full) this.out(p.slot, { t: 'say', m: 'The world is full (6 players), so you’re watching. Fly around with WASD, Space and B.' });
    this.sendNames();
    return sp;
  }
  removePlayer(slot: number) {
    const p = this.players.get(slot);
    if (!p) return;
    this.say(`${p.name} left.`);
    this.players.delete(slot);
    for (const m of this.mobs.values()) if (m.owner === slot) m.owner = -1;
    this.checkWin();
  }

  private say(m: string, c?: number) { this.out(-1, { t: 'say', m, c }); }
  sendNames() { this.out(-1, { t: 'names', l: [...this.players.values()].map((p) => [p.slot, p.name, p.look]) }); }
  private snd(s: string, x: number, y: number, z: number) { this.out(-1, { t: 'snd', s, x, y, z }); }
  private err(slot: number, m: string) { this.out(slot, { t: 'err', m }); }

  private setBlock(x: number, y: number, z: number, b: number) {
    this.w.set(x, y, z, b);
    const e: [number, number, number, number] = [x, y, z, b];
    this.changes.set(this.w.idx(x, y, z), e);
    this.pending.push(e);
  }

  // ---------- actions from players ----------
  act(slot: number, a: Action) {
    const p = this.players.get(slot);
    if (!p) return;
    switch (a.t) {
      case 'more': if (slot === 0) this.more(); return;
      case 'p':
        if (a.l !== p.life || !(p.alive || p.out)) return;
        if (![a.x, a.y, a.z, a.yw, a.pt].every(Number.isFinite)) return;
        p.b.x = a.x; p.b.y = a.y; p.b.z = a.z; p.yaw = a.yw; p.pitch = a.pt; p.held = Math.max(0, Math.min(HOTBAR - 1, a.h | 0));
        p.shield = !!a.sh && p.inv.some((s) => s?.id === 'shield');
        p.crouch = !!a.c;
        return;
      case 'name': {
        const nm = String(a.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
        if (!nm || nm === p.name) return;
        this.say(`${p.name} is now called ${nm}.`, p.color);
        p.name = nm;
        this.sendNames();
        return;
      }
      case 'taunt': this.taunt(p); return;
      case 'place': this.place(p, a.x | 0, a.y | 0, a.z | 0, a.s | 0); return;
      case 'break': this.breakAt(p, a.x | 0, a.y | 0, a.z | 0); return;
      case 'hit': { const o = this.players.get(a.target); if (o && !this.survive) this.hit(p, o); return; }
      case 'hitMob': { const m = this.mobs.get(a.id); if (m) this.hitMob(p, m); return; }
      case 'shoot': this.shoot(p, a.dx, a.dy, a.dz, a.pw); return;
      case 'eat': this.eat(p); return;
      case 'craft': this.craft(p, String(a.id), Math.max(1, Math.min(64, a.n | 0))); return;
      case 'swap': {
        const i = a.a | 0, j = a.b | 0;
        if (i < 0 || j < 0 || i >= SLOTS || j >= SLOTS) return;
        const x = p.inv[i], y = p.inv[j];
        if (x && y && x.id === y.id && i !== j) {
          const room = itemDef(x.id).stack - y.n, mv = Math.min(room, x.n);
          y.n += mv; x.n -= mv;
          if (!x.n) p.inv[i] = null;
        } else { p.inv[i] = y; p.inv[j] = x; }
        p.dirty = true;
        return;
      }
      case 'toss': {
        const i = a.s | 0, s = p.inv[i];
        if (!s || !this.playing(p)) return;
        const d = dirOf(p.yaw, 0);
        const dr = this.dropItem(s.id, 1, p.b.x + d.x * 1.2, p.b.y + 1.2, p.b.z + d.z * 1.2);
        dr.wait = 1.5;
        s.n--; if (!s.n) p.inv[i] = null;
        p.dirty = true;
        return;
      }
      case 'fall': {
        const d = Math.min(120, +a.d || 0);
        if (this.playing(p) && d > 3.5) this.hurt(p, Math.floor(d - 3), null);
        return;
      }
    }
  }

  private playing(p: SimPlayer) { return this.phase === 'play' && p.alive && !p.out; }
  private eyeDist(p: SimPlayer, x: number, y: number, z: number) { return Math.hypot(x - p.b.x, y - (p.b.y + EYE), z - p.b.z); }
  private heldId(p: SimPlayer): ItemId | null { return p.inv[p.held]?.id ?? null; }

  private place(p: SimPlayer, x: number, y: number, z: number, s: number) {
    const fix = () => this.out(p.slot, { t: 'B', l: [[x, y, z, this.w.get(x, y, z)]] });
    const it = p.inv[s];
    const def = it ? itemDef(it.id) : null;
    if (!this.playing(p) || !it || def?.block === undefined) { fix(); return; }
    const cur = this.w.get(x, y, z);
    if (!this.w.in(x, y, z) || !(cur === B.AIR || liquid(cur)) || this.eyeDist(p, x + 0.5, y + 0.5, z + 0.5) > REACH + 1.5) { fix(); return; }
    for (const o of this.players.values()) if (o.alive && !o.out && overlaps(x, y, z, o.b.x, o.b.y, o.b.z)) { fix(); return; }
    for (const m of this.mobs.values()) if (overlaps(x, y, z, m.b.x, m.b.y, m.b.z, m.b.w, m.b.h)) { fix(); return; }
    if (def.block === B.CANE && !(this.w.get(x, y - 1, z) === B.CANE || [B.SAND, B.GRASS, B.DIRT].includes(this.w.get(x, y - 1, z)))) { fix(); this.err(p.slot, 'Sugar cane grows on sand, grass or dirt.'); return; }
    this.setBlock(x, y, z, def.block);
    if (def.block === B.CHEST) this.placedChests.add(this.w.idx(x, y, z));
    it.n--; if (it.n <= 0) p.inv[s] = null;
    p.dirty = true;
  }

  private breakAt(p: SimPlayer, x: number, y: number, z: number) {
    if (!this.playing(p)) return;
    const b = this.w.get(x, y, z);
    if (!this.w.in(x, y, z) || breakTime(b, this.heldId(p)) === Infinity || this.eyeDist(p, x + 0.5, y + 0.5, z + 0.5) > REACH + 1.5) {
      this.out(p.slot, { t: 'B', l: [[x, y, z, b]] }); return;
    }
    this.mine(p, x, y, z, this.heldId(p));
  }

  /** Breaks a block and hands over what it drops. */
  private mine(p: SimPlayer, x: number, y: number, z: number, held: ItemId | null) {
    const b = this.w.get(x, y, z);
    // water next to the hole flows in (just one block, so lakes don't drain)
    const wet = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].find(([dx, dy, dz]) => liquid(this.w.get(x + dx, y + dy, z + dz)));
    this.setBlock(x, y, z, wet ? this.w.get(x + wet[0], y + wet[1], z + wet[2]) : B.AIR);
    this.snd('break', x, y, z);
    const got = dropFor(b, held, this.rnd());
    if (got) this.giveOrDrop(p, got, 1, x + 0.5, y + 0.3, z + 0.5);
    // sugar cane above falls too
    if (b === B.CANE || this.w.get(x, y + 1, z) === B.CANE) {
      let yy = y + 1;
      while (this.w.get(x, yy, z) === B.CANE) { this.setBlock(x, yy, z, B.AIR); this.giveOrDrop(p, 'cane', 1, x + 0.5, yy, z + 0.5); yy++; }
    }
    // goodies in village chests
    if (b === B.CHEST) {
      const k = this.w.idx(x, y, z);
      if (!this.placedChests.has(k)) {
        const loot: [ItemId, number][] = [['bread', 2 + Math.floor(this.rnd() * 3)], ['apple', 1 + Math.floor(this.rnd() * 2)], ['iron', 1 + Math.floor(this.rnd() * 4)], ['stick', 4]];
        if (this.rnd() < 0.5) loot.push(['raw_gold', 1 + Math.floor(this.rnd() * 3)]);
        if (this.rnd() < 0.25) loot.push(['diamond', 1 + Math.floor(this.rnd() * 2)]);
        if (this.rnd() < 0.3) loot.push(['feather', 2]);
        if (this.rnd() < 0.3) loot.push([this.rnd() < 0.5 ? 'sword3' : 'pick3', 1]);
        for (const [id, n] of loot) this.giveOrDrop(p, id, n, x + 0.5, y + 0.5, z + 0.5);
        this.out(p.slot, { t: 'say', m: '🎁 The chest had goodies in it!' });
        this.out(p.slot, { t: 'snd', s: 'box', x: 0, y: 0, z: 0 });
      }
      this.placedChests.delete(k);
    }
  }

  private weaponDmg(p: SimPlayer) {
    const id = this.heldId(p);
    let d = id ? itemDef(id).dmg ?? 1 : 1;
    if (p.slot === this.secret) d *= 2; // shh!
    if (p.bot) d *= this.sk.dmg;
    return d;
  }
  armorOf(p: SimPlayer) { return Math.max(0, ...p.inv.map((s) => s ? itemDef(s.id).armor ?? 0 : 0)); }

  private hit(p: SimPlayer, o: SimPlayer) {
    if (this.survive || p.hitCd > 0 || p === o || !this.playing(p) || !this.playing(o)) return;
    if (Math.hypot(o.b.x - p.b.x, o.b.y - p.b.y, o.b.z - p.b.z) > REACH + 1) return;
    p.hitCd = 0.38;
    p.hitWho = { p: o.slot }; p.hitWhoAt = this.time;
    const dx = o.b.x - p.b.x, dz = o.b.z - p.b.z, d = Math.hypot(dx, dz) || 1;
    const kb = p.bot ? this.sk.kb : 1;
    this.hurt(o, this.weaponDmg(p), p, { x: dx / d * 7 * kb, y: 5.5, z: dz / d * 7 * kb }, p.b);
  }

  private hitMob(p: SimPlayer, m: Mob) {
    if (p.hitCd > 0 || !this.playing(p)) return;
    if (Math.hypot(m.b.x - p.b.x, m.b.y - p.b.y, m.b.z - p.b.z) > REACH + 1) return;
    const held = this.heldId(p);
    // feed a wild wolf to tame it
    if (m.kind === 'wolf' && m.owner < 0 && held && WOLF_FOOD.includes(held)) {
      const s = p.inv[p.held]!; s.n--; if (!s.n) p.inv[p.held] = null; p.dirty = true;
      if (this.rnd() < 0.4) {
        m.owner = p.slot; m.target = null; m.max = 20; m.hp = 20;
        this.out(p.slot, { t: 'say', m: '🐺 You tamed a wolf! It follows you and fights for you.' });
        this.snd('heal', m.b.x, m.b.y, m.b.z);
      } else this.out(p.slot, { t: 'say', m: '🐺 The wolf ate it. Try again!' });
      return;
    }
    if (m.owner === p.slot) { this.err(p.slot, 'That’s your wolf!'); return; }
    p.hitCd = 0.38;
    p.hitWho = { m: m.id }; p.hitWhoAt = this.time;
    const dx = m.b.x - p.b.x, dz = m.b.z - p.b.z, d = Math.hypot(dx, dz) || 1;
    this.hurtMob(m, this.weaponDmg(p), { p: p.slot }, dx / d * 6, dz / d * 6);
  }

  private hurtMob(m: Mob, dmg: number, by: Target, kx = 0, kz = 0) {
    m.hp -= dmg; m.hurtT = 0.4;
    m.b.kx += kx; m.b.kz += kz; if (m.b.ground) { m.b.vy = 5; m.b.ground = false; }
    this.snd('hit', m.b.x, m.b.y + 0.5, m.b.z);
    if (m.hp <= 0) { this.killMob(m, by); return; }
    if (!by) return;
    const from = this.posOf(by);
    if (MOB[m.kind].hostile || m.kind === 'wolf') m.target = by;
    else if (from) { m.flee = 4; m.fleeFrom = from; }
  }
  private killMob(m: Mob, by: Target) {
    this.mobs.delete(m.id);
    for (const [id, a, b] of MOB[m.kind].drops) {
      const n = a + Math.floor(this.rnd() * (b - a + 1));
      if (n > 0) this.dropItem(id, n, m.b.x, m.b.y + 0.5, m.b.z);
    }
    if (m.kind === 'zombie' && this.rnd() < 0.05) this.dropItem('iron', 1, m.b.x, m.b.y + 0.5, m.b.z);
    if (m.owner >= 0) this.out(m.owner, { t: 'say', m: '🐺 Your wolf was beaten!' });
    // Blocks keeps score of the monsters you beat
    if (this.survive && by && 'p' in by && MOB[m.kind].hostile) { const p = this.players.get(by.p); if (p) p.kills++; }
    if (by && 'p' in by && m.kind === 'villager') this.out(by.p, { t: 'say', m: 'Poor villager…' });
  }
  private posOf(t: Target) {
    if (!t) return null;
    if ('p' in t) { const o = this.players.get(t.p); return o && this.playing(o) ? o.b : null; }
    const m = this.mobs.get(t.m); return m ? m.b : null;
  }

  /** Is this player holding up a shield toward that spot? */
  private facing(o: SimPlayer, from: { x: number; z: number }) {
    const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
    const dx = from.x - o.b.x, dz = from.z - o.b.z, d = Math.hypot(dx, dz) || 1;
    return (fx * dx + fz * dz) / d > 0.2;
  }

  private taunt(p: SimPlayer) {
    if (this.time - p.tauntAt < 3) return;
    p.tauntAt = this.time;
    const list = this.survive ? CHEERS : TAUNTS;
    const m = list[Math.floor(Math.random() * list.length)];
    for (const o of this.players.values()) {
      if (o.bot) continue;
      this.out(o.slot, { t: 'bub', slot: p.slot, m });
      this.out(o.slot, { t: 'say', m: `😜 ${p.name}: ${m}`, c: p.color });
      this.out(o.slot, { t: 'snd', s: 'taunt', x: p.b.x, y: p.b.y, z: p.b.z });
    }
  }

  private hurt(o: SimPlayer, dmg: number, by: SimPlayer | null, kb?: { x: number; y: number; z: number }, from?: { x: number; z: number }) {
    if (!this.playing(o)) return;
    if (from && o.shield && this.facing(o, from)) {
      this.snd('shield', o.b.x, o.b.y + 1, o.b.z);
      if (kb && !o.bot) this.out(o.slot, { t: 'kb', x: kb.x * 0.25, y: 0, z: kb.z * 0.25 });
      return;
    }
    dmg *= 1 - this.armorOf(o);
    o.hp = Math.max(0, o.hp - dmg);
    o.dirty = true; o.hurtAt = this.time;
    if (by && by !== o) { o.lastBy = by.slot; o.lastByAt = this.time; }
    this.snd('hit', o.b.x, o.b.y + 1, o.b.z);
    if (kb) {
      if (o.bot) { o.b.kx += kb.x; o.b.kz += kb.z; o.b.vy = Math.max(o.b.vy, kb.y); o.b.ground = false; }
      else this.out(o.slot, { t: 'kb', ...kb });
    }
    if (o.hp <= 0) this.die(o);
  }

  private die(o: SimPlayer) {
    if (!o.alive) return;
    if (this.survive) { this.destroyed(o); return; }
    o.alive = false; o.hp = 0; o.dirty = true; o.totalDeaths++;
    const killer = o.lastByAt > this.time - 10 ? this.players.get(o.lastBy) : undefined;
    // everything you carried spills on the ground
    for (let i = 0; i < SLOTS; i++) {
      const s = o.inv[i]; if (!s) continue;
      this.dropItem(s.id, s.n, o.b.x + (this.rnd() - 0.5) * 1.5, o.b.y + 0.8, o.b.z + (this.rnd() - 0.5) * 1.5);
      o.inv[i] = null;
    }
    o.fuel = 0;
    if (killer && killer !== o && this.playing(killer)) {
      killer.kills++; killer.hearts++; killer.dirty = true;
      o.hearts = Math.max(this.endless ? 1 : 0, o.hearts - 1);
      this.say(`💖 ${killer.name} beat ${o.name} and stole a heart! (${killer.name} ${killer.hearts}, ${o.name} ${o.hearts})`, killer.color);
      this.out(killer.slot, { t: 'snd', s: 'heart', x: 0, y: 0, z: 0 });
    } else this.say(`💀 ${o.name} died.`, o.color);
    o.lastBy = -1;
    if (o.hearts <= 0) {
      o.out = true;
      this.say(`💔 ${o.name} has no hearts left and is out!`, o.color);
    } else {
      o.respawnAt = this.time + RESPAWN;
      // dying again within 5 minutes makes you slower each time
      o.deaths = this.time < o.slowUntil ? o.deaths + 1 : 1;
      o.slowUntil = this.time + RESPAWN + SLOW_TIME;
      o.beamUntil = this.time + RESPAWN + BEAM_TIME;
    }
    o.life++;
    o.b = body(o.b.x, Math.min(H - 5, o.b.y + 8), o.b.z);
    this.out(o.slot, { t: 'tp', x: o.b.x, y: o.b.y, z: o.b.z, life: o.life });
    this.checkWin();
  }

  /** Blocks: you drop one thing from your bag (one whole slot) and come back at full speed. */
  private destroyed(o: SimPlayer) {
    o.alive = false; o.hp = 0; o.dirty = true; o.totalDeaths++;
    const full = o.inv.map((s, i) => s ? i : -1).filter((i) => i >= 0);
    if (full.length) {
      const i = full[Math.floor(this.rnd() * full.length)], s = o.inv[i]!;
      this.dropItem(s.id, s.n, o.b.x, o.b.y + 0.8, o.b.z);
      o.inv[i] = null;
      const what = `${s.n > 1 ? `${s.n} ` : ''}${itemDef(s.id).name}`;
      this.say(`💥 ${o.name} was destroyed and dropped ${what}.`, o.color);
      this.out(o.slot, { t: 'say', m: `You dropped ${what} where you fell. Go back and grab it!` });
    } else this.say(`💥 ${o.name} was destroyed.`, o.color);
    o.lastBy = -1;
    o.respawnAt = this.time + RESPAWN;
    o.life++;
    o.b = body(o.b.x, Math.min(H - 5, o.b.y + 8), o.b.z);
    this.out(o.slot, { t: 'tp', x: o.b.x, y: o.b.y, z: o.b.z, life: o.life });
  }

  private respawn(p: SimPlayer) {
    const at = this.w.spawnPoint(p.spawn);
    p.b = body(at.x, at.y, at.z);
    p.yaw = Math.atan2(at.x - W / 2, at.z - D / 2);
    p.hp = MAX_HP; p.alive = true; p.life++; p.dirty = true; p.hurtAt = this.time;
    this.out(p.slot, { t: 'tp', x: p.b.x, y: p.b.y, z: p.b.z, life: p.life, yaw: p.yaw });
    if (this.survive) { this.out(p.slot, { t: 'say', m: '🏠 You’re back at your start. Everything else is still in your bag.' }); return; }
    this.out(-1, { t: 'say', m: `🔦 ${p.name} came back. A beam of light shows where they are for 5 seconds!`, c: p.color });
  }

  private checkWin() {
    if (this.phase !== 'play' || this.survive || this.endless) return;
    const left = [...this.players.values()].filter((p) => !p.out && p.hearts > 0);
    if (this.started >= 2 ? left.length <= 1 : left.length === 0) {
      this.phase = 'over';
      this.winner = left.length ? left[0].slot : -1;
      this.say(this.winner >= 0 ? `🏆 ${left[0].name} has all the hearts and wins!` : 'Game over!', left[0]?.color);
    }
  }

  /** After the end, the host can keep the world: everyone comes back and builds on, as long as they like. */
  private more() {
    if (this.phase !== 'over') return;
    this.endless = true; this.phase = 'play'; this.winner = -1;
    for (const p of this.players.values()) {
      if (p.spawn < 0) continue;
      p.hearts = Math.max(1, p.hearts); p.dirty = true;
      if (p.out) { p.out = false; p.alive = false; p.respawnAt = this.time; }
    }
    this.say('🌍 The game goes on! Same world, same things. Nobody can be out now.');
  }

  /** Blocks: the sun comes up after the last night. The best survivor got destroyed the fewest times. */
  private survived() {
    this.phase = 'over';
    const ps = [...this.players.values()].filter((p) => p.spawn >= 0);
    ps.sort((a, b) => a.totalDeaths - b.totalDeaths || b.kills - a.kills);
    this.winner = ps.length ? ps[0].slot : -1;
    this.say(`☀️ The sun is up after night ${NIGHTS}. Everyone survived!${ps.length ? ` Best survivor: ${ps[0].name}.` : ''}`, ps[0]?.color);
    this.out(-1, { t: 'snd', s: 'horn', x: 0, y: 0, z: 0 });
  }

  /** Blocks: monsters get braver every night. */
  private toughness() { return this.survive ? 1 + 0.2 * (dayNum(this.time) - 1) : 1; }

  private shoot(p: SimPlayer, dx: number, dy: number, dz: number, pw: number) {
    if (!this.playing(p) || this.heldId(p) !== 'bow') return;
    const ai = p.inv.findIndex((s) => s?.id === 'arrow');
    if (ai < 0) { this.err(p.slot, 'No arrows! Craft them from flint, a stick and a feather.'); return; }
    const a = p.inv[ai]!; a.n--; if (!a.n) p.inv[ai] = null;
    p.dirty = true;
    const m = Math.hypot(dx, dy, dz) || 1;
    pw = Math.max(0.15, Math.min(1, +pw || 0));
    const v = 12 + 30 * pw;
    this.arrows.push({ id: this.nid++, x: p.b.x, y: p.b.y + EYE - 0.1, z: p.b.z, vx: dx / m * v, vy: dy / m * v, vz: dz / m * v, owner: p.slot, mob: -1, dmg: 6 * pw * (p.slot === this.secret ? 2 : 1) * (p.bot ? this.sk.dmg : 1), life: 5 });
    this.snd('bow', p.b.x, p.b.y + 1, p.b.z);
  }

  private eat(p: SimPlayer) {
    if (!this.playing(p) || this.time - p.eatAt < 0.5) return;
    let i = p.held;
    if (!p.inv[i] || !itemDef(p.inv[i]!.id).food) {
      // the best food you have
      i = -1; let best = 0;
      p.inv.forEach((s, j) => { const f = s ? itemDef(s.id).food ?? 0 : 0; if (f > best) { best = f; i = j; } });
    }
    if (i < 0) { this.err(p.slot, 'You don’t have any food. Beat a chicken, cow or pig, and cook the meat!'); return; }
    if (p.hp >= MAX_HP) { this.err(p.slot, 'You’re already at full health.'); return; }
    const s = p.inv[i]!;
    p.hp = Math.min(MAX_HP, p.hp + (itemDef(s.id).food ?? 0));
    s.n--; if (!s.n) p.inv[i] = null;
    p.dirty = true; p.eatAt = this.time;
    this.out(p.slot, { t: 'snd', s: 'eat', x: p.b.x, y: p.b.y, z: p.b.z });
  }

  /** Is there a crafting table (or furnace) within reach? */
  near(p: SimPlayer, at: Station) {
    if (at === 'hand') return true;
    const want = at === 'table' ? B.TABLE : B.FURNACE;
    const x0 = Math.floor(p.b.x), y0 = Math.floor(p.b.y), z0 = Math.floor(p.b.z);
    for (let dx = -4; dx <= 4; dx++) for (let dy = -2; dy <= 3; dy++) for (let dz = -4; dz <= 4; dz++) if (this.w.get(x0 + dx, y0 + dy, z0 + dz) === want) return true;
    return false;
  }

  craft(p: SimPlayer, id: string, n: number) {
    const r = RECIPE_BY_ID.get(id);
    if (!r || !this.playing(p)) return false;
    if (!this.near(p, r.at)) { this.err(p.slot, r.at === 'table' ? 'You need to stand by a crafting table.' : 'You need to stand by a furnace.'); return false; }
    let made = 0, noFuel = false;
    for (let k = 0; k < n; k++) {
      if (!r.need.every(([it, c]) => count(p.inv, it) >= c)) break;
      for (const [it, c] of r.need) this.take(p, it, c);
      if (r.at === 'furnace' && p.fuel < 1) {
        // burn the best fuel you have
        const order: ItemId[] = ['coal', 'log', 'planks', 'table', 'stick'];
        const f = order.find((it) => count(p.inv, it) > 0);
        if (!f) { for (const [it, c] of r.need) this.give(p, it, c); noFuel = true; if (!made) this.err(p.slot, 'The furnace needs fuel: coal, logs or planks.'); break; }
        this.take(p, f, 1); p.fuel += itemDef(f).fuel ?? 1;
      }
      if (r.at === 'furnace') p.fuel -= 1;
      if (!this.give(p, r.out, r.n)) { this.dropItem(r.out, r.n, p.b.x, p.b.y + 1, p.b.z); }
      made++;
    }
    if (!made) { if (!noFuel) this.err(p.slot, `You don’t have enough to make ${itemDef(r.out).name}.`); return false; }
    p.dirty = true;
    this.out(p.slot, { t: 'snd', s: r.at === 'furnace' ? 'burn' : 'build', x: 0, y: 0, z: 0 });
    return true;
  }

  private take(p: SimPlayer, id: ItemId, n: number) {
    for (let i = SLOTS - 1; i >= 0 && n > 0; i--) { const s = p.inv[i]; if (s?.id === id) { const m = Math.min(n, s.n); s.n -= m; n -= m; if (!s.n) p.inv[i] = null; } }
    p.dirty = true;
  }

  give(p: SimPlayer, id: ItemId, n: number): boolean {
    const st = itemDef(id).stack;
    let room = 0;
    for (const s of p.inv) room += !s ? st : s.id === id ? st - s.n : 0;
    if (room < n) return false;
    for (let i = 0; i < SLOTS && n > 0; i++) { const s = p.inv[i]; if (s && s.id === id && s.n < st) { const m = Math.min(n, st - s.n); s.n += m; n -= m; } }
    for (let i = 0; i < SLOTS && n > 0; i++) if (!p.inv[i]) { const m = Math.min(n, st); p.inv[i] = { id, n: m }; n -= m; }
    p.dirty = true;
    return true;
  }
  private giveOrDrop(p: SimPlayer, id: ItemId, n: number, x: number, y: number, z: number) {
    if (!this.give(p, id, n)) this.dropItem(id, n, x, y, z);
  }
  private dropItem(item: ItemId, n: number, x: number, y: number, z: number): Drop {
    const d: Drop = { id: this.nid++, item, n, x, y, z, vy: 2, age: 0, wait: 0.4 };
    this.drops.push(d);
    if (this.drops.length > 250) this.drops.shift();
    return d;
  }

  // ---------- the clock ----------
  update(dt: number) {
    this.time += dt;
    if (this.survive && this.phase === 'play' && !this.endless && this.time >= NIGHTS * DAY_LEN) this.survived();
    this.stepArrows(dt);
    this.stepDrops(dt);
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 1; this.spawnMobs(); }
    for (const m of [...this.mobs.values()]) this.stepMob(m, dt);
    for (const p of this.players.values()) {
      p.hitCd -= dt;
      if (p.slowUntil && this.time > p.slowUntil) { p.slowUntil = 0; p.deaths = 0; p.dirty = true; }
      if (p.bot) this.stepBot(p, dt);
      if (p.out || this.phase !== 'play') continue;
      if (!p.alive) { if (this.time >= p.respawnAt) this.respawn(p); continue; }
      // pick up what's lying around
      for (const d of this.drops) {
        if (d.n <= 0 || d.wait > 0) continue;
        if (Math.abs(d.x - p.b.x) < 1.5 && Math.abs(d.z - p.b.z) < 1.5 && d.y > p.b.y - 1 && d.y < p.b.y + 2.3) {
          if (this.give(p, d.item, d.n)) { d.n = 0; this.out(p.slot, { t: 'snd', s: 'coin', x: 0, y: 0, z: 0 }); }
        }
      }
      // lava hurts
      if (p.b.lava || this.w.get(p.b.x, p.b.y + 0.2, p.b.z) === B.LAVA) {
        p.lavaT -= dt;
        if (p.lavaT <= 0) { p.lavaT = 0.5; this.hurt(p, 2, null); this.snd('burn', p.b.x, p.b.y, p.b.z); }
      }
      // health comes back slowly when you haven't been hurt for a while
      if (p.alive && p.hp < MAX_HP && this.time - p.hurtAt > 6) {
        p.regenT += dt;
        if (p.regenT >= 3) { p.regenT = 0; p.hp = Math.min(MAX_HP, p.hp + 1); p.dirty = true; }
      }
    }
    this.drops = this.drops.filter((d) => d.n > 0 && d.age < 300);
  }

  private stepDrops(dt: number) {
    for (const d of this.drops) {
      d.age += dt; d.wait -= dt;
      if (!this.w.solid(Math.floor(d.x), Math.floor(d.y - 0.15), Math.floor(d.z)) || d.vy > 0) {
        d.vy -= 18 * dt; d.y += d.vy * dt;
        if (this.w.solid(Math.floor(d.x), Math.floor(d.y - 0.15), Math.floor(d.z)) && d.vy < 0) { d.y = Math.floor(d.y - 0.15) + 1.15; d.vy = 0; }
      }
      if (this.w.solid(Math.floor(d.x), Math.floor(d.y), Math.floor(d.z))) d.y += 1;
      if (d.y < 1) d.y = 1;
    }
  }

  private stepArrows(dt: number) {
    for (const a of this.arrows) {
      const n = 4;
      for (let i = 0; i < n && a.life > 0; i++) {
        const h = dt / n;
        a.vy -= 20 * h;
        const nx = a.x + a.vx * h, ny = a.y + a.vy * h, nz = a.z + a.vz * h;
        const len = Math.hypot(nx - a.x, ny - a.y, nz - a.z) || 1e-6;
        const dx = (nx - a.x) / len, dy = (ny - a.y) / len, dz = (nz - a.z) / len;
        const owner = this.players.get(a.owner);
        for (const o of this.players.values()) {
          if (o.slot === a.owner || !this.playing(o) || (this.survive && a.owner >= 0)) continue;
          const t = rayBody(a.x, a.y, a.z, dx, dy, dz, o.b.x, o.b.y, o.b.z, 0.15);
          if (t >= 0 && t <= len) {
            const m = Math.hypot(a.vx, a.vz) || 1;
            this.hurt(o, a.dmg, owner ?? null, { x: a.vx / m * 4, y: 3, z: a.vz / m * 4 }, { x: a.x, z: a.z });
            if (owner) { owner.hitWho = { p: o.slot }; owner.hitWhoAt = this.time; }
            a.life = 0; break;
          }
        }
        if (a.life > 0) for (const mb of this.mobs.values()) {
          if (mb.id === a.mob || (owner && mb.owner === owner.slot)) continue;
          const t = rayBody(a.x, a.y, a.z, dx, dy, dz, mb.b.x, mb.b.y, mb.b.z, 0.1, mb.b.w, mb.b.h);
          if (t >= 0 && t <= len) {
            const m = Math.hypot(a.vx, a.vz) || 1;
            this.hurtMob(mb, a.dmg, owner ? { p: owner.slot } : null, a.vx / m * 3, a.vz / m * 3);
            a.life = 0; break;
          }
        }
        if (a.life <= 0) break;
        if (this.w.solid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) { a.life = 0; break; }
        a.x = nx; a.y = ny; a.z = nz;
      }
      a.life -= dt;
    }
    this.arrows = this.arrows.filter((a) => a.life > 0);
  }

  // ---------- animals and monsters ----------
  private addMob(kind: MobKind, x: number, z: number, y?: number) {
    const info = MOB[kind];
    const yy = y ?? this.w.surface(x, z) + 1;
    const m: Mob = {
      id: this.nid++, kind, b: body(x, yy, z, info.w, info.h), yaw: this.rnd() * 6.28, hp: info.hp, max: info.hp, owner: -1,
      target: null, wander: 0, walk: false, flee: 0, fleeFrom: { x, z }, cd: 0, hurtT: 0, burnT: 0, homeX: x, homeZ: z, stuck: 0, lastX: x, lastZ: z, think: 0,
    };
    this.mobs.set(m.id, m);
    return m;
  }

  private spawnMobs() {
    const people = [...this.players.values()].filter((p) => this.playing(p));
    if (!people.length) return;
    // far from everyone: gone (but not tamed wolves or villagers)
    for (const m of [...this.mobs.values()]) {
      if (m.owner >= 0 || m.kind === 'villager') continue;
      const d = Math.min(...people.map((p) => Math.hypot(p.b.x - m.b.x, p.b.z - m.b.z)));
      if (d > 90 || (d > 40 && MOB[m.kind].hostile && !isNight(this.time) && this.w.sky(Math.floor(m.b.x), Math.floor(m.b.y + 1), Math.floor(m.b.z)) && this.rnd() < 0.1)) this.mobs.delete(m.id);
    }
    const all = [...this.mobs.values()];
    const passive = all.filter((m) => !MOB[m.kind].hostile && m.kind !== 'villager').length;
    const hostile = all.filter((m) => MOB[m.kind].hostile).length;
    const cap = Math.round((6 + people.length * 4) * (this.survive ? 0.6 + 0.4 * dayNum(this.time) : 1));
    const p = people[Math.floor(this.rnd() * people.length)];
    const a = this.rnd() * Math.PI * 2, dist = 22 + this.rnd() * 26;
    const x = Math.floor(p.b.x + Math.cos(a) * dist), z = Math.floor(p.b.z + Math.sin(a) * dist);
    if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2) return;
    const night = isNight(this.time);
    const sy = this.w.surface(x, z), top = this.w.get(x, sy, z);
    // underground monsters: a dark cave spot near the player's height
    if (hostile < cap && this.rnd() < 0.5) {
      for (let y = Math.floor(p.b.y) - 12; y < p.b.y + 12; y++) {
        if (y < 3 || y > sy - 4) continue;
        if (this.w.get(x, y, z) === B.AIR && this.w.get(x, y + 1, z) === B.AIR && this.w.solid(x, y - 1, z) && !this.w.sky(x, y, z)) {
          const k: MobKind = (['zombie', 'skeleton', 'spider'] as const)[Math.floor(this.rnd() * 3)];
          this.addMob(k, x + 0.5, z + 0.5, y); return;
        }
      }
    }
    if (liquid(top) || top === B.LEAVES) return;
    if (night && hostile < cap) {
      const k: MobKind = (['zombie', 'zombie', 'skeleton', 'spider'] as const)[Math.floor(this.rnd() * 4)];
      this.addMob(k, x + 0.5, z + 0.5, sy + 1);
    } else if (!night && passive < 8 + people.length * 5 && top === B.GRASS) {
      const f = this.w.forest(x, z);
      const k: MobKind = f > 0.5 && this.rnd() < 0.35 ? 'wolf' : (['chicken', 'chicken', 'cow', 'pig'] as const)[Math.floor(this.rnd() * 4)];
      const n = k === 'wolf' ? 2 : 1 + Math.floor(this.rnd() * 3);
      for (let i = 0; i < n; i++) this.addMob(k, x + 0.5 + i, z + 0.5);
    }
  }

  private stepMob(m: Mob, dt: number) {
    const info = MOB[m.kind];
    // asleep when nobody is near
    let near = Infinity;
    for (const p of this.players.values()) if (!p.out) near = Math.min(near, Math.hypot(p.b.x - m.b.x, p.b.z - m.b.z));
    if (near > 70 && m.owner < 0) return;
    m.cd -= dt; m.hurtT -= dt; m.flee -= dt; m.think -= dt;
    let fwd = 0, jump = false, sp = info.speed;
    let tx = m.b.x, tz = m.b.z;
    // monsters burn in the sunshine
    if ((m.kind === 'zombie' || m.kind === 'skeleton') && !isNight(this.time) && this.w.sky(Math.floor(m.b.x), Math.floor(m.b.y + 1.5), Math.floor(m.b.z))) {
      m.burnT -= dt;
      if (m.burnT <= 0) { m.burnT = 1; this.hurtMob(m, 2, null); if (!this.mobs.has(m.id)) return; }
    }
    if (m.b.lava) { m.burnT -= dt; if (m.burnT <= 0) { m.burnT = 0.5; this.hurtMob(m, 3, null); if (!this.mobs.has(m.id)) return; } }
    // tamed wolves: follow, and fight whoever the owner fights or whoever hurts the owner
    if (m.kind === 'wolf' && m.owner >= 0) {
      const o = this.players.get(m.owner);
      if (!o) { m.owner = -1; return; }
      if (this.playing(o)) {
        const recentHit = o.hitWhoAt > this.time - 10 ? o.hitWho : null;
        const hurtBy = o.lastByAt > this.time - 10 && o.lastBy >= 0 ? { p: o.lastBy } : null;
        if (!m.target || !this.posOf(m.target)) m.target = hurtBy ?? recentHit ?? null;
        if (!m.target) for (const e of this.mobs.values()) if (MOB[e.kind].hostile && Math.hypot(e.b.x - o.b.x, e.b.z - o.b.z) < 8) { m.target = { m: e.id }; break; }
        const od = Math.hypot(o.b.x - m.b.x, o.b.z - m.b.z);
        if (od > 26) { m.b = body(o.b.x + 1, o.b.y + 0.5, o.b.z, info.w, info.h); m.target = null; }
        if (!m.target || od > 16) { m.target = od > 16 ? null : m.target; tx = o.b.x; tz = o.b.z; fwd = od > 3 ? 1 : 0; sp = 1.05; }
      } else { m.target = null; }
    }
    const tgt = this.posOf(m.target);
    if (m.target && !tgt) m.target = null;
    // hostile monsters look for someone to bother
    if (info.hostile && !m.target) {
      const spiderCalm = m.kind === 'spider' && !isNight(this.time);
      let best = 16;
      if (!spiderCalm) for (const p of this.players.values()) {
        if (!this.playing(p)) continue;
        const d = Math.hypot(p.b.x - m.b.x, p.b.z - m.b.z);
        if (d < best && Math.abs(p.b.y - m.b.y) < 6) { best = d; m.target = { p: p.slot }; }
      }
    }
    const t2 = this.posOf(m.target);
    if (t2) {
      tx = t2.x; tz = t2.z;
      const d = Math.hypot(t2.x - m.b.x, t2.z - m.b.z);
      if (d > 30) m.target = null;
      if (m.kind === 'skeleton') {
        // keep back and shoot
        fwd = d > 10 ? 1 : d < 5 ? -1 : 0;
        if (m.cd <= 0 && d < 15) {
          m.cd = 2.2;
          const e = { x: m.b.x, y: m.b.y + 1.5, z: m.b.z };
          const dx = t2.x - e.x, dy = t2.y + 1.2 - e.y + d * 0.05, dz = t2.z - e.z, mm = Math.hypot(dx, dy, dz) || 1;
          if (!this.w.raycast(e.x, e.y, e.z, dx / mm, dy / mm, dz / mm, d)) {
            this.arrows.push({ id: this.nid++, x: e.x, y: e.y, z: e.z, vx: dx / mm * 24, vy: dy / mm * 24, vz: dz / mm * 24, owner: -1, mob: m.id, dmg: info.dmg * this.toughness(), life: 4 });
            this.snd('bow', m.b.x, m.b.y + 1, m.b.z);
          }
        }
      } else {
        fwd = d > 1.2 ? 1 : 0; sp *= m.kind === 'wolf' ? 1.3 : 1.15;
        if (d < 1.7 && Math.abs(t2.y - m.b.y) < 2 && m.cd <= 0) {
          m.cd = 1;
          const dmg = m.kind === 'wolf' && m.owner >= 0 ? 4 : info.dmg * (info.hostile ? this.toughness() : 1);
          const kx = (t2.x - m.b.x) / (d || 1) * 4, kz = (t2.z - m.b.z) / (d || 1) * 4;
          if (m.target && 'p' in m.target) {
            const o = this.players.get(m.target.p)!;
            const by = m.owner >= 0 ? this.players.get(m.owner) ?? null : null;
            this.hurt(o, dmg, by, { x: kx, y: 4, z: kz }, m.b);
          } else if (m.target) { const e = this.mobs.get(m.target.m); if (e) this.hurtMob(e, dmg, m.owner >= 0 ? { p: m.owner } : { m: m.id }, kx, kz); }
        }
      }
    } else if (m.flee > 0) {
      tx = m.b.x + (m.b.x - m.fleeFrom.x); tz = m.b.z + (m.b.z - m.fleeFrom.z); fwd = 1; sp *= 1.7;
    } else if (!(m.kind === 'wolf' && m.owner >= 0)) {
      // wander about
      m.wander -= dt;
      if (m.wander <= 0) { m.wander = 2 + this.rnd() * 5; m.walk = this.rnd() < 0.5; m.yaw = this.rnd() * Math.PI * 2; if (m.kind === 'villager' && Math.hypot(m.b.x - m.homeX, m.b.z - m.homeZ) > 10) m.yaw = Math.atan2(-(m.homeX - m.b.x), -(m.homeZ - m.b.z)); }
      fwd = m.walk ? 1 : 0;
      tx = m.b.x - Math.sin(m.yaw); tz = m.b.z - Math.cos(m.yaw);
    }
    const dx = tx - m.b.x, dz = tz - m.b.z;
    if (Math.hypot(dx, dz) > 0.05) m.yaw = Math.atan2(-dx, -dz);
    if (fwd && m.b.ground) {
      const ux = -Math.sin(m.yaw), uz = -Math.cos(m.yaw);
      const ax = Math.floor(m.b.x + ux * (m.b.w + 0.4)), az = Math.floor(m.b.z + uz * (m.b.w + 0.4)), fy = Math.floor(m.b.y);
      if (this.w.solid(ax, fy, az) && !this.w.solid(ax, fy + 1, az)) jump = true;
      if (m.kind === 'spider' && this.w.solid(ax, fy, az)) { jump = true; m.b.vy = Math.max(m.b.vy, 4); }
      if (this.w.get(ax, fy, az) === B.LAVA) { fwd = 0; m.wander = 0; }
    }
    if (m.b.water) jump = true;
    if (m.think <= 0) {
      m.think = 1;
      if (fwd && Math.hypot(m.b.x - m.lastX, m.b.z - m.lastZ) < 0.3) { m.stuck++; if (m.stuck > 2) { m.yaw += (this.rnd() - 0.5) * 3; m.wander = 1.5; m.walk = true; jump = true; m.stuck = 0; } }
      else m.stuck = 0;
      m.lastX = m.b.x; m.lastZ = m.b.z;
    }
    step(this.w, m.b, dt, fwd, 0, m.yaw, jump, { guard: m.target || m.owner >= 0 ? undefined : 'bot', slow: sp });
    if (m.b.landed > 3.5) this.hurtMob(m, Math.floor(m.b.landed - 3), null);
  }

  // ---------- bots ----------
  private stepBot(p: SimPlayer, dt: number) {
    const ai = p.ai!;
    if (!this.playing(p)) return;
    const sk = this.sk;
    const slow = this.time < p.slowUntil ? slowFor(p.deaths) : 1;
    // "mining and crafting": better stuff as time goes on
    ai.work += dt * sk.work;
    while (ai.gear < BOT_GEAR.length && ai.work >= BOT_GEAR[ai.gear][0]) {
      const [, id, n] = BOT_GEAR[ai.gear++];
      this.give(p, id, n);
    }
    // hold the best weapon
    let bi = -1, bd = 0;
    for (let i = 0; i < HOTBAR; i++) { const s = p.inv[i]; const d = s ? itemDef(s.id).dmg ?? 0 : 0; if (d > bd) { bd = d; bi = i; } }
    if (bi < 0) { for (let i = HOTBAR; i < SLOTS; i++) { const s = p.inv[i]; if (s && itemDef(s.id).tool === 'sword') { const x = p.inv[0]; p.inv[0] = s; p.inv[i] = x; bi = 0; break; } } }
    if (bi >= 0) p.held = bi;
    if (p.hp < 10 && this.time - p.eatAt > 2 && p.inv.some((s) => s && itemDef(s.id).food)) { const h = p.held; this.eat(p); p.held = h; }

    ai.think -= dt;
    // who to fight: the closest player you can see, or anyone in a beam of light
    let foe: SimPlayer | null = null, fd = sk.sight;
    if (!this.survive) for (const o of this.players.values()) {
      if (o === p || !this.playing(o)) continue;
      const d = Math.hypot(o.b.x - p.b.x, o.b.z - p.b.z);
      const beam = this.time < o.beamUntil && d < sk.beam;
      if ((d < fd && Math.abs(o.b.y - p.b.y) < 8) || (beam && !foe)) { fd = d; foe = o; }
    }
    // someone who just hit us
    if (!this.survive && p.lastByAt > this.time - 6) { const o = this.players.get(p.lastBy); if (o && this.playing(o)) { foe = o; fd = Math.hypot(o.b.x - p.b.x, o.b.z - p.b.z); } }
    // a monster close by
    let mobFoe: Mob | null = null;
    if (!foe || fd > 6) for (const m of this.mobs.values()) {
      if (!(MOB[m.kind].hostile && m.target && 'p' in m.target && (m.target.p === p.slot || (this.survive && this.players.get(m.target.p) && !this.players.get(m.target.p)!.bot)))) continue;
      const d = Math.hypot(m.b.x - p.b.x, m.b.z - p.b.z);
      // in Blocks, bots also help fight monsters that are after a friend
      if (d < (m.target.p === p.slot ? 8 : 14)) { mobFoe = m; break; }
    }
    if (sk.flee && p.hp < 6 && foe) { ai.mode = 'flee'; ai.until = this.time + 6; }
    if (ai.mode === 'flee' && this.time > ai.until) ai.mode = 'roam';

    let tx = ai.tx, tz = ai.tz, want = 1.5;
    if (ai.mode === 'flee' && foe) {
      tx = p.b.x + (p.b.x - foe.b.x); tz = p.b.z + (p.b.z - foe.b.z); want = 0;
    } else if (mobFoe) {
      tx = mobFoe.b.x; tz = mobFoe.b.z; want = 1.6;
      const d = Math.hypot(mobFoe.b.x - p.b.x, mobFoe.b.z - p.b.z);
      if (d < sk.reach && p.hitCd <= 0) { this.hitMob(p, mobFoe); p.hitCd += sk.swing; }
    } else if (foe) {
      tx = foe.b.x; tz = foe.b.z; want = 2;
      if (fd < sk.reach && p.hitCd <= 0 && Math.random() < 0.6) { this.hit(p, foe); p.hitCd += sk.swing; }
      // shoot from afar
      else if (fd > 6 && fd < 22 && p.hitCd <= 0 && p.inv.some((s) => s?.id === 'bow') && p.inv.some((s) => s?.id === 'arrow')) {
        const h = p.held; p.held = p.inv.findIndex((s) => s?.id === 'bow');
        if (p.held >= 0 && p.held < HOTBAR) { const dx = foe.b.x - p.b.x, dy = foe.b.y - p.b.y + fd * 0.06, dz = foe.b.z - p.b.z; this.shoot(p, dx, dy, dz, 1); }
        p.held = h; p.hitCd = 1.5 + sk.swing;
      }
    } else {
      // hungry? go after an animal
      const hungry = !p.inv.some((s) => s && itemDef(s.id).food) && p.hp < 16;
      const prey = hungry ? [...this.mobs.values()].find((m) => (m.kind === 'chicken' || m.kind === 'cow' || m.kind === 'pig') && Math.hypot(m.b.x - p.b.x, m.b.z - p.b.z) < 20) : undefined;
      if (prey) {
        tx = prey.b.x; tz = prey.b.z; want = 1.4;
        if (Math.hypot(prey.b.x - p.b.x, prey.b.z - p.b.z) < sk.reach && p.hitCd <= 0) { this.hitMob(p, prey); p.hitCd += sk.swing; }
      } else if (this.time > ai.until || Math.hypot(ai.tx - p.b.x, ai.tz - p.b.z) < 3) {
        // roam somewhere new, mostly toward where the people are
        const others = [...this.players.values()].filter((o) => o !== p && this.playing(o));
        const o = others.length && Math.random() < 0.6 ? others[Math.floor(Math.random() * others.length)] : null;
        ai.tx = o ? o.b.x + (Math.random() - 0.5) * 40 : 20 + Math.random() * (W - 40);
        ai.tz = o ? o.b.z + (Math.random() - 0.5) * 40 : 20 + Math.random() * (D - 40);
        ai.tx = Math.max(5, Math.min(W - 5, ai.tx)); ai.tz = Math.max(5, Math.min(D - 5, ai.tz));
        ai.until = this.time + 30 + Math.random() * 30;
        tx = ai.tx; tz = ai.tz;
      }
    }

    // walk there, climbing or digging through what's in the way
    let dx = tx - p.b.x, dz = tz - p.b.z;
    const dist = Math.hypot(dx, dz);
    let fwd = dist > want ? 1 : 0;
    if (ai.sideT > 0) { ai.sideT -= dt; const s = ai.side; [dx, dz] = [dx * 0.3 - dz * s, dz * 0.3 + dx * s]; }
    if (dist > 0.01) p.yaw = Math.atan2(-dx, -dz);
    const m = Math.hypot(dx, dz) || 1, ux = dx / m, uz = dz / m;
    let jump = p.b.water || p.b.lava;
    if (fwd && p.b.ground) {
      const fy = Math.floor(p.b.y);
      const ax = Math.floor(p.b.x + ux * 0.75), az = Math.floor(p.b.z + uz * 0.75);
      if (this.w.get(ax, fy, az) === B.LAVA || this.w.get(ax, fy - 1, az) === B.LAVA) {
        // never walk into lava: put a block down if we can, otherwise go round
        const bi2 = p.inv.findIndex((s) => s && itemDef(s.id).block !== undefined && s.id !== 'cane');
        if (bi2 >= 0 && this.w.get(ax, fy - 1, az) === B.LAVA) { this.setBlock(ax, fy - 1, az, itemDef(p.inv[bi2]!.id).block!); this.take(p, p.inv[bi2]!.id, 1); }
        else if (ai.sideT <= 0) { ai.side = Math.random() < 0.5 ? -1 : 1; ai.sideT = 1.5; fwd = 0; }
      }
      if (this.w.solid(ax, fy, az)) {
        if (!this.w.solid(ax, fy + 1, az) && !this.w.solid(Math.floor(p.b.x), fy + 2, Math.floor(p.b.z))) jump = true;
        else {
          // dig through, head first
          const tgt = this.w.solid(ax, fy + 1, az) ? [ax, fy + 1, az] : [ax, fy, az];
          const cell = tgt.join(',');
          if (ai.brkCell !== cell) { ai.brkCell = cell; ai.brk = 0; }
          ai.brk += dt;
          const b = this.w.get(tgt[0], tgt[1], tgt[2]);
          const tool = bestTier(p.inv, 'pick') ? p.inv.find((s) => s && itemDef(s.id).tool === 'pick')!.id : null;
          const bt = breakTime(b, tool);
          if (bt === Infinity) { if (ai.sideT <= 0) { ai.side = Math.random() < 0.5 ? -1 : 1; ai.sideT = 2; } }
          else if (ai.brk > Math.min(bt, 4) * 1.4) { ai.brk = 0; this.mine(p, tgt[0], tgt[1], tgt[2], tool); }
        }
      }
    }
    if (ai.think <= 0) {
      ai.think = 1;
      const moved = Math.hypot(p.b.x - ai.lastX, p.b.z - ai.lastZ);
      if (fwd && moved < 0.3) { ai.stuck++; if (ai.stuck > 3 && ai.sideT <= 0) { ai.side = Math.random() < 0.5 ? -1 : 1; ai.sideT = 1.5; jump = true; } }
      else ai.stuck = 0;
      ai.lastX = p.b.x; ai.lastZ = p.b.z;
    }
    if (foe && fd < 1.4) fwd = 0;
    step(this.w, p.b, dt, fwd, 0, p.yaw, jump, { guard: !foe || fd > 3 ? 'bot' : undefined, slow: sk.speed * slow });
    if (p.b.landed > 3.5) this.hurt(p, Math.floor(p.b.landed - 3), null);
    p.pitch = foe ? Math.atan2(foe.b.y - p.b.y, fd) * 0.5 : 0;
  }

  // ---------- sending ----------
  flushBlocks() {
    if (!this.pending.length) return;
    this.out(-1, { t: 'B', l: this.pending });
    this.pending = [];
  }

  snapshot(): Snap {
    const ps: PlayerView[] = [];
    for (const p of this.players.values()) {
      const it = p.inv[p.held];
      const arm = this.armorOf(p);
      ps.push([p.slot, p.color, +p.b.x.toFixed(2), +p.b.y.toFixed(2), +p.b.z.toFixed(2), +p.yaw.toFixed(2), +p.pitch.toFixed(2), it ? itemIndex(it.id) + 1 : 0,
        (p.alive ? FLAG.alive : 0) | (p.out ? FLAG.out : 0) | (p.bot ? FLAG.bot : 0) | (p.alive && this.time < p.beamUntil ? FLAG.beam : 0) | (p.shield ? FLAG.shield : 0) | (p.crouch ? FLAG.crouch : 0) | (arm >= 0.5 ? FLAG.diamond : arm > 0 ? FLAG.iron : 0),
        Math.ceil(p.hp), p.hearts]);
    }
    const mobs: MobView[] = [];
    for (const m of this.mobs.values()) {
      mobs.push([m.id, MOB_KINDS.indexOf(m.kind), +m.b.x.toFixed(2), +m.b.y.toFixed(2), +m.b.z.toFixed(2), +m.yaw.toFixed(2),
        (m.hurtT > 0 ? MFLAG.hurt : 0) | (m.owner >= 0 ? MFLAG.tamed : 0) | (m.target ? MFLAG.angry : 0), m.owner, Math.ceil(m.hp)]);
    }
    return {
      t: 'S', phase: this.phase, time: +this.time.toFixed(2), ps, mobs, ...(this.survive ? { survive: 1 as const } : {}), ...(this.endless ? { endless: 1 as const } : {}),
      drops: this.drops.map((d) => [d.id, itemIndex(d.item), +d.x.toFixed(2), +d.y.toFixed(2), +d.z.toFixed(2), d.n]),
      arrows: this.arrows.map((a) => [a.id, +a.x.toFixed(2), +a.y.toFixed(2), +a.z.toFixed(2), +a.vx.toFixed(1), +a.vz.toFixed(1)]),
      score: [...this.players.values()].map((p) => [p.slot, p.kills, p.hearts, p.totalDeaths]),
      winner: this.winner,
      secret: this.phase === 'over' ? this.secret : -1,
    };
  }

  meFor(p: SimPlayer): Me {
    const slowLeft = Math.max(0, Math.ceil(p.slowUntil - this.time));
    return {
      t: 'me', inv: p.inv.map((s) => s && { ...s }), hp: p.hp, alive: p.alive, out: p.out,
      respawn: p.alive ? 0 : Math.max(0, Math.ceil(p.respawnAt - this.time)), hearts: p.hearts,
      slow: slowLeft ? slowFor(p.deaths) : 1, slowLeft, beamLeft: Math.max(0, Math.ceil(p.beamUntil - this.time)), color: p.color, fuel: p.fuel,
    };
  }
}

export { ITEM_IDS };
