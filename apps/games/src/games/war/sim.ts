// War: the battle itself (no DOM, so it runs the same on the host's screen and in tests). The host's game is the
// real one: friends send what they buy and where their hero goes, and draw the snapshots the host sends back.
import {
  BANNERS, BASE_INCOME, BOT_NAMES, CASTLE_COST, CASTLE_HP, CASTLE_MAX, CRY_CD, CRY_R, CRY_TIME, DIFFS, DRILL_COST, DRILL_MAX,
  EMBLEMS, EXT_INCOME, HERO_CD, HERO_DMG, HERO_HP, HERO_MAX, HERO_RANGE, LINE_MAX, LINE_SPEED, MAX_PLAYERS, MOUNTS,
  COMEBACK, OVERTIME, REPAIR_CD, START_GOLD, THEMES, TOWERS, UNITS, BARRACKS_COST, BARRACKS_MAX, REINFORCE_CD, REINFORCE_N, SMITH_STEP, WAVE, drillMult, smithCost, extPrice, heroCost,
  lineStat, lineUpCost, reinforceCost, repairCost, towerSlots, ARMY_MAX, barracksSpeed, kindOf, spaceOf, squadLimit, CRAM, BLAST_HITS, BOTS_ONLY, FLAGS, MEND_WALLS, POISON, bannerV,
} from './data';

export { MAX_PLAYERS };
export const STEP = 1 / 20;
export type Phase = 'lobby' | 'count' | 'war' | 'end';

export interface Ent {
  id: number; owner: number; kind: 'unit' | 'hero' | 'tower' | 'castle' | 'boss';
  x: number; y: number; hp: number; max: number; r: number; fly: boolean; dead: boolean;
  /** Poisoned until this time, by whom, and when it bites next. */
  sick?: number; sickBy?: number; sickAt?: number;
  /** Buildings: when menders can patch it up again. */
  mendAt?: number;
}
interface Unit extends Ent { kind: 'unit'; k: number; lvl: number; n: number; base: number; cd: number; tgt: Ent | null; retarget: number; atk: number; face: number; buff: number; go: boolean; side: number;
  /** On a raid: the player whose castle this soldier was sent to (-1: not raiding). */
  raid: number }
interface Tower extends Ent { kind: 'tower'; tier: number; slot: number; cd: number; aim: number }
interface Castle extends Ent { kind: 'castle'; lvl: number; cd: number; aim: number }
interface Hero extends Ent {
  kind: 'hero'; cd: number; respawn: number; tgt: Ent | null; mx: number; my: number; gx: number; gy: number; go: boolean;
  atk: number; face: number; hurtAt: number; anchorX: number; anchorY: number;
}
interface Line { k: number; lvl: number; t: number }

export interface Player {
  id: number; name: string; bot: boolean; diff: number; banner: number; emblem: number; slot: number;
  alive: boolean; place: number; gold: number; earned: number; ext: number; drill: number;
  castle: Castle; repairCd: number; lines: Line[]; towers: (Tower | null)[]; hero: Hero; heroLv: number[];
  target: number; cryCd: number; cryT: number; kills: number; castles: number; think: number; style: number;
  barracks: number; reinforced: number; reinforceCd: number; waveT: number; hold: boolean; smithW: number; smithA: number;
  /** Joined while every castle was taken: watches until the next war. */
  watching: boolean;
}

/** Fx: small things the screens draw (shots, booms, deaths, gold). */
export type Fx =
  | ['a', number, number, number, number, number, number] // shot: x0 y0 x1 y1 duration(cs) style
  | ['b', number, number, number] // boom: x y radius
  | ['d', number, number, number] // death: x y owner
  | ['$', number, number, number, number] // gold: x y amount player
  | ['z', number[]] // lightning: x y x y ...
  | ['r', number, number, number, number] // rail beam
  | ['w', number, number] // meteor warning
  | ['m', string, number]; // message, for player (-1 = everyone)

export const SHOT_STYLES = ['arrow', 'orb', 'fire', 'rock', 'bolt', 'ball'] as const;

export interface Settings { diff: number; theme: number }

export type ToHost =
  | { t: 'hello'; name: string; banner: number }
  | { t: 'mv'; x: number; y: number }
  | { t: 'go'; x: number; y: number }
  | { t: 'do'; a: string; n?: number }
  /** Send some soldiers to raid player `to`: how many of each kind, in the order of UNITS. */
  | { t: 'raid'; to: number; c: number[] };

export interface SnapP { id: number; gold: number; inc: number; hp: number; alive: boolean; hx: number; hy: number; hhp: number; dead: number; cry: boolean; face: number; atk: boolean; repairCd: number; cryCd: number; reinforceCd: number; wave: number; sick: boolean }
export interface Snap {
  t: 's'; ph: Phase; c: number; l: number; ev: [string, number] | 0; bo: [number, number, number] | 0; ch: [number, number] | 0;
  P: (number)[][]; U: number[]; TW: number[]; fx: Fx[]; win: number;
}
export interface DetailP {
  id: number; name: string; bot: boolean; diff: number; banner: number; emblem: number; slot: number; alive: boolean; place: number;
  lvl: number; max: number; ext: number; drill: number; lines: [number, number][]; towers: number[]; heroLv: number[];
  target: number; kills: number; castles: number; watching: boolean; earned: number; barracks: number; reinforced: number; smithW: number; smithA: number; hold: boolean;
}
export interface Details { t: 'd'; n: number; R: number; theme: number; seed: number; set: Settings; players: DetailP[] }
export type ToFriend = Snap | Details | { t: 'you'; id: number } | { t: 'full' };

export function unpackP(a: number[]): SnapP {
  return { id: a[0], gold: a[1], inc: a[2] / 10, hp: a[3], alive: !!a[4], hx: a[5], hy: a[6], hhp: a[7] / 100, dead: a[8], cry: !!a[9], face: a[10], atk: !!a[11], repairCd: a[12], cryCd: a[13], reinforceCd: a[14] ?? 0, wave: a[15] ?? 0, sick: !!a[16] };
}

// ---------- the map ----------
export const ringR = (n: number) => (n <= 2 ? 640 : n === 3 ? 720 : n === 4 ? 800 : 870);
export const arenaR = (n: number) => ringR(n) + 360;
export const baseAngle = (slot: number, n: number) => Math.PI / 2 + (Math.PI * 2 * slot) / n;
export function basePos(slot: number, n: number) {
  const a = baseAngle(slot, n), R = ringR(n);
  return { x: Math.cos(a) * R, y: Math.sin(a) * R, a };
}
/** Where tower `j` stands around a castle at angle a (in front and to the sides). */
const SLOT_ANG = [-0.55, 0.55, -1.25, 1.25, -1.95, 1.95];
export function towerPos(cx: number, cy: number, a: number, j: number) {
  const inA = a + Math.PI + SLOT_ANG[j];
  return { x: cx + Math.cos(inA) * 110, y: cy + Math.sin(inA) * 110 };
}
/** Extractor `i` sits in rows behind the castle. */
export function extPos(cx: number, cy: number, a: number, i: number) {
  const col = i % 8, row = Math.floor(i / 8);
  const ox = Math.cos(a), oy = Math.sin(a), tx = -oy, ty = ox;
  const back = 112 + row * 32, side = (col - 3.5) * 32;
  return { x: cx + ox * back + tx * side, y: cy + oy * back + ty * side };
}
export const CASTLE_R = 52, TOWER_R = 18;

const dist2 = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Host {
  players = new Map<number, Player>();
  phase: Phase = 'lobby';
  clock = 0;
  left = 0;
  set: Settings = { diff: 1, theme: -1 };
  theme = 0;
  seed = 1;
  n = 2;
  units: Unit[] = [];
  boss: (Ent & { cd: number; tgt: Ent | null }) | null = null;
  chest: { x: number; y: number; left: number } | null = null;
  event: { k: string; left: number } | null = null;
  private behind = new Set<number>();
  private toldBehind = new Set<number>();
  nextEvent = 0;
  winner = -1;
  private fx: Fx[] = [];
  private hits: { at: number; tgt: Ent | null; x: number; y: number; dmg: number; owner: number; splash: number; air: boolean; src: number; n: number }[] = [];
  private meteors: { at: number; x: number; y: number }[] = [];
  private nextId = 1;
  private nextPid = 1;
  private acc = 0;
  private otSaid = false;
  /** Seconds since the last person's castle fell, with only bots still fighting. */
  private botsOnly = 0;
  /** Called when a war ends, with the winner's id. */
  onWarEnd: ((winner: number) => void) | null = null;

  // ---------- people ----------
  private newPlayer(name: string, bot: boolean, banner: number): Player {
    const id = this.nextPid++;
    const used = new Set([...this.players.values()].map((p) => p.emblem));
    const emblem = EMBLEMS.findIndex((_, i) => !used.has(i));
    const p: Player = {
      id, name, bot, diff: this.set.diff, banner, emblem: Math.max(0, emblem), slot: 0, alive: false, place: 0, gold: 0, earned: 0, ext: 0, drill: 0,
      castle: this.mkCastle(id), repairCd: 0, lines: [], towers: [], hero: this.mkHero(id), heroLv: [0, 0, 0, 0],
      target: -1, cryCd: 0, cryT: 0, kills: 0, castles: 0, think: rnd(0, 1), style: Math.floor(Math.random() * 4), watching: false,
      barracks: 0, reinforced: 0, reinforceCd: 0, waveT: WAVE, hold: false, smithW: 0, smithA: 0,
    };
    this.players.set(id, p);
    return p;
  }
  private mkCastle(owner: number): Castle {
    return { id: this.nextId++, owner, kind: 'castle', x: 0, y: 0, hp: 1, max: 1, r: CASTLE_R, fly: false, dead: true, lvl: 1, cd: 0, aim: 0 };
  }
  private mkHero(owner: number): Hero {
    return { id: this.nextId++, owner, kind: 'hero', x: 0, y: 0, hp: 1, max: 1, r: 10, fly: false, dead: true, cd: 0, respawn: 0, tgt: null, mx: 0, my: 0, gx: 0, gy: 0, go: false, atk: -9, face: 1, hurtAt: -9, anchorX: 0, anchorY: 0 };
  }

  humans() { return [...this.players.values()].filter((p) => !p.bot); }
  bots() { return [...this.players.values()].filter((p) => p.bot); }

  /** A person joins. In the middle of a war they take over a bot's castle, or watch. */
  addHuman(name: string, banner = 0): Player {
    if (this.phase === 'war' || this.phase === 'count') {
      const bot = this.bots().find((b) => b.alive) ?? this.bots()[0];
      if (bot && this.phase === 'war' && bot.alive) {
        bot.bot = false; bot.name = cleanName(name);
        this.say(`${bot.name} took over a castle!`);
        return bot;
      }
      const p = this.newPlayer(cleanName(name), false, banner);
      p.watching = true;
      return p;
    }
    return this.newPlayer(cleanName(name), false, Math.max(0, Math.min(BANNERS.length - 1, banner | 0)));
  }
  addBot() {
    if (this.phase !== 'lobby' || this.players.size >= MAX_PLAYERS) return;
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? 'Bot';
    const p = this.newPlayer(name, true, Math.floor(Math.random() * 8)); // plain or the first row
    p.diff = this.set.diff;
  }
  removeBot() {
    if (this.phase !== 'lobby') return;
    const b = this.bots().pop();
    if (b) this.players.delete(b.id);
  }
  /** Someone left: in a war a bot keeps their castle going. */
  remove(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    if (this.phase === 'war' && p.alive) { p.bot = true; p.diff = this.set.diff; p.name += ' 🤖'; return; }
    this.players.delete(id);
  }
  rename(id: number, name: string, banner?: number) {
    const p = this.players.get(id);
    if (!p) return;
    p.name = cleanName(name);
    if (banner != null && this.phase === 'lobby') p.banner = Math.max(0, Math.min(BANNERS.length - 1, banner | 0));
  }
  setBanner(id: number, b: number) {
    const p = this.players.get(id);
    if (p && this.phase === 'lobby') p.banner = Math.max(0, Math.min(BANNERS.length - 1, b | 0));
  }
  setDiff(d: number) { this.set.diff = Math.max(0, Math.min(DIFFS.length - 1, d)); for (const b of this.bots()) b.diff = this.set.diff; }
  setTheme(t: number) { this.set.theme = ((t + 1 + THEMES.length + 1) % (THEMES.length + 1)) - 1; }

  // ---------- starting ----------
  start() {
    const ps = [...this.players.values()];
    if (this.phase !== 'lobby' || ps.length < 2) return false;
    this.n = ps.length;
    this.theme = this.set.theme < 0 ? Math.floor(Math.random() * THEMES.length) : this.set.theme;
    this.seed = Math.floor(Math.random() * 1e9);
    // mixed seats, so it isn't always the same neighbours
    const order = ps.sort(() => Math.random() - 0.5);
    order.forEach((p, i) => this.setUp(p, i));
    this.units = []; this.hits = []; this.meteors = []; this.boss = null; this.chest = null; this.event = null;
    this.behind.clear(); this.toldBehind.clear();
    this.clock = 0; this.nextEvent = 95; this.winner = -1; this.otSaid = false; this.botsOnly = 0;
    this.phase = 'count'; this.left = 3;
    return true;
  }
  private setUp(p: Player, slot: number) {
    const b = basePos(slot, this.n);
    p.slot = slot; p.alive = true; p.place = 0; p.watching = false;
    p.gold = START_GOLD + bannerV(p.banner, 1); p.earned = 0; p.ext = 0; p.drill = 0;
    p.lines = []; p.towers = []; const ride = bannerV(p.banner, 5);
    p.heroLv = [0, Math.max(0, ride - HERO_MAX), Math.min(HERO_MAX, ride), 0];
    p.target = -1; p.cryCd = 0; p.cryT = 0; p.kills = 0; p.castles = 0; p.repairCd = 0; p.barracks = 0; p.reinforced = 0; p.reinforceCd = 0; p.waveT = WAVE + 8; p.hold = false; p.smithW = 0; p.smithA = 0;
    const c = p.castle;
    Object.assign(c, { x: b.x, y: b.y, lvl: 1, dead: false, cd: 0 });
    c.max = c.hp = this.castleMax(p);
    this.spawnHero(p);
  }
  private castleMax(p: Player) { return Math.round(CASTLE_HP[p.castle.lvl - 1] * (1 + bannerV(p.banner, 3) / 100)); }
  private front(p: Player, d = 80) {
    const a = baseAngle(p.slot, this.n);
    return { x: p.castle.x - Math.cos(a) * d, y: p.castle.y - Math.sin(a) * d, a };
  }
  private spawnHero(p: Player) {
    const h = p.hero, f = this.front(p, 70);
    h.x = f.x; h.y = f.y; h.dead = false; h.sick = 0; h.go = false; h.mx = h.my = 0; h.tgt = null;
    h.anchorX = h.x; h.anchorY = h.y;
    this.heroStats(p);
    h.hp = h.max;
  }
  private heroStats(p: Player) {
    const h = p.hero, mo = p.heroLv[2];
    const was = h.max;
    h.max = this.heroMax(p);
    if (!h.dead && was > 1) h.hp = Math.min(h.max, h.hp + (h.max - was));
    h.r = mo > 0 ? 14 : 10;
    h.fly = mo >= 5;
  }
  /** A hero's full health, before any poison. */
  private heroMax(p: Player) { return Math.round(HERO_HP * (1 + 0.5 * p.heroLv[1]) + (p.heroLv[2] >= 3 ? 80 : 0)); }
  heroDmg(p: Player) { return HERO_DMG * (1 + 0.35 * p.heroLv[0]); }

  // ---------- money ----------
  income(p: Player) {
    let inc = (BASE_INCOME + p.ext * EXT_INCOME * drillMult(p.drill));
    if (p.bot) inc *= DIFFS[p.diff].income;
    if (this.event?.k === 'rush') inc *= 2;
    if (this.behind.has(p.id)) inc *= COMEBACK.pay;
    return inc;
  }
  /** What a player's mines make, before any bonus. */
  private digs(p: Player) { return BASE_INCOME + p.ext * EXT_INCOME * drillMult(p.drill); }
  /** Comeback gold: a minute in, anyone earning far less than the leader gets paid more until they catch up. */
  private checkBehind(ps: Player[]) {
    if (this.clock < COMEBACK.from) return;
    const top = Math.max(...ps.map((p) => this.digs(p)));
    for (const p of ps) {
      const was = this.behind.has(p.id), now = this.digs(p) < top * (was ? COMEBACK.stop : COMEBACK.start);
      if (now === was) continue;
      if (now) {
        this.behind.add(p.id);
        if (!p.bot && !this.toldBehind.has(p.id)) { this.toldBehind.add(p.id); this.say('📈 Comeback gold! You earn 40% more until you catch up.', p.id); }
      } else this.behind.delete(p.id);
    }
  }
  private pay(p: Player, cost: number) {
    if (p.gold < cost) return false;
    p.gold -= cost;
    return true;
  }
  private give(p: Player, n: number, x?: number, y?: number) {
    if (!p.alive) return;
    p.gold += n; p.earned += n;
    if (x != null && y != null) this.fx.push(['$', Math.round(x), Math.round(y), Math.round(n), p.id]);
  }

  /** Everything you can buy or do. Returns why it didn't work, or ''. */
  act(id: number, a: string, n = 0): string {
    const p = this.players.get(id);
    if (!p || !p.alive || this.phase !== 'war') return 'Not now';
    switch (a) {
      case 'ext': {
        const count = n === 10 ? 10 : 1;
        if (!this.pay(p, extPrice(p.ext, p.banner, count))) return 'Not enough gold';
        p.ext += count;
        return '';
      }
      case 'drill': {
        if (p.drill >= DRILL_MAX) return 'Maxed';
        if (!this.pay(p, DRILL_COST[p.drill])) return 'Not enough gold';
        p.drill++;
        return '';
      }
      case 'boost': p.gold += 150; return ''; // bought with O-coins
      case 'line': {
        const d = UNITS[n];
        if (!d) return 'No such soldier';
        if (p.castle.lvl < d.castle) return `Needs castle level ${d.castle}`;
        if (!this.pay(p, d.cost)) return 'Not enough gold';
        p.lines.push({ k: n, lvl: 1, t: UNITS[n].every * 0.6 });
        return '';
      }
      case 'lineup': {
        const l = p.lines[n];
        if (!l || l.lvl >= LINE_MAX) return 'Maxed';
        if (!this.pay(p, lineUpCost(l.k, l.lvl))) return 'Not enough gold';
        l.lvl++;
        return '';
      }
      case 'castle': {
        if (p.castle.lvl >= CASTLE_MAX) return 'Maxed';
        if (!this.pay(p, CASTLE_COST[p.castle.lvl - 1])) return 'Not enough gold';
        const frac = p.castle.hp / p.castle.max;
        p.castle.lvl++;
        p.castle.max = this.castleMax(p);
        p.castle.hp = Math.min(p.castle.max, p.castle.max * frac + p.castle.max * 0.2);
        this.fx.push(['m', `🏰 ${p.name}'s castle grew to level ${p.castle.lvl}!`, -1]);
        return '';
      }
      case 'repair': {
        if (this.clock > OVERTIME) return 'No repairs in Overtime';
        if (p.repairCd > 0) return 'Builders are resting';
        if (p.castle.hp >= p.castle.max) return 'Already fixed';
        if (!this.pay(p, repairCost(p.castle.lvl))) return 'Not enough gold';
        p.castle.hp = Math.min(p.castle.max, p.castle.hp + p.castle.max * 0.3);
        p.repairCd = REPAIR_CD;
        return '';
      }
      case 'tower': {
        if (n < 0 || n >= towerSlots(p.castle.lvl) || p.towers[n]) return 'No room';
        if (!this.pay(p, TOWERS[0].cost)) return 'Not enough gold';
        const tp = towerPos(p.castle.x, p.castle.y, baseAngle(p.slot, this.n), n);
        p.towers[n] = { id: this.nextId++, owner: p.id, kind: 'tower', x: tp.x, y: tp.y, hp: TOWERS[0].hp, max: TOWERS[0].hp, r: TOWER_R, fly: false, dead: false, tier: 0, slot: n, cd: 0, aim: 0 };
        return '';
      }
      case 'towerup': {
        const t = p.towers[n];
        if (!t) return 'No tower';
        const next = TOWERS[t.tier + 1];
        if (!next) return 'Maxed';
        if (p.castle.lvl < next.castle) return `Needs castle level ${next.castle}`;
        if (!this.pay(p, next.cost)) return 'Not enough gold';
        t.tier++;
        const frac = t.hp / t.max;
        t.max = next.hp; t.hp = Math.min(t.max, t.max * frac + t.max * 0.3);
        return '';
      }
      case 'hero': {
        if (n < 0 || n > 3 || p.heroLv[n] >= HERO_MAX) return 'Maxed';
        if (!this.pay(p, heroCost(n, p.heroLv[n]))) return 'Not enough gold';
        p.heroLv[n]++;
        this.heroStats(p);
        return '';
      }
      case 'smithW': case 'smithA': {
        const lvl = a === 'smithW' ? p.smithW : p.smithA;
        if (!this.pay(p, smithCost(lvl))) return 'Not enough gold';
        if (a === 'smithW') p.smithW++; else p.smithA++;
        return '';
      }
      case 'barracks': {
        if (p.barracks >= BARRACKS_MAX) return 'Maxed';
        if (!this.pay(p, BARRACKS_COST[p.barracks])) return 'Not enough gold';
        p.barracks++;
        return '';
      }
      case 'reinforce': {
        if (p.reinforceCd > 0) return 'Not ready yet';
        if (!this.pay(p, reinforceCost(p.reinforced))) return 'Not enough gold';
        p.reinforced++; p.reinforceCd = REINFORCE_CD;
        // the best soldier your castle allows (not dragons: they're too much for a quick call)
        const k = Math.max(...UNITS.map((d, i) => (d.castle <= p.castle.lvl && !d.fly && !d.pack ? i : 0)));
        const lvl = Math.max(1, ...p.lines.map((l) => l.lvl));
        this.spawnUnits(p, k, lvl, REINFORCE_N);
        this.fx.push(['b', Math.round(this.front(p).x), Math.round(this.front(p).y), -120]);
        return '';
      }
      case 'charge': {
        this.charge(p);
        return '';
      }
      case 'hold': {
        p.hold = !p.hold;
        if (!p.hold) p.waveT = Math.min(p.waveT, WAVE);
        return '';
      }
      case 'recall': {
        let any = false;
        for (const u of this.units) if (u.owner === p.id && !u.dead && u.raid >= 0) { this.goHome(u); any = true; }
        if (!any) return 'Nobody is out on a raid';
        this.say('🏠 Your raiders are coming home.', p.id);
        return '';
      }
      case 'cry': {
        if (p.cryCd > 0 || p.hero.dead) return 'Not ready';
        p.cryCd = CRY_CD; p.cryT = CRY_TIME;
        for (const u of this.units) if (u.owner === p.id && dist2(u, p.hero) < CRY_R * CRY_R) u.buff = this.clock + CRY_TIME;
        this.fx.push(['b', Math.round(p.hero.x), Math.round(p.hero.y), -CRY_R]);
        return '';
      }
      case 'target': {
        const t = this.players.get(n);
        p.target = t && t.alive && t.id !== p.id ? n : -1;
        return '';
      }
    }
    return 'Unknown';
  }

  /**
   * Sends some soldiers to raid the castle you pick, `counts` of each kind (in the order of UNITS). Soldiers waiting
   * at home go first, then ones already marching. Everyone else stays home: Hold turns on.
   */
  raid(id: number, to: number, counts: number[]): string {
    const p = this.players.get(id), foe = this.players.get(to);
    if (!p || !p.alive || this.phase !== 'war') return 'Not now';
    if (!foe || !foe.alive || to === id) return 'Pick a castle to raid';
    const mine = this.units.filter((u) => u.owner === id && !u.dead && u.raid < 0).sort((a, b) => Number(a.go) - Number(b.go));
    // every raid can split a squad in two, so don't let hundreds of little raids slow the game down
    if (this.units.reduce((n, u) => n + (u.owner === id && !u.dead ? 1 : 0), 0) > squadLimit(this.n) * 1.5) return 'Too many groups are out already';
    let sent = 0;
    UNITS.forEach((_, k) => {
      let want = Math.floor(Number(counts[k]) || 0);
      for (const u of mine) {
        if (want <= 0) break;
        if (u.k !== k) continue;
        const have = this.squadHits(u), n = Math.min(want, have);
        const r = n < have ? this.split(u, n) : u;
        r.raid = to; r.go = true; r.tgt = null;
        want -= n; sent += n;
      }
    });
    if (!sent) return 'Pick some soldiers to send';
    p.hold = true;
    this.say(`🚩 ${sent.toLocaleString()} soldier${sent > 1 ? 's' : ''} marched out to raid ${foe.name}! The rest stay home.`, id);
    this.say(`🚨 ${p.name} sent a raid to your castle!`, to);
    return '';
  }
  /** Takes `n` soldiers out of a squad into a squad of their own. */
  private split(u: Unit, n: number): Unit {
    const per = u.max / u.n, hp = u.hp * (n / this.squadHits(u));
    const s: Unit = { ...u, id: this.nextId++, n, max: per * n, hp, r: unitR(u.k, n), side: rnd(-1, 1) };
    u.n -= n; u.max -= per * n; u.hp -= hp; u.r = unitR(u.k, u.n);
    this.units.push(s);
    return s;
  }
  private goHome(u: Unit) { u.raid = -1; u.go = false; u.tgt = null; }

  /** Hero steering: a direction (from keys), or a place to walk to (a tap). */
  move(id: number, x: number, y: number) {
    const h = this.players.get(id)?.hero;
    if (!h) return;
    const l = Math.hypot(x, y);
    h.mx = l > 0.1 ? x / Math.max(1, l) : 0; h.my = l > 0.1 ? y / Math.max(1, l) : 0;
    if (l > 0.1) { h.go = false; h.anchorX = h.x; h.anchorY = h.y; }
  }
  goTo(id: number, x: number, y: number) {
    const h = this.players.get(id)?.hero;
    if (!h || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const R = arenaR(this.n) - 20, l = Math.hypot(x, y);
    if (l > R) { x *= R / l; y *= R / l; }
    h.gx = x; h.gy = y; h.go = true; h.mx = h.my = 0; h.tgt = null;
  }

  private say(text: string, to = -1) { this.fx.push(['m', text, to]); }

  // ---------- the clock ----------
  tick(dt: number) {
    if (this.phase === 'lobby') return;
    if (this.phase === 'count') {
      this.left -= dt;
      if (this.left <= 0) { this.phase = 'war'; this.say('⚔️ To war!'); }
      return;
    }
    if (this.phase === 'end') {
      this.left -= dt;
      if (this.left <= 0) this.toLobby();
      return;
    }
    this.acc = Math.min(this.acc + dt, 0.5);
    while (this.acc >= STEP && this.phase === 'war') { this.acc -= STEP; this.step(STEP); }
  }

  private toLobby() {
    this.phase = 'lobby';
    this.units = []; this.boss = null; this.chest = null; this.event = null; this.hits = []; this.meteors = [];
    for (const p of this.players.values()) { p.alive = false; p.watching = false; p.castle.dead = true; p.hero.dead = true; p.towers = []; }
  }

  private alive() { return [...this.players.values()].filter((p) => p.alive); }
  private otMul() { return this.clock > OVERTIME ? 1 + 0.15 * (1 + Math.floor((this.clock - OVERTIME) / 60)) : 1; }

  private step(dt: number) {
    this.clock += dt;
    const ps = this.alive();
    if (this.clock > OVERTIME && !this.otSaid) { this.otSaid = true; this.say('⏰ Overtime! The ground shakes: castles crumble, no more repairs, and soldiers hit harder every minute.'); }
    // Overtime: the ground shakes and castles crumble a little more every minute, so every war ends
    const crumble = this.clock > OVERTIME ? 0.003 * (1 + (this.clock - OVERTIME) / 60) : 0;
    if (this.onlyBots(ps, dt)) return;
    this.checkBehind(ps);
    for (const p of ps) {
      if (crumble) { p.castle.hp -= p.castle.max * crumble * dt; if (p.castle.hp <= 0) { this.kill(p.castle, -1); if (this.phase !== 'war') return; continue; } }
      p.gold += this.income(p) * dt;
      p.earned += this.income(p) * dt;
      p.repairCd = Math.max(0, p.repairCd - dt);
      p.cryCd = Math.max(0, p.cryCd - dt);
      p.cryT = Math.max(0, p.cryT - dt);
      p.reinforceCd = Math.max(0, p.reinforceCd - dt);
      if (!p.hold) { p.waveT -= dt; if (p.waveT <= 0) this.charge(p); }
      // bots also charge as soon as the whole army is ready
      if (p.bot && this.clock - this.lastFull(p) > 0) this.charge(p);
      this.spawnLines(p, dt);
      if (p.bot) this.botThink(p, dt);
    }
    this.events(dt);
    // the grid for finding who is near whom
    this.buildGrid();
    this.stepPoison();
    for (const u of this.units) if (!u.dead) this.stepUnit(u, dt);
    for (const p of ps) { this.stepHero(p, dt); this.stepTowers(p, dt); }
    if (this.boss) this.stepBoss(dt);
    this.separate();
    this.landHits();
    this.units = this.units.filter((u) => !u.dead);
  }

  /** Two bots can be so even that they fight for hours. Once every person is out, the strongest bot wins after a minute. */
  private onlyBots(ps: Player[], dt: number) {
    if (!this.humans().length || ps.some((p) => !p.bot)) { this.botsOnly = 0; return false; }
    if (!this.botsOnly) this.say(`🤖 Only bots are left. If nobody wins in ${BOTS_ONLY} seconds, the biggest army does.`);
    this.botsOnly += dt;
    if (this.botsOnly < BOTS_ONLY) return false;
    const [, ...rest] = ps.sort((a, b) => this.army(b) - this.army(a));
    for (const p of rest.reverse()) this.fall(p, undefined);
    return true;
  }

  /** How much army space a player uses (a squad counts each soldier in it, and ten tiny dwarfs are one). */
  army(p: Player) {
    let n = 0;
    for (const u of this.units) if (u.owner === p.id && !u.dead) n += spaceOf(u.k, u.n);
    return n;
  }
  private spawnLines(p: Player, dt: number) {
    let count = this.army(p);
    // lines of the same soldier send theirs out together, so hundreds of lines are as quick as one
    const ready = new Map<string, [k: number, lvl: number, n: number]>();
    for (const l of p.lines) {
      const d = UNITS[l.k];
      const fast = ['mage', 'dragon'].includes(kindOf(d)) ? 1 - bannerV(p.banner, 7) / 100 : 1;
      const every = d.every * LINE_SPEED[l.lvl - 1] * fast * barracksSpeed(p.barracks);
      l.t += dt;
      // tiny dwarfs come faster than the game ticks, so more than one can be ready
      const n = Math.floor(l.t / every);
      if (!n) continue;
      if (count >= ARMY_MAX) { l.t = every; continue; }
      l.t -= n * every;
      count += spaceOf(l.k, n);
      const key = `${l.k}:${l.lvl}`, r = ready.get(key);
      if (r) r[2] += n; else ready.set(key, [l.k, l.lvl, n]);
    }
    for (const [k, lvl, n] of ready.values()) this.spawnUnits(p, k, lvl, n);
  }
  /** Everyone waiting at the flag charges at the enemy. */
  private charge(p: Player) {
    let n = 0;
    for (const u of this.units) if (u.owner === p.id && !u.go) { u.go = true; u.tgt = null; n += u.n; }
    p.waveT = this.waveLen(p);
    if (n >= 6 && !p.bot) this.fx.push(['m', `⚔️ Charge! ${n} soldiers march out.`, p.id]);
  }
  private waveLen(p: Player) { return p.bot ? [WAVE * 1.5, WAVE * 0.8, WAVE * 2, WAVE * 1.3][p.style] * rnd(0.85, 1.15) : WAVE; }
  /** For bots: a time in the past once nearly the whole army is waiting at the flag (otherwise the future). */
  private lastFull(p: Player) {
    let wait = 0;
    for (const u of this.units) if (u.owner === p.id && !u.go) wait += spaceOf(u.k, u.n);
    return wait >= 40 + 15 * p.castle.lvl + 4 * this.clock / 60 ? -Infinity : Infinity;
  }
  private spawnUnits(p: Player, k: number, lvl: number, n: number) {
    const d = UNITS[k], f = this.front(p, 70);
    const full = d.hp * lineStat(lvl) * (1 + SMITH_STEP * p.smithA), max = d.pack ? full : Math.round(full);
    const join = (u: Unit, m: number) => { u.n += m; u.max += max * m; u.hp += max * m; u.r = unitR(k, u.n); n -= m; };
    const waiting = (u: Unit) => u.owner === p.id && !u.dead && !u.go && u.k === k && dist2(u, p.castle) < 500 * 500;
    // tiny dwarfs fill up a pack first: one pack is one space
    if (d.pack) {
      for (const u of this.units) if (n > 0 && u.n < d.pack && u.lvl === lvl && waiting(u)) join(u, Math.min(n, d.pack - u.n));
    }
    // a big army: join the smallest squad of the same soldier waiting at the flag
    let own = 0;
    for (const u of this.units) if (u.owner === p.id && !u.dead) own++;
    while (n > 0) {
      if (own >= squadLimit(this.n)) {
        let best: Unit | null = null;
        for (const u of this.units) if (waiting(u) && (!best || u.n < best.n)) best = u;
        if (best) { join(best, n); return; }
      }
      const m = Math.min(n, d.pack ?? 1), side = rnd(-40, 40);
      n -= m; own++;
      this.units.push({
        id: this.nextId++, owner: p.id, kind: 'unit', k, lvl, n: m, base: max, x: f.x - Math.sin(f.a) * side, y: f.y + Math.cos(f.a) * side,
        hp: max * m, max: max * m, r: unitR(k, m), fly: !!d.fly, dead: false, cd: rnd(0, d.cd), tgt: null, retarget: 0, atk: -9, face: 1, buff: 0, go: false, side: rnd(-1, 1), raid: -1,
      });
    }
  }

  // ---------- events: gold rush, treasure, meteors, the Ogre King ----------
  private events(dt: number) {
    if (this.event) { this.event.left -= dt; if (this.event.left <= 0) this.event = null; }
    if (this.chest) {
      this.chest.left -= dt;
      if (this.chest.left <= 0) { this.chest = null; this.say('The treasure chest sank into the ground.'); }
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      if (this.clock < m.at) continue;
      this.meteors.splice(i, 1);
      this.fx.push(['b', Math.round(m.x), Math.round(m.y), 75]);
      this.area(m.x, m.y, 75, 160, -2, true, false);
    }
    if (this.clock < this.nextEvent) return;
    this.nextEvent = this.clock + rnd(70, 105);
    const pick = ['rush', 'chest', 'meteor', 'ogre'].filter((k) => k !== 'ogre' || !this.boss);
    const k = pick[Math.floor(Math.random() * pick.length)];
    const mins = this.clock / 60;
    if (k === 'rush') { this.event = { k, left: 25 }; this.say('💰 Gold Rush! Everyone earns double for 25 seconds.'); }
    else if (k === 'chest') {
      const a = rnd(0, Math.PI * 2), r = rnd(0, 220);
      this.chest = { x: Math.cos(a) * r, y: Math.sin(a) * r, left: 50 };
      this.say(`🎁 A treasure chest appeared in the middle! First hero to touch it gets ${Math.round(300 + 80 * mins)} gold.`);
    } else if (k === 'meteor') {
      this.event = { k, left: 5 };
      this.say('☄️ Meteor shower!');
      const R = ringR(this.n) * 0.85;
      for (let i = 0; i < 12; i++) {
        let x = 0, y = 0;
        for (let tries = 0; tries < 8; tries++) {
          const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * R;
          x = Math.cos(a) * r; y = Math.sin(a) * r;
          if (this.alive().every((p) => dist2(p.castle, { x, y }) > 200 * 200)) break;
        }
        const at = this.clock + 1.2 + i * 0.3;
        this.meteors.push({ at, x, y });
        this.fx.push(['w', Math.round(x), Math.round(y)]);
      }
    } else {
      const hp = Math.round(3200 + 600 * mins);
      this.boss = { id: this.nextId++, owner: -1, kind: 'boss', x: 0, y: 0, hp, max: hp, r: 28, fly: false, dead: false, cd: 0, tgt: null };
      this.say('👹 The Ogre King woke up in the middle! Whoever beats him gets a big reward.');
    }
  }

  // ---------- finding things ----------
  private grid = new Map<number, Ent[]>();
  private static CELL = 80;
  private key(x: number, y: number) { return (Math.floor(x / Host.CELL) + 512) * 4096 + (Math.floor(y / Host.CELL) + 512); }
  private buildGrid() {
    this.grid.clear();
    const add = (e: Ent) => {
      const k = this.key(e.x, e.y);
      let c = this.grid.get(k);
      if (!c) this.grid.set(k, (c = []));
      c.push(e);
    };
    for (const u of this.units) if (!u.dead) add(u);
    for (const p of this.players.values()) if (p.alive && !p.hero.dead) add(p.hero);
    if (this.boss) add(this.boss);
  }
  /** Moving things (soldiers, heroes, the ogre) near a point. */
  private near(x: number, y: number, r: number, f: (e: Ent) => void) {
    const C = Host.CELL, x0 = Math.floor((x - r) / C), x1 = Math.floor((x + r) / C), y0 = Math.floor((y - r) / C), y1 = Math.floor((y + r) / C);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const c = this.grid.get((gx + 512) * 4096 + (gy + 512));
      if (c) for (const e of c) if (!e.dead) f(e);
    }
  }
  private buildings(f: (e: Ent) => void) {
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      f(p.castle);
      for (const t of p.towers) if (t && !t.dead) f(t);
    }
  }
  private nearestEnemy(x: number, y: number, owner: number, r: number, opts: { air: boolean; mobile: boolean; buildings: boolean; only?: (e: Ent) => boolean }) {
    let best: Ent | null = null, bd = r * r;
    const look = (e: Ent) => {
      if (e.owner === owner || e.dead || (e.fly && !opts.air) || (opts.only && !opts.only(e))) return;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2 - e.r * e.r;
      if (d < bd) { bd = d; best = e; }
    };
    if (opts.mobile) this.near(x, y, r, look);
    if (opts.buildings) this.buildings(look);
    return best as Ent | null;
  }

  private goalFor(p: Player): Ent | null {
    const t = this.players.get(p.target);
    if (t && t.alive) return t.castle;
    let best: Ent | null = null, bd = Infinity;
    for (const o of this.players.values()) {
      if (!o.alive || o.id === p.id) continue;
      const d = dist2(o.castle, p.castle);
      if (d < bd) { bd = d; best = o.castle; }
    }
    return best;
  }

  /** A squad hits once for each soldier still standing in it. */
  private squadHits(u: Unit) { return u.n <= 1 ? 1 : Math.max(1, Math.min(u.n, Math.ceil(u.hp / (u.max / u.n) - 1e-6))); }
  private dmgMul(owner: number, buffed: boolean) {
    const p = this.players.get(owner);
    return (1 + bannerV(p?.banner ?? 0, 4) / 100) * (1 + SMITH_STEP * (p?.smithW ?? 0)) * (buffed ? 1.5 : 1) * this.otMul();
  }

  private stepUnit(u: Unit, dt: number) {
    const d = UNITS[u.k], owner = this.players.get(u.owner);
    if (!owner || !owner.alive) { u.dead = true; return; }
    // the castle they were raiding fell: march home
    if (u.raid >= 0 && !this.players.get(u.raid)?.alive) this.goHome(u);
    const buffed = u.buff > this.clock;
    const ranged = d.range > 40;
    const aggro = Math.max(140, d.range + 60);
    u.cd -= dt;
    if (d.heal) { this.stepMender(u, owner, buffed, dt); return; }
    if (u.tgt && (u.tgt.dead || dist2(u, u.tgt) > (aggro + 90) ** 2 || (u.tgt.kind === 'hero' && (this.players.get(u.tgt.owner)?.hero.dead ?? true)))) u.tgt = null;
    u.retarget -= dt;
    if (u.retarget <= 0) {
      u.retarget = rnd(0.25, 0.45);
      let t: Ent | null = null;
      if (d.likes === 'buildings') t = this.nearestEnemy(u.x, u.y, u.owner, aggro * 1.6, { air: false, mobile: false, buildings: true });
      else if (d.likes === 'soft') {
        t = this.nearestEnemy(u.x, u.y, u.owner, 260, { air: false, mobile: true, buildings: false, only: (e) => e.kind === 'hero' || e.kind === 'boss' || (e.kind === 'unit' && UNITS[(e as Unit).k].range > 40) });
        t ??= this.nearestEnemy(u.x, u.y, u.owner, aggro, { air: false, mobile: false, buildings: true });
      } else {
        t = this.nearestEnemy(u.x, u.y, u.owner, aggro, { air: ranged || !!d.fly, mobile: true, buildings: false });
        t ??= this.nearestEnemy(u.x, u.y, u.owner, aggro, { air: false, mobile: false, buildings: true });
      }
      // waiting soldiers defend home but don't wander off after things far away
      if (t && !u.go && dist2(t, owner.castle) > 480 * 480) t = null;
      // keep fighting what you're fighting unless something is much closer
      if (t && (!u.tgt || dist2(u, t) < dist2(u, u.tgt) * 0.5)) u.tgt = t;
    }
    const sp = d.speed * (buffed ? 1.35 : 1) * dt;
    const t = u.tgt;
    if (t) {
      const reach = d.range + u.r + t.r;
      const dd = Math.sqrt(dist2(u, t));
      if (dd > reach) this.walk(u, t.x, t.y, sp, dd);
      else if (u.cd <= 0) {
        u.cd = d.cd;
        u.atk = this.clock;
        u.face = t.x < u.x ? -1 : 1;
        const dmg = d.dmg * lineStat(u.lvl) * this.dmgMul(u.owner, buffed), n = this.squadHits(u);
        if (ranged) this.shoot(u.x, u.y, t, dmg, u.owner, d.splash ?? 0, d.shot === 'arrow' ? 0 : d.shot === 'orb' ? 1 : 2, d.shot === 'fire' ? 320 : 480, u.k, n);
        else if (d.splash) { this.area(t.x, t.y, d.splash, dmg, u.owner, false, true, u.k, n); this.fx.push(['b', Math.round(t.x), Math.round(t.y), d.splash]); }
        else this.hurt(t, dmg, u.owner, u.k, n);
      }
    } else this.march(u, owner, sp);
  }
  /** Nothing to fight: wait at the flag, or walk to the enemy (`stop` that far away). */
  private march(u: Unit, owner: Player, sp: number, stop = 0) {
    if (!u.go) {
      // waiting at the flag in front of the castle for the next charge
      const f = this.front(owner, 175 + (u.id % 5) * 14), side = u.side * 80;
      const x = f.x - Math.sin(f.a) * side, y = f.y + Math.cos(f.a) * side;
      const d2 = Math.sqrt(dist2(u, { x, y }));
      if (d2 > 4) this.walk(u, x, y, sp * 0.8, d2);
    } else {
      const g = u.raid >= 0 ? this.players.get(u.raid)!.castle : this.goalFor(owner);
      if (g && dist2(u, g) > stop * stop) this.walk(u, g.x, g.y, sp, Math.sqrt(dist2(u, g)));
    }
  }

  // ---------- menders and poison ----------
  /** Health missing from the soldier in front of a squad (the others are fine), or from a hero. */
  private missing(e: Ent) { return e.kind === 'unit' ? e.max / (e as Unit).n - this.frontHp(e as Unit) : e.max - e.hp; }
  /** Menders walk to hurt friends and stay behind the fight. Every second they heal and poison all around them. */
  private stepMender(u: Unit, owner: Player, buffed: boolean, dt: number) {
    const d = UNITS[u.k];
    u.retarget -= dt;
    if (u.tgt && (u.tgt.dead || this.missing(u.tgt) < 0.01)) u.tgt = null;
    if (u.retarget <= 0) {
      u.retarget = rnd(0.25, 0.45);
      u.tgt = null;
      let bd = 260 * 260;
      this.near(u.x, u.y, 260, (e) => {
        if (e === u || e.owner !== u.owner || e.kind === 'boss' || this.missing(e) < 0.01) return;
        if (!u.go && dist2(e, owner.castle) > 480 * 480) return;
        const q = dist2(e, u);
        if (q < bd) { bd = q; u.tgt = e; }
      });
    }
    const sp = d.speed * (buffed ? 1.35 : 1) * dt, t = u.tgt;
    if (t) {
      const dd = Math.sqrt(dist2(u, t));
      if (dd > d.range * 0.6) this.walk(u, t.x, t.y, sp, dd);
    } else if (!u.go || !this.nearestEnemy(u.x, u.y, u.owner, d.range, { air: true, mobile: true, buildings: false })) this.march(u, owner, sp, 270);
    if (u.cd > 0) return;
    u.cd = d.cd;
    if (this.mend(u, owner)) u.atk = this.clock;
  }
  /** One pulse of a mender's circle. Returns if it did anything. */
  private mend(u: Unit, owner: Player) {
    const d = UNITS[u.k], heal = (d.heal ?? 0) * lineStat(u.lvl) * Math.min(BLAST_HITS, this.squadHits(u));
    let did = false;
    this.near(u.x, u.y, d.range + 30, (e) => {
      if (e === u || dist2(e, u) > (d.range + e.r) ** 2) return;
      if (e.owner !== u.owner) {
        // a new dose only keeps the poison going: it never bites more than once a second
        if ((e.sick ?? 0) <= this.clock) e.sickAt = this.clock + 1;
        e.sick = this.clock + POISON.secs + 0.01; e.sickBy = u.owner;
        did = true;
      } else if (this.missing(e) > 0.01) { e.hp += Math.min(this.missing(e), heal); did = true; }
    });
    if (this.clock <= OVERTIME) for (const b of [owner.castle, ...owner.towers]) {
      if (!b || b.dead || b.hp >= b.max || (b.mendAt ?? 0) > this.clock || dist2(b, u) > (d.range + b.r) ** 2) continue;
      b.mendAt = this.clock + 1 - STEP / 2;
      b.hp = Math.min(b.max, b.hp + b.max * MEND_WALLS);
      did = true;
    }
    return did;
  }
  /** Poison takes 1% of full health away every second, and that health can't be healed back. */
  private stepPoison() {
    const bite = (e: Ent, full: number, n: number, standing: number) => {
      if (e.dead || (e.sick ?? 0) <= this.clock || (e.sickAt ?? 0) > this.clock) return;
      e.sickAt = (e.sickAt ?? this.clock) + 1;
      const lose = Math.min(e.max / n, full * POISON.part);
      e.max -= lose * n; e.hp -= lose * standing;
      if (e.kind === 'hero') (e as Hero).hurtAt = this.clock;
      if (e.hp <= 1e-9 || e.max <= 1e-9) this.kill(e, e.sickBy ?? -1);
    };
    for (const u of this.units) if (u.sick) bite(u, u.base, u.n, this.squadHits(u));
    for (const p of this.players.values()) if (p.alive && p.hero.sick) bite(p.hero, this.heroMax(p), 1, 1);
    if (this.boss?.sick) bite(this.boss, this.boss.max, 1, 1);
  }
  private walk(e: Ent & { face?: number }, tx: number, ty: number, sp: number, d: number) {
    if (d < 0.01) return;
    const k = Math.min(1, sp / d);
    e.x += (tx - e.x) * k; e.y += (ty - e.y) * k;
    if ('face' in e && Math.abs(tx - e.x) > 1) e.face = tx < e.x ? -1 : 1;
  }
  /** Keep soldiers from standing inside each other, and inside the map. */
  private separate() {
    const R = arenaR(this.n) - 10;
    for (const u of this.units) {
      if (u.dead) continue;
      this.near(u.x, u.y, u.r * 2 + 4, (o) => {
        if (o === u || o.kind !== 'unit' || o.fly !== u.fly) return;
        const dx = u.x - o.x, dy = u.y - o.y, d2 = dx * dx + dy * dy, min = (u.r + o.r) * CRAM;
        if (d2 >= min * min || d2 < 0.0001) return;
        const d = Math.sqrt(d2), push = (min - d) * 0.25;
        u.x += (dx / d) * push; u.y += (dy / d) * push;
        o.x -= (dx / d) * push; o.y -= (dy / d) * push;
      });
      const l = Math.hypot(u.x, u.y);
      if (l > R) { u.x *= R / l; u.y *= R / l; }
      // walk around castles, not through them (except dragons)
      if (!u.fly) for (const p of this.players.values()) {
        if (!p.alive) continue;
        const dx = u.x - p.castle.x, dy = u.y - p.castle.y, d = Math.hypot(dx, dy), min = CASTLE_R + u.r - 4;
        if (d < min && d > 0.01) { u.x = p.castle.x + (dx / d) * min; u.y = p.castle.y + (dy / d) * min; }
      }
    }
  }

  private shoot(x: number, y: number, t: Ent, dmg: number, owner: number, splash: number, style: number, speed: number, src = -1, n = 1) {
    const d = Math.sqrt((t.x - x) ** 2 + (t.y - y) ** 2), dur = Math.max(0.08, d / speed);
    this.hits.push({ at: this.clock + dur, tgt: t, x: t.x, y: t.y, dmg, owner, splash, air: true, src, n });
    this.fx.push(['a', Math.round(x), Math.round(y), Math.round(t.x), Math.round(t.y), Math.round(dur * 100), style]);
  }
  private landHits() {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (this.clock < h.at) continue;
      this.hits.splice(i, 1);
      if (h.splash) {
        const x = h.tgt && !h.tgt.dead ? h.tgt.x : h.x, y = h.tgt && !h.tgt.dead ? h.tgt.y : h.y;
        this.area(x, y, h.splash, h.dmg, h.owner, h.air, true, h.src, h.n);
        this.fx.push(['b', Math.round(x), Math.round(y), h.splash]);
      } else if (h.tgt && !h.tgt.dead) this.hurt(h.tgt, h.dmg, h.owner, h.src, h.n);
    }
  }
  /** An explosion: hurts every enemy of `owner` around a point (owner -2: everyone, like meteors). `n` explosions at once. */
  private area(x: number, y: number, r: number, dmg: number, owner: number, air: boolean, buildings: boolean, src = -1, n = 1) {
    const hit = (e: Ent) => {
      if (e.owner === owner || e.dead || (e.fly && !air)) return;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 > (r + e.r) ** 2) return;
      this.hurt(e, dmg, owner, src, n * this.blastHits(e));
    };
    this.near(x, y, r + 30, hit);
    if (buildings) this.buildings(hit);
  }

  /** How many soldiers one explosion hits in this squad (1 for anything else). */
  private blastHits(e: Ent) { return e.kind === 'unit' ? Math.min(BLAST_HITS, this.squadHits(e as Unit)) : 1; }
  /**
   * `n` hits of `dmg` each. `src` is the kind of soldier that did it (-1: a hero, tower, meteor or the ogre). Soldiers in
   * a squad get hurt one by one: each hit lands on one soldier, and what's left of a hit that beats them is wasted.
   */
  private hurt(e: Ent, dmg: number, by: number, src = -1, n = 1) {
    if (e.dead) return;
    if (e.kind === 'unit' && src >= 0) {
      const d = UNITS[(e as Unit).k], from = UNITS[src];
      if (from.strong?.includes(kindOf(d))) dmg *= 2;
      if (kindOf(from) === 'mage') dmg *= d.magic ?? 1;
    }
    if (e.kind === 'hero') {
      const p = this.players.get(e.owner);
      if (p) dmg *= 1 - 0.07 * p.heroLv[1];
      (e as Hero).hurtAt = this.clock;
    }
    // soldiers are built for sieges: buildings take more from them
    if ((e.kind === 'castle' || e.kind === 'tower') && by >= 0) dmg *= 1.4;
    e.hp -= e.kind === 'unit' ? this.oneByOne(e as Unit, dmg, n) : dmg * n;
    if (e.hp <= 1e-9) this.kill(e, by);
  }

  /** Health a squad loses to `n` hits of `dmg`, each on the soldier in front. */
  private oneByOne(u: Unit, dmg: number, n: number) {
    const per = u.max / u.n, front = this.frontHp(u), first = Math.max(1, Math.ceil(front / dmg - 1e-6));
    if (n < first) return dmg * n;
    const each = Math.max(1, Math.ceil(per / dmg - 1e-6)), left = n - first;
    return Math.min(u.hp, front + Math.floor(left / each) * per + (left % each) * dmg);
  }
  /** Health of the soldier in front, the one getting hurt. */
  private frontHp(u: Unit) { return u.hp - (this.squadHits(u) - 1) * (u.max / u.n); }

  private kill(e: Ent, by: number) {
    e.dead = true; e.hp = 0;
    const killer = by >= 0 ? this.players.get(by) : undefined;
    if (e.kind === 'unit') {
      const u = e as Unit;
      this.fx.push(['d', Math.round(e.x), Math.round(e.y), e.owner]);
      if (killer) { killer.kills += Math.max(1, Math.round(spaceOf(u.k, u.n))); this.give(killer, (UNITS[u.k].bounty ?? Math.round(UNITS[u.k].cost * 0.06) + 1) * u.n, e.x, e.y); }
    } else if (e.kind === 'hero') {
      const p = this.players.get(e.owner)!;
      const h = e as Hero;
      h.respawn = Math.min(16, 7 + this.clock / 90);
      this.fx.push(['d', Math.round(e.x), Math.round(e.y), e.owner]);
      this.say(`💀 Your hero fell! Back in ${Math.ceil(h.respawn)} seconds.`, p.id);
      if (killer) { killer.kills++; this.give(killer, 150, e.x, e.y); this.say(`⚔️ You defeated ${p.name}'s hero! +150`, killer.id); }
    } else if (e.kind === 'tower') {
      const t = e as Tower, p = this.players.get(e.owner)!;
      p.towers[t.slot] = null;
      this.fx.push(['b', Math.round(e.x), Math.round(e.y), 40]);
      if (killer) this.give(killer, 100 + t.tier * 90, e.x, e.y);
    } else if (e.kind === 'boss') {
      this.boss = null;
      this.fx.push(['b', Math.round(e.x), Math.round(e.y), 90]);
      if (killer) {
        const g = Math.round(900 + 150 * (this.clock / 60));
        this.give(killer, g, e.x, e.y);
        this.say(`👹 ${killer.name} beat the Ogre King and won ${g} gold!`);
        this.fx.push(['m', 'ach:ogre', killer.id]);
      } else this.say('👹 The Ogre King was beaten!');
    } else if (e.kind === 'castle') this.fall(this.players.get(e.owner)!, killer);
  }

  private fall(p: Player, killer: Player | undefined) {
    const left = this.alive().length;
    p.alive = false; p.place = left;
    p.hero.dead = true;
    for (const t of p.towers) if (t) { t.dead = true; }
    p.towers = [];
    for (const u of this.units) if (u.owner === p.id && !u.dead) { u.dead = true; this.fx.push(['d', Math.round(u.x), Math.round(u.y), u.owner]); }
    this.fx.push(['b', Math.round(p.castle.x), Math.round(p.castle.y), 130]);
    if (killer) {
      killer.castles++;
      const loot = Math.round(800 + p.gold * 0.5);
      this.give(killer, loot, p.castle.x, p.castle.y);
      this.say(`🏰💥 ${killer.name} destroyed ${p.name}'s castle and took ${loot} gold!`);
    } else this.say(`🏰💥 ${p.name}'s castle fell!`);
    for (const o of this.players.values()) if (o.target === p.id) o.target = -1;
    const still = this.alive();
    if (still.length <= 1) {
      this.phase = 'end'; this.left = 12;
      this.winner = still[0]?.id ?? -1;
      if (still[0]) still[0].place = 1;
      this.say(still[0] ? `👑 ${still[0].name} wins the war!` : 'The war is over.');
      this.onWarEnd?.(this.winner);
    }
  }

  // ---------- heroes ----------
  private stepHero(p: Player, dt: number) {
    const h = p.hero;
    if (h.dead) {
      h.respawn -= dt;
      if (h.respawn <= 0) this.spawnHero(p);
      return;
    }
    const [, , mo, tr] = p.heroLv;
    const sp = MOUNTS[mo].speed * (p.cryT > 0 ? 1.2 : 1) * dt;
    h.cd -= dt;
    // healing: slowly when out of the fight, quickly at home
    const home = dist2(h, p.castle) < 200 * 200;
    // resting at home also brings back what poison took
    if (home && (h.sick ?? 0) <= this.clock) h.max = Math.min(this.heroMax(p), h.max + this.heroMax(p) * 0.03 * dt);
    if (this.clock - h.hurtAt > 4 || home) h.hp = Math.min(h.max, h.hp + h.max * (home ? 0.03 : 0.015) * dt);
    if (p.bot) this.botHero(p);
    if (this.chest && dist2(h, this.chest) < 40 * 40) {
      const g = Math.round(300 + 80 * (this.clock / 60));
      this.give(p, g, this.chest.x, this.chest.y);
      this.say(`🎁 ${p.name} grabbed the treasure: ${g} gold!`);
      this.fx.push(['m', 'ach:chest', p.id]);
      this.chest = null;
    }
    const reach = HERO_RANGE + h.r;
    let moving = false;
    if (h.mx || h.my) { h.x += h.mx * sp; h.y += h.my * sp; moving = true; if (Math.abs(h.mx) > 0.1) h.face = h.mx < 0 ? -1 : 1; }
    else if (h.go) {
      const d = Math.hypot(h.gx - h.x, h.gy - h.y);
      if (d < 6) { h.go = false; h.anchorX = h.x; h.anchorY = h.y; }
      else { this.walk(h, h.gx, h.gy, sp, d); moving = true; }
    }
    if (!moving) {
      // standing still: fight whatever comes close, but don't wander far
      if (h.tgt && (h.tgt.dead || dist2(h.tgt, { x: h.anchorX, y: h.anchorY }) > 320 * 320)) h.tgt = null;
      h.tgt ??= this.nearestEnemy(h.x, h.y, p.id, 190, { air: true, mobile: true, buildings: true });
      if (h.tgt) {
        const d = Math.sqrt(dist2(h, h.tgt));
        if (d > reach + h.tgt.r) this.walk(h, h.tgt.x, h.tgt.y, sp, d);
      } else {
        const d = Math.hypot(h.anchorX - h.x, h.anchorY - h.y);
        if (d > 8) this.walk(h, h.anchorX, h.anchorY, sp, d);
      }
    }
    const R = arenaR(this.n) - 15, l = Math.hypot(h.x, h.y);
    if (l > R) { h.x *= R / l; h.y *= R / l; }
    if (!h.fly) for (const o of this.players.values()) {
      if (!o.alive) continue;
      const dx = h.x - o.castle.x, dy = h.y - o.castle.y, d = Math.hypot(dx, dy), min = CASTLE_R + h.r - 6;
      if (d < min && d > 0.01) { h.x = o.castle.x + (dx / d) * min; h.y = o.castle.y + (dy / d) * min; }
    }
    // swing at whatever is in reach (even while walking)
    if (h.cd <= 0) {
      const t = h.tgt && !h.tgt.dead && Math.sqrt(dist2(h, h.tgt)) <= reach + h.tgt.r + 4 ? h.tgt
        : this.nearestEnemy(h.x, h.y, p.id, reach + 30, { air: true, mobile: true, buildings: true });
      if (t && Math.sqrt(dist2(h, t)) <= reach + t.r + 4) {
        h.cd = HERO_CD * 0.9 ** tr;
        h.atk = this.clock;
        h.face = t.x < h.x ? -1 : 1;
        this.hurt(t, this.heroDmg(p) * (p.cryT > 0 ? 1.3 : 1), p.id);
      }
    }
  }

  // ---------- towers and castles shoot ----------
  private stepTowers(p: Player, dt: number) {
    const range = (r: number) => r * (1 + bannerV(p.banner, 6) / 100);
    const c = p.castle;
    c.cd -= dt;
    if (c.cd <= 0) {
      const t = this.nearestEnemy(c.x, c.y, p.id, range(240), { air: true, mobile: true, buildings: false });
      if (t) {
        c.cd = 0.9; c.aim = Math.atan2(t.y - c.y, t.x - c.x);
        this.shoot(c.x, c.y, t, (6 + 4 * c.lvl) * this.otMul(), p.id, 0, 4, 560);
      }
    }
    for (const tw of p.towers) {
      if (!tw || tw.dead) continue;
      const d = TOWERS[tw.tier];
      tw.cd -= dt;
      if (tw.cd > 0) continue;
      const t = this.nearestEnemy(tw.x, tw.y, p.id, range(d.range), { air: true, mobile: true, buildings: false });
      if (!t) continue;
      tw.cd = d.cd;
      tw.aim = Math.atan2(t.y - tw.y, t.x - tw.x);
      const dmg = d.dmg * this.otMul();
      if (d.chain) {
        const pts = [Math.round(tw.x), Math.round(tw.y - 20)];
        const hit = new Set<Ent>();
        let cur: Ent | null = t;
        for (let i = 0; i < d.chain && cur; i++) {
          hit.add(cur);
          pts.push(Math.round(cur.x), Math.round(cur.y));
          this.hurt(cur, dmg * (1 - i * 0.12), p.id);
          const from: Ent = cur;
          cur = this.nearestEnemy(from.x, from.y, p.id, 130, { air: true, mobile: true, buildings: false, only: (e) => !hit.has(e) });
        }
        this.fx.push(['z', pts]);
      } else if (d.pierce) {
        const L = range(d.range), ux = Math.cos(tw.aim), uy = Math.sin(tw.aim);
        const ex = tw.x + ux * L, ey = tw.y + uy * L;
        this.near((tw.x + ex) / 2, (tw.y + ey) / 2, L / 2 + 30, (e) => {
          if (e.owner === p.id || e.dead) return;
          const along = (e.x - tw.x) * ux + (e.y - tw.y) * uy;
          if (along < 0 || along > L) return;
          const off = Math.abs((e.x - tw.x) * uy - (e.y - tw.y) * ux);
          if (off < e.r + 10) this.hurt(e, dmg, p.id, -1, this.blastHits(e));
        });
        this.fx.push(['r', Math.round(tw.x), Math.round(tw.y - 20), Math.round(ex), Math.round(ey)]);
      } else this.shoot(tw.x, tw.y - 20, t, dmg, p.id, d.splash ?? 0, d.splash ? 5 : 4, d.splash ? 420 : 640);
    }
  }

  private stepBoss(dt: number) {
    const b = this.boss!;
    b.cd -= dt;
    if (b.tgt && (b.tgt.dead || Math.hypot(b.tgt.x, b.tgt.y) > 330)) b.tgt = null;
    b.tgt ??= this.nearestEnemy(b.x, b.y, -1, 230, { air: false, mobile: true, buildings: false });
    const t = b.tgt;
    if (t) {
      const d = Math.sqrt(dist2(b, t));
      if (d > 16 + b.r + t.r) this.walk(b, t.x, t.y, 42 * dt, d);
      else if (b.cd <= 0) {
        b.cd = 1.4;
        const dmg = 55 + 6 * (this.clock / 60);
        this.area(t.x, t.y, 45, dmg, -1, false, false);
        this.fx.push(['b', Math.round(t.x), Math.round(t.y), 45]);
      }
    } else {
      const d = Math.hypot(b.x, b.y);
      if (d > 4) this.walk(b, 0, 0, 30 * dt, d);
    }
  }

  // ---------- bots ----------
  private botThink(p: Player, dt: number) {
    p.think -= dt;
    if (p.think > 0) return;
    p.think = DIFFS[p.diff].think * rnd(0.7, 1.3);
    const mins = this.clock / 60;
    const threat = this.threat(p);
    const eco = p.style === 0, rush = p.style === 1, turtle = p.style === 2;
    type Opt = { a: string; n?: number; w: number; cost: number };
    const opts: Opt[] = [];
    if (threat > 0 && p.castle.hp < p.castle.max * 0.55 && p.repairCd <= 0 && this.clock <= OVERTIME) opts.push({ a: 'repair', w: 8, cost: repairCost(p.castle.lvl) });
    const wantExt = (eco ? 8 : rush ? 4 : 6) + mins * (eco ? 14 : rush ? 7 : 10), ten = wantExt - p.ext >= 10 ? 10 : 1;
    opts.push({ a: 'ext', n: ten, w: p.ext < wantExt ? (eco ? 5 : 3.5) : 0.5, cost: extPrice(p.ext, p.banner, ten) });
    // a better drill, once it pays for itself within a minute
    if (p.drill < DRILL_MAX && DRILL_COST[p.drill] < p.ext * EXT_INCOME * 0.35 * 60) opts.push({ a: 'drill', w: eco ? 4 : 3, cost: DRILL_COST[p.drill] });
    const unlocked = UNITS.map((d, k) => ({ d, k })).filter(({ d }) => d.castle <= p.castle.lvl);
    const wantLines = Math.min(3 + p.castle.lvl * 2, 1 + mins * (rush ? 1.6 : 1.1));
    const full = p.lines.length >= 3 + p.castle.lvl * 2;
    if (full && p.barracks < BARRACKS_MAX && mins > 4) opts.push({ a: 'barracks', w: 2, cost: BARRACKS_COST[p.barracks] });
    if (mins > 2) { opts.push({ a: 'smithW', w: full ? 2.5 : 0.6, cost: smithCost(p.smithW) }); opts.push({ a: 'smithA', w: full ? 2.2 : 0.5, cost: smithCost(p.smithA) }); }
    if (p.reinforceCd <= 0 && mins > 3 && p.gold > reinforceCost(p.reinforced) * 1.5) opts.push({ a: 'reinforce', w: 2.5, cost: reinforceCost(p.reinforced) });
    if (!full) for (const { d, k } of unlocked) {
      // newer soldiers are better; a little randomness picks the mix
      const w = (p.lines.length < wantLines ? 3 : 0.8) * (rush ? 1.6 : 1) * (0.5 + d.castle / 3) * rnd(0.4, 1.2);
      opts.push({ a: 'line', n: k, w, cost: d.cost });
    }
    p.lines.forEach((l, i) => { if (l.lvl < LINE_MAX) opts.push({ a: 'lineup', n: i, w: full ? 2.2 : p.lines.length > 4 ? 1.4 : 0.5, cost: lineUpCost(l.k, l.lvl) }); });
    const wantCastle = p.castle.lvl < CASTLE_MAX && mins > 0.8 + p.castle.lvl * (turtle ? 1.2 : rush ? 2 : 1.6);
    if (wantCastle) {
      // growing the castle comes first: buy it, or save up for it (unless the castle is in trouble)
      if (p.gold >= CASTLE_COST[p.castle.lvl - 1]) { this.act(p.id, 'castle'); return; }
      if (!threat && Math.random() < 0.6) return;
    }
    for (let j = 0; j < towerSlots(p.castle.lvl); j++) {
      const t = p.towers[j];
      if (!t) { if (mins > (turtle ? 0.5 : 2.2) || threat > 2) opts.push({ a: 'tower', n: j, w: (threat ? 4 : 1) * (turtle ? 2 : 1), cost: TOWERS[0].cost }); }
      else if (TOWERS[t.tier + 1] && TOWERS[t.tier + 1].castle <= p.castle.lvl) opts.push({ a: 'towerup', n: j, w: turtle ? 1.6 : 0.8, cost: TOWERS[t.tier + 1].cost });
    }
    for (let s = 0; s < 4; s++) if (p.heroLv[s] < HERO_MAX && mins > 1.5) opts.push({ a: 'hero', n: s, w: 0.55, cost: heroCost(s, p.heroLv[s]) });
    // pick one, weighted; if it costs too much, sometimes save up for it
    for (let tries = 0; tries < 3; tries++) {
      const total = opts.reduce((s, o) => s + o.w, 0);
      let r = Math.random() * total;
      const o = opts.find((x) => (r -= x.w) <= 0) ?? opts[0];
      if (!o) return;
      if (o.cost <= p.gold) { this.act(p.id, o.a, o.n ?? 0); if (p.gold > o.cost * 3 && Math.random() < 0.7) continue; return; }
    }
    // war cry when the army is big around the hero
    if (p.cryCd <= 0 && !p.hero.dead) {
      let n = 0;
      for (const u of this.units) if (u.owner === p.id && dist2(u, p.hero) < CRY_R * CRY_R) n++;
      if (n >= 7) this.act(p.id, 'cry');
    }
    // sometimes go after the weakest castle instead of the nearest
    if (Math.random() < 0.06) {
      const others = this.alive().filter((o) => o.id !== p.id);
      const weak = others.sort((a, b) => a.castle.hp - b.castle.hp)[0];
      p.target = weak && Math.random() < 0.5 ? weak.id : -1;
    }
  }
  /** How many enemies are near this player's castle. */
  private threat(p: Player) {
    let n = 0;
    this.near(p.castle.x, p.castle.y, 330, (e) => { if (e.owner !== p.id && e.kind !== 'boss') n++; });
    return n;
  }
  private botHero(p: Player) {
    const h = p.hero;
    if (h.hp < h.max * 0.3) { h.go = true; const f = this.front(p, 60); h.gx = f.x; h.gy = f.y; h.tgt = null; return; }
    if (h.go) return;
    if (this.chest && dist2(this.chest, p.castle) < (ringR(this.n) * 1.15) ** 2 && Math.random() < 0.02) { h.go = true; h.gx = this.chest.x; h.gy = this.chest.y; return; }
    if (Math.random() > 0.03) return;
    if (this.threat(p) > 2) { const f = this.front(p, 120); h.anchorX = f.x; h.anchorY = f.y; h.go = true; h.gx = f.x; h.gy = f.y; return; }
    const g = this.goalFor(p);
    if (!g) return;
    // walk with the army, somewhere between home and the enemy
    const f = 0.25 + Math.min(0.5, this.clock / 600) * rnd(0.5, 1.2);
    h.go = true;
    h.gx = p.castle.x + (g.x - p.castle.x) * f + rnd(-60, 60);
    h.gy = p.castle.y + (g.y - p.castle.y) * f + rnd(-60, 60);
  }

  // ---------- what the screens get ----------
  takeFx() { const f = this.fx; this.fx = []; return f; }

  snapshot(): Snap {
    const P = [...this.players.values()].map((p) => {
      const h = p.hero;
      return [p.id, Math.floor(p.gold), Math.round(this.income(p) * 10), Math.ceil(p.castle.hp), p.alive ? 1 : 0, Math.round(h.x), Math.round(h.y),
        h.dead ? 0 : Math.round((h.hp / h.max) * 100), h.dead ? Math.ceil(h.respawn) : 0, p.cryT > 0 ? 1 : 0, h.face, this.clock - h.atk < 0.2 ? 1 : 0,
        Math.ceil(p.repairCd), Math.ceil(p.cryCd), Math.ceil(p.reinforceCd), p.hold ? -1 : Math.ceil(p.waveT), (h.sick ?? 0) > this.clock ? 1 : 0];
    });
    const U: number[] = [];
    for (const u of this.units) {
      if (u.dead) continue;
      U.push(u.id, u.k, u.owner, Math.round(u.x), Math.round(u.y), Math.ceil((this.frontHp(u) / (u.max / u.n)) * 99 - 1e-6),
        // the count goes above the flags (multiplied, not shifted: it can be bigger than 32 bits)
        ((this.clock - u.atk < 0.25 ? 1 : 0) | (u.buff > this.clock ? 2 : 0) | (u.face < 0 ? 4 : 0) | (u.raid >= 0 ? 8 : 0) | ((u.sick ?? 0) > this.clock ? 16 : 0)) + this.squadHits(u) * FLAGS);
    }
    const TW: number[] = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      TW.push(p.id, -1, p.castle.lvl, Math.ceil((p.castle.hp / p.castle.max) * 99), Math.round(p.castle.aim * 20));
      for (const t of p.towers) if (t) TW.push(p.id, t.slot, t.tier, Math.ceil((t.hp / t.max) * 99), Math.round(t.aim * 20));
    }
    const b = this.boss;
    return {
      t: 's', ph: this.phase, c: Math.round(this.clock * 10) / 10, l: Math.round(this.left * 10) / 10,
      ev: this.event ? [this.event.k, Math.ceil(this.event.left)] : 0,
      bo: b ? [Math.round(b.x), Math.round(b.y), Math.ceil((b.hp / b.max) * 99)] : 0,
      ch: this.chest ? [Math.round(this.chest.x), Math.round(this.chest.y)] : 0,
      P, U, TW, fx: [], win: this.winner,
    };
  }

  details(): Details {
    return {
      t: 'd', n: this.n, R: ringR(this.n), theme: this.theme, seed: this.seed, set: { ...this.set },
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, bot: p.bot, diff: p.diff, banner: p.banner, emblem: p.emblem, slot: p.slot, alive: p.alive, place: p.place,
        lvl: p.castle.lvl, max: p.castle.max, ext: p.ext, drill: p.drill, lines: p.lines.map((l) => [l.k, l.lvl] as [number, number]),
        towers: Array.from({ length: towerSlots(p.castle.lvl) }, (_, j) => p.towers[j]?.tier ?? -1), heroLv: [...p.heroLv],
        target: p.target, kills: p.kills, castles: p.castles, watching: p.watching, earned: Math.floor(p.earned), barracks: p.barracks, reinforced: p.reinforced,
        smithW: p.smithW, smithA: p.smithA, hold: p.hold,
      })),
    };
  }
}

/** Squads look a little bigger as they grow. */
export function squadSize(n: number) { return n <= 1 ? 1 : 1 + Math.min(1, Math.log10(n) / 3) * 0.9; }

/** How wide a squad of `n` soldiers of kind `k` is. A pack spreads out until it's full, then grows like any squad. */
export function unitR(k: number, n: number) {
  const { r, pack } = UNITS[k];
  return pack ? r * Math.sqrt(Math.min(n, pack)) * squadSize(n / pack) : r * squadSize(n);
}

export function cleanName(s: unknown) {
  return String(s ?? '').replace(/[<>]/g, '').trim().slice(0, 16) || 'Player';
}
