// Battle's rules, from Tim's handwritten page: "a new game called Battle where you have 20 maps and you join a
// player to fight. You have nothing but you can pick up items (on the ground or in scattered chests) like sword,
// bazooka, flamethrower, crossbow etc. For gun types you pick up ammo (all the same). 1 ammo could be 6 shots for
// bazooka/rocket launcher but 60 shots for gun."
//
// So ammo is one shared pool counted in boxes: one 📦 is 600 units, and each weapon's shot costs 600 ÷ (its shots
// per box). Everyone starts each round with nothing; the last one standing wins. A storm ring closes in after a
// while so rounds always end. No DOM here: the host's game is the real one and friends get snapshots.
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import { cleanCharacter, randomCharacter, type Character } from '../../hub/character';
import { MAPS, PLAYER_H, World, step, type Body } from './maps';

export const MAX_PLAYERS = 12;
export const SLOTS = 5;
export const AMMO_BOX = 600, AMMO_MAX = 5 * AMMO_BOX, HP_MAX = 100, MED_HEAL = 40;
export const PLAYER_SPEED = 5.4;

/** Advanced mode's cards: one pick after every round. They only help whoever's game it is (player 0). */
export const CARDS: Card[] = [
  { id: 'hp', icon: '❤️', name: 'Big Heart', note: '25 more health every round.' },
  { id: 'dmg', icon: '💪', name: 'Heavy Hitter', note: 'All your weapons hurt 20% more.' },
  { id: 'rate', icon: '⚡', name: 'Fast Fingers', note: 'You attack 15% faster.' },
  { id: 'skin', icon: '🛡️', name: 'Armor Plates', note: 'You get hurt 14% less.' },
  { id: 'ammo', icon: '📦', name: 'Ammo Saver', note: 'Shots use 25% less ammo.', max: 3 },
  { id: 'start', icon: '🎒', name: 'Packed Bag', note: 'Start each round with one more weapon and some ammo.', max: 3 },
  { id: 'vamp', icon: '🩹', name: 'Second Wind', note: 'Heal 25 health when you knock someone out.', max: 4 },
  { id: 'regen', icon: '🌿', name: 'Slow Healer', note: 'Heal 1 health every second.', max: 4 },
  { id: 'storm', icon: '🌪️', name: 'Storm Coat', note: 'The storm hurts you 35% less.', max: 2 },
];
export const maxHpOf = (id: number) => HP_MAX + (id === 0 ? perk('hp') * 25 : 0);
/** How long to wait between attacks, next to a weapon's own time. */
/** The big heads mod: how much wider and taller others are for the host's own shots. */
const easyHit = () => (modOn('bigheads') ? 0.35 : 0);
export const quickness = (id: number) => (id === 0 ? Math.pow(0.85, perk('rate')) * (modOn('quick') ? 0.45 : 1) : 1);

// ---------- weapons ----------
export type WKind = 'melee' | 'hit' | 'proj' | 'flame';
export interface Weapon {
  id: string; name: string; icon: string; kind: WKind;
  dmg: number; cd: number; range: number;
  /** Shots from one ammo box (0: no ammo needed). */
  perBox: number;
  spread: number; pellets: number; speed: number; splash: number; auto: boolean;
  /** How often it turns up on the ground and in chests. */
  ground: number; chest: number;
  about: string;
}
export const W = { fists: 0, sword: 1, axe: 2, pistol: 3, gun: 4, shotgun: 5, sniper: 6, crossbow: 7, flamethrower: 8, bazooka: 9, rocket: 10 } as const;
const w = (x: Partial<Weapon> & Pick<Weapon, 'id' | 'name' | 'icon' | 'kind' | 'dmg' | 'cd' | 'range' | 'about'>): Weapon =>
  ({ perBox: 0, spread: 0, pellets: 1, speed: 0, splash: 0, auto: false, ground: 0, chest: 0, ...x });
export const WEAPONS: Weapon[] = [
  w({ id: 'fists', name: 'Fists', icon: '✊', kind: 'melee', dmg: 9, cd: 0.42, range: 1.8, about: 'What you start with.' }),
  w({ id: 'sword', name: 'Sword', icon: '🗡️', kind: 'melee', dmg: 34, cd: 0.45, range: 2.5, ground: 10, chest: 4, about: 'Quick slashes up close. No ammo needed.' }),
  w({ id: 'axe', name: 'Battle Axe', icon: '🪓', kind: 'melee', dmg: 58, cd: 0.8, range: 2.6, ground: 6, chest: 5, about: 'Big, slow chops. No ammo needed.' }),
  w({ id: 'pistol', name: 'Pistol', icon: '🔫', kind: 'hit', dmg: 17, cd: 0.28, range: 60, perBox: 40, spread: 0.018, ground: 12, chest: 4, about: '40 shots a box.' }),
  w({ id: 'gun', name: 'Gun', icon: '💨', kind: 'hit', dmg: 11, cd: 0.1, range: 55, perBox: 60, spread: 0.035, auto: true, ground: 7, chest: 10, about: 'Holds down to keep firing. 60 shots a box.' }),
  w({ id: 'shotgun', name: 'Shotgun', icon: '💥', kind: 'hit', dmg: 9, cd: 0.85, range: 22, perBox: 12, spread: 0.11, pellets: 8, ground: 7, chest: 9, about: 'Eight pellets. Strong up close. 12 shots a box.' }),
  w({ id: 'sniper', name: 'Sniper', icon: '🎯', kind: 'hit', dmg: 80, cd: 1.4, range: 160, perBox: 10, ground: 3, chest: 7, about: 'Far and strong. Right-click to zoom. 10 shots a box.' }),
  w({ id: 'crossbow', name: 'Crossbow', icon: '🏹', kind: 'proj', dmg: 42, cd: 0.75, range: 80, perBox: 20, speed: 52, ground: 9, chest: 6, about: 'Bolts drop a little over distance. 20 shots a box.' }),
  w({ id: 'flamethrower', name: 'Flamethrower', icon: '🔥', kind: 'flame', dmg: 5, cd: 0.08, range: 7.5, perBox: 120, auto: true, ground: 4, chest: 8, about: 'A cone of fire. Hold to keep it going. 120 puffs a box.' }),
  w({ id: 'bazooka', name: 'Bazooka', icon: '🚀', kind: 'proj', dmg: 95, cd: 1.25, range: 120, perBox: 6, speed: 26, splash: 4.2, ground: 2, chest: 7, about: 'A big rocket that explodes. 6 shots a box.' }),
  w({ id: 'rocket', name: 'Rocket Launcher', icon: '🎆', kind: 'proj', dmg: 60, cd: 0.45, range: 120, perBox: 6, speed: 40, splash: 3, ground: 2, chest: 7, about: 'Fast rockets, quick to reload. 6 shots a box.' }),
];
export const shotCost = (wp: Weapon) => (wp.perBox ? AMMO_BOX / wp.perBox : 0);
/** How many shots of this weapon the ammo you have makes. */
export const shotsOf = (wp: Weapon, ammo: number) => (wp.perBox ? Math.floor(ammo / shotCost(wp) + 1e-6) : Infinity);

// ---------- MEGA BATTLE: skydive in, a grapple, and giant robots you call from the sky ----------
export const DIVE_Y = 55, DIVE_FALL = 16, DIVE_SPEED = 12;
export const GRAPPLE = { range: 45, speed: 24, cd: 1.6 };
export const ROBOT = { hp: 450, secs: 25, fall: 1.1, rockets: 6, rocketCd: 4, r: 1.25, h: 4.1, gun: 3.0, speed: 1.15, hop: 12 };
/** What a robot's arms shoot. It never needs ammo. */
export const ROBOT_GUN: Weapon = w({ id: 'robot', name: 'Robot Guns', icon: '🤖', kind: 'hit', dmg: 8, cd: 0.1, range: 80, spread: 0.03, auto: true, about: 'Hold to keep firing.' });

export const LOOT = { weapon: 0, ammo: 1, med: 2 } as const;

// ---------- timing ----------
export const START_SECS = 5, OVER_SECS = 7, RESPAWN_LATE = 15;
/** The storm: waits, then closes in to a small circle. */
export const STORM = { wait: 75, shrink: 100, endR: 5, dps: 5, lateDps: 12 };
/** Once only bots are left, the storm's clock runs this many extra seconds each second. */
const HURRY = 7;
export type Phase = 'start' | 'fight' | 'over';

// ---------- messages ----------
export type ToHost =
  /** Something bought with O-coins for this round. */
  | { t: 'boost'; b: string }
  | { t: 'hi'; name: string; look?: Character }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; slot: number }
  | { t: 'atk'; slot: number; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }
  | { t: 'open' }
  | { t: 'grab'; slot: number }
  | { t: 'drop'; slot: number }
  /** MEGA: you shot your grapple at this spot (only so others see the rope). */
  | { t: 'zip'; x: number; y: number; z: number }
  /** MEGA: call your robot, or shoot its rockets if you're in it. */
  | { t: 'robot'; dx: number; dy: number; dz: number };
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'state'; phase: Phase; map: number; endAt: number; round: number; ring: [number, number, number, number]; alive: number; winner: string; mega?: boolean }
  | { t: 'roster'; ps: [number, string, Character, number][] }
  /** Snapshot. ps: id, x, y, z, yaw, pitch (x100), hp, weapon, swing, dead (0 alive, 1 out, 2 watching). pr: kind, x, y, z, yaw (x100). */
  | { t: 's'; time: number; ps: number[]; pr: number[]; /** Robots: id, health (-1 while it's falling). */ rb?: number[] }
  /** Loot on the ground: id, type, weapon, x, y, z (x100). */
  | { t: 'loot'; ls: number[] }
  | { t: 'chests'; open: number[] }
  | { t: 'me'; slots: number[]; ammo: number; kills: number; /** How full your robot meter is, 0 to 100. */ power?: number }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'kb'; vx: number; vy: number; vz: number }
  | { t: 'fx'; k: 'boom' | 'hit' | 'shot' | 'open' | 'pick' | 'hurt' | 'ko' | 'swing' | 'zip' | 'call'; x: number; y: number; z: number; r?: number; a?: number[]; c?: number }
  | { t: 'msg'; text: string }
  | { t: 'feed'; text: string }
  | { t: 'out'; place: number; by: string }
  | { t: 'over'; winner: string; id: number };
export const PS = 10, PR = 6, LS = 6;

// ---------- the host ----------
interface Bot { goalX: number; goalZ: number; think: number; target: number; seenAt: number; strafe: number; strafeT: number; stuckT: number; lastX: number; lastZ: number; detour: number; detourT: number; err: number; chest: number }
export interface P {
  id: number; name: string; look: Character; bot: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number; slot: number;
  hp: number; dead: number; swing: number; cd: number; lastShot: number;
  slots: number[]; ammo: number; kills: number;
  body: Body; ai: Bot | null; noAmmoMsg: number;
  /** MEGA: the robot meter (0 to 100), the robot's health (0: not in one), when it lands and runs out, and its next rockets. */
  power: number; robot: number; robotLand: number; robotEnd: number; rocketsAt: number;
  /** Advanced mode's champion bot: more health, hits harder. */
  boss?: boolean;
}
interface Loot { id: number; type: number; w: number; x: number; y: number; z: number }
interface Proj { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner: number; dmg: number; splash: number; grav: number; w: number }

const BOT_NAMES = ['Blaze', 'Rex', 'Nova', 'Spike', 'Pixel', 'Ziggy', 'Bolt', 'Luna', 'Max', 'Jinx', 'Dash', 'Echo', 'Fang', 'Gizmo', 'Koda', 'Moxie'];
const DEAD = { alive: 0, out: 1, watching: 2 } as const;

function pick<T extends { ground: number; chest: number }>(list: T[], key: 'ground' | 'chest'): number {
  const total = list.reduce((s, x) => s + x[key], 0);
  let r = Math.random() * total;
  for (let i = 0; i < list.length; i++) { r -= list[i][key]; if (r <= 0 && list[i][key] > 0) return i; }
  return W.pistol;
}

/** A weapon worth finding: one of the strong ones chests are known for. */
function pickGood(): number {
  const good = WEAPONS.map((x, i) => ({ x, i })).filter(({ x }) => x.chest >= 7);
  return good[Math.floor(Math.random() * good.length)].i;
}

export class Host {
  players = new Map<number, P>();
  world: World;
  map: number;
  nextMap = -1;
  botFill = 6;
  /** MEGA BATTLE: skydiving, grapples and giant robots. The same for everyone in the game. */
  mega = false;
  phase: Phase = 'start';
  round = 1;
  endAt = START_SECS;
  fightAt = 0;
  startedWith = 0;
  winner = '';
  out: { to: number; m: ToFriend }[] = [];
  private loot = new Map<number, Loot>();
  private opened = new Set<number>();
  /** Who has had their lucky first chest this round. */
  private lucky = new Set<number>();
  private hurrySent = 0;
  private projs: Proj[] = [];
  private nextId = 0;
  private nextBot = 1000;
  private nextLoot = 1;
  private start = performance.now();
  private dirtyMe = new Set<number>();
  private stateDirty = true;
  private rosterDirty = false;
  private lootDirty = true;
  private chestsDirty = true;
  private lastState = 0;
  private nextDrop = 0;

  constructor(map = Math.floor(Math.random() * MAPS.length)) {
    this.map = map;
    this.world = new World(map);
    this.newRound(map);
  }

  now() { return (performance.now() - this.start) / 1000; }
  private send(to: number, m: ToFriend) { if (to >= 1000) return; this.out.push({ to, m }); }
  toast(text: string) { this.send(-1, { t: 'msg', text }); }
  private fx(m: Omit<Extract<ToFriend, { t: 'fx' }>, 't'>) { this.send(-1, { t: 'fx', ...m }); }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }
  alive() { let n = 0; for (const p of this.players.values()) if (p.dead === DEAD.alive) n++; return n; }

  /** The storm ring: [start time, end time, start radius, end radius]. */
  ring(): [number, number, number, number] {
    return [this.fightAt + STORM.wait, this.fightAt + STORM.wait + STORM.shrink, this.world.half * 1.5, STORM.endR];
  }

  join(name: string, look?: unknown) {
    const id = this.nextId++;
    const p = this.makePlayer(id, name.slice(0, 14) || 'Fighter', cleanCharacter(look), false);
    this.players.set(id, p);
    // join in right away while a round is starting or young; otherwise watch until the next one
    if (this.phase === 'start' || (this.phase === 'fight' && this.now() - this.fightAt < RESPAWN_LATE)) this.spawn(p, this.players.size);
    else { p.dead = DEAD.watching; }
    this.send(id, { t: 'welcome', id });
    this.rosterDirty = this.stateDirty = this.lootDirty = this.chestsDirty = true;
    this.dirtyMe.add(id);
    if (id !== 0) this.toast(`${p.name} joined${p.dead ? ' (fighting next round)' : ''}`);
    return id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    this.rosterDirty = this.stateDirty = true;
    this.toast(`${p.name} left`);
  }

  private makePlayer(id: number, name: string, look: Character, bot: boolean): P {
    return {
      id, name, look, bot, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, slot: 0, hp: HP_MAX, dead: DEAD.alive, swing: 0, cd: 0, lastShot: 0,
      slots: [], ammo: 0, kills: 0, power: 0, robot: 0, robotLand: 0, robotEnd: 0, rocketsAt: 0, body: { x: 0, y: 0, z: 0, vy: 0, ground: true }, noAmmoMsg: 0,
      ai: bot ? { goalX: 0, goalZ: 0, think: 0, target: -1, seenAt: 0, strafe: 1, strafeT: 0, stuckT: 0, lastX: 0, lastZ: 0, detour: 0, detourT: 0, err: 0.07 + Math.random() * 0.07, chest: -1 } : null,
    };
  }

  private spawn(p: P, n: number) {
    const sp = this.world.spawns;
    const [x, y0, z] = sp.length ? sp[n % sp.length] : [0, 0, 0];
    // MEGA: everyone starts high in the sky (not on Sky Islands, where you'd miss the ground)
    const y = this.mega && !this.world.def.void ? DIVE_Y : y0;
    p.power = p.bot ? Math.random() * 45 : 45; p.robot = p.robotLand = 0;
    p.x = x; p.y = y; p.z = z; p.body = { x, y, z, vy: 0, ground: y === y0 };
    p.yaw = Math.atan2(-x, -z); p.pitch = 0;
    p.hp = p.boss ? 260 : p.bot && advanced() ? HP_MAX + Math.min(60, (this.round - 1) * 6) : maxHpOf(p.id);
    p.dead = DEAD.alive; p.slots = []; p.ammo = 0; p.slot = 0;
    if (p.boss) { p.slots = [W.axe, W.shotgun]; p.ammo = AMMO_BOX * 3; }
    if (p.id === 0) {
      const gift = [W.sword, W.gun, W.shotgun, W.sniper, W.bazooka];
      if (modOn('arsenal')) p.slots = gift.slice(0, SLOTS);
      else if (perk('start')) p.slots = [W.sword, W.pistol, W.shotgun].slice(0, perk('start'));
      if (p.slots.length) p.ammo = AMMO_BOX * (modOn('arsenal') ? 5 : 1);
    }
    this.send(p.id, { t: 'tp', x, y, z });
    this.dirtyMe.add(p.id);
  }

  /** A new round on a map: everyone starts with nothing, loot is put out, bots fill the empty seats. */
  newRound(map: number) {
    this.map = map;
    this.world = new World(map);
    this.phase = 'start';
    this.endAt = this.now() + START_SECS;
    this.fightAt = this.endAt;
    this.winner = '';
    this.projs = [];
    this.opened.clear();
    this.lucky.clear();
    this.loot.clear();
    for (const [x, y, z] of this.world.spots) {
      const r = Math.random();
      if (r < 0.15) continue;
      if (r < 0.62) this.addLoot(LOOT.weapon, pick(WEAPONS, 'ground'), x, y, z);
      else if (r < 0.88) this.addLoot(LOOT.ammo, 0, x, y, z);
      else this.addLoot(LOOT.med, 0, x, y, z);
    }
    // bots: fill up to botFill fighters
    const humans = [...this.players.values()].filter((p) => !p.bot);
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    const want = Math.max(0, this.botFill - humans.length);
    const used = new Set<string>();
    for (let i = 0; i < want; i++) {
      let name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
      while (used.has(name)) name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
      used.add(name);
      const id = this.nextBot++;
      const p = this.makePlayer(id, `${name} 🤖`, randomCharacter(), true);
      // Advanced: from round 2 there's a champion, and bots shoot straighter every round
      if (advanced()) {
        p.ai!.err *= Math.max(0.5, 1 - this.round * 0.06);
        if (i === 0 && this.round > 1) { p.boss = true; p.name = `👑 Champion ${name}`; }
      }
      this.players.set(id, p);
    }
    // everyone to a spawn point, in a shuffled order
    const order = [...this.players.values()].sort(() => Math.random() - 0.5);
    order.forEach((p, i) => this.spawn(p, i));
    this.startedWith = this.players.size;
    this.nextDrop = this.fightAt + 20;
    if (this.round > 1) offerCards(`Get ready for round ${this.round}!`, CARDS);
    this.rosterDirty = this.stateDirty = this.lootDirty = this.chestsDirty = true;
  }

  private addLoot(type: number, wi: number, x: number, y: number, z: number) {
    const l: Loot = { id: this.nextLoot++, type, w: wi, x, y, z };
    this.loot.set(l.id, l);
    this.lootDirty = true;
    return l;
  }

  /** Drops something near (x, z), on whatever's there. */
  private dropNear(type: number, wi: number, x: number, y: number, z: number, i: number, n: number) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.4, r = n > 1 ? 1.1 : 0.6;
    let lx = x + Math.cos(a) * r, lz = z + Math.sin(a) * r;
    if (this.world.blocked(lx, lz, y, 0.2)) { lx = x; lz = z; }
    this.addLoot(type, wi, lx, this.world.floorAt(lx, lz, y + 0.5), lz);
  }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    switch (m.t) {
      case 'p':
        if (p.dead) return;
        if (this.phase === 'start') { p.yaw = m.yaw; p.pitch = m.pitch; return; }
        p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch;
        p.slot = Math.max(0, Math.min(SLOTS - 1, Math.floor(m.slot) || 0));
        break;
      case 'boost':
        if (p.dead || this.phase !== 'start') return;
        { const big = m.b === 'gun', w = big ? W.bazooka : W.pistol;
          if (!p.slots.includes(w) && p.slots.length < SLOTS) p.slots.push(w);
          p.ammo = Math.min(AMMO_MAX, p.ammo + AMMO_BOX * (big ? 1 : 2)); }
        this.dirtyMe.add(p.id);
        break;
      case 'atk': {
        p.slot = Math.max(0, Math.min(SLOTS - 1, Math.floor(m.slot) || 0));
        const l = Math.hypot(m.dx, m.dy, m.dz) || 1;
        this.attack(p, m.ox, m.oy, m.oz, m.dx / l, m.dy / l, m.dz / l);
        break;
      }
      case 'open': this.openChest(p); break;
      case 'zip': if (this.mega && !p.dead) this.fx({ k: 'zip', x: p.x, y: p.y, z: p.z, a: [m.x, m.y, m.z], c: p.id }); break;
      case 'robot': this.useRobot(p, m.dx, m.dy, m.dz); break;
      case 'grab': this.grab(p, Math.max(0, Math.min(SLOTS - 1, Math.floor(m.slot) || 0))); break;
      case 'drop': {
        if (p.dead || this.phase === 'over') return;
        const s = Math.floor(m.slot);
        const wi = p.slots[s];
        if (wi === undefined) return;
        p.slots.splice(s, 1);
        this.dropNear(LOOT.weapon, wi, p.x + Math.sin(p.yaw) * 1.2, p.y, p.z + Math.cos(p.yaw) * 1.2, 0, 1);
        this.dirtyMe.add(p.id);
        break;
      }
    }
  }

  // ---------- picking things up ----------
  private chestNear(p: P, reach = 2.3) {
    let best = -1, bd = reach;
    this.world.chests.forEach(([x, y, z], i) => {
      if (this.opened.has(i)) return;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bd && Math.abs(y - p.y) < 1.6) { bd = d; best = i; }
    });
    return best;
  }

  openChest(p: P) {
    if (p.dead || this.phase !== 'fight') return;
    const i = this.chestNear(p);
    if (i < 0) return;
    this.opened.add(i);
    this.chestsDirty = true;
    const [x, y, z] = this.world.chests[i];
    // your first chest of the round is always a good one, so a bad start doesn't lose you the round
    const first = !p.bot && !this.lucky.has(p.id);
    if (first) this.lucky.add(p.id);
    const items: [number, number][] = [[LOOT.weapon, first ? pickGood() : pick(WEAPONS, 'chest')], [LOOT.ammo, 0]];
    if (first) items.push([LOOT.med, 0]);
    if (Math.random() < 0.45) items.push([LOOT.ammo, 0]);
    if (Math.random() < 0.35) items.push([LOOT.med, 0]);
    // things pop out toward whoever opened it
    const a0 = Math.atan2(p.x - x, p.z - z);
    items.forEach(([type, wi], k) => {
      const a = a0 + (k - (items.length - 1) / 2) * 0.7;
      let lx = x + Math.sin(a) * 1.3, lz = z + Math.cos(a) * 1.3;
      if (this.world.blocked(lx, lz, y, 0.2)) { lx = (x + p.x) / 2; lz = (z + p.z) / 2; }
      this.addLoot(type, wi, lx, this.world.floorAt(lx, lz, y + 0.5), lz);
    });
    this.fx({ k: 'open', x, y, z, c: i });
  }

  /** Walking over loot picks it up when there's room for it. */
  private autoPick(p: P) {
    for (const l of this.loot.values()) {
      if (Math.hypot(l.x - p.x, l.z - p.z) > 1.15 || Math.abs(l.y - p.y) > 1.4) continue;
      if (l.type === LOOT.ammo) {
        if (p.ammo >= AMMO_MAX) continue;
        p.ammo = Math.min(AMMO_MAX, p.ammo + AMMO_BOX);
      } else if (l.type === LOOT.med) {
        if (p.hp >= maxHpOf(p.id)) continue;
        p.hp = Math.min(maxHpOf(p.id), p.hp + MED_HEAL);
      } else {
        if (p.slots.includes(l.w)) {
          // a second one of something you have: its ammo is yours
          if (!WEAPONS[l.w].perBox || p.ammo >= AMMO_MAX) continue;
          p.ammo = Math.min(AMMO_MAX, p.ammo + AMMO_BOX / 2);
        } else if (p.slots.length < SLOTS) {
          p.slots.push(l.w);
          if (p.bot || p.slots.length === 1) p.slot = p.slots.length - 1;
        } else continue;
      }
      this.loot.delete(l.id);
      this.lootDirty = true;
      this.dirtyMe.add(p.id);
      this.fx({ k: 'pick', x: l.x, y: l.y, z: l.z, c: p.id });
    }
  }

  /** E with full hands: swap what you're holding for the weapon at your feet. */
  grab(p: P, slot: number) {
    if (p.dead || this.phase !== 'fight') return;
    let best: Loot | null = null, bd = 2;
    for (const l of this.loot.values()) {
      if (l.type !== LOOT.weapon || p.slots.includes(l.w)) continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d < bd && Math.abs(l.y - p.y) < 1.5) { bd = d; best = l; }
    }
    if (!best) return;
    this.loot.delete(best.id);
    if (p.slots.length < SLOTS) p.slots.push(best.w);
    else {
      const old = p.slots[slot];
      p.slots[slot] = best.w;
      this.addLoot(LOOT.weapon, old, best.x, best.y, best.z);
    }
    this.lootDirty = true;
    this.dirtyMe.add(p.id);
    this.fx({ k: 'pick', x: best.x, y: best.y, z: best.z, c: p.id });
  }

  // ---------- fighting ----------
  held(p: P) { return p.slots[p.slot] ?? W.fists; }
  weapon(p: P) { return p.robot > 0 ? ROBOT_GUN : WEAPONS[this.held(p)]; }

  // ---------- giant robots ----------
  /** Calls your robot when the meter is full, or shoots its rockets when you're in it. */
  useRobot(p: P, dx: number, dy: number, dz: number) {
    if (!this.mega || p.dead || this.phase !== 'fight') return;
    const t = this.now();
    if (p.robot > 0) {
      if (t < p.rocketsAt) return;
      p.rocketsAt = t + ROBOT.rocketCd;
      const l = Math.hypot(dx, dy, dz) || 1, sp = 34;
      for (let i = 0; i < ROBOT.rockets; i++) {
        const side = i % 2 ? 1.15 : -1.15, e = () => (Math.random() - 0.5) * 0.12;
        const vx = dx / l + e(), vy = dy / l + e() + 0.03, vz = dz / l + e();
        this.projs.push({ kind: 2, x: p.x - Math.cos(p.yaw) * side + vx * 1.4, y: p.y + 3.75, z: p.z + Math.sin(p.yaw) * side + vz * 1.4, vx: vx * sp, vy: vy * sp, vz: vz * sp, life: 3, owner: p.id, dmg: 32, splash: 3, grav: 0.5, w: W.rocket });
      }
      this.fx({ k: 'shot', x: p.x, y: p.y + 3.75, z: p.z, a: [], c: p.id });
    } else if (p.power >= 100 && !p.robotLand) {
      p.power = 0;
      p.robotLand = t + ROBOT.fall;
      this.fx({ k: 'call', x: p.x, y: p.y, z: p.z, c: p.id });
      this.dirtyMe.add(p.id);
    }
  }

  private robotTick(p: P, t: number, dt: number) {
    const was = Math.floor(p.power);
    if (!p.robot && !p.robotLand) p.power = Math.min(100, p.power + dt * (p.bot ? 0.9 : 1.6));
    if (!p.bot && Math.floor(p.power) !== was) this.dirtyMe.add(p.id);
    if (p.robotLand && t >= p.robotLand) {
      // it lands around you: everyone too close gets thrown back
      p.robotLand = 0;
      this.explode(p.x, p.y + 0.3, p.z, 5, 60, p.id, W.rocket, false);
      p.robot = ROBOT.hp;
      p.robotEnd = t + ROBOT.secs;
      p.rocketsAt = t + 0.8;
      this.send(-1, { t: 'feed', text: `${p.name} called a 🤖 GIANT ROBOT` });
    }
    if (p.robot > 0 && t >= p.robotEnd) this.robotDone(p);
  }

  /** The robot is used up: it blows, and you pop out of the top. */
  private robotDone(p: P) {
    p.robot = 0;
    this.explode(p.x, p.y + 1.5, p.z, 4, 45, p.id, W.rocket, false);
    if (p.bot) { p.body.vy = 11; p.body.ground = false; } else this.send(p.id, { t: 'kb', vx: 0, vy: 11, vz: 0 });
    this.dirtyMe.add(p.id);
  }


  attack(p: P, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    if (p.dead || this.phase !== 'fight') return;
    const t = this.now();
    const wi = this.held(p), wp = this.weapon(p);
    if (t < p.cd - 0.05 || p.robotLand) return;
    if (wp.perBox) {
      if (p.ammo < shotCost(wp) - 1e-6) {
        if (!p.bot && t > p.noAmmoMsg) { p.noAmmoMsg = t + 2; this.send(p.id, { t: 'msg', text: 'Out of ammo! Find an 📦 ammo box or open a chest.' }); }
        p.cd = t + 0.3;
        return;
      }
      if (!(p.id === 0 && modOn('ammo'))) p.ammo -= shotCost(wp) * (p.id === 0 ? Math.pow(0.75, perk('ammo')) : 1);
      this.dirtyMe.add(p.id);
    }
    p.cd = t + wp.cd * quickness(p.id) * (p.bot && modOn('sleepy') ? 2.5 : 1);
    p.swing++;
    p.lastShot = t;
    if (p.robot > 0) { ox = p.x + dx * 1.6; oy = p.y + ROBOT.gun; oz = p.z + dz * 1.6; }
    else if (Math.hypot(ox - p.x, oz - p.z) > 2 || Math.abs(oy - p.y - 1.4) > 1.5) { ox = p.x; oy = p.y + 1.45; oz = p.z; }
    if (wp.kind === 'melee') this.melee(p, wp, dx, dz);
    else if (wp.kind === 'hit') this.hitscan(p, wp, ox, oy, oz, dx, dy, dz);
    else if (wp.kind === 'flame') this.flame(p, wp, ox, oy, oz, dx, dy, dz);
    else {
      const kind = wi === W.crossbow ? 0 : wi === W.bazooka ? 1 : 2;
      this.projs.push({ kind, x: ox + dx * 0.6, y: oy + dy * 0.6, z: oz + dz * 0.6, vx: dx * wp.speed, vy: dy * wp.speed, vz: dz * wp.speed, life: 4, owner: p.id, dmg: wp.dmg, splash: wp.splash, grav: kind === 0 ? 7 : 0.5, w: wi });
    }
  }

  /** Where a ray first meets a person (not `skip`), as [distance, person]. */
  private rayPeople(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip: number): [number, P | null] {
    let best = max, who: P | null = null;
    for (const q of this.players.values()) {
      if (q.id === skip || q.dead) continue;
      const easy = skip === 0 ? easyHit() : 0;
      const R = q.robot > 0 ? ROBOT.r : 0.45 + easy, tall = q.robot > 0 ? ROBOT.h : PLAYER_H + 0.1 + easy;
      // a standing cylinder: solve in x/z, then check the height
      const fx = ox - q.x, fz = oz - q.z;
      const a = dx * dx + dz * dz, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - R * R;
      let tHit = -1;
      if (a > 1e-9) {
        const disc = b * b - 4 * a * c;
        if (disc < 0) continue;
        const s = Math.sqrt(disc);
        const t0 = (-b - s) / (2 * a), t1 = (-b + s) / (2 * a);
        for (const tt of [t0, t1]) {
          if (tt < 0) continue;
          const y = oy + dy * tt;
          if (y > q.y && y < q.y + tall) { tHit = tt; break; }
        }
      } else if (c < 0) tHit = Math.max(0, (dy > 0 ? q.y - oy : q.y + tall - oy) / dy);
      if (tHit >= 0 && tHit < best) { best = tHit; who = q; }
    }
    return [best, who];
  }

  private hitscan(p: P, wp: Weapon, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const ends: number[] = [];
    for (let i = 0; i < wp.pellets; i++) {
      let ex = dx, ey = dy, ez = dz;
      if (wp.spread) {
        ex += (Math.random() - 0.5) * 2 * wp.spread; ey += (Math.random() - 0.5) * 2 * wp.spread; ez += (Math.random() - 0.5) * 2 * wp.spread;
        const l = Math.hypot(ex, ey, ez); ex /= l; ey /= l; ez /= l;
      }
      const wall = this.world.ray(ox, oy, oz, ex, ey, ez, wp.range);
      const [t, who] = this.rayPeople(ox, oy, oz, ex, ey, ez, wall, p.id);
      if (who) this.hurt(who, wp.dmg * (wp.id === 'sniper' && oy + ey * t > who.y + 1.45 ? 1.5 : 1), p, wp);
      ends.push(ox + ex * t, oy + ey * t, oz + ez * t);
    }
    this.fx({ k: 'shot', x: ox, y: oy, z: oz, a: ends.map((v) => Math.round(v * 100) / 100), c: p.id });
  }

  private melee(p: P, wp: Weapon, dx: number, dz: number) {
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const hits: [number, P][] = [];
    for (const q of this.players.values()) {
      if (q.id === p.id || q.dead) continue;
      const ox = q.x - p.x, oz = q.z - p.z, d = Math.hypot(ox, oz);
      if (d > wp.range + (q.robot > 0 ? 1.1 : 0.35) || Math.abs(q.y - p.y) > 1.8) continue;
      if (d > 0.5 && (ox * dx + oz * dz) / d < 0.3) continue;
      hits.push([d, q]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    for (const [, q] of hits.slice(0, wp.id === 'axe' ? 3 : wp.id === 'sword' ? 2 : 1)) {
      this.hurt(q, wp.dmg, p, wp);
      if (q.bot) { const d = Math.hypot(q.x - p.x, q.z - p.z) || 1; this.pushBot(q, ((q.x - p.x) / d) * 0.5, ((q.z - p.z) / d) * 0.5); }
    }
    this.fx({ k: 'swing', x: p.x, y: p.y, z: p.z, c: p.id });
  }

  private flame(p: P, wp: Weapon, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    for (const q of this.players.values()) {
      if (q.id === p.id || q.dead) continue;
      const vx = q.x - ox, vy = q.y + 1 - oy, vz = q.z - oz, d = Math.hypot(vx, vy, vz);
      if (d > wp.range || d < 0.01) continue;
      if ((vx * dx + vy * dy + vz * dz) / d < Math.cos(0.32)) continue;
      if (this.world.ray(ox, oy, oz, vx / d, vy / d, vz / d, d) < d - 0.3) continue;
      this.hurt(q, wp.dmg, p, wp);
    }
  }

  private pushBot(q: P, dx: number, dz: number) {
    if (!this.world.blocked(q.body.x + dx, q.body.z + dz, q.body.y)) { q.body.x += dx; q.body.z += dz; q.x = q.body.x; q.z = q.body.z; }
  }

  private hurt(q: P, dmg: number, by: P | null, wp: Weapon | null, quiet = false, cause = '') {
    if (q.dead || this.phase !== 'fight') return;
    if (by && by.id !== q.id) {
      if (by.id === 0) dmg *= (1 + perk('dmg') * 0.2) * (modOn('mega') ? 4 : 1);
      if (by.boss) dmg *= 1.35;
    }
    if (q.id === 0 && this.phase === 'fight') { if (modOn('god')) return; dmg *= Math.pow(0.86, perk('skin')); }
    dmg = Math.round(dmg);
    if (this.mega && by && by.id !== q.id && !by.robot && !by.robotLand) { by.power = Math.min(100, by.power + dmg * 0.4); this.dirtyMe.add(by.id); }
    if (q.robot > 0) {
      // the robot takes it, and the driver is safe until it breaks
      q.robot -= dmg;
      if (!quiet) this.fx({ k: 'hit', x: q.x, y: q.y + 3, z: q.z, r: dmg, c: q.id });
      if (by && q.ai && by.id !== q.id) q.ai.target = by.id;
      if (q.robot <= 0) this.robotDone(q);
      return;
    }
    q.hp -= dmg;
    if (!quiet) this.fx({ k: 'hit', x: q.x, y: q.y + 1.3, z: q.z, r: dmg, c: q.id });
    if (by && q.bot && q.ai && by.id !== q.id) q.ai.target = by.id; // bots fight back
    if (q.hp > 0) return;
    q.hp = 0;
    q.dead = DEAD.out;
    q.robotLand = 0;
    // everything they had falls on the ground
    const drops: [number, number][] = q.slots.map((wi) => [LOOT.weapon, wi]);
    for (let a = q.ammo; a >= AMMO_BOX * 0.5 && drops.length < 9; a -= AMMO_BOX) drops.push([LOOT.ammo, 0]);
    drops.forEach(([type, wi], i) => this.dropNear(type, wi, q.x, q.y, q.z, i, drops.length));
    q.slots = []; q.ammo = 0;
    this.dirtyMe.add(q.id);
    const place = this.alive() + 1;
    if (by && by.id !== q.id) {
      by.kills++;
      if (by.id === 0) { gameEvent('ko'); if (!by.dead) by.hp = Math.min(maxHpOf(0), by.hp + perk('vamp') * 25); }
      this.dirtyMe.add(by.id);
      this.send(-1, { t: 'feed', text: `${by.name} ${wp?.icon ?? '💥'} ${q.name}` });
    } else this.send(-1, { t: 'feed', text: by ? `${q.name} 💥 (oops)` : `${q.name} ${cause || '💀'}` });
    this.send(q.id, { t: 'out', place, by: by && by.id !== q.id ? by.name : '' });
    this.fx({ k: 'ko', x: q.x, y: q.y, z: q.z, c: q.id });
    this.stateDirty = true;
  }

  private explode(x: number, y: number, z: number, r: number, dmg: number, owner: number, wi: number, self = true) {
    this.fx({ k: 'boom', x, y, z, r });
    const by = this.players.get(owner) ?? null;
    for (const q of [...this.players.values()]) {
      if (q.dead || (q.id === owner && (!self || q.robot > 0))) continue;
      const d = Math.hypot(q.x - x, q.y + (q.robot > 0 ? 2 : 0.9) - y, q.z - z);
      if (d >= r) continue;
      const k = 1 - (d / r) * 0.6;
      this.hurt(q, dmg * k * (q.id === owner ? 0.4 : 1), by, WEAPONS[wi]);
      // a little blast push (rocket jumps!)
      const l = Math.max(0.5, d);
      if (q.robot > 0) continue; // too heavy to push
      const push = 7 * k;
      if (q.bot) { q.body.vy = Math.max(q.body.vy, push * 0.9); q.body.ground = false; }
      else this.send(q.id, { t: 'kb', vx: ((q.x - x) / l) * push, vy: push * 0.9, vz: ((q.z - z) / l) * push });
    }
  }

  // ---------- the round ----------
  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'start' && t >= this.endAt) {
      this.phase = 'fight';
      this.fightAt = t;
      this.startedWith = this.alive();
      this.stateDirty = true;
    }
    if (this.phase === 'over' && t >= this.endAt) {
      let m = this.nextMap;
      if (m < 0) do m = Math.floor(Math.random() * MAPS.length); while (m === this.map && MAPS.length > 1);
      this.nextMap = -1;
      this.round++;
      for (const p of this.players.values()) p.kills = 0;
      this.newRound(m);
    }
    if (this.phase === 'fight') {
      // only bots left? The storm hurries in, so knocked-out players aren't stuck waiting
      if (this.humans() > 0 && ![...this.players.values()].some((p) => !p.bot && p.dead === DEAD.alive)) {
        this.fightAt -= dt * HURRY;
        if (t - this.hurrySent > 1) { this.hurrySent = t; this.stateDirty = true; }
      }
      const [r0t, r1t, r0, r1] = this.ring();
      const ringR = t < r0t ? r0 : t > r1t ? r1 : r0 + (r1 - r0) * ((t - r0t) / (r1t - r0t));
      for (const p of this.players.values()) {
        if (p.dead) continue;
        if (p.bot) this.botTick(p, t, dt);
        if (this.mega) this.robotTick(p, t, dt);
        this.autoPick(p);
        // the storm, lava, and falling off the world
        let cause = '';
        if (p.id === 0) { if (modOn('god') && p.y >= -25) { p.hp = Math.max(p.hp, 1); continue; } if (perk('regen')) p.hp = Math.min(maxHpOf(0), p.hp + perk('regen') * dt); }
        if (p.robot > 0) { if (Math.hypot(p.x, p.z) > ringR) p.robotEnd -= dt * 2; if (p.y < -25) p.robot = 0; else continue; }
        if (Math.hypot(p.x, p.z) > ringR) { p.hp -= (t > r1t ? STORM.lateDps : STORM.dps) * (p.id === 0 ? 1 - perk('storm') * 0.35 : 1) * dt; cause = '🌪️ storm'; }
        const zn = this.world.zoneAt(p.x, p.z, p.y);
        if (zn?.kind === 'lava') { p.hp -= 22 * dt; cause = '🌋 lava'; }
        if (p.y < -25) { p.hp = 0; cause = '☁️ fell off'; }
        if (p.hp <= 0 && !p.dead) { p.hp = 0.01; this.hurt(p, 1, null, null, true, cause); }
      }
      this.projTick(dt);
      // Advanced: a crate with something strong lands inside the storm ring every so often
      if (advanced() && t > this.nextDrop) {
        this.nextDrop = t + 28;
        const a = Math.random() * Math.PI * 2, d = Math.random() * Math.min(ringR, this.world.half) * 0.6;
        const x = Math.cos(a) * d, z = Math.sin(a) * d, y = this.world.floorAt(x, z, 40);
        if (y > -20) {
          this.dropNear(LOOT.weapon, [W.bazooka, W.rocket, W.flamethrower, W.sniper][Math.floor(Math.random() * 4)], x, y, z, 0, 3);
          this.dropNear(LOOT.ammo, 0, x, y, z, 1, 3);
          this.dropNear(LOOT.med, 0, x, y, z, 2, 3);
          this.fx({ k: 'boom', x, y: y + 0.5, z, r: 1.5 });
          this.toast('🎁 Supply drop! Something strong just landed.');
        }
      }
      const alive = this.alive();
      if ((alive <= 1 && this.startedWith >= 2) || (alive === 0)) {
        const w = [...this.players.values()].find((p) => !p.dead);
        this.phase = 'over';
        this.endAt = t + OVER_SECS;
        this.winner = w?.name ?? '';
        if (w?.id === 0) gameEvent('win');
        this.send(-1, { t: 'over', winner: this.winner, id: w?.id ?? -1 });
        this.stateDirty = true;
      }
    }
    if (this.stateDirty || t - this.lastState > 1) {
      this.stateDirty = false;
      this.lastState = t;
      this.send(-1, { t: 'state', phase: this.phase, map: this.map, endAt: this.endAt, round: this.round, ring: this.ring(), alive: this.alive(), winner: this.winner, mega: this.mega });
    }
    if (this.rosterDirty) {
      this.rosterDirty = false;
      this.send(-1, { t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.look, p.bot ? 1 : 0]) });
    }
    if (this.lootDirty) {
      this.lootDirty = false;
      const ls: number[] = [];
      const r = (v: number) => Math.round(v * 100);
      for (const l of this.loot.values()) ls.push(l.id, l.type, l.w, r(l.x), r(l.y), r(l.z));
      this.send(-1, { t: 'loot', ls });
    }
    if (this.chestsDirty) {
      this.chestsDirty = false;
      this.send(-1, { t: 'chests', open: [...this.opened] });
    }
    for (const id of this.dirtyMe) {
      const p = this.players.get(id);
      if (p && !p.bot) this.send(id, { t: 'me', slots: [...p.slots], ammo: p.ammo, kills: p.kills, power: Math.floor(p.power) });
    }
    this.dirtyMe.clear();
  }

  private projTick(dt: number) {
    for (const q of this.projs) {
      q.life -= dt;
      q.vy -= q.grav * dt;
      const steps = 4;
      for (let s = 0; s < steps && q.life > 0; s++) {
        q.x += (q.vx * dt) / steps; q.y += (q.vy * dt) / steps; q.z += (q.vz * dt) / steps;
        if (this.world.solid(q.x, q.y, q.z) || q.y < -30) { this.land(q); break; }
        let hitP: P | null = null;
        const easy = q.owner === 0 ? easyHit() : 0;
        for (const p of this.players.values()) {
          if (p.id === q.owner || p.dead) continue;
          if (Math.hypot(p.x - q.x, p.z - q.z) < (p.robot > 0 ? ROBOT.r : 0.5 + easy) && q.y > p.y && q.y < p.y + (p.robot > 0 ? ROBOT.h : PLAYER_H + 0.1 + easy)) { hitP = p; break; }
        }
        if (hitP) {
          if (q.splash) this.land(q);
          else { this.hurt(hitP, q.dmg, this.players.get(q.owner) ?? null, WEAPONS[q.w]); q.life = 0; }
          break;
        }
      }
      if (q.life <= 0 && q.splash && !(q as Proj & { done?: boolean }).done) this.land(q);
    }
    this.projs = this.projs.filter((q) => q.life > 0);
  }

  private land(q: Proj) {
    if ((q as Proj & { done?: boolean }).done) return;
    (q as Proj & { done?: boolean }).done = true;
    q.life = 0;
    if (q.splash) this.explode(q.x - q.vx * 0.004, q.y - q.vy * 0.004 + 0.1, q.z - q.vz * 0.004, q.splash, q.dmg, q.owner, q.w);
  }

  // ---------- bots ----------
  private sees(a: P, b: P) {
    const ox = a.x, oy = a.y + 1.5, oz = a.z;
    const dx = b.x - ox, dy = b.y + 1.3 - oy, dz = b.z - oz, d = Math.hypot(dx, dy, dz);
    if (d < 0.01) return true;
    return this.world.ray(ox, oy, oz, dx / d, dy / d, dz / d, d) >= d - 0.2;
  }

  /** The best slot for a fight at this distance, or -1 for fists. */
  private botWeapon(p: P, dist: number) {
    let best = -1, score = 0;
    p.slots.forEach((wi, i) => {
      const wp = WEAPONS[wi];
      if (wp.perBox && p.ammo < shotCost(wp)) return;
      if (dist > wp.range * 0.9) return;
      let s = wp.dmg * wp.pellets / wp.cd;
      if (wp.kind === 'melee') s = dist < wp.range + 0.3 ? s * 1.4 : s * 0.15;
      if (wp.splash && dist < 4) s *= 0.2; // don't blow yourself up
      if (wp.kind === 'flame' && dist > wp.range) s = 0;
      if (s > score) { score = s; best = i; }
    });
    return best;
  }

  private botTick(p: P, t: number, dt: number) {
    const ai = p.ai!;
    const wd = this.world;
    // MEGA: still falling out of the sky
    if (this.mega && p.body.y > 8 && !p.body.ground) {
      step(wd, p.body, 0, 0, false, 0, dt);
      p.body.vy = Math.max(-DIVE_FALL, p.body.vy);
      p.y = p.body.y;
      return;
    }
    // think a few times a second
    if (t >= ai.think) {
      ai.think = t + 0.25 + Math.random() * 0.1;
      // who to fight: whoever is hitting us, else the closest one we can see
      let target = this.players.get(ai.target);
      if (!target || target.dead || Math.hypot(target.x - p.x, target.z - p.z) > 50) target = undefined;
      if (!target) {
        let bd = 32;
        for (const q of this.players.values()) {
          if (q.id === p.id || q.dead) continue;
          const d = Math.hypot(q.x - p.x, q.z - p.z);
          if (d < bd && this.sees(p, q)) { bd = d; target = q; }
        }
        if (target && target.id !== ai.target) ai.seenAt = t;
      }
      ai.target = target?.id ?? -1;
      const armed = p.slots.some((wi) => { const wp = WEAPONS[wi]; return !wp.perBox || p.ammo >= shotCost(wp) * 3; });
      const hasGun = p.slots.some((wi) => WEAPONS[wi].perBox > 0);
      // what to go get: weapons first, then ammo for the guns we have, then health
      let goal: [number, number] | null = null, gd = armed ? 14 : 40;
      ai.chest = -1;
      for (const l of this.loot.values()) {
        const want = l.type === LOOT.weapon ? !p.slots.includes(l.w) && p.slots.length < SLOTS
          : l.type === LOOT.ammo ? hasGun && p.ammo < AMMO_BOX * 2 : p.hp < 60;
        if (!want) continue;
        const d = Math.hypot(l.x - p.x, l.z - p.z) + Math.abs(l.y - p.y) * 3;
        if (d < gd) { gd = d; goal = [l.x, l.z]; }
      }
      this.world.chests.forEach(([x, y, z], i) => {
        if (this.opened.has(i)) return;
        const d = Math.hypot(x - p.x, z - p.z) + Math.abs(y - p.y) * 3 - 3; // chests are worth a little detour
        if (d < gd) { gd = d; goal = [x, z]; ai.chest = i; }
      });
      const [r0t, r1t, r0, r1] = this.ring();
      const ringR = t < r0t ? r0 : t > r1t ? r1 : r0 + (r1 - r0) * ((t - r0t) / (r1t - r0t));
      const inStorm = Math.hypot(p.x, p.z) > ringR - 3;
      if (inStorm) { goal = [0, 0]; ai.chest = -1; }
      else if (target && (armed || Math.hypot(target.x - p.x, target.z - p.z) < 10)) {
        const d = Math.hypot(target.x - p.x, target.z - p.z);
        const slot = this.botWeapon(p, d);
        const wp = slot >= 0 ? WEAPONS[p.slots[slot]] : WEAPONS[W.fists];
        p.slot = slot >= 0 ? slot : Math.max(0, p.slots.length);
        const melee = wp.kind === 'melee' || wp.kind === 'flame';
        const want = melee ? 0.8 : wp.id === 'sniper' ? 25 : wp.id === 'shotgun' ? 6 : 12;
        const ax = (target.x - p.x) / (d || 1), az = (target.z - p.z) / (d || 1);
        // close in or back off, and strafe side to side
        if (t > ai.strafeT) { ai.strafeT = t + 0.8 + Math.random() * 1.4; ai.strafe = Math.random() < 0.5 ? -1 : 1; }
        const toward = d > want + 2 ? 1 : d < want - 2 && !melee ? -0.7 : 0;
        const side = melee && d < 3 ? 0 : ai.strafe * 0.8;
        goal = [p.x + (ax * toward - az * side) * 4, p.z + (az * toward + ax * side) * 4];
        ai.chest = -1;
      } else if (!goal) {
        // wander toward the middle-ish
        if (Math.hypot(ai.goalX - p.x, ai.goalZ - p.z) < 2 || (ai.goalX === 0 && ai.goalZ === 0)) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * Math.min(ringR, wd.half) * 0.6;
          ai.goalX = Math.cos(a) * r; ai.goalZ = Math.sin(a) * r;
        }
        goal = [ai.goalX, ai.goalZ];
      }
      if (goal) { ai.goalX = goal[0]; ai.goalZ = goal[1]; }
      // stuck? go a different way for a moment
      if (Math.hypot(p.x - ai.lastX, p.z - ai.lastZ) < 0.15) ai.stuckT += 0.3; else ai.stuckT = 0;
      ai.lastX = p.x; ai.lastZ = p.z;
      if (ai.stuckT > 0.9) { ai.detour = Math.random() * Math.PI * 2; ai.detourT = t + 1 + Math.random(); ai.stuckT = 0; }
      if (ai.chest >= 0) {
        const [cx, cy, cz] = this.world.chests[ai.chest];
        if (Math.hypot(cx - p.x, cz - p.z) < 2 && Math.abs(cy - p.y) < 1.5) this.openChest(p);
      }
    }
    // move
    let mx = ai.goalX - p.x, mz = ai.goalZ - p.z;
    const ml = Math.hypot(mx, mz);
    if (ml > 0.4) { mx /= ml; mz /= ml; } else mx = mz = 0;
    if (t < ai.detourT) { mx = Math.sin(ai.detour); mz = Math.cos(ai.detour); }
    let jump = false;
    if (mx || mz) {
      const ahead = (a: number) => {
        const c = Math.cos(a), s = Math.sin(a);
        const vx = mx * c - mz * s, vz = mx * s + mz * c;
        return { vx, vz, blocked: wd.blocked(p.body.x + vx * 0.8, p.body.z + vz * 0.8, p.body.y) || !!(wd.zoneAt(p.body.x + vx * 1.5, p.body.z + vz * 1.5, p.body.y)?.kind === 'lava') || (wd.def.void && wd.floorAt(p.body.x + vx * 1.2, p.body.z + vz * 1.2, p.body.y) < p.body.y - 3) };
      };
      let dir = ahead(0);
      if (dir.blocked) {
        // a low thing: jump it; otherwise steer around
        if (!wd.blocked(p.body.x + mx * 0.8, p.body.z + mz * 0.8, p.body.y + 1.1) && !wd.def.void) jump = true;
        else for (const a of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) { const d2 = ahead(a * (ai.strafe || 1)); if (!d2.blocked) { dir = d2; break; } }
      }
      mx = dir.vx; mz = dir.vz;
      if (dir.blocked && !jump) mx = mz = 0;
    }
    step(wd, p.body, mx, mz, jump, PLAYER_SPEED * (modOn('sleepy') ? 0.5 : 0.92), dt);
    if (p.robot > 0 && jump && p.body.vy > 0 && !p.body.ground) p.body.vy = Math.max(p.body.vy, 9);
    p.x = p.body.x; p.y = p.body.y; p.z = p.body.z;
    // face and shoot
    const target = this.players.get(ai.target);
    if (target && !target.dead) {
      const dx = target.x - p.x, dy = target.y + 1.1 - (p.y + 1.45), dz = target.z - p.z, d = Math.hypot(dx, dz);
      p.yaw = Math.atan2(dx, dz);
      p.pitch = Math.atan2(dy, d);
      const wp = this.weapon(p);
      const inRange = d < wp.range + (wp.kind === 'melee' ? 0.3 : 0);
      if (inRange && t - ai.seenAt > 0.6 && t >= p.cd && this.sees(p, target)) {
        const e = ai.err * (wp.kind === 'melee' ? 0 : 1) * (1 + d / 40);
        // aim a little ahead for slow things, with some wobble
        let ax = dx, ay = dy, az = dz;
        if (wp.kind === 'proj') { const lead = d / wp.speed; ay += 0.5 * (wp.id === 'crossbow' ? 7 : 0.5) * lead * lead; }
        const l = Math.hypot(ax, ay, az) || 1;
        ax = ax / l + (Math.random() - 0.5) * 2 * e; ay = ay / l + (Math.random() - 0.5) * 2 * e; az = az / l + (Math.random() - 0.5) * 2 * e;
        this.attack(p, p.x, p.y + 1.45, p.z, ax, ay, az);
        // bots get robots too, but never more than two at a time
        if (this.mega && (p.robot > 0 ? t >= p.rocketsAt && d > 5 : p.power >= 100)) {
          let n = 0;
          for (const q of this.players.values()) if (q.bot && (q.robot > 0 || q.robotLand)) n++;
          if (p.robot > 0 || n < 2) this.useRobot(p, ax, ay - (p.robot > 0 ? 2.2 / Math.max(6, d) : 0), az);
        }
      }
    } else if (mx || mz) { p.yaw = Math.atan2(mx, mz); p.pitch = 0; }
  }

  snapshot(): ToFriend {
    const r = (v: number) => Math.round(v * 100);
    const ps: number[] = [];
    for (const p of this.players.values()) ps.push(p.id, r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.pitch), Math.ceil(p.hp), this.held(p), p.swing, p.dead);
    const pr: number[] = [];
    for (const q of this.projs) pr.push(q.kind, r(q.x), r(q.y), r(q.z), r(Math.atan2(q.vx, q.vz)), r(Math.atan2(q.vy, Math.hypot(q.vx, q.vz))));
    if (!this.mega) return { t: 's', time: this.now(), ps, pr };
    const rb: number[] = [];
    for (const p of this.players.values()) if (!p.dead && (p.robot > 0 || p.robotLand)) rb.push(p.id, p.robot > 0 ? Math.ceil(p.robot) : -1);
    return { t: 's', time: this.now(), ps, pr, rb };
  }
}
