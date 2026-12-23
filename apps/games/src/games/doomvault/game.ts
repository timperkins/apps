// Doomvault: the game itself. One `Run` is one trip down the vault, from floor 1 until you
// win or get knocked out. It updates everything (heroes, monsters, bosses, loot, effects)
// and draws the dungeon with torch light, shadows and lots of sparkly bits.
import { drawBlocky, gait, type Walk } from '../../hub/blocky';
import { nameTag, seeded, type Other } from '../../net/together';
import { advanced, gameEvent, modOn, offerCards, perk, type Card } from '../../hub/mods/state';
import {
  BOSSES, FLOORS_PER_THEME, HEROES, LAST_FLOOR, MONSTERS, RARITY_WEIGHT, SHOP_FLOORS, THEMES, UPGRADES, XP_FOR_LEVEL, baseStats,
  type BossDef, type HeroDef, type HeroId, type MonsterDef, type Rarity, type Stats, type Theme, type Upgrade,
} from './data';
import { FLOOR, TILE, WALL, bfs, isWall, lineClear, makeDungeon, roomAt, type Dungeon, type Room } from './dungeon';
import { play } from './audio';

const BARS = 2; // magic bars that lock a room while you fight
/** The cards Advanced mode offers on every new floor, on top of the game's own powers. */
const CARDS: Card[] = [
  { id: 'storm', icon: '🌩️', name: 'Storm cloud', note: 'Lightning hits the closest monster every 3 seconds.', max: 4 },
  { id: 'thorns', icon: '🌵', name: 'Cactus armor', note: 'Monsters that hurt you get hurt six times as much.', max: 3 },
  { id: 'revive', icon: '🪶', name: 'Spare feather', note: 'Get back up one more time.', max: 3 },
  { id: 'bubble', icon: '🫧', name: 'Bubble', note: 'Blocks one hit every 12 seconds.', max: 1 },
  { id: 'fireworks', icon: '🎆', name: 'Fireworks', note: 'A quarter of the monsters go boom.', max: 3 },
  { id: 'greed', icon: '💰', name: 'Treasure nose', note: 'Half as much gold again.', max: 4 },
  { id: 'rage', icon: '😤', name: 'Comeback', note: 'Hit twice as hard when you are below half health.', max: 1 },
  { id: 'shots', icon: '🔱', name: 'One more', note: 'One more arrow, bolt or sword wave.', max: 3 },
];
type Twist = 'speedy' | 'tough' | 'spitter';
const TWISTS: Record<Twist, string> = { speedy: '#5ad8ff', tough: '#c07aff', spitter: '#7aff6a' };
const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const ri = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const angDiff = (a: number, b: number) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export interface Input {
  mx: number; // move -1..1
  my: number;
  aimX: number; // world point the hero aims at
  aimY: number;
  aimAuto: boolean; // touch: aim at the closest monster
  attack: boolean;
  dash: boolean; // pressed this frame
  special: boolean;
  potion: boolean;
  use: boolean;
}

interface Player {
  x: number; y: number; vx: number; vy: number; r: number;
  hp: number; face: number; atkT: number; dashT: number; dashCd: number; dashX: number; dashY: number;
  iframes: number; specialCd: number; whirlT: number; whirlTick: number; walkT: number;
  level: number; xp: number; gold: number; potions: number; regenAcc: number; hurtFlash: number;
}

export interface Monster {
  def: MonsterDef; x: number; y: number; vx: number; vy: number; kx: number; ky: number; r: number;
  hp: number; maxHp: number; dmg: number; speed: number;
  t: number; shootT: number; state: number; stateT: number; tx: number; ty: number;
  slowT: number; burnT: number; burnTick: number; flash: number; elite: boolean; spawnT: number;
  boss?: BossDef; phase2?: boolean; hopZ?: number; contactCd: number; orbitCd: number; room?: Room;
  dead?: boolean;
  /** Advanced mode: a glowing monster with a trick. */
  twist?: Twist;
  tw?: number;
}

interface Bullet {
  x: number; y: number; vx: number; vy: number; r: number; dmg: number; enemy: boolean; pierce: number;
  life: number; kind: 'arrow' | 'bolt' | 'wave' | 'fire' | 'spore' | 'bone' | 'goo' | 'pet'; color: string;
  hit: Set<Monster>; homing?: number; burn?: boolean;
}
interface Pickup { x: number; y: number; vx: number; vy: number; kind: 'coin' | 'xp' | 'heart' | 'potion'; value: number; t: number; pulled: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; grav: number; kind: 'spark' | 'smoke' | 'ring' | 'text' | 'square' | 'glow'; text?: string; big?: boolean }
interface Telegraph { x: number; y: number; r: number; t: number; max: number; dmg: number; kind: 'meteor' | 'slam' | 'bone' | 'boom'; byPlayer: boolean; burn?: boolean }
interface Slash { x: number; y: number; a: number; arc: number; range: number; t: number; max: number }
interface Bolt { pts: { x: number; y: number }[]; t: number }
interface Chest { x: number; y: number; open: boolean; big: boolean; t: number }
interface Pot { x: number; y: number; hp: number; kind: number }
interface Spike { tx: number; ty: number; phase: number }
interface Torch { x: number; y: number; seed: number }
interface Deco { x: number; y: number; kind: string; seed: number }
interface ShopItem { x: number; y: number; up?: Upgrade; potion?: boolean; price: number; sold: boolean }
interface Fountain { x: number; y: number; used: boolean }
interface Pet { x: number; y: number; t: number; cd: number }

export interface RunEvents {
  levelUp: (choices: Upgrade[]) => void;
  chest: (choices: Upgrade[], big: boolean) => void;
  died: () => void;
  won: () => void;
  /** The same number for everyone who delves together. */
  seed: () => number;
  floor: (n: number, name: string, boss: boolean) => void;
  boss: (b: BossDef) => void;
  toast: (msg: string) => void;
}

/** What a hero tells the friends delving with them. `sd` is the floor's seed: only the same floor counts. */
export interface Delver { x: number; y: number; face: number; walk: number; hero: HeroId; f: number; sd: string; atk: boolean; dmg: number }
export type DelvingFriend = Other<Delver> & { view: Delver };

export class Run {
  /** Friends on this very floor. */
  friends: DelvingFriend[] = [];
  floorSeed = 0;
  private helpT = 0;
  hero: HeroDef;
  stats: Stats;
  p: Player;
  floor = 1;
  theme!: Theme;
  d!: Dungeon;
  monsters: Monster[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  parts: Particle[] = [];
  teles: Telegraph[] = [];
  slashes: Slash[] = [];
  bolts: Bolt[] = [];
  chests: Chest[] = [];
  pots: Pot[] = [];
  spikes: Spike[] = [];
  torches: Torch[] = [];
  decos: Deco[] = [];
  shop: ShopItem[] = [];
  fountains: Fountain[] = [];
  pets: Pet[] = [];
  taken: Record<string, number> = {};
  takenList: Upgrade[] = [];
  lockedRoom: Room | null = null;
  barTiles: number[] = [];
  boss: Monster | null = null;
  bossIntro = 0;
  stairsOpen = true;
  flow: Uint16Array | null = null;
  flowT = 0;
  time = 0;
  clock = 0;
  kills = 0;
  bossesBeaten = 0;
  goldTotal = 0;
  shake = 0;
  hitStop = 0;
  slowMo = 0;
  pendingLevels = 0;
  paused = false;
  over = false;
  won = false;
  endless = false;
  prompt = '';
  cam = { x: 0, y: 0 };
  orbitA = 0;
  ev: RunEvents;
  floorBanner = 0;
  private stormT = 3;
  private bubbleT = 0;
  private ambushed = false;

  constructor(heroId: HeroId, ev: RunEvents) {
    this.hero = HEROES.find((h) => h.id === heroId)!;
    this.stats = baseStats(this.hero);
    this.ev = ev;
    this.p = {
      x: 0, y: 0, vx: 0, vy: 0, r: 12, hp: this.stats.maxHp, face: 0, atkT: 0, dashT: 0, dashCd: 0, dashX: 0, dashY: 0,
      iframes: 0, specialCd: 0, whirlT: 0, whirlTick: 0, walkT: 0, level: 1, xp: 0, gold: 0, potions: 1, regenAcc: 0, hurtFlash: 0,
    };
    this.startFloor(1);
  }

  // ---------------------------------------------------------------- floors
  isBossFloor(n = this.floor) { return n % FLOORS_PER_THEME === 0; }
  themeIndex(n = this.floor) { return Math.floor((n - 1) / FLOORS_PER_THEME) % THEMES.length; }
  /** Monsters get tougher the deeper you go (and keep going in endless mode). */
  hpScale() { return 1 + (this.floor - 1) * 0.24 + Math.max(0, this.floor - LAST_FLOOR) * 0.2; }
  dmgScale() { return 1 + (this.floor - 1) * 0.09; }

  /** What to keep between floors. A kept run starts again at the top of the floor you were on. */
  keep() {
    return { hero: this.hero.id, floor: this.floor, stats: { ...this.stats }, p: { ...this.p }, powers: this.takenList.map((u) => u.id), time: this.time,
      kills: this.kills, bossesBeaten: this.bossesBeaten, goldTotal: this.goldTotal, endless: this.endless };
  }
  restore(k: ReturnType<Run['keep']>) {
    this.stats = k.stats;
    this.p = k.p;
    this.takenList = k.powers.map((id) => UPGRADES.find((u) => u.id === id)).filter((u) => !!u);
    this.taken = {};
    for (const u of this.takenList) this.taken[u.id] = (this.taken[u.id] ?? 0) + 1;
    this.time = k.time; this.kills = k.kills; this.bossesBeaten = k.bossesBeaten; this.goldTotal = k.goldTotal; this.endless = k.endless;
    this.startFloor(k.floor);
  }

  startFloor(n: number) {
    this.floor = n;
    this.theme = THEMES[this.themeIndex()];
    const boss = this.isBossFloor();
    this.floorSeed = this.ev.seed();
    this.friends = [];
    this.d = makeDungeon(n, boss, SHOP_FLOORS.has(n) || (n > LAST_FLOOR && n % 4 === 2), seeded(this.floorSeed, n));
    this.monsters = []; this.bullets = []; this.pickups = []; this.teles = []; this.slashes = []; this.bolts = [];
    this.chests = []; this.pots = []; this.spikes = []; this.torches = []; this.decos = []; this.shop = []; this.fountains = [];
    this.lockedRoom = null; this.barTiles = []; this.boss = null; this.flow = null;
    this.stairsOpen = !boss;
    this.p.x = this.d.start.x; this.p.y = this.d.start.y;
    this.cam.x = this.p.x; this.cam.y = this.p.y;
    this.pets = Array.from({ length: this.stats.pets }, (_, i) => ({ x: this.p.x, y: this.p.y, t: i, cd: 1 }));
    this.dress();
    this.reveal(true);
    this.floorBanner = 2.6;
    if (n > 1) offerCards(`Floor ${n}!`, CARDS, (id) => {
      if (id === 'revive') this.stats.revive++;
      if (id === 'fireworks') this.stats.boomOnKill += 0.25;
      if (id === 'greed') this.stats.goldMult *= 1.5;
      if (id === 'shots') this.stats.multishot++;
    });
    this.ev.floor(n, boss ? `${this.theme.name} · Boss` : this.theme.name, boss);
  }

  /** Torches, pots, spikes, chests, shops and floor bits. */
  dress() {
    const d = this.d;
    for (let y = 1; y < d.h - 1; y++)
      for (let x = 1; x < d.w - 1; x++) {
        const i = y * d.w + x;
        if (d.tiles[i] === WALL && d.tiles[i + d.w] === FLOOR && d.tiles[i - d.w] === WALL && hash(x, y) < 0.13)
          this.torches.push({ x: (x + 0.5) * TILE, y: (y + 1) * TILE - 6, seed: Math.random() * 10 });
        if (d.tiles[i] === FLOOR && hash(x * 3, y * 7) < 0.07)
          this.decos.push({ x: (x + rnd(0.2, 0.8)) * TILE, y: (y + rnd(0.2, 0.8)) * TILE, kind: pick(this.theme.deco), seed: Math.random() });
      }
    for (const r of d.rooms) {
      const cx = (r.x + r.w / 2) * TILE, cy = (r.y + r.h / 2) * TILE;
      if (r.kind === 'boss') continue;
      // pots along the edges
      const pots = r.kind === 'start' ? 2 : ri(0, 4);
      for (let k = 0; k < pots; k++) {
        const side = ri(0, 3);
        const tx = side < 2 ? ri(r.x, r.x + r.w - 1) : side === 2 ? r.x : r.x + r.w - 1;
        const ty = side >= 2 ? ri(r.y, r.y + r.h - 1) : side === 0 ? r.y : r.y + r.h - 1;
        this.pots.push({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, hp: 1, kind: ri(0, 2) });
      }
      if (r.kind === 'fight' && this.floor >= 2 && Math.random() < 0.35) {
        for (let k = 0; k < ri(3, 8); k++) this.spikes.push({ tx: ri(r.x + 1, r.x + r.w - 2), ty: ri(r.y + 1, r.y + r.h - 2), phase: Math.random() * 3 });
      }
      if (r.kind === 'treasure') this.chests.push({ x: cx, y: cy, open: false, big: false, t: 0 });
      if (r.kind === 'fight' && Math.random() < 0.18) this.chests.push({ x: cx + rnd(-40, 40), y: cy + rnd(-30, 30), open: false, big: false, t: 0 });
      if (r.kind === 'fountain') this.fountains.push({ x: cx, y: cy, used: false });
      if (r.kind === 'shop') {
        const ups = this.rollUpgrades(2, 'rare');
        const items: ShopItem[] = ups.map((up) => ({ x: 0, y: 0, up, price: this.price(up.rarity), sold: false }));
        items.push({ x: 0, y: 0, potion: true, price: 15 + this.floor * 3, sold: false });
        items.forEach((it, k) => { it.x = cx + (k - 1) * 70; it.y = cy + 20; });
        this.shop.push(...items);
      }
    }
  }

  price(r: Rarity) {
    return Math.round(({ common: 20, rare: 35, epic: 60, legendary: 110 } as const)[r] * (1 + this.floor * 0.12));
  }

  /** Marks tiles near the hero as seen on the minimap. */
  reveal(all = false) {
    const d = this.d;
    const ptx = Math.floor(this.p.x / TILE), pty = Math.floor(this.p.y / TILE);
    const R = all ? 0 : 7;
    for (let y = pty - R; y <= pty + R; y++)
      for (let x = ptx - R; x <= ptx + R; x++) if (x >= 0 && y >= 0 && x < d.w && y < d.h) d.seen[y * d.w + x] = 1;
    const room = roomAt(d, this.p.x, this.p.y);
    if (room) for (let y = room.y - 1; y <= room.y + room.h; y++) for (let x = room.x - 1; x <= room.x + room.w; x++) d.seen[y * d.w + x] = 1;
  }

  // ---------------------------------------------------------------- upgrades
  rollUpgrades(n: number, min: Rarity = 'common'): Upgrade[] {
    const order: Rarity[] = ['common', 'rare', 'epic', 'legendary'];
    const minI = order.indexOf(min);
    const pool = UPGRADES.filter((u) => order.indexOf(u.rarity) >= minI && (u.max === undefined || (this.taken[u.id] ?? 0) < u.max));
    const out: Upgrade[] = [];
    while (out.length < n && pool.length) {
      const luck = this.stats.luck * 0.15;
      const weights = pool.map((u) => RARITY_WEIGHT[u.rarity] * (u.rarity === 'common' ? 1 : 1 + luck));
      let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
      let k = 0;
      while (roll > weights[k]) roll -= weights[k++];
      out.push(pool.splice(Math.min(k, pool.length - 1), 1)[0]);
    }
    return out;
  }

  take(u: Upgrade) {
    const before = this.stats.maxHp;
    u.apply(this.stats);
    this.taken[u.id] = (this.taken[u.id] ?? 0) + 1;
    this.takenList.push(u);
    if (this.stats.maxHp > before) this.p.hp += this.stats.maxHp - before;
    while (this.pets.length < this.stats.pets) this.pets.push({ x: this.p.x, y: this.p.y, t: this.pets.length, cd: 1 });
    this.burst(this.p.x, this.p.y, 24, '#ffe066', 220);
    this.ring(this.p.x, this.p.y, '#ffe066', 90);
  }

  // ---------------------------------------------------------------- update
  update(dtReal: number, inp: Input) {
    if (this.paused || this.over) return;
    if (this.hitStop > 0) { this.hitStop -= dtReal; return; }
    let dt = dtReal;
    if (this.slowMo > 0) { this.slowMo -= dtReal; dt *= 0.3; }
    this.time += dt;
    this.clock += dt;
    this.shake = Math.max(0, this.shake - dtReal * 30);
    this.floorBanner = Math.max(0, this.floorBanner - dtReal);
    if (this.bossIntro > 0) {
      this.bossIntro -= dtReal;
      this.updateParticles(dt);
      if (this.boss) { this.cam.x += (this.boss.x - this.cam.x) * 0.08; this.cam.y += (this.boss.y - this.cam.y) * 0.08; }
      return;
    }
    this.updatePlayer(dt, inp);
    this.updateRooms();
    this.updateCards(dt);
    this.updateFlow(dt);
    this.updateMonsters(dt);
    this.updateBullets(dt);
    this.updateTeles(dt);
    this.updateOrbitAndPets(dt);
    this.updatePickups(dt);
    this.updateWorld(dt, inp);
    this.updateParticles(dt);
    this.slashes = this.slashes.filter((s) => (s.t += dt) < s.max);
    this.bolts = this.bolts.filter((b) => (b.t += dt) < 0.22);
    // camera leads a little toward where you aim
    const lx = clamp((inp.aimX - this.p.x) * 0.15, -60, 60), ly = clamp((inp.aimY - this.p.y) * 0.15, -45, 45);
    this.cam.x += (this.p.x + (inp.aimAuto ? 0 : lx) - this.cam.x) * Math.min(1, dt * 8);
    this.cam.y += (this.p.y + (inp.aimAuto ? 0 : ly) - this.cam.y) * Math.min(1, dt * 8);
    if (this.pendingLevels > 0 && !this.paused) {
      this.pendingLevels--;
      this.paused = true;
      play('level');
      this.ev.levelUp(this.rollUpgrades(3));
    }
  }

  /** The storm cloud and the bubble. */
  updateCards(dt: number) {
    this.bubbleT -= dt;
    const storms = perk('storm') + (modOn('storm') ? 4 : 0);
    if (!storms) return;
    this.stormT -= dt;
    if (this.stormT > 0) return;
    this.stormT = 3 / storms;
    const m = this.nearestMonster(this.p.x, this.p.y, 420);
    if (!m) return;
    const pts = [0, 1, 2, 3, 4].map((i) => ({ x: m.x + (i < 4 ? rnd(-24, 24) : 0), y: m.y - 260 + i * 65 }));
    this.bolts.push({ pts, t: 0 });
    this.burst(m.x, m.y, 10, '#bfe8ff', 200);
    play('zap');
    this.hurt(m, this.stats.damage * 1.5, 0, 0, true);
  }

  move(e: { x: number; y: number; r: number }, dx: number, dy: number, ghost = false) {
    if (ghost) { e.x += dx; e.y += dy; return; }
    const d = this.d;
    const blocked = (x: number, y: number) =>
      isWall(d, Math.floor((x - e.r) / TILE), Math.floor((y - e.r) / TILE)) || isWall(d, Math.floor((x + e.r) / TILE), Math.floor((y - e.r) / TILE)) ||
      isWall(d, Math.floor((x - e.r) / TILE), Math.floor((y + e.r) / TILE)) || isWall(d, Math.floor((x + e.r) / TILE), Math.floor((y + e.r) / TILE));
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8);
    for (let s = 0; s < steps; s++) {
      if (!blocked(e.x + dx / steps, e.y)) e.x += dx / steps;
      if (!blocked(e.x, e.y + dy / steps)) e.y += dy / steps;
    }
  }

  nearestMonster(x: number, y: number, maxD = 99999, needSight = true): Monster | null {
    let best: Monster | null = null, bd = maxD;
    for (const m of this.monsters) {
      if (m.spawnT > 0 || m.dead) continue;
      const dd = Math.hypot(m.x - x, m.y - y) - m.r;
      if (dd < bd && (!needSight || lineClear(this.d, x, y, m.x, m.y))) { bd = dd; best = m; }
    }
    return best;
  }

  updatePlayer(dt: number, inp: Input) {
    const p = this.p, s = this.stats;
    // aim
    if (inp.aimAuto) {
      const m = this.nearestMonster(p.x, p.y, 420);
      if (m) p.face = Math.atan2(m.y - p.y, m.x - p.x);
      else if (inp.mx || inp.my) p.face = Math.atan2(inp.my, inp.mx);
    } else p.face = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);

    p.dashCd -= dt; p.atkT -= dt; p.specialCd -= dt; p.iframes -= dt; p.hurtFlash -= dt;
    let speed = s.speed * (p.whirlT > 0 ? 1.25 : 1);
    let mx = inp.mx, my = inp.my;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (inp.dash && p.dashCd <= 0) {
      const dx = ml > 0.1 ? mx / Math.max(ml, 1) : Math.cos(p.face), dy = ml > 0.1 ? my / Math.max(ml, 1) : Math.sin(p.face);
      const l = Math.hypot(dx, dy) || 1;
      p.dashX = dx / l; p.dashY = dy / l;
      p.dashT = 0.18; p.dashCd = modOn('dashes') ? 0.2 : s.dashCd; p.iframes = Math.max(p.iframes, 0.3);
      play('dash');
      for (const m of this.monsters) m.contactCd = 0;
    }
    if (p.dashT > 0) {
      p.dashT -= dt;
      this.move(p, p.dashX * 720 * dt, p.dashY * 720 * dt);
      this.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0, max: 0.25, size: 12, color: this.hero.colors.accent, grav: 0, kind: 'glow' });
      if (s.dashHurt)
        for (const m of this.monsters)
          if (m.contactCd <= 0 && Math.hypot(m.x - p.x, m.y - p.y) < m.r + p.r + 8) { m.contactCd = 0.5; this.hurt(m, s.damage * 2.5, p.dashX, p.dashY, true); }
    } else {
      p.vx += (mx * speed - p.vx) * Math.min(1, dt * 14);
      p.vy += (my * speed - p.vy) * Math.min(1, dt * 14);
      this.move(p, p.vx * dt, p.vy * dt);
      if (ml > 0.1) p.walkT += dt * 10;
    }
    // attack
    if (inp.attack && p.atkT <= 0 && p.whirlT <= 0) { this.attack(); p.atkT = this.hero.cooldown * s.cooldown * (modOn('quick') ? 0.45 : 1); }
    if (inp.special && p.specialCd <= 0) { this.special(inp); p.specialCd = this.hero.specialCd * s.specialCd * (modOn('special') ? 0.15 : 1); }
    if (p.whirlT > 0) {
      p.whirlT -= dt; p.whirlTick -= dt;
      if (p.whirlTick <= 0) {
        p.whirlTick = 0.11;
        const R = 90 * s.size;
        for (const m of this.monsters) if (m.spawnT <= 0 && Math.hypot(m.x - p.x, m.y - p.y) < R + m.r) { const a = Math.atan2(m.y - p.y, m.x - p.x); this.hurt(m, s.damage * 0.75, Math.cos(a), Math.sin(a)); }
        this.hitPots(p.x, p.y, R);
        this.slashes.push({ x: p.x, y: p.y, a: this.clock * 20, arc: Math.PI * 1.2, range: R, t: 0, max: 0.15 });
      }
    }
    if (inp.potion && p.potions > 0 && p.hp < s.maxHp) {
      p.potions--;
      this.heal(Math.round(s.maxHp * 0.5));
      play('heal');
    }
    if (s.regen > 0 && p.hp < s.maxHp) {
      p.regenAcc += s.regen * dt;
      if (p.regenAcc >= 1) { p.hp = Math.min(s.maxHp, p.hp + Math.floor(p.regenAcc)); p.regenAcc %= 1; }
    }
    if (Math.floor(this.clock * 4) !== Math.floor((this.clock - dt) * 4)) this.reveal();
  }

  /** What friends see of you. */
  delver(): Delver {
    const p = this.p;
    return { x: Math.round(p.x), y: Math.round(p.y), face: +p.face.toFixed(2), walk: +p.walkT.toFixed(2), hero: this.hero.id, f: this.floor, sd: String(this.floorSeed), atk: p.atkT > 0, dmg: Math.round(this.stats.damage) };
  }
  /** A friend fighting next to your monsters hurts them too. */
  helped(dt: number, others: Other<Delver>[]) {
    this.friends = others.filter((o): o is DelvingFriend => !!o.view && o.view.f === this.floor && o.view.sd === String(this.floorSeed));
    if (this.over || this.paused || (this.helpT -= dt) > 0) return;
    this.helpT = 0.4;
    for (const o of this.friends) {
      const v = o.view;
      if (!v.atk) continue;
      const reach = v.hero === 'knight' ? 90 : 240;
      let best: Monster | null = null, bd = reach;
      for (const m of this.monsters) { const q = Math.hypot(m.x - v.x, m.y - v.y) - m.r; if (!m.dead && m.spawnT <= 0 && q < bd && lineClear(this.d, v.x, v.y, m.x, m.y)) { bd = q; best = m; } }
      if (best) this.hurt(best, Math.min(200, v.dmg) * 0.6, 0, 0, true);
    }
  }
  heal(n: number) {
    const p = this.p;
    const got = Math.min(n, this.stats.maxHp - p.hp);
    if (got <= 0) return;
    p.hp += got;
    this.text(p.x, p.y - 26, `+${got}`, '#6cff8a');
    for (let i = 0; i < 10; i++) this.parts.push({ x: p.x + rnd(-14, 14), y: p.y + rnd(-10, 10), vx: 0, vy: rnd(-60, -30), life: 0, max: 0.8, size: 4, color: '#6cff8a', grav: 0, kind: 'square' });
  }

  attack() {
    const p = this.p, h = this.hero;
    const s = modOn('multishot') ? { ...this.stats, multishot: this.stats.multishot + 4 } : this.stats;
    const a = p.face;
    if (h.id === 'knight') {
      play('slash');
      const range = 64 * s.size, arc = Math.PI * 0.75;
      this.slashes.push({ x: p.x, y: p.y, a, arc, range, t: 0, max: 0.16 });
      for (const m of this.monsters) {
        if (m.spawnT > 0) continue;
        const dd = Math.hypot(m.x - p.x, m.y - p.y);
        if (dd < range + m.r && angDiff(Math.atan2(m.y - p.y, m.x - p.x), a) < arc / 2 + 0.2) this.hurt(m, s.damage, Math.cos(a), Math.sin(a));
      }
      this.hitPots(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30, range * 0.7);
      // enemy bullets get knocked away by the sword
      for (const b of this.bullets) if (b.enemy && Math.hypot(b.x - p.x, b.y - p.y) < range && angDiff(Math.atan2(b.y - p.y, b.x - p.x), a) < arc / 2) { b.life = 0; this.burst(b.x, b.y, 4, '#fff', 80); }
      for (let i = 0; i < s.multishot; i++) {
        const aa = a + (i - (s.multishot - 1) / 2) * 0.28;
        this.shoot(p.x, p.y, aa, 430, s.damage * 0.7, 'wave', h.colors.trim, 99, 0.5, 14 * s.size);
      }
    } else if (h.id === 'ranger') {
      play('shoot');
      const n = 1 + s.multishot;
      for (let i = 0; i < n; i++) this.shoot(p.x, p.y, a + (i - (n - 1) / 2) * 0.12, 660, s.damage, 'arrow', '#e8d8a0', s.pierce, 0.9, 5);
    } else {
      play('zap');
      const n = 1 + s.multishot;
      for (let i = 0; i < n; i++) {
        const b = this.shoot(p.x, p.y, a + (i - (n - 1) / 2) * 0.3, 400, s.damage, 'bolt', h.colors.accent, s.pierce, 1.3, 7 * Math.sqrt(s.size));
        b.homing = 7;
      }
    }
  }

  special(inp: Input) {
    const p = this.p, s = this.stats, h = this.hero;
    play('special');
    this.shake = Math.max(this.shake, 6);
    if (h.id === 'knight') {
      p.whirlT = 1.5; p.whirlTick = 0;
      this.ring(p.x, p.y, h.colors.trim, 110);
    } else if (h.id === 'ranger') {
      for (let w = 0; w < 3; w++) {
        setTimeout(() => {
          if (this.over) return;
          const n = 22 + s.multishot * 2;
          for (let i = 0; i < n; i++) this.shoot(this.p.x, this.p.y, (i / n) * TAU + w * 0.12, 600, s.damage * 1.1, 'arrow', '#b6ff7a', s.pierce + 2, 0.9, 5);
          play('shoot');
        }, w * 150);
      }
      this.ring(p.x, p.y, h.colors.accent, 120);
    } else {
      let tx = inp.aimX, ty = inp.aimY;
      if (inp.aimAuto) { const m = this.nearestMonster(p.x, p.y, 500); if (m) { tx = m.x; ty = m.y; } else { tx = p.x + Math.cos(p.face) * 160; ty = p.y + Math.sin(p.face) * 160; } }
      const dd = Math.hypot(tx - p.x, ty - p.y);
      if (dd > 420) { tx = p.x + ((tx - p.x) / dd) * 420; ty = p.y + ((ty - p.y) / dd) * 420; }
      this.teles.push({ x: tx, y: ty, r: 120 * s.size, t: 0, max: 0.65, dmg: s.damage * 6, kind: 'meteor', byPlayer: true, burn: true });
      for (let i = 0; i < Math.floor(s.multishot / 2) + 1; i++)
        this.teles.push({ x: tx + rnd(-150, 150), y: ty + rnd(-150, 150), r: 70 * s.size, t: -0.15 * (i + 1), max: 0.65, dmg: s.damage * 3, kind: 'meteor', byPlayer: true, burn: true });
    }
  }

  shoot(x: number, y: number, a: number, speed: number, dmg: number, kind: Bullet['kind'], color: string, pierce: number, life: number, r: number, enemy = false): Bullet {
    const b: Bullet = { x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r, dmg, enemy, pierce, life, kind, color, hit: new Set() };
    this.bullets.push(b);
    return b;
  }

  hitPots(x: number, y: number, r: number) {
    for (const pot of this.pots) {
      if (pot.hp <= 0 || Math.hypot(pot.x - x, pot.y - y) > r + 12) continue;
      pot.hp = 0;
      play('hit');
      for (let i = 0; i < 10; i++) this.parts.push({ x: pot.x, y: pot.y, vx: rnd(-120, 120), vy: rnd(-160, -20), life: 0, max: 0.6, size: rnd(3, 6), color: pot.kind === 1 ? '#8a6a4a' : '#b07a4a', grav: 500, kind: 'square' });
      const roll = Math.random();
      if (roll < 0.5) this.drop(pot.x, pot.y, 'coin', ri(1, 3));
      else if (roll < 0.62) this.drop(pot.x, pot.y, 'heart', 10);
      else if (roll < 0.66) this.drop(pot.x, pot.y, 'potion', 1);
    }
    this.pots = this.pots.filter((p) => p.hp > 0);
  }

  /** Hurts a monster. Handles crits, knockback, burn, freeze, lightning and death. */
  hurt(m: Monster, dmg: number, kx = 0, ky = 0, noProc = false) {
    if (m.dead || m.spawnT > 0) return;
    const s = this.stats;
    const crit = Math.random() < s.crit;
    if (modOn('mega')) dmg *= 4;
    if (perk('rage') && this.p.hp < s.maxHp / 2) dmg *= 2;
    const amount = Math.round(dmg * (crit ? s.critMult : 1) * rnd(0.9, 1.1));
    m.hp -= amount;
    m.flash = 0.1;
    const kb = m.boss ? 0 : (m.def.ai === 'tank' ? 60 : 220) * (crit ? 1.5 : 1);
    m.kx += kx * kb; m.ky += ky * kb;
    this.text(m.x + rnd(-6, 6), m.y - m.r - 6, String(amount), crit ? '#ffdd33' : '#ffffff', crit);
    for (let i = 0; i < (crit ? 8 : 4); i++) this.parts.push({ x: m.x, y: m.y, vx: kx * 150 + rnd(-90, 90), vy: ky * 150 + rnd(-90, 90), life: 0, max: 0.3, size: rnd(2, 4), color: crit ? '#ffdd33' : m.def.color, grav: 0, kind: 'spark' });
    play('hit');
    if (crit) { this.hitStop = Math.max(this.hitStop, 0.03); this.shake = Math.max(this.shake, 3); }
    if (!noProc) {
      if (s.lifesteal && Math.random() < s.lifesteal) this.heal(2);
      if (s.frost && Math.random() < s.frost) m.slowT = 2;
      if (s.burn && Math.random() < s.burn) m.burnT = 3;
      if (s.chain && Math.random() < s.chain) this.chain(m, s.damage * 0.6);
    }
    if (m.hp <= 0) this.kill(m);
  }

  chain(from: Monster, dmg: number) {
    play('zap');
    let cur = from;
    const done = new Set<Monster>([from]);
    for (let k = 0; k < 3; k++) {
      let best: Monster | null = null, bd = 170;
      for (const m of this.monsters) if (!done.has(m) && !m.dead && m.spawnT <= 0) { const dd = Math.hypot(m.x - cur.x, m.y - cur.y); if (dd < bd) { bd = dd; best = m; } }
      if (!best) break;
      const pts = [{ x: cur.x, y: cur.y }];
      for (let i = 1; i < 6; i++) pts.push({ x: cur.x + ((best.x - cur.x) * i) / 6 + rnd(-10, 10), y: cur.y + ((best.y - cur.y) * i) / 6 + rnd(-10, 10) });
      pts.push({ x: best.x, y: best.y });
      this.bolts.push({ pts, t: 0 });
      done.add(best);
      this.hurt(best, dmg, 0, 0, true);
      cur = best;
    }
  }

  kill(m: Monster) {
    if (m.dead) return;
    m.dead = true;
    this.kills++;
    gameEvent('ko', 1);
    play('kill');
    this.shake = Math.max(this.shake, m.boss ? 20 : 4);
    this.burst(m.x, m.y, m.boss ? 80 : 16, m.def.color, m.boss ? 400 : 200);
    this.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0, max: 0.5, size: m.r * 2.5, color: 'rgba(255,255,255,.9)', grav: 0, kind: 'ring' });
    for (let i = 0; i < 6; i++) this.parts.push({ x: m.x + rnd(-m.r, m.r), y: m.y + rnd(-m.r, m.r), vx: rnd(-20, 20), vy: rnd(-40, -10), life: 0, max: rnd(0.5, 0.9), size: rnd(8, 14) * (m.boss ? 3 : 1), color: 'smoke', grav: 0, kind: 'smoke' });
    if (m.boss) { this.bossDied(m); return; }
    // loot
    const xp = Math.round(m.def.xp * (m.elite ? 4 : 1) * (1 + this.floor * 0.08));
    let left = xp;
    while (left > 0) { const v = Math.min(left, left > 20 ? 10 : left > 5 ? 5 : 1); this.drop(m.x, m.y, 'xp', v); left -= v; }
    if (Math.random() < 0.38 || m.elite) this.drop(m.x, m.y, 'coin', Math.ceil(ri(1, 3) * (m.elite ? 5 : 1)));
    if (Math.random() < 0.05) this.drop(m.x, m.y, 'heart', 10);
    if (m.elite) { this.chests.push({ x: m.x, y: m.y, open: false, big: false, t: 0 }); this.ev.toast('A Champion dropped a chest!'); }
    if (m.def.splitInto) for (let i = 0; i < 2; i++) this.spawn(m.def.splitInto, m.x + rnd(-10, 10), m.y + rnd(-10, 10), m.room, true);
    if (m.def.ai === 'mimic') this.drop(m.x, m.y, 'potion', 1);
    if (this.stats.boomOnKill && Math.random() < this.stats.boomOnKill) this.teles.push({ x: m.x, y: m.y, r: 75, t: 0.6, max: 0.6, dmg: this.stats.damage * 1.6, kind: 'boom', byPlayer: true });
  }

  drop(x: number, y: number, kind: Pickup['kind'], value: number) {
    const a = Math.random() * TAU, sp = rnd(60, 180);
    if (kind === 'coin') value = Math.max(1, Math.round(value * this.stats.goldMult * (modOn('rich') ? 5 : 1)));
    this.pickups.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind, value, t: 0, pulled: false });
  }

  // ---------------------------------------------------------------- rooms
  updateRooms() {
    const p = this.p, d = this.d;
    if (this.lockedRoom) {
      const alive = this.monsters.some((m) => m.room === this.lockedRoom && !m.dead);
      if (!alive && this.lockedRoom.kind !== 'boss') {
        // Advanced: sometimes the room isn't done with you yet, and pays with a chest
        if (this.ambushed) { this.ambushed = false; this.chests.push({ x: (this.lockedRoom.x + this.lockedRoom.w / 2) * TILE, y: (this.lockedRoom.y + this.lockedRoom.h / 2) * TILE, open: false, big: false, t: 0 }); }
        else if (advanced() && Math.random() < 0.3) { this.ambush(this.lockedRoom); return; }
        this.unlock();
      }
      return;
    }
    const r = roomAt(d, p.x, p.y);
    if (!r || r.entered) return;
    const tx = p.x / TILE, ty = p.y / TILE;
    if (tx < r.x + 0.9 || tx > r.x + r.w - 0.9 || ty < r.y + 0.9 || ty > r.y + r.h - 0.9) return;
    r.entered = true;
    if (r.kind === 'start' || r.kind === 'shop' || r.kind === 'fountain' || r.cleared) return;
    // lock the doors with magic bars
    this.lockedRoom = r;
    this.barTiles = [];
    for (let y = r.y - 1; y <= r.y + r.h; y++)
      for (let x = r.x - 1; x <= r.x + r.w; x++) {
        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) continue;
        const i = y * d.w + x;
        if (d.tiles[i] === FLOOR) { d.tiles[i] = BARS; this.barTiles.push(i); }
      }
    if (r.kind === 'boss') { this.startBoss(r); return; }
    play('boss');
    this.shake = 5;
    const area = r.w * r.h;
    let n = clamp(Math.round((area / 16) * (0.75 + this.floor * 0.07)), 3, 15);
    if (r.kind === 'stairs') n += 2;
    for (let i = 0; i < n; i++) {
      const id = pick(this.theme.monsters);
      let x = 0, y = 0;
      for (let t = 0; t < 30; t++) {
        x = (rnd(r.x + 1, r.x + r.w - 1)) * TILE; y = (rnd(r.y + 1, r.y + r.h - 1)) * TILE;
        if (Math.hypot(x - p.x, y - p.y) > 150) break;
      }
      const m = this.spawn(id, x, y, r);
      m.spawnT = 0.5 + i * 0.06;
      if (Math.random() < 0.07 + this.floor * 0.012) this.makeElite(m);
      else this.maybeTwist(m);
    }
    // turn some chests into mimics!
    for (const c of this.chests)
      if (!c.open && !c.big && this.floor >= 3 && Math.random() < 0.15 && roomAt(d, c.x, c.y) === r) {
        c.open = true; c.t = 99;
        const m = this.spawn('mimic', c.x, c.y, r);
        m.spawnT = 0.01;
        this.ev.toast('It was a MIMIC!');
      }
  }

  maybeTwist(m: Monster) {
    if (!advanced() || Math.random() > 0.22) return;
    m.twist = pick(['speedy', 'tough', 'spitter'] as const);
    if (m.twist === 'speedy') m.speed *= 1.6;
    if (m.twist === 'tough') { m.maxHp *= 2.2; m.hp = m.maxHp; m.r *= 1.15; }
  }

  /** A second wave, all around you. */
  ambush(r: Room) {
    this.ambushed = true;
    this.ev.toast('⚠️ AMBUSH! Beat them for a chest!');
    this.shake = 8;
    play('boss');
    const n = Math.min(10, 4 + Math.floor(this.floor / 2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const x = clamp(this.p.x + Math.cos(a) * 190, (r.x + 1) * TILE, (r.x + r.w - 1) * TILE), y = clamp(this.p.y + Math.sin(a) * 190, (r.y + 1) * TILE, (r.y + r.h - 1) * TILE);
      const m = this.spawn(pick(this.theme.monsters), x, y, r);
      m.spawnT = 0.9;
      this.maybeTwist(m);
    }
  }

  makeElite(m: Monster) {
    m.elite = true;
    m.maxHp *= 3.2; m.hp = m.maxHp; m.r *= 1.3; m.dmg *= 1.3; m.speed *= 1.1;
  }

  unlock() {
    const d = this.d;
    for (const i of this.barTiles) {
      d.tiles[i] = FLOOR;
      const x = ((i % d.w) + 0.5) * TILE, y = (Math.floor(i / d.w) + 0.5) * TILE;
      this.burst(x, y, 6, '#c9a5ff', 120);
    }
    if (this.lockedRoom) this.lockedRoom.cleared = true;
    this.lockedRoom = null;
    this.barTiles = [];
    play('chest');
    this.ev.toast('Room cleared!');
    // vacuum up the loot
    for (const pk of this.pickups) if (pk.kind !== 'heart' && pk.kind !== 'potion') pk.pulled = true;
  }

  spawn(id: string, x: number, y: number, room?: Room, quick = false): Monster {
    const def = MONSTERS[id];
    const hp = def.hp * this.hpScale();
    const m: Monster = {
      def, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: def.radius, hp, maxHp: hp, dmg: def.damage * this.dmgScale(), speed: def.speed * rnd(0.9, 1.1),
      t: Math.random() * 10, shootT: rnd(0.5, (def.shootCd ?? 2) + 0.5), state: 0, stateT: rnd(0.5, 2), tx: x, ty: y,
      slowT: 0, burnT: 0, burnTick: 0, flash: 0, elite: false, spawnT: quick ? 0 : 0.5, contactCd: 0, orbitCd: 0, room,
    };
    this.monsters.push(m);
    if (!quick) this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.6, size: 30, color: '#c9a5ff', grav: 0, kind: 'ring' });
    return m;
  }

  // ---------------------------------------------------------------- bosses
  startBoss(r: Room) {
    const idx = this.themeIndex();
    const def = BOSSES[idx];
    const x = (r.x + r.w / 2) * TILE, y = (r.y + 6) * TILE;
    const hp = def.hp * (1 + Math.max(0, this.floor - LAST_FLOOR) * 0.35) * (1 + (this.stats.multishot + this.stats.damage / this.hero.damage - 1) * 0.08);
    const m: Monster = {
      def: { id: def.id, name: def.name, hp, speed: 90, damage: 18 * this.dmgScale(), radius: def.radius, ai: 'chase', xp: 0, color: def.color, color2: def.color2 },
      x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: def.radius, hp, maxHp: hp, dmg: (14 + idx * 3) * (1 + Math.max(0, this.floor - LAST_FLOOR) * 0.1), speed: 90,
      t: 0, shootT: 0, state: 0, stateT: 1.5, tx: x, ty: y, slowT: 0, burnT: 0, burnTick: 0, flash: 0, elite: false, spawnT: 0,
      boss: def, phase2: false, hopZ: 0, contactCd: 0, orbitCd: 0, room: r,
    };
    this.monsters.push(m);
    this.boss = m;
    this.bossIntro = 2.4;
    this.shake = 14;
    play('roar');
    this.ev.boss(def);
  }

  bossDied(m: Monster) {
    this.boss = null;
    this.bossesBeaten++;
    this.slowMo = 1.2;
    play('win');
    for (let i = 0; i < 10; i++) this.teles.push({ x: m.x + rnd(-90, 90), y: m.y + rnd(-90, 90), r: rnd(40, 80), t: 0.6 - i * 0.12, max: 0.6, dmg: 0, kind: 'boom', byPlayer: true });
    for (let i = 0; i < 30; i++) this.drop(m.x, m.y, 'coin', ri(2, 4));
    for (let i = 0; i < 12; i++) this.drop(m.x, m.y, 'xp', 10);
    this.drop(m.x, m.y, 'potion', 1);
    for (const o of this.monsters) if (!o.dead && o !== m) { o.dead = true; this.burst(o.x, o.y, 10, o.def.color, 150); }
    this.bullets = this.bullets.filter((b) => !b.enemy);
    if (this.lockedRoom) this.unlock();
    this.chests.push({ x: m.x, y: m.y + 70, open: false, big: true, t: 0 });
    this.stairsOpen = !(this.floor === LAST_FLOOR && !this.endless);
    if (this.floor === LAST_FLOOR && !this.endless) {
      // wait for the slow-mo, any level-up cards and the treasure chest before the victory screen
      const finish = () => {
        if (this.over) return;
        if (this.paused || this.chests.some((c) => c.big && !c.open)) { setTimeout(finish, 400); return; }
        this.won = true; this.over = true; this.ev.won();
      };
      setTimeout(finish, 2600);
      this.ev.toast('You beat INFERNOX! Open the treasure!');
    } else this.ev.toast('Boss beaten! The stairs are open.');
  }

  updateBoss(m: Monster, dt: number) {
    const p = this.p;
    const def = m.boss!;
    const ang = Math.atan2(p.y - m.y, p.x - m.x);
    if (!m.phase2 && m.hp < m.maxHp * 0.5) {
      m.phase2 = true;
      play('roar');
      this.shake = 16;
      this.ring(m.x, m.y, '#ff4040', 220);
      this.ev.toast(`${def.name} is ANGRY!`);
    }
    const rage = m.phase2 ? 1.45 : 1;
    m.stateT -= dt * rage;
    m.t += dt * rage;
    const bulletDmg = m.dmg * 0.8;
    const ring = (n: number, speed: number, kind: Bullet['kind'], color: string, off = 0, r = 8) => {
      for (let i = 0; i < n; i++) this.shoot(m.x, m.y, (i / n) * TAU + off, speed, bulletDmg, kind, color, 0, 5, r, true);
    };
    const next = (states: number[]) => { m.state = pick(states); m.t = 0; m.shootT = 0; };

    if (def.id === 'gloop') {
      // 0 idle-walk, 1 hop, 2 spiral spray, 3 summon
      if (m.state === 0) {
        this.move(m, Math.cos(ang) * 60 * dt, Math.sin(ang) * 60 * dt);
        if (m.stateT <= 0) { next([1, 1, 2, 3]); m.stateT = 99; m.tx = p.x; m.ty = p.y; }
      } else if (m.state === 1) {
        const T = 1.0;
        const k = Math.min(1, m.t / T);
        m.hopZ = Math.sin(k * Math.PI) * 120;
        this.move(m, (m.tx - m.x) * dt * 2.2, (m.ty - m.y) * dt * 2.2);
        if (k >= 1) {
          m.hopZ = 0;
          play('boom'); this.shake = 12;
          ring(m.phase2 ? 20 : 14, 190, 'goo', '#9cff5a');
          this.ring(m.x, m.y, '#9cff5a', 140);
          if (Math.hypot(p.x - m.x, p.y - m.y) < m.r + 50) this.hurtPlayer(m.dmg * 1.3, m.x, m.y);
          m.shootT++;
          if (m.shootT >= (m.phase2 ? 3 : 2)) { m.state = 0; m.stateT = 1.2; } else { m.t = 0; m.tx = p.x; m.ty = p.y; }
        }
      } else if (m.state === 2) {
        m.shootT -= dt;
        if (m.shootT <= 0) { m.shootT = 0.09; for (let a = 0; a < (m.phase2 ? 3 : 2); a++) this.shoot(m.x, m.y, m.t * 2.6 + (a * TAU) / (m.phase2 ? 3 : 2), 170, bulletDmg, 'goo', '#9cff5a', 0, 5, 9, true); }
        if (m.t > 3) { m.state = 0; m.stateT = 1.2; }
      } else {
        if (m.t > 0.4 && m.shootT === 0) {
          m.shootT = 1;
          play('boss');
          for (let i = 0; i < (m.phase2 ? 6 : 4); i++) this.spawn(pick(['slime', 'minislime', 'slime']), m.x + rnd(-80, 80), m.y + rnd(-60, 60), m.room);
        }
        if (m.t > 1.4) { m.state = 0; m.stateT = 1.5; }
      }
    } else if (def.id === 'rattle') {
      // 0 walk, 1 bone spiral, 2 charge, 3 bone rain, 4 summon
      if (m.state === 0) {
        this.move(m, Math.cos(ang) * 70 * dt, Math.sin(ang) * 70 * dt);
        if (m.stateT <= 0) { next([1, 2, 2, 3, 4]); m.stateT = 99; }
      } else if (m.state === 1) {
        m.shootT -= dt;
        const arms = m.phase2 ? 6 : 4;
        if (m.shootT <= 0) { m.shootT = 0.12; for (let a = 0; a < arms; a++) this.shoot(m.x, m.y, m.t * 1.4 + (a * TAU) / arms, 200, bulletDmg, 'bone', '#f4f0e0', 0, 5, 7, true); if (m.phase2) for (let a = 0; a < arms; a++) this.shoot(m.x, m.y, -m.t * 1.4 + (a * TAU) / arms, 150, bulletDmg, 'bone', '#d8c8a8', 0, 5, 7, true); }
        if (m.t > 3.2) { m.state = 0; m.stateT = 1; }
      } else if (m.state === 2) {
        // wind up (aim line), then dash
        if (m.t < 0.8) { m.tx = ang; }
        else if (m.t < 1.5) {
          if (m.shootT === 0) { m.shootT = 1; play('roar'); }
          this.move(m, Math.cos(m.tx) * 620 * dt, Math.sin(m.tx) * 620 * dt);
          this.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0, max: 0.4, size: 30, color: 'smoke', grav: 0, kind: 'smoke' });
        } else {
          play('boom'); this.shake = 10; ring(m.phase2 ? 16 : 10, 170, 'bone', '#f4f0e0');
          m.state = 0; m.stateT = 1.1;
        }
      } else if (m.state === 3) {
        if (m.shootT === 0) {
          m.shootT = 1;
          for (let i = 0; i < (m.phase2 ? 14 : 9); i++) this.teles.push({ x: p.x + rnd(-200, 200), y: p.y + rnd(-160, 160), r: 42, t: -i * 0.12, max: 0.9, dmg: m.dmg, kind: 'bone', byPlayer: false });
          this.teles.push({ x: p.x, y: p.y, r: 42, t: 0, max: 0.9, dmg: m.dmg, kind: 'bone', byPlayer: false });
        }
        if (m.t > 2.4) { m.state = 0; m.stateT = 0.8; }
      } else {
        if (m.t > 0.4 && m.shootT === 0) {
          m.shootT = 1; play('boss');
          for (let i = 0; i < (m.phase2 ? 4 : 3); i++) this.spawn(pick(['archer', 'boneknight', 'archer']), m.x + rnd(-120, 120), m.y + rnd(-60, 80), m.room);
        }
        if (m.t > 1.2) { m.state = 0; m.stateT = 1.5; }
      }
    } else {
      // Infernox: 0 fly, 1 fire breath, 2 meteor storm, 3 fire rings, 4 summon imps
      const ox = m.room ? (m.room.x + m.room.w / 2) * TILE : m.x;
      const oy = m.room ? (m.room.y + m.room.h / 2) * TILE - 60 : m.y;
      if (m.state === 0) {
        const tx = ox + Math.cos(this.clock * 0.7) * 220, ty = oy + Math.sin(this.clock * 1.1) * 110;
        this.move(m, (tx - m.x) * dt * 1.6, (ty - m.y) * dt * 1.6, true);
        m.shootT -= dt;
        if (m.shootT <= 0) { m.shootT = 0.7; for (let i = -1; i <= 1; i++) this.shoot(m.x, m.y, ang + i * 0.25, 230, bulletDmg, 'fire', '#ffb43a', 0, 5, 9, true); }
        if (m.stateT <= 0) { next([1, 1, 2, 3, 4]); m.stateT = 99; }
      } else if (m.state === 1) {
        if (m.t < 0.6) m.tx = ang; // aim
        else {
          m.tx += clamp(angDiff(ang, m.tx) * Math.sign(Math.sin(ang - m.tx)), -1, 1) * dt * 0.9;
          m.shootT -= dt;
          if (m.shootT <= 0) { m.shootT = 0.035; this.shoot(m.x, m.y, m.tx + rnd(-0.22, 0.22), rnd(260, 340), bulletDmg * 0.55, 'fire', pick(['#ffb43a', '#ff6a2a', '#ffe066']), 0, 1.6, rnd(7, 11), true); }
          if (Math.floor(m.t * 8) !== Math.floor((m.t - dt) * 8)) play('boom');
        }
        if (m.t > 2.6) { m.state = 0; m.stateT = 1.2; }
      } else if (m.state === 2) {
        if (m.shootT === 0) {
          m.shootT = 1; play('roar');
          const n = m.phase2 ? 16 : 10;
          for (let i = 0; i < n; i++) this.teles.push({ x: p.x + rnd(-230, 230), y: p.y + rnd(-180, 180), r: rnd(45, 70), t: -i * 0.14, max: 1.0, dmg: m.dmg * 1.1, kind: 'meteor', byPlayer: false });
          this.teles.push({ x: p.x, y: p.y, r: 60, t: 0, max: 1.0, dmg: m.dmg * 1.1, kind: 'meteor', byPlayer: false });
        }
        if (m.t > 2.8) { m.state = 0; m.stateT = 1; }
      } else if (m.state === 3) {
        m.shootT -= dt;
        if (m.shootT <= 0) { m.shootT = m.phase2 ? 0.55 : 0.8; const gap = Math.random() * TAU; const n = 30; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; if (angDiff(a, gap) < 0.45) continue; this.shoot(m.x, m.y, a, 170, bulletDmg, 'fire', '#ff6a2a', 0, 5, 9, true); } play('special'); }
        if (m.t > 3) { m.state = 0; m.stateT = 1.1; }
      } else {
        if (m.t > 0.4 && m.shootT === 0) {
          m.shootT = 1; play('boss');
          for (let i = 0; i < (m.phase2 ? 5 : 3); i++) this.spawn(pick(['imp', 'magma']), m.x + rnd(-150, 150), m.y + rnd(40, 140), m.room);
        }
        if (m.t > 1.2) { m.state = 0; m.stateT = 1.4; }
      }
    }
    // touching the boss hurts
    if ((m.hopZ ?? 0) < 20 && Math.hypot(p.x - m.x, p.y - m.y) < m.r + p.r) this.hurtPlayer(m.dmg, m.x, m.y);
  }

  // ---------------------------------------------------------------- monsters
  updateFlow(dt: number) {
    this.flowT -= dt;
    if (this.flowT > 0 && this.flow) return;
    this.flowT = 0.25;
    this.flow = bfs(this.d, Math.floor(this.p.x / TILE), Math.floor(this.p.y / TILE), 40);
  }

  /** The direction a monster should walk to reach the hero around walls. */
  pathDir(m: Monster): { x: number; y: number } {
    const p = this.p;
    if (lineClear(this.d, m.x, m.y, p.x, p.y)) { const a = Math.atan2(p.y - m.y, p.x - m.x); return { x: Math.cos(a), y: Math.sin(a) }; }
    const f = this.flow, d = this.d;
    if (!f) return { x: 0, y: 0 };
    const tx = Math.floor(m.x / TILE), ty = Math.floor(m.y / TILE);
    let best = f[ty * d.w + tx], bx = 0, by = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (isWall(d, nx, ny) || (dx && dy && (isWall(d, tx + dx, ty) || isWall(d, tx, ty + dy)))) continue;
      const v = f[ny * d.w + nx];
      if (v < best) { best = v; bx = dx; by = dy; }
    }
    if (!bx && !by) return { x: 0, y: 0 };
    const goalX = (tx + bx + 0.5) * TILE, goalY = (ty + by + 0.5) * TILE;
    const l = Math.hypot(goalX - m.x, goalY - m.y) || 1;
    return { x: (goalX - m.x) / l, y: (goalY - m.y) / l };
  }

  updateMonsters(dt: number) {
    const p = this.p;
    for (const m of this.monsters) {
      if (m.dead) continue;
      if (m.spawnT > 0) { m.spawnT -= dt; continue; }
      m.flash -= dt; m.contactCd -= dt; m.orbitCd -= dt;
      if (m.burnT > 0) {
        m.burnT -= dt; m.burnTick -= dt;
        if (Math.random() < 0.3) this.parts.push({ x: m.x + rnd(-m.r, m.r), y: m.y + rnd(-m.r, m.r), vx: 0, vy: -50, life: 0, max: 0.4, size: 4, color: pick(['#ff6a2a', '#ffb43a']), grav: 0, kind: 'square' });
        if (m.burnTick <= 0) { m.burnTick = 0.5; this.hurt(m, this.stats.damage * 0.35, 0, 0, true); if (m.dead) continue; }
      }
      const slow = (m.slowT > 0 ? 0.45 : 1) * (modOn('sleepy') ? 0.5 : 1);
      m.slowT -= dt;
      // knockback
      if (m.kx || m.ky) {
        this.move(m, m.kx * dt, m.ky * dt, m.def.ai === 'phaser');
        m.kx *= Math.pow(0.0008, dt); m.ky *= Math.pow(0.0008, dt);
        if (Math.abs(m.kx) < 5) m.kx = 0;
        if (Math.abs(m.ky) < 5) m.ky = 0;
      }
      if (m.boss) { this.updateBoss(m, dt * slow); continue; }
      m.t += dt;
      const dx = p.x - m.x, dy = p.y - m.y, dist = Math.hypot(dx, dy);
      if (m.twist === 'spitter' && dist < 420 && (m.tw = (m.tw ?? 1.5) - dt * slow) <= 0) {
        m.tw = 2.4;
        this.shoot(m.x, m.y, Math.atan2(dy, dx), 190, m.dmg * 0.7, 'goo', TWISTS.spitter, 0, 3, 6, true);
      }
      const sp = m.speed * slow;
      const ai = m.def.ai;
      const see = dist < 520 && lineClear(this.d, m.x, m.y, p.x, p.y);
      if (ai === 'chase' || ai === 'splitter' || ai === 'mimic') {
        const dir = this.pathDir(m);
        const wob = ai === 'splitter' ? 0.6 + Math.abs(Math.sin(m.t * 5)) * 0.8 : 1;
        this.move(m, dir.x * sp * wob * dt, dir.y * sp * wob * dt);
      } else if (ai === 'erratic') {
        m.stateT -= dt;
        if (m.stateT <= 0) { m.stateT = rnd(0.3, 0.8); const a = Math.atan2(dy, dx) + rnd(-1.3, 1.3); m.tx = Math.cos(a); m.ty = Math.sin(a); }
        this.move(m, m.tx * sp * dt, m.ty * sp * dt);
      } else if (ai === 'phaser') {
        const a = Math.atan2(dy, dx) + Math.sin(m.t * 2) * 0.5;
        this.move(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt, true);
      } else if (ai === 'ranged') {
        const want = 210;
        let mvx = 0, mvy = 0;
        if (!see || dist > want + 60) { const dir = this.pathDir(m); mvx = dir.x; mvy = dir.y; }
        else if (dist < want - 50) { mvx = -dx / dist; mvy = -dy / dist; }
        else { mvx = -dy / dist * Math.sin(m.t); mvy = dx / dist * Math.sin(m.t); }
        this.move(m, mvx * sp * dt, mvy * sp * dt);
      } else if (ai === 'charger' || ai === 'tank') {
        // 0 walk, 1 wind up, 2 charge / slam
        if (m.state === 0) {
          const dir = this.pathDir(m);
          this.move(m, dir.x * sp * dt, dir.y * sp * dt);
          m.stateT -= dt;
          if (m.stateT <= 0 && see && dist < (ai === 'tank' ? 110 : 280)) { m.state = 1; m.stateT = ai === 'tank' ? 0.8 : 0.6; m.tx = Math.atan2(dy, dx); if (ai === 'tank') this.teles.push({ x: m.x, y: m.y, r: 95, t: 0, max: 0.8, dmg: m.dmg, kind: 'slam', byPlayer: false }); }
        } else if (m.state === 1) {
          m.stateT -= dt;
          if (m.stateT <= 0) { m.state = 2; m.stateT = ai === 'tank' ? 0.3 : 0.45; }
        } else {
          m.stateT -= dt;
          if (ai === 'charger') this.move(m, Math.cos(m.tx) * 480 * dt, Math.sin(m.tx) * 480 * dt);
          if (m.stateT <= 0) { m.state = 0; m.stateT = rnd(1.5, 2.5); }
        }
      }
      // shooting
      if (m.def.shootCd && see && dist < 480) {
        m.shootT -= dt;
        if (m.shootT <= 0) {
          m.shootT = m.def.shootCd * rnd(0.8, 1.2) * (m.elite ? 0.7 : 1);
          const a = Math.atan2(dy, dx);
          const kind: Bullet['kind'] = m.def.id === 'shroom' ? 'spore' : m.def.id === 'imp' ? 'fire' : 'bone';
          if (m.def.id === 'shroom') for (let i = 0; i < 6; i++) this.shoot(m.x, m.y, a + (i * TAU) / 6, m.def.bulletSpeed!, m.dmg, kind, m.def.bulletColor!, 0, 4, 7, true);
          else {
            const n = m.elite ? 3 : 1;
            for (let i = 0; i < n; i++) this.shoot(m.x, m.y, a + (i - (n - 1) / 2) * 0.25, m.def.bulletSpeed!, m.dmg, kind, m.def.bulletColor!, 0, 4, 6, true);
          }
        }
      }
      // touching the hero
      if (dist < m.r + p.r && m.def.ai !== 'turret') {
        this.hurtPlayer(m.dmg, m.x, m.y);
        if (this.stats.thorns && m.contactCd <= 0) { m.contactCd = 0.5; this.hurt(m, this.stats.thorns, -dx / dist, -dy / dist, true); }
      }
    }
    // monsters push each other apart so they don't stack in one blob
    const ms = this.monsters;
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i];
      if (a.dead || a.boss) continue;
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j];
        if (b.dead || b.boss) continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const dd = Math.hypot(dx, dy);
        if (dd < min && dd > 0.01) {
          const push = (min - dd) * 0.5;
          const nx = dx / dd, ny = dy / dd;
          this.move(a, -nx * push, -ny * push, a.def.ai === 'phaser');
          this.move(b, nx * push, ny * push, b.def.ai === 'phaser');
        }
      }
    }
    this.monsters = this.monsters.filter((m) => !m.dead);
    // spikes
    for (const s of this.spikes) {
      const up = (this.clock + s.phase) % 3 < 0.9;
      if (!up) continue;
      const x = (s.tx + 0.5) * TILE, y = (s.ty + 0.5) * TILE;
      if (Math.abs(p.x - x) < TILE * 0.5 && Math.abs(p.y - y) < TILE * 0.5 && p.dashT <= 0) this.hurtPlayer(9 * this.dmgScale(), x, y);
    }
  }

  hurtPlayer(dmg: number, fx: number, fy: number) {
    const p = this.p;
    if (p.iframes > 0 || this.over || modOn('god')) return;
    if (perk('bubble') && this.bubbleT <= 0) {
      this.bubbleT = 12;
      p.iframes = 0.8;
      this.ring(p.x, p.y, '#7ae8ff', 120);
      this.text(p.x, p.y - 26, 'BUBBLE!', '#7ae8ff', true);
      return;
    }
    if (perk('thorns')) {
      const m = this.nearestMonster(fx, fy, 60, false);
      if (m) this.hurt(m, dmg * 6 * perk('thorns'), 0, 0, true);
    }
    const amount = Math.max(1, Math.round(dmg - this.stats.armor));
    p.hp -= amount;
    p.iframes = 0.8;
    p.hurtFlash = 0.3;
    const a = Math.atan2(p.y - fy, p.x - fx);
    this.move(p, Math.cos(a) * 18, Math.sin(a) * 18);
    this.shake = Math.max(this.shake, 9);
    this.hitStop = 0.06;
    play('hurt');
    this.text(p.x, p.y - 24, `-${amount}`, '#ff4a4a', true);
    this.burst(p.x, p.y, 12, '#ff4a4a', 180);
    if (p.hp <= 0) {
      if (this.stats.revive > 0) {
        this.stats.revive--;
        p.hp = this.stats.maxHp;
        p.iframes = 2.5;
        play('level');
        this.ev.toast('The Phoenix Feather brings you back!');
        this.ring(p.x, p.y, '#ffb43a', 300);
        this.teles.push({ x: p.x, y: p.y, r: 220, t: 0.6, max: 0.6, dmg: this.stats.damage * 5, kind: 'boom', byPlayer: true });
        return;
      }
      p.hp = 0;
      this.over = true;
      this.slowMo = 0;
      play('lose');
      this.burst(p.x, p.y, 60, this.hero.colors.body, 300);
      setTimeout(() => this.ev.died(), 1200);
    }
  }

  // ---------------------------------------------------------------- bullets & effects
  updateBullets(dt: number) {
    const p = this.p;
    for (const b of this.bullets) {
      b.life -= dt;
      if (b.homing && !b.enemy) {
        const m = this.nearestMonster(b.x, b.y, 260, false);
        if (m) {
          const want = Math.atan2(m.y - b.y, m.x - b.x), cur = Math.atan2(b.vy, b.vx);
          const sp = Math.hypot(b.vx, b.vy);
          let diff = want - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          const na = cur + clamp(diff, -b.homing * dt, b.homing * dt);
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (isWall(this.d, Math.floor(b.x / TILE), Math.floor(b.y / TILE)) && b.kind !== 'wave') {
        b.life = 0;
        this.burst(b.x - b.vx * dt, b.y - b.vy * dt, 4, b.color, 90);
        continue;
      }
      if (b.kind === 'fire' || b.kind === 'bolt' || b.kind === 'pet') if (Math.random() < 0.5) this.parts.push({ x: b.x, y: b.y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0, max: 0.25, size: b.r * 0.8, color: b.color, grav: 0, kind: 'glow' });
      if (b.enemy) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r - 3) { this.hurtPlayer(b.dmg, b.x, b.y); b.life = 0; }
        continue;
      }
      for (const m of this.monsters) {
        if (m.dead || m.spawnT > 0 || b.hit.has(m) || (m.hopZ ?? 0) > 40) continue;
        if (Math.hypot(m.x - b.x, m.y - b.y) < m.r + b.r) {
          b.hit.add(m);
          const sp = Math.hypot(b.vx, b.vy) || 1;
          this.hurt(m, b.dmg, b.vx / sp, b.vy / sp, b.kind === 'pet');
          if (b.burn) m.burnT = 3;
          if (b.kind === 'bolt') this.splash(b.x, b.y, 34, b.dmg * 0.4, m);
          if (b.pierce-- <= 0) { b.life = 0; break; }
        }
      }
      if (b.life > 0) this.hitPots(b.x, b.y, b.r);
    }
    this.bullets = this.bullets.filter((b) => b.life > 0);
  }

  splash(x: number, y: number, r: number, dmg: number, skip?: Monster) {
    for (const m of this.monsters) if (m !== skip && !m.dead && Math.hypot(m.x - x, m.y - y) < r + m.r) this.hurt(m, dmg, 0, 0, true);
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.25, size: r * 2, color: this.hero.colors.accent, grav: 0, kind: 'ring' });
  }

  updateTeles(dt: number) {
    const p = this.p;
    for (const t of this.teles) {
      t.t += dt;
      if (t.t >= t.max) {
        // BOOM
        if (t.kind === 'meteor' || t.kind === 'boom') { play('boom'); this.shake = Math.max(this.shake, t.byPlayer ? 10 : 7); }
        else play('hit');
        const col = t.kind === 'bone' ? '#f4f0e0' : t.kind === 'slam' ? '#c9a07a' : '#ff8a2a';
        this.burst(t.x, t.y, t.kind === 'meteor' ? 40 : 20, col, t.r * 3);
        this.parts.push({ x: t.x, y: t.y, vx: 0, vy: 0, life: 0, max: 0.4, size: t.r * 2.2, color: col, grav: 0, kind: 'ring' });
        this.parts.push({ x: t.x, y: t.y, vx: 0, vy: 0, life: 0, max: 0.35, size: t.r * 1.2, color: '#fff3c0', grav: 0, kind: 'glow' });
        for (let i = 0; i < 8; i++) this.parts.push({ x: t.x + rnd(-t.r, t.r) * 0.6, y: t.y + rnd(-t.r, t.r) * 0.6, vx: rnd(-30, 30), vy: rnd(-60, -20), life: 0, max: rnd(0.6, 1.1), size: rnd(10, 22), color: 'smoke', grav: 0, kind: 'smoke' });
        if (t.byPlayer) {
          if (t.dmg > 0) for (const m of this.monsters) {
            const dd = Math.hypot(m.x - t.x, m.y - t.y);
            if (dd < t.r + m.r) { this.hurt(m, t.dmg, (m.x - t.x) / (dd || 1), (m.y - t.y) / (dd || 1), true); if (t.burn) m.burnT = 3; }
          }
          this.hitPots(t.x, t.y, t.r);
        } else if (Math.hypot(p.x - t.x, p.y - t.y) < t.r + p.r * 0.5) this.hurtPlayer(t.dmg, t.x, t.y);
      }
    }
    this.teles = this.teles.filter((t) => t.t < t.max);
  }

  updateOrbitAndPets(dt: number) {
    const p = this.p, s = this.stats;
    this.orbitA += dt * 3.4;
    if (s.orbit > 0) {
      const R = 62 * s.size;
      for (let i = 0; i < s.orbit; i++) {
        const a = this.orbitA + (i * TAU) / s.orbit;
        const bx = p.x + Math.cos(a) * R, by = p.y + Math.sin(a) * R;
        for (const m of this.monsters) if (m.orbitCd <= 0 && m.spawnT <= 0 && Math.hypot(m.x - bx, m.y - by) < m.r + 13) { m.orbitCd = 0.35; this.hurt(m, s.damage * 0.6, Math.cos(a + 1.5), Math.sin(a + 1.5), true); }
        for (const b of this.bullets) if (b.enemy && Math.hypot(b.x - bx, b.y - by) < 14) { b.life = 0; this.burst(b.x, b.y, 4, '#9ff4ff', 80); }
      }
    }
    this.pets.forEach((pet, i) => {
      pet.t += dt;
      const a = this.clock * 1.3 + (i * TAU) / Math.max(1, this.pets.length);
      const gx = p.x + Math.cos(a) * 44, gy = p.y - 30 + Math.sin(a) * 16;
      pet.x += (gx - pet.x) * Math.min(1, dt * 5);
      pet.y += (gy - pet.y) * Math.min(1, dt * 5);
      pet.cd -= dt;
      if (pet.cd <= 0) {
        const m = this.nearestMonster(pet.x, pet.y, 340);
        if (m) {
          pet.cd = 0.9;
          const b = this.shoot(pet.x, pet.y, Math.atan2(m.y - pet.y, m.x - pet.x), 420, s.damage * 0.7, 'pet', '#ff8a2a', 0, 1.2, 7);
          b.burn = Math.random() < 0.3;
        }
      }
    });
  }

  updatePickups(dt: number) {
    const p = this.p, s = this.stats;
    for (const k of this.pickups) {
      k.t += dt;
      const dx = p.x - k.x, dy = p.y - k.y, dd = Math.hypot(dx, dy);
      if (k.pulled || (dd < (modOn('magnet') ? 9999 : s.magnet) && k.t > 0.35 && (k.kind !== 'heart' || p.hp < s.maxHp))) {
        k.pulled = true;
        const sp = 300 + k.t * 300;
        k.vx = (dx / dd) * sp; k.vy = (dy / dd) * sp;
      } else { k.vx *= Math.pow(0.02, dt); k.vy *= Math.pow(0.02, dt); }
      this.move({ x: k.x, y: k.y, r: 2 } as { x: number; y: number; r: number }, 0, 0);
      k.x += k.vx * dt; k.y += k.vy * dt;
      if (dd < p.r + 8 && k.t > 0.2) {
        if (k.kind === 'heart' && p.hp >= s.maxHp && !k.pulled) continue;
        k.t = -999;
        if (k.kind === 'coin') { p.gold += k.value; this.goldTotal += k.value; play('coin'); }
        else if (k.kind === 'xp') { this.gainXp(k.value); play('pickup'); }
        else if (k.kind === 'heart') { this.heal(k.value); play('heal'); }
        else { if (p.potions < 3) { p.potions++; this.text(p.x, p.y - 26, 'Potion!', '#ff6ad5'); } else { this.heal(20); } play('pickup'); }
      }
    }
    this.pickups = this.pickups.filter((k) => k.t > -999 + 1);
  }

  gainXp(v: number) {
    const p = this.p;
    p.xp += v * (modOn('smart') ? 3 : 1);
    while (p.xp >= XP_FOR_LEVEL(p.level)) {
      p.xp -= XP_FOR_LEVEL(p.level);
      p.level++;
      this.pendingLevels++;
      this.ring(p.x, p.y, '#7ae8ff', 120);
      this.text(p.x, p.y - 40, 'LEVEL UP!', '#7ae8ff', true);
    }
  }

  updateWorld(dt: number, inp: Input) {
    const p = this.p;
    this.prompt = '';
    // chests
    for (const c of this.chests) {
      if (c.open) { c.t += dt; continue; }
      if (Math.hypot(c.x - p.x, c.y - p.y) < 30) {
        c.open = true;
        play('chest');
        this.shake = 4;
        this.burst(c.x, c.y, 30, c.big ? '#ffb43a' : '#ffe066', 220);
        for (let i = 0; i < (c.big ? 0 : ri(3, 6)); i++) this.drop(c.x, c.y, 'coin', ri(1, 3));
        this.paused = true;
        this.ev.chest(this.rollUpgrades(3, c.big ? 'epic' : 'rare'), c.big);
        return;
      }
    }
    // fountain
    for (const f of this.fountains) {
      if (!f.used && Math.hypot(f.x - p.x, f.y - p.y) < 34) {
        f.used = true;
        this.heal(this.stats.maxHp);
        play('heal');
        this.ev.toast('The magic fountain heals you!');
        this.ring(f.x, f.y, '#7ae8ff', 120);
      }
    }
    // shop
    for (const it of this.shop) {
      if (it.sold || Math.hypot(it.x - p.x, it.y - p.y) > 26) continue;
      const name = it.potion ? 'Health Potion' : it.up!.name;
      if (p.gold < it.price) { this.prompt = `${name}: ${it.price} gold (you need more gold)`; continue; }
      this.prompt = `Buy ${name} for ${it.price} gold?  [E]`;
      if (inp.use) {
        p.gold -= it.price;
        it.sold = true;
        play('chest');
        if (it.potion) { if (p.potions < 3) p.potions++; else this.heal(40); }
        else this.take(it.up!);
        this.ev.toast(`Bought ${name}!`);
      }
    }
    // stairs
    const st = this.d.stairs;
    if (this.stairsOpen && Math.hypot(st.x - p.x, st.y - p.y) < 26 && !this.lockedRoom) {
      this.prompt = `Go down to floor ${this.floor + 1}?  [E]`;
      if (inp.use) {
        play('stairs');
        this.startFloor(this.floor + 1);
      }
    }
  }

  // ---------------------------------------------------------------- particles
  burst(x: number, y: number, n: number, color: string, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, sp = rnd(0.2, 1) * speed;
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: rnd(0.3, 0.7), size: rnd(2, 5), color, grav: 0, kind: Math.random() < 0.5 ? 'spark' : 'square' });
    }
  }
  ring(x: number, y: number, color: string, size: number) {
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.5, size, color, grav: 0, kind: 'ring' });
  }
  text(x: number, y: number, text: string, color: string, big = false) {
    this.parts.push({ x, y, vx: rnd(-20, 20), vy: -70, life: 0, max: big ? 1 : 0.7, size: 0, color, grav: 120, kind: 'text', text, big });
  }
  updateParticles(dt: number) {
    for (const q of this.parts) {
      q.life += dt;
      q.vy += q.grav * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.kind === 'spark' || q.kind === 'square') { q.vx *= Math.pow(0.05, dt); q.vy *= Math.pow(0.05, dt); }
    }
    this.parts = this.parts.filter((q) => q.life < q.max);
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  }

  // ================================================================ drawing
  zoomFor(W: number, H: number) { return Math.max(0.5, Math.min(W / (TILE * 22), H / (TILE * 14))); }
  screenToWorld(sx: number, sy: number, W: number, H: number) {
    const z = this.zoomFor(W, H);
    return { x: this.cam.x + (sx - W / 2) / z, y: this.cam.y + (sy - H / 2) / z };
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number, dark: HTMLCanvasElement) {
    const d = this.d, th = this.theme;
    const zoom = this.zoomFor(W, H);
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    const camX = this.cam.x - W / 2 / zoom + sx / zoom, camY = this.cam.y - H / 2 / zoom + sy / zoom;
    const viewW = W / zoom, viewH = H / zoom;
    ctx.fillStyle = '#07060a';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    const x0 = Math.max(0, Math.floor(camX / TILE) - 1), x1 = Math.min(d.w - 1, Math.ceil((camX + viewW) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(camY / TILE) - 1), y1 = Math.min(d.h - 1, Math.ceil((camY + viewH) / TILE) + 2);
    // floor
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const t = d.tiles[y * d.w + x];
        if (t === WALL) continue;
        const hv = hash(x, y);
        ctx.fillStyle = (x + y) % 2 ? th.floor : th.floor2;
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        ctx.fillStyle = 'rgba(0,0,0,.12)';
        ctx.fillRect(x * TILE, y * TILE + TILE - 2, TILE, 2);
        ctx.fillRect(x * TILE + TILE - 2, y * TILE, 2, TILE);
        if (hv < 0.18) { ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(x * TILE + 4, y * TILE + 5, 12, 8); }
        else if (hv > 0.9) { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x * TILE + 6, y * TILE + 8); ctx.lineTo(x * TILE + 16, y * TILE + 16); ctx.lineTo(x * TILE + 14, y * TILE + 26); ctx.stroke(); }
        // shadow under the wall above
        if (isWall(d, x, y - 1)) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x * TILE, y * TILE, TILE, 10); }
      }
    for (const dc of this.decos) if (this.onScreen(dc.x, dc.y, camX, camY, viewW, viewH)) this.drawDeco(ctx, dc);
    // spikes
    for (const s of this.spikes) {
      const x = s.tx * TILE, y = s.ty * TILE;
      const ph = (this.clock + s.phase) % 3;
      const up = ph < 0.9, warn = ph > 2.5;
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const cx = x + 7 + i * 9, cy = y + 7 + j * 9;
        if (up) { ctx.fillStyle = '#d8dde6'; ctx.beginPath(); ctx.moveTo(cx - 3, cy + 3); ctx.lineTo(cx, cy - 6); ctx.lineTo(cx + 3, cy + 3); ctx.fill(); }
        else { ctx.fillStyle = warn ? '#a33' : '#222'; ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3); }
      }
    }
    // stairs
    const st = this.d.stairs;
    this.drawStairs(ctx, st.x, st.y);
    // shop, fountain
    for (const f of this.fountains) this.drawFountain(ctx, f);
    if (this.shop.length) this.drawShop(ctx);
    // telegraphs on the floor
    for (const t of this.teles) this.drawTele(ctx, t);

    // walls and things, row by row so walls hide things behind them
    const rows: (() => void)[][] = [];
    const add = (y: number, fn: () => void) => { const r = clamp(Math.floor((y + 15) / TILE), y0, y1) - y0; (rows[r] ??= []).push(fn); };
    for (const pot of this.pots) add(pot.y, () => this.drawPot(ctx, pot));
    for (const c of this.chests) add(c.y, () => this.drawChest(ctx, c));
    for (const k of this.pickups) add(k.y, () => this.drawPickup(ctx, k));
    for (const m of this.monsters) add(m.y + (m.boss ? 0 : 0), () => this.drawMonster(ctx, m));
    if (!this.over) add(this.p.y, () => this.drawHero(ctx, this.p.x, this.p.y, this.p.face, gait(this.p, this.p.x, this.p.y, this.clock, 35), this.p.iframes > 0 && this.p.dashT <= 0 ? this.clock : -1, this.p.whirlT > 0));
    for (const o of this.friends) add(o.view.y, () => drawHeroSprite(ctx, o.view.hero, o.view.x, o.view.y, o.view.face, gait(`dv-friend-${o.id}`, o.view.x, o.view.y, this.clock, 35), false, 0));
    for (const pet of this.pets) add(pet.y + 40, () => this.drawPet(ctx, pet));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = d.tiles[y * d.w + x];
        if (t === WALL) this.drawWall(ctx, x, y);
        else if (t === BARS) this.drawBars(ctx, x, y);
      }
      for (const fn of rows[y - y0] ?? []) fn();
    }
    for (const t of this.torches) if (this.onScreen(t.x, t.y, camX, camY, viewW, viewH)) this.drawTorch(ctx, t);

    // orbiting blades
    if (this.stats.orbit && !this.over) {
      const R = 62 * this.stats.size;
      for (let i = 0; i < this.stats.orbit; i++) {
        const a = this.orbitA + (i * TAU) / this.stats.orbit;
        ctx.save();
        ctx.translate(this.p.x + Math.cos(a) * R, this.p.y + Math.sin(a) * R);
        ctx.rotate(a * 3);
        ctx.fillStyle = '#bff8ff';
        ctx.shadowColor = '#7ae8ff'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(5, 0); ctx.lineTo(0, 14); ctx.lineTo(-5, 0); ctx.fill();
        ctx.restore();
      }
    }
    // slashes
    for (const s of this.slashes) {
      const k = s.t / s.max;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.a);
      const g = ctx.createRadialGradient(0, 0, s.range * 0.3, 0, 0, s.range);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.75, 'rgba(255,240,190,.55)');
      g.addColorStop(1, 'rgba(255,255,255,.95)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, s.range * (0.85 + k * 0.2), -s.arc / 2, s.arc / 2);
      ctx.arc(0, 0, s.range * 0.35, s.arc / 2, -s.arc / 2, true);
      ctx.fill();
      ctx.restore();
    }
    // bullets
    for (const b of this.bullets) this.drawBullet(ctx, b);
    // lightning
    for (const bo of this.bolts) {
      ctx.globalAlpha = 1 - bo.t / 0.22;
      ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 3; ctx.shadowColor = '#7ae8ff'; ctx.shadowBlur = 14;
      ctx.beginPath(); bo.pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    // particles
    for (const q of this.parts) this.drawPart(ctx, q);
    ctx.restore();

    this.drawLight(ctx, dark, W, H, zoom, camX, camY);
    // friends' names, over the darkness so you can find each other
    for (const o of this.friends) nameTag(ctx, o, (o.view.x - camX) * zoom, (o.view.y - 34 - camY) * zoom, Math.max(11, 13 * zoom));
    // floating text on top of the darkness
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    for (const q of this.parts) if (q.kind === 'text') {
      const a = 1 - q.life / q.max;
      ctx.globalAlpha = Math.min(1, a * 2);
      ctx.font = `900 ${q.big ? 20 : 14}px ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#000';
      ctx.strokeText(q.text!, q.x, q.y);
      ctx.fillStyle = q.color;
      ctx.fillText(q.text!, q.x, q.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // red flash when hurt
    if (this.p.hurtFlash > 0) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, `rgba(255,0,0,${this.p.hurtFlash * 1.6})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    // low health pulse
    if (this.p.hp < this.stats.maxHp * 0.3 && !this.over) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(160,0,0,0)');
      g.addColorStop(1, `rgba(160,0,0,${0.25 + Math.sin(this.clock * 6) * 0.12})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    this.drawMinimap(ctx, W, H);
  }

  onScreen(x: number, y: number, cx: number, cy: number, w: number, h: number) {
    return x > cx - 60 && y > cy - 60 && x < cx + w + 60 && y < cy + h + 80;
  }

  drawLight(ctx: CanvasRenderingContext2D, dark: HTMLCanvasElement, W: number, H: number, zoom: number, camX: number, camY: number) {
    const s = 0.5; // the darkness is drawn at half size, it's blurry anyway
    const dw = Math.ceil(W * s), dh = Math.ceil(H * s);
    if (dark.width !== dw || dark.height !== dh) { dark.width = dw; dark.height = dh; }
    const g = dark.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, dw, dh);
    g.fillStyle = `rgba(${this.theme.fog},0.92)`;
    g.fillRect(0, 0, dw, dh);
    g.globalCompositeOperation = 'destination-out';
    const k = zoom * s;
    const light = (x: number, y: number, r: number, a = 1) => {
      const px = (x - camX) * k, py = (y - camY) * k, pr = r * k;
      if (px < -pr || py < -pr || px > dw + pr || py > dh + pr) return;
      const gr = g.createRadialGradient(px, py, 0, px, py, pr);
      gr.addColorStop(0, `rgba(0,0,0,${a})`);
      gr.addColorStop(0.55, `rgba(0,0,0,${a * 0.7})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    };
    const flick = 1 + Math.sin(this.clock * 13) * 0.02 + Math.sin(this.clock * 7.3) * 0.03;
    light(this.p.x, this.p.y, 250 * flick);
    for (const t of this.torches) light(t.x, t.y, (120 + Math.sin(this.clock * 9 + t.seed) * 8), 0.8);
    for (const b of this.bullets) if (b.kind !== 'arrow' && b.kind !== 'bone') light(b.x, b.y, 48, 0.6);
    for (const t of this.teles) light(t.x, t.y, t.r * 1.2, 0.6 * (t.t / t.max));
    for (const q of this.parts) if (q.kind === 'glow' && q.size > 20) light(q.x, q.y, q.size * 2, 0.8);
    for (const m of this.monsters) if (m.boss || m.def.id === 'imp' || m.def.id === 'magma' || m.def.id === 'golem' || m.def.id === 'ghost') light(m.x, m.y, m.boss ? 260 : 70, 0.7);
    for (const c of this.chests) if (!c.open) light(c.x, c.y, 60, 0.5);
    for (const f of this.fountains) light(f.x, f.y, 120, 0.8);
    if (this.shop.length) light(this.shop[1]?.x ?? 0, (this.shop[1]?.y ?? 0) - 40, 220, 0.9);
    if (this.stairsOpen) light(this.d.stairs.x, this.d.stairs.y, 90, 0.7);
    ctx.drawImage(dark, 0, 0, W, H);
    // warm glow on top
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const px = (this.p.x - camX) * zoom, py = (this.p.y - camY) * zoom;
    const gr = ctx.createRadialGradient(px, py, 0, px, py, 240 * zoom);
    gr.addColorStop(0, `rgba(${this.theme.light},0.13)`);
    gr.addColorStop(1, `rgba(${this.theme.light},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  drawWall(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const d = this.d, th = this.theme;
    const below = !isWall(d, x, y + 1);
    const nearFloor = below || !isWall(d, x, y - 1) || !isWall(d, x - 1, y) || !isWall(d, x + 1, y) || !isWall(d, x - 1, y + 1) || !isWall(d, x + 1, y + 1) || !isWall(d, x - 1, y - 1) || !isWall(d, x + 1, y - 1);
    const X = x * TILE, Y = y * TILE;
    if (!nearFloor) { ctx.fillStyle = '#07060a'; ctx.fillRect(X, Y - 14, TILE, TILE); return; }
    // top face (raised 14px): dark stone with a bright rim next to the floor
    ctx.fillStyle = th.wallTop;
    ctx.fillRect(X, Y - 14, TILE, TILE);
    ctx.fillStyle = th.wallEdge;
    ctx.globalAlpha = 0.55;
    if (!isWall(d, x, y - 1)) ctx.fillRect(X, Y - 14, TILE, 3);
    if (!isWall(d, x - 1, y)) ctx.fillRect(X, Y - 14, 3, TILE);
    if (!isWall(d, x + 1, y)) ctx.fillRect(X + TILE - 3, Y - 14, 3, TILE);
    if (below) ctx.fillRect(X, Y + TILE - 17, TILE, 3);
    ctx.globalAlpha = 1;
    if (below) {
      // front face with bricks
      const hv = hash(x, y);
      ctx.fillStyle = th.wallFace;
      ctx.fillRect(X, Y + TILE - 14, TILE, 14);
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(X, Y + TILE - 7, TILE, 1.5);
      const o = hv > 0.5 ? 0 : 8;
      ctx.fillRect(X + o + 4, Y + TILE - 14, 1.5, 7);
      ctx.fillRect(X + o + 20, Y + TILE - 14, 1.5, 7);
      ctx.fillRect(X + 12 - o / 2, Y + TILE - 7, 1.5, 7);
      ctx.fillRect(X + 28 - o / 2, Y + TILE - 7, 1.5, 7);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(X, Y + TILE - 2, TILE, 2);
    }
  }

  drawBars(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const X = x * TILE, Y = y * TILE;
    const pulse = 0.6 + Math.sin(this.clock * 6 + x) * 0.25;
    ctx.fillStyle = `rgba(160,110,255,${pulse * 0.35})`;
    ctx.fillRect(X, Y - 10, TILE, TILE + 10);
    ctx.strokeStyle = `rgba(220,190,255,${pulse})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#b48aff'; ctx.shadowBlur = 10;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) { ctx.moveTo(X + 6 + i * 10, Y - 10); ctx.lineTo(X + 6 + i * 10, Y + TILE); }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  drawTorch(ctx: CanvasRenderingContext2D, t: Torch) {
    const f = Math.sin(this.clock * 14 + t.seed) * 2;
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(t.x - 2, t.y - 12, 4, 10);
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.ellipse(t.x, t.y - 17, 5, 8 + f, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.ellipse(t.x, t.y - 15, 2.5, 4 + f * 0.5, 0, 0, TAU); ctx.fill();
    if (Math.random() < 0.05) this.parts.push({ x: t.x, y: t.y - 22, vx: rnd(-10, 10), vy: rnd(-40, -20), life: 0, max: 0.8, size: 2, color: '#ffb43a', grav: 0, kind: 'square' });
  }

  drawDeco(ctx: CanvasRenderingContext2D, dc: Deco) {
    const { x, y, seed } = dc;
    ctx.save();
    ctx.translate(x, y);
    if (dc.kind === 'moss') { ctx.fillStyle = 'rgba(110,170,80,.35)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(Math.cos(seed * 9 + i) * 7, Math.sin(seed * 7 + i) * 5, 5, 0, TAU); ctx.fill(); } }
    else if (dc.kind === 'bones') { ctx.strokeStyle = '#d8d0b8'; ctx.lineWidth = 2.5; ctx.rotate(seed * 6); ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke(); ctx.fillStyle = '#d8d0b8'; for (const s of [-7, 7]) { ctx.beginPath(); ctx.arc(s, -1.5, 2, 0, TAU); ctx.arc(s, 1.5, 2, 0, TAU); ctx.fill(); } }
    else if (dc.kind === 'mushroom') { ctx.fillStyle = '#e8dcc0'; ctx.fillRect(-1.5, -3, 3, 6); ctx.fillStyle = seed > 0.5 ? '#c74a8a' : '#4ac7b0'; ctx.beginPath(); ctx.arc(0, -3, 5, Math.PI, 0); ctx.fill(); }
    else if (dc.kind === 'skull') { ctx.fillStyle = '#e0d8c4'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill(); ctx.fillRect(-3.5, 3, 7, 4); ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(-2.3, 0, 1.6, 0, TAU); ctx.arc(2.3, 0, 1.6, 0, TAU); ctx.fill(); }
    else if (dc.kind === 'candle') { ctx.fillStyle = '#e8e0c8'; ctx.fillRect(-2, -8, 4, 9); ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(0, -11, 2, 3.5 + Math.sin(this.clock * 12 + seed * 9), 0, 0, TAU); ctx.fill(); }
    else if (dc.kind === 'crack') { ctx.strokeStyle = `rgba(255,${90 + Math.sin(this.clock * 3 + seed * 9) * 40},20,.8)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(-2, 1); ctx.lineTo(4, -3); ctx.lineTo(11, 4); ctx.stroke(); }
    else if (dc.kind === 'ember') { ctx.fillStyle = `rgba(255,140,40,${0.4 + Math.sin(this.clock * 4 + seed * 20) * 0.3})`; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  drawStairs(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#0a0810';
    ctx.fillRect(-22, -22, 44, 44);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = `rgb(${90 - i * 16},${80 - i * 14},${100 - i * 16})`; ctx.fillRect(-20 + i * 2, -20 + i * 8, 40 - i * 4, 7); }
    if (this.stairsOpen) {
      const p = 0.5 + Math.sin(this.clock * 4) * 0.3;
      ctx.strokeStyle = `rgba(122,232,255,${p})`; ctx.lineWidth = 3;
      ctx.strokeRect(-23, -23, 46, 46);
      ctx.fillStyle = '#7ae8ff';
      ctx.font = '900 13px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▼', 0, -28 + Math.sin(this.clock * 5) * 3);
    } else { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-22, -22, 44, 44); }
    ctx.restore();
  }

  drawFountain(ctx: CanvasRenderingContext2D, f: Fountain) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.fillStyle = '#6a7080'; ctx.beginPath(); ctx.ellipse(0, 4, 30, 18, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = f.used ? '#2a3040' : '#3ab8ff'; ctx.beginPath(); ctx.ellipse(0, 2, 24, 13, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a90a0'; ctx.fillRect(-5, -22, 10, 24);
    if (!f.used) {
      ctx.fillStyle = 'rgba(180,240,255,.8)';
      for (let i = 0; i < 6; i++) { const a = this.clock * 3 + i; ctx.beginPath(); ctx.arc(Math.cos(a) * 12, -18 + ((this.clock * 30 + i * 9) % 22), 2, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  drawShop(ctx: CanvasRenderingContext2D) {
    const mid = this.shop[1] ?? this.shop[0];
    // the trader: Grizzle the goblin
    ctx.save();
    ctx.translate(mid.x, mid.y - 70);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, 14, 16, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6a3a8a'; ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(-10, -6); ctx.lineTo(10, -6); ctx.lineTo(14, 14); ctx.fill();
    ctx.fillStyle = '#8fb94a'; ctx.beginPath(); ctx.arc(0, -12, 10, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-9, -14); ctx.lineTo(-20, -20); ctx.lineTo(-8, -9); ctx.moveTo(9, -14); ctx.lineTo(20, -20); ctx.lineTo(8, -9); ctx.fill();
    ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(-3.5, -13, 2.4, 0, TAU); ctx.arc(3.5, -13, 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(-3.5, -13, 1, 0, TAU); ctx.arc(3.5, -13, 1, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -9, 4, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = '#ffe066'; ctx.font = '900 11px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText("GRIZZLE'S SHOP", 0, -32);
    ctx.restore();
    for (const it of this.shop) {
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.fillStyle = '#5a4a3a'; ctx.fillRect(-16, 2, 32, 14);
      ctx.fillStyle = '#7a6a5a'; ctx.fillRect(-18, -2, 36, 6);
      if (!it.sold) {
        const bob = Math.sin(this.clock * 3 + it.x) * 3;
        ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(it.potion ? '🧪' : it.up!.icon, 0, -10 + bob);
        ctx.font = '900 11px ui-rounded, system-ui, sans-serif';
        ctx.fillStyle = this.p.gold >= it.price ? '#ffe066' : '#ff7a7a';
        ctx.fillText(`${it.price}g`, 0, 30);
      } else { ctx.fillStyle = '#aaa'; ctx.font = '900 10px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('SOLD', 0, 30); }
      ctx.restore();
    }
  }

  drawTele(ctx: CanvasRenderingContext2D, t: Telegraph) {
    if (t.t < 0) return;
    const k = clamp(t.t / t.max, 0, 1);
    ctx.save();
    ctx.translate(t.x, t.y);
    const col = t.byPlayer ? '255,170,60' : t.kind === 'bone' ? '240,235,220' : '255,60,40';
    ctx.fillStyle = `rgba(${col},${0.12 + k * 0.18})`;
    ctx.beginPath(); ctx.arc(0, 0, t.r, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(${col},${0.3 + k * 0.3})`;
    ctx.beginPath(); ctx.arc(0, 0, t.r * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(${col},.9)`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, t.r, 0, TAU); ctx.stroke();
    // falling thing
    if (t.kind === 'meteor' || t.kind === 'bone') {
      const h = (1 - k) * 420;
      if (t.kind === 'meteor') {
        ctx.fillStyle = '#ff8a2a'; ctx.shadowColor = '#ff6a2a'; ctx.shadowBlur = 20;
        ctx.beginPath(); ctx.arc(h * 0.3, -h, t.r * 0.28, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(h * 0.3, -h, t.r * 0.15, 0, TAU); ctx.fill();
      } else {
        ctx.fillStyle = '#f4f0e0';
        ctx.fillRect(-4, -h - 16, 8, 26);
        ctx.beginPath(); ctx.arc(-4, -h - 16, 5, 0, TAU); ctx.arc(4, -h - 16, 5, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  drawPot(ctx: CanvasRenderingContext2D, pot: Pot) {
    ctx.save();
    ctx.translate(pot.x, pot.y);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, 9, 10, 4, 0, 0, TAU); ctx.fill();
    if (pot.kind === 1) {
      ctx.fillStyle = '#8a6a4a'; ctx.fillRect(-10, -10, 20, 19);
      ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 2; ctx.strokeRect(-10, -10, 20, 19);
      ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(10, 9); ctx.moveTo(10, -10); ctx.lineTo(-10, 9); ctx.stroke();
    } else {
      ctx.fillStyle = pot.kind === 0 ? '#b8683a' : '#7a8aa0';
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 10, 0, 0, TAU); ctx.fill();
      ctx.fillRect(-5, -14, 10, 6);
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.beginPath(); ctx.ellipse(-4, -3, 3, 5, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawChest(ctx: CanvasRenderingContext2D, c: Chest) {
    if (c.open && c.t > 3) return;
    ctx.save();
    ctx.translate(c.x, c.y);
    const s = c.big ? 1.5 : 1;
    ctx.scale(s, s);
    if (c.open) ctx.globalAlpha = Math.max(0, 1 - c.t / 3);
    const bob = c.open ? 0 : Math.sin(this.clock * 3) * 1.5;
    if (!c.open) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, c.big ? 'rgba(255,180,60,.5)' : 'rgba(255,224,102,.35)');
      g.addColorStop(1, 'rgba(255,224,102,0)');
      ctx.fillStyle = g; ctx.fillRect(-30, -30, 60, 60);
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 11, 15, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c.big ? '#7a3ab0' : '#9a5a2a'; ctx.fillRect(-14, -4, 28, 15);
    ctx.fillStyle = '#e9c54a'; ctx.fillRect(-14, -4, 28, 3); ctx.fillRect(-2, -4, 4, 15);
    if (c.open) { ctx.fillStyle = '#3a1a0a'; ctx.fillRect(-13, -10, 26, 6); ctx.fillStyle = '#ffe066'; ctx.fillRect(-10, -8, 20, 3); }
    else { ctx.fillStyle = c.big ? '#9a4ad0' : '#b5733a'; ctx.beginPath(); ctx.moveTo(-14, -4 + bob); ctx.lineTo(-14, -10 + bob); ctx.quadraticCurveTo(0, -18 + bob, 14, -10 + bob); ctx.lineTo(14, -4 + bob); ctx.fill(); ctx.fillStyle = '#e9c54a'; ctx.fillRect(-3, -8 + bob, 6, 6); }
    ctx.restore();
  }

  drawPickup(ctx: CanvasRenderingContext2D, k: Pickup) {
    const bob = Math.sin(this.clock * 6 + k.x) * 2;
    ctx.save();
    ctx.translate(k.x, k.y + bob);
    if (k.kind === 'coin') {
      const w = Math.abs(Math.cos(this.clock * 5 + k.x)) * 5 + 1;
      ctx.fillStyle = '#c98a1a'; ctx.beginPath(); ctx.ellipse(0, 0, w + 1, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(0, 0, w, 5, 0, 0, TAU); ctx.fill();
    } else if (k.kind === 'xp') {
      const s = k.value >= 10 ? 7 : k.value >= 5 ? 5.5 : 4;
      ctx.fillStyle = k.value >= 10 ? '#ff6ad5' : k.value >= 5 ? '#6affa0' : '#7ae8ff';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.7, 0); ctx.fill();
    } else if (k.kind === 'heart') {
      ctx.fillStyle = '#ff4a6a'; ctx.shadowColor = '#ff4a6a'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-10, -2, -5, -10, 0, -4); ctx.bezierCurveTo(5, -10, 10, -2, 0, 6); ctx.fill();
    } else {
      ctx.fillStyle = '#ff6ad5'; ctx.shadowColor = '#ff6ad5'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(0, 2, 6, 0, TAU); ctx.fill(); ctx.fillRect(-2.5, -8, 5, 6);
      ctx.fillStyle = '#8a5a3a'; ctx.fillRect(-3, -10, 6, 3);
    }
    ctx.restore();
  }

  drawBullet(ctx: CanvasRenderingContext2D, b: Bullet) {
    const a = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(a);
    if (b.kind === 'arrow') {
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(4, -4); ctx.lineTo(4, 4); ctx.fill();
      ctx.fillStyle = '#e04a4a'; ctx.fillRect(-15, -3, 4, 6);
    } else if (b.kind === 'wave') {
      ctx.strokeStyle = b.color; ctx.lineWidth = 4; ctx.shadowColor = b.color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(-b.r, 0, b.r * 1.4, -0.9, 0.9); ctx.stroke();
    } else if (b.kind === 'bone') {
      ctx.rotate(this.clock * 12);
      ctx.fillStyle = b.color; ctx.fillRect(-6, -2, 12, 4);
      ctx.beginPath(); ctx.arc(-6, 0, 3, 0, TAU); ctx.arc(6, 0, 3, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = b.color; ctx.shadowColor = b.color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.45, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawPart(ctx: CanvasRenderingContext2D, q: Particle) {
    const a = 1 - q.life / q.max;
    if (q.kind === 'text') return;
    if (q.kind === 'ring') {
      ctx.strokeStyle = q.color; ctx.globalAlpha = a; ctx.lineWidth = 4 * a + 1;
      ctx.beginPath(); ctx.arc(q.x, q.y, (q.size / 2) * (1 - a * a * 0.8), 0, TAU); ctx.stroke();
    } else if (q.kind === 'smoke') {
      ctx.fillStyle = `rgba(60,55,65,${a * 0.5})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.6 - a * 0.6), 0, TAU); ctx.fill();
    } else if (q.kind === 'glow') {
      ctx.globalAlpha = a * 0.6; ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
    } else {
      ctx.globalAlpha = a; ctx.fillStyle = q.color;
      if (q.kind === 'square') ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      else { ctx.beginPath(); ctx.arc(q.x, q.y, q.size * a + 0.5, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  /** Draws a hero. Exported style so the title screen can use it too. */
  drawHero(ctx: CanvasRenderingContext2D, x: number, y: number, face: number, walk: Walk, blink: number, whirl: boolean) {
    drawHeroSprite(ctx, this.hero.id, x, y, face, walk, blink >= 0 && Math.floor(blink * 20) % 2 === 0, whirl ? this.clock * 25 : 0);
  }

  drawPet(ctx: CanvasRenderingContext2D, pet: Pet) {
    ctx.save();
    ctx.translate(pet.x, pet.y);
    const flap = Math.sin(this.clock * 18) * 0.6;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 30, 8, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9a4a';
    ctx.save(); ctx.rotate(-flap); ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-16, -10); ctx.lineTo(-12, 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.rotate(flap); ctx.beginPath(); ctx.moveTo(3, -2); ctx.lineTo(16, -10); ctx.lineTo(12, 2); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#e8503a'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 8, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -8, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(0, 2, 4, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-2.5, -9, 2, 0, TAU); ctx.arc(2.5, -9, 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(-2.5, -9, 1, 0, TAU); ctx.arc(2.5, -9, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawMonster(ctx: CanvasRenderingContext2D, m: Monster) {
    ctx.save();
    const sp = m.spawnT > 0 ? 1 - m.spawnT / 0.5 : 1;
    if (sp <= 0) { ctx.restore(); return; }
    ctx.translate(m.x, m.y);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, m.r * 0.8, m.r * (m.hopZ ? 0.7 : 1), m.r * 0.35, 0, 0, TAU); ctx.fill();
    if (m.hopZ) ctx.translate(0, -m.hopZ);
    ctx.scale(sp, sp);
    if (m.elite) {
      ctx.strokeStyle = `rgba(255,210,60,${0.6 + Math.sin(this.clock * 8) * 0.3})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, m.r + 6, 0, TAU); ctx.stroke();
    }
    if (m.twist) {
      ctx.strokeStyle = TWISTS[m.twist]; ctx.lineWidth = 3; ctx.globalAlpha = 0.6 + Math.sin(this.clock * 7) * 0.3;
      ctx.beginPath(); ctx.arc(0, 0, m.r + 5, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const flash = m.flash > 0;
    if (m.def.ai === 'phaser') ctx.globalAlpha = 0.55 + Math.sin(this.clock * 4 + m.t) * 0.2;
    if (m.boss) drawBoss(ctx, m, this.clock, flash);
    else drawMonsterSprite(ctx, m.def.id, m.r, m.t, Math.atan2(this.p.y - m.y, this.p.x - m.x), flash, m.state);
    ctx.globalAlpha = 1;
    if (m.slowT > 0) { ctx.fillStyle = 'rgba(150,220,255,.35)'; ctx.beginPath(); ctx.arc(0, 0, m.r + 2, 0, TAU); ctx.fill(); }
    // charger wind-up warning
    if ((m.def.ai === 'charger') && m.state === 1) {
      ctx.strokeStyle = 'rgba(255,60,40,.7)'; ctx.lineWidth = m.r * 1.2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(m.tx) * 230, Math.sin(m.tx) * 230); ctx.stroke();
      ctx.fillStyle = '#ff3a2a'; ctx.font = '900 18px ui-rounded, system-ui'; ctx.textAlign = 'center'; ctx.fillText('!', 0, -m.r - 8);
    }
    if (m.boss && m.boss.id === 'rattle' && m.state === 2 && m.t < 0.8) {
      ctx.strokeStyle = 'rgba(255,60,40,.45)'; ctx.lineWidth = m.r * 1.6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(m.tx) * 700, Math.sin(m.tx) * 700); ctx.stroke();
    }
    if (m.boss && m.boss.id === 'infernox' && m.state === 1 && m.t < 0.6) {
      ctx.fillStyle = 'rgba(255,80,30,.25)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 480, m.tx - 0.3, m.tx + 0.3); ctx.fill();
    }
    // health bar
    if (!m.boss && m.hp < m.maxHp) {
      const w = Math.max(20, m.r * 2);
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(-w / 2, -m.r - 12, w, 5);
      ctx.fillStyle = m.elite ? '#ffd23a' : '#ff4a4a'; ctx.fillRect(-w / 2, -m.r - 12, (w * Math.max(0, m.hp)) / m.maxHp, 5);
    }
    ctx.restore();
  }

  drawMinimap(ctx: CanvasRenderingContext2D, W: number, _H: number) {
    const d = this.d;
    const px = Math.min(2, window.devicePixelRatio || 1);
    const cell = Math.max(1.5, Math.min(2.6, W / px / 420)) * px;
    const mw = d.w * cell, mh = d.h * cell;
    const ox = W - mw - 10 * px, oy = 58 * px;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(ox - 4, oy - 4, mw + 8, mh + 8);
    for (let y = 0; y < d.h; y++)
      for (let x = 0; x < d.w; x++) {
        const i = y * d.w + x;
        if (!d.seen[i] || d.tiles[i] === WALL) continue;
        ctx.fillStyle = d.tiles[i] === BARS ? '#b48aff' : '#6a6478';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    const st = d.stairs;
    if (d.seen[Math.floor(st.y / TILE) * d.w + Math.floor(st.x / TILE)]) { ctx.fillStyle = '#7ae8ff'; ctx.fillRect(ox + (st.x / TILE) * cell - 3, oy + (st.y / TILE) * cell - 3, 6, 6); }
    for (const c of this.chests) if (!c.open && d.seen[Math.floor(c.y / TILE) * d.w + Math.floor(c.x / TILE)]) { ctx.fillStyle = '#ffe066'; ctx.fillRect(ox + (c.x / TILE) * cell - 2, oy + (c.y / TILE) * cell - 2, 4, 4); }
    for (const it of this.shop) if (!it.sold && d.seen[Math.floor(it.y / TILE) * d.w + Math.floor(it.x / TILE)]) { ctx.fillStyle = '#6aff8a'; ctx.fillRect(ox + (it.x / TILE) * cell - 2, oy + (it.y / TILE) * cell - 2, 4, 4); }
    ctx.fillStyle = '#ff5a5a';
    for (const m of this.monsters) ctx.fillRect(ox + (m.x / TILE) * cell - 1, oy + (m.y / TILE) * cell - 1, 2, 2);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(ox + (this.p.x / TILE) * cell, oy + (this.p.y / TILE) * cell, 3, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

// ==================================================================== sprites (all drawn in code)

export function drawHeroSprite(ctx: CanvasRenderingContext2D, id: HeroId, x: number, y: number, face: number, walk: Walk | undefined, hidden: boolean, spin: number) {
  const h = HEROES.find((q) => q.id === id)!;
  const c = h.colors;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, 12, 12, 4.5, 0, 0, TAU); ctx.fill();
  if (hidden) ctx.globalAlpha = 0.35;
  const left = Math.cos(face) < 0;
  if (spin) ctx.rotate(spin);
  if (id === 'knight') { ctx.fillStyle = c.accent; ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(9, -8); ctx.lineTo(12, 9); ctx.lineTo(-12, 9); ctx.fill(); }
  const look = Math.cos(face);
  drawBlocky(ctx, 0, 12, 35, {
    skin: id === 'knight' ? '#f1c9a0' : c.skin, hair: id === 'wizard' ? '#eeeeee' : '#4a2c17', shirt: c.body, trim: c.trim, pants: '#2a2230',
    hat: c.body, hatKind: id === 'knight' ? 'helmet' : 'hood',
  }, { look, back: Math.sin(face) < -0.8 && !spin, walk: spin ? undefined : walk, noShadow: true });
  if (id === 'knight') { // the plume
    ctx.fillStyle = c.accent;
    ctx.fillRect(-1.5, -31, 3, 7);
    ctx.fillRect(left ? 0 : -8, -31, 8, 3);
  } else if (id !== 'ranger') { // the pointy hat, in blocks
    ctx.fillStyle = c.body;
    ctx.fillRect(-11, -23, 22, 3); ctx.fillRect(-7, -29, 14, 6); ctx.fillRect(-4, -34, 8, 5); ctx.fillRect(left ? 0 : -4, -38, 4, 4);
    ctx.fillStyle = c.trim; ctx.fillRect(-7, -25, 14, 2.5);
  }
  // weapon, pointing where you aim
  ctx.save();
  ctx.rotate(spin ? 0 : face);
  if (id === 'knight') {
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(6, -1.5, 6, 3);
    ctx.fillStyle = c.trim; ctx.fillRect(11, -5, 3, 10);
    ctx.fillStyle = '#e8eef6'; ctx.beginPath(); ctx.moveTo(14, -2.5); ctx.lineTo(34, -2); ctx.lineTo(38, 0); ctx.lineTo(34, 2); ctx.lineTo(14, 2.5); ctx.fill();
    if (spin) { ctx.rotate(Math.PI); ctx.fillRect(14, -2.5, 22, 5); }
  } else if (id === 'ranger') {
    ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(8, 0, 13, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8 + Math.cos(-1.2) * 13, Math.sin(-1.2) * 13); ctx.lineTo(8 + Math.cos(1.2) * 13, Math.sin(1.2) * 13); ctx.stroke();
  } else {
    ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(24, 0); ctx.stroke();
    ctx.fillStyle = c.accent; ctx.shadowColor = c.accent; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(26, 0, 4.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function eyes(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, look: number, angry = true, color = '#fff') {
  const lx = Math.cos(look) * s * 0.35, ly = Math.sin(look) * s * 0.35;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x - s * 1.2, y, s, 0, TAU); ctx.arc(x + s * 1.2, y, s, 0, TAU); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(x - s * 1.2 + lx, y + ly, s * 0.5, 0, TAU); ctx.arc(x + s * 1.2 + lx, y + ly, s * 0.5, 0, TAU); ctx.fill();
  if (angry) {
    ctx.strokeStyle = '#111'; ctx.lineWidth = s * 0.5;
    ctx.beginPath(); ctx.moveTo(x - s * 2.2, y - s * 1.4); ctx.lineTo(x - s * 0.4, y - s * 0.7); ctx.moveTo(x + s * 2.2, y - s * 1.4); ctx.lineTo(x + s * 0.4, y - s * 0.7); ctx.stroke();
  }
}

export function drawMonsterSprite(ctx: CanvasRenderingContext2D, id: string, r: number, t: number, look: number, flash: boolean, state = 0) {
  const def = MONSTERS[id];
  const c1 = flash ? '#ffffff' : def.color, c2 = flash ? '#ffffff' : def.color2;
  switch (id) {
    case 'slime': case 'minislime': case 'magma': case 'minimagma': {
      const sq = Math.sin(t * 8) * 0.12;
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.ellipse(0, 2, r * (1 + sq), r * (0.85 - sq), 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.ellipse(0, 0, r * (0.95 + sq), r * (0.8 - sq), 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.35, r * 0.25, r * 0.15, -0.5, 0, TAU); ctx.fill();
      eyes(ctx, 0, -r * 0.1, r * 0.2, look, id.includes('magma'));
      break;
    }
    case 'bat': {
      const flap = Math.sin(t * 22) * 0.7;
      ctx.fillStyle = c2;
      for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(flap * 0.6); ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(r * 2, -r * 0.8); ctx.lineTo(r * 1.6, r * 0.2); ctx.lineTo(r * 1.1, -r * 0.1); ctx.lineTo(r * 0.8, r * 0.5); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(-7, -12); ctx.lineTo(-2, -7); ctx.moveTo(5, -5); ctx.lineTo(7, -12); ctx.lineTo(2, -7); ctx.fill();
      eyes(ctx, 0, -1, 2.2, look, true, '#ffdd33');
      break;
    }
    case 'goblin': {
      const step = Math.sin(t * 12) * 2;
      ctx.fillStyle = '#3a2a1a'; ctx.fillRect(-6, 5 + step, 4, 7); ctx.fillRect(2, 5 - step, 4, 7);
      ctx.fillStyle = c2; ctx.beginPath(); ctx.roundRect(-8, -4, 16, 12, 3); ctx.fill();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, -8, 9, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-7, -10); ctx.lineTo(-18, -15); ctx.lineTo(-6, -4); ctx.moveTo(7, -10); ctx.lineTo(18, -15); ctx.lineTo(6, -4); ctx.fill();
      eyes(ctx, 0, -9, 2.3, look, true, '#ffe066');
      ctx.save(); ctx.rotate(look); ctx.fillStyle = '#c8ccd4'; ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(22, 0); ctx.lineTo(8, 2); ctx.fill(); ctx.restore();
      break;
    }
    case 'shroom': {
      const puff = Math.sin(t * 3) * 1.5;
      ctx.fillStyle = flash ? '#fff' : '#f6e2c4'; ctx.beginPath(); ctx.roundRect(-7, -2, 14, 14, 4); ctx.fill();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(0, -4, r + puff, r * 0.75 + puff, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff'; for (const [a, b] of [[-7, -9], [4, -12], [8, -6]]) { ctx.beginPath(); ctx.arc(a, b, 2.5, 0, TAU); ctx.fill(); }
      eyes(ctx, 0, 4, 2, look, true);
      break;
    }
    case 'archer': case 'boneknight': {
      const step = Math.sin(t * 10) * 2;
      ctx.strokeStyle = c1; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-3, 4); ctx.lineTo(-5, 12 + step); ctx.moveTo(3, 4); ctx.lineTo(5, 12 - step); ctx.stroke();
      ctx.fillStyle = id === 'boneknight' ? c2 : c1;
      ctx.beginPath(); ctx.roundRect(-7, -6, 14, 12, 3); ctx.fill();
      if (id === 'archer') { ctx.strokeStyle = '#555'; ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-6, -3 + i * 3.5); ctx.lineTo(6, -3 + i * 3.5); ctx.stroke(); } }
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, -12, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1018'; ctx.beginPath(); ctx.arc(-3, -12, 2.4, 0, TAU); ctx.arc(3, -12, 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = state === 1 ? '#ff3a2a' : '#ff5a3a'; ctx.beginPath(); ctx.arc(-3, -12, 1, 0, TAU); ctx.arc(3, -12, 1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1018'; ctx.fillRect(-3, -7, 6, 1.5);
      if (id === 'boneknight') {
        ctx.fillStyle = flash ? '#fff' : '#6a7484'; ctx.beginPath(); ctx.arc(0, -14, 9, Math.PI, 0); ctx.fill();
        ctx.save(); ctx.rotate(look); ctx.fillStyle = flash ? '#fff' : '#8a94a4'; ctx.beginPath(); ctx.roundRect(8, -9, 6, 18, 2); ctx.fill(); ctx.restore();
      } else {
        ctx.save(); ctx.rotate(look); ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(6, 0, 11, -1.2, 1.2); ctx.stroke(); ctx.restore();
      }
      break;
    }
    case 'ghost': {
      const wob = Math.sin(t * 4) * 2;
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.arc(0, -3 + wob, r, Math.PI, 0);
      for (let i = 0; i <= 4; i++) ctx.lineTo(r - (i * r * 2) / 4, r * 0.9 + wob + (i % 2 ? -4 : 0));
      ctx.fill();
      ctx.fillStyle = '#1a2040'; ctx.beginPath(); ctx.ellipse(-4, -4 + wob, 2.5, 4, 0, 0, TAU); ctx.ellipse(4, -4 + wob, 2.5, 4, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 4 + wob, 3, 2.5 + Math.sin(t * 3), 0, 0, TAU); ctx.fill();
      break;
    }
    case 'imp': {
      const hov = Math.sin(t * 6) * 2;
      ctx.translate(0, hov);
      ctx.fillStyle = c2;
      for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(Math.sin(t * 16) * 0.3); ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(18, -10); ctx.lineTo(14, 3); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(-9, -16); ctx.lineTo(-2, -9); ctx.moveTo(6, -7); ctx.lineTo(9, -16); ctx.lineTo(2, -9); ctx.fill();
      eyes(ctx, 0, -2, 2.4, look, true, '#ffe066');
      ctx.fillStyle = '#ffb43a'; ctx.beginPath(); ctx.arc(Math.cos(look) * (r + 4), Math.sin(look) * (r + 4), 3 + Math.sin(t * 10), 0, TAU); ctx.fill();
      break;
    }
    case 'golem': {
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.roundRect(-r, -r * 0.9, r * 2, r * 1.8, 6); ctx.fill();
      ctx.beginPath(); ctx.roundRect(-r * 1.45, -r * 0.6 + (state === 1 ? -8 : 0), r * 0.55, r * 1.2, 4); ctx.roundRect(r * 0.9, -r * 0.6 + (state === 1 ? -8 : 0), r * 0.55, r * 1.2, 4); ctx.fill();
      ctx.strokeStyle = flash ? '#fff' : c2; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.5); ctx.lineTo(-r * 0.1, 0); ctx.lineTo(-r * 0.4, r * 0.6); ctx.moveTo(r * 0.5, -r * 0.7); ctx.lineTo(r * 0.2, -r * 0.1); ctx.lineTo(r * 0.6, r * 0.4); ctx.stroke();
      ctx.fillStyle = flash ? '#fff' : '#ffe066'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.45, 3.5, 0, TAU); ctx.arc(r * 0.35, -r * 0.45, 3.5, 0, TAU); ctx.fill();
      break;
    }
    case 'mimic': {
      const chomp = Math.abs(Math.sin(t * 9)) * 0.5;
      ctx.fillStyle = c1; ctx.fillRect(-r, -2, r * 2, r);
      ctx.fillStyle = '#5a0a14'; ctx.fillRect(-r + 2, -2 - chomp * 14, r * 2 - 4, chomp * 14 + 2);
      ctx.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-r + 3 + i * 6, -2); ctx.lineTo(-r + 6 + i * 6, -7); ctx.lineTo(-r + 9 + i * 6, -2); ctx.fill(); }
      ctx.save(); ctx.translate(0, -2 - chomp * 14); ctx.fillStyle = flash ? '#fff' : '#c58a4a'; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(-r, -6); ctx.quadraticCurveTo(0, -14, r, -6); ctx.lineTo(r, 0); ctx.fill(); ctx.fillStyle = c2; ctx.fillRect(-r, -2, r * 2, 2); ctx.restore();
      ctx.fillStyle = c2; ctx.fillRect(-2, 0, 4, r - 2);
      eyes(ctx, 0, -6 - chomp * 14, 2.2, look, true, '#ffdd33');
      ctx.fillStyle = '#ff5a8a'; ctx.beginPath(); ctx.ellipse(r * 0.3, 2, 4, 2.5 + chomp * 3, 0.4, 0, TAU); ctx.fill();
      break;
    }
  }
}

function drawBoss(ctx: CanvasRenderingContext2D, m: Monster, clock: number, flash: boolean) {
  const def = m.boss!;
  const r = m.r;
  const c1 = flash ? '#fff' : def.color, c2 = flash ? '#fff' : def.color2;
  if (m.phase2) { ctx.fillStyle = `rgba(255,40,40,${0.15 + Math.sin(clock * 10) * 0.1})`; ctx.beginPath(); ctx.arc(0, 0, r * 1.4, 0, TAU); ctx.fill(); }
  if (def.id === 'gloop') {
    const sq = Math.sin(clock * 5) * 0.08;
    ctx.fillStyle = c2; ctx.beginPath(); ctx.ellipse(0, 4, r * (1.05 + sq), r * (0.85 - sq), 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(0, 0, r * (1 + sq), r * (0.8 - sq), 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-r * 0.45, -r * 0.4, r * 0.25, r * 0.12, -0.5, 0, TAU); ctx.fill();
    // bones floating inside
    ctx.fillStyle = 'rgba(240,235,210,.5)'; ctx.fillRect(r * 0.2, r * 0.1, 14, 4); ctx.beginPath(); ctx.arc(-r * 0.3, r * 0.3, 6, 0, TAU); ctx.fill();
    // crown
    ctx.fillStyle = flash ? '#fff' : '#ffd23a';
    ctx.beginPath(); ctx.moveTo(-20, -r * 0.72); ctx.lineTo(-22, -r * 0.72 - 20); ctx.lineTo(-10, -r * 0.72 - 9); ctx.lineTo(0, -r * 0.72 - 24); ctx.lineTo(10, -r * 0.72 - 9); ctx.lineTo(22, -r * 0.72 - 20); ctx.lineTo(20, -r * 0.72); ctx.fill();
    ctx.fillStyle = '#e8303a'; ctx.beginPath(); ctx.arc(0, -r * 0.72 - 8, 3.5, 0, TAU); ctx.fill();
    eyes(ctx, 0, -r * 0.15, 7, 1.5, true);
    ctx.fillStyle = '#1a3a10'; ctx.beginPath(); ctx.ellipse(0, r * 0.3, 14, 6 + Math.sin(clock * 4) * 3, 0, 0, TAU); ctx.fill();
  } else if (def.id === 'rattle') {
    // ribcage body, big skull, bony arms
    ctx.fillStyle = c2; ctx.beginPath(); ctx.ellipse(0, 6, r * 0.75, r * 0.7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = c1; ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(0, -2 + i * 10, r * 0.6 - i * 3, 6, 0, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 36); ctx.stroke();
    const sw = Math.sin(clock * 3) * 0.4;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.translate(r * 0.6, -6); ctx.rotate(0.6 + sw * s);
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 10); ctx.lineTo(48, -6); ctx.stroke();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(48, -6, 8, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, -r * 0.65, r * 0.55, 0, TAU); ctx.fill();
    ctx.fillRect(-r * 0.32, -r * 0.4, r * 0.64, r * 0.3);
    ctx.fillStyle = '#120a10'; ctx.beginPath(); ctx.arc(-10, -r * 0.7, 7, 0, TAU); ctx.arc(10, -r * 0.7, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = m.phase2 ? '#ff3a2a' : '#7ae8ff'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(-10, -r * 0.7, 3, 0, TAU); ctx.arc(10, -r * 0.7, 3, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#120a10'; for (let i = -2; i <= 2; i++) ctx.fillRect(i * 5 - 1.5, -r * 0.32, 3, 7);
  } else {
    // Infernox the dragon
    const flap = Math.sin(clock * 6) * 0.35;
    ctx.fillStyle = flash ? '#fff' : '#8a1a10';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.rotate(-flap);
      ctx.beginPath(); ctx.moveTo(14, -10); ctx.lineTo(r * 2.1, -r * 1.1); ctx.lineTo(r * 1.9, -r * 0.2); ctx.lineTo(r * 1.5, -r * 0.5); ctx.lineTo(r * 1.4, r * 0.3); ctx.lineTo(r * 1.0, -r * 0.1); ctx.lineTo(r * 0.8, r * 0.5); ctx.lineTo(14, 10); ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = c1; ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(30 * Math.sin(clock * 2), 60, -20 * Math.sin(clock * 2), 80); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(0, 6, r * 0.7, r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.ellipse(0, 12, r * 0.4, r * 0.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.ellipse(0, -r * 0.7, r * 0.42, r * 0.38, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -r * 0.45, r * 0.25, r * 0.22, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = flash ? '#fff' : '#ffe0a0';
    ctx.beginPath(); ctx.moveTo(-14, -r * 0.9); ctx.lineTo(-26, -r * 1.35); ctx.lineTo(-8, -r * 0.98); ctx.moveTo(14, -r * 0.9); ctx.lineTo(26, -r * 1.35); ctx.lineTo(8, -r * 0.98); ctx.fill();
    ctx.fillStyle = '#ffe066'; ctx.shadowColor = '#ffb43a'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.ellipse(-9, -r * 0.75, 4.5, 3, 0.3, 0, TAU); ctx.ellipse(9, -r * 0.75, 4.5, 3, -0.3, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#000'; ctx.fillRect(-10, -r * 0.77, 2, 4); ctx.fillRect(8, -r * 0.77, 2, 4);
    if (Math.random() < 0.4) { ctx.fillStyle = '#ffb43a'; ctx.beginPath(); ctx.arc(rnd(-6, 6), -r * 0.3, rnd(2, 5), 0, TAU); ctx.fill(); }
  }
}
