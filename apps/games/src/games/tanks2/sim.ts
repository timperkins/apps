// Tanks 2 rules (built on Tanks). The host's game runs these (bullets, shapes, XP, levels, upgrades, bots) and sends everyone the
// result. Each player drives their own tank and tells the host where it is and which way it aims; the host
// decides everything else.
import {
  DEFAULT_BOTS, SHOTS, FFA, FREE_SUPERS, KILL_XP_MAX, KILL_XP_MIN, LOBBY, MAX_BOTS, PERM_MAX, SHAPES, STATS, SUPERS,
  SUPER_EVERY, SUPER_MAX_AGAIN, TANK_R, TEAMS, TS, TURBO_MUL, TURBO_TIME,
  needFor, statsFor, statsOf, superIndex, totalXp, boostChoices,
  type Build, type BoostKey, type Mode, type PerkKey, type StatKey, type SuperKey, type TankStats, type Zone,
} from './data';
import {
  LOBBY_H, LOBBY_RING, LOBBY_SPAWN, LOBBY_W, LOBBY_WALL, TEAMROOM_SPAWN, blocksNear, findSpawn, hitsWall, isArena, makeArena, makeLobby, move, solidAt, spawnArea, type GameMap,
} from './map';
import { advanced, gameEvent, modOn, resetPerks } from '../../hub/mods/state';
import { CARD_EVERY, TITAN_EVERY, tankCard, titan, tuned } from './advanced';
import { BREAK_TIME, crackOf, layerAt, ruleAt, toughness } from './layers';
import { Crowd, type Place, type Walker } from '../../hub/crowd';
import { personName } from '../../hub/people';
import { packLook, randomLook, unpackLook } from './look';

export interface Tank {
  id: number; name: string; bot: boolean;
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
  /** Advanced mode's giant: lots of health and shoots all around. It's gone for good once you beat it. */
  titan?: boolean;
  /** Sprinting right now (players tell the host; bots decide here). */
  sprint: boolean; sprintUntil: number; sprintReady: number;
  /** Adrenaline: faster until this time. */
  rushUntil: number;
  /** Echo: shots still to fire again. */
  echoes: number[];
  auraAt: number; grindFx: number;
  ai: { think: number; target: number; block: number; wander: number; stuck: number; lx: number; ly: number; strafe: number; hunt: boolean; huntUntil: number };
}

export interface Bullet {
  id: number; zone: Zone; owner: number; team: number;
  x: number; y: number; vx: number; vy: number; r: number; r0: number;
  dmg: number; dist: number; max: number; pierce: number; hit: number[];
  seek: boolean; target: number; retarget: number;
  /** The shooter's numbers when it was fired (fire, ice, splash, bounce…). */
  st: TankStats;
  age: number; base: number; bounce: number; split: boolean; back: boolean;
  /** Mines: stopped and waiting until this time (0 = still flying). */
  mineUntil: number;
  look: number;
  /** Orbiter: circling the owner until this time, at this angle and distance. */
  orbUntil: number; orbA: number; orbR: number;
  /** Splitter: splits left, and when the next one happens. */
  splits: number; splitAt: number;
  /** Trailblazer: when to drop the next ember. Embers themselves never make more. */
  trailAt: number; ember: boolean;
}

export interface Fx {
  k: 'boom' | 'hit' | 'blk' | 'lvl' | 'super' | 'dia' | 'kill' | 'toast' | 'push' | 'beam' | 'zap' | 'pop' | 'grind' | 'quake' | 'fall';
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
  /** Normal mode: your super upgrade and how many times you powered it up each way. */
  first: SuperKey; bo: Build['boost'];
  /** Seconds for your sprint to recharge. */
  scd: number;
  /** Grinder with the gun ripped off: nothing to shoot. */
  nogun: boolean;
}

export type ToHost =
  | { t: 'hello'; name: string; look?: number; perks: PerkKey[]; perm?: Partial<Record<StatKey, number>>; sup?: SuperKey[] }
  | { t: 'me'; x: number; y: number; a: number; ta: number; f: 0 | 1; tp: number; s?: 0 | 1 }
  | { t: 'go'; z: Zone; team?: number }
  | { t: 'up'; k: StatKey }
  | { t: 'super'; k: SuperKey }
  | { t: 'boost'; k: BoostKey }
  | { t: 'respawn' }
  | { t: 'perks'; perks: PerkKey[]; perm?: Partial<Record<StatKey, number>>; sup?: SuperKey[] };

export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'roster'; list: [number, string, number, number?][] }
  /** d: how deep this arena has fallen, cr: how cracked its ground is (0..1). */
  | { t: 's'; time: number; z: Zone; seed: number; d: number; cr: number; T: number[][]; B: number[][]; me: MeInfo | null; cnt: number[] }
  | { t: 'blk'; z: Zone; seed: number; d: number; l: number[] }
  | { t: 'fx'; list: Fx[] };

// tank flags in snapshots
export const F_BURN = 1, F_ICE = 2, F_SHIELD = 4, F_GOLD = 8, F_DEAD = 16, F_SHOWER = 32, F_CRUSH = 64, F_FIRE = 128, F_ICEGUN = 256, F_SEEK = 512, F_BOT = 1024, F_STUN = 2048, F_POISON = 4096, F_GUARD = 8192, F_SPRINT = 16384, F_GRIND = 32768, F_NOGUN = 65536;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const angTo = (a: number, b: number) => ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
/** Too many bullets at once slows phones down, so past this new ones aren't made. */
const BULLET_CAP = 2500;
/** Most lasers one railgun shot can fire (picking Railgun again adds one each time). */
const RAIL_CAP = 24;

const emptyAi = () => ({ think: 0, target: -1, block: -1, wander: Math.random() * Math.PI * 2, stuck: 0, lx: 0, ly: 0, strafe: Math.random() < 0.5 ? 1 : -1, hunt: false, huntUntil: 0 });

interface Arena { map: GameMap; changed: Set<number>; dirty: number[]; respawn: { i: number; at: number }[]; burning: { i: number; until: number; dps: number; by: number }[]; /** Cracks so far, and when the ground gives way (0 = not yet). */ crack: number; breakAt: number }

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
  /** How many times each arena's ground has broken. */
  private depths = new Map<Zone, number>();
  depthOf(z: Zone) { return this.depths.get(z) ?? 0; }
  seedOf(z: Zone) { return z === LOBBY ? 1 : this.seed + z + this.depthOf(z) * 7919; }

  arena(z: Zone): Arena {
    let a = this.arenas.get(z);
    if (!a) { a = { map: z === LOBBY ? this.lobby : makeArena(z, this.seedOf(z), this.depthOf(z)), changed: new Set(), dirty: [], respawn: [], burning: [], crack: 0, breakAt: 0 }; this.arenas.set(z, a); }
    return a;
  }

  private newTank(name: string, bot: boolean, id = this.nextId++): Tank {
    const build: Build = { ups: {}, supers: {}, perks: [] };
    const t: Tank = {
      id, name, bot, look: bot ? randomLook() : 0, zone: LOBBY, team: -1,
      x: LOBBY_SPAWN.x + (Math.random() - 0.5) * 120, y: LOBBY_SPAWN.y + (Math.random() - 0.5) * 120, a: 0, ta: 0, tp: 0,
      alive: true, diedAt: 0, killer: '',
      hp: 100, level: 1, xp: 0, points: 0, picks: 0, build, st: statsOf(build), perks: [], perm: {}, unlocked: [], first: '',
      nextShot: 0, firing: false, lastHurt: -99, burnUntil: 0, burnDps: 0, burnBy: -1, burnKind: 0, iceUntil: 0, iceSlow: 0, stunUntil: 0, kills: 0,
      sprint: false, sprintUntil: 0, sprintReady: 0, rushUntil: 0, echoes: [], auraAt: 0, grindFx: 0,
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
    t.st = this.tune(t, statsOf(t.build, t.first || undefined));
    t.hp = Math.min(t.st.maxHp, t.hp * (t.st.maxHp / old));
  }

  private resetBuild(t: Tank, startLevel = 1) {
    t.build = { ups: {}, supers: {}, perks: t.perks, perm: t.perm, boost: {} };
    t.level = 1; t.xp = 0; t.points = 0; t.picks = 0; t.first = '';
    if (t.perks.includes('start')) startLevel = Math.max(startLevel, SUPER_EVERY);
    t.level = startLevel; t.points = startLevel - 1;
    t.st = this.tune(t, statsOf(t.build));
    t.hp = t.st.maxHp;
    t.burnUntil = 0; t.iceUntil = 0; t.stunUntil = 0; t.firing = false; t.rushUntil = 0; t.echoes = [];
    if (t.bot) this.botSpend(t);
  }

  private gainXp(t: Tank, n: number) {
    if (t.perks.includes('magnet')) n *= 1.5;
    n *= t.st.xpMul * ruleAt(this.depthOf(t.zone)).xp;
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

  /** Super upgrades waiting to be picked. Normal mode: the first is a super upgrade, the rest power it up. */
  pending(t: Tank) {
    return Math.floor(t.level / SUPER_EVERY) - t.picks;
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
    if (this.mode === 'good' && t.first) return; // Normal mode: power up the one you have instead
    const cur = t.build.supers[k] ?? 0;
    if (cur >= SUPER_MAX_AGAIN + 1) return;
    t.build.supers[k] = cur + 1;
    if (!t.first) t.first = k;
    t.picks++;
    this.refresh(t);
  }

  /** Tim's page: in Normal mode picking a super upgrade again powers it up: more damage, faster, or its own special thing. */
  pickBoost(t: Tank, k: BoostKey) {
    if (this.mode !== 'good' || !t.first || this.pending(t) <= 0) return;
    const bo = (t.build.boost ??= {});
    if (!boostChoices(t.first, bo.x ?? 0).some((c) => c.key === k)) return;
    bo[k] = (bo[k] ?? 0) + 1;
    t.picks++;
    this.refresh(t);
  }

  private botSpend(t: Tank) {
    let guard0 = 200;
    while (this.mode === 'good' && t.first && this.pending(t) > 0 && guard0-- > 0) {
      const ch = boostChoices(t.first, t.build.boost?.x ?? 0);
      this.pickBoost(t, ch[Math.floor(Math.random() * ch.length)].key);
    }
    while (this.pending(t) > 0 && guard0-- > 0) {
      const owned = SUPERS.filter((s) => t.build.supers[s.k]);
      const pick = owned.length && Math.random() < 0.6 ? owned[Math.floor(Math.random() * owned.length)] : SUPERS[Math.floor(Math.random() * SUPERS.length)];
      this.pickSuper(t, pick.k);
      if (this.mode === 'good' && t.first) { this.botSpend(t); return; }
    }
    const like: StatKey[] = t.st.grind ? ['body', 'hp', 'spd', 'regen', 'body', 'sprint'] : ['dmg', 'rate', 'hp', 'spd', 'regen', 'bspd', 'dmg', 'rate', 'size', 'range', 'body'];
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

  private spawn(t: Tank) {
    if (t.id === 1) resetPerks();
    const m = this.map(t.zone), s = spawnArea(t.zone, t.team);
    const p = findSpawn(m, s.x, s.y, s.spread);
    t.x = p.x; t.y = p.y; t.alive = true; t.killer = '';
    t.a = t.team === 1 ? Math.PI : 0; t.ta = t.a;
    t.tp++;
    this.resetBuild(t, t.bot ? 1 + Math.floor(Math.random() * 6) : 1);
    t.ai = emptyAi();
  }

  respawn(t: Tank) { if (!t.alive && isArena(t.zone)) this.spawn(t); }

  setPerks(t: Tank, perks: PerkKey[], perm?: Partial<Record<StatKey, number>>, sup?: SuperKey[]) {
    t.perks = perks.slice(0, 10);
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
        t.look = packLook(unpackLook(Number(m.look) || 0));
        this.setPerks(t, Array.isArray(m.perks) ? m.perks : [], m.perm, m.sup);
        this.rosterDirty = true;
        break;
      case 'perks': this.setPerks(t, Array.isArray(m.perks) ? m.perks : [], m.perm, m.sup); break;
      case 'me':
        if (m.tp !== t.tp) break;
        if (Number.isFinite(m.x) && Number.isFinite(m.y)) { t.x = m.x; t.y = m.y; }
        if (Number.isFinite(m.a)) t.a = m.a;
        if (Number.isFinite(m.ta)) t.ta = m.ta;
        t.firing = m.f === 1 && t.alive;
        t.sprint = m.s === 1;
        break;
      case 'go': this.go(t, m.z === FFA || m.z === TEAMS ? m.z : LOBBY, m.team); break;
      case 'up': if (t.alive) this.upgrade(t, m.k); break;
      case 'super': if (t.alive) this.pickSuper(t, m.k); break;
      case 'boost': if (t.alive) this.pickBoost(t, m.k); break;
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
    this.groundTick();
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
      if (!t.alive) continue;
      if (t.bot) this.botThink(t, byZone.get(t.zone) ?? [], dt);
      if (!t.alive) continue;
      const near = byZone.get(t.zone) ?? [];
      if (t.firing && now >= t.nextShot && !t.st.noGun) {
        t.nextShot = now + t.st.reload * ruleAt(this.depthOf(t.zone)).reload; this.shoot(t, near);
        this.arena(t.zone).crack += crackOf(t.st.reload, t.bot);
        for (let k = 1; k <= Math.min(3, t.st.echo); k++) t.echoes.push(now + 0.22 * k);
      }
      // Echo: the same shot again a moment later
      for (let k = t.echoes.length - 1; k >= 0; k--) if (now >= t.echoes[k]) { t.echoes.splice(k, 1); this.shoot(t, near, true); }
      if (t.st.aura && now >= t.auraAt) this.tesla(t, near);
    }
    for (const [z, list] of byZone) if (isArena(z)) this.contact(z, list, dt);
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

  /** Tim's pick: the ground cracks with every shot, and when it can't take any more, everybody falls to the map below. */
  private groundTick() {
    for (const [z, a] of this.arenas) {
      const here = [...this.tanks.values()].filter((t) => t.zone === z), people = here.filter((t) => !t.bot).length;
      if (!people) {
        // nobody's home: the next player starts on top again
        if (this.depthOf(z)) { this.depths.delete(z); this.arenas.delete(z); this.bullets = this.bullets.filter((b) => b.zone !== z); }
        continue;
      }
      if (!a.breakAt && this.crackOf(z) >= 1) { a.breakAt = this.time + BREAK_TIME; this.emit({ k: 'quake', z }); }
      if (a.breakAt && this.time >= a.breakAt) this.fall(z);
    }
  }

  /** How cracked an arena's ground is, 0 to 1. */
  crackOf(z: Zone) {
    if (!isArena(z)) return 0;
    let people = 0, bots = 0;
    for (const t of this.tanks.values()) if (t.zone === z) { if (t.bot) bots++; else people++; }
    return Math.min(1, this.arena(z).crack / toughness(people, bots));
  }

  /** The map breaks. Everyone lands right below where they were and keeps their level and upgrades. */
  fall(z: Zone) {
    this.depths.set(z, this.depthOf(z) + 1);
    this.arenas.delete(z);
    this.bullets = this.bullets.filter((b) => b.zone !== z);
    const m = this.arena(z).map, L = layerAt(m.depth)!;
    for (const t of this.tanks.values()) {
      if (t.zone !== z) continue;
      if (!t.bot) { this.needBlocks.add(t.id); this.emit({ k: 'fall', to: t.id, n: m.depth, text: L.text }); }
      if (!t.alive) continue;
      let p = { x: t.x, y: t.y };
      for (const spread of [30, 120, 300, 700]) { p = findSpawn(m, t.x, t.y, spread); if (!hitsWall(m, p.x, p.y, TANK_R)) break; }
      t.x = p.x; t.y = p.y; t.tp++;
      t.burnUntil = 0; t.iceUntil = 0; t.stunUntil = 0; t.echoes = [];
      t.hp = Math.min(t.st.maxHp, t.hp + t.st.maxHp * 0.3); // a soft landing
      t.ai = emptyAi();
      if (!t.bot) this.gainXp(t, needFor(t.level) * 0.3);
    }
  }

  private shoot(t: Tank, near: Tank[], echo = false) {
    const st = t.st;
    // Tim's page: Fire makes the flames wider and wider until they go all the way around your tank
    if (st.fireArc) {
      if (this.bullets.length > BULLET_CAP) return;
      const full = st.fireArc >= Math.PI * 2 - 0.01;
      const n = Math.min(26, Math.max(3, Math.round(st.fireArc / (Math.PI / 12))) + (st.count - 1) * 2);
      for (let i = 0; i < n; i++) {
        const ang = t.ta + (full ? (i / n) * Math.PI * 2 : (i / (n - 1) - 0.5) * st.fireArc) + (Math.random() - 0.5) * 0.12;
        const c = Math.cos(ang), s = Math.sin(ang), off = TANK_R + 6;
        this.addBullet(t, t.x + c * off, t.y + s * off, ang, st.dmg, st.bsize * (0.8 + Math.random() * 0.5), st.range * (0.8 + Math.random() * 0.3), true);
      }
      if (!echo) this.kick(t);
      return;
    }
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
        let ang = t.ta + d + (i - (per - 1) / 2) * step;
        let size = st.bsize, dmg = st.dmg, range = st.range, look = -1, sp = 1;
        if (st.chaos) {
          // Chaos Cannon: every bullet is random
          const k = Math.random();
          size *= 0.35 + k * 2.4; dmg *= 0.6 + k * 1.1; sp = 0.5 + Math.random() * 1.2; range *= 0.6 + Math.random() * 0.9;
          ang += (Math.random() - 0.5) * 0.35; look = Math.floor(Math.random() * SHOTS.length);
        }
        const c = Math.cos(ang), s = Math.sin(ang), off = TANK_R + size + 2;
        const bl = this.addBullet(t, t.x + c * off, t.y + s * off, ang, dmg, size, range, true, di > 0 && !st.ring);
        if (look >= 0) { bl.look = look; bl.vx *= sp; bl.vy *= sp; }
        if (st.curve && st.chaos) bl.base = Math.random() < 0.5 ? -1 : 1; // which way it curls
      }
    });
    if (!echo) this.kick(t);
  }

  /** A little kick back for bots, and Recoil Rocket's big blast for everyone. */
  private kick(t: Tank) {
    const k = t.st.recoil || (t.bot ? 1.5 : 0);
    if (!k) return;
    const dx = -Math.cos(t.ta) * k, dy = -Math.sin(t.ta) * k;
    if (t.bot) { const p = move(this.map(t.zone), t.x, t.y, dx, dy, TANK_R); t.x = p.x; t.y = p.y; }
    else this.emit({ k: 'push', to: t.id, dx, dy });
  }

  /** Tesla Coil: zap the closest enemy (or shape) close by, twice a second. */
  private tesla(t: Tank, near: Tank[]) {
    t.auraAt = this.time + 0.5;
    let best = t.st.aura, hit: Tank | null = null;
    for (const o of near) {
      if (!o.alive || !this.foes(o, { team: t.team, owner: t.id })) continue;
      const d = Math.hypot(o.x - t.x, o.y - t.y);
      if (d < best) { best = d; hit = o; }
    }
    if (hit) {
      this.emit({ k: 'zap', z: t.zone, x: Math.round(t.x), y: Math.round(t.y), x2: Math.round(hit.x), y2: Math.round(hit.y), team: t.team, owner: t.id });
      this.hitTank(hit, t, t.st.dmg * 1.2, t.st, (hit.x - t.x) / (best || 1), (hit.y - t.y) / (best || 1));
      return;
    }
    const a = this.arena(t.zone), m = a.map;
    let bb = t.st.aura, bi = -1;
    blocksNear(m, t.x, t.y, t.st.aura, (i) => { const d = Math.hypot(m.bx[i] - t.x, m.by[i] - t.y); if (d < bb) { bb = d; bi = i; } });
    if (bi >= 0) {
      this.emit({ k: 'zap', z: t.zone, x: Math.round(t.x), y: Math.round(t.y), x2: Math.round(m.bx[bi]), y2: Math.round(m.by[bi]), team: t.team, owner: t.id });
      this.hurtBlock(a, bi, t.st.dmg * 1.2 * t.st.blockMul, t);
    }
  }

  /** Body damage (Tim's page): tanks hurt whatever they touch. Grinder makes it a lot. */
  private contact(z: Zone, list: Tank[], dt: number) {
    const now = this.time, a = this.arena(z), m = a.map, R2 = (TANK_R * 2 + 2) ** 2;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const o = list[j];
        if (!o.alive || (t.team >= 0 && t.team === o.team)) continue;
        if ((t.x - o.x) ** 2 + (t.y - o.y) ** 2 > R2) continue;
        this.ram(t, o, dt);
        if (t.alive && o.alive) this.ram(o, t, dt);
      }
      if (!t.alive) continue;
      blocksNear(m, t.x, t.y, TANK_R + 60, (bi) => {
        const half = SHAPES[m.bk[bi]].size / 2;
        if (Math.hypot(m.bx[bi] - t.x, m.by[bi] - t.y) > TANK_R + half + 4) return;
        this.hurtBlock(a, bi, t.st.body * t.st.blockMul * dt, t);
        if (t.st.grind && now > t.grindFx) { t.grindFx = now + 0.12; this.emit({ k: 'grind', z, x: Math.round((t.x + m.bx[bi]) / 2), y: Math.round((t.y + m.by[bi]) / 2) }); }
        if (t.st.lifesteal && t.st.grind) t.hp = Math.min(t.st.maxHp, t.hp + t.st.body * dt * t.st.lifesteal);
      });
    }
  }

  private ram(t: Tank, o: Tank, dt: number) {
    const now = this.time, dmg = t.st.body * dt;
    o.lastHurt = now;
    const before = o.hp;
    this.hurt(o, dmg, t, false, false);
    if (t.st.lifesteal && t.st.grind) t.hp = Math.min(t.st.maxHp, t.hp + (before - Math.max(0, o.hp)) * t.st.lifesteal);
    if (t.st.grind && now > t.grindFx) { t.grindFx = now + 0.12; this.emit({ k: 'grind', z: t.zone, x: Math.round((t.x + o.x) / 2), y: Math.round((t.y + o.y) / 2) }); }
  }

  private addBullet(t: Tank | { id: number; team: number; zone: Zone; st: TankStats; x?: number; y?: number }, x: number, y: number, ang: number, dmg: number, r: number, max: number, split: boolean, back = false, ember = false): Bullet {
    const st = t.st, now = this.time;
    const orbit = !ember && st.orbit > 0 && t.x != null;
    const rule = ruleAt(this.depthOf(t.zone)), speed = st.bspeed * rule.bspeed;
    r *= rule.size; max *= rule.range;
    const bl: Bullet = {
      id: this.nextBullet++, zone: t.zone, owner: t.id, team: t.team,
      x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r, r0: r,
      dmg, dist: 0, max, pierce: st.pierce, hit: [],
      seek: st.seeker, target: -1, retarget: 0,
      st, age: 0, base: ang, bounce: st.bounce + rule.bounce, split: split && st.split > 0, back, mineUntil: 0, look: ember ? SHOTS.indexOf('ember') : st.look,
      orbUntil: orbit ? now + st.orbit : 0, orbA: orbit ? Math.atan2(y - t.y!, x - t.x!) : 0, orbR: TANK_R + 26 + Math.random() * 24,
      splits: ember ? 0 : st.splitter, splitAt: now + 0.35, trailAt: now + 0.1, ember,
    };
    this.bullets.push(bl);
    return bl;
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
    const width = 10 + st.bsize * (st.grind ? 8 : 1);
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
    this.hurt(t, dmg, owner, true);
    if (owner && st.lifesteal && owner.alive) owner.hp = Math.min(owner.st.maxHp, owner.hp + (before - Math.max(0, t.hp)) * st.lifesteal);
    if (st.burnDps) { t.burnUntil = now + st.burnTime; t.burnDps = st.burnDps; t.burnBy = owner?.id ?? -1; t.burnKind = st.burnKind; }
    if (st.slow) { t.iceUntil = now + st.slowTime; t.iceSlow = st.slow; }
    if (st.stun) t.stunUntil = now + st.stun;
    if (st.knock || (st.pull && owner)) {
      let dx = dirX * st.knock * 0.3, dy = dirY * st.knock * 0.3;
      // Magnet: yank them toward the shooter
      if (st.pull && owner) {
        const ox = owner.x - t.x, oy = owner.y - t.y, d = Math.hypot(ox, oy) || 1;
        const k = Math.min(st.pull * 0.4, Math.max(0, d - TANK_R * 2.5));
        dx += (ox / d) * k; dy += (oy / d) * k;
      }
      if (t.bot) { const p = move(this.map(t.zone), t.x, t.y, dx, dy, TANK_R); t.x = p.x; t.y = p.y; }
      else this.emit({ k: 'push', to: t.id, dx, dy });
    }
    if (owner && st.rush) owner.rushUntil = now + 1.2;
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
    const n = b.st.split, owner = { id: b.owner, team: b.team, zone: b.zone, st: { ...b.st, split: 0, splash: 0, mine: 0, seeker: false, boomerang: false, splitter: 0, trail: 0, orbit: 0 } };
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
      // Orbiter: circle the owner, then fly off the way it's going
      if (b.orbUntil) {
        const o = this.tanks.get(b.owner);
        if (!o || !o.alive || o.zone !== b.zone || now > b.orbUntil) {
          b.orbUntil = 0;
          const ta = b.orbA + Math.PI / 2;
          b.vx = Math.cos(ta) * st.bspeed; b.vy = Math.sin(ta) * st.bspeed; b.base = ta; b.dist = 0;
        } else {
          const w = 5;
          b.orbA += w * dt;
          const nx = o.x + Math.cos(b.orbA) * b.orbR, ny = o.y + Math.sin(b.orbA) * b.orbR;
          b.vx = (nx - b.x) / dt; b.vy = (ny - b.y) / dt;
          sp = Math.hypot(b.vx, b.vy);
          b.x = nx; b.y = ny;
          this.bulletHits(b, a, tanks, now);
          keep.push(b);
          continue;
        }
      }
      if (st.curve && !b.mineUntil) {
        const turn = st.curve * dt * (st.chaos ? b.base : 1);
        const c = Math.cos(turn), s = Math.sin(turn);
        const vx = b.vx * c - b.vy * s; b.vy = b.vx * s + b.vy * c; b.vx = vx;
      }
      // Splitter: split in two while flying
      if (b.splits > 0 && now > b.splitAt && this.bullets.length + keep.length < BULLET_CAP) {
        b.splits--; b.splitAt = now + 0.35;
        const ang = Math.atan2(b.vy, b.vx), owner = { id: b.owner, team: b.team, zone: b.zone, st };
        const twin = this.addBullet(owner, b.x, b.y, ang + 0.28, b.dmg, b.r, b.max, b.split);
        twin.dist = b.dist; twin.splits = b.splits; twin.splitAt = b.splitAt; twin.hit = b.hit.slice(); twin.look = b.look;
        b.vx = Math.cos(ang - 0.28) * sp; b.vy = Math.sin(ang - 0.28) * sp; b.base = ang - 0.28;
      }
      // Trailblazer: drop embers that burn for a moment
      if (st.trail && !b.ember && now > b.trailAt && this.bullets.length + keep.length < BULLET_CAP) {
        b.trailAt = now + 0.16 / st.trail;
        const owner = { id: b.owner, team: b.team, zone: b.zone, st: { ...st, mine: 0, splash: 0, split: 0, splitter: 0, orbit: 0, trail: 0, seeker: false, burnDps: Math.max(st.burnDps, st.dmg * 0.25), burnTime: Math.max(st.burnTime, 2) } };
        const e = this.addBullet(owner, b.x, b.y, 0, b.dmg * 0.25, Math.max(4, b.r0 * 0.7), 1, false, false, true);
        e.vx = e.vy = 0; e.mineUntil = now + 1.6; e.pierce = 2;
      }
      if (b.mineUntil) {
        if (now > b.mineUntil) { if (!b.ember) this.burst(b); continue; }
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
          if (!st.ghost && solidAt(m, Math.floor(b.x / TS), Math.floor(b.y / TS))) {
            if (b.bounce > 0) {
              // bounce: flip whichever way went into the wall
              b.bounce--;
              const hitX = solidAt(m, Math.floor(b.x / TS), Math.floor(py / TS)), hitY = solidAt(m, Math.floor(px / TS), Math.floor(b.y / TS));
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
        if (this.bulletHits(b, a, tanks, now)) { dead = true; break; }
      }
      if (!dead) keep.push(b);
    }
    this.bullets = keep.concat(extra);
  }

  /** Checks a bullet against tanks and shapes where it is now. True if it's used up. */
  private bulletHits(b: Bullet, a: Arena, tanks: Tank[], now: number): boolean {
    const st = b.st, m = a.map, sp = Math.hypot(b.vx, b.vy);
    const grow = b.r / b.r0;
    const dmg = b.dmg * (st.perTile ? 1 + st.perTile * (b.dist / TS) : 1) * (st.grow ? grow : 1);
    for (const t of tanks) {
      if (!t.alive || !this.foes(t, b) || b.hit.includes(t.id)) continue;
      if ((t.x - b.x) ** 2 + (t.y - b.y) ** 2 > (TANK_R + b.r) ** 2) continue;
      const owner = this.tanks.get(b.owner) ?? null;
      const spd = sp || 1;
      this.hitTank(t, owner, dmg, st, sp ? b.vx / spd : 0, sp ? b.vy / spd : 0);
      b.hit.push(t.id);
      if (b.pierce > 0) b.pierce--;
      else { if (st.splash) this.splash(b, t.id); this.burst(b); return true; }
    }
    let dead = false;
    blocksNear(m, b.x, b.y, b.r + 40, (i) => {
      if (dead || b.hit.includes(-1 - i)) return;
      const half = SHAPES[m.bk[i]].size / 2;
      if ((m.bx[i] - b.x) ** 2 + (m.by[i] - b.y) ** 2 > (half + b.r) ** 2) return;
      const owner = this.tanks.get(b.owner) ?? null;
      this.hurtBlock(a, i, dmg * st.blockMul, owner);
      if (st.burnDps && m.bhp[i] > 0) a.burning.push({ i, until: now + st.burnTime, dps: st.burnDps, by: b.owner });
      b.hit.push(-1 - i);
      if (b.pierce > 0) b.pierce--;
      else { if (st.splash) this.splash(b, -1 - i); this.burst(b); dead = true; }
    });
    return dead;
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
    if (!v.alive || (v.id === 1 && modOn('god'))) return;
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
    // Last Laugh: blow up and hurt everyone close by
    if (v.st.deathBoom) {
      const rad = 150 + 25 * v.st.deathBoom, dmg = v.st.maxHp * 0.35 * v.st.deathBoom;
      this.emit({ k: 'boom', z: v.zone, x: v.x, y: v.y, n: rad });
      for (const o of this.tanks.values()) {
        if (o === v || o.zone !== v.zone || !o.alive || !this.foes(o, { team: v.team, owner: v.id })) continue;
        const d = Math.hypot(o.x - v.x, o.y - v.y);
        if (d < rad + TANK_R) this.hurt(o, dmg * (1 - d / (rad + TANK_R) * 0.5), v, true, false);
      }
    }
    if (by && by !== v && by.zone === v.zone) {
      by.kills++;
      if (by.id === 1) { gameEvent('ko'); if (by.kills % CARD_EVERY === 0) tankCard(by.kills, () => this.retune()); }
      if (by.st.feast && by.alive) { by.hp = Math.min(by.st.maxHp, by.hp + by.st.maxHp * by.st.feast); this.emit({ k: 'pop', z: by.zone, x: by.x, y: by.y - 34, text: 'YUM!' }); }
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
      if (now > ai.huntUntil) { ai.hunt = Math.random() < 0.5; ai.huntUntil = now + 12 + Math.random() * 18; }
      if (target < 0 && !ai.hunt) {
        let bb = 520;
        blocksNear(m, t.x, t.y, 520, (i) => { const d = Math.hypot(m.bx[i] - t.x, m.by[i] - t.y) - m.bk[i] * 12; if (d < bb) { bb = d; ai.block = i; } });
      }
      // stuck on a wall? try another way for a bit
      const moved = Math.hypot(t.x - ai.lx, t.y - ai.ly);
      ai.lx = t.x; ai.ly = t.y;
      if (moved < t.st.speed * 0.08) { ai.stuck = now + 0.8 + Math.random(); ai.wander = Math.random() * Math.PI * 2; }
      if (Math.random() < 0.05) ai.strafe *= -1;
      if (target < 0 && ai.block < 0 && now > ai.stuck && (ai.hunt || Math.random() < 0.15)) {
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
      const lead = d / t.st.bspeed;
      aimX = tg.x + Math.cos(tg.a) * tg.st.speed * lead * 0.5; aimY = tg.y + Math.sin(tg.a) * tg.st.speed * lead * 0.5;
      const to = Math.atan2(tg.y - t.y, tg.x - t.x);
      // Grinders (and Juggernauts) drive right into you; everyone else keeps a little space
      const rammer = t.st.grind || t.st.body > 40;
      goal = rammer || d > 360 ? to : d < 200 ? to + Math.PI : to + (Math.PI / 2) * ai.strafe;
      want = Math.min(t.st.range, 650);
      t.firing = d < want;
      // sprint at enemies now and then
      if (now > t.sprintReady && (rammer ? d < 420 && d > 90 : d > 380) && Math.random() < dt * 1.5) { t.sprintUntil = now + TURBO_TIME; t.sprintReady = now + t.st.sprintCd + 1; }
    } else if (ai.block >= 0 && m.bhp[ai.block] > 0) {
      aimX = m.bx[ai.block]; aimY = m.by[ai.block];
      const d = Math.hypot(aimX - t.x, aimY - t.y);
      goal = d > 220 || t.st.grind ? Math.atan2(aimY - t.y, aimX - t.x) : ai.wander;
      t.firing = d < t.st.range * 0.9;
    } else t.firing = false;
    if (now < ai.stuck) goal = ai.wander;
    if (!Number.isNaN(aimX)) {
      const wantA = Math.atan2(aimY - t.y, aimX - t.x);
      t.ta += Math.max(-6 * dt, Math.min(6 * dt, angTo(t.ta, wantA)));
      if (Math.abs(angTo(t.ta, wantA)) > 0.35) t.firing = false;
    } else t.ta += angTo(t.ta, t.a) * Math.min(1, dt * 4);
    if (now < t.stunUntil) return;
    t.sprint = now < t.sprintUntil;
    const sp = t.st.speed * ruleAt(this.depthOf(t.zone)).speed * (now < t.iceUntil ? 1 - t.iceSlow : 1) * (modOn('sleepy') ? 0.4 : 0.85) * (t.sprint ? TURBO_MUL : 1) * (now < t.rushUntil ? 1 + t.st.rush : 1);
    t.a += angTo(t.a, goal) * Math.min(1, dt * 6);
    const p = move(m, t.x, t.y, Math.cos(t.a) * sp * dt, Math.sin(t.a) * sp * dt, TANK_R);
    t.x = p.x; t.y = p.y;
  }

  // ---------- snapshots ----------
  private packTank(t: Tank) {
    const now = this.time, s = t.build.supers;
    const burning = now < t.burnUntil;
    const bits = (burning && t.burnKind === 0 ? F_BURN : 0) | (burning && t.burnKind !== 0 ? F_POISON : 0) | (now < t.iceUntil ? F_ICE : 0) | (t.st.shield ? F_SHIELD : 0) | (t.perks.includes('gold') || t.titan ? F_GOLD : 0)
      | (t.alive ? 0 : F_DEAD) | (s.shower ? F_SHOWER : 0) | (s.crusher ? F_CRUSH : 0) | (s.fire ? F_FIRE : 0) | (s.ice ? F_ICEGUN : 0) | (s.seeker ? F_SEEK : 0) | (t.bot ? F_BOT : 0)
      | (now < t.stunUntil ? F_STUN : 0) | (t.st.guard ? F_GUARD : 0) | (t.sprint && t.alive ? F_SPRINT : 0) | (t.st.grind ? F_GRIND : 0) | (t.st.noGun ? F_NOGUN : 0);
    // the gun's look: the first super upgrade picked (Tim's page)
    const gun = t.first ? superIndex(t.first) + 1 : 0;
    return [t.id, Math.round(t.x), Math.round(t.y), r2(t.a), r2(t.ta), Math.ceil(t.hp), Math.round(t.st.maxHp), t.level, t.team, bits, t.tp, t.st.fireArc ? Math.min(5, 1 + t.st.tier) : t.st.count, gun, t.st.tier];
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
      x: Math.round(me.x), y: Math.round(me.y), sp: (now < me.stunUntil ? 0 : now < me.iceUntil ? 1 - me.iceSlow : 1) * (now < me.rushUntil ? 1 + me.st.rush : 1), speed: me.st.speed * ruleAt(this.depthOf(z)).speed,
      mode: this.mode, rail: me.st.rail, first: me.first, bo: me.build.boost ?? {}, scd: r2(me.st.sprintCd), nogun: me.st.noGun,
    } : null;
    return { t: 's', time: r2(this.time), z, seed: this.seedOf(z), d: this.depthOf(z), cr: r2(this.crackOf(z)), T, B, me: info, cnt };
  }
}
