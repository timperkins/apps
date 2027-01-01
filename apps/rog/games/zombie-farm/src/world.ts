// The farm and everything on it. The host's device (or your own, solo) runs a Sim; every
// device draws from the snapshots it makes. Pure game rules, no DOM, so it can run headless.

import type { Stage } from '../../../shared/levels';

export const TILE = 48;
export const COLS = 18;
export const ROWS = 14;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;

export const DAY_LEN = 45;
export const FIRST_DAY_LEN = 60;
export const NIGHT_LEN = 40;

export const SEED_COST = 2;
export const HARVEST_COINS = 5;
export const FENCE_COST = 4;
export const TURRET_COST = 20;
export const START_COINS = 12;
export const HOUSE_HP = 30;
/** The farmhouse gets patched up a little every morning. */
export const HOUSE_FIX = 6;
export const HEARTS = 3;
const FENCE_HP = 6;
const TURRET_HP = 8;
const GROW_TIME = 8;
const DOWN_TIME = 4;
export const WHACK_REACH = 62;
const TURRET_RANGE = TILE * 4.5;

/** One farm to save. */
export interface Farm extends Stage {
  nights: number;
  /** How many zombies come, and how fast they walk (1 is normal). */
  crowd: number;
  pace: number;
  /** Chance that a zombie is a runner: small, quick and weak. */
  runners: number;
  /** Chance that it's a big brute, from the third night on (more every night). */
  brutes: number;
  /** How fast crops grow (1 is normal). */
  grow: number;
  /** Extra coins to start with. */
  coins: number;
  /** The Zombie King comes on the last night, and this much of him. */
  king?: number;
}

export const FARMS: Farm[] = [
  { name: 'Green Acres', note: 'Three nights on a quiet farm.', nights: 3, crowd: 0.8, pace: 1, runners: 0, brutes: 0, grow: 1, coins: 0 },
  { name: 'Fast feet', note: 'Four nights. Some zombies can run!', mood: 'dawn', nights: 4, crowd: 0.9, pace: 1, runners: 0.35, brutes: 0, grow: 1, coins: 4 },
  { name: 'Rainy season', note: 'Crops shoot up in the rain, and so do zombies.', mood: 'rain', nights: 5, crowd: 1.25, pace: 1, runners: 0.15, brutes: 0.1, grow: 1.6, coins: 4 },
  { name: 'Brute valley', note: 'Big ones that smash fences. Build cannons!', mood: 'dusk', nights: 5, crowd: 0.9, pace: 1, runners: 0.1, brutes: 0.35, grow: 1.1, coins: 10 },
  { name: 'Frozen farm', note: 'Crops grow slowly in the snow.', mood: 'snow', nights: 5, crowd: 1, pace: 0.9, runners: 0.2, brutes: 0.15, grow: 0.7, coins: 22 },
  { name: 'The Zombie King', note: 'He comes on the fifth night. Be ready.', mood: 'fog', nights: 5, crowd: 1, pace: 1, runners: 0.2, brutes: 0.15, grow: 1.1, coins: 10, king: 1 },
  { name: 'The long week', note: 'Seven nights, and each one is worse.', nights: 7, crowd: 1.1, pace: 1.05, runners: 0.15, brutes: 0.14, grow: 1.1, coins: 8 },
  { name: 'Stormy harvest', note: 'Seven nights of storms, runners and brutes.', mood: 'storm', nights: 7, crowd: 1.2, pace: 1.1, runners: 0.3, brutes: 0.18, grow: 1.4, coins: 12 },
  { name: "The King's revenge", note: 'Eight nights. He is back, and bigger.', mood: 'embers', nights: 8, crowd: 1.2, pace: 1.1, runners: 0.25, brutes: 0.2, grow: 1.2, coins: 14, king: 1.8 },
  { name: 'Endless nights', note: 'How many nights can you last?', nights: 999, crowd: 1, pace: 1, runners: 0.15, brutes: 0.14, grow: 1, coins: 0, king: 1 },
];

/** Radius of each kind of zombie: regular, brute, runner, king. */
export const ZOMBIE_R = [14, 20, 12, 34];

/** Ground under a tile: 0 grass, 1 soil (crops grow here), 2 the farmhouse. */
export type Ground = 0 | 1 | 2;

const HOUSE = { x0: 8, y0: 6, x1: 9, y1: 7 };
const FIELDS = [
  [3, 3, 6, 5],
  [11, 3, 14, 5],
  [3, 8, 6, 10],
  [11, 8, 14, 10],
];
export const HOUSE_CX = (HOUSE.x0 + HOUSE.x1 + 1) * TILE * 0.5;
export const HOUSE_CY = (HOUSE.y0 + HOUSE.y1 + 1) * TILE * 0.5;
/** Where you come back after a zombie knocks you down: the front door. */
export const DOOR_X = HOUSE_CX;
export const DOOR_Y = (HOUSE.y1 + 1) * TILE + TILE * 0.5;

export function ground(tx: number, ty: number): Ground {
  if (tx >= HOUSE.x0 && tx <= HOUSE.x1 && ty >= HOUSE.y0 && ty <= HOUSE.y1) return 2;
  for (const [x0, y0, x1, y1] of FIELDS) if (tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) return 1;
  return 0;
}

export const inMap = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS;
export const tileOf = (v: number) => Math.floor(v / TILE);
/** Facing: 0 down, 1 left, 2 up, 3 right. */
export const DIRS: [number, number][] = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];

/** The tile a fence or pumpkin cannon goes on: the one you're facing. */
export function frontTile(x: number, y: number, dir: number): [number, number] {
  const [dx, dy] = DIRS[dir] ?? DIRS[0];
  return [tileOf(x) + dx, tileOf(y) + dy];
}

// ---- tiles, packed into one number each for snapshots ----
// bits 0-1 crop stage (0 none, 1 seed, 2 sprout, 3 ripe), bit 2 watered,
// bits 3-4 building (0 none, 1 fence, 2 pumpkin cannon), bits 5-6 building health (1-3)

export const tileCrop = (e: number) => e & 3;
export const tileWet = (e: number) => (e & 4) !== 0;
export const tileBuild = (e: number) => (e >> 3) & 3;
export const tileBuildHp = (e: number) => (e >> 5) & 3;

export type ActKind = 'farm' | 'whack' | 'fence' | 'turret';

/** What the action button does for someone standing at x, y. */
export function farmActionAt(tiles: number[], x: number, y: number): 'plant' | 'water' | 'harvest' | null {
  const tx = tileOf(x),
    ty = tileOf(y);
  if (!inMap(tx, ty) || ground(tx, ty) !== 1) return null;
  const e = tiles[ty * COLS + tx];
  if (tileBuild(e)) return null;
  const c = tileCrop(e);
  if (c === 0) return 'plant';
  if (c === 3) return 'harvest';
  return tileWet(e) ? null : 'water';
}

export function canBuildAt(tiles: number[], tx: number, ty: number) {
  if (!inMap(tx, ty) || ground(tx, ty) === 2) return false;
  const e = tiles[ty * COLS + tx];
  return !tileBuild(e) && !tileCrop(e);
}

// ---- the sim ----

interface Plot {
  stage: number;
  grow: number;
  wet: boolean;
  /** How long a zombie has been chewing this crop. */
  chew: number;
}

interface Building {
  kind: 1 | 2;
  hp: number;
  max: number;
  cd: number;
}

export interface Zombie {
  id: number;
  x: number;
  y: number;
  hp: number;
  max: number;
  speed: number;
  /** 0 regular, 1 big brute, 2 runner, 3 the Zombie King. */
  kind: number;
  bite: number;
  hit: number;
  /** Where it's headed: [x, y], refreshed twice a second. */
  tx: number;
  ty: number;
  think: number;
}

export interface Farmer {
  id: number;
  x: number;
  y: number;
  dir: number;
  down: number;
  swing: number;
  hearts: number;
  /** a moment of safety after a bite */
  safe: number;
  harvests: number;
  whacks: number;
}

export interface Stats {
  id: number;
  harvests: number;
  whacks: number;
}

export interface Result {
  won: boolean;
  nights: number;
  /** Nights it takes to save this farm. */
  goal: number;
  stats: Stats[];
}

/** Something that happened this tick, for sounds and little pop-ups. */
export type Ev =
  | { k: 'plant' | 'water' | 'harvest' | 'build' | 'kill' | 'bite' | 'down' | 'chomp' | 'smash' | 'shoot' | 'house' | 'ouch'; x: number; y: number; who?: number; n?: number; x2?: number; y2?: number };

export interface Snap {
  t: 's';
  /** 0 day, 1 night */
  ph: number;
  /** seconds left in this day or night */
  tl: number;
  /** night number: during day n you're getting ready for night n */
  n: number;
  c: number;
  hh: number;
  g: number[];
  /** zombies, 6 numbers each: id, x, y, hp*10/max, kind, hit */
  z: number[];
  /** farmers, 6 numbers each: id, x, y, dir (+4 while swinging), down*10, hearts */
  p: number[];
  ev: Ev[];
  /** set once the game ends */
  over?: Result;
}

export class Sim {
  phase: 0 | 1 = 0;
  timeLeft = FIRST_DAY_LEN;
  night = 1;
  coins = START_COINS;
  houseHp = HOUSE_HP;
  plots: Plot[] = [];
  builds: (Building | null)[] = [];
  zombies: Zombie[] = [];
  farmers = new Map<number, Farmer>();
  result: Result | null = null;
  private toSpawn = 0;
  private spawnEvery = 1;
  private spawnT = 0;
  private nextZid = 1;
  private events: Ev[] = [];
  private rand: () => number;

  constructor(
    ids: number[],
    rand: () => number = Math.random,
    readonly place: Farm = FARMS[0],
  ) {
    this.rand = rand;
    this.coins += place.coins;
    for (let i = 0; i < COLS * ROWS; i++) {
      this.plots.push({ stage: 0, grow: 0, wet: false, chew: 0 });
      this.builds.push(null);
    }
    ids.forEach((id, i) => {
      const a = (i / Math.max(1, ids.length)) * Math.PI * 2;
      this.farmers.set(id, {
        id,
        x: DOOR_X + Math.sin(a) * 30 * Math.min(1, ids.length - 1),
        y: DOOR_Y + 10,
        dir: 0,
        down: 0,
        swing: 0,
        hearts: HEARTS,
        safe: 0,
        harvests: 0,
        whacks: 0,
      });
    });
  }

  get players() {
    return this.farmers.size;
  }

  /** A farmer left the game. */
  drop(id: number) {
    this.farmers.delete(id);
  }

  /** Where a farmer is: each device moves its own and reports in. */
  moveFarmer(id: number, x: number, y: number, dir: number) {
    const f = this.farmers.get(id);
    if (!f || f.down > 0) return;
    f.x = clamp(x, 0, WORLD_W);
    f.y = clamp(y, 0, WORLD_H);
    f.dir = dir & 3;
  }

  /** The action button, a fence or a cannon, from farmer id standing at x, y. */
  act(id: number, kind: ActKind, x: number, y: number, dir: number) {
    const f = this.farmers.get(id);
    if (!f || f.down > 0 || this.result) return;
    this.moveFarmer(id, x, y, dir);
    if (kind === 'whack') return this.whack(f);
    if (kind === 'farm') return this.farm(f);
    const [tx, ty] = frontTile(f.x, f.y, f.dir);
    const cost = kind === 'fence' ? FENCE_COST : TURRET_COST;
    if (this.coins < cost || !canBuildAt(this.tiles(), tx, ty)) return;
    this.coins -= cost;
    const max = kind === 'fence' ? FENCE_HP : TURRET_HP;
    this.builds[ty * COLS + tx] = { kind: kind === 'fence' ? 1 : 2, hp: max, max, cd: 0.5 };
    this.events.push({ k: 'build', x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, who: id, n: -cost });
  }

  private farm(f: Farmer) {
    const what = farmActionAt(this.tiles(), f.x, f.y);
    if (!what) return;
    const tx = tileOf(f.x),
      ty = tileOf(f.y);
    const p = this.plots[ty * COLS + tx];
    const ex = (tx + 0.5) * TILE,
      ey = (ty + 0.5) * TILE;
    if (what === 'plant') {
      if (this.coins < SEED_COST) return;
      this.coins -= SEED_COST;
      Object.assign(p, { stage: 1, grow: 0, wet: false, chew: 0 });
      this.events.push({ k: 'plant', x: ex, y: ey, who: f.id, n: -SEED_COST });
    } else if (what === 'water') {
      p.wet = true;
      this.events.push({ k: 'water', x: ex, y: ey, who: f.id });
    } else {
      Object.assign(p, { stage: 0, grow: 0, wet: false, chew: 0 });
      this.coins += HARVEST_COINS;
      f.harvests++;
      this.events.push({ k: 'harvest', x: ex, y: ey, who: f.id, n: HARVEST_COINS });
    }
  }

  private whack(f: Farmer) {
    f.swing = 0.25;
    const [dx, dy] = DIRS[f.dir];
    const hx = f.x + dx * 22,
      hy = f.y + dy * 22;
    for (const z of this.zombies) {
      if (z.hp <= 0 || Math.hypot(z.x - hx, z.y - hy) > WHACK_REACH + (z.kind === 3 ? 20 : 0)) continue;
      z.hp -= 1;
      z.hit = 0.2;
      const d = Math.hypot(z.x - f.x, z.y - f.y) || 1;
      const push = z.kind === 3 ? 3 : z.kind === 1 ? 10 : 26;
      z.x += ((z.x - f.x) / d) * push;
      z.y += ((z.y - f.y) / d) * push;
      if (z.hp <= 0) this.kill(z, f);
    }
  }

  private kill(z: Zombie, by?: Farmer) {
    z.hp = 0;
    const n = z.kind === 3 ? 40 : z.kind === 1 ? 4 : 1;
    this.coins += n;
    if (by) by.whacks++;
    this.events.push({ k: 'kill', x: z.x, y: z.y, who: by?.id, n });
  }

  tiles(): number[] {
    const out = new Array<number>(COLS * ROWS);
    for (let i = 0; i < out.length; i++) {
      const p = this.plots[i],
        b = this.builds[i];
      let e = p.stage | (p.wet ? 4 : 0);
      if (b) e |= (b.kind << 3) | (Math.max(1, Math.ceil((b.hp / b.max) * 3)) << 5);
      out[i] = e;
    }
    return out;
  }

  step(dt: number) {
    if (this.result) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      if (this.phase === 0) this.startNight();
      else this.startDay();
      if (this.result) return;
    }
    this.growCrops(dt);
    for (const f of this.farmers.values()) {
      f.swing = Math.max(0, f.swing - dt);
      f.safe = Math.max(0, f.safe - dt);
      if (f.down > 0) {
        f.down -= dt;
        if (f.down <= 0) {
          f.down = 0;
          f.hearts = HEARTS;
          f.safe = 2;
          f.x = DOOR_X;
          f.y = DOOR_Y;
          f.dir = 0;
        }
      }
    }
    if (this.phase === 1) this.spawn(dt);
    this.moveZombies(dt);
    this.fireCannons(dt);
    this.zombies = this.zombies.filter(z => z.hp > 0);
    if (this.houseHp <= 0) this.end(false);
  }

  private startNight() {
    this.phase = 1;
    this.timeLeft = NIGHT_LEN;
    const n = this.night;
    this.toSpawn = Math.max(1, Math.round((2 + 2.5 * n) * this.place.crowd * (1 + 0.35 * (this.players - 1))));
    // the king: on the last night, or every fifth one if there is no last night
    const { king, nights } = this.place;
    if (king && (nights > 99 ? n % 5 === 0 : n === nights)) this.addZombie(3, king * (nights > 99 ? n / 5 : 1));
    this.spawnEvery = (NIGHT_LEN * 0.6) / this.toSpawn;
    this.spawnT = 1.5;
  }

  private startDay() {
    // the sun comes up and the zombies still out burn away
    for (const z of this.zombies) {
      z.hp = 0;
      this.events.push({ k: 'kill', x: z.x, y: z.y, n: 0 });
    }
    this.zombies = [];
    if (this.night >= this.place.nights) return this.end(true);
    this.night++;
    this.phase = 0;
    this.houseHp = Math.min(HOUSE_HP, this.houseHp + HOUSE_FIX);
    for (const f of this.farmers.values()) f.hearts = HEARTS;
    this.timeLeft = DAY_LEN;
  }

  private end(won: boolean) {
    this.result = {
      won,
      nights: won ? this.place.nights : this.night - 1,
      goal: this.place.nights,
      stats: [...this.farmers.values()].map(f => ({ id: f.id, harvests: f.harvests, whacks: f.whacks })),
    };
  }

  private growCrops(dt: number) {
    const rate = (this.phase === 0 ? 1 : 0.5) * this.place.grow;
    for (const p of this.plots) {
      if (p.stage === 0 || p.stage === 3) continue;
      p.grow += dt * rate * (p.wet ? 2 : 1);
      if (p.grow >= GROW_TIME) {
        p.grow = 0;
        p.stage++;
        p.wet = false;
      }
    }
  }

  private spawn(dt: number) {
    if (this.toSpawn <= 0) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = this.spawnEvery;
    this.toSpawn--;
    const { brutes, runners } = this.place;
    const roll = this.rand();
    const brute = brutes && this.night >= 3 ? brutes + (this.night - 3) * 0.02 : 0;
    this.addZombie(roll < brute ? 1 : roll < brute + runners ? 2 : 0);
  }

  private addZombie(kind: number, size = 1) {
    const n = this.night;
    const side = Math.floor(this.rand() * 4);
    const r = this.rand();
    const x = side === 0 ? -20 : side === 1 ? WORLD_W + 20 : r * WORLD_W;
    const y = side === 2 ? -20 : side === 3 ? WORLD_H + 20 : r * WORLD_H;
    const late = Math.min(n, 12);
    const hp = kind === 3 ? Math.round(45 * size * (1 + 0.5 * (this.players - 1))) : kind === 1 ? 6 + n * 1.5 : kind === 2 ? 1 + Math.floor(n * 0.35) : 2 + Math.floor(n * 0.7);
    this.zombies.push({
      id: this.nextZid++,
      x,
      y,
      hp,
      max: hp,
      speed: ([32, 22, 62, 20][kind] + late * (kind === 3 ? 1 : 3) + this.rand() * 8) * this.place.pace,
      kind,
      bite: 0,
      hit: 0,
      tx: HOUSE_CX,
      ty: HOUSE_CY,
      think: 0,
    });
  }

  /** Nearest thing worth eating: a farmer close by, then crops, then the house. */
  private pickTarget(z: Zombie) {
    let best = Infinity;
    for (const f of this.farmers.values()) {
      if (f.down > 0) continue;
      const d = Math.hypot(f.x - z.x, f.y - z.y);
      if (d < 110 && d < best) {
        best = d;
        z.tx = f.x;
        z.ty = f.y;
      }
    }
    if (best < Infinity) return;
    best = Math.hypot(HOUSE_CX - z.x, HOUSE_CY - z.y) * 1.15;
    z.tx = HOUSE_CX;
    z.ty = HOUSE_CY;
    for (let i = 0; i < this.plots.length; i++) {
      if (!this.plots[i].stage) continue;
      const cx = ((i % COLS) + 0.5) * TILE,
        cy = (Math.floor(i / COLS) + 0.5) * TILE;
      const d = Math.hypot(cx - z.x, cy - z.y);
      if (d < best) {
        best = d;
        z.tx = cx;
        z.ty = cy;
      }
    }
  }

  private moveZombies(dt: number) {
    for (const z of this.zombies) {
      if (z.hp <= 0) continue;
      z.hit = Math.max(0, z.hit - dt);
      z.bite = Math.max(0, z.bite - dt);
      z.think -= dt;
      if (z.think <= 0) {
        z.think = 0.4 + this.rand() * 0.2;
        this.pickTarget(z);
      }
      // bite a farmer it touches; three bites and you're dizzy for a bit
      for (const f of this.farmers.values()) {
        if (z.bite > 0 || f.down > 0 || f.safe > 0 || Math.hypot(f.x - z.x, f.y - z.y) > ZOMBIE_R[z.kind] + 12) continue;
        z.bite = 1.2;
        f.safe = 0.8;
        f.hearts -= z.kind % 2 ? 2 : 1;
        if (f.hearts <= 0) {
          f.hearts = 0;
          f.down = DOWN_TIME;
          this.events.push({ k: 'down', x: f.x, y: f.y, who: f.id });
        } else this.events.push({ k: 'ouch', x: f.x, y: f.y, who: f.id });
      }
      // chew the crop it's standing on
      const tx = tileOf(z.x),
        ty = tileOf(z.y);
      if (inMap(tx, ty)) {
        const p = this.plots[ty * COLS + tx];
        const cx = (tx + 0.5) * TILE,
          cy = (ty + 0.5) * TILE;
        if (p.stage && Math.hypot(cx - z.x, cy - z.y) < 18) {
          p.chew += dt;
          if (p.chew > 1.2) {
            Object.assign(p, { stage: 0, grow: 0, wet: false, chew: 0 });
            this.events.push({ k: 'chomp', x: cx, y: cy });
            z.think = 0;
          }
          continue;
        }
      }
      const dx = z.tx - z.x,
        dy = z.ty - z.y;
      const d = Math.hypot(dx, dy);
      if (d < 2) continue;
      let vx = (dx / d) * z.speed,
        vy = (dy / d) * z.speed;
      // shuffle apart from the other zombies a little
      for (const o of this.zombies) {
        if (o === z || o.hp <= 0) continue;
        const ox = z.x - o.x,
          oy = z.y - o.y,
          od = Math.hypot(ox, oy);
        if (od > 0 && od < 22) {
          vx += (ox / od) * 30;
          vy += (oy / od) * 30;
        }
      }
      const nx = z.x + vx * dt,
        ny = z.y + vy * dt;
      // a fence, a cannon or the house in the way: bite it instead
      const ahead = this.blockerAt(nx + Math.sign(vx) * 10, ny + Math.sign(vy) * 10);
      if (ahead) {
        if (z.bite <= 0) {
          z.bite = 1.5;
          const dmg = [1, 2, 1, 4][z.kind];
          if (ahead === 'house') {
            this.houseHp = Math.max(0, this.houseHp - dmg);
            this.events.push({ k: 'house', x: z.x, y: z.y });
          } else {
            const b = this.builds[ahead.i]!;
            b.hp -= dmg;
            this.events.push({ k: 'bite', x: z.x, y: z.y });
            if (b.hp <= 0) {
              this.builds[ahead.i] = null;
              this.events.push({ k: 'smash', x: ahead.x, y: ahead.y });
            }
          }
        }
        continue;
      }
      z.x = nx;
      z.y = ny;
    }
  }

  private blockerAt(x: number, y: number): 'house' | { i: number; x: number; y: number } | null {
    const tx = tileOf(x),
      ty = tileOf(y);
    if (!inMap(tx, ty)) return null;
    if (ground(tx, ty) === 2) return 'house';
    const i = ty * COLS + tx;
    return this.builds[i] ? { i, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE } : null;
  }

  private fireCannons(dt: number) {
    for (let i = 0; i < this.builds.length; i++) {
      const b = this.builds[i];
      if (!b || b.kind !== 2) continue;
      b.cd -= dt;
      if (b.cd > 0) continue;
      const cx = ((i % COLS) + 0.5) * TILE,
        cy = (Math.floor(i / COLS) + 0.5) * TILE;
      let target: Zombie | null = null,
        best = TURRET_RANGE;
      for (const z of this.zombies) {
        if (z.hp <= 0) continue;
        const d = Math.hypot(z.x - cx, z.y - cy);
        if (d < best) {
          best = d;
          target = z;
        }
      }
      if (!target) continue;
      b.cd = 0.9;
      target.hp -= 1;
      target.hit = 0.2;
      this.events.push({ k: 'shoot', x: cx, y: cy, x2: Math.round(target.x), y2: Math.round(target.y) });
      if (target.hp <= 0) this.kill(target);
    }
  }

  /** Everything a device needs to draw the farm. Events are handed out once. */
  snapshot(): Snap {
    const z: number[] = [];
    for (const q of this.zombies)
      z.push(q.id, Math.round(q.x), Math.round(q.y), Math.ceil((q.hp / q.max) * 10), q.kind, q.hit > 0 ? 1 : 0);
    const p: number[] = [];
    for (const f of this.farmers.values())
      p.push(f.id, Math.round(f.x), Math.round(f.y), f.dir + (f.swing > 0 ? 4 : 0), Math.ceil(f.down * 10), f.hearts);
    const ev = this.events;
    this.events = [];
    return {
      t: 's',
      ph: this.phase,
      tl: Math.round(this.timeLeft * 10) / 10,
      n: this.night,
      c: this.coins,
      hh: this.houseHp,
      g: this.tiles(),
      z,
      p,
      ev,
      ...(this.result ? { over: this.result } : {}),
    };
  }
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
