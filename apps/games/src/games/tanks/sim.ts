// Tanks rules. The host's game runs these (bullets, shapes, XP, levels, upgrades, bots) and sends everyone the
// result. Each player drives their own tank and tells the host where it is and which way it aims; the host
// decides everything else.
import {
  DEFAULT_BOTS, FFA, FREE_SUPERS, KILL_XP_MAX, KILL_XP_MIN, LOBBY, MAX_BOTS, PERM_MAX, SHAPES, STATS, SUPERS,
  SUPER_EVERY, SUPER_MAX_AGAIN, TANK_R, TEAMS, TS, BOSS_SUPERS, REMY_DPS,
  BUBBLE_SECS, GADGETS, TOWER_CAP, TOWER_DIA, TOWER_PAY, TOWER_RANGE, TOWER_SECS, TURRET_RANGE, TURRET_SECS, WAVE_R, gadgetOf, sideKey,
  nameCode, needFor, statsFor, statsOf, superIndex, totalXp,
  type Build, type GadgetKey, type Mode, type NameCode, type PerkKey, type StatKey, type SuperKey, type TankStats, type Zone,
} from './data';
import {
  LOBBY_H, LOBBY_RING, LOBBY_SPAWN, LOBBY_W, LOBBY_WALL, TEAMROOM_SPAWN, blocksNear, clearLine, findSpawn, isArena, makeArena, makeLobby, move, solidAt, spawnArea, type GameMap,
} from './map';
import { advanced, gameEvent, modOn, resetPerks } from '../../hub/mods/state';
import { CARD_EVERY, TITAN_EVERY, tankCard, titan, tuned } from './advanced';
import { Crowd, type Place, type Walker } from '../../hub/crowd';
import { personName } from '../../hub/people';
import { packLook, randomLook, unpackLook } from './look';

export interface Tank {
  id: number; name: string; bot: boolean;
  /** Owen's secret names (see nameCode in data.ts). */
  code: NameCode;
  /** Paint, pattern, treads and hat from Customize (see look.ts), packed into one number. */
  look: number;
  zone: Zone; team: number;
  x: number; y: number; a: number; ta: number; tp: number;
  alive: boolean; diedAt: number; killer: string;
  hp: number; level: number; xp: number; points: number; picks: number;
  build: Build; st: TankStats; perks: PerkKey[];
  /** Permanent upgrades from the shop, and the super upgrades this player bought (bots can use them all). */
  perm: Partial<Record<StatKey, number>>; unlocked: SuperKey[];
  /** The first super upgrade picked: it decides how the gun and bullets look. */
  first: SuperKey;
  nextShot: number; firing: boolean;
  lastHurt: number; burnUntil: number; burnDps: number; burnBy: number; burnKind: number; iceUntil: number; iceSlow: number; stunUntil: number;
  kills: number;
  /** The special move this tank picked, when it's ready again, and how long the Bubble lasts. */
  gadget: GadgetKey; gadgetAt: number; bubbleUntil: number;
  /** Advanced mode's giant: lots of health and shoots all around. It's gone for good once you beat it. */
  titan?: boolean;
  ai: { think: number; target: number; block: number; wander: number; stuck: number; lx: number; ly: number; strafe: number; hunt: boolean; huntUntil: number; tower: number; flee: boolean; dodge: number; dodgeUntil: number };
}

export interface Bullet {
  id: number; zone: Zone; owner: number; team: number;
  x: number; y: number; vx: number; vy: number; r: number; r0: number;
  dmg: number; dist: number; max: number; pierce: number; hit: number[];
  seek: boolean; target: number; retarget: number;
  /** The shooter's numbers when it was fired (fire, ice, splash, bounce…). */
  st: TankStats;
  age: number; base: number; bounce: number; split: boolean; back: boolean;
  /** Wall bounces left (Owen's secret name). */
  edge: number;
  /** Mines: stopped and waiting until this time (0 = still flying). */
  mineUntil: number;
  look: number;
}

export interface Fx {
  k: 'boom' | 'hit' | 'blk' | 'lvl' | 'super' | 'dia' | 'kill' | 'toast' | 'push' | 'beam' | 'zap' | 'pop' | 'cap' | 'wave';
  x?: number; y?: number; to?: number; z?: number; n?: number; text?: string; dx?: number; dy?: number;
  /** beams and zaps: the far end, and whose they are (for the color) */
  x2?: number; y2?: number; team?: number; owner?: number;
}

export interface MeInfo {
  lv: number; xp: number; need: number; pts: number; pend: number;
  ups: Build['ups']; sup: Build['supers'];
  alive: boolean; killer: string; kills: number; team: number; tp: number; x: number; y: number;
  /** Speed multiplier right now (ice slows you, a Stun Gun stops you). */
  sp: number; speed: number;
  mode: Mode; rail: boolean;
  /** Gadget picked, and seconds until it's ready. */
  gad: GadgetKey; gcd: number;
}

export type ToHost =
  | { t: 'hello'; name: string; look?: number; perks: PerkKey[]; perm?: Partial<Record<StatKey, number>>; sup?: SuperKey[]; gad?: GadgetKey }
  | { t: 'me'; x: number; y: number; a: number; ta: number; f: 0 | 1; tp: number }
  | { t: 'go'; z: Zone; team?: number }
  | { t: 'up'; k: StatKey }
  | { t: 'super'; k: SuperKey }
  | { t: 'respawn' }
  | { t: 'gadget' }
  | { t: 'perks'; perks: PerkKey[]; perm?: Partial<Record<StatKey, number>>; sup?: SuperKey[]; gad?: GadgetKey };

export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: [number, string, number, number?][] }
  | { t: 's'; time: number; z: Zone; seed: number; T: number[][]; B: number[][]; me: MeInfo | null; cnt: number[];
      /** Towers in map order: [owner side, side taking it, how far 0-1, gun angle]. Mini turrets: [x, y, gun angle, team, owner]. */
      W: number[][]; U: number[][] }
  | { t: 'blk'; z: Zone; seed: number; l: number[] }
  | { t: 'fx'; list: Fx[] };

// tank flags in snapshots
export const F_BURN = 1, F_ICE = 2, F_SHIELD = 4, F_GOLD = 8, F_DEAD = 16, F_SHOWER = 32, F_CRUSH = 64, F_FIRE = 128, F_ICEGUN = 256, F_SEEK = 512, F_BOT = 1024, F_STUN = 2048, F_POISON = 4096, F_GUARD = 8192, F_BUBBLE = 16384;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const angTo = (a: number, b: number) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
/** Too many bullets at once slows phones down, so past this new ones aren't made. */
const BULLET_CAP = 2500;
/** Most lasers one railgun shot can fire (picking Railgun again adds one each time). */
const RAIL_CAP = 24;

const emptyAi = () => ({ think: 0, target: -1, block: -1, wander: Math.random() * Math.PI * 2, stuck: 0, lx: 0, ly: 0, strafe: Math.random() < 0.5 ? 1 : -1, hunt: false, huntUntil: 0, tower: -1, flee: false, dodge: 0, dodgeUntil: 0 });

export interface Tower {
  /** Side that owns it, side taking it (see sideKey), and how far along that is (0 to 1). */
  own: number; by: number; prog: number;
  /** The tank that took it: its kills count for them. */
  who: number; ta: number; next: number; pay: number;
}
interface Turret { x: number; y: number; ta: number; team: number; owner: number; until: number; next: number; st: TankStats }

/** Plain numbers for a gun that shoots by itself. */
const autoStats = (dmg: number, range: number): TankStats => ({ ...statsOf({ ups: {}, supers: {}, perks: [] }), dmg, range: range + 60, bspeed: 470, bsize: 7, auto: true });

/** The level you drive again at after a knockout. */
export const keptLevel = (level: number) => Math.max(1, Math.floor(level / 2));

interface Arena { towers: Tower[]; turrets: Turret[]; map: GameMap; changed: Set<number>; dirty: number[]; respawn: { i: number; at: number }[]; burning: { i: number; until: number; dps: number; by: number }[] }

export class Host {
  tanks = new Map<number, Tank>();
  bullets: Bullet[] = [];
  lobby = makeLobby();
  arenas = new Map<Zone, Arena>();
  seed = (Math.random() * 1e9) | 0;
  time = 0;
  rosterDirty = true;
  /** Players who just went into an arena and need its shape list. */
  needBlocks = new Set<number>();
  /** Tim's page: Good (choose only 1 super upgrade) or Messed up (the first version). The host picks before starting. */
  mode: Mode = 'good';
  /** Tim's page: "you choose how many bots (0-100)". */
  botCount = DEFAULT_BOTS;
  private fx: Fx[] = [];
  private nextId = 1;
  private nextWalker = 5000;
  /** Tim: 17 to 20 computer players in space all the time (28 to 33 when there is no school), who look at the shop, chat, practice and go into the portals. */
  readonly crowd: Crowd<number>;
  private nextBullet = 1;
  private fillAt = 0;
  private titanAt = 40;

  constructor(opts?: { mode?: Mode; bots?: number }) {
    if (opts?.mode) this.mode = opts.mode;
    if (opts?.bots != null) this.botCount = Math.max(0, Math.min(MAX_BOTS, Math.round(opts.bots)));
    const wall = LOBBY_WALL * TS, room = (w: Walker<number> | null) => !!w && w.x > wall;
    this.crowd = new Crowd<number>({
      near: 14, gap: 62, id: () => this.nextWalker++, look: randomLook, names: () => [...this.tanks.values()].map((t) => t.name),
      spot: (w) => [(room(w) ? LOBBY_WALL + 2 + Math.random() * (LOBBY_W - LOBBY_WALL - 4) : 2 + Math.random() * (LOBBY_WALL - 4)) * TS, (2 + Math.random() * (LOBBY_H - 4)) * TS],
      door: () => [LOBBY_SPAWN.x + (Math.random() - 0.5) * 120, LOBBY_SPAWN.y + (Math.random() - 0.5) * 120],
      gates: (w) => (room(w) ? this.lobby.portals.slice(3) : this.lobby.portals.slice(0, 3)),
      born: (w) => { const t = this.newTank(w.name, true, w.id); t.look = w.look; t.x = w.x; t.y = w.y; },
      left: (w) => { if (this.tanks.get(w.id)?.zone === LOBBY) { this.tanks.delete(w.id); this.rosterDirty = true; } },
      places: (w) => {
        const all: Place[] = this.lobby.portals.slice(...(room(w) ? [3] : [0, 3])).map((p) => ({ x: p.x, y: p.y, r: p.r + 46, kind: p.k === 'shop' ? 'shop' : 'look' }));
        return room(w) ? all : [...all, { ...LOBBY_RING, r: LOBBY_RING.r * 0.6, kind: 'ring' }];
      },
      free: (x, y) => x > 40 && y > 40 && x < LOBBY_W * TS - 40 && y < LOBBY_H * TS - 40 && Math.abs(x - wall) > 50,
      reach: 170, who: (id) => { const t = this.tanks.get(id); return t && t.zone === LOBBY && t.alive ? t : null; },
      enter: (w, i) => {
        const t = this.tanks.get(w.id)!, k = this.lobby.portals[i + (room(w) ? 3 : 0)].k;
        if (k === 'shop') return 'stay';
        if (k === 'team' || k === 'back') {
          const to = k === 'team' ? TEAMROOM_SPAWN : LOBBY_SPAWN;
          w.x = t.x = to.x + (Math.random() - 0.5) * 60; w.y = t.y = to.y + (Math.random() - 0.5) * 60; t.tp++;
          this.crowd.stroll(w, 0.5);
          return 'stay';
        }
        if (w.joins) this.joinIn(t, k === 'ffa' ? FFA : TEAMS, k === 'ffa' ? -1 : k === 'red' ? 1 : 0);
        return 'gone';
      },
    });
  }

  /** Somebody from space joins a battle people are in. They take the place of a bot nobody is looking at, so the host's number of bots stays right. */
  private joinIn(t: Tank, z: Zone, team: number) {
    const here = [...this.tanks.values()].filter((o) => o.zone === z), people = here.filter((o) => !o.bot);
    if (!people.length) return;
    const out = here.find((o) => o.bot && !o.titan && (team < 0 || o.team === team) && (!o.alive || people.every((p) => Math.hypot(p.x - o.x, p.y - o.y) > 1500)));
    if (!out) return;
    this.tanks.delete(out.id);
    this.go(t, z, team, false);
  }

  private walk(dt: number) {
    this.crowd.step(dt);
    for (const w of this.crowd.list) {
      const t = this.tanks.get(w.id);
      if (!t) continue;
      t.firing = false;
      if (!t.alive) { if (!w.down) { t.alive = true; t.hp = t.st.maxHp; t.x = w.x; t.y = w.y; t.tp++; } continue; }
      if (w.dx || w.dy) {
        const a = Math.atan2(w.dy, w.dx), sp = 150 + (w.id % 5) * 15;
        t.a += angTo(t.a, a) * Math.min(1, dt * 6);
        const p = move(this.lobby, t.x, t.y, Math.cos(t.a) * sp * dt, Math.sin(t.a) * sp * dt, TANK_R);
        t.x = w.x = p.x; t.y = w.y = p.y;
      }
      const look = w.face ? Math.atan2(w.face.y - t.y, w.face.x - t.x) : null;
      if (look !== null && !w.dx && !w.dy && w.foe < 0) t.a += angTo(t.a, look) * Math.min(1, dt * 4);
      t.ta += angTo(t.ta, look ?? t.a) * Math.min(1, dt * 5);
      // a practice fight: a shot now and then, not all the time
      t.firing = w.foe >= 0 && look !== null && Math.abs(angTo(t.ta, look)) < 0.25 && Math.sin(this.time * 1.7 + w.id * 2) > -0.2;
    }
  }

  now() { return this.time; }

  map(z: Zone): GameMap { return z === LOBBY ? this.lobby : this.arena(z).map; }
  seedOf(z: Zone) { return z === LOBBY ? 1 : this.seed + z; }

  arena(z: Zone): Arena {
    let a = this.arenas.get(z);
    if (!a) { const map = z === LOBBY ? this.lobby : makeArena(z, this.seedOf(z)); a = { map, turrets: [], towers: map.towers.map(() => ({ own: 0, by: 0, prog: 0, who: -1, ta: 0, next: 0, pay: 0 })), changed: new Set(), dirty: [], respawn: [], burning: [] }; this.arenas.set(z, a); }
    return a;
  }

  private newTank(name: string, bot: boolean, id = this.nextId++): Tank {
    const build: Build = { ups: {}, supers: {}, perks: [] };
    const t: Tank = {
      id, name, bot, code: bot ? '' : nameCode(name), look: bot ? randomLook() : 0, zone: LOBBY, team: -1,
      x: LOBBY_SPAWN.x + (Math.random() - 0.5) * 120, y: LOBBY_SPAWN.y + (Math.random() - 0.5) * 120, a: 0, ta: 0, tp: 0,
      alive: true, diedAt: 0, killer: '',
      hp: 100, level: 1, xp: 0, points: 0, picks: 0, build, st: statsOf(build), perks: [], perm: {}, unlocked: [], first: '',
      nextShot: 0, firing: false, lastHurt: -99, burnUntil: 0, burnDps: 0, burnBy: -1, burnKind: 0, iceUntil: 0, iceSlow: 0, stunUntil: 0, kills: 0,
      gadget: bot ? GADGETS[Math.floor(Math.random() * GADGETS.length)].k : 'repair', gadgetAt: 0, bubbleUntil: 0,
      ai: emptyAi(),
    };
    t.hp = t.st.maxHp;
    this.tanks.set(t.id, t);
    this.rosterDirty = true;
    return t;
  }

  add(name: string) { return this.newTank(name.slice(0, 14) || 'Player', false); }

  remove(id: number) {
    const t = this.tanks.get(id);
    if (!t) return;
    this.tanks.delete(id);
    this.rosterDirty = true;
    this.fillBots();
  }

  roster(): [number, string, number, number][] { return [...this.tanks.values()].map((t) => [t.id, t.name, t.bot ? 1 : 0, t.look]); }

  takeFx() { const f = this.fx; this.fx = []; return f; }
  private emit(f: Fx) { this.fx.push(f); }

  /** Shape changes since last time, per zone, as flat [id, hp, …] lists. */
  takeBlocks(): { z: Zone; l: number[] }[] {
    const out: { z: Zone; l: number[] }[] = [];
    for (const [z, a] of this.arenas) if (a.dirty.length) { out.push({ z, l: a.dirty }); a.dirty = []; }
    return out;
  }

  /** Every shape in this arena that isn't brand new. */
  blockState(z: Zone): number[] {
    const a = this.arena(z), l: number[] = [];
    for (const i of a.changed) l.push(i, r1(a.map.bhp[i]));
    return l;
  }

  // ---------- builds ----------
  /** Tank 1 is whoever's game it is: their mods and cards count. */
  private tune(t: Tank, st: TankStats): TankStats { return t.id === 1 ? tuned(st) : t.titan ? titan(st) : st; }

  /** Your cards or mods changed: work the numbers out again (the rest of the game keeps its own). */
  retune() { const t = this.tanks.get(1); if (t && t.alive) this.refresh(t); }

  private titanTick() {
    if (!advanced() || this.time < this.titanAt) return;
    this.titanAt = this.time + TITAN_EVERY;
    const me = this.tanks.get(1);
    if (!me || me.zone !== FFA || [...this.tanks.values()].some((t) => t.titan)) return;
    const b = this.newTank('👑 TITAN', true);
    b.titan = true;
    this.go(b, FFA, -1, false);
    this.gainXp(b, 4000 + me.level * 200);
    this.refresh(b);
    b.hp = b.st.maxHp;
    this.emit({ k: 'toast', to: me.id, text: '👑 A TITAN rolled in! Beat it for tons of XP.' });
  }

  private refresh(t: Tank) {
    const old = t.st.maxHp;
    t.build.perks = t.perks;
    t.build.perm = t.perm;
    t.build.boss = t.code === 'boss';
    t.st = this.tune(t, statsOf(t.build, t.first || undefined));
    t.hp = Math.min(t.st.maxHp, t.hp * (t.st.maxHp / old));
  }

  private resetBuild(t: Tank, startLevel = 1) {
    t.build = { ups: {}, supers: {}, perks: t.perks, perm: t.perm, boss: t.code === 'boss' };
    t.level = 1; t.xp = 0; t.points = 0; t.picks = 0; t.first = '';
    // Owen's page: COOPER or OWEN start every life with Ghost Shots and Minigun (free, so the normal picks still come)
    if (t.code === 'boss') { for (const k of BOSS_SUPERS) t.build.supers[k] = 1; t.first = BOSS_SUPERS[0]; }
    if (t.perks.includes('start')) startLevel = Math.max(startLevel, SUPER_EVERY);
    if (t.perks.includes('superstart')) startLevel = Math.max(startLevel, SUPER_EVERY * 2);
    t.level = startLevel; t.points = startLevel - 1;
    t.st = this.tune(t, statsOf(t.build, t.first || undefined));
    t.hp = t.st.maxHp;
    t.burnUntil = 0; t.iceUntil = 0; t.stunUntil = 0; t.bubbleUntil = 0; t.firing = false;
    if (t.bot) this.botSpend(t);
  }

  private gainXp(t: Tank, n: number) {
    if (t.perks.includes('magnet')) n *= 1.5;
    n *= t.st.xpMul;
    if (t.bot) n *= 0.6; // bots level up a bit slower than people
    t.xp += n;
    let up = false;
    while (t.xp >= needFor(t.level)) {
      t.xp -= needFor(t.level);
      t.level++; t.points++; up = true;
      if (t.level % SUPER_EVERY === 0 && this.pending(t) > 0) this.emit({ k: 'super', to: t.id, x: t.x, y: t.y });
    }
    if (up) {
      this.emit({ k: 'lvl', to: t.id, n: t.level, x: t.x, y: t.y });
      if (t.bot) this.botSpend(t);
    }
  }

  /** Super upgrades waiting to be picked. Good mode: only 1 per life. */
  pending(t: Tank) {
    const earned = Math.floor(t.level / SUPER_EVERY);
    return (this.mode === 'good' ? Math.min(1, earned) : earned) - t.picks;
  }

  /** The free ones, plus the ones this player bought in the shop. Bots can use them all. */
  canUse(t: Tank, k: SuperKey) { return t.bot || FREE_SUPERS.includes(k) || t.unlocked.includes(k); }

  upgrade(t: Tank, k: StatKey) {
    const def = statsFor(t.build).find((s) => s.k === k);
    if (!def || t.points <= 0 || (t.build.ups[k] ?? 0) >= def.max) return;
    t.build.ups[k] = (t.build.ups[k] ?? 0) + 1;
    t.points--;
    this.refresh(t);
  }

  pickSuper(t: Tank, k: SuperKey) {
    if (this.pending(t) <= 0 || superIndex(k) < 0 || !this.canUse(t, k)) return;
    const cur = t.build.supers[k] ?? 0;
    if (cur >= SUPER_MAX_AGAIN + 1) return;
    t.build.supers[k] = cur + 1;
    if (!t.first) t.first = k;
    t.picks++;
    this.refresh(t);
  }

  private botSpend(t: Tank) {
    let guard0 = 200;
    while (this.pending(t) > 0 && guard0-- > 0) {
      const owned = SUPERS.filter((s) => t.build.supers[s.k]);
      const pick = owned.length && Math.random() < 0.6 ? owned[Math.floor(Math.random() * owned.length)] : SUPERS[Math.floor(Math.random() * SUPERS.length)];
      this.pickSuper(t, pick.k);
    }
    const like: StatKey[] = ['dmg', 'rate', 'hp', 'spd', 'regen', 'bspd', 'dmg', 'rate', 'size', 'range'];
    let guard = 50;
    while (t.points > 0 && guard-- > 0) {
      const open = statsFor(t.build).filter((s) => (t.build.ups[s.k] ?? 0) < s.max);
      if (!open.length) break;
      const fav = open.filter((s) => like.includes(s.k));
      const list = fav.length && Math.random() < 0.7 ? fav : open;
      this.upgrade(t, list[Math.floor(Math.random() * list.length)].k);
    }
  }

  // ---------- zones ----------
  go(t: Tank, z: Zone, team = -1, fill = true) {
    if (z === LOBBY) {
      t.zone = LOBBY; t.team = -1; t.alive = true;
      t.x = LOBBY_SPAWN.x + (Math.random() - 0.5) * 120; t.y = LOBBY_SPAWN.y + (Math.random() - 0.5) * 120;
      t.firing = false; t.tp++;
      this.resetBuild(t);
    } else {
      t.zone = z;
      t.team = z === TEAMS ? (team === 1 ? 1 : 0) : -1;
      this.arena(z);
      this.spawn(t);
      if (!t.bot) this.needBlocks.add(t.id);
    }
    this.rosterDirty = true;
    if (fill) this.fillBots();
  }

  /** `level` is what a player starts this life at; bots get a small random one. */
  private spawn(t: Tank, level = 1) {
    if (t.id === 1) resetPerks();
    const m = this.map(t.zone), s = spawnArea(t.zone, t.team);
    const p = findSpawn(m, s.x, s.y, s.spread);
    t.x = p.x; t.y = p.y; t.alive = true; t.killer = '';
    t.a = t.team === 1 ? Math.PI : 0; t.ta = t.a;
    t.tp++;
    this.resetBuild(t, t.bot ? 1 + Math.floor(Math.random() * 6) : level);
    t.ai = emptyAi();
  }

  /** Driving again after a knockout keeps half your levels (Tim picked this). The points and super upgrades are yours to pick again. */
  respawn(t: Tank) { if (!t.alive && isArena(t.zone)) this.spawn(t, keptLevel(t.level)); }

  setPerks(t: Tank, perks: PerkKey[], perm?: Partial<Record<StatKey, number>>, sup?: SuperKey[], gad?: GadgetKey) {
    if (gad) t.gadget = gadgetOf(gad).k;
    t.perks = perks.slice(0, 30);
    if (perm && typeof perm === 'object') {
      t.perm = {};
      for (const st of STATS) {
        if (st.need || st.k === 'range') continue; // Tim's page: every normal upgrade but the last one
        const n = Math.floor(Number(perm[st.k]) || 0);
        if (n > 0) t.perm[st.k] = Math.min(PERM_MAX, n);
      }
    }
    if (Array.isArray(sup)) t.unlocked = sup.filter((k) => typeof k === 'string').slice(0, SUPERS.length);
    this.refresh(t);
  }

  /** Tim's page: you choose how many bots (0 to 100). 1 Player gets that many; in Team they even out the sides. */
  fillBots() {
    const all = [...this.tanks.values()];
    const need = (z: Zone, team: number, want: number) => {
      const here = all.filter((t) => t.zone === z && (team < 0 || t.team === team));
      const humans = all.filter((t) => t.zone === z && !t.bot).length;
      const bots = here.filter((t) => t.bot && !t.titan);
      const target = humans === 0 ? 0 : Math.max(0, want);
      for (let i = bots.length; i < target; i++) {
        const b = this.newTank(personName([...this.tanks.values()].map((t) => t.name)), true);
        all.push(b);
        this.go(b, z, team, false);
      }
      for (let i = target; i < bots.length; i++) { this.tanks.delete(bots[i].id); this.rosterDirty = true; }
    };
    const humansOn = (team: number) => all.filter((t) => t.zone === TEAMS && !t.bot && t.team === team).length;
    const h0 = humansOn(0), h1 = humansOn(1);
    const side0 = Math.max(0, Math.min(this.botCount, Math.ceil((this.botCount + h0 + h1) / 2) - h0));
    need(FFA, -1, this.botCount);
    need(TEAMS, 0, side0);
    need(TEAMS, 1, this.botCount - side0);
  }

  // ---------- messages ----------
  handle(id: number, m: ToHost) {
    const t = this.tanks.get(id);
    if (!t) return;
    switch (m.t) {
      case 'hello':
        t.name = String(m.name || 'Player').slice(0, 14);
        t.code = nameCode(t.name);
        t.look = packLook(unpackLook(Number(m.look) || 0));
        this.setPerks(t, Array.isArray(m.perks) ? m.perks : [], m.perm, m.sup, m.gad);
        this.rosterDirty = true;
        break;
      case 'perks': this.setPerks(t, Array.isArray(m.perks) ? m.perks : [], m.perm, m.sup, m.gad); break;
      case 'me':
        if (m.tp !== t.tp) break;
        if (Number.isFinite(m.x) && Number.isFinite(m.y)) { t.x = m.x; t.y = m.y; }
        if (Number.isFinite(m.a)) t.a = m.a;
        if (Number.isFinite(m.ta)) t.ta = m.ta;
        t.firing = m.f === 1 && t.alive;
        break;
      case 'go': this.go(t, m.z === FFA || m.z === TEAMS ? m.z : LOBBY, m.team); break;
      case 'up': if (t.alive) this.upgrade(t, m.k); break;
      case 'super': if (t.alive) this.pickSuper(t, m.k); break;
      case 'gadget': this.useGadget(t); break;
      case 'respawn': this.respawn(t); break;
    }
  }

  // ---------- the game ----------
  tick(dt: number) {
    this.time += dt;
    const now = this.time;
    if (now > this.fillAt) { this.fillAt = now + 2; this.fillBots(); }
    this.walk(dt);
    this.titanTick();
    const byZone = new Map<Zone, Tank[]>();
    for (const t of this.tanks.values()) {
      let l = byZone.get(t.zone);
      if (!l) byZone.set(t.zone, (l = []));
      l.push(t);
    }
    for (const t of this.tanks.values()) {
      if (t.zone === LOBBY) { this.practice(t, byZone.get(LOBBY)!); continue; }
      if (!t.alive) {
        if (t.titan) { this.tanks.delete(t.id); this.rosterDirty = true; continue; }
        if (t.bot && now - t.diedAt > 3) this.spawn(t);
        continue;
      }
      // healing: Regeneration always, and faster after 4 seconds without getting hit
      const heal = t.st.regen * (now - t.lastHurt > 4 ? 2 : 0.5);
      t.hp = Math.min(t.st.maxHp, t.hp + heal * dt);
      if (now < t.burnUntil) this.hurt(t, t.burnDps * dt, this.tanks.get(t.burnBy) ?? null, false);
      // Owen's page: if your name is Remy you take 1 damage per second
      if (t.code === 'remy' && t.alive) { this.hurt(t, REMY_DPS * dt, null, false); if (!t.alive) t.killer = 'remy'; }
      if (!t.alive) continue;
      if (t.bot) this.botThink(t, byZone.get(t.zone) ?? [], dt);
      if (t.firing && now >= t.nextShot) { t.nextShot = now + t.st.reload; this.shoot(t, byZone.get(t.zone) ?? []); }
    }
    for (const [z, a] of this.arenas) this.guns(z, a, byZone.get(z) ?? [], dt);
    this.moveBullets(dt, byZone);
    for (const [, a] of this.arenas) {
      for (let k = a.burning.length - 1; k >= 0; k--) {
        const b = a.burning[k];
        if (now > b.until || a.map.bhp[b.i] <= 0) { a.burning.splice(k, 1); continue; }
        this.hurtBlock(a, b.i, b.dps * dt, this.tanks.get(b.by) ?? null);
      }
      for (let k = a.respawn.length - 1; k >= 0; k--) {
        const r = a.respawn[k];
        if (now < r.at) continue;
        a.respawn.splice(k, 1);
        a.map.bhp[r.i] = SHAPES[a.map.bk[r.i]].hp;
        a.changed.delete(r.i);
        a.dirty.push(r.i, a.map.bhp[r.i]);
      }
    }
  }

  // ---------- power towers and mini turrets ----------
  /** The closest enemy a gun at (x, y) can see. */
  private aimFor(m: GameMap, near: Tank[], x: number, y: number, range: number, side: { team: number; owner: number }) {
    let best = range, hit: Tank | null = null;
    for (const o of near) {
      if (!o.alive || !this.foes(o, side)) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < best && clearLine(m, x, y, o.x, o.y)) { best = d; hit = o; }
    }
    return hit;
  }

  private guns(z: Zone, a: Arena, near: Tank[], dt: number) {
    const now = this.time, m = a.map;
    a.towers.forEach((w, i) => {
      const p = m.towers[i];
      this.capture(z, w, p, near, dt);
      if (!w.own) return;
      const mine = near.filter((t) => sideKey(t.team, t.id) === w.own);
      // nobody left on that side: it's up for grabs again
      if (!mine.length) { w.own = 0; w.who = -1; return; }
      const boss = mine.find((t) => t.id === w.who) ?? mine[0];
      w.who = boss.id;
      if (now >= w.pay) {
        w.pay = now + TOWER_PAY;
        for (const t of mine) if (t.alive) this.gainXp(t, (6 + t.level) * (t.team >= 0 ? 0.5 : 1));
      }
      const tg = this.aimFor(m, near, p.x, p.y, TOWER_RANGE, { team: boss.team, owner: boss.id });
      if (!tg) { w.ta += dt * 0.6; return; }
      w.ta = Math.atan2(tg.y - p.y, tg.x - p.x);
      if (now < w.next || this.bullets.length > BULLET_CAP) return;
      w.next = now + 0.8;
      const st = autoStats(7 + boss.level * 0.5, TOWER_RANGE);
      this.addBullet({ id: boss.id, team: boss.team, zone: z, st }, p.x + Math.cos(w.ta) * 40, p.y + Math.sin(w.ta) * 40, w.ta, st.dmg, st.bsize, st.range, false);
    });
    a.turrets = a.turrets.filter((u) => now < u.until && near.some((t) => t.id === u.owner && t.team === u.team));
    for (const u of a.turrets) {
      const tg = this.aimFor(m, near, u.x, u.y, TURRET_RANGE, u);
      if (!tg) { u.ta += dt; continue; }
      u.ta = Math.atan2(tg.y - u.y, tg.x - u.x);
      if (now < u.next || this.bullets.length > BULLET_CAP) continue;
      u.next = now + 0.4;
      this.addBullet({ id: u.owner, team: u.team, zone: z, st: u.st }, u.x + Math.cos(u.ta) * 22, u.y + Math.sin(u.ta) * 22, u.ta, u.st.dmg, u.st.bsize, u.st.range, false);
    }
  }

  /** One side alone in the circle takes the tower. Two sides at once: nobody gets anywhere. */
  private capture(z: Zone, w: Tower, p: { x: number; y: number }, near: Tank[], dt: number) {
    let side = 0, first: Tank | null = null, n = 0;
    for (const t of near) {
      if (!t.alive || t.titan || Math.hypot(t.x - p.x, t.y - p.y) > TOWER_CAP) continue;
      const k = sideKey(t.team, t.id);
      if (side && side !== k) return;
      side = k; first ??= t; n++;
    }
    const step = dt / TOWER_SECS;
    if (!first || side === w.own || (w.by && side !== w.by)) {
      // left alone, defended, or someone else's try to undo first
      w.prog = Math.max(0, w.prog - step * (first ? 2 : 0.5));
      if (!w.prog) w.by = 0;
      return;
    }
    w.by = side;
    w.prog += step * Math.min(2, 1 + (n - 1) * 0.5);
    if (w.prog < 1) return;
    const lost = w.own;
    w.own = side; w.by = 0; w.prog = 0; w.who = first.id; w.pay = this.time + TOWER_PAY; w.next = this.time + 0.5;
    this.gainXp(first, 20 + needFor(first.level) * 0.3);
    for (const t of near) {
      if (t.bot) continue;
      const k = sideKey(t.team, t.id);
      if (k === side) this.emit({ k: 'cap', z, to: t.id, x: p.x, y: p.y, n: t === first ? TOWER_DIA : 0, text: first.name });
      else if (k === lost) this.emit({ k: 'toast', to: t.id, text: `🗼 ${first.name} took your tower!` });
    }
  }

  // ---------- gadgets ----------
  useGadget(t: Tank) {
    const now = this.time;
    if (!t.alive || t.titan || !isArena(t.zone) || now < t.gadgetAt) return;
    if (t.gadget === 'repair' && t.hp >= t.st.maxHp) return; // don't waste it
    t.gadgetAt = now + gadgetOf(t.gadget).secs;
    const a = this.arena(t.zone);
    if (t.gadget === 'repair') {
      t.hp = Math.min(t.st.maxHp, t.hp + t.st.maxHp * 0.5);
      t.burnUntil = 0; t.iceUntil = 0;
      this.emit({ k: 'pop', z: t.zone, x: t.x, y: t.y - 30, text: '🔧 Fixed!' });
    } else if (t.gadget === 'bubble') t.bubbleUntil = now + BUBBLE_SECS;
    else if (t.gadget === 'turret') a.turrets.push({ x: t.x, y: t.y, ta: t.ta, team: t.team, owner: t.id, until: now + TURRET_SECS, next: 0, st: autoStats(t.st.dmg * 0.6, TURRET_RANGE) });
    else {
      this.emit({ k: 'wave', z: t.zone, x: t.x, y: t.y, n: WAVE_R, team: t.team, owner: t.id });
      this.bullets = this.bullets.filter((b) => b.zone !== t.zone || !this.foes(t, b) || Math.hypot(b.x - t.x, b.y - t.y) > WAVE_R);
      const side = { team: t.team, owner: t.id };
      for (const o of this.tanks.values()) {
        if (o.zone !== t.zone || !o.alive || !this.foes(o, side)) continue;
        const d = Math.hypot(o.x - t.x, o.y - t.y) || 1;
        if (d > WAVE_R || now < o.bubbleUntil) continue;
        this.hurt(o, t.st.dmg * 1.5, t, true);
        o.stunUntil = Math.max(o.stunUntil, now + 0.7);
        const dx = ((o.x - t.x) / d) * 170, dy = ((o.y - t.y) / d) * 170;
        if (o.bot) { const p = move(this.map(o.zone), o.x, o.y, dx, dy, TANK_R); o.x = p.x; o.y = p.y; }
        else this.emit({ k: 'push', to: o.id, dx, dy });
      }
    }
  }

  private shoot(t: Tank, near: Tank[]) {
    const st = t.st;
    // which ways the gun shoots: forward, plus behind / both sides / all around
    const dirs: number[] = [0];
    if (st.ring) { dirs.length = 0; for (let i = 0; i < st.ring; i++) dirs.push((i * Math.PI * 2) / st.ring); }
    else {
      if (st.back) dirs.push(Math.PI);
      if (st.side) dirs.push(Math.PI / 2, -Math.PI / 2);
    }
    const per = Math.max(1, Math.min(st.count, Math.floor(40 / dirs.length)));
    const step = Math.min(st.spreadStep, (Math.PI * 2) / per);
    // Tim's page: the railgun shoots a laser right away. Picking it again (or Multi-shot, Backfire...)
    // adds more lasers, the same way it adds more bullets.
    if (st.rail) {
      let left = RAIL_CAP;
      dirs.forEach((d) => {
        for (let i = 0; i < per && left-- > 0; i++) this.rail(t, near, t.ta + d + (i - (per - 1) / 2) * step);
      });
      return;
    }
    if (this.bullets.length > BULLET_CAP) return;
    dirs.forEach((d, di) => {
      for (let i = 0; i < per; i++) {
        const ang = t.ta + d + (i - (per - 1) / 2) * step;
        const c = Math.cos(ang), s = Math.sin(ang), off = TANK_R + st.bsize + 2;
        this.addBullet(t, t.x + c * off, t.y + s * off, ang, st.dmg, st.bsize, st.range, true, di > 0 && !st.ring);
      }
    });
    // a little kick back for bots (players get theirs on their own screen)
    if (t.bot) { const m = this.map(t.zone); const p = move(m, t.x, t.y, -Math.cos(t.ta) * 1.5, -Math.sin(t.ta) * 1.5, TANK_R); t.x = p.x; t.y = p.y; }
  }

  private addBullet(t: Tank | { id: number; team: number; zone: Zone; st: TankStats }, x: number, y: number, ang: number, dmg: number, r: number, max: number, split: boolean, back = false) {
    const st = t.st;
    this.bullets.push({
      id: this.nextBullet++, zone: t.zone, owner: t.id, team: t.team,
      x, y, vx: Math.cos(ang) * st.bspeed, vy: Math.sin(ang) * st.bspeed, r, r0: r,
      dmg, dist: 0, max, pierce: st.pierce, hit: [],
      seek: st.seeker, target: -1, retarget: 0,
      st, age: 0, base: ang, bounce: st.bounce, edge: st.edge, split: split && st.split > 0, back, mineUntil: 0, look: st.look,
    });
  }

  /** The railgun: a straight laser that hits every enemy and shape in a line, up to a wall. */
  private rail(t: Tank, near: Tank[], ang: number) {
    const m = this.map(t.zone), a = this.arena(t.zone), st = t.st;
    const c = Math.cos(ang), s = Math.sin(ang);
    let len = 0;
    const max = st.range * 1.4;
    while (len < max) {
      const x = t.x + c * len, y = t.y + s * len;
      if (!st.ghost && solidAt(m, Math.floor(x / TS), Math.floor(y / TS))) break;
      len += 6;
    }
    const x2 = t.x + c * len, y2 = t.y + s * len;
    const width = 10 + st.bsize;
    const distTo = (px: number, py: number) => {
      const k = Math.max(0, Math.min(len, (px - t.x) * c + (py - t.y) * s));
      return Math.hypot(px - (t.x + c * k), py - (t.y + s * k));
    };
    const fake = { team: t.team, owner: t.id };
    for (const o of near) {
      if (!o.alive || !this.foes(o, fake)) continue;
      if (distTo(o.x, o.y) > TANK_R + width) continue;
      this.hitTank(o, t, st.dmg, st, c, s);
    }
    const midX = (t.x + x2) / 2, midY = (t.y + y2) / 2;
    blocksNear(m, midX, midY, len / 2 + 60, (i) => {
      if (distTo(m.bx[i], m.by[i]) > SHAPES[m.bk[i]].size / 2 + width) return;
      this.hurtBlock(a, i, st.dmg * st.blockMul, t);
    });
    this.emit({ k: 'beam', z: t.zone, x: Math.round(t.x + c * TANK_R * 1.6), y: Math.round(t.y + s * TANK_R * 1.6), x2: Math.round(x2), y2: Math.round(y2), team: t.team, owner: t.id });
  }

  private foes(a: Tank, b: { team: number; owner: number }) {
    if (a.id === b.owner) return false;
    return b.team < 0 || a.team !== b.team;
  }

  /** Everything that happens when a bullet (or laser, or splash) hits a tank. */
  private hitTank(t: Tank, owner: Tank | null, dmg0: number, st: TankStats, dirX: number, dirY: number, chain = true) {
    const now = this.time;
    let dmg = dmg0;
    if (st.crit && Math.random() < st.crit) { dmg *= 2.5; this.emit({ k: 'pop', z: t.zone, x: t.x, y: t.y - 30, text: 'CRIT!' }); }
    const before = t.hp;
    this.hurt(t, dmg, owner, true, !st.auto);
    if (owner && st.lifesteal && owner.alive) owner.hp = Math.min(owner.st.maxHp, owner.hp + (before - Math.max(0, t.hp)) * st.lifesteal);
    if (st.burnDps) { t.burnUntil = now + st.burnTime; t.burnDps = st.burnDps; t.burnBy = owner?.id ?? -1; t.burnKind = st.burnKind; }
    if (st.slow) { t.iceUntil = now + st.slowTime; t.iceSlow = st.slow; }
    if (st.stun) t.stunUntil = now + st.stun;
    if (st.knock) {
      const dx = dirX * st.knock * 0.3, dy = dirY * st.knock * 0.3;
      if (t.bot) { const p = move(this.map(t.zone), t.x, t.y, dx, dy, TANK_R); t.x = p.x; t.y = p.y; }
      else this.emit({ k: 'push', to: t.id, dx, dy });
    }
    // Lightning and Storm: zap more enemies close by
    if (chain && st.chain && owner) {
      const done = new Set([t.id]);
      let from = t;
      for (let k = 0; k < st.chain; k++) {
        let best = 230, next: Tank | null = null;
        for (const o of this.tanks.values()) {
          if (o.zone !== t.zone || !o.alive || done.has(o.id) || !this.foes(o, { team: owner.team, owner: owner.id })) continue;
          const d = Math.hypot(o.x - from.x, o.y - from.y);
          if (d < best) { best = d; next = o; }
        }
        if (!next) break;
        done.add(next.id);
        this.emit({ k: 'zap', z: t.zone, x: Math.round(from.x), y: Math.round(from.y), x2: Math.round(next.x), y2: Math.round(next.y), team: owner.team, owner: owner.id });
        this.hitTank(next, owner, dmg0 * 0.5, st, dirX, dirY, false);
        from = next;
      }
    }
  }

  /** Grenades, rockets and meteors: hurt everything close by. */
  private splash(b: Bullet, skip: number) {
    const st = b.st, rad = st.splash;
    if (!rad) return;
    const owner = this.tanks.get(b.owner) ?? null, a = this.arena(b.zone), m = a.map;
    for (const t of this.tanks.values()) {
      if (t.zone !== b.zone || !t.alive || t.id === skip || !this.foes(t, b)) continue;
      const d = Math.hypot(t.x - b.x, t.y - b.y);
      if (d > rad + TANK_R) continue;
      this.hitTank(t, owner, b.dmg * 0.6, st, (t.x - b.x) / (d || 1), (t.y - b.y) / (d || 1), false);
    }
    blocksNear(m, b.x, b.y, rad + 40, (i) => {
      if (-1 - i === skip) return;
      if (Math.hypot(m.bx[i] - b.x, m.by[i] - b.y) > rad + SHAPES[m.bk[i]].size / 2) return;
      this.hurtBlock(a, i, b.dmg * 0.6 * st.blockMul, owner);
    });
    this.emit({ k: 'boom', z: b.zone, x: b.x, y: b.y, n: rad });
  }

  /** Cluster: a bullet bursts into little ones. */
  private burst(b: Bullet) {
    if (!b.split || this.bullets.length > BULLET_CAP) return;
    const n = b.st.split, owner = { id: b.owner, team: b.team, zone: b.zone, st: { ...b.st, split: 0, splash: 0, mine: 0, seeker: false, boomerang: false } };
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      this.addBullet(owner, b.x, b.y, ang, b.dmg * 0.35, Math.max(3, b.r0 * 0.6), b.st.range * 0.3, false);
    }
  }

  private moveBullets(dt: number, byZone: Map<Zone, Tank[]>) {
    const now = this.time;
    const keep: Bullet[] = [];
    const extra: Bullet[] = [];
    const list = this.bullets;
    this.bullets = extra; // bullets made while moving (cluster bursts) land here
    for (const b of list) {
      const a = this.arena(b.zone), m = a.map, st = b.st;
      const tanks = byZone.get(b.zone) ?? [];
      b.age += dt;
      let sp = Math.hypot(b.vx, b.vy);
      if (b.mineUntil) {
        if (now > b.mineUntil) { this.burst(b); continue; }
      } else {
        if (st.accel) { const k = 1 + st.accel * dt; b.vx *= k; b.vy *= k; sp *= k; }
        if (b.seek) {
          if (now > b.retarget) {
            b.retarget = now + 0.25;
            let best = 450, bt = -1;
            for (const t of tanks) if (t.alive && this.foes(t, b)) { const d = Math.hypot(t.x - b.x, t.y - b.y); if (d < best) { best = d; bt = t.id; } }
            b.target = bt;
          }
          const tg = this.tanks.get(b.target);
          if (tg && tg.alive) {
            const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(tg.y - b.y, tg.x - b.x);
            const d = angTo(cur, want), turn = Math.max(-st.turn * dt, Math.min(st.turn * dt, d));
            b.vx = Math.cos(cur + turn) * sp; b.vy = Math.sin(cur + turn) * sp;
          }
        }
        if (st.wave) {
          const ang = b.base + Math.sin(b.age * 12) * 0.6;
          b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp;
        }
        if (st.boomerang && b.dist > b.max * 0.5) {
          const o = this.tanks.get(b.owner);
          if (o && o.alive && o.zone === b.zone) {
            const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(o.y - b.y, o.x - b.x);
            const d = angTo(cur, want), turn = Math.max(-5 * dt, Math.min(5 * dt, d));
            b.vx = Math.cos(cur + turn) * sp; b.vy = Math.sin(cur + turn) * sp;
            if (Math.hypot(o.x - b.x, o.y - b.y) < TANK_R) continue; // caught it
          }
        }
        if (st.grow) b.r = Math.min(b.r0 * 4, b.r + st.grow * dt);
      }
      const moving = !b.mineUntil;
      const steps = moving ? Math.max(1, Math.ceil((sp * dt) / Math.max(6, b.r))) : 1;
      let dead = false;
      for (let s = 0; s < steps && !dead; s++) {
        if (moving) {
          const px = b.x, py = b.y;
          b.x += (b.vx * dt) / steps; b.y += (b.vy * dt) / steps;
          b.dist += (sp * dt) / steps;
          const limit = st.boomerang ? b.max * 1.6 : b.max;
          if (b.dist > limit) {
            if (st.mine) { b.mineUntil = now + st.mine; b.vx = b.vy = 0; break; }
            if (st.splash) this.splash(b, 0);
            this.burst(b);
            dead = true; break;
          }
          // Ghost Shots fly through walls, but Owen's secret name bounces off every wall (his second page)
          const hard = (x: number, y: number) => (!st.ghost || st.edge > 0) && solidAt(m, Math.floor(x / TS), Math.floor(y / TS));
          if (hard(b.x, b.y)) {
            if (b.edge > 0 || b.bounce > 0) {
              // bounce: flip whichever way went into the wall
              if (b.edge > 0) b.edge--; else b.bounce--;
              const hitX = hard(b.x, py), hitY = hard(px, b.y);
              if (hitX || !hitY) b.vx = -b.vx;
              if (hitY || !hitX) b.vy = -b.vy;
              b.x = px; b.y = py; b.base = Math.atan2(b.vy, b.vx);
              continue;
            }
            if (st.splash) this.splash(b, 0);
            this.burst(b);
            dead = true; break;
          }
          if (b.x < 0 || b.y < 0 || b.x > m.w * TS || b.y > m.h * TS) { dead = true; break; }
        }
        const grow = b.r / b.r0;
        const dmg = b.dmg * (st.perTile ? 1 + st.perTile * (b.dist / TS) : 1) * (st.grow ? grow : 1);
        for (const t of tanks) {
          if (!t.alive || !this.foes(t, b) || b.hit.includes(t.id)) continue;
          if ((t.x - b.x) ** 2 + (t.y - b.y) ** 2 > (TANK_R + b.r) ** 2) continue;
          const owner = this.tanks.get(b.owner) ?? null;
          const spd = sp || 1;
          this.hitTank(t, owner, dmg, st, sp ? b.vx / spd : 0, sp ? b.vy / spd : 0);
          b.hit.push(t.id);
          if (st.edge) continue; // Owen's secret name: goes through tanks until the 4th wall bounce
          if (b.pierce > 0) b.pierce--;
          else { if (st.splash) this.splash(b, t.id); this.burst(b); dead = true; break; }
        }
        if (dead) break;
        blocksNear(m, b.x, b.y, b.r + 40, (i) => {
          if (dead || b.hit.includes(-1 - i)) return;
          const half = SHAPES[m.bk[i]].size / 2;
          if ((m.bx[i] - b.x) ** 2 + (m.by[i] - b.y) ** 2 > (half + b.r) ** 2) return;
          const owner = this.tanks.get(b.owner) ?? null;
          this.hurtBlock(a, i, dmg * st.blockMul, owner);
          if (st.burnDps && m.bhp[i] > 0) a.burning.push({ i, until: now + st.burnTime, dps: st.burnDps, by: b.owner });
          b.hit.push(-1 - i);
          if (st.edge) return; // ...and through shapes
          if (b.pierce > 0) b.pierce--;
          else { if (st.splash) this.splash(b, -1 - i); this.burst(b); dead = true; }
        });
      }
      if (!dead) keep.push(b);
    }
    this.bullets = keep.concat(extra);
  }

  private hurtBlock(a: Arena, i: number, dmg: number, by: Tank | null) {
    const m = a.map;
    if (m.bhp[i] <= 0) return;
    m.bhp[i] -= dmg;
    a.changed.add(i);
    if (m.bhp[i] <= 0) {
      m.bhp[i] = 0;
      a.dirty.push(i, 0);
      a.respawn.push({ i, at: this.time + 40 + Math.random() * 40 });
      const kind = SHAPES[m.bk[i]];
      this.emit({ k: 'blk', z: m.zone, x: m.bx[i], y: m.by[i], n: m.bk[i] });
      if (by && by.alive && by.zone === m.zone) {
        this.gainXp(by, kind.xp);
        // big shapes (8 sides and up) also give a few diamonds
        if (kind.dia && !by.bot) this.emit({ k: 'dia', to: by.id, n: kind.dia, text: `a ${kind.name.toLowerCase()}` });
      }
    } else a.dirty.push(i, r1(m.bhp[i]));
  }

  /** Tim: "in waiting rooms you can fight if it is about a way of fighting". Everybody can shoot in space. It's only practice: no XP, no diamonds, and you're back in a moment. */
  private practice(t: Tank, near: Tank[]) {
    const now = this.time;
    if (!t.alive) { if (!t.bot && now - t.diedAt > 2) this.go(t, LOBBY, -1, false); return; }
    if (now - t.lastHurt > 5) t.hp = t.st.maxHp;
    if (now < t.burnUntil) this.hurt(t, t.burnDps * 0.05, null, false);
    if (t.firing && t.alive && now >= t.nextShot) { t.nextShot = now + t.st.reload * (t.bot ? 1.6 : 1); this.shoot(t, near); }
  }

  private hurt(v: Tank, dmg: number, by: Tank | null, show: boolean, thorns = true) {
    if (!v.alive || this.time < v.bubbleUntil || (v.id === 1 && modOn('god'))) return;
    if (v.st.shield) dmg *= 0.5; // the Shield from the shop blocks 50% of damage
    if (v.st.guard) dmg *= 1 - v.st.guard; // Force Field
    v.hp -= dmg;
    if (show) { v.lastHurt = this.time; this.emit({ k: 'hit', z: v.zone, x: v.x, y: v.y, n: Math.round(dmg) }); }
    // Thorns: whoever hit you gets some of it back
    if (thorns && show && v.st.thorns && by && by !== v && by.alive) this.hurt(by, dmg * v.st.thorns, v, false, false);
    const w = v.zone === LOBBY && v.bot ? this.crowd.list.find((q) => q.id === v.id) : undefined;
    if (w && by && by !== v) this.crowd.provoke(w, by.id);
    if (v.hp > 0) return;
    v.hp = 0; v.alive = false; v.diedAt = this.time; v.firing = false;
    v.killer = by && by !== v ? by.name : v.burnKind === 1 ? 'poison' : 'fire';
    this.emit({ k: 'boom', z: v.zone, x: v.x, y: v.y });
    if (w) this.crowd.knock(w);
    if (v.zone === LOBBY) return;
    if (by && by !== v && by.zone === v.zone) {
      by.kills++;
      if (by.id === 1) { gameEvent('ko'); if (by.kills % CARD_EVERY === 0) tankCard(by.kills, () => this.retune()); }
      // Tim's page: "you get 8-20% of its XP when you destroy a tank"
      const share = KILL_XP_MIN + Math.random() * (KILL_XP_MAX - KILL_XP_MIN);
      this.gainXp(by, Math.max(10, totalXp(v.level, v.xp) * share));
      // Tim's first page: "when you destroy a tank you get (levels) x 10 diamonds"
      this.emit({ k: 'dia', to: by.id, n: v.level * 10, text: v.name });
      this.emit({ k: 'kill', z: v.zone, text: `${by.name} destroyed ${v.name} (Lv ${v.level})` });
    }
  }

  // ---------- bots ----------
  private botThink(t: Tank, near: Tank[], dt: number) {
    const ai = t.ai, now = this.time, m = this.map(t.zone);
    if (now > ai.think) {
      ai.think = now + 0.25 + Math.random() * 0.15;
      // an enemy close by?
      let best = 750, target = -1;
      for (const o of near) if (o.alive && o !== t && (o.team < 0 || o.team !== t.team)) {
        const d = Math.hypot(o.x - t.x, o.y - t.y);
        if (d < best) { best = d; target = o.id; }
      }
      ai.target = target;
      ai.block = -1;
      // bots take turns farming shapes and going hunting for tanks
      if (now > ai.huntUntil) { ai.hunt = Math.random() < 0.5;
        // or go take the nearest tower that isn't theirs
        ai.tower = -1;
        if (Math.random() < 0.45) {
          let td = Infinity;
          this.arena(t.zone).towers.forEach((w, i) => {
            const d = Math.hypot(m.towers[i].x - t.x, m.towers[i].y - t.y);
            if (w.own !== sideKey(t.team, t.id) && d < td) { td = d; ai.tower = i; }
          });
        }
        ai.huntUntil = now + 12 + Math.random() * 18; }
      if (ai.tower >= 0 && this.arena(t.zone).towers[ai.tower].own === sideKey(t.team, t.id)) ai.tower = -1;
      // badly hurt: back off until it's fixed up
      const hp = t.hp / t.st.maxHp;
      if (hp < 0.3 && !t.titan) ai.flee = true; else if (hp > 0.6) ai.flee = false;
      // see a bullet coming? Step out of its way (bots don't always notice)
      if (target >= 0 && Math.random() < 0.45) for (const b of this.bullets) {
        if (b.zone !== t.zone || b.mineUntil || !this.foes(t, b)) continue;
        const dx = t.x - b.x, dy = t.y - b.y, sp = Math.hypot(b.vx, b.vy) || 1;
        const along = (dx * b.vx + dy * b.vy) / sp, off = (b.vx * dy - b.vy * dx) / sp;
        if (along < 0 || along > 260 || Math.abs(off) > TANK_R + b.r + 6) continue;
        ai.dodge = Math.atan2(b.vy, b.vx) + (off >= 0 ? Math.PI / 2 : -Math.PI / 2);
        ai.dodgeUntil = now + 0.35;
        break;
      }
      this.botGadget(t, best, hp);
      if (target < 0 && !ai.hunt && ai.tower < 0) {
        let bb = 520;
        blocksNear(m, t.x, t.y, 520, (i) => { const d = Math.hypot(m.bx[i] - t.x, m.by[i] - t.y) - m.bk[i] * 12; if (d < bb) { bb = d; ai.block = i; } });
      }
      // stuck on a wall? try another way for a bit
      const moved = Math.hypot(t.x - ai.lx, t.y - ai.ly);
      ai.lx = t.x; ai.ly = t.y;
      if (moved < t.st.speed * 0.08) { ai.stuck = now + 0.8 + Math.random(); ai.wander = Math.random() * Math.PI * 2; }
      if (Math.random() < 0.05) ai.strafe *= -1;
      if (target < 0 && ai.block < 0 && ai.tower < 0 && now > ai.stuck && (ai.hunt || Math.random() < 0.15)) {
        // nothing nearby: hunters head for the nearest enemy (people first), others wander
        let hb = 9000, hx = 0, hy = 0;
        for (const o of near) if (o.alive && o !== t && (o.team < 0 || o.team !== t.team)) {
          const d = Math.hypot(o.x - t.x, o.y - t.y) * (o.bot ? 1.5 : 1);
          if (d < hb) { hb = d; hx = o.x; hy = o.y; }
        }
        ai.wander = hb < 9000 && (ai.hunt || Math.random() < 0.6) ? Math.atan2(hy - t.y, hx - t.x) : ai.wander + (Math.random() - 0.5) * 1.5;
      }
    }
    let goal = ai.wander, aimX = NaN, aimY = NaN, want = 0;
    const tg = this.tanks.get(ai.target);
    if (tg && tg.alive) {
      const d = Math.hypot(tg.x - t.x, tg.y - t.y);
      // lead the shot a little
      const lead = (d / t.st.bspeed) * Math.min(1.8, 0.8 + t.level * 0.05); // higher levels aim better
      aimX = tg.x + Math.cos(tg.a) * tg.st.speed * lead * 0.5; aimY = tg.y + Math.sin(tg.a) * tg.st.speed * lead * 0.5;
      const to = Math.atan2(tg.y - t.y, tg.x - t.x);
      goal = d > 360 ? to : d < 200 ? to + Math.PI : to + (Math.PI / 2) * ai.strafe;
      if (ai.flee) goal = to + Math.PI + 0.4 * ai.strafe;
      want = Math.min(t.st.range, 650);
      t.firing = d < want;
    } else if (ai.block >= 0 && m.bhp[ai.block] > 0) {
      aimX = m.bx[ai.block]; aimY = m.by[ai.block];
      const d = Math.hypot(aimX - t.x, aimY - t.y);
      goal = d > 220 ? Math.atan2(aimY - t.y, aimX - t.x) : ai.wander;
      t.firing = d < t.st.range * 0.9;
    } else t.firing = false;
    if (ai.tower >= 0 && !ai.flee) {
      // drive to the tower, then circle inside its ring while it's being taken
      const p = m.towers[ai.tower], d = Math.hypot(p.x - t.x, p.y - t.y), to = Math.atan2(p.y - t.y, p.x - t.x);
      if (d < 700 || !tg) goal = d > 105 ? to : to + (Math.PI / 2) * ai.strafe;
    }
    if (now < ai.dodgeUntil) goal = ai.dodge;
    if (now < ai.stuck) goal = ai.wander;
    if (!Number.isNaN(aimX)) {
      const wantA = Math.atan2(aimY - t.y, aimX - t.x);
      t.ta += Math.max(-6 * dt, Math.min(6 * dt, angTo(t.ta, wantA)));
      if (Math.abs(angTo(t.ta, wantA)) > 0.35) t.firing = false;
    } else t.ta += angTo(t.ta, t.a) * Math.min(1, dt * 4);
    if (now < t.stunUntil) return;
    const sp = t.st.speed * (now < t.iceUntil ? 1 - t.iceSlow : 1) * (modOn('sleepy') ? 0.4 : 0.85);
    t.a += angTo(t.a, goal) * Math.min(1, dt * 6);
    const p = move(m, t.x, t.y, Math.cos(t.a) * sp * dt, Math.sin(t.a) * sp * dt, TANK_R);
    t.x = p.x; t.y = p.y;
  }

  private botGadget(t: Tank, foe: number, hp: number) {
    if (this.time < t.gadgetAt || Math.random() > 0.35) return;
    const hit = this.time - t.lastHurt < 1.5;
    if (t.gadget === 'repair' ? hp < 0.45 : t.gadget === 'bubble' ? hit && hp < 0.5 : t.gadget === 'wave' ? foe < WAVE_R * 0.75 : foe < TURRET_RANGE) this.useGadget(t);
  }

  // ---------- snapshots ----------
  private packTank(t: Tank) {
    const now = this.time, s = t.build.supers;
    const burning = now < t.burnUntil;
    const bits = (burning && t.burnKind === 0 ? F_BURN : 0) | (burning && t.burnKind !== 0 ? F_POISON : 0) | (now < t.iceUntil ? F_ICE : 0) | (t.st.shield ? F_SHIELD : 0) | (t.perks.includes('gold') || t.titan ? F_GOLD : 0)
      | (t.alive ? 0 : F_DEAD) | (s.shower ? F_SHOWER : 0) | (s.crusher ? F_CRUSH : 0) | (s.fire ? F_FIRE : 0) | (s.ice ? F_ICEGUN : 0) | (s.seeker ? F_SEEK : 0) | (t.bot ? F_BOT : 0)
      | (now < t.stunUntil ? F_STUN : 0) | (t.st.guard ? F_GUARD : 0) | (now < t.bubbleUntil ? F_BUBBLE : 0);
    // the gun's look: the first super upgrade picked (Tim's page)
    const gun = t.first ? superIndex(t.first) + 1 : 0;
    return [t.id, Math.round(t.x), Math.round(t.y), r2(t.a), r2(t.ta), Math.ceil(t.hp), Math.round(t.st.maxHp), t.level, t.team, bits, t.tp, t.st.count, gun];
  }

  counts() {
    let ffa = 0, ffaH = 0, blue = 0, red = 0, teamH = 0, lobby = 0;
    for (const t of this.tanks.values()) {
      if (t.zone === LOBBY) lobby++;
      else if (t.zone === FFA) { ffa++; if (!t.bot) ffaH++; }
      else { if (t.team === 0) blue++; else red++; if (!t.bot) teamH++; }
    }
    return [lobby, ffa, ffaH, blue, red, teamH];
  }

  snapFor(id: number, cnt = this.counts()): Extract<ToFriend, { t: 's' }> {
    const me = this.tanks.get(id);
    const z = me?.zone ?? LOBBY;
    const T: number[][] = [];
    for (const t of this.tanks.values()) if (t.zone === z) T.push(this.packTank(t));
    const B: number[][] = [];
    if (me) {
      for (const b of this.bullets) {
        if (b.zone !== z || Math.abs(b.x - me.x) > 1100 || Math.abs(b.y - me.y) > 1100) continue;
        B.push([Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), r1(b.r), b.team, b.owner, b.look]);
        if (B.length >= 200) break;
      }
    }
    const now = this.time;
    const info: MeInfo | null = me ? {
      lv: me.level, xp: Math.floor(me.xp), need: needFor(me.level), pts: me.points, pend: this.pending(me),
      ups: me.build.ups, sup: me.build.supers, alive: me.alive, killer: me.killer, kills: me.kills, team: me.team, tp: me.tp,
      x: Math.round(me.x), y: Math.round(me.y), sp: now < me.stunUntil ? 0 : now < me.iceUntil ? 1 - me.iceSlow : 1, speed: me.st.speed,
      mode: this.mode, rail: me.st.rail,
      gad: me.gadget, gcd: Math.max(0, r1(me.gadgetAt - now)),
    } : null;
    const a = isArena(z) ? this.arena(z) : null;
    const W = a ? a.towers.map((w) => [w.own, w.by, r2(w.prog), r2(w.ta)]) : [];
    const U = a ? a.turrets.map((u) => [Math.round(u.x), Math.round(u.y), r2(u.ta), u.team, u.owner]) : [];
    return { t: 's', time: r2(this.time), z, seed: this.seedOf(z), T, B, me: info, cnt, W, U };
  }
}
