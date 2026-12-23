// Bed Wars rules. The host's computer runs this. Friends walk their own player around and send the host
// where they are and what they did; the host checks it, keeps health, items, beds and spawners, runs the
// bots, and sends everyone what changed.
import type { Character } from '../../../hub/character';
import {
  B, BUILD_TOP, CX, CZ, EYE, GROUND, H, NT, PH, PW, TEAMS, TEAM_CAP, VOID_Y, World, base, bedTeam, body, breakTime, burns, dirOf, isBed, local, overlaps, rayBody, step, wool, type Body,
} from './world';
import type { BotLevel } from '../match';

const TEAM_IDS = Array.from({ length: NT }, (_, i) => i);
export const TAUNTS = ['Too slow!', 'Is that all?', 'Nice try!', 'Catch me if you can!', 'Ha ha ha!', 'My bed is safe!', 'Boo!', 'Come at me!', 'Bye bye!', 'Easy!'];

export type Res = 'iron' | 'gold' | 'diamond' | 'emerald';
export const RES: Res[] = ['iron', 'gold', 'diamond', 'emerald'];
export const RES_ICON: Record<Res, string> = { iron: '⬜', gold: '🟨', diamond: '💎', emerald: '🟩' };

export type ItemId = 'wool' | 'wood' | 'obsidian' | 'tnt' | 'apple' | 'arrow' | 'bow' | 'axe' | 'sword1' | 'sword2' | 'sword3' | 'flint' | 'shield' | 'capture' | 'cancel';
export const ITEM: Record<ItemId, { name: string; icon: string; stack: number; block?: boolean; dmg?: number }> = {
  wool: { name: 'Wool', icon: '🧶', stack: 64, block: true },
  wood: { name: 'Wood', icon: '🪵', stack: 64, block: true },
  obsidian: { name: 'Obsidian', icon: '⬛', stack: 64, block: true },
  tnt: { name: 'TNT', icon: '🧨', stack: 16, block: true },
  apple: { name: 'Golden apple', icon: '🍏', stack: 16 },
  arrow: { name: 'Arrows', icon: '➶', stack: 64 },
  bow: { name: 'Bow', icon: '🏹', stack: 1 },
  axe: { name: 'Axe', icon: '🪓', stack: 1 },
  sword1: { name: 'Wood sword', icon: '🗡️', stack: 1, dmg: 4 },
  sword2: { name: 'Stone sword', icon: '🗡️', stack: 1, dmg: 6 },
  sword3: { name: 'Diamond sword', icon: '🗡️', stack: 1, dmg: 8.5 },
  flint: { name: 'Flint & steel', icon: '🔥', stack: 1 },
  shield: { name: 'Shield', icon: '🛡️', stack: 1 },
  capture: { name: 'Spawner capturer', icon: '🚩', stack: 4 },
  cancel: { name: 'Spawner canceller', icon: '🏳️', stack: 4 },
};
export const ITEM_IDS = Object.keys(ITEM) as ItemId[];
export const blockOf = (id: ItemId, team: number): B =>
  id === 'wool' ? wool(team) : id === 'wood' ? B.WOOD : id === 'obsidian' ? B.OBSIDIAN : id === 'tnt' ? B.TNT : B.AIR;

export type Upgrade = 'protection' | 'sharpness' | 'knockback';
export interface Offer { id: string; name: string; icon: string; what: string; cost: number; res: Res; item?: ItemId; n?: number; armor?: true; up?: Upgrade; leather?: true }
/** Leather armor colours: the six team colours (to blend in with another team) and a few more. */
export const LEATHER = [...TEAMS.map((t) => ({ name: t.name, color: t.color, dark: t.dark })),
  { name: 'White', color: '#ececec', dark: '#a8a8a8' }, { name: 'Black', color: '#333338', dark: '#1a1a1e' },
  { name: 'Brown', color: '#8a5a32', dark: '#5a3a1e' }, { name: 'Pink', color: '#ff8fc8', dark: '#c0508a' }];
export const SHOPS: Record<'iron' | 'diamond', { title: string; offers: Offer[] }> = {
  iron: {
    title: 'Iron & Gold Shop',
    offers: [
      { id: 'wood', name: 'Wood ×2', icon: '🪵', what: 'Takes longer to break than wool, unless you have an axe.', cost: 6, res: 'iron', item: 'wood', n: 2 },
      { id: 'wool', name: 'Wool ×8', icon: '🧶', what: 'Easy to get. Great for bridges and towers.', cost: 2, res: 'iron', item: 'wool', n: 8 },
      { id: 'axe', name: 'Axe', icon: '🪓', what: 'Breaks wood faster.', cost: 8, res: 'iron', item: 'axe', n: 1 },
      { id: 'sword1', name: 'Wood sword', icon: '🗡️', what: 'Does 4 damage (2 hearts).', cost: 5, res: 'iron', item: 'sword1', n: 1 },
      { id: 'sword2', name: 'Stone sword', icon: '🗡️', what: 'Does 6 damage (3 hearts).', cost: 12, res: 'iron', item: 'sword2', n: 1 },
      { id: 'bow', name: 'Bow', icon: '🏹', what: 'Shoots arrows and does 5 damage. Hold and let go of right click.', cost: 3, res: 'gold', item: 'bow', n: 1 },
      { id: 'arrow', name: 'Arrows ×6', icon: '➶', what: 'For your bow.', cost: 2, res: 'gold', item: 'arrow', n: 6 },
      { id: 'tnt', name: 'TNT', icon: '🧨', what: 'Place it, then light it with flint & steel. Boom!', cost: 5, res: 'gold', item: 'tnt', n: 1 },
      { id: 'apple', name: 'Golden apple', icon: '🍏', what: 'Heals 4 hearts. Press E to eat.', cost: 3, res: 'gold', item: 'apple', n: 1 },
      { id: 'leather', name: 'Leather armor', icon: '🧥', what: 'Pick any colour, even another team’s, to blend in. You take 20% less damage (diamond armor is better). You keep it when you respawn.', cost: 10, res: 'iron', leather: true },
      { id: 'flint', name: 'Flint & steel', icon: '🔥', what: 'Lights stuff on fire (and lights TNT).', cost: 5, res: 'gold', item: 'flint', n: 1 },
    ],
  },
  diamond: {
    title: 'Diamond & Emerald Shop',
    offers: [
      { id: 'armor', name: 'Diamond armor', icon: '🛡️', what: 'You take 40% less damage. You keep it when you respawn.', cost: 20, res: 'diamond', armor: true },
      { id: 'sword3', name: 'Diamond sword', icon: '🗡️', what: 'Does 8.5 damage.', cost: 5, res: 'diamond', item: 'sword3', n: 1 },
      { id: 'obsidian', name: 'Obsidian', icon: '⬛', what: 'Very slow to break. Protect your bed!', cost: 4, res: 'diamond', item: 'obsidian', n: 1 },
      { id: 'protection', name: 'Protection', icon: '🔰', what: 'Your whole team takes 20% less damage, forever.', cost: 6, res: 'emerald', up: 'protection' },
      { id: 'sharpness', name: 'Sharpness', icon: '⚔️', what: 'Your whole team does 50% more damage, forever.', cost: 12, res: 'emerald', up: 'sharpness' },
      { id: 'knockback', name: 'Knockback', icon: '💥', what: 'Your whole team knocks enemies back 70% farther, forever.', cost: 8, res: 'emerald', up: 'knockback' },
      { id: 'shield', name: 'Shield', icon: '🛡️', what: 'Hold M to hold it up and block attacks from the front. You walk slower while you do.', cost: 20, res: 'emerald', item: 'shield', n: 1 },
      { id: 'capture', name: 'Spawner capturer', icon: '🚩', what: 'Hold it and click a diamond or emerald spawner: only your team can pick up from it.', cost: 25, res: 'emerald', item: 'capture', n: 1 },
      { id: 'cancel', name: 'Spawner canceller', icon: '🏳️', what: 'Hold it and click a captured spawner so anyone can pick up from it again.', cost: 10, res: 'emerald', item: 'cancel', n: 1 },
    ],
  },
};
export const OFFERS = new Map([...SHOPS.iron.offers, ...SHOPS.diamond.offers].map((o) => [o.id, o]));

export const MAX_HP = 20; // 10 hearts
export const HOTBAR = 10, BAG = 30, SLOTS = HOTBAR + BAG;
export const RESPAWN = 5;
export const REACH = 4.5;
/** Night comes every 6 minutes (a "day") and lasts a minute and a half. */
export const DAY_LEN = 360, NIGHT_LEN = 90;
const PH_HP = { wild: 8, tame: 20, baby: 6 };
export const PH_ST = ['fly', 'swoop', 'rise', 'ride', 'sleep', 'guard', 'rest', 'leave'] as const;
type PhSt = (typeof PH_ST)[number];
const SPAWN_EVERY: Record<'iron' | 'gold' | 'diamond' | 'emerald', number> = { iron: 1, gold: 5, diamond: 20, emerald: 40 };
const GROUND_CAP: Record<Res, number> = { iron: 48, gold: 12, diamond: 4, emerald: 2 };

export type Slot = { id: ItemId; n: number } | null;

export interface SimPlayer {
  slot: number; name: string; look?: Character; bot: boolean; team: number;
  b: Body; yaw: number; pitch: number; held: number; life: number;
  hp: number; alive: boolean; out: boolean; respawnAt: number; joined: boolean;
  inv: Slot[]; res: Record<Res, number>; armor: boolean; leather: number;
  /** the phantom you're riding, or -1 */
  ride: number;
  hitCd: number; lastBy: number; lastByAt: number; kills: number; finals: number; beds: number;
  dirty: boolean; fireT: number;
  /** out of the game: a ghost for a moment, then in the arena and parkour */
  park: boolean; parkAt: number;
  shield: boolean; crouch: boolean; tauntAt: number; chestAt: number;
  ai?: Bot;
}
interface Bot {
  mode: 'farm' | 'go' | 'gem'; until: number; target: number;
  /** who it's been chasing and for how long, and who it's given up on (slot → until when) */
  chaseSlot: number; chase: number; ignore: Map<number, number>; stuck: number; side: number; sideT: number; brk: number; brkCell: string; lastX: number; lastZ: number; think: number }
/** Flying night creatures with green eyes. Wild ones (team -1) swoop at anyone outside their own shelter
 *  at night; tamed ones guard their team's base. */
interface Phantom {
  id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number;
  team: number; st: PhSt; hp: number; max: number; t: number; target: number; rider: number;
  /** the night it fell asleep on a bed (it wakes up tamed the next night) */
  tameNight: number;
  /** seconds of training left for a baby; 0 for a grown-up */
  baby: number;
  ang: number; tx: number; ty: number; tz: number;
}
interface Drop { id: number; k: Res; x: number; y: number; z: number; n: number; src: number }
interface Arrow { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: number; dmg: number; life: number }
interface Lit { id: number; x: number; y: number; z: number; t: number; owner: number }

// ---------- what goes over the network ----------
export type PlayerView = [slot: number, team: number, x: number, y: number, z: number, yaw: number, pitch: number, held: number, flags: number, hp: number, leather: number];
export interface Snap {
  t: 'S'; phase: Phase; time: number; dia: number; em: number;
  ps: PlayerView[];
  drops: [number, number, number, number, number, number][]; // id, res index, x, y, z, n
  arrows: [number, number, number, number, number, number][];
  lit: [number, number, number, number, number][]; // id, x, y, z, fuse
  fire: number[]; // packed x, y, z triples
  beds: boolean[]; ups: number[]; // per team bitmask of upgrades
  owner: number[]; // which team captured each spawner
  chests: boolean[]; // golden apple chests that were emptied
  teams: boolean[]; // teams in the game
  score: [number, number, number, number, number][]; // slot, kills, finals, beds, out
  winner: number;
  /** night: how dark it is (0–1), seconds until it changes, and 1 while it's night */
  sky: [number, number, number];
  /** phantoms: id, x, y, z, yaw, state (PH_ST index), team, health %, baby, rider */
  ph: [number, number, number, number, number, number, number, number, number, number][];
}
export type Phase = 'wait' | 'play' | 'over';
export interface Me { t: 'me'; inv: Slot[]; res: Record<Res, number>; hp: number; armor: boolean; leather: number; ride: number; alive: boolean; out: boolean; park: boolean; respawn: number; team: number }
export type ToFriend =
  | Snap | Me
  | { t: 'B'; l: [number, number, number, number, number][] } // x, y, z, block, placed
  | { t: 'tp'; x: number; y: number; z: number; life: number; yaw?: number }
  | { t: 'kb'; x: number; y: number; z: number }
  | { t: 'say'; m: string; c?: number }
  | { t: 'snd'; s: string; x: number; y: number; z: number }
  | { t: 'err'; m: string }
  | { t: 'names'; l: [slot: number, name: string, look?: Character][] }
  | { t: 'bub'; slot: number; m: string }
  | { t: 'boom'; x: number; y: number; z: number }
  | { t: 'love'; x: number; y: number; z: number };
export type Action =
  | { t: 'p'; x: number; y: number; z: number; yw: number; pt: number; h: number; l: number; sh?: number; c?: number }
  | { t: 'name'; name: string }
  | { t: 'taunt' }
  | { t: 'chest'; team: number }
  | { t: 'claim'; i: number }
  | { t: 'team'; team: number }
  | { t: 'place'; x: number; y: number; z: number; s: number }
  | { t: 'break'; x: number; y: number; z: number }
  | { t: 'hit'; target: number }
  | { t: 'shoot'; dx: number; dy: number; dz: number; pw: number }
  | { t: 'eat' }
  | { t: 'buy'; id: string; c?: number }
  | { t: 'hitp'; id: number }
  | { t: 'ride'; id: number }
  | { t: 'swap'; a: number; b: number }
  | { t: 'light'; x: number; y: number; z: number };

/** Bot skill for Really easy, Easy, Mid and Hard: damage, extra time between swings, reach, how far
 *  they notice you, walk speed, how long they farm before a raid, how slow they break beds, what they buy,
 *  how hard they knock you back, and how long they chase someone before giving up on them for a while. */
const BOT_SKILL = [
  { dmg: 0.25, swing: 1.3, reach: 2.4, sight: 5, speed: 0.6, farm: 180, bed: 3, shop: 1, apples: false, kb: 0.4, chase: 4, rest: 25 },
  { dmg: 0.45, swing: 0.8, reach: 2.8, sight: 7, speed: 0.75, farm: 110, bed: 2, shop: 2, apples: false, kb: 0.6, chase: 6, rest: 18 },
  { dmg: 0.7, swing: 0.4, reach: 3.1, sight: 9, speed: 0.9, farm: 50, bed: 1.4, shop: 3, apples: true, kb: 0.85, chase: 9, rest: 12 },
  { dmg: 1, swing: 0.1, reach: 3.4, sight: 11, speed: 1, farm: 18, bed: 1, shop: 4, apples: true, kb: 1, chase: 15, rest: 6 },
];

export const FLAG = { alive: 1, armor: 2, out: 4, bot: 8, park: 16, shield: 32, crouch: 64 } as const;
export const UP_BIT: Record<Upgrade, number> = { protection: 1, sharpness: 2, knockback: 4 };
export const HELD_IDS: (ItemId | null)[] = [null, ...ITEM_IDS];

/** Output from the sim: who gets what. slot -1 means everyone. */
export type Out = (slot: number, m: ToFriend) => void;

export class Sim {
  w: World;
  players = new Map<number, SimPlayer>();
  phase: Phase = 'wait';
  time = 0;
  winner = -1;
  bedsUp = TEAM_IDS.map(() => true);
  ups = TEAM_IDS.map(() => 0);
  /** Which team captured each spawner (-1: anyone can pick up). */
  owner: number[] = [];
  chestEmpty = TEAM_IDS.map(() => false);
  inGame = TEAM_IDS.map(() => false);
  drops: Drop[] = [];
  arrows: Arrow[] = [];
  lit: Lit[] = [];
  fire = new Map<string, { x: number; y: number; z: number; t: number; owner: number }>();
  /** Every block changed since the map was made, for friends who join late. */
  changes = new Map<number, [number, number, number, number, number]>();
  private timers = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
  phantoms: Phantom[] = [];
  /** when the battle started, for the day and night clock */
  private startT = 0;
  private wasNight = false;
  /** per team: when its two tamed phantoms make their next baby (-1: not two yet) */
  private breed = TEAM_IDS.map(() => -1);
  private nid = 1;
  private pending: [number, number, number, number, number][] = [];

  /** How good the bots are, from BOT_SKILL. */
  private sk: (typeof BOT_SKILL)[number];
  constructor(seed: number, players: { slot: number; name: string; bot: boolean; look?: Character }[], private out: Out, botLevel: BotLevel = 1) {
    this.sk = BOT_SKILL[botLevel];
    this.w = new World(seed);
    this.owner = this.w.spawners.map(() => -1);
    players.forEach((p) => this.addPlayer(p));
  }

  addPlayer(p: { slot: number; name: string; bot: boolean; look?: Character }) {
    const at = this.w.lobbySpawn(this.players.size);
    const sp: SimPlayer = {
      slot: p.slot, name: p.name, look: p.look, bot: p.bot, team: -1,
      b: body(at.x, at.y, at.z), yaw: 0, pitch: 0, held: 0, life: 1,
      hp: MAX_HP, alive: true, out: false, respawnAt: 0, joined: true,
      inv: Array(SLOTS).fill(null), res: { iron: 0, gold: 0, diamond: 0, emerald: 0 }, armor: false, leather: -1, ride: -1,
      hitCd: 0, lastBy: -1, lastByAt: -99, kills: 0, finals: 0, beds: 0, dirty: true, fireT: 0,
      park: false, parkAt: 0, shield: false, crouch: false, tauntAt: -9, chestAt: -9,
    };
    if (p.bot) sp.ai = { mode: 'farm', until: 0, target: -1, chaseSlot: -1, chase: 0, ignore: new Map(), stuck: 0, side: 0, sideT: 0, brk: 0, brkCell: '', lastX: 0, lastZ: 0, think: 0 };
    this.players.set(p.slot, sp);
    if (this.phase !== 'wait') {
      // joined late: off to the arena and the parkour until the next game
      sp.alive = false; sp.out = true;
      this.toPark(sp);
    } else this.out(p.slot, { t: 'tp', x: sp.b.x, y: sp.b.y, z: sp.b.z, life: sp.life });
    if (this.changes.size) this.out(p.slot, { t: 'B', l: [...this.changes.values()] });
    this.sendNames();
    return sp;
  }
  removePlayer(slot: number) {
    const p = this.players.get(slot);
    if (!p) return;
    this.say(`${p.name} left.`);
    if (p.ride >= 0) this.dismount(p);
    this.players.delete(slot);
    this.checkWin();
  }

  private say(m: string, c?: number) { this.out(-1, { t: 'say', m, c }); }
  sendNames() { this.out(-1, { t: 'names', l: [...this.players.values()].map((p) => [p.slot, p.name, p.look]) }); }
  private snd(s: string, x: number, y: number, z: number) { this.out(-1, { t: 'snd', s, x, y, z }); }
  private err(slot: number, m: string) { this.out(slot, { t: 'err', m }); }

  private setBlock(x: number, y: number, z: number, b: number, placed: boolean) {
    this.w.set(x, y, z, b, placed);
    const e: [number, number, number, number, number] = [x, y, z, b, placed ? 1 : 0];
    this.changes.set(this.w.idx(x, y, z), e);
    this.pending.push(e);
  }

  // ---------- starting ----------
  setTeam(slot: number, team: number) {
    const p = this.players.get(slot);
    if (!p || this.phase !== 'wait' || team < 0 || team >= NT) return;
    if (p.team === team) return;
    const n = [...this.players.values()].filter((q) => q.team === team).length;
    if (n >= TEAM_CAP) { this.err(slot, `${TEAMS[team].name} team is full (${TEAM_CAP} players).`); return; }
    p.team = team;
    this.say(`${p.name} joined ${TEAMS[team].name} team.`, team);
    this.out(slot, { t: 'snd', s: 'pick', x: p.b.x, y: p.b.y, z: p.b.z });
  }

  canStart() { return this.phase === 'wait' && this.players.size > 0; }

  start() {
    if (this.phase !== 'wait') return;
    // anyone without a team (and every bot that didn't pick) goes to the emptiest team
    const count = (t: number) => [...this.players.values()].filter((q) => q.team === t).length;
    const list = [...this.players.values()].sort((a, b) => Number(a.bot) - Number(b.bot));
    for (const p of list) {
      if (p.team >= 0) continue;
      let best = 0;
      for (let t = 1; t < NT; t++) if (count(t) < count(best)) best = t;
      p.team = best;
    }
    for (const p of this.players.values()) this.inGame[p.team] = true;
    // empty bases lose their beds
    for (let t = 0; t < NT; t++) if (!this.inGame[t]) {
      this.bedsUp[t] = false;
      for (const [x, y, z] of this.w.beds[t].cells) this.setBlock(x, y, z, B.AIR, false);
    }
    this.phase = 'play';
    this.startT = this.time;
    this.w.clearLobby();
    this.timers = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
    for (const p of this.players.values()) {
      p.inv = Array(SLOTS).fill(null);
      p.res = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
      this.spawn(p);
    }
    this.say('Bed Wars! Protect your bed and break theirs.');
    this.out(-1, { t: 'snd', s: 'horn', x: 0, y: 0, z: 0 });
  }

  private spawn(p: SimPlayer) {
    const at = this.w.spawnPoint(p.team);
    const off = (p.slot % 2) ? 0.6 : -0.6;
    const b = base(p.team);
    p.b = body(at.x + b.rx * off, at.y, at.z + b.rz * off);
    // face the middle
    p.yaw = Math.atan2(-b.fx, -b.fz);
    p.hp = MAX_HP; p.alive = true; p.life++; p.dirty = true; p.fireT = 0;
    this.out(p.slot, { t: 'tp', x: p.b.x, y: p.b.y, z: p.b.z, life: p.life, yaw: p.yaw });
  }

  // ---------- actions from players ----------
  act(slot: number, a: Action) {
    const p = this.players.get(slot);
    if (!p) return;
    switch (a.t) {
      case 'p':
        if (a.l !== p.life || !(p.alive || p.park)) return;
        if (![a.x, a.y, a.z, a.yw, a.pt].every(Number.isFinite)) return;
        p.b.x = a.x; p.b.y = a.y; p.b.z = a.z; p.yaw = a.yw; p.pitch = a.pt; p.held = Math.max(0, Math.min(HOTBAR - 1, a.h | 0));
        p.shield = !!a.sh && p.inv.some((s) => s?.id === 'shield');
        p.crouch = !!a.c;
        if (p.ride >= 0) { const ph = this.phantoms.find((q) => q.id === p.ride); if (ph) { ph.x = p.b.x; ph.y = p.b.y - 0.45; ph.z = p.b.z; ph.yaw = p.yaw; } }
        return;
      case 'name': {
        const nm = String(a.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
        if (!nm || nm === p.name) return;
        this.say(`${p.name} is now called ${nm}.`, p.team);
        p.name = nm;
        this.sendNames();
        return;
      }
      case 'taunt': this.taunt(p); return;
      case 'chest': this.chest(p, a.team | 0); return;
      case 'claim': this.claim(p, a.i | 0); return;
      case 'team': this.setTeam(slot, a.team); return;
      case 'place': this.place(p, a.x | 0, a.y | 0, a.z | 0, a.s | 0); return;
      case 'break': this.breakAt(p, a.x | 0, a.y | 0, a.z | 0); return;
      case 'hit': { const o = this.players.get(a.target); if (o) this.hit(p, o); return; }
      case 'shoot': this.shoot(p, a.dx, a.dy, a.dz, a.pw); return;
      case 'eat': this.eat(p); return;
      case 'buy': this.buy(p, a.id, a.c); return;
      case 'hitp': { const ph = this.phantoms.find((q) => q.id === a.id); if (ph) this.hitPhantom(p, ph); return; }
      case 'ride': this.ride(p, a.id); return;
      case 'swap': {
        const i = a.a | 0, j = a.b | 0;
        if (i < 0 || j < 0 || i >= SLOTS || j >= SLOTS) return;
        const x = p.inv[i], y = p.inv[j];
        if (x && y && x.id === y.id && i !== j) {
          const room = ITEM[x.id].stack - y.n, mv = Math.min(room, x.n);
          y.n += mv; x.n -= mv;
          if (!x.n) p.inv[i] = null;
        } else { p.inv[i] = y; p.inv[j] = x; }
        p.dirty = true;
        return;
      }
      case 'light': this.light(p, a.x | 0, a.y | 0, a.z | 0); return;
    }
  }

  private playing(p: SimPlayer) { return this.phase === 'play' && p.alive && !p.out; }
  private eyeDist(p: SimPlayer, x: number, y: number, z: number) { return Math.hypot(x - p.b.x, y - (p.b.y + EYE), z - p.b.z); }

  private place(p: SimPlayer, x: number, y: number, z: number, s: number) {
    const fix = () => this.out(p.slot, { t: 'B', l: [[x, y, z, this.w.get(x, y, z), this.w.isPlaced(x, y, z) ? 1 : 0]] });
    const it = p.inv[s];
    if (!this.playing(p) && this.phase !== 'wait') { fix(); return; }
    if (!it || !ITEM[it.id].block || this.phase !== 'play') { fix(); return; }
    if (!this.w.in(x, y, z) || this.w.get(x, y, z) !== B.AIR || this.eyeDist(p, x + 0.5, y + 0.5, z + 0.5) > REACH + 1.5) { fix(); return; }
    if (y > BUILD_TOP) { fix(); this.err(p.slot, 'You can’t build that high.'); return; }
    for (const o of this.players.values()) if (o.alive && overlaps(x, y, z, o.b.x, o.b.y, o.b.z)) { fix(); return; }
    // keep the spawners clear
    for (const sp of this.w.spawners) if (Math.abs(sp.x - 0.5 - x) < 1 && Math.abs(sp.z - 0.5 - z) < 1 && y === sp.y) { fix(); return; }
    this.setBlock(x, y, z, blockOf(it.id, p.team), true);
    it.n--; if (it.n <= 0) p.inv[s] = null;
    p.dirty = true;
  }

  private breakAt(p: SimPlayer, x: number, y: number, z: number) {
    if (!this.playing(p)) return;
    const b = this.w.get(x, y, z);
    if (b === B.AIR || this.eyeDist(p, x + 0.5, y + 0.5, z + 0.5) > REACH + 1.5) return;
    if (isBed(b)) { this.breakBed(p, bedTeam(b)); return; }
    if (!this.w.isPlaced(x, y, z)) { this.out(p.slot, { t: 'B', l: [[x, y, z, b, 0]] }); return; }
    this.setBlock(x, y, z, B.AIR, false);
    this.snd('break', x, y, z);
  }

  private breakBed(p: SimPlayer, team: number) {
    if (team === p.team) { this.err(p.slot, 'That’s your own bed! Protect it.'); for (const [x, y, z] of this.w.beds[team].cells) this.out(p.slot, { t: 'B', l: [[x, y, z, B.BED0 + team, 0]] }); return; }
    if (!this.bedsUp[team]) return;
    this.bedsUp[team] = false;
    for (const [x, y, z] of this.w.beds[team].cells) this.setBlock(x, y, z, B.AIR, false);
    p.beds++;
    // phantoms sleeping or resting in it have nowhere to go
    const gone = this.phantoms.filter((q) => q.team === team && (q.st === 'sleep' || q.st === 'rest'));
    if (gone.length) { this.phantoms = this.phantoms.filter((q) => !gone.includes(q)); this.say(`🦇 ${TEAMS[team].name} team’s phantom${gone.length > 1 ? 's' : ''} in the bed flew away.`, team); }
    this.say(`🛏️ ${TEAMS[team].name} team’s bed was broken by ${p.name}! No more respawning for them.`, team);
    this.out(-1, { t: 'snd', s: 'heart', x: 0, y: 0, z: 0 });
  }

  private weaponDmg(p: SimPlayer) {
    const it = p.inv[p.held];
    let d = it && ITEM[it.id].dmg ? ITEM[it.id].dmg! : 1;
    if (this.ups[p.team] & UP_BIT.sharpness) d *= 1.5;
    return d;
  }

  private hit(p: SimPlayer, o: SimPlayer) {
    if (p.hitCd > 0 || p === o) return;
    if (p.park && o.park) { this.arenaHit(p, o); return; }
    if (!this.playing(p) || !this.playing(o) || o.team === p.team) return;
    if (Math.hypot(o.b.x - p.b.x, o.b.y - p.b.y, o.b.z - p.b.z) > REACH + 1) return;
    p.hitCd = 0.38;
    const dx = o.b.x - p.b.x, dz = o.b.z - p.b.z, d = Math.hypot(dx, dz) || 1;
    const kb = ((this.ups[p.team] & UP_BIT.knockback) ? 1.7 : 1) * (p.bot ? this.sk.kb : 1);
    this.hurt(o, this.weaponDmg(p) * (p.bot ? this.sk.dmg : 1), p, { x: dx / d * 7 * kb, y: 5.5, z: dz / d * 7 * kb }, p.b);
  }

  /** Players who are out can fight each other in the arena, just for fun. */
  private arenaHit(p: SimPlayer, o: SimPlayer) {
    if (!this.w.inArena(p.b.x, p.b.y, p.b.z) || !this.w.inArena(o.b.x, o.b.y, o.b.z)) return;
    if (Math.hypot(o.b.x - p.b.x, o.b.y - p.b.y, o.b.z - p.b.z) > REACH + 1) return;
    p.hitCd = 0.38;
    if (o.shield && this.facing(o, p.b)) { this.out(-1, { t: 'snd', s: 'shield', x: o.b.x, y: o.b.y + 1, z: o.b.z }); return; }
    const dx = o.b.x - p.b.x, dz = o.b.z - p.b.z, d = Math.hypot(dx, dz) || 1;
    o.hp = Math.max(0, o.hp - this.weaponDmg(p)); o.dirty = true;
    this.snd('hit', o.b.x, o.b.y + 1, o.b.z);
    if (o.bot) { o.b.kx += dx / d * 7; o.b.kz += dz / d * 7; } else this.out(o.slot, { t: 'kb', x: dx / d * 7, y: 5.5, z: dz / d * 7 });
    if (o.hp <= 0) {
      this.out(p.slot, { t: 'say', m: `⚔️ You beat ${o.name} in the arena!` });
      this.out(o.slot, { t: 'say', m: `${p.name} beat you in the arena. Back in you go!` });
      this.toPark(o);
    }
  }

  /** Is this player holding up a shield toward that spot? */
  private facing(o: SimPlayer, from: { x: number; z: number }) {
    const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
    const dx = from.x - o.b.x, dz = from.z - o.b.z, d = Math.hypot(dx, dz) || 1;
    return (fx * dx + fz * dz) / d > 0.2;
  }

  /** Out of the game: to the arena (where the parkour starts). */
  private toPark(p: SimPlayer) {
    p.park = true; p.hp = MAX_HP; p.life++; p.dirty = true;
    const at = this.w.arenaSpawn(p.slot);
    p.b = body(at.x, at.y, at.z);
    this.out(p.slot, { t: 'tp', x: at.x, y: at.y, z: at.z, life: p.life });
  }

  private taunt(p: SimPlayer) {
    if (this.time - p.tauntAt < 3 || this.phase === 'wait') return;
    p.tauntAt = this.time;
    const m = TAUNTS[Math.floor(Math.random() * TAUNTS.length)];
    // only enemies hear it (and you)
    for (const o of this.players.values()) {
      if (o.bot || (o.team === p.team && o !== p)) continue;
      this.out(o.slot, { t: 'bub', slot: p.slot, m });
      this.out(o.slot, { t: 'say', m: `😜 ${p.name}: ${m}`, c: p.team });
      this.out(o.slot, { t: 'snd', s: 'taunt', x: p.b.x, y: p.b.y, z: p.b.z });
    }
  }

  private chest(p: SimPlayer, team: number) {
    const c = this.w.chests[team];
    if (!c || !this.playing(p) || this.time - p.chestAt < 0.6) return;
    if (Math.hypot(c.x + 0.5 - p.b.x, c.z + 0.5 - p.b.z) > 4.5) return;
    p.chestAt = this.time;
    if (this.chestEmpty[team]) { this.err(p.slot, team === p.team ? 'Your chest is empty. Another team opened it!' : 'This chest is empty.'); return; }
    if (team !== p.team) {
      this.chestEmpty[team] = true;
      this.give(p, 'apple', 1);
      this.say(`🍏 ${p.name} opened ${TEAMS[team].name} team’s golden apple chest! It’s empty for the rest of the battle.`, team);
      this.out(p.slot, { t: 'snd', s: 'eat', x: 0, y: 0, z: 0 });
      return;
    }
    if (!this.give(p, 'apple', 1)) { this.err(p.slot, 'Your inventory is full.'); return; }
    this.out(p.slot, { t: 'snd', s: 'coin', x: 0, y: 0, z: 0 });
  }

  /** Capture a spawner for your team, or cancel a capture so anyone can pick up from it. */
  private claim(p: SimPlayer, i: number) {
    const sp = this.w.spawners[i];
    const it = p.inv[p.held];
    if (!sp || sp.kind === 'iron' || !this.playing(p) || !it || (it.id !== 'capture' && it.id !== 'cancel')) return;
    if (Math.hypot(sp.x - p.b.x, sp.z - p.b.z) > 4) { this.err(p.slot, 'Walk up to the spawner first.'); return; }
    const was = this.owner[i];
    if (it.id === 'capture') {
      if (was === p.team) { this.err(p.slot, 'Your team already has this spawner.'); return; }
      this.owner[i] = p.team;
      this.say(`🚩 ${p.name} captured a ${sp.kind} spawner for ${TEAMS[p.team].name} team!`, p.team);
    } else {
      if (was < 0) { this.err(p.slot, 'Nobody has captured this spawner.'); return; }
      this.owner[i] = -1;
      this.say(`🏳️ ${p.name} freed a ${sp.kind} spawner. Anyone can pick up from it again.`, p.team);
    }
    it.n--; if (!it.n) p.inv[p.held] = null;
    p.dirty = true;
    this.snd('upgrade', sp.x, sp.y, sp.z);
  }

  private hurt(o: SimPlayer, dmg: number, by: SimPlayer | null, kb?: { x: number; y: number; z: number }, from?: { x: number; z: number }) {
    if (!this.playing(o)) return;
    // a shield held up toward the attack blocks it
    if (from && o.shield && this.facing(o, from)) {
      this.snd('shield', o.b.x, o.b.y + 1, o.b.z);
      if (kb && !o.bot) this.out(o.slot, { t: 'kb', x: kb.x * 0.25, y: 0, z: kb.z * 0.25 });
      return;
    }
    if (o.armor) dmg *= 0.6;
    else if (o.leather >= 0) dmg *= 0.8;
    if (this.ups[o.team] & UP_BIT.protection) dmg *= 0.8;
    o.hp = Math.max(0, o.hp - dmg);
    o.dirty = true;
    if (by && by !== o) { o.lastBy = by.slot; o.lastByAt = this.time; }
    this.snd('hit', o.b.x, o.b.y + 1, o.b.z);
    if (kb) {
      if (o.bot) { o.b.kx += kb.x; o.b.kz += kb.z; o.b.vy = Math.max(o.b.vy, kb.y); o.b.ground = false; }
      else this.out(o.slot, { t: 'kb', ...kb });
    }
    if (o.hp <= 0) this.die(o, by ? 'killed' : 'hurt');
  }

  private die(o: SimPlayer, how: 'killed' | 'void' | 'hurt') {
    if (!o.alive) return;
    o.alive = false; o.hp = 0; o.dirty = true;
    if (o.ride >= 0) this.dismount(o);
    const killer = o.lastByAt > this.time - 10 ? this.players.get(o.lastBy) : undefined;
    const final = !this.bedsUp[o.team];
    if (killer && killer !== o) {
      killer.kills++; if (final) killer.finals++;
      for (const r of RES) killer.res[r] += o.res[r];
      // and one random thing from their inventory
      const things = o.inv.map((s, i) => s ? i : -1).filter((i) => i >= 0);
      if (things.length) {
        const i = things[Math.floor(Math.random() * things.length)];
        const s = o.inv[i]!;
        if (this.give(killer, s.id, s.n)) { o.inv[i] = null; this.out(killer.slot, { t: 'say', m: `🎁 You got ${s.n > 1 ? s.n + ' × ' : ''}${ITEM[s.id].name} from ${o.name}!` }); }
      }
      killer.dirty = true;
      this.say(`${how === 'void' ? '🕳️' : '⚔️'} ${killer.name} ${how === 'void' ? 'knocked' : 'beat'} ${o.name}${how === 'void' ? ' into the void' : ''}!${final ? ' FINAL KILL!' : ''}`, killer.team);
    } else this.say(`${how === 'void' ? '🕳️' : '💀'} ${o.name} ${how === 'void' ? 'fell into the void' : 'died'}.${final ? ' FINAL KILL!' : ''}`, o.team);
    o.res = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
    // keep tools and weapons, lose blocks and things you use up
    o.inv = o.inv.map((s) => s && ['bow', 'axe', 'sword1', 'sword2', 'sword3', 'flint'].includes(s.id) ? s : null);
    o.lastBy = -1;
    if (final) { o.out = true; o.parkAt = this.time + 3; this.say(`${o.name} is out!`, o.team); }
    else o.respawnAt = this.time + RESPAWN;
    // watch from above the base
    const b = base(o.team);
    o.life++;
    o.b = body(b.x, GROUND + 14, b.z);
    this.out(o.slot, { t: 'tp', x: o.b.x, y: o.b.y, z: o.b.z, life: o.life });
    this.checkWin();
  }

  private checkWin() {
    if (this.phase !== 'play') return;
    const started = this.inGame.filter(Boolean).length;
    const alive = TEAM_IDS.filter((t) => this.inGame[t] && [...this.players.values()].some((p) => p.team === t && !p.out));
    if (started >= 2 ? alive.length <= 1 : alive.length === 0) {
      this.phase = 'over';
      this.winner = alive.length ? alive[0] : -1;
      this.say(this.winner >= 0 ? `🏆 ${TEAMS[this.winner].name} team wins!` : 'Game over!', this.winner);
    }
  }

  private shoot(p: SimPlayer, dx: number, dy: number, dz: number, pw: number) {
    if (!this.playing(p)) return;
    const it = p.inv[p.held];
    if (!it || it.id !== 'bow') return;
    const ai = p.inv.findIndex((s) => s?.id === 'arrow');
    if (ai < 0) { this.err(p.slot, 'No arrows! Buy some at the Iron & Gold Shop.'); return; }
    const a = p.inv[ai]!; a.n--; if (!a.n) p.inv[ai] = null;
    p.dirty = true;
    const m = Math.hypot(dx, dy, dz) || 1;
    pw = Math.max(0.15, Math.min(1, +pw || 0));
    const v = 12 + 30 * pw;
    this.arrows.push({ id: this.nid++, x: p.b.x, y: p.b.y + EYE - 0.1, z: p.b.z, vx: dx / m * v, vy: dy / m * v, vz: dz / m * v, owner: p.slot, dmg: 5 * pw, life: 5 });
    this.snd('bow', p.b.x, p.b.y + 1, p.b.z);
  }

  private eat(p: SimPlayer) {
    if (!this.playing(p)) return;
    const i = p.inv.findIndex((s) => s?.id === 'apple');
    if (i < 0) { this.err(p.slot, 'You don’t have a golden apple. Buy one at the Iron & Gold Shop.'); return; }
    if (p.hp >= MAX_HP) { this.err(p.slot, 'You’re already at full health.'); return; }
    const s = p.inv[i]!; s.n--; if (!s.n) p.inv[i] = null;
    p.hp = Math.min(MAX_HP, p.hp + 8);
    p.dirty = true;
    this.out(p.slot, { t: 'snd', s: 'eat', x: p.b.x, y: p.b.y, z: p.b.z });
  }

  private nearShop(p: SimPlayer, shop: 'iron' | 'diamond') {
    return this.w.villagers.some((v) => v.shop === shop && Math.hypot(v.x - p.b.x, v.z - p.b.z) < 5 && Math.abs(v.y - p.b.y) < 3);
  }

  give(p: SimPlayer, id: ItemId, n: number): boolean {
    const st = ITEM[id].stack;
    // check room first
    let room = 0;
    for (const s of p.inv) room += !s ? st : s.id === id ? st - s.n : 0;
    if (room < n) return false;
    for (let i = 0; i < SLOTS && n > 0; i++) { const s = p.inv[i]; if (s && s.id === id && s.n < st) { const m = Math.min(n, st - s.n); s.n += m; n -= m; } }
    for (let i = 0; i < SLOTS && n > 0; i++) if (!p.inv[i]) { const m = Math.min(n, st); p.inv[i] = { id, n: m }; n -= m; }
    p.dirty = true;
    return true;
  }

  buy(p: SimPlayer, id: string, colour?: number) {
    const o = OFFERS.get(id);
    if (!o || !this.playing(p)) return;
    const shop = SHOPS.iron.offers.includes(o) ? 'iron' : 'diamond';
    if (!p.bot && !this.nearShop(p, shop)) { this.err(p.slot, 'Walk up to a shopkeeper first.'); return; }
    if (p.res[o.res] < o.cost) { this.err(p.slot, `You need ${o.cost} ${o.res}.`); return; }
    if (o.armor) {
      if (p.armor) { this.err(p.slot, 'You already have diamond armor.'); return; }
      p.armor = true;
    } else if (o.leather) {
      const c = Math.floor(Number(colour));
      if (!(c >= 0 && c < LEATHER.length)) { this.err(p.slot, 'Pick a colour first.'); return; }
      if (p.leather === c) { this.err(p.slot, `You’re already wearing ${LEATHER[c].name.toLowerCase()} leather armor.`); return; }
      p.leather = c;
    } else if (o.up) {
      if (this.ups[p.team] & UP_BIT[o.up]) { this.err(p.slot, `Your team already has ${o.name}.`); return; }
      this.ups[p.team] |= UP_BIT[o.up];
      this.say(`${p.name} got ${o.name} for ${TEAMS[p.team].name} team!`, p.team);
    } else if (o.item) {
      // a better sword replaces the old one
      const tier = (x: ItemId) => x === 'sword1' ? 1 : x === 'sword2' ? 2 : x === 'sword3' ? 3 : 0;
      if (tier(o.item)) {
        const have = Math.max(0, ...p.inv.map((s) => s ? tier(s.id) : 0));
        if (have >= tier(o.item)) { this.err(p.slot, 'You already have a sword that good.'); return; }
        const old = p.inv.findIndex((s) => s && tier(s.id));
        if (old >= 0) { p.inv[old] = { id: o.item, n: 1 }; p.res[o.res] -= o.cost; p.dirty = true; this.out(p.slot, { t: 'snd', s: 'coin', x: 0, y: 0, z: 0 }); return; }
      }
      if ((o.item === 'bow' || o.item === 'axe' || o.item === 'flint') && p.inv.some((s) => s?.id === o.item)) { this.err(p.slot, `You already have a ${o.name.toLowerCase()}.`); return; }
      if (!this.give(p, o.item, o.n ?? 1)) { this.err(p.slot, 'Your inventory is full.'); return; }
    }
    p.res[o.res] -= o.cost;
    p.dirty = true;
    this.out(p.slot, { t: 'snd', s: 'coin', x: 0, y: 0, z: 0 });
  }

  private light(p: SimPlayer, x: number, y: number, z: number) {
    if (!this.playing(p)) return;
    const it = p.inv[p.held];
    if (!it || it.id !== 'flint') return;
    if (this.eyeDist(p, x + 0.5, y + 0.5, z + 0.5) > REACH + 1.5) return;
    const b = this.w.get(x, y, z);
    if (b === B.TNT) { this.lightTnt(x, y, z, p.slot); return; }
    if (burns(b) && this.w.isPlaced(x, y, z)) this.ignite(x, y, z, p.slot);
    else if (b !== B.AIR && this.w.get(x, y + 1, z) === B.AIR) this.ignite(x, y + 1, z, p.slot);
    this.snd('burn', x, y, z);
  }
  private lightTnt(x: number, y: number, z: number, owner: number) {
    this.setBlock(x, y, z, B.AIR, false);
    this.lit.push({ id: this.nid++, x: x + 0.5, y, z: z + 0.5, t: 2.5, owner });
    this.snd('burn', x, y, z);
  }
  private ignite(x: number, y: number, z: number, owner: number) {
    const k = `${x},${y},${z}`;
    if (!this.fire.has(k)) this.fire.set(k, { x, y, z, t: 3 + Math.random() * 1.5, owner });
  }

  private explode(l: Lit) {
    this.snd('boom', l.x, l.y, l.z);
    this.out(-1, { t: 'boom', x: l.x, y: l.y, z: l.z });
    const R = 3.5;
    for (let x = Math.floor(l.x - R); x <= l.x + R; x++) for (let y = Math.floor(l.y - R); y <= l.y + R; y++) for (let z = Math.floor(l.z - R); z <= l.z + R; z++) {
      if (Math.hypot(x + 0.5 - l.x, y + 0.5 - l.y, z + 0.5 - l.z) > R) continue;
      const b = this.w.get(x, y, z);
      if (b === B.TNT) { this.lightTnt(x, y, z, l.owner); continue; }
      if (isBed(b)) { const o = this.players.get(l.owner); if (o && bedTeam(b) !== o.team) this.breakBed(o, bedTeam(b)); continue; }
      if (b !== B.AIR && b !== B.OBSIDIAN && this.w.isPlaced(x, y, z)) this.setBlock(x, y, z, B.AIR, false);
    }
    const by = this.players.get(l.owner) ?? null;
    for (const o of this.players.values()) {
      const d = Math.hypot(o.b.x - l.x, o.b.y + 0.9 - l.y, o.b.z - l.z);
      if (d > 5 || !this.playing(o)) continue;
      const dx = o.b.x - l.x, dz = o.b.z - l.z, m = Math.hypot(dx, dz) || 1;
      const f = 1 - d / 5;
      this.hurt(o, 9 * f + 1, by && by.team !== o.team ? by : null, { x: dx / m * 12 * f, y: 8 * f + 2, z: dz / m * 12 * f });
    }
  }

  // ---------- the clock ----------
  update(dt: number) {
    this.time += dt;
    if (this.phase === 'play') {
      this.spawners(dt);
      this.stepArrows(dt);
      this.stepFire(dt);
      for (const l of this.lit) { l.t -= dt; }
      const boom = this.lit.filter((l) => l.t <= 0);
      this.lit = this.lit.filter((l) => l.t > 0);
      boom.forEach((l) => this.explode(l));
      this.stepNight(dt);
    }
    for (const p of this.players.values()) {
      p.hitCd -= dt;
      if (this.phase === 'wait' && p.bot) continue;
      if (p.bot) this.stepBot(p, dt);
      if (this.phase === 'wait') {
        // fell off the waiting platform: back up you go
        if (p.b.y < GROUND + 10) { const at = this.w.lobbySpawn(p.slot); p.b = body(at.x, at.y, at.z); p.life++; this.out(p.slot, { t: 'tp', x: at.x, y: at.y, z: at.z, life: p.life }); }
        continue;
      }
      if (p.park) continue;
      if (p.out && !p.alive) { if (this.time >= p.parkAt) this.toPark(p); continue; }
      if (this.phase !== 'play') continue;
      if (!p.alive) {
        if (this.time >= p.respawnAt) this.spawn(p);
        continue;
      }
      if (p.b.y < VOID_Y) { this.die(p, 'void'); continue; }
      // pick up what's lying around
      for (const d of this.drops) {
        const own = this.owner[d.src] ?? -1;
        if (own >= 0 && own !== p.team) continue;
        if (d.n > 0 && Math.abs(d.x - p.b.x) < 1.4 && Math.abs(d.z - p.b.z) < 1.4 && d.y > p.b.y - 1 && d.y < p.b.y + 2.2) {
          p.res[d.k] += d.n; d.n = 0; p.dirty = true;
          this.out(p.slot, { t: 'snd', s: 'coin', x: 0, y: 0, z: 0 });
        }
      }
      // standing in fire hurts
      p.fireT -= dt;
      if (p.fireT <= 0) for (const f of this.fire.values()) {
        if (Math.abs(f.x + 0.5 - p.b.x) < 1 && Math.abs(f.z + 0.5 - p.b.z) < 1 && f.y >= Math.floor(p.b.y) - 1 && f.y <= p.b.y + 1.8) {
          p.fireT = 0.8;
          const by = this.players.get(f.owner);
          this.hurt(p, 1, by && by.team !== p.team ? by : null);
          break;
        }
      }
    }
    this.drops = this.drops.filter((d) => d.n > 0);
  }

  private spawners(dt: number) {
    const tm = this.timers;
    tm.iron += dt; tm.gold += dt; tm.diamond += dt; tm.emerald += dt;
    const drop = (k: Res, sp: { x: number; y: number; z: number }, src: number) => {
      let d = this.drops.find((x) => x.src === src && x.k === k);
      if (!d) { const off = k === 'gold' ? 0.4 : 0; d = { id: this.nid++, k, x: sp.x + off, y: sp.y + 0.2, z: sp.z + off, n: 0, src }; this.drops.push(d); }
      if (d.n < GROUND_CAP[k]) d.n++;
    };
    this.w.spawners.forEach((sp, i) => {
      if (sp.kind === 'iron') {
        if (!this.inGame[sp.team]) return;
        if (tm.iron >= SPAWN_EVERY.iron) drop('iron', sp, i);
        if (tm.gold >= SPAWN_EVERY.gold) drop('gold', sp, i);
      } else if (sp.kind === 'diamond' && tm.diamond >= SPAWN_EVERY.diamond) drop('diamond', sp, i);
      else if (sp.kind === 'emerald' && tm.emerald >= SPAWN_EVERY.emerald) drop('emerald', sp, i);
    });
    if (tm.iron >= SPAWN_EVERY.iron) tm.iron = 0;
    if (tm.gold >= SPAWN_EVERY.gold) tm.gold = 0;
    if (tm.diamond >= SPAWN_EVERY.diamond) tm.diamond = 0;
    if (tm.emerald >= SPAWN_EVERY.emerald) tm.emerald = 0;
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
          if (o.slot === a.owner || !this.playing(o) || (owner && o.team === owner.team)) continue;
          const t = rayBody(a.x, a.y, a.z, dx, dy, dz, o.b.x, o.b.y, o.b.z, 0.15);
          if (t >= 0 && t <= len) {
            const m = Math.hypot(a.vx, a.vz) || 1;
            // about one block of knockback
            this.hurt(o, a.dmg * (owner && (this.ups[owner.team] & UP_BIT.sharpness) ? 1.5 : 1), owner ?? null, { x: a.vx / m * 4, y: 3, z: a.vz / m * 4 }, { x: a.x, z: a.z });
            a.life = 0; break;
          }
        }
        if (a.life <= 0) break;
        for (const ph of this.phantoms) {
          if (ph.st === 'sleep' || ph.st === 'rest' || ph.rider >= 0 || (owner && ph.team === owner.team)) continue;
          if (Math.hypot(ph.x - nx, ph.y + 0.2 - ny, ph.z - nz) < 0.9) { if (owner) this.hurtPhantom(ph, a.dmg, owner); a.life = 0; break; }
        }
        if (a.life <= 0) break;
        if (this.w.solid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) { a.life = 0; break; }
        a.x = nx; a.y = ny; a.z = nz;
        if (a.y < VOID_Y) a.life = 0;
      }
      a.life -= dt;
    }
    this.arrows = this.arrows.filter((a) => a.life > 0);
  }

  private stepFire(dt: number) {
    for (const [k, f] of [...this.fire]) {
      f.t -= dt;
      if (f.t > 0) continue;
      this.fire.delete(k);
      const b = this.w.get(f.x, f.y, f.z);
      if (burns(b) && this.w.isPlaced(f.x, f.y, f.z)) {
        this.setBlock(f.x, f.y, f.z, B.AIR, false);
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const x = f.x + dx, y = f.y + dy, z = f.z + dz;
          if (burns(this.w.get(x, y, z)) && this.w.isPlaced(x, y, z) && Math.random() < 0.55) this.ignite(x, y, z, f.owner);
          if (this.w.get(x, y, z) === B.TNT) this.lightTnt(x, y, z, f.owner);
        }
      }
    }
  }

  // ---------- night and phantoms ----------
  private playT() { return this.phase === 'wait' ? 0 : this.time - this.startT; }
  isNight() { const t = this.playT(); return t >= DAY_LEN && t % DAY_LEN < NIGHT_LEN; }
  private nightNo() { return Math.floor(this.playT() / DAY_LEN); }
  private sky(): [number, number, number] {
    const t = this.playT(), m = t % DAY_LEN, night = this.isNight();
    // it gets dark a few seconds before night and light again a few seconds after
    let dark = 0;
    if (t >= DAY_LEN - 6) {
      const e = m < NIGHT_LEN + 6 ? m : m - DAY_LEN;
      dark = Math.max(0, Math.min(1, (e + 6) / 12, (NIGHT_LEN + 6 - e) / 12));
    }
    const left = night ? NIGHT_LEN - m : DAY_LEN - m;
    return [+dark.toFixed(2), Math.ceil(left), night ? 1 : 0];
  }
  private home(team: number) {
    const [a, b] = this.w.beds[team].cells;
    return { x: (a[0] + b[0]) / 2 + 0.5, y: a[1], z: (a[2] + b[2]) / 2 + 0.5 };
  }
  private newPhantom(x: number, y: number, z: number, team: number, st: PhSt, max: number): Phantom {
    const q: Phantom = { id: this.nid++, x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, team, st, hp: max, max, t: Math.random() * 3, target: -1, rider: -1, tameNight: -1, baby: 0, ang: Math.random() * 6.28, tx: 0, ty: 0, tz: 0 };
    this.phantoms.push(q);
    return q;
  }
  /** Fly toward a spot, turning smoothly. */
  private steer(q: Phantom, tx: number, ty: number, tz: number, speed: number, dt: number, turn = 3) {
    const dx = tx - q.x, dy = ty - q.y, dz = tz - q.z, d = Math.hypot(dx, dy, dz) || 1;
    const k = Math.min(1, turn * dt);
    q.vx += (dx / d * speed - q.vx) * k; q.vy += (dy / d * speed - q.vy) * k; q.vz += (dz / d * speed - q.vz) * k;
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    if (Math.hypot(q.vx, q.vz) > 0.3) q.yaw = Math.atan2(-q.vx, -q.vz);
    return d;
  }
  /** Someone a wild phantom may go for: in the battle, not riding, and not in their own shelter. */
  private prey(o: SimPlayer) { return this.playing(o) && o.ride < 0 && !this.w.inShelter(o.team, o.b.x, o.b.y, o.b.z); }

  private stepNight(dt: number) {
    const night = this.isNight();
    if (night && !this.wasNight) {
      // night falls: wild phantoms come down from the sky, and phantoms asleep on beds wake up tamed
      const n = Math.min(8, 2 + this.inGame.filter(Boolean).length);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        this.newPhantom(CX + Math.cos(a) * 45, H - 4, CZ + Math.sin(a) * 45, -1, 'fly', PH_HP.wild);
      }
      for (const q of this.phantoms) if (q.st === 'sleep' && this.nightNo() > q.tameNight) {
        q.st = 'guard'; q.hp = q.max;
        this.out(-1, { t: 'love', x: q.x, y: q.y, z: q.z });
        this.say(`❤️ ${TEAMS[q.team].name} team’s phantom woke up and is tamed! It guards their base now.`, q.team);
      }
      this.say('🌙 Night! Phantoms are swooping down from the sky. Get into your shelter!');
      this.out(-1, { t: 'snd', s: 'night', x: 0, y: 0, z: 0 });
    } else if (!night && this.wasNight) {
      this.say('☀️ Morning! The wild phantoms fly away.');
    }
    this.wasNight = night;
    // babies: two grown-up tamed phantoms make one after a day, then another every 6 days
    const t = this.playT();
    for (const team of TEAM_IDS) {
      const grown = this.phantoms.filter((q) => q.team === team && !q.baby && q.st !== 'sleep').length;
      if (grown < 2) { this.breed[team] = -1; continue; }
      if (this.breed[team] < 0) this.breed[team] = t + DAY_LEN;
      else if (t >= this.breed[team] && this.bedsUp[team]) {
        this.breed[team] = t + DAY_LEN * 6;
        const h = this.home(team);
        const q = this.newPhantom(h.x, h.y + 2, h.z, team, 'guard', PH_HP.baby);
        q.baby = DAY_LEN;
        this.out(-1, { t: 'love', x: h.x, y: h.y + 2, z: h.z });
        this.say(`🍼 ${TEAMS[team].name} team’s phantoms had a baby! It’s training to fight.`, team);
      }
    }
    for (const q of this.phantoms) {
      if (q.team < 0) this.stepWild(q, night, dt); else this.stepTame(q, dt);
    }
    this.phantoms = this.phantoms.filter((q) => q.hp > 0 && q.y < H + 6);
  }

  private stepWild(q: Phantom, night: boolean, dt: number) {
    if (q.st === 'ride') {
      const r = this.players.get(q.rider);
      if (!r || r.ride !== q.id) { q.rider = -1; q.st = night ? 'rise' : 'leave'; q.t = 2; return; }
      // flew it onto your own bed: it lands and falls asleep
      if (this.bedsUp[r.team]) {
        const h = this.home(r.team);
        if (Math.hypot(r.b.x - h.x, r.b.y - h.y, r.b.z - h.z) < 2.6) {
          this.dismount(r);
          q.team = r.team; q.st = 'sleep'; q.tameNight = this.nightNo(); q.max = q.hp = PH_HP.tame;
          q.x = h.x; q.y = h.y + 0.6; q.z = h.z; q.vx = q.vy = q.vz = 0;
          this.say(`💤 ${r.name} landed a phantom on ${TEAMS[r.team].name} team’s bed. It’s asleep, and next night it wakes up tamed!`, r.team);
          this.out(-1, { t: 'snd', s: 'love', x: h.x, y: h.y, z: h.z });
        }
      }
      return;
    }
    if (!night) q.st = 'leave';
    q.t -= dt;
    if (q.st === 'leave') { this.steer(q, q.x + q.vx, H + 10, q.z + q.vz, 9, dt, 1.5); return; }
    if (q.st === 'fly') {
      q.ang += dt * 0.35;
      const r = 26 + 10 * Math.sin(q.id + q.ang * 0.5);
      this.steer(q, CX + Math.cos(q.ang + q.id) * r, GROUND + 15 + Math.sin(q.ang * 2) * 3, CZ + Math.sin(q.ang + q.id) * r, 8, dt, 1.5);
      if (q.t <= 0) {
        q.t = 2 + Math.random() * 2.5;
        const near = [...this.players.values()].filter((o) => this.prey(o) && Math.hypot(o.b.x - q.x, o.b.z - q.z) < 45);
        if (near.length) { q.target = near[Math.floor(Math.random() * near.length)].slot; q.st = 'swoop'; q.t = 7; this.snd('screech', q.x, q.y, q.z); }
      }
    } else if (q.st === 'swoop') {
      const o = this.players.get(q.target);
      if (!o || !this.prey(o) || q.t <= 0) { q.st = 'rise'; q.t = 2.5; return; }
      const d = this.steer(q, o.b.x, o.b.y + 1.1, o.b.z, 12, dt, 2.6);
      if (d < 1.3) {
        const dx = o.b.x - q.x, dz = o.b.z - q.z, m = Math.hypot(dx, dz) || 1;
        this.hurt(o, 1, null, { x: dx / m * 3, y: 2.5, z: dz / m * 3 });
        q.st = 'rise'; q.t = 3 + Math.random() * 2;
      }
    } else if (q.st === 'rise') {
      this.steer(q, q.x + q.vx * 2, GROUND + 18, q.z + q.vz * 2, 9, dt, 1.2);
      if (q.t <= 0) { q.st = 'fly'; q.t = 1 + Math.random() * 3; }
    }
  }

  private stepTame(q: Phantom, dt: number) {
    const h = this.home(q.team);
    q.t -= dt;
    if (q.st === 'sleep') return;
    if (q.st === 'rest') {
      q.x = h.x; q.y = h.y + 0.6; q.z = h.z;
      if (q.t <= 0) { q.st = 'guard'; q.hp = q.max; this.say(`🦇 ${TEAMS[q.team].name} team’s phantom is rested and guarding again!`, q.team); }
      return;
    }
    if (q.baby > 0) {
      q.baby -= dt;
      if (q.baby <= 0) { q.baby = 0; q.max = PH_HP.tame; q.hp = q.max; this.say(`🦇 ${TEAMS[q.team].name} team’s baby phantom is all grown up and ready to fight!`, q.team); }
    }
    const intruder = (o: SimPlayer) => this.playing(o) && o.team !== q.team && Math.hypot(o.b.x - h.x, o.b.z - h.z) < 16 && Math.abs(o.b.y - h.y) < 12;
    if (q.st === 'guard') {
      q.ang += dt * (q.baby ? 1.1 : 0.8);
      const r = q.baby ? 3 : 5;
      this.steer(q, h.x + Math.cos(q.ang) * r, h.y + 8 + Math.sin(q.ang * 1.7), h.z + Math.sin(q.ang) * r, 6, dt, 2);
      if (q.t <= 0) {
        q.t = 0.8;
        if (q.baby) {
          // training: practise diving at the ground near the bed
          if (Math.random() < 0.15) { q.st = 'swoop'; q.target = -1; q.t = 4; q.tx = h.x + (Math.random() - 0.5) * 8; q.ty = h.y + 0.8; q.tz = h.z + (Math.random() - 0.5) * 8; }
        } else {
          const foes = [...this.players.values()].filter(intruder);
          if (foes.length) { q.target = foes[Math.floor(Math.random() * foes.length)].slot; q.st = 'swoop'; q.t = 6; this.snd('screech', q.x, q.y, q.z); }
        }
      }
    } else if (q.st === 'swoop') {
      if (q.target < 0) {
        if (this.steer(q, q.tx, q.ty, q.tz, 9, dt, 2.5) < 1 || q.t <= 0) { q.st = 'rise'; q.t = 1.5; }
        return;
      }
      const o = this.players.get(q.target);
      if (!o || !intruder(o) || q.t <= 0) { q.st = 'rise'; q.t = 1.5; return; }
      if (this.steer(q, o.b.x, o.b.y + 1.1, o.b.z, 12, dt, 2.8) < 1.3) {
        const dx = o.b.x - q.x, dz = o.b.z - q.z, m = Math.hypot(dx, dz) || 1;
        this.hurt(o, 2, null, { x: dx / m * 4, y: 3, z: dz / m * 4 });
        q.st = 'rise'; q.t = 2;
      }
    } else if (q.st === 'rise') {
      this.steer(q, h.x, h.y + 9, h.z, 8, dt, 1.5);
      if (q.t <= 0) { q.st = 'guard'; q.t = 1; }
    } else q.st = 'guard';
  }

  private hitPhantom(p: SimPlayer, q: Phantom) {
    if (p.hitCd > 0 || !this.playing(p) || q.team === p.team || q.rider >= 0 || q.st === 'sleep' || q.st === 'rest') return;
    if (Math.hypot(q.x - p.b.x, q.y - p.b.y - 1, q.z - p.b.z) > REACH + 2) return;
    p.hitCd = 0.38;
    this.hurtPhantom(q, this.weaponDmg(p), p);
  }
  private hurtPhantom(q: Phantom, dmg: number, by: SimPlayer) {
    q.hp -= dmg;
    const dx = q.x - by.b.x, dz = q.z - by.b.z, m = Math.hypot(dx, dz) || 1;
    q.vx += dx / m * 6; q.vz += dz / m * 6; q.vy += 3;
    this.snd('hit', q.x, q.y, q.z);
    if (q.st === 'swoop' || q.st === 'fly' || q.st === 'guard') { q.st = 'rise'; q.t = 2; }
    if (q.hp > 0) return;
    if (q.team < 0) { this.say(`🦇 ${by.name} beat a phantom!`, by.team); return; }
    if (this.bedsUp[q.team]) {
      q.hp = 1; q.st = 'rest'; q.t = 180;
      this.say(`💔 ${TEAMS[q.team].name} team’s phantom was hurt by ${by.name}. It’s resting in its bed and will be back in 3 minutes.`, q.team);
    } else this.say(`💔 ${by.name} beat ${TEAMS[q.team].name} team’s phantom!`, q.team);
  }

  private ride(p: SimPlayer, id: number) {
    if (id < 0) { if (p.ride >= 0) this.dismount(p); return; }
    const q = this.phantoms.find((x) => x.id === id);
    if (!q || !this.playing(p) || p.ride >= 0) return;
    if (q.team >= 0 || q.rider >= 0 || q.st === 'leave' || !this.isNight()) { this.err(p.slot, 'You can only jump on a wild phantom at night.'); return; }
    if (Math.hypot(q.x - p.b.x, q.y - p.b.y - 0.8, q.z - p.b.z) > 3.6) { this.err(p.slot, 'Get closer to the phantom first.'); return; }
    q.st = 'ride'; q.rider = p.slot; q.vx = q.vy = q.vz = 0;
    p.ride = q.id; p.dirty = true;
    this.say(`🦇 ${p.name} jumped on a phantom!`, p.team);
    this.snd('screech', q.x, q.y, q.z);
  }
  private dismount(p: SimPlayer) {
    const q = this.phantoms.find((x) => x.id === p.ride);
    p.ride = -1; p.dirty = true;
    if (q && q.st === 'ride') { q.rider = -1; q.st = this.isNight() ? 'rise' : 'leave'; q.t = 2; }
  }

  // ---------- bots ----------
  private enemies(p: SimPlayer) { return [...this.players.values()].filter((o) => o.team !== p.team && this.playing(o)); }

  private stepBot(p: SimPlayer, dt: number) {
    const ai = p.ai!;
    if (!this.playing(p)) return;
    // shop when at home
    const home = this.w.spawnPoint(p.team);
    const atHome = Math.hypot(p.b.x - home.x, p.b.z - home.z) < 9;
    if (atHome) {
      const has = (id: ItemId) => p.inv.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
      const sword = Math.max(0, ...p.inv.map((s) => s?.id === 'sword1' ? 1 : s?.id === 'sword2' ? 2 : s?.id === 'sword3' ? 3 : 0));
      const shop = this.sk.shop;
      if (shop >= 3 && sword < 3 && p.res.diamond >= 5) this.buy(p, 'sword3');
      else if (shop >= 4 && !p.armor && p.res.diamond >= 20) this.buy(p, 'armor');
      else if (shop >= 2 && sword < 2 && p.res.iron >= 12) this.buy(p, 'sword2');
      else if (sword < 1 && p.res.iron >= 5) this.buy(p, 'sword1');
      else if (has('wool') < 32 && p.res.iron >= 2) this.buy(p, 'wool');
      else if (this.sk.apples && has('apple') < 1 && p.res.gold >= 3) this.buy(p, 'apple');
      // hold the best sword
      const si = p.inv.findIndex((s) => s && /^sword/.test(s.id) && s.id === `sword${sword}`);
      if (si >= 0 && si < HOTBAR) p.held = si;
    }
    if (this.sk.apples && p.hp < 8 && p.inv.some((s) => s?.id === 'apple')) this.eat(p);

    ai.think -= dt;
    // who to fight: anyone close, or anyone near our bed
    const foes = this.enemies(p);
    // (but not someone it chased for a while and gave up on, so bots aren't always after you)
    let foe: SimPlayer | null = null, fd = this.sk.sight;
    for (const o of foes) {
      if ((ai.ignore.get(o.slot) ?? 0) > this.time) continue;
      const d = Math.hypot(o.b.x - p.b.x, o.b.z - p.b.z);
      if (d < fd && Math.abs(o.b.y - p.b.y) < 3.5) { fd = d; foe = o; }
    }
    let byBed = false;
    if (this.bedsUp[p.team]) {
      const bed = this.w.beds[p.team].cells[0];
      for (const o of foes) if (Math.hypot(o.b.x - bed[0], o.b.z - bed[2]) < 9) { foe = o; fd = Math.hypot(o.b.x - p.b.x, o.b.z - p.b.z); byBed = true; }
    }
    if (foe) {
      if (foe.slot === ai.chaseSlot) ai.chase += dt; else { ai.chaseSlot = foe.slot; ai.chase = 0; }
      if (ai.chase > this.sk.chase && !byBed) { ai.ignore.set(foe.slot, this.time + this.sk.rest); ai.chaseSlot = -1; foe = null; }
    } else ai.chaseSlot = -1;
    // swat at a phantom diving at it
    for (const q of this.phantoms) {
      if (q.team === p.team || q.rider >= 0 || q.st !== 'swoop' || q.target !== p.slot) continue;
      if (Math.hypot(q.x - p.b.x, q.y - p.b.y - 1, q.z - p.b.z) < 3 && p.hitCd <= 0 && Math.random() < 0.3) { this.hitPhantom(p, q); p.hitCd += this.sk.swing; }
    }
    // at night most bots go home to their shelter
    if (this.isNight() && this.sk.chase < 15 && ai.mode !== 'farm') { ai.mode = 'farm'; ai.until = this.time + NIGHT_LEN + 5; }

    // stand on the iron & gold spawner to collect
    const gen = this.w.spawners.find((x) => x.kind === 'iron' && x.team === p.team) ?? home;
    let tx = gen.x, tz = gen.z, want = 0.3;
    if (foe) {
      tx = foe.b.x; tz = foe.b.z; want = 2.2;
      if (fd < this.sk.reach && p.hitCd <= 0 && Math.random() < 0.6) { this.hit(p, foe); p.hitCd += this.sk.swing; }
    } else {
      if (ai.mode === 'farm') {
        if (!ai.until) ai.until = this.time + this.sk.farm + Math.random() * 20;
        if (this.time > ai.until && p.inv.some((s) => s?.id === 'wool' && s.n >= 16)) {
          // sometimes off to a diamond island first, sometimes straight to an enemy bed
          const gems = this.w.spawners.map((x, i) => x.kind === 'diamond' ? i : -1).filter((i) => i >= 0);
          if (Math.random() < 0.45 && gems.length) {
            const h = this.w.spawnPoint(p.team);
            gems.sort((a, b) => Math.hypot(this.w.spawners[a].x - h.x, this.w.spawners[a].z - h.z) - Math.hypot(this.w.spawners[b].x - h.x, this.w.spawners[b].z - h.z));
            ai.mode = 'gem'; ai.target = gems[Math.floor(Math.random() * 2)]; ai.until = this.time + 40;
          } else { ai.mode = 'go'; ai.target = -1; }
        }
      }
      if (ai.mode === 'gem') {
        const sp = this.w.spawners[ai.target];
        if (!sp || this.time > ai.until || !p.inv.some((s) => s?.id === 'wool')) { ai.mode = 'farm'; ai.until = this.time + this.sk.farm * 0.5; ai.target = -1; }
        else { tx = sp.x; tz = sp.z; want = 0.3; }
      }
      if (ai.mode === 'go') {
        // pick an enemy bed, or an enemy base if no beds are left
        if (ai.target < 0 || (!this.bedsUp[ai.target] && !foes.some((o) => o.team === ai.target))) {
          const beds = TEAM_IDS.filter((t) => t !== p.team && this.inGame[t] && this.bedsUp[t]);
          const bases = TEAM_IDS.filter((t) => t !== p.team && foes.some((o) => o.team === t));
          const pool = beds.length ? beds : bases;
          ai.target = pool.length ? pool[Math.floor(Math.random() * pool.length)] : -1;
        }
        if (ai.target < 0) { ai.mode = 'farm'; ai.until = this.time + 10; }
        else if (this.bedsUp[ai.target]) {
          const c = this.w.beds[ai.target].cells[0];
          tx = c[0] + 0.5; tz = c[2] + 0.5; want = 1.6;
          if (Math.hypot(tx - p.b.x, tz - p.b.z) < 2.6) {
            ai.brk += dt;
            if (ai.brk > breakTime(B.BED0, false) * this.sk.bed) { ai.brk = 0; this.breakBed(p, ai.target); ai.target = -1; }
          }
        } else {
          const sp = this.w.spawnPoint(ai.target); tx = sp.x; tz = sp.z; want = 1;
        }
        if (!p.inv.some((s) => s?.id === 'wool')) { ai.mode = 'farm'; ai.until = this.time + 25; }
      }
    }

    // walk there, bridging over gaps and climbing or breaking what's in the way
    let dx = tx - p.b.x, dz = tz - p.b.z;
    const dist = Math.hypot(dx, dz);
    let fwd = dist > want ? 1 : 0;
    if (ai.sideT > 0) { ai.sideT -= dt; const s = ai.side; [dx, dz] = [dx * 0.3 - dz * s, dz * 0.3 + dx * s]; }
    if (dist > 0.01) p.yaw = Math.atan2(-dx, -dz);
    const m = Math.hypot(dx, dz) || 1, ux = dx / m, uz = dz / m;
    let jump = false;
    if (fwd && p.b.ground) {
      const fy = Math.floor(p.b.y);
      const ax = Math.floor(p.b.x + ux * 0.75), az = Math.floor(p.b.z + uz * 0.75);
      // a gap ahead: put down wool
      if (!this.w.solid(ax, fy - 1, az) && !foe) {
        const wi = p.inv.findIndex((s) => s?.id === 'wool');
        if (wi >= 0 && !this.w.solid(ax, fy, az)) {
          let blocked = false;
          for (const o of this.players.values()) if (o !== p && o.alive && overlaps(ax, fy - 1, az, o.b.x, o.b.y, o.b.z)) blocked = true;
          if (!blocked) { this.setBlock(ax, fy - 1, az, wool(p.team), true); const s = p.inv[wi]!; s.n--; if (!s.n) p.inv[wi] = null; p.dirty = true; }
        }
      }
      // a block in the way
      if (this.w.solid(ax, fy, az)) {
        if (!this.w.solid(ax, fy + 1, az) && !this.w.solid(Math.floor(p.b.x), fy + 2, Math.floor(p.b.z))) jump = true;
        else {
          const cell = `${ax},${fy},${az}`;
          const blk = this.w.get(ax, fy, az), head = this.w.get(ax, fy + 1, az);
          const tgt = this.w.isPlaced(ax, fy, az) || isBed(blk) ? [ax, fy, az] : this.w.isPlaced(ax, fy + 1, az) || isBed(head) ? [ax, fy + 1, az] : null;
          if (tgt) {
            if (ai.brkCell !== cell) { ai.brkCell = cell; ai.brk = 0; }
            ai.brk += dt;
            const bt = this.w.get(tgt[0], tgt[1], tgt[2]);
            if (ai.brk > breakTime(bt, p.inv.some((s) => s?.id === 'axe')) * (isBed(bt) ? this.sk.bed : 1)) {
              ai.brk = 0;
              if (isBed(bt)) { if (bedTeam(bt) !== p.team) this.breakBed(p, bedTeam(bt)); }
              else { this.setBlock(tgt[0], tgt[1], tgt[2], B.AIR, false); this.snd('break', tgt[0], tgt[1], tgt[2]); }
            }
          } else if (ai.sideT <= 0) { ai.side = Math.random() < 0.5 ? -1 : 1; ai.sideT = 1.2; }
        }
      }
    }
    // stuck? try going around
    if (ai.think <= 0) {
      ai.think = 1;
      const moved = Math.hypot(p.b.x - ai.lastX, p.b.z - ai.lastZ);
      if (fwd && moved < 0.4) { ai.stuck++; if (ai.stuck > 1 && ai.sideT <= 0) { ai.side = Math.random() < 0.5 ? -1 : 1; ai.sideT = 1.5; jump = true; } }
      else ai.stuck = 0;
      ai.lastX = p.b.x; ai.lastZ = p.b.z;
    }
    if (foe && fd < 1.4) fwd = 0;
    step(this.w, p.b, dt, fwd, 0, p.yaw, jump, { guard: !foe || fd > 3 ? 'bot' : undefined, slow: this.sk.speed });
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
      ps.push([p.slot, p.team, +p.b.x.toFixed(2), +p.b.y.toFixed(2), +p.b.z.toFixed(2), +p.yaw.toFixed(2), +p.pitch.toFixed(2), it ? HELD_IDS.indexOf(it.id) : 0,
        (p.alive ? FLAG.alive : 0) | (p.armor ? FLAG.armor : 0) | (p.out ? FLAG.out : 0) | (p.bot ? FLAG.bot : 0) | (p.park ? FLAG.park : 0) | (p.shield ? FLAG.shield : 0) | (p.crouch ? FLAG.crouch : 0), Math.ceil(p.hp), p.leather]);
    }
    const fire: number[] = [];
    for (const f of this.fire.values()) fire.push(f.x, f.y, f.z);
    const tm = this.timers;
    return {
      t: 'S', phase: this.phase, time: Math.floor(this.time), dia: Math.ceil(SPAWN_EVERY.diamond - tm.diamond), em: Math.ceil(SPAWN_EVERY.emerald - tm.emerald),
      ps,
      drops: this.drops.map((d) => [d.id, RES.indexOf(d.k), d.x, d.y, d.z, d.n]),
      arrows: this.arrows.map((a) => [a.id, +a.x.toFixed(2), +a.y.toFixed(2), +a.z.toFixed(2), +a.vx.toFixed(1), +a.vz.toFixed(1)]),
      lit: this.lit.map((l) => [l.id, l.x, l.y, l.z, +l.t.toFixed(1)]),
      fire, beds: [...this.bedsUp], ups: [...this.ups], teams: [...this.inGame], owner: [...this.owner], chests: [...this.chestEmpty],
      score: [...this.players.values()].map((p) => [p.slot, p.kills, p.finals, p.beds, p.out ? 1 : 0]),
      winner: this.winner,
      sky: this.sky(),
      ph: this.phantoms.map((q) => [q.id, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), +q.yaw.toFixed(2), PH_ST.indexOf(q.st), q.team, Math.ceil(q.hp / q.max * 100), q.baby > 0 ? 1 : 0, q.rider]),
    };
  }

  meFor(p: SimPlayer): Me {
    return { t: 'me', inv: p.inv.map((s) => s && { ...s }), res: { ...p.res }, hp: p.hp, armor: p.armor, leather: p.leather, ride: p.ride, alive: p.alive, out: p.out, park: p.park, respawn: p.alive ? 0 : Math.max(0, Math.ceil(p.respawnAt - this.time)), team: p.team };
  }
}

export { PW, PH, dirOf, local };
