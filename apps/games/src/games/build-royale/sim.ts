// Build Royale's rules: a battle royale with building. Everyone starts on a surfboard, a huge wave throws
// them over one big island, they float down, find weapons, and the last one standing wins while a tsunami closes in.
// Walls, floors, ramps, cones and healing bases cost planks, which the pickaxe knocks out of trees, rocks and other things (builds.ts).
//
// Five slots hold weapons, throwables and healing. Guns have a magazine; reloading takes from one shared ammo pool
// counted in 📦 boxes, like Battle's. No DOM here: the host's game is the real one and friends get snapshots.
import { cleanCharacter, randomCharacter, type Character } from '../../hub/character';
import { BASE_HEAL, FULL, KIND, MATS_MAX, MATS_START, MAX_PIECES, REACH, TILE, WALL_H, aim, costOf, inBase, type Piece, type Spec } from './builds';
import { GLIDE_AT, FLING_UP, LOW, LOW_H, MODE, PLAYER_H, SKY_LOW, SKY_TOP, chute, fall, island, isLow, step, surfOff, surfer, type Body, type Surf, type World } from './world';

export const MAX_PLAYERS = 12;
export const SLOTS = 5;
/** The pickaxe is always with you, after the five slots. */
export const PICK_SLOT = SLOTS;
export const AMMO_BOX = 600, AMMO_MAX = 6 * AMMO_BOX, HP_MAX = 100, SHIELD_MAX = 100;
export const PLAYER_SPEED = 5.8;
/** The levels, picked in the lobby. In 9 vs 1 everyone teams up against one powerful player. */
export const LEVEL = { royale: 0, nine: 1, hunt: 2 } as const;
export type Level = 0 | 1 | 2;
export const LEVELS = [
  { name: 'Battle Royale', icon: '🏝️', about: 'Everyone for themselves. Last one standing wins!' },
  { name: '9 vs 1', icon: '👑', about: '9 people team up against 1 powerful player with 850 health and 5 weapons.' },
  { name: 'Hunt', icon: '🏹', about: 'A 5x bigger island and always 20 bots. Survive as long as you can, get the most knockouts, and make friends.' },
];
export const TEAM = { none: 0, nine: 1, boss: 2 } as const;
/** Hunt: this many bots at all times, each back this long after it's knocked out. */
export const HUNT_BOTS = 20, HUNT_BACK = 2;
/** In Hunt, friends are a team, numbered from here. */
const SQUAD = 10;
/** How far away you can ask someone to be friends, and how long they have to answer. */
export const FRIEND_FAR = 35, ASK_SECS = 9;
/** Reviving a fallen ally: how long you hold E, how close you stay, the health they come back with, and how long they can be saved. */
export const REVIVE_SECS = 4, REVIVE_REACH = 2.4, REVIVE_HP = 50, FALLEN_SECS = 60;
export const NINE = 9, BOSS_HP = 850;
/** The most health someone on this team can have. */
export const maxHp = (team: number) => (team === TEAM.boss ? BOSS_HP : HP_MAX);
/** A clogged gun stays clogged this long, and every shot from it hits whoever fires it, this much harder. */
export const CLOG_SECS = 5, BACKFIRE = 1.25;
/** Does the Clogger clog this? Anything that shoots, but not swords, bombs or healing. */
export const clogs = (wp: Weapon) => wp.kind === 'hit' || wp.kind === 'proj' || wp.kind === 'flame';

// ---------- weapons ----------
export type WKind = 'melee' | 'hit' | 'proj' | 'flame' | 'throw' | 'heal';
export interface Weapon {
  id: string; name: string; icon: string; kind: WKind;
  dmg: number; cd: number; range: number;
  /** Shots before reloading, seconds to reload, and shots from one ammo box. */
  mag: number; reload: number; perBox: number;
  spread: number; pellets: number; speed: number; splash: number; auto: boolean; head: number;
  /** Zoomed-in field of view. */
  zoom: number;
  /** How often it turns up. */
  luck: number;
  /** Most you can carry in one slot (throwables and healing). */
  stack: number;
  /** Healing: health and shield it gives. */
  hp: number; shield: number;
}
const w = (x: Partial<Weapon> & Pick<Weapon, 'id' | 'name' | 'icon' | 'kind'>): Weapon =>
  ({ dmg: 0, cd: 0.4, range: 0, mag: 0, reload: 0, perBox: 0, spread: 0, pellets: 1, speed: 0, splash: 0, auto: false, head: 1.5, zoom: 48, luck: 0, stack: 1, hp: 0, shield: 0, ...x });
export const WEAPONS: Weapon[] = [
  w({ id: 'fists', name: 'Fists', icon: '✊', kind: 'melee', dmg: 12, cd: 0.4, range: 1.9 }),
  w({ id: 'sword', name: 'Sword', icon: '🗡️', kind: 'melee', dmg: 36, cd: 0.45, range: 2.7, luck: 5 }),
  w({ id: 'hammer', name: 'Bonk Hammer', icon: '🔨', kind: 'melee', dmg: 62, cd: 0.9, range: 2.8, luck: 4 }),
  w({ id: 'pistol', name: 'Pistol', icon: '🔫', kind: 'hit', dmg: 19, cd: 0.2, range: 75, mag: 14, reload: 1.2, perBox: 45, spread: 0.014, luck: 10 }),
  w({ id: 'revolver', name: 'Thunder Revolver', icon: '🤠', kind: 'hit', dmg: 48, cd: 0.6, range: 95, mag: 6, reload: 1.7, perBox: 20, spread: 0.01, head: 1.8, luck: 5 }),
  w({ id: 'smg', name: 'Buzz Blaster', icon: '🐝', kind: 'hit', dmg: 11, cd: 0.075, range: 45, mag: 32, reload: 1.6, perBox: 80, spread: 0.034, auto: true, luck: 9 }),
  w({ id: 'rifle', name: 'Rumble Rifle', icon: '💨', kind: 'hit', dmg: 20, cd: 0.14, range: 120, mag: 28, reload: 2, perBox: 60, spread: 0.017, auto: true, zoom: 40, luck: 11 }),
  w({ id: 'triple', name: 'Triple Tapper', icon: '🎶', kind: 'hit', dmg: 18, cd: 0.45, range: 120, mag: 10, reload: 1.9, perBox: 22, spread: 0.009, pellets: 3, zoom: 38, luck: 7 }),
  w({ id: 'shotgun', name: 'Boom Shotgun', icon: '💥', kind: 'hit', dmg: 10, cd: 0.95, range: 24, mag: 5, reload: 2.2, perBox: 14, spread: 0.075, pellets: 9, head: 1.25, luck: 9 }),
  w({ id: 'autoshot', name: 'Quick Shotgun', icon: '🌶️', kind: 'hit', dmg: 7, cd: 0.38, range: 22, mag: 8, reload: 2.2, perBox: 22, spread: 0.095, pellets: 8, auto: true, head: 1.25, luck: 6 }),
  w({ id: 'scout', name: 'Scout Rifle', icon: '🔭', kind: 'hit', dmg: 42, cd: 0.42, range: 190, mag: 10, reload: 2.1, perBox: 24, spread: 0.004, zoom: 28, luck: 5 }),
  w({ id: 'sniper', name: 'Eagle Sniper', icon: '🎯', kind: 'hit', dmg: 95, cd: 1.5, range: 260, mag: 3, reload: 2.6, perBox: 10, head: 2, zoom: 16, luck: 4 }),
  w({ id: 'minigun', name: 'Mega Minigun', icon: '⚙️', kind: 'hit', dmg: 12, cd: 0.055, range: 80, mag: 120, reload: 4, perBox: 110, spread: 0.045, auto: true, luck: 3 }),
  w({ id: 'crossbow', name: 'Crossbow', icon: '🏹', kind: 'proj', dmg: 65, cd: 0.8, range: 110, mag: 4, reload: 1.8, perBox: 20, speed: 75, zoom: 34, luck: 5 }),
  w({ id: 'flame', name: 'Flamethrower', icon: '🔥', kind: 'flame', dmg: 6, cd: 0.08, range: 9, mag: 90, reload: 2.4, perBox: 130, auto: true, luck: 4 }),
  w({ id: 'laser', name: 'Laser Zapper', icon: '🔴', kind: 'hit', dmg: 15, cd: 0.11, range: 130, mag: 40, reload: 2.2, perBox: 80, auto: true, zoom: 36, luck: 4 }),
  w({ id: 'freeze', name: 'Freeze Ray', icon: '🧊', kind: 'hit', dmg: 9, cd: 0.1, range: 35, mag: 45, reload: 2, perBox: 90, spread: 0.01, auto: true, luck: 4 }),
  // does no damage, but whoever it hits is clogged (Tim's idea)
  w({ id: 'clogger', name: 'Clogger', icon: '🪠', kind: 'hit', dmg: 0, cd: 0.9, range: 60, mag: 3, reload: 2.2, perBox: 12, spread: 0.006, head: 1, luck: 5 }),
  w({ id: 'bouncer', name: 'Bounce Launcher', icon: '🎾', kind: 'proj', dmg: 72, cd: 0.7, range: 70, mag: 6, reload: 2.6, perBox: 8, speed: 27, splash: 4.4, luck: 3 }),
  w({ id: 'rocket', name: 'Rocket Launcher', icon: '🚀', kind: 'proj', dmg: 105, cd: 1.1, range: 160, mag: 1, reload: 2.5, perBox: 5, speed: 36, splash: 5, luck: 3 }),
  w({ id: 'bomb', name: 'Boom Bomb', icon: '💣', kind: 'throw', dmg: 85, cd: 0.8, range: 32, speed: 19, splash: 5, stack: 6, luck: 8 }),
  w({ id: 'juice', name: 'Shield Juice', icon: '🧃', kind: 'heal', cd: 2.2, stack: 4, shield: 50, luck: 13 }),
  w({ id: 'medkit', name: 'Med Kit', icon: '🩹', kind: 'heal', cd: 3, stack: 3, hp: 75, luck: 11 }),
  w({ id: 'pickaxe', name: 'Pickaxe', icon: '⛏️', kind: 'melee', dmg: 20, cd: 0.42, range: 2.6 }),
  // what you shoot from your cloud after you're knocked out
  w({ id: 'zap', name: 'Cloud Zapper', icon: '⚡', kind: 'hit', dmg: 1, cd: 0.1, range: 160, auto: true, head: 1, zoom: 30 }),
];
export const wid = (id: string) => WEAPONS.findIndex((x) => x.id === id);
const BOLT = wid('crossbow'), ROCKET = wid('rocket'), FREEZE = wid('freeze'), PICK = wid('pickaxe'), ZAP = wid('zap'), CLOG = wid('clogger'), FIST = 0;
/** What the powerful player starts with: a Clogger, and one of each of these. */
const BOSS_KIT = [['rifle', 'smg', 'laser', 'minigun'], ['shotgun', 'autoshot'], ['sniper', 'scout', 'revolver'], ['rocket', 'bouncer', 'flame']];

export const RARITY = [
  { name: 'Common', color: '#b8c0c8' }, { name: 'Uncommon', color: '#58cf54' }, { name: 'Rare', color: '#3f9dff' }, { name: 'Epic', color: '#b45cff' }, { name: 'Legendary', color: '#ffb02e' },
];
const ODDS = { ground: [46, 30, 16, 6, 2], chest: [12, 32, 32, 17, 7], drop: [0, 0, 0, 35, 65] };
/** Better rarity: more damage and quicker reloads. */
export const power = (r: number) => 1 + r * 0.07;
export const reloadTime = (wp: Weapon, r: number) => wp.reload * (1 - r * 0.07);
export const shotCost = (wp: Weapon) => (wp.perBox ? AMMO_BOX / wp.perBox : 0);
/** A gun's spare shots in the ammo you carry. */
export const spare = (wp: Weapon, ammo: number) => (wp.perBox ? Math.floor(ammo / shotCost(wp) + 1e-6) : 0);
const countOf = (wp: Weapon) => wp.id === 'bomb' ? 3 : wp.stack > 1 ? 1 : wp.mag;

export interface Item { w: number; r: number; n: number }
export const LOOT = { weapon: 0, ammo: 1 } as const;

// ---------- the tsunami ----------
/** LAND_SECS: about when everyone is on the ground, counted from the big wave. */
export const START_SECS = 9, OVER_SECS = 11, LAND_SECS = 24;
/** It hardly ever stops: a short rest, then a long slow push. */
const RINGS: [wait: number, shrink: number, r: number, dps: number][] = [[62, 68, 120, 1], [14, 56, 66, 2], [10, 46, 34, 4], [8, 36, 15, 7], [6, 38, 2, 10]];
/** Per ring: when it starts and stops shrinking, and the circle before and after (x, z, r each). */
export type Tsunami = number[];
export const STS = 8;
export function ringAt(s: Tsunami, t: number) {
  const n = s.length / STS;
  for (let i = 0; i < n; i++) {
    const o = i * STS, a = s[o], b = s[o + 1];
    if (t >= b && i < n - 1) continue;
    const k = Math.max(0, Math.min(1, (t - a) / (b - a)));
    const mix = (p: number) => s[o + 2 + p] + (s[o + 5 + p] - s[o + 2 + p]) * k;
    return { i, x: mix(0), z: mix(1), r: mix(2), nx: s[o + 5], nz: s[o + 6], nr: s[o + 7], closing: t >= a, left: Math.max(0, t < a ? a - t : b - t), done: t >= b };
  }
  return { i: 0, x: 0, z: 0, r: 999, nx: 0, nz: 0, nr: 999, closing: false, left: 0, done: false };
}
/** lobby: everyone waits together until the host starts (endAt 0) or the clock runs out. */
export type Phase = 'lobby' | 'start' | 'fight' | 'over';
export type Skill = 0 | 1 | 2;
export const SKILLS = ['Easy', 'Normal', 'Tough'];

// ---------- messages ----------
export type FxKind = 'boom' | 'hit' | 'shot' | 'open' | 'pick' | 'ko' | 'swing' | 'drop' | 'heal' | 'boing' | 'build' | 'break' | 'chip' | 'mats' | 'edit' | 'clog' | 'backfire' | 'friend' | 'revive';
export type ToHost =
  /** Something bought with O-coins for this round. */
  | { t: 'boost'; b: string }
  | { t: 'hi'; name: string; look?: Character }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; slot: number; m: number; low?: number }
  | { t: 'atk'; slot: number; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'reload'; slot: number }
  | { t: 'open' }
  /** Hunt: ask someone to be friends, or say yes or no to someone who asked. */
  | { t: 'friend'; id: number }
  | { t: 'answer'; id: number; yes: boolean }
  /** Start reviving a fallen ally, or stop (-1). */
  | { t: 'revive'; id: number }
  | { t: 'grab'; slot: number }
  | { t: 'swap'; a: number; b: number }
  | { t: 'drop'; slot: number }
  | ({ t: 'build' } & Spec)
  /** m: the squares to cut out, or for a ramp which way is up. */
  | { t: 'edit'; id: number; m: number };
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'state'; phase: Phase; endAt: number; round: number; tsunami: Tsunami; surf: Surf; alive: number; winner: string; aimbot: boolean; level: Level }
  /** Everyone: id, name, look, bot, team. */
  | { t: 'roster'; ps: [number, string, Character, number, number][] }
  /** Snapshot. ps: see PS. pr: kind, x, y, z, yaw, pitch (x100). */
  | { t: 's'; time: number; ps: number[]; pr: number[] }
  /** Loot: id, type, weapon, rarity, count, x, y, z (x100). all: replace everything. */
  | { t: 'loot'; all?: boolean; ls: number[]; gone: number[] }
  | { t: 'chests'; open: number[] }
  /** Your slots: weapon (-1 empty), rarity, count for each. */
  | { t: 'me'; slots: number[]; ammo: number; kills: number; mats: number; slot?: number }
  /** Built pieces: see BS. all: replace everything. */
  | { t: 'builds'; all?: boolean; bs: number[]; gone: number[] }
  /** off: how far along the wave you are, while surfing. */
  | { t: 'tp'; x: number; y: number; z: number; m: number; off?: number }
  /** Everyone who can still be revived: see FS. */
  | { t: 'fallen'; fs: number[] }
  /** An ally revived you, here. */
  | { t: 'back'; x: number; y: number; z: number; by: number }
  | { t: 'kb'; vx: number; vy: number; vz: number }
  | { t: 'slow'; s: number }
  | { t: 'fx'; k: FxKind; x: number; y: number; z: number; r?: number; a?: number[]; c?: number; by?: number; w?: number }
  | { t: 'msg'; text: string }
  /** Someone wants to be friends. */
  | { t: 'ask'; id: number }
  | { t: 'feed'; text: string }
  | { t: 'out'; place: number; by: string; byId: number; /** Hunt: how long you survived. */ secs?: number }
  /** team: the side that won, in 9 vs 1. */
  | { t: 'over'; winner: string; id: number; team: number };
/** Snapshot row: id, x, y, z, yaw, pitch (x100), hp, shield, weapon, rarity, swing, dead, mode, low (see LOW). */
export const PS = 14, PR = 6, LS = 8;
/** Fallen row: id, x, y, z (x100), until when they can be revived, who is reviving them (-1 nobody). */
export const FS = 6;
/** Piece row: id, kind, ix, iz, d, y (x100), cut-out squares, hp, owner. */
export const BS = 9;

// ---------- the host ----------
/** Does it rest on the ground, a roof or anything else of the island's? */
export function grounded(w: World, s: Spec) {
  const wall = s.k === KIND.wall;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    if (wall && (s.d ? i : j)) continue;
    const x = (s.ix + i / 4) * TILE, z = (s.iz + j / 4) * TILE;
    if (w.height(x, z) > s.y - 0.7) return true;
    for (const b of w.boxesAt(x, z)) if (b.y1 > s.y - 0.5 && b.y0 < s.y + (wall ? WALL_H : 0.3)) return true;
  }
  return false;
}

interface Bot { gx: number; gz: number; think: number; target: number; seenAt: number; strafe: number; strafeT: number; stuckT: number; lastX: number; lastZ: number; detour: number; detourT: number; err: number; chest: number; goal: number; goalT: number; skip: Set<number>; /** People it has asked to be friends. */ asked: Set<number>; /** Noticed that its gun is clogged. */ wary: boolean; lx: number; lz: number; /** Lets go of the parachute once the spot is this close (meters across for each meter up). */ drop: number }
export interface P {
  id: number; name: string; look: Character; bot: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number; slot: number; mode: number;
  hp: number; shield: number; dead: number; swing: number; cd: number;
  slots: (Item | null)[]; ammo: number; kills: number; slowT: number; mats: number; low: number;
  /** Meters along the big wave, while surfing. */
  off: number;
  /** Reloading or healing: when it finishes, and which slot. */
  busyAt: number; busySlot: number; busyKind: '' | 'reload' | 'heal' | 'revive'; /** Who they're reviving. */ helping: number;
  body: Body; ai: Bot | null; msgT: number; wallT: number;
  team: number;
  /** Until when their gun is clogged, and who did it. */
  clogT: number; clogBy: number;
  /** When they started (Hunt), and when they went out. */
  born: number; outAt: number;
  /** Where they fell, while an ally can still revive them. */
  fallen: { x: number; y: number; z: number; until: number; by: number } | null;
  /** Just revived: until then, news from their cloud is too old to believe. */
  backT: number;
}
interface Ask { from: number; to: number; until: number; /** When a bot answers. */ at: number }
/** On the same side? (Never, when it's everyone for themselves.) */
const mates = (a: P, b: P) => a.id !== b.id && a.team > 0 && a.team === b.team;
interface Loot { id: number; type: number; w: number; r: number; n: number; x: number; y: number; z: number; from: number; at: number; /** Dropped or popped out of a chest, not lying at a loot spot. */ loose?: boolean }
interface Proj { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner: number; dmg: number; splash: number; grav: number; w: number; done?: boolean }

const BOT_NAMES = ['Biscuit', 'Noodle', 'Captain Sock', 'Waffles', 'Pickle', 'Sir Hops', 'Bonkers', 'Mango', 'Turbo Tim', 'Gravy', 'Zippy', 'Dr. Moo', 'Pebble', 'Flapjack', 'Ninja Nan', 'Beans', 'Comet', 'Wobble', 'Tofu', 'Rascal', 'Muffin', 'Yeti Betty', 'Sprocket', 'Kiwi', 'Bandit', 'Peanut', 'Doodle', 'Crumbs', 'Olive', 'Tank Tina', 'Jellybean', 'Socks'];
const tall = (p: P) => (isLow(p.low) ? LOW_H : PLAYER_H);
const DEAD = { alive: 0, out: 1, watching: 2 } as const;
const rollRarity = (odds: number[]) => { let r = Math.random() * odds.reduce((a, b) => a + b, 0); for (let i = 0; i < odds.length; i++) { r -= odds[i]; if (r <= 0) return i; } return 0; };
const LUCK = WEAPONS.reduce((s, x) => s + x.luck, 0);
const GUNLUCK = WEAPONS.reduce((s, x) => s + (x.stack > 1 ? 0 : x.luck), 0);
function rollWeapon(gun = false) {
  let r = Math.random() * (gun ? GUNLUCK : LUCK);
  for (let i = 0; i < WEAPONS.length; i++) { if (gun && WEAPONS[i].stack > 1) continue; r -= WEAPONS[i].luck; if (r <= 0 && WEAPONS[i].luck) return i; }
  return wid('pistol');
}

export class Host {
  players = new Map<number, P>();
  world: World = island();
  fill = 24;
  skill: Skill = 1;
  /** The Aimbot mod: everyone's (but not the bots') shots find the closest person to their crosshair. */
  aimbot = false;
  phase: Phase = 'start';
  /** Hunt: who is waiting for an answer, who said no (until when), the next free team number, and when to tidy up and send a crate. */
  private asks: Ask[] = [];
  private noes = new Map<string, number>();
  private nextSquad = SQUAD;
  private tidyAt = 0;
  private crateAt = 0;
  private shutAt = new Map<number, number>();
  level: Level = LEVEL.royale;
  /** Rounds end back in the lobby. Off (in checks), the next one just starts. */
  private lobby = false;
  /** The host said to wait, so the lobby doesn't start by itself. */
  hold = false;
  round = 0;
  endAt = START_SECS;
  tsunami: Tsunami = [];
  surf: Surf = [0, 0, 0, 1, 0];
  winner = '';
  out: { to: number; m: ToFriend }[] = [];
  private startedWith = 0;
  private loot = new Map<number, Loot>();
  private newLoot: Loot[] = [];
  private goneLoot: number[] = [];
  private lootAll = false;
  private opened = new Set<number>();
  private projs: Proj[] = [];
  private drops: { x: number; y: number; z: number; at: number }[] = [];
  private stage = -1;
  private nextId = 0;
  private nextBot = 1000;
  private nextLoot = 1;
  private start = performance.now();
  private fallenDirty = false;
  private dirtyMe = new Set<number>();
  private stateDirty = true;
  private rosterDirty = false;
  private chestsDirty = true;
  private lastState = 0;
  private nextPiece = 1;
  private newPieces = new Set<number>();
  private gonePieces: number[] = [];
  private buildsAll = false;

  now() { return (performance.now() - this.start) / 1000; }
  private send(to: number, m: ToFriend) { if (to >= 1000) return; this.out.push({ to, m }); }
  setAimbot(on: boolean) { if (this.aimbot !== on) { this.aimbot = on; this.stateDirty = true; this.toast(on ? '🎯 Aimbot mod is on for everyone!' : '🎯 Aimbot mod is off'); } }
  toast(text: string) { this.send(-1, { t: 'msg', text }); }
  private fx(m: Omit<Extract<ToFriend, { t: 'fx' }>, 't'>) { this.send(-1, { t: 'fx', ...m }); }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  humansIn() { let n = 0; for (const p of this.players.values()) if (!p.bot && !p.dead) n++; return n; }
  alive() { let n = 0; for (const p of this.players.values()) if (!p.dead) n++; return n; }

  join(name: string, look?: unknown) {
    const id = this.nextId++;
    const p = this.makePlayer(id, name.slice(0, 14) || 'Islander', cleanCharacter(look), false);
    const bots = [...this.players.values()].filter((q) => q.bot && !q.dead);
    // someone is waiting now, so don't leave them there for ever
    if (this.phase === 'lobby') { if (id !== 0 && !this.endAt && !this.hold) this.endAt = this.now() + 30; }
    else if (this.level === LEVEL.hunt && this.phase === 'fight') this.skyIn(p, true);
    else if (this.phase !== 'over' && bots.length) {
      // take a bot's place, so nobody has to sit and wait for the next round
      const b = bots.find((q) => q.mode === MODE.surf) ?? bots[Math.floor(Math.random() * bots.length)];
      this.players.delete(b.id);
      Object.assign(p, { x: b.x, y: b.y, z: b.z, yaw: b.yaw, mode: b.mode, off: b.off, hp: b.hp, shield: b.shield, slots: b.slots, ammo: b.ammo, slot: 0, team: b.team, body: { ...b.body } });
      if (this.phase === 'fight' && b.mode === MODE.foot) { p.hp = maxHp(p.team); this.send(id, { t: 'msg', text: `You took over from ${b.name}!` }); }
    } else if (this.phase !== 'start') p.dead = DEAD.watching;
    this.players.set(id, p);
    this.send(id, { t: 'welcome', id });
    this.send(id, { t: 'tp', x: p.x, y: p.y, z: p.z, m: p.mode, off: p.off });
    this.rosterDirty = this.stateDirty = this.chestsDirty = this.lootAll = this.buildsAll = this.fallenDirty = true;
    this.dirtyMe.add(id);
    if (id !== 0) this.toast(`${p.name} joined`);
    return id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (!p.dead && this.phase === 'fight') this.spill(p);
    this.rosterDirty = this.stateDirty = this.fallenDirty = true;
    this.toast(`${p.name} left`);
  }

  private makePlayer(id: number, name: string, look: Character, bot: boolean): P {
    const err = [0.16, 0.11, 0.07][this.skill];
    return {
      id, name, look, bot, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, slot: 0, mode: MODE.surf, hp: HP_MAX, shield: 0, dead: DEAD.alive, swing: 0, cd: 0,
      slots: Array(SLOTS).fill(null), ammo: 0, kills: 0, slowT: 0, off: 0, busyAt: 0, busySlot: -1, busyKind: '', helping: -1, fallen: null, backT: 0, body: { x: 0, y: 0, z: 0, vy: 0, ground: false }, msgT: 0, wallT: 0, low: 0, team: TEAM.none, clogT: 0, clogBy: -1, born: this.now(), outAt: 0, mats: MATS_START,
      ai: bot ? { gx: 0, gz: 0, think: Math.random() * 0.3, target: -1, seenAt: 0, strafe: 1, strafeT: 0, stuckT: 0, lastX: 0, lastZ: 0, detour: 0, detourT: 0, err: err * (0.7 + Math.random() * 0.8), chest: -1, goal: 0, goalT: 0, skip: new Set(), asked: new Set(), wary: false, lx: 0, lz: 0, drop: 0.2 + Math.random() * 0.45 } : null,
    };
  }

  /** Everyone into the lobby. secs: starts by itself after that long; 0 waits for the host. */
  openLobby(secs = 0) {
    this.lobby = true;
    this.phase = 'lobby';
    this.hold = false;
    this.endAt = secs ? this.now() + secs : 0;
    this.winner = '';
    this.projs = []; this.drops = []; this.opened.clear(); this.loot.clear(); this.newLoot = []; this.goneLoot = [];
    this.world.builds.clear(); this.newPieces.clear(); this.gonePieces = [];
    this.world = island();
    for (const p of [...this.players.values()]) {
      if (p.bot) this.players.delete(p.id);
      else { Object.assign(p, this.makePlayer(p.id, p.name, p.look, false)); this.dirtyMe.add(p.id); }
    }
    this.rosterDirty = this.stateDirty = this.chestsDirty = this.lootAll = this.buildsAll = this.fallenDirty = true;
  }
  /** Stops the lobby's clock, or starts it again. */
  setHold(on: boolean) { if (this.phase !== 'lobby') return; this.hold = on; this.endAt = on ? 0 : this.now() + 20; this.stateDirty = true; }
  setLevel(l: Level) { this.level = l; if (this.phase === 'lobby' && this.endAt) this.endAt = Math.max(this.endAt, this.now() + 10); this.stateDirty = true; }

  /** 9 vs 1: picks the powerful player at random, a real one if there is any, and hands them their weapons. */
  private pickBoss() {
    const all = [...this.players.values()], people = all.filter((p) => !p.bot), from = people.length ? people : all;
    const boss = from[Math.floor(Math.random() * from.length)];
    for (const p of all) p.team = p === boss ? TEAM.boss : TEAM.nine;
    boss.hp = BOSS_HP;
    boss.slots = [...BOSS_KIT.map((l) => this.one(l[Math.floor(Math.random() * l.length)], 3)), this.one('clogger', 3)];
    boss.ammo = AMMO_MAX;
  }

  /** Everyone back on a surfboard with empty hands; new loot, a new side of the island and a new tsunami. */
  newRound() {
    const t0 = this.now() + START_SECS;
    this.round++;
    this.phase = 'start';
    this.endAt = t0;
    this.winner = '';
    this.projs = []; this.drops = []; this.opened.clear(); this.loot.clear(); this.newLoot = []; this.goneLoot = [];
    this.world.builds.clear(); this.newPieces.clear(); this.gonePieces = []; this.buildsAll = true;
    this.stage = -1;
    const hunt = this.level === LEVEL.hunt, edge = (this.world = island(hunt)).edge;
    this.world.builds.clear();
    this.asks = []; this.noes.clear(); this.shutAt.clear(); this.nextSquad = SQUAD; this.tidyAt = t0 + 10; this.crateAt = t0 + 60;
    // the wave comes in from any side, heading for somewhere near the middle
    const a = Math.random() * Math.PI * 2, aim = a + (Math.random() - 0.5) * 0.3, L = edge + 14;
    this.surf = [-Math.sin(a) * L, -Math.cos(a) * L, Math.sin(aim), Math.cos(aim), t0];
    // each circle sits inside the one before it, on dry land
    this.tsunami = [];
    let t = t0, x = 0, z = 0, r = edge + 16;
    if (!hunt) for (const [wait, shrink, nr] of RINGS) { // no tsunami in Hunt
      let nx = x, nz = z;
      for (let k = 0; k < 60; k++) {
        const b = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Math.max(0, Math.min(r - nr, 130));
        nx = x + Math.cos(b) * d; nz = z + Math.sin(b) * d;
        if (Math.hypot(nx, nz) < 150 && this.world.height(nx, nz) > 1) break;
        nx = x; nz = z;
      }
      this.tsunami.push(t + wait, t + wait + shrink, x, z, r, nx, nz, nr);
      t += wait + shrink; x = nx; z = nz; r = nr;
    }
    for (const s of this.world.spots) if (Math.random() >= 0.08) this.stock(s);
    const humans = [...this.players.values()].filter((p) => !p.bot);
    this.players.clear();
    for (const p of humans) {
      Object.assign(p, this.makePlayer(p.id, p.name, p.look, false));
      this.players.set(p.id, p);
      this.dirtyMe.add(p.id);
    }
    // in 9 vs 1 there are always (at least) 9 on the team
    const nine = this.level === LEVEL.nine, bots = hunt ? HUNT_BOTS : Math.max((nine ? NINE + 1 : this.fill) - humans.length, humans.length < 2 ? 1 : 0);
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    for (let i = 0; i < bots; i++) {
      const b = this.makePlayer(this.nextBot++, names[i % names.length], randomCharacter(), true);
      this.players.set(b.id, b);
    }
    if (nine) this.pickBoss();
    this.startedWith = this.players.size;
    // spread out along the wave, in any order
    const line = [...this.players.values()].sort(() => Math.random() - 0.5);
    line.forEach((p, i) => {
      p.off = (i - (line.length - 1) / 2) * Math.min(5, 132 / line.length);
      this.ride(p, this.now());
      p.yaw = surfer(this.surf, 0, 0).yaw;
      if (p.ai) this.planLanding(p);
      this.send(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z, m: MODE.surf, off: p.off });
    });
    this.rosterDirty = this.stateDirty = this.lootAll = this.chestsDirty = this.fallenDirty = true;
  }

  /** Puts a surfer on the wave. */
  private ride(p: P, t: number) {
    const s = surfer(this.surf, p.off, t);
    p.x = p.body.x = s.x; p.y = p.body.y = s.y; p.z = p.body.z = s.z;
  }

  /** A bot picks somewhere to land that it can float to. */
  private planLanding(p: P) {
    const ai = p.ai!, up = surfer(this.surf, p.off, this.surf[4]), x0 = up.x + this.surf[2] * 72, z0 = up.z + this.surf[3] * 72;
    for (let k = 0; k < 40; k++) {
      const list = Math.random() < 0.5 ? this.world.chests : this.world.spots;
      const [x, , z] = list[Math.floor(Math.random() * list.length)];
      ai.lx = x + (Math.random() - 0.5) * 6; ai.lz = z + (Math.random() - 0.5) * 6;
      if (Math.hypot(x - x0, z - z0) < 250) break;
    }
  }

  // ---------- Hunt ----------
  /** Drops someone in by parachute: somewhere on the island, or not far from a person who is hunting. */
  private skyIn(p: P, near: boolean) {
    const wd = this.world, people = [...this.players.values()].filter((q) => !q.bot && !q.dead && q !== p && q.mode === MODE.foot), by = near && people.length ? people[Math.floor(Math.random() * people.length)] : null;
    let to = wd.spots[0];
    for (let k = 0; k < 80; k++) {
      const list = Math.random() < 0.5 ? wd.chests : wd.spots;
      to = list[Math.floor(Math.random() * list.length)];
      // never on top of anyone, but close enough to meet
      const d = Math.min(Infinity, ...people.map((q) => Math.hypot(to[0] - q.x, to[2] - q.z)));
      if (d > 55 && (!by || Math.hypot(to[0] - by.x, to[2] - by.z) < 190)) break;
    }
    const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 40, m = Math.hypot(to[0], to[2]), k = m > wd.edge - 80 ? (wd.edge - 80) / m : 1;
    const x = to[0] * k + Math.cos(a) * d, z = to[2] * k + Math.sin(a) * d, y = wd.floorAt(x, z, 60) + 50 + Math.random() * 25;
    p.x = x; p.y = y; p.z = z; p.mode = MODE.glide;
    p.body = { x, y, z, vy: -5, ground: false };
    if (p.ai) { p.ai.lx = to[0]; p.ai.lz = to[2]; }
  }

  /** Keeps 20 bots on the island, answers for the ones who were asked to be friends, and ends the hunt when nobody is left. */
  private huntTick(t: number) {
    const all = [...this.players.values()];
    let bots = 0;
    for (const p of all) if (p.bot) { if (!p.dead) bots++; else if (t > p.outAt + HUNT_BACK && !p.fallen) { this.players.delete(p.id); this.rosterDirty = true; } }
    const waiting = all.filter((p) => p.bot && p.dead && this.players.has(p.id)).length;
    for (let n = bots + waiting; n < HUNT_BOTS; n++) {
      const used = new Set([...this.players.values()].map((p) => p.name)), names = BOT_NAMES.filter((x) => !used.has(x));
      const b = this.makePlayer(this.nextBot++, names[Math.floor(Math.random() * names.length)] ?? 'Hunter', randomCharacter(), true);
      this.skyIn(b, Math.random() < 0.7);
      // it's late to go looking for a weapon, so they bring one
      b.slots[0] = this.roll(ODDS.ground, true); b.ammo = AMMO_BOX;
      this.players.set(b.id, b);
      this.rosterDirty = this.stateDirty = true;
    }
    for (const a of [...this.asks]) {
      const from = this.players.get(a.from), to = this.players.get(a.to);
      if (!from || !to || from.dead || to.dead || mates(from, to)) this.asks = this.asks.filter((q) => q !== a);
      else if (to.bot && t >= a.at) {
        const squad = from.team ? all.filter((q) => q.bot && !q.dead && q.team === from.team).length : 0;
        this.reply(a, Math.random() < [0.8, 0.6, 0.4][this.skill] * 0.75 ** squad * (to.ai!.target === from.id ? 0.5 : 1));
      } else if (t > a.until) this.reply(a, false);
    }
    if (t > this.tidyAt) { this.tidyAt = t + 3; this.tidy(t); }
    const people = all.filter((p) => !p.bot && !p.dead && p.mode === MODE.foot);
    if (t > this.crateAt && people.length) { this.crateAt = t + 80; const p = people[Math.floor(Math.random() * people.length)]; this.sendDrop(p.x, p.z, 110, t); }
    if (this.humans() && !this.humansIn() && !all.some((p) => !p.bot && p.fallen)) { // a friend could still save them
      // whoever got the most knockouts, or else lasted the longest
      const best = all.filter((p) => !p.bot).sort((a, b) => b.kills - a.kills || (b.outAt - b.born) - (a.outAt - a.born))[0];
      this.phase = 'over'; this.endAt = t + OVER_SECS; this.winner = best?.name ?? '';
      this.send(-1, { t: 'over', winner: this.winner, id: best?.id ?? -1, team: TEAM.none });
      this.stateDirty = true;
    }
  }

  /** A hunt can go on for a long time: loot and chests come back where nobody is, and old mess goes away. */
  private tidy(t: number) {
    const away = (x: number, z: number, d: number) => { for (const p of this.players.values()) if (!p.bot && !p.dead && Math.hypot(p.x - x, p.z - z) < d) return false; return true; };
    for (const l of [...this.loot.values()]) if (l.loose && t - l.at > 150 && away(l.x, l.z, 30)) this.take(l);
    for (let i = 0; i < 6; i++) {
      const s = this.world.spots[Math.floor(Math.random() * this.world.spots.length)];
      if (!away(s[0], s[2], 45)) continue;
      let free = true;
      for (const l of this.loot.values()) if (Math.abs(l.x - s[0]) < 1 && Math.abs(l.z - s[2]) < 1) { free = false; break; }
      if (free) this.stock(s);
    }
    for (const [i, at] of this.shutAt) if (t > at && away(this.world.chests[i][0], this.world.chests[i][2], 45)) { this.shutAt.delete(i); this.opened.delete(i); this.chestsDirty = true; }
    const b = this.world.builds;
    if (b.all.size > 500) { for (const q of [...b.all.values()].sort((x, y) => x.id - y.id).slice(0, 60)) this.smash(q, true); for (const l of b.loose()) this.smash(l, true); }
  }

  /** Someone asks to be friends. */
  private askFriend(p: P, id: number) {
    const q = this.players.get(id), t = this.now();
    if (!q || q === p || this.level !== LEVEL.hunt || this.phase !== 'fight' || p.dead || q.dead || mates(p, q) || p.mode !== MODE.foot || q.mode !== MODE.foot || Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > FRIEND_FAR + 5) return;
    const back = this.asks.find((a) => a.from === q.id && a.to === p.id);
    if (back) { this.reply(back, true); return; } // they asked first
    if (this.asks.some((a) => a.from === p.id && a.to === q.id)) return;
    if ((this.noes.get(`${p.id},${q.id}`) ?? 0) > t) { this.send(p.id, { t: 'msg', text: `${q.name} already said NO. Try again later` }); return; }
    this.asks.push({ from: p.id, to: q.id, until: t + ASK_SECS, at: t + 0.7 + Math.random() * 0.8 });
    this.send(q.id, { t: 'ask', id: p.id });
    this.send(p.id, { t: 'msg', text: `🤝 You asked ${q.name} to be friends…` });
  }

  private reply(a: Ask, yes: boolean) {
    this.asks = this.asks.filter((q) => q !== a);
    const from = this.players.get(a.from), to = this.players.get(a.to);
    if (!from || !to || from.dead || to.dead) return;
    this.fx({ k: 'friend', x: to.x, y: to.y + 1.2, z: to.z, c: to.id, by: from.id, r: yes ? 1 : 0 });
    if (!yes) { this.noes.set(`${from.id},${to.id}`, this.now() + 30); return; }
    // friends of friends are friends too
    const team = from.team || to.team || this.nextSquad++, old = [from.team, to.team].filter((n) => n && n !== team);
    from.team = to.team = team;
    for (const p of this.players.values()) if (old.includes(p.team)) p.team = team;
    for (const p of this.players.values()) if (p.ai && p.team === team) { const q = this.players.get(p.ai.target); if (q && mates(p, q)) p.ai.target = -1; p.ai.think = 0; }
    this.rosterDirty = true;
  }

  // ---------- loot ----------
  /** Puts something at a loot spot. */
  private stock([x, y, z]: [number, number, number]) {
    if (Math.random() < 0.72) this.addWeapon(rollWeapon(), rollRarity(ODDS.ground), x, y, z);
    else this.addLoot(LOOT.ammo, 0, 0, 1, x, y, z);
  }
  private addLoot(type: number, wi: number, r: number, n: number, x: number, y: number, z: number, from = -1) {
    const l: Loot = { id: this.nextLoot++, type, w: wi, r, n, x, y, z, from, at: this.now() };
    this.loot.set(l.id, l);
    this.newLoot.push(l);
    return l;
  }
  private addWeapon(wi: number, r: number, x: number, y: number, z: number) {
    const wp = WEAPONS[wi];
    return this.addLoot(LOOT.weapon, wi, wp.stack > 1 ? (wp.id === 'juice' ? 2 : wp.id === 'medkit' ? 1 : 1) : r, countOf(wp), x, y, z);
  }
  private take(l: Loot) { this.loot.delete(l.id); this.goneLoot.push(l.id); }

  /** Puts things in a ring round a spot, each on whatever is under it. */
  private pop(items: (Item | 'ammo')[], x: number, y: number, z: number, a0: number, spread: number, from = -1) {
    items.forEach((it, i) => {
      const a = a0 + (i - (items.length - 1) / 2) * spread, d = items.length > 1 ? 1.35 : 1.1;
      let lx = x + Math.sin(a) * d, lz = z + Math.cos(a) * d;
      if (this.world.blocked(lx, lz, y, 0.2)) { lx = x + Math.sin(a0) * 0.8; lz = z + Math.cos(a0) * 0.8; if (this.world.blocked(lx, lz, y, 0.2)) { lx = x; lz = z; } }
      const ly = Math.max(-0.2, this.world.floorAt(lx, lz, y + 0.5));
      (it === 'ammo' ? this.addLoot(LOOT.ammo, 0, 0, 1, lx, ly, lz, from) : this.addLoot(LOOT.weapon, it.w, it.r, it.n, lx, ly, lz, from)).loose = true;
    });
  }
  private roll(odds: number[], gun = false): Item { const wi = rollWeapon(gun), wp = WEAPONS[wi]; return { w: wi, r: wp.id === 'juice' ? 2 : wp.stack > 1 ? 1 : rollRarity(odds), n: countOf(wp) }; }
  private one(id: string, r = 1, n?: number): Item { const wi = wid(id); return { w: wi, r, n: n ?? countOf(WEAPONS[wi]) }; }

  openChest(p: P) {
    if (p.dead || this.phase !== 'fight' || p.mode !== MODE.foot) return;
    let best = -1, bd = 2.5;
    this.world.chests.forEach(([x, y, z], i) => {
      if (this.opened.has(i)) return;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd && Math.abs(y - p.y) < 1.7) { bd = d; best = i; }
    });
    if (best < 0) return;
    this.opened.add(best);
    if (this.level === LEVEL.hunt) this.shutAt.set(best, this.now() + 120);
    this.chestsDirty = true;
    const [x, y, z] = this.world.chests[best];
    const items: (Item | 'ammo')[] = [this.roll(ODDS.chest, true), 'ammo'];
    items.push(Math.random() < 0.6 ? this.one('juice', 2) : this.one('medkit'));
    if (Math.random() < 0.3) items.push(this.one('bomb'));
    this.pop(items, x, y, z, Math.atan2(p.x - x, p.z - z), 0.75);
    this.gainMats(p, 30);
    this.fx({ k: 'open', x, y, z, c: best });
  }

  /** Puts an item in your slots: on top of the same thing, else in the first empty slot. */
  private stow(p: P, l: Loot): boolean {
    const wp = WEAPONS[l.w];
    if (wp.stack > 1) {
      const have = p.slots.find((s) => s?.w === l.w);
      if (have) { if (have.n >= wp.stack) return false; have.n = Math.min(wp.stack, have.n + l.n); return true; }
    } else if (p.slots.some((s) => s?.w === l.w && s.r >= l.r)) return false;
    const same = wp.stack > 1 ? -1 : p.slots.findIndex((s) => s?.w === l.w);
    const i = same >= 0 ? same : p.slots.indexOf(null);
    if (i < 0) return false;
    const first = p.slots.every((s) => !s);
    p.slots[i] = { w: l.w, r: l.r, n: l.n };
    if (first && !p.bot) this.send(p.id, { t: 'me', slots: this.flat(p), ammo: p.ammo, kills: p.kills, mats: p.mats, slot: i });
    return true;
  }

  private autoPick(p: P, t: number) {
    for (const l of this.loot.values()) {
      // you just dropped it: it stays there until you've walked away from it (E still takes it)
      if (l.from === p.id) { if (t - l.at > 3 && Math.hypot(l.x - p.x, l.z - p.z) > 2.5) l.from = -1; continue; }
      if (Math.abs(l.x - p.x) > 1.3 || Math.abs(l.z - p.z) > 1.3 || Math.abs(l.y - p.y) > 1.5 || Math.hypot(l.x - p.x, l.z - p.z) > 1.3) continue;
      if (l.type === LOOT.ammo) {
        if (p.ammo >= AMMO_MAX) continue;
        p.ammo = Math.min(AMMO_MAX, p.ammo + AMMO_BOX);
      } else if (!this.stow(p, l)) continue;
      this.take(l);
      this.dirtyMe.add(p.id);
      this.fx({ k: 'pick', x: l.x, y: l.y, z: l.z, c: p.id });
    }
  }

  /** E with full hands: swap what you're holding for the thing at your feet. */
  grab(p: P, slot: number) {
    if (p.dead || this.phase !== 'fight') return;
    let best: Loot | null = null, bd = 2.2;
    for (const l of this.loot.values()) {
      if (l.type !== LOOT.weapon) continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d < bd && Math.abs(l.y - p.y) < 1.6) { bd = d; best = l; }
    }
    if (!best) return;
    if (!this.stow(p, best)) {
      const old = p.slots[slot];
      p.slots[slot] = { w: best.w, r: best.r, n: best.n };
      if (old) this.addLoot(LOOT.weapon, old.w, old.r, old.n, best.x, best.y, best.z, p.id);
    }
    this.take(best);
    p.busyKind = '';
    this.dirtyMe.add(p.id);
    this.fx({ k: 'pick', x: best.x, y: best.y, z: best.z, c: p.id });
  }

  /** Everything someone had falls on the ground. */
  private spill(p: P) {
    const items: (Item | 'ammo')[] = p.slots.filter((s): s is Item => !!s);
    for (let a = p.ammo; a >= AMMO_BOX * 0.4 && items.length < 9; a -= AMMO_BOX) items.push('ammo');
    this.pop(items, p.x, p.y, p.z, Math.random() * 6, (Math.PI * 2) / Math.max(1, items.length));
    p.slots = Array(SLOTS).fill(null); p.ammo = 0;
  }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    const sl = (n: number) => Math.max(0, Math.min(SLOTS - 1, Math.floor(n) || 0));
    const any = (n: number) => (Math.floor(n) === PICK_SLOT ? PICK_SLOT : sl(n));
    switch (m.t) {
      case 'p':
        if (p.dead) {
          // out, but flying around on a cloud
          if (![m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) return;
          p.x = m.x; p.y = Math.min(SKY_TOP, m.y); p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch;
          return;
        }
        p.yaw = m.yaw; p.pitch = m.pitch;
        this.setSlot(p, any(m.slot));
        if (!Number.isFinite(m.x + m.y + m.z) || (this.now() < p.backT && Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) > 4)) return;
        // on the wave you can only slide along it
        if (this.phase === 'start') { p.off = surfOff(this.surf, m.x, m.z); return; }
        p.x = m.x; p.y = m.y; p.z = m.z; p.mode = m.m; p.low = m.low === LOW.crouch || m.low === LOW.slide || m.low === LOW.climb ? m.low : LOW.stand;
        break;
      case 'atk': {
        if (p.dead) { this.zap(p, m.ox, m.oy, m.oz, m.dx, m.dy, m.dz); return; }
        this.setSlot(p, any(m.slot));
        const l = Math.hypot(m.dx, m.dy, m.dz) || 1;
        this.attack(p, m.ox, m.oy, m.oz, m.dx / l, m.dy / l, m.dz / l);
        break;
      }
      case 'build': this.build(p, { k: m.k, ix: m.ix, iz: m.iz, d: m.d, y: m.y }); break;
      case 'edit': this.edit(p, m.id, m.m); break;
      case 'reload': this.setSlot(p, any(m.slot)); this.reload(p); break;
      case 'open': this.openChest(p); break;
      case 'friend': this.askFriend(p, m.id); break;
      case 'answer': { const a = this.asks.find((q) => q.from === m.id && q.to === p.id); if (a) this.reply(a, !!m.yes); break; }
      case 'revive': this.revive(p, m.id); break;
      case 'grab': this.grab(p, sl(m.slot)); break;
      case 'swap': { const a = sl(m.a), b = sl(m.b); [p.slots[a], p.slots[b]] = [p.slots[b], p.slots[a]]; p.busyKind = ''; this.dirtyMe.add(id); break; }
      case 'boost':
        if (p.dead || this.phase !== 'start') return;
        if (m.b === 'shield') p.shield = Math.max(p.shield, SHIELD_MAX / 2);
        else if (m.b === 'mats') p.mats = Math.min(MATS_MAX, p.mats + 200);
        else if (m.b === 'heal') {
          for (const id of ['medkit', 'juice']) { const i = p.slots.indexOf(null); if (i >= 0) p.slots[i] = this.one(id, 1, 2); }
        }
        else {
          const i = p.slots.indexOf(null);
          if (i >= 0) p.slots[i] = this.one('pistol');
          p.ammo = Math.min(AMMO_MAX, p.ammo + AMMO_BOX * 2);
        }
        this.dirtyMe.add(p.id);
        break;
      case 'drop': {
        const s = sl(m.slot), it = p.slots[s];
        if (p.dead || this.phase !== 'fight' || p.mode !== MODE.foot || !it) return;
        p.slots[s] = null;
        p.busyKind = '';
        this.pop([it], p.x, p.y, p.z, p.yaw, 0, p.id);
        this.dirtyMe.add(id);
      }
    }
  }

  private setSlot(p: P, s: number) { if (p.slot !== s) { p.slot = s; p.busyKind = ''; } }

  // ---------- reviving ----------
  /** Can p revive q from where they are? (A bit further for people, whose screens are ahead of the host.) */
  private canRevive(p: P, q: P | undefined) {
    const f = q?.fallen;
    return !!q && !!f && !p.dead && p.mode === MODE.foot && this.phase === 'fight' && mates(p, q) && Math.hypot(f.x - p.x, f.z - p.z) < REVIVE_REACH + (p.bot ? 0 : 0.8) && Math.abs(f.y - p.y) < 2;
  }
  /** Starts reviving someone, or stops (-1). */
  revive(p: P, id: number) {
    if (id < 0) { if (p.busyKind === 'revive') p.busyKind = ''; return; }
    if ((p.busyKind === 'revive' && p.helping === id) || !this.canRevive(p, this.players.get(id))) return;
    p.busyKind = 'revive'; p.helping = id; p.busyAt = this.now() + REVIVE_SECS;
  }
  /** Looks after everyone who's reviving and everyone waiting for it. */
  private reviveTick(t: number) {
    const helpers = new Map<number, P>();
    for (const p of this.players.values()) {
      if (p.busyKind !== 'revive') continue;
      const q = this.players.get(p.helping);
      if (!q || !this.canRevive(p, q)) p.busyKind = '';
      else if (t >= p.busyAt) { p.busyKind = ''; this.bringBack(q, p); }
      else if (!helpers.has(q.id)) helpers.set(q.id, p);
    }
    for (const q of this.players.values()) {
      const f = q.fallen;
      if (!f) continue;
      const by = helpers.get(q.id)?.id ?? -1;
      if (by !== f.by) { f.by = by; this.fallenDirty = true; }
      // someone who's being revived when the time runs out still makes it
      if ((t > f.until && by < 0) || !this.hasMate(q)) { q.fallen = null; this.fallenDirty = true; }
    }
  }
  /** Is anyone on their side still in the game? */
  private hasMate(q: P) { for (const p of this.players.values()) if (!p.dead && mates(p, q)) return true; return false; }
  private bringBack(q: P, by: P) {
    const { x, y, z } = q.fallen!, t = this.now();
    Object.assign(q, { x, y, z, fallen: null, dead: DEAD.alive, hp: REVIVE_HP, shield: 0, mode: MODE.foot, low: LOW.stand, busyKind: '', clogT: 0, slowT: 0, cd: t + 0.3, backT: t + 1.5 });
    q.body = { x, y, z, vy: 0, ground: false };
    if (q.ai) { q.ai.target = -1; q.ai.think = 0; q.ai.goal = 0; q.ai.gx = x; q.ai.gz = z; }
    this.send(q.id, { t: 'back', x, y, z, by: by.id });
    this.fx({ k: 'revive', x, y, z, c: q.id, by: by.id });
    this.send(-1, { t: 'feed', text: `${by.name} ❤️ ${q.name}` });
    this.dirtyMe.add(q.id);
    this.fallenDirty = this.stateDirty = true;
  }

  // ---------- fighting ----------
  held(p: P) { return p.dead ? ZAP : p.slot === PICK_SLOT ? PICK : p.slots[p.slot]?.w ?? FIST; }

  reload(p: P) {
    const it = p.slots[p.slot];
    if (p.dead || !it || p.busyKind) return;
    const wp = WEAPONS[it.w];
    if (!wp.mag || it.n >= wp.mag || spare(wp, p.ammo) < 1) return;
    p.busyKind = 'reload'; p.busySlot = p.slot; p.busyAt = this.now() + reloadTime(wp, it.r);
  }

  private finishBusy(p: P) {
    const it = p.slots[p.busySlot], kind = p.busyKind;
    p.busyKind = '';
    if (!it || p.slot !== p.busySlot) return;
    const wp = WEAPONS[it.w];
    if (kind === 'reload') {
      const n = Math.min(wp.mag - it.n, spare(wp, p.ammo));
      it.n += n; p.ammo = Math.max(0, p.ammo - n * shotCost(wp));
    } else {
      p.hp = Math.min(maxHp(p.team), p.hp + wp.hp); p.shield = Math.min(SHIELD_MAX, p.shield + wp.shield);
      if (--it.n <= 0) p.slots[p.busySlot] = null;
      this.fx({ k: 'heal', x: p.x, y: p.y, z: p.z, c: p.id, r: wp.shield ? 1 : 0 });
    }
    this.dirtyMe.add(p.id);
  }

  attack(p: P, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    if (p.dead || this.phase !== 'fight' || p.mode !== MODE.foot) return;
    const t = this.now(), it = p.slots[p.slot] ?? null, wi = this.held(p), wp = WEAPONS[wi];
    if (t < p.cd - 0.05) return;
    if (p.busyKind === 'heal') return;
    if (p.busyKind === 'revive') p.busyKind = '';
    if (p.busyKind === 'reload') { if (t < p.busyAt - 0.12) { if (!it || it.n < 1) return; p.busyKind = ''; } else this.finishBusy(p); }
    if (wp.kind === 'heal') {
      if ((wp.hp && p.hp >= maxHp(p.team)) || (wp.shield && p.shield >= SHIELD_MAX)) {
        if (t > p.msgT) { p.msgT = t + 1.5; this.send(p.id, { t: 'msg', text: wp.hp ? 'Your health is already full!' : 'Your shield is already full!' }); }
        return;
      }
      p.busyKind = 'heal'; p.busySlot = p.slot; p.busyAt = t + wp.cd; p.cd = t + wp.cd;
      return;
    }
    if (wp.mag || wp.kind === 'throw') {
      if (!it || it.n < 1) {
        if (spare(wp, p.ammo)) this.reload(p);
        else if (t > p.msgT) { p.msgT = t + 2; this.send(p.id, { t: 'msg', text: 'Out of ammo! Find an 📦 ammo box or switch weapons.' }); }
        return;
      }
      it.n--;
      if (wp.kind === 'throw' && it.n <= 0) p.slots[p.slot] = null;
      this.dirtyMe.add(p.id);
    }
    p.cd = t + wp.cd;
    p.swing++;
    const pw = power(wp.stack > 1 ? 0 : it?.r ?? 0);
    if (Math.hypot(ox - p.x, oz - p.z) > 2.5 || Math.abs(oy - p.y - 1.4) > 1.8) { ox = p.x; oy = p.y + 1.4; oz = p.z; }
    if (t < p.clogT && clogs(wp)) { this.backfire(p, wp, pw); return; }
    if (wp.kind === 'melee') this.melee(p, wp, pw, ox, oy, oz, dx, dy, dz);
    else if (wp.kind === 'hit') this.hitscan(p, wi, pw, ox, oy, oz, dx, dy, dz);
    else if (wp.kind === 'flame') this.flame(p, wp, pw, ox, oy, oz, dx, dy, dz);
    else {
      const kind = wi === BOLT ? 0 : wi === ROCKET ? 1 : wp.kind === 'throw' ? 2 : 3;
      if (kind >= 2) dy += 0.22; // lob it
      this.projs.push({ kind, x: ox + dx * 0.5, y: oy + dy * 0.5, z: oz + dz * 0.5, vx: dx * wp.speed, vy: dy * wp.speed, vz: dz * wp.speed, life: kind === 2 ? 2 : kind === 3 ? 2.2 : 5, owner: p.id, dmg: wp.dmg * pw, splash: wp.splash, grav: kind === 0 ? 0 : kind === 1 ? 0.4 : 20, w: wi });
      this.fx({ k: 'shot', x: ox, y: oy, z: oz, a: [], c: p.id, w: wi });
    }
  }

  /** The Clogger hit someone: no damage, but for a while their shots hit themselves. */
  private clog(q: P, by: P) {
    const t = this.now();
    if (q.dead || t < q.clogT) return;
    q.clogT = t + CLOG_SECS; q.clogBy = by.id;
    if (q.ai) { q.ai.wary = this.skill === 2 && Math.random() < 0.5; if (q.ai.target < 0) { q.ai.seenAt = t; q.ai.target = by.id; } }
    this.fx({ k: 'clog', x: q.x, y: q.y + 1.2, z: q.z, c: q.id, by: by.id, r: CLOG_SECS });
  }
  /** Shooting a clogged gun: nothing comes out, and whoever fired takes the whole shot and a quarter more. */
  private backfire(p: P, wp: Weapon, pw: number) {
    this.fx({ k: 'backfire', x: p.x, y: p.y + 1.2, z: p.z, c: p.id });
    if (p.ai && Math.random() < [0.35, 0.7, 1][this.skill]) p.ai.wary = true;
    const dmg = wp.dmg * wp.pellets * pw * BACKFIRE;
    if (dmg) this.hurt(p, dmg, this.players.get(p.clogBy) ?? null, WEAPONS[CLOG], false, WEAPONS[CLOG].icon);
  }

  /** Someone who's out zaps from the sky: as often as they like, for 1 damage a hit. */
  private zap(p: P, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const t = this.now(), l = Math.hypot(dx, dy, dz);
    if (this.phase !== 'fight' || t < p.cd - 0.05 || !l || !Number.isFinite(l + ox + oy + oz) || p.y < this.world.height(p.x, p.z) + SKY_LOW - 2) return;
    if (Math.hypot(ox - p.x, oy - p.y, oz - p.z) > 8) { ox = p.x; oy = p.y + 1.4; oz = p.z; }
    p.cd = t + WEAPONS[ZAP].cd; p.swing++;
    this.hitscan(p, ZAP, 1, ox, oy, oz, dx / l, dy / l, dz / l);
  }

  /** Where a ray first meets a person (not `skip`), as [distance, person]. */
  private rayPeople(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip: number): [number, P | null] {
    let best = max, who: P | null = null;
    // a shot from a person counts if it only just misses, so hitting things is easier
    const me = this.players.get(skip), R = me?.bot ? 0.48 : 0.8, a = dx * dx + dz * dz;
    for (const q of this.players.values()) {
      if (q.id === skip || q.dead || q.mode === MODE.surf || (me && mates(me, q))) continue; // shots go past your own team
      const fx = ox - q.x, fz = oz - q.z, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - R * R;
      if (a < 1e-9) continue;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const s = Math.sqrt(disc);
      for (const t of [(-b - s) / (2 * a), (-b + s) / (2 * a)]) {
        if (t < 0) continue;
        const y = oy + dy * t;
        if (y > q.y && y < q.y + tall(q) + 0.1) { if (t < best) { best = t; who = q; } break; }
      }
    }
    return [best, who];
  }

  private hitscan(p: P, wi: number, pw: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const wp = WEAPONS[wi], ends: number[] = [], sum = new Map<P, [number, boolean]>();
    for (let i = 0; i < wp.pellets; i++) {
      const j = () => (Math.random() + Math.random() - 1) * wp.spread * (p.low === LOW.crouch ? 0.65 : 1) * (p.bot ? 1 : 0.6); // people's shots fly straighter than bots', and crouching steadies your aim
      let ex = dx + j(), ey = dy + j(), ez = dz + j();
      const l = Math.hypot(ex, ey, ez); ex /= l; ey /= l; ez /= l;
      const wall = this.world.ray(ox, oy, oz, ex, ey, ez, wp.range), piece = this.world.lastHit;
      const [t, who] = this.rayPeople(ox, oy, oz, ex, ey, ez, wall, p.id);
      if (who) {
        const head = oy + ey * t > who.y + (isLow(who.low) ? 0.65 : 1); // big heads!
        const far = wp.range < 100 ? 1 - 0.5 * Math.max(0, (t / wp.range - 0.5) / 0.5) : 1;
        const s = sum.get(who) ?? [0, false];
        sum.set(who, [s[0] + wp.dmg * pw * far * (head ? wp.head : 1), s[1] || head]);
      }
      else if (piece && wi !== ZAP && wp.dmg) this.damage(piece, wp.dmg * pw, ox + ex * t, oy + ey * t, oz + ez * t);
      ends.push(ox + ex * t, oy + ey * t, oz + ez * t);
    }
    this.fx({ k: 'shot', x: ox, y: oy, z: oz, a: ends.map((v) => Math.round(v * 100) / 100), c: p.id, w: wi });
    for (const [q, [d, head]] of sum) {
      if (wi === CLOG) { this.clog(q, p); continue; }
      this.hurt(q, d, p, wp, head);
      if (wi === FREEZE && !q.dead) { q.slowT = this.now() + 1.2; this.send(q.id, { t: 'slow', s: 1.2 }); }
    }
  }

  private melee(p: P, wp: Weapon, pw: number, ox0: number, oy0: number, oz0: number, dx: number, dy: number, dz: number) {
    const l = Math.hypot(dx, dz) || 1;
    const hits: [number, P][] = [];
    for (const q of this.players.values()) {
      if (q.id === p.id || q.dead || q.mode === MODE.surf || mates(p, q)) continue;
      const ox = q.x - p.x, oz = q.z - p.z, d = Math.hypot(ox, oz);
      if (d > wp.range + 0.35 || Math.abs(q.y - p.y) > 1.8) continue;
      if (d > 0.6 && (ox * dx + oz * dz) / d / l < 0.35) continue;
      if (this.wallBetween(p, q)) continue;
      hits.push([d, q]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    this.fx({ k: 'swing', x: p.x, y: p.y, z: p.z, c: p.id });
    for (const [d, q] of hits.slice(0, 2)) { this.push(q, ((q.x - p.x) / (d || 1)) * (wp.id === 'hammer' ? 9 : 3), wp.id === 'hammer' ? 5 : 0, ((q.z - p.z) / (d || 1)) * (wp.id === 'hammer' ? 9 : 3)); this.hurt(q, wp.dmg * pw, p, wp); }
    if (!hits.length) this.whack(p, wp, pw, ox0, oy0, oz0, dx, dy, dz);
  }

  /** Is something built between two people? */
  private wallBetween(p: P, q: P) {
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dy, dz);
    return d > 0.1 && !!this.world.builds.ray(p.x, p.y + 1.2, p.z, dx / d, dy / d, dz / d, d).p;
  }

  /** A swing that met no one: chip a built piece, or with the pickaxe knock planks out of whatever is there. */
  private whack(p: P, wp: Weapon, pw: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const far = wp.range + 0.5, t = this.world.ray(ox, oy, oz, dx, dy, dz, far), pick = wp.id === 'pickaxe';
    if (t >= far) return;
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, b = this.world.lastHit;
    if (b) { this.damage(b, pick ? 50 : wp.dmg * pw, x, y, z); if (pick) this.fx({ k: 'mats', x, y, z, c: p.id, r: this.gainMats(p, 2) }); return; }
    if (!pick || y - this.world.height(x, z) < 0.12) return; // just the ground
    this.fx({ k: 'chip', x, y, z });
    this.fx({ k: 'mats', x, y, z, c: p.id, r: this.gainMats(p, 12) });
  }

  // ---------- building ----------
  private gainMats(p: P, n: number) { const got = Math.min(n, MATS_MAX - p.mats); if (got > 0) { p.mats += got; this.dirtyMe.add(p.id); } return Math.max(0, got); }

  /** Puts up a piece if it's close, paid for, free and has something to stand on. */
  build(p: P, s: Spec): boolean {
    const wd = this.world, b = wd.builds;
    if (p.dead || this.phase !== 'fight' || p.mode !== MODE.foot || p.mats < costOf(s.k) || b.all.size >= MAX_PIECES) return false;
    if (![s.k, s.ix, s.iz, s.d].every(Number.isInteger) || !Number.isFinite(s.y) || s.k < 0 || s.k > KIND.base || s.d < 0 || s.d > 3) return false;
    s.y = Math.round(s.y * 100) / 100;
    if (s.k === KIND.wall) s.d &= 1; else if (s.k !== KIND.ramp) s.d = 0;
    const x = s.ix * TILE + (s.k === KIND.wall && s.d ? 0 : TILE / 2), z = s.iz * TILE + (s.k === KIND.wall && !s.d ? 0 : TILE / 2);
    if (Math.hypot(x - p.x, z - p.z) > REACH || Math.abs(s.y - p.y) > WALL_H * 2.2 || x * x + z * z > wd.edge * wd.edge || b.taken(s)) return false;
    const ground = grounded(wd, s);
    if (!ground && !b.neighbours(s).length) return false;
    p.mats -= costOf(s.k);
    p.busyKind = '';
    this.dirtyMe.add(p.id);
    const id = this.nextPiece++;
    b.put(id, s, 0, undefined, p.id, ground);
    this.newPieces.add(id);
    this.fx({ k: 'build', x, y: s.y + 1, z, c: p.id });
    return true;
  }

  /** Cuts squares out of your own wall, floor or cone, or turns your ramp. */
  edit(p: P, id: number, m: number) {
    const b = this.world.builds, q = b.all.get(id);
    if (!q || q.k === KIND.base || q.owner !== p.id || p.dead || this.phase !== 'fight' || !Number.isInteger(m)) return;
    if (Math.hypot((q.ix + 0.5) * TILE - p.x, (q.iz + 0.5) * TILE - p.z) > REACH + 3) return;
    if (q.k === KIND.ramp) { if (m < 0 || m > 3) return; b.put(id, { ...q, d: m }, 0, q.hp, q.owner, q.ground); }
    else { if (m < 0 || m >= FULL(q.k)) return; b.put(id, q, m, q.hp, q.owner, q.ground); } // at least one square has to stay
    this.newPieces.add(id);
    this.fx({ k: 'edit', x: p.x, y: p.y + 1, z: p.z, c: p.id });
  }

  /** Is someone close to a healing base of their own or a teammate's? */
  private atBase(p: P, bases: Piece[]) {
    return bases.some((b) => { const by = this.players.get(b.owner); return !!by && (by === p || mates(by, p)) && inBase(b, p.x, p.y, p.z); });
  }

  damage(q: Piece, n: number, x: number, y: number, z: number) {
    const b = this.world.builds;
    if (b.all.get(q.id) !== q) return;
    q.hp -= Math.round(n);
    if (q.hp > 0) { q.rev = ++b.version; this.newPieces.add(q.id); this.fx({ k: 'chip', x, y, z }); return; }
    this.smash(q);
    // whatever it was holding up comes down too
    for (const l of b.loose()) this.smash(l);
  }

  private smash(q: Piece, quiet = false) {
    this.world.builds.remove(q.id);
    this.newPieces.delete(q.id);
    this.gonePieces.push(q.id);
    if (quiet) return;
    this.fx({ k: 'break', x: (q.ix + (q.k === KIND.wall && q.d ? 0 : 0.5)) * TILE, y: q.y + (q.k === KIND.wall || q.k === KIND.ramp ? 1.6 : 0.2), z: (q.iz + (q.k === KIND.wall && !q.d ? 0 : 0.5)) * TILE });
  }

  /** A bot under fire throws up a wall between itself and whoever is shooting. */
  private panicWall(q: P, by: P) {
    const t = this.now();
    if (t < q.wallT || q.mode !== MODE.foot || Math.random() > [0.08, 0.22, 0.4][this.skill]) return;
    q.wallT = t + 7;
    this.build(q, aim(this.world.builds, KIND.wall, q.x, q.y, q.z, Math.atan2(by.x - q.x, by.z - q.z), 0, (x, z) => this.world.height(x, z)));
  }

  private flame(p: P, wp: Weapon, pw: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    for (const q of this.players.values()) {
      if (q.id === p.id || q.dead || mates(p, q)) continue;
      const vx = q.x - ox, vy = q.y + 0.9 - oy, vz = q.z - oz, d = Math.hypot(vx, vy, vz);
      if (d > wp.range || d < 0.01 || (vx * dx + vy * dy + vz * dz) / d < 0.94) continue;
      if (this.world.ray(ox, oy, oz, vx / d, vy / d, vz / d, d) < d - 0.4) continue;
      this.hurt(q, wp.dmg * pw, p, wp);
    }
    const t = this.world.ray(ox, oy, oz, dx, dy, dz, wp.range);
    if (this.world.lastHit) this.damage(this.world.lastHit, wp.dmg * pw, ox + dx * t, oy + dy * t, oz + dz * t);
    this.fx({ k: 'shot', x: ox, y: oy, z: oz, a: [], c: p.id, w: wid('flame') });
  }

  private push(q: P, vx: number, vy: number, vz: number) {
    if (!q.bot) { this.send(q.id, { t: 'kb', vx, vy, vz }); return; }
    if (vy) { q.body.vy = Math.max(q.body.vy, vy); q.body.ground = false; }
    if (!this.world.blocked(q.body.x + vx * 0.12, q.body.z + vz * 0.12, q.body.y)) { q.body.x += vx * 0.12; q.body.z += vz * 0.12; }
  }

  private hurt(q: P, dmg: number, by: P | null, wp: Weapon | null, head = false, cause = '') {
    if (q.dead || this.phase !== 'fight') return;
    if (by?.bot && by !== q && wp !== WEAPONS[CLOG]) dmg *= q.bot ? 0.42 : [0.26, 0.42, 0.65][this.skill];
    if (wp !== WEAPONS[ZAP]) dmg = Math.max(1, Math.round(dmg));
    if (by || wp) {
      const s = Math.min(q.shield, dmg);
      q.shield -= s; q.hp -= dmg - s;
      this.fx({ k: 'hit', x: q.x, y: q.y + 1.2, z: q.z, r: dmg, c: q.id, by: by?.id ?? -1, w: (head ? 1 : 0) + (s > 0 ? 2 : 0) });
      if (by && !by.dead && q.bot && q.ai && by.id !== q.id) { if (q.ai.target < 0) q.ai.seenAt = this.now(); q.ai.target = by.id; if (q.hp > 0) this.panicWall(q, by); } // bots fight back
    } else q.hp -= dmg;
    if (q.hp > 0) return;
    q.hp = 0; q.shield = 0; q.dead = DEAD.out; q.outAt = this.now(); q.busyKind = '';
    const place = this.alive() + 1;
    this.spill(q);
    if (this.hasMate(q)) { q.fallen = { x: q.x, y: Math.max(-0.2, this.world.floorAt(q.x, q.z, q.y + 0.5)), z: q.z, until: q.outAt + FALLEN_SECS, by: -1 }; this.fallenDirty = true; }
    this.dirtyMe.add(q.id);
    const other = by && by.id !== q.id ? by : null;
    if (other) { for (const p of this.players.values()) if (p === other || (this.level === LEVEL.hunt && !p.dead && mates(p, other))) { p.kills++; this.dirtyMe.add(p.id); } this.send(-1, { t: 'feed', text: `${other.name} ${wp?.icon ?? '💥'} ${q.name}` }); }
    else this.send(-1, { t: 'feed', text: by ? `${q.name} 💥 (oops!)` : `${q.name} ${cause || '💫'}` });
    this.send(q.id, { t: 'out', place, by: other?.name ?? '', byId: other?.id ?? -1, secs: Math.round(q.outAt - q.born) });
    this.fx({ k: 'ko', x: q.x, y: q.y, z: q.z, c: q.id, by: other?.id ?? -1 });
    this.stateDirty = true;
  }

  private explode(q: Proj) {
    if (q.done) return;
    q.done = true; q.life = 0;
    const { x, y, z, splash: r } = q;
    this.fx({ k: 'boom', x, y, z, r });
    const by = this.players.get(q.owner) ?? null;
    for (const p of [...this.players.values()]) {
      if (p.dead || p.mode === MODE.surf || (by && mates(by, p))) continue;
      const vx = p.x - x, vy = p.y + 0.9 - y, vz = p.z - z, d = Math.hypot(vx, vy, vz);
      if (d >= r) continue;
      let k = 1 - (d / r) * 0.65;
      // hiding behind something helps a lot
      if (d > 1 && this.world.ray(x, y + 0.15, z, vx / d, vy / d, vz / d, d) < d - 0.7) k *= 0.25;
      this.push(p, (vx / Math.max(0.6, d)) * 9 * k, 7 * k, (vz / Math.max(0.6, d)) * 9 * k);
      this.hurt(p, q.dmg * k * (p.id === q.owner ? 0.35 : 1), by, WEAPONS[q.w]);
    }
    for (const b of [...this.world.builds.all.values()]) {
      let d = Infinity;
      for (const c of b.parts) d = Math.min(d, Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.y0 - y, 0, y - c.y1), Math.max(c.z0 - z, 0, z - c.z1)));
      if (d < r * 0.8) this.damage(b, q.dmg * 1.7 * (1 - (d / r) * 0.6), x, y, z);
    }
  }

  private projTick(dt: number) {
    const wd = this.world;
    for (const q of this.projs) {
      const from = this.players.get(q.owner);
      q.life -= dt;
      q.vy -= q.grav * dt;
      const n = 5, h = dt / n;
      for (let s = 0; s < n && q.life > 0 && !q.done; s++) {
        const ox = q.x, oy = q.y, oz = q.z;
        q.x += q.vx * h; q.y += q.vy * h; q.z += q.vz * h;
        if (q.y < -0.2 && q.kind < 2) { if (q.splash) this.explode(q); q.life = 0; break; }
        if (wd.solid(q.x, q.y, q.z)) {
          if (q.kind >= 2) {
            // bounce off whichever side it hit
            const hy = wd.solid(ox, q.y, oz), hx = wd.solid(q.x, oy, oz), hz = wd.solid(ox, oy, q.z);
            q.x = ox; q.y = oy; q.z = oz;
            if (hy || (!hx && !hz)) q.vy *= -0.45;
            if (hx) q.vx *= -0.5;
            if (hz) q.vz *= -0.5;
            q.vx *= 0.75; q.vz *= 0.75;
          } else { const b = wd.lastHit; if (q.splash) { q.x = ox; q.y = oy; q.z = oz; this.explode(q); } else if (b) this.damage(b, q.dmg, q.x, q.y, q.z); q.life = 0; break; }
        }
        for (const p of this.players.values()) {
          if (p.id === q.owner || p.dead || q.kind === 2 || p.mode === MODE.surf || (from && mates(from, p))) continue;
          if (Math.hypot(p.x - q.x, p.z - q.z) < 0.55 && q.y > p.y && q.y < p.y + tall(p) + 0.1) {
            if (q.splash) this.explode(q);
            else { const head = q.y > p.y + (isLow(p.low) ? 0.65 : 1); this.hurt(p, q.dmg * (head ? 1.5 : 1), this.players.get(q.owner) ?? null, WEAPONS[q.w], head); q.life = 0; }
            break;
          }
        }
      }
      if (q.life <= 0 && q.splash) this.explode(q);
    }
    this.projs = this.projs.filter((q) => q.life > 0);
  }

  // ---------- the round ----------
  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'lobby') { if (this.endAt && t >= this.endAt) this.newRound(); }
    else if (!this.round) this.newRound();
    if (this.phase === 'start' && t >= this.endAt) { this.phase = 'fight'; this.startedWith = this.alive(); this.stateDirty = true; for (const p of this.players.values()) { p.born = t; if (p.bot && this.level === LEVEL.hunt) this.skyIn(p, false); } }
    if (this.phase === 'over' && t >= this.endAt) { if (this.lobby) this.openLobby(25); else this.newRound(); }
    if (this.phase === 'start') for (const p of this.players.values()) {
      // bots weave a little
      if (p.bot) { const v = Math.cos(t * 0.9 + p.id) * 2.2; p.off += v * dt; p.yaw = surfer(this.surf, 0, t).yaw - v * 0.16; }
      this.ride(p, t);
    }
    if (this.phase === 'fight') {
      const ring = ringAt(this.tsunami, t);
      if (ring.i !== this.stage) {
        this.stage = ring.i;
        if (ring.i > 0) this.toast(ring.i === RINGS.length - 1 ? '🌊 Last dry spot!' : '🗺️ The next dry circle is on the map');
        if (ring.i > 0 && ring.i < 4) this.sendDrop(ring.nx, ring.nz, ring.nr, t);
      }
      for (const d of this.drops) if (t >= d.at) {
        const best = this.roll(ODDS.drop, true), second = this.roll(ODDS.drop, true);
        this.pop([best, second, this.one('juice', 2, 2), this.one('medkit'), 'ammo', 'ammo'], d.x, d.y, d.z, 0, Math.PI / 3);
      }
      this.drops = this.drops.filter((d) => t < d.at);
      const bases = [...this.world.builds.all.values()].filter((b) => b.k === KIND.base);
      for (const p of this.players.values()) {
        if (p.dead) continue;
        if (p.mode === MODE.surf) {
          // everyone's thrown at once; people's own screens do theirs
          this.ride(p, this.surf[4]);
          if (p.bot) { p.mode = MODE.fling; p.body.vy = FLING_UP; }
        }
        // someone whose screen is asleep still comes down
        if (!p.bot && p.mode !== MODE.foot && t > p.born + 50) {
          p.mode = MODE.foot;
          p.y = p.body.y = this.world.floorAt(p.x, p.z, 60);
          this.send(p.id, { t: 'tp', x: p.x, y: p.y, z: p.z, m: MODE.foot });
        }
        if (p.busyKind && p.busyKind !== 'revive' && t >= p.busyAt) this.finishBusy(p);
        if (p.bot) this.botTick(p, t, dt, ring);
        if (p.mode !== MODE.foot) continue;
        this.autoPick(p, t);
        if (Math.hypot(p.x - ring.x, p.z - ring.z) > ring.r) {
          // water goes straight through shields
          p.hp -= RINGS[ring.i][3] * dt * (maxHp(p.team) / HP_MAX); // nobody can win by hiding in it
          if (p.hp <= 0) { p.hp = 0.01; this.hurt(p, 1, null, null, false, '🌊 tsunami'); }
        } else if (p.hp < maxHp(p.team) && this.atBase(p, bases)) p.hp = Math.min(maxHp(p.team), p.hp + BASE_HEAL * dt); // not in the water, and two bases are no faster than one
      }
      this.projTick(dt);
      this.reviveTick(t);
      const alive = this.alive(), left = [...this.players.values()].filter((p) => !p.dead), nine = left.some((p) => p.team);
      if (this.level === LEVEL.hunt) this.huntTick(t);
      else if (nine ? !left.some((p) => p.team === TEAM.boss) || !left.some((p) => p.team === TEAM.nine) : alive <= 1 && (this.startedWith >= 2 || !alive)) {
        const won = left[0], team = won?.team ?? TEAM.none;
        this.phase = 'over';
        this.endAt = t + OVER_SECS;
        this.winner = team === TEAM.nine ? 'The team' : won?.name ?? '';
        this.send(-1, { t: 'over', winner: this.winner, id: team === TEAM.nine ? -1 : won?.id ?? -1, team });
        this.stateDirty = true;
      }
    }
    this.flush(t);
  }

  /** A balloon crate with great loot floats down somewhere in the next circle. */
  private sendDrop(cx: number, cz: number, cr: number, t: number) {
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * cr * 0.8, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = this.world.height(x, z);
      if (y < 0.6 || this.world.blocked(x, z, y, 1.5)) continue;
      this.drops.push({ x, y, z, at: t + 12 });
      this.fx({ k: 'drop', x, y, z, r: 12 });
      this.toast('🎈 A balloon crate is floating down! Look for the light');
      return;
    }
  }

  private flat(p: P) { return p.slots.flatMap((s) => (s ? [s.w, s.r, s.n] : [-1, 0, 0])); }

  private flush(t: number) {
    if (this.rosterDirty) { this.rosterDirty = false; this.send(-1, { t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.look, p.bot ? 1 : 0, p.team]) }); }
    if (this.stateDirty || t - this.lastState > 1) {
      this.stateDirty = false;
      this.lastState = t;
      this.send(-1, { t: 'state', phase: this.phase, endAt: this.endAt, round: this.round, tsunami: this.tsunami, surf: this.surf, alive: this.alive(), winner: this.winner, aimbot: this.aimbot, level: this.level });
    }
    if (this.lootAll || this.newLoot.length || this.goneLoot.length) {
      const c = (v: number) => Math.round(v * 100), ls: number[] = [];
      for (const l of this.lootAll ? this.loot.values() : this.newLoot) if (this.loot.has(l.id)) ls.push(l.id, l.type, l.w, l.r, l.n, c(l.x), c(l.y), c(l.z));
      this.send(-1, { t: 'loot', all: this.lootAll || undefined, ls, gone: this.lootAll ? [] : this.goneLoot });
      this.lootAll = false; this.newLoot = []; this.goneLoot = [];
    }
    if (this.buildsAll || this.newPieces.size || this.gonePieces.length) {
      const bs: number[] = [], all = this.world.builds.all;
      for (const id of this.buildsAll ? all.keys() : this.newPieces) { const q = all.get(id); if (q) bs.push(q.id, q.k, q.ix, q.iz, q.d, Math.round(q.y * 100), q.m, q.hp, q.owner); }
      this.send(-1, { t: 'builds', all: this.buildsAll || undefined, bs, gone: this.buildsAll ? [] : this.gonePieces });
      this.buildsAll = false; this.newPieces.clear(); this.gonePieces = [];
    }
    if (this.fallenDirty) {
      this.fallenDirty = false;
      const fs: number[] = [], c = (v: number) => Math.round(v * 100);
      for (const { id, fallen: f } of this.players.values()) if (f) fs.push(id, c(f.x), c(f.y), c(f.z), f.until, f.by);
      this.send(-1, { t: 'fallen', fs });
    }
    if (this.chestsDirty) { this.chestsDirty = false; this.send(-1, { t: 'chests', open: [...this.opened] }); }
    for (const id of this.dirtyMe) { const p = this.players.get(id); if (p && !p.bot) this.send(id, { t: 'me', slots: this.flat(p), ammo: p.ammo, kills: p.kills, mats: p.mats }); }
    this.dirtyMe.clear();
  }

  // ---------- bots ----------
  private sees(a: P, b: P) {
    const ox = a.x, oy = a.y + 1.4, oz = a.z, dx = b.x - ox, dy = b.y + (isLow(b.low) ? 0.7 : 1.1) - oy, dz = b.z - oz, d = Math.hypot(dx, dy, dz);
    return d < 0.01 || this.world.ray(ox, oy, oz, dx / d, dy / d, dz / d, d) >= d - 0.3;
  }

  /** The best slot for a fight at this distance, or -1 if nothing works. */
  private botWeapon(p: P, dist: number, clogged: boolean) {
    let best = -1, score = 0;
    p.slots.forEach((it, i) => {
      if (!it) return;
      const wp = WEAPONS[it.w];
      if (wp.kind === 'heal' || wp.kind === 'throw') return;
      if (wp.mag && it.n < 1 && spare(wp, p.ammo) < 1) return;
      if (dist > wp.range * 0.95 + (wp.kind === 'melee' ? 3 : 0)) return;
      let s = (Math.min(100, wp.dmg * wp.pellets) / Math.max(0.12, wp.cd)) * power(it.r) * (wp.kind === 'melee' ? 1.2 : 1);
      if (wp.pellets > 3 && dist > 12) s *= 0.3;
      if (wp.splash && dist < 6) s *= 0.1;
      if (wp.id === 'sniper') s *= dist > 30 ? 4 : 0.6;
      if (it.w === CLOG) s = clogged || it.n < 1 ? 0.1 : 500; // clog them first, then switch to something that hurts
      if (wp.mag && it.n < 1) s *= 0.35;
      if (p.ai?.wary && this.now() < p.clogT && clogs(wp)) s = 0;
      if (s > score) { score = s; best = i; }
    });
    return best;
  }

  /** Is this bot waiting for them to say yes or no? Then it doesn't shoot. */
  private talking(p: P, q: P) { return this.asks.some((a) => a.from === p.id && a.to === q.id); }

  private botThink(p: P, ai: Bot, t: number, ring: ReturnType<typeof ringAt>) {
    ai.think = t + 0.25 + Math.random() * 0.12;
    const armed = p.slots.some((it) => { if (!it) return false; const wp = WEAPONS[it.w]; return wp.kind === 'melee' || (wp.mag > 0 && (it.n > 0 || spare(wp, p.ammo) > 0)); });
    // who to fight: whoever hit us, else the closest one we can see
    let target = this.players.get(ai.target);
    if (!target || target.dead || target.mode === MODE.surf || mates(p, target) || Math.hypot(target.x - p.x, target.z - p.z) > 80 || (t - ai.seenAt > 4 && !this.sees(p, target))) target = undefined;
    if (!target) {
      // everyone is busy looting at first, so the early fights are only up close
      let bd = armed ? Math.min(48, 10 + Math.max(0, t - this.surf[4] - LAND_SECS) * 0.45) : 7;
      for (const q of this.players.values()) {
        if (q.id === p.id || q.dead || q.mode !== MODE.foot || mates(p, q)) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < bd && !this.talking(p, q) && this.sees(p, q)) { bd = d; target = q; }
      }
      // in Hunt some bots would rather be friends
      if (target && !target.bot && this.level === LEVEL.hunt && !ai.asked.has(target.id) && Math.hypot(target.x - p.x, target.z - p.z) < 28) {
        ai.asked.add(target.id);
        if (Math.random() < [0.35, 0.25, 0.15][this.skill]) { this.askFriend(p, target.id); if (this.talking(p, target)) target = undefined; }
      }
      if (target) ai.seenAt = t;
    }
    ai.target = target?.id ?? -1;
    ai.chest = -1;
    let goal: [number, number] | null = null, key = 0;
    const dc = Math.hypot(p.x - ring.x, p.z - ring.z), dn = Math.hypot(p.x - ring.nx, p.z - ring.nz);
    const late = dn > ring.nr * 0.9 && (ring.closing || dn - ring.nr > ring.left * 4.5);
    if (dc > ring.r - 2 || (late && !target)) { goal = [ring.nx + Math.sin(p.id) * ring.nr * 0.5, ring.nz + Math.cos(p.id) * ring.nr * 0.5]; key = -1; }
    else if (target) {
      if (p.busyKind === 'revive' && p.busyAt - t > 1) p.busyKind = ''; // fight first, unless it's nearly done
      const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz) || 1;
      const slot = this.botWeapon(p, d, t < target.clogT);
      if (slot >= 0) this.setSlot(p, slot); else { const e = p.slots.indexOf(null); if (e >= 0) this.setSlot(p, e); }
      const wp = WEAPONS[this.held(p)], close = wp.kind === 'melee' || wp.kind === 'flame';
      const want = close ? 1 : wp.pellets > 3 ? 6 : wp.id === 'sniper' ? 40 : 16;
      if (t > ai.strafeT) { ai.strafeT = t + 0.7 + Math.random() * 1.4; ai.strafe = Math.random() < 0.5 ? -1 : 1; }
      const toward = d > want + 3 ? 1 : d < want - 3 && !close ? -0.7 : 0, side = close && d < 3 ? 0 : ai.strafe * 0.8;
      goal = [p.x + ((dx / d) * toward - (dz / d) * side) * 5, p.z + ((dz / d) * toward + (dx / d) * side) * 5];
    } else {
      // a quiet moment: heal, then top up
      const heal = p.busyKind ? -1 : p.slots.findIndex((it) => it && ((WEAPONS[it.w].shield && p.shield < 60) || (WEAPONS[it.w].hp && p.hp < 60)));
      if (heal >= 0) { this.setSlot(p, heal); this.attack(p, p.x, p.y, p.z, 0, 0, 1); }
      else if (!p.busyKind) { const low = p.slots.findIndex((it) => it && WEAPONS[it.w].mag && it.n < WEAPONS[it.w].mag * 0.6 && spare(WEAPONS[it.w], p.ammo) > 0); if (low >= 0) { this.setSlot(p, low); this.reload(p); } }
      const room = p.slots.includes(null);
      let gd = armed ? 30 : 60;
      for (const l of this.loot.values()) {
        if (Math.abs(l.x - p.x) > gd || Math.abs(l.z - p.z) > gd || ai.skip.has(l.id) || Math.abs(l.y - p.y) > 9) continue;
        if (l.type === LOOT.ammo ? p.ammo > AMMO_BOX * 2 : !room || p.slots.some((it) => it?.w === l.w)) continue;
        if (l.y > this.world.height(l.x, l.z) + 1 && l.y > p.y + 1) continue; // up on a roof
        const d = Math.hypot(l.x - p.x, l.z - p.z);
        if (d < gd) { gd = d; goal = [l.x, l.z]; key = l.id; }
      }
      this.world.chests.forEach(([x, y, z], i) => {
        if (this.opened.has(i) || ai.skip.has(-10 - i) || (y > this.world.height(x, z) + 1.2 && y > p.y + 1)) return;
        const d = Math.hypot(x - p.x, z - p.z) - 4;
        if (d < gd) { gd = d; goal = [x, z]; key = -10 - i; ai.chest = i; }
      });
      // a fallen ally comes before any loot, and real people come before bots
      let fd = 60;
      if (p.team) for (const q of this.players.values()) {
        const f = q.fallen, k = -100000 - q.id;
        if (!f || !mates(p, q) || ai.skip.has(k) || (f.by >= 0 && f.by !== p.id)) continue;
        const d = Math.hypot(f.x - p.x, f.z - p.z) - (q.bot ? 0 : 60);
        if (d >= fd || d > 0 && !q.bot) continue;
        fd = d; key = k; ai.chest = -1;
        if (this.canRevive(p, q)) { goal = [p.x, p.z]; if (!p.busyKind || p.busyKind === 'reload') this.revive(p, q.id); } else goal = [f.x, f.z];
      }
      if (!goal && this.level === LEVEL.hunt) {
        const g = this.huntGoal(p, ai);
        if (g) { goal = g; key = -4; }
      } else if (!goal && armed && p.team && t > this.surf[4] + LAND_SECS + 20) {
        // 9 vs 1: go and find the other side
        let bd = Infinity;
        for (const q of this.players.values()) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (!q.dead && q.team !== p.team && d < bd) { bd = d; goal = [q.x + Math.sin(p.id * 2.4) * 9, q.z + Math.cos(p.id * 2.4) * 9]; key = -3; } }
      }
      if (!goal) {
        if (Math.hypot(ai.gx - p.x, ai.gz - p.z) < 3 || ai.goal !== -2) {
          const pl = Math.random() < 0.5 && ring.i < 2 ? this.world.places[Math.floor(Math.random() * this.world.places.length)] : null, a = Math.random() * 6.3, d = Math.random() * ring.nr * 0.8;
          goal = pl && Math.hypot(pl.x - ring.x, pl.z - ring.z) < ring.r - 12 ? [pl.x + Math.cos(a) * pl.r * 0.6, pl.z + Math.sin(a) * pl.r * 0.6] : [ring.nx + Math.cos(a) * d, ring.nz + Math.sin(a) * d];
        } else goal = [ai.gx, ai.gz];
        key = -2;
      }
    }
    if (key !== ai.goal) { ai.goal = key; ai.goalT = t; }
    else if (key && t - ai.goalT > (key === -2 || key === -4 ? 40 : key <= -100000 ? 24 : 14)) { if (key > 0 || key <= -10) ai.skip.add(key); ai.goal = 0; }
    if (goal) { ai.gx = goal[0]; ai.gz = goal[1]; }
    if (Math.hypot(p.x - ai.lastX, p.z - ai.lastZ) < 0.2 && Math.hypot(ai.gx - p.x, ai.gz - p.z) > 1) ai.stuckT += 0.3; else ai.stuckT = 0;
    ai.lastX = p.x; ai.lastZ = p.z;
    if (ai.stuckT > 0.8) { ai.detour = Math.random() * Math.PI * 2; ai.detourT = t + 0.8 + Math.random() * 1.2; ai.stuckT = 0; }
    // someone's wall in the way: knock it down
    if (!target && t >= p.cd) {
      const dx = ai.gx - p.x, dz = ai.gz - p.z, d = Math.hypot(dx, dz) || 1;
      if (this.world.builds.ray(p.x, p.y + 1.2, p.z, dx / d, 0, dz / d, 1.6).p) { this.setSlot(p, PICK_SLOT); ai.detourT = 0; this.attack(p, p.x, p.y + 1.2, p.z, dx / d, 0, dz / d); }
    }
    if (ai.chest >= 0) { const [cx, cy, cz] = this.world.chests[ai.chest]; if (Math.hypot(cx - p.x, cz - p.z) < 2.2 && Math.abs(cy - p.y) < 1.6) this.openChest(p); }
  }

  /** Hunt: friends stay with you, and everyone else wanders between loot spots, often toward someone. */
  private huntGoal(p: P, ai: Bot): [number, number] {
    let near: P | null = null, bd = Infinity;
    for (const q of this.players.values()) if (!q.bot && !q.dead && q.mode === MODE.foot) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && (!p.team || mates(p, q))) { bd = d; near = q; } }
    if (near && p.team) return bd > 7 ? [near.x + Math.sin(p.id * 2.4) * 4.5, near.z + Math.cos(p.id * 2.4) * 4.5] : [p.x, p.z];
    if (ai.goal === -4 && Math.hypot(ai.gx - p.x, ai.gz - p.z) > 4) return [ai.gx, ai.gz];
    const to = near && bd < 260 && Math.random() < 0.55 ? near : p, far = to === p ? 110 : 35;
    let s = this.world.spots[0];
    for (let k = 0; k < 60; k++) { s = this.world.spots[Math.floor(Math.random() * this.world.spots.length)]; const d = Math.hypot(s[0] - to.x, s[2] - to.z); if (d < far && Math.hypot(s[0] - p.x, s[2] - p.z) > 8) break; }
    return [s[0], s[2]];
  }

  private botTick(p: P, t: number, dt: number, ring: ReturnType<typeof ringAt>) {
    const ai = p.ai!, wd = this.world;
    if (p.mode !== MODE.foot) {
      const dx = ai.lx - p.x, dz = ai.lz - p.z, d = Math.hypot(dx, dz);
      const up = p.body.y - wd.floorAt(p.body.x, p.body.z, p.body.y);
      if (p.mode === MODE.glide && up > GLIDE_AT + 6 && d < up * ai.drop) p.mode = chute(wd, p.body, p.mode);
      if (p.mode === MODE.fling) p.mode = fall(wd, p.body, p.mode, this.surf[2] + (dx / (d || 1)) * 0.3, this.surf[3] + (dz / (d || 1)) * 0.3, false, dt);
      else p.mode = fall(wd, p.body, p.mode, d > 1 ? dx / d : 0, d > 1 ? dz / d : 0, false, dt);
      p.x = p.body.x; p.y = p.body.y; p.z = p.body.z;
      if (d > 1) p.yaw = Math.atan2(dx, dz);
      return;
    }
    if (t >= ai.think) this.botThink(p, ai, t, ring);
    let mx = ai.gx - p.x, mz = ai.gz - p.z;
    const ml = Math.hypot(mx, mz);
    if (ml > 0.5) { mx /= ml; mz /= ml; } else mx = mz = 0;
    if (t < ai.detourT) { mx = Math.sin(ai.detour); mz = Math.cos(ai.detour); }
    let jump = false;
    if (mx || mz) {
      const y = p.body.y, open = (vx: number, vz: number) => !wd.blocked(p.body.x + vx * 0.8, p.body.z + vz * 0.8, y);
      if (!open(mx, mz)) {
        if (!wd.blocked(p.body.x + mx * 0.8, p.body.z + mz * 0.8, y + 1.5)) jump = true;
        else {
          let ok = false;
          for (const a of [0.6, -0.6, 1.2, -1.2, 1.7, -1.7, 2.4, -2.4]) {
            const c = Math.cos(a * ai.strafe), s = Math.sin(a * ai.strafe), vx = mx * c - mz * s, vz = mx * s + mz * c;
            if (open(vx, vz)) { mx = vx; mz = vz; ok = true; break; }
          }
          if (!ok) mx = mz = 0;
        }
      }
    }
    if (step(wd, p.body, mx, mz, jump, PLAYER_SPEED * (t < p.slowT ? 0.45 : 0.95), dt)) this.fx({ k: 'boing', x: p.x, y: p.y, z: p.z });
    p.x = p.body.x; p.y = p.body.y; p.z = p.body.z;
    const target = this.players.get(ai.target);
    if (!target || target.dead) { if (mx || mz) p.yaw = Math.atan2(mx, mz); p.pitch = 0; return; }
    const dx = target.x - p.x, dy = target.y + (isLow(target.low) ? 0.6 : 0.95) - (p.y + 1.4), dz = target.z - p.z, d = Math.hypot(dx, dz);
    p.yaw = Math.atan2(dx, dz);
    p.pitch = Math.atan2(dy, d);
    const wp = WEAPONS[this.held(p)];
    if (ai.wary && t < p.clogT && clogs(wp)) return;
    const wait = [1.7, 1.25, 0.85][this.skill];
    if (t < p.cd || t - ai.seenAt < wait || p.busyKind || d > wp.range + (wp.kind === 'melee' ? 0.3 : 0) || !this.sees(p, target)) return;
    ai.seenAt = Math.max(ai.seenAt, t - wait - 0.01);
    const e = wp.kind === 'melee' ? 0 : ai.err, l = Math.hypot(dx, dy, dz) || 1, j = () => (Math.random() + Math.random() - 1) * e;
    let lift = 0;
    if (wp.kind === 'proj') { const lead = d / wp.speed; lift = wp.id === 'bouncer' ? 10 * lead * lead - 0.22 * d : 0; }
    this.attack(p, p.x, p.y + 1.4, p.z, dx / l + j(), (dy + lift) / l + j() * 0.7, dz / l + j());
    if (p.bot && !wp.auto) p.cd += Math.random() * 0.25; // nobody clicks perfectly
  }

  snapshot(): ToFriend {
    const c = (v: number) => Math.round(v * 100), ps: number[] = [], pr: number[] = [];
    for (const p of this.players.values()) ps.push(p.id, c(p.x), c(p.y), c(p.z), c(p.yaw), c(p.pitch), Math.ceil(p.hp), Math.ceil(p.shield), this.held(p), p.slots[p.slot]?.r ?? 0, p.swing, p.dead, p.mode, p.low);
    for (const q of this.projs) pr.push(q.kind, c(q.x), c(q.y), c(q.z), c(Math.atan2(q.vx, q.vz)), c(Math.atan2(q.vy, Math.hypot(q.vx, q.vz))));
    return { t: 's', time: this.now(), ps, pr };
  }
}
