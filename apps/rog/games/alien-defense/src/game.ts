import type { Stage } from '../../../shared/levels';

// The battle itself. The host's device (or yours, playing solo) runs a Battle; every device draws
// what the Battle's snapshots say. Guests only send where their cannon is and what they buy.

export const W = 400;
export const H = 700;
/** The top of the city. UFOs that get this low crash into it. */
export const GROUND = 630;
export const CITY_MAX = 100;

export interface CityLevel extends Stage {
  /** Waves to beat to save this city (0: they never stop coming). */
  waves: number;
  /** How far into the invasion this city is: its first wave is as big as wave `from` + 1. */
  from: number;
  /** Coins everyone starts with. */
  coins: number;
  /** The boss of the last wave. */
  boss: number;
}

export const FIRE_EVERY = 0.16;
export const POWER_DMG = [1, 1.5, 2, 3, 4, 5, 6.5, 8];
export const POWER_COST = [10, 25, 45, 75, 120, 180, 260];
export const MAX_POWER = POWER_DMG.length;

export const TOWER_DMG = [1, 2, 3.5];
export const TOWER_MAX = TOWER_DMG.length;
export const TOWER_EVERY = 0.45;
export const TOWER_RANGE = 280;
export const MAX_TOWERS = 12;
/** Building next to a tower closer than this upgrades it instead. */
export const TOWER_NEAR = 26;

export const REPAIR_COST = 15;
export const REPAIR_HP = 20;

export interface Kind {
  name: string;
  r: number;
  hp: number;
  coins: number;
  /** How much of the city a crash knocks down. */
  harm: number;
  color: string;
}

export const KINDS: Kind[] = [
  { name: 'scout', r: 15, hp: 2, coins: 2, harm: 6, color: '#5df07a' },
  { name: 'zigzag', r: 15, hp: 3, coins: 3, harm: 8, color: '#c77dff' },
  { name: 'bomber', r: 18, hp: 5, coins: 4, harm: 10, color: '#ff9f1c' },
  { name: 'tank', r: 26, hp: 22, coins: 10, harm: 20, color: '#ff5a5f' },
  { name: 'mothership', r: 58, hp: 160, coins: 40, harm: 50, color: '#3ec1ff' },
  { name: 'splitter', r: 20, hp: 7, coins: 3, harm: 10, color: '#ff6fb5' },
  { name: 'shield ship', r: 19, hp: 11, coins: 6, harm: 12, color: '#7fd4ff' },
  { name: 'hive queen', r: 50, hp: 210, coins: 60, harm: 50, color: '#a6d84a' },
  { name: 'overlord', r: 66, hp: 380, coins: 100, harm: 80, color: '#ff3d5a' },
];
export const BOSS = 4;
const SPLITTER = 5;
export const SHIELD = 6;
export const QUEEN = 7;
export const OVERLORD = 8;
/** The big ones that hover, bomb and turn up at the end of a set of waves. */
export const isBoss = (k: number) => k === BOSS || k === QUEEN || k === OVERLORD;

export const LEVELS: CityLevel[] = [
  { name: 'Little town', note: 'Save the town: beat 5 waves and the mothership.', waves: 5, from: 0, coins: 20, boss: BOSS },
  { name: 'Farm country', note: 'Pink ships split in two when you pop them. 6 waves.', mood: 'dawn', waves: 6, from: 2, coins: 40, boss: BOSS },
  { name: 'Harbor city', note: 'Beat 7 waves in the rain. The hive queen makes more ships!', mood: 'rain', waves: 7, from: 3, coins: 50, boss: QUEEN },
  { name: 'Desert base', note: 'Blue shield ships heal. Hit them fast! 7 waves.', mood: 'sand', waves: 7, from: 5, coins: 80, boss: BOSS },
  { name: 'Ice station', note: '8 waves in a blizzard.', mood: 'blizzard', waves: 8, from: 6, coins: 90, boss: QUEEN },
  { name: 'Storm island', note: '8 waves, two kinds of boss.', mood: 'storm', waves: 8, from: 8, coins: 120, boss: OVERLORD },
  { name: 'Burning capital', note: 'Hold the capital for 10 waves.', mood: 'embers', waves: 10, from: 9, coins: 150, boss: QUEEN },
  { name: 'The Overlord', note: 'Everything they have, for 10 waves. Save Earth!', mood: 'night', waves: 10, from: 11, coins: 200, boss: OVERLORD },
  { name: 'Endless invasion', note: 'They never stop. How many waves can you beat?', waves: 0, from: 0, coins: 20, boss: BOSS },
];
export const levelOf = (i: number) => Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i) || 0)));
const BOMB_HARM = 4;

export enum Phase {
  Play = 0,
  Break = 1,
  Over = 2,
  /** Every wave beaten: the city is saved. */
  Won = 3,
}

/** Things that happened, for sounds and sparks: pop (a UFO blown up), boom (a big one), crash (the city got hit), bomb (a bomb shot down), wave (a new wave), clear (a wave beaten). */
export enum FxKind {
  Pop = 0,
  Boom = 1,
  Crash = 2,
  Bomb = 3,
  Wave = 4,
  Clear = 5,
  Build = 6,
}

interface Ufo {
  id: number;
  k: number;
  x: number;
  y: number;
  bx: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  t: number;
  cd: number;
  /** Seconds since it was last hit. */
  calm: number;
  hoverY: number;
}
interface Bomb {
  id: number;
  x: number;
  y: number;
  vy: number;
}
interface Tower {
  id: number;
  x: number;
  owner: number;
  lvl: number;
  cd: number;
  target: number;
}
export interface Gunner {
  id: number;
  x: number;
  coins: number;
  power: number;
  kills: number;
  earned: number;
  cd: number;
}

/** What every device draws: flat arrays of whole numbers, small enough to send 15 times a second. */
export interface Snap {
  /** id, kind, x, y, hp % */
  u: number[];
  /** id, x, y */
  b: number[];
  /** id, x, owner, level, target id (or -1) */
  tw: number[];
  /** id, x, coins, power, kills */
  g: number[];
  city: number;
  wave: number;
  phase: Phase;
  /** Seconds left in a break. */
  brk: number;
  /** UFOs still to beat in this wave. */
  left: number;
  /** id, x, y, kind, for the last second */
  fx: number[];
}

export type Buy = 'tower' | 'power' | 'repair';

export function towerCostAt(towers: { x: number; owner: number; lvl: number }[], owner: number, x: number): {
  cost: number;
  upgrade: boolean;
} | null {
  const near = towers.find(t => Math.abs(t.x - x) < TOWER_NEAR);
  if (near) return near.lvl >= TOWER_MAX ? null : { cost: 30 * near.lvl, upgrade: true };
  if (towers.length >= MAX_TOWERS) return null;
  return { cost: 20 + 15 * towers.filter(t => t.owner === owner).length, upgrade: false };
}

export const powerCost = (power: number) => (power >= MAX_POWER ? null : POWER_COST[power - 1]);

export const clampX = (x: number) => Math.max(14, Math.min(W - 14, x));

export class Battle {
  ufos: Ufo[] = [];
  bombs: Bomb[] = [];
  towers: Tower[] = [];
  gunners = new Map<number, Gunner>();
  city = CITY_MAX;
  wave = 0;
  phase: Phase = Phase.Break;
  brk = 3;
  private queue: { k: number; at: number }[] = [];
  private clock = 0;
  private nextId = 1;
  private fx: { id: number; x: number; y: number; k: FxKind; t: number }[] = [];
  private rand: () => number;

  constructor(
    ids: number[],
    rand: () => number = Math.random,
    readonly level: CityLevel = LEVELS[LEVELS.length - 1],
  ) {
    this.rand = rand;
    ids.forEach(id => this.addGunner(id));
  }

  addGunner(id: number) {
    if (this.gunners.has(id)) return;
    const slot = this.gunners.size;
    this.gunners.set(id, {
      id,
      x: clampX(W / 2 + (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * 44),
      coins: this.level.coins,
      power: 1,
      kills: 0,
      earned: 0,
      cd: 0,
    });
  }

  removeGunner(id: number) {
    this.gunners.delete(id);
  }

  setX(id: number, x: number) {
    const g = this.gunners.get(id);
    if (g && Number.isFinite(x)) g.x = clampX(x);
  }

  buy(id: number, what: Buy): boolean {
    const g = this.gunners.get(id);
    if (!g || this.phase >= Phase.Over) return false;
    if (what === 'power') {
      const c = powerCost(g.power);
      if (c == null || g.coins < c) return false;
      g.coins -= c;
      g.power++;
    } else if (what === 'repair') {
      if (this.city >= CITY_MAX || g.coins < REPAIR_COST) return false;
      g.coins -= REPAIR_COST;
      this.city = Math.min(CITY_MAX, this.city + REPAIR_HP);
    } else {
      const c = towerCostAt(this.towers, id, g.x);
      if (!c || g.coins < c.cost) return false;
      g.coins -= c.cost;
      const near = this.towers.find(t => Math.abs(t.x - g.x) < TOWER_NEAR);
      if (near) near.lvl++;
      else this.towers.push({ id: this.nextId++, x: g.x, owner: id, lvl: 1, cd: 0, target: -1 });
      this.addFx(g.x, GROUND - 30, FxKind.Build);
    }
    return true;
  }

  private addFx(x: number, y: number, k: FxKind) {
    this.fx.push({ id: this.nextId++, x, y, k, t: this.clock });
  }

  private startWave() {
    this.wave++;
    const n = this.wave + this.level.from;
    const last = this.wave === this.level.waves;
    const P = Math.max(1, this.gunners.size);
    const f = 1 + 0.45 * (P - 1);
    const counts = [
      Math.round((4 + 2 * n) * f),
      n >= 2 ? Math.round((n - 1) * f) : 0,
      n >= 3 ? Math.round(Math.floor((n - 1) / 2) * f) : 0,
      n >= 4 ? Math.round(Math.floor((n - 2) / 3) * f) : 0,
      0,
      n >= 3 ? Math.round(Math.floor(n / 3) * f) : 0,
      n >= 6 ? Math.round(Math.floor((n - 3) / 3) * f) : 0,
    ];
    const total = counts.reduce((a, b) => a + b, 0);
    const span = Math.min(40, 6 + (total * 0.9) / f);
    this.queue = [];
    counts.forEach((c, k) => {
      for (let i = 0; i < c; i++) this.queue.push({ k, at: this.clock + 1 + this.rand() * span });
    });
    // a boss every fifth wave, and the city's own boss in its last one
    if (last || this.wave % 5 === 0) {
      const k = last ? this.level.boss : [BOSS, QUEEN, OVERLORD][Math.floor(this.wave / 5 - 1) % 3];
      for (let i = 0; i < 1 + Math.floor(P / 4); i++) this.queue.push({ k, at: this.clock + 1 + span * (0.3 + 0.3 * i) });
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.phase = Phase.Play;
    this.addFx(W / 2, H / 2, FxKind.Wave);
  }

  private spawn(k: number, from?: { x: number; y: number }) {
    const n = this.wave + this.level.from;
    const P = Math.max(1, this.gunners.size);
    const kind = KINDS[k];
    const hp = kind.hp * (1 + 0.15 * (n - 1)) * (1 + 0.15 * (P - 1));
    const x = from ? Math.max(kind.r, Math.min(W - kind.r, from.x)) : kind.r + this.rand() * (W - 2 * kind.r);
    const side = this.rand() < 0.5 ? -1 : 1;
    const speeds = [Math.min(75, 32 + 3 * n), 16 + n, 30, 11 + n * 0.4, 18, Math.min(60, 26 + 2 * n), Math.min(44, 18 + 1.6 * n), 16, 14];
    this.ufos.push({
      id: this.nextId++,
      k,
      x,
      y: from ? from.y : -kind.r - 10,
      bx: Math.max(40, Math.min(W - 40, x)),
      vx: side * (k === 1 ? 70 + n * 3 : isBoss(k) ? 30 : 45),
      vy: speeds[k],
      hp,
      max: hp,
      t: this.rand() * 6,
      cd: 1.5 + this.rand() * 2,
      calm: 9,
      hoverY: isBoss(k) ? 150 : 170 + this.rand() * 140,
    });
  }

  private damage(u: Ufo, dmg: number, by: number) {
    u.hp -= dmg;
    u.calm = 0;
    if (u.hp > 0) return;
    const kind = KINDS[u.k];
    this.ufos.splice(this.ufos.indexOf(u), 1);
    this.addFx(u.x, u.y, u.k === 3 || isBoss(u.k) ? FxKind.Boom : FxKind.Pop);
    if (u.k === SPLITTER) for (const d of [-22, 22]) this.spawn(0, { x: u.x + d, y: u.y });
    const g = this.gunners.get(by);
    if (g) {
      g.coins += kind.coins;
      g.earned += kind.coins;
      g.kills++;
    }
  }

  /** The lowest UFO or bomb straight above x, which a cannon there would hit. */
  private above(x: number): Ufo | Bomb | null {
    let best: Ufo | Bomb | null = null;
    for (const u of this.ufos) if (Math.abs(u.x - x) < KINDS[u.k].r && u.y > -10 && (!best || u.y > best.y)) best = u;
    for (const b of this.bombs) if (Math.abs(b.x - x) < 9 && (!best || b.y > best.y)) best = b;
    return best;
  }

  step(dt: number) {
    dt = Math.min(dt, 0.1);
    this.clock += dt;
    this.fx = this.fx.filter(f => this.clock - f.t < 1);
    if (this.phase >= Phase.Over) return;

    if (this.phase === Phase.Break) {
      this.brk -= dt;
      if (this.brk <= 0) this.startWave();
    } else {
      while (this.queue.length && this.queue[0].at <= this.clock) this.spawn(this.queue.shift()!.k);
      if (!this.queue.length && !this.ufos.length && !this.bombs.length) {
        this.phase = this.wave === this.level.waves ? Phase.Won : Phase.Break;
        this.brk = 5;
        const bonus = 5 + 2 * this.wave;
        for (const g of this.gunners.values()) {
          g.coins += bonus;
          g.earned += bonus;
        }
        this.addFx(W / 2, H / 2, FxKind.Clear);
        if (this.phase === Phase.Won) return;
      }
    }

    // UFOs fly
    for (const u of this.ufos.slice()) {
      const r = KINDS[u.k].r;
      u.t += dt;
      // shield ships mend themselves when nobody hits them for a while
      u.calm += dt;
      if (u.k === SHIELD && u.calm > 1) u.hp = Math.min(u.max, u.hp + u.max * 0.35 * dt);
      if (u.k === 0 || u.k === SPLITTER) {
        u.y += u.vy * dt;
        u.x = u.bx + Math.sin(u.t * 2) * 28;
      } else if (u.k === 1) {
        u.y += u.vy * dt;
        u.x += u.vx * dt;
        if (u.x < r || u.x > W - r) {
          u.vx = -u.vx;
          u.x = Math.max(r, Math.min(W - r, u.x));
        }
      } else if (u.k === 3 || u.k === SHIELD) {
        u.y += u.vy * dt;
        u.x = u.bx + Math.sin(u.t * 0.7) * 40;
      } else {
        // bombers and motherships come down to a height, then cruise sideways dropping bombs
        if (u.y < u.hoverY) u.y += u.vy * dt;
        else {
          u.y += (isBoss(u.k) ? 2.5 : 3.5) * dt;
          u.x += u.vx * dt;
          if (u.x < r || u.x > W - r) {
            u.vx = -u.vx;
            u.x = Math.max(r, Math.min(W - r, u.x));
          }
          u.cd -= dt;
          if (u.cd <= 0) {
            u.cd = u.k === QUEEN ? 2.6 : u.k === OVERLORD ? 1.9 : u.k === BOSS ? 1.1 : Math.max(1.6, 3.4 - this.wave * 0.1);
            if (u.k === QUEEN) {
              // the queen lays little ships instead of dropping bombs
              if (this.ufos.length < 26) this.spawn(0, { x: u.x + (this.rand() - 0.5) * r, y: u.y + r * 0.5 });
              continue;
            }
            // the overlord drops a spread of three
            const offs = u.k === OVERLORD ? [-0.8, 0, 0.8] : [isBoss(u.k) ? (this.rand() - 0.5) * 1.4 : 0];
            for (const o of offs) this.bombs.push({ id: this.nextId++, x: clampX(u.x + o * r), y: u.y + r * 0.4, vy: 85 + (this.wave + this.level.from) * 2 });
          }
        }
      }
      if (u.y + r * 0.3 >= GROUND - 14) {
        this.ufos.splice(this.ufos.indexOf(u), 1);
        this.hurt(KINDS[u.k].harm, u.x);
      }
    }
    for (const b of this.bombs.slice()) {
      b.y += b.vy * dt;
      if (b.y >= GROUND - 6) {
        this.bombs.splice(this.bombs.indexOf(b), 1);
        this.hurt(BOMB_HARM, b.x);
      }
    }
    if (this.city <= 0) {
      this.city = 0;
      this.phase = Phase.Over;
      return;
    }

    // cannons fire straight up
    for (const g of this.gunners.values()) {
      g.cd -= dt;
      if (g.cd > 0) continue;
      const hit = this.above(g.x);
      if (!hit) {
        g.cd = 0;
        continue;
      }
      g.cd += FIRE_EVERY;
      if (g.cd < 0) g.cd = 0;
      if ('k' in hit) this.damage(hit, POWER_DMG[g.power - 1], g.id);
      else {
        this.bombs.splice(this.bombs.indexOf(hit), 1);
        this.addFx(hit.x, hit.y, FxKind.Bomb);
      }
    }

    // towers zap the lowest UFO in reach
    for (const t of this.towers) {
      const ty = towerTop(t.lvl);
      let best: Ufo | null = null;
      for (const u of this.ufos)
        if (u.y > -5 && Math.hypot(u.x - t.x, u.y - ty) < TOWER_RANGE && (!best || u.y > best.y)) best = u;
      t.target = best ? best.id : -1;
      t.cd -= dt;
      if (t.cd > 0) continue;
      if (!best) {
        t.cd = 0;
        continue;
      }
      t.cd = TOWER_EVERY;
      this.damage(best, TOWER_DMG[t.lvl - 1], t.owner);
    }
  }

  private hurt(n: number, x: number) {
    this.city -= n;
    this.addFx(x, GROUND, FxKind.Crash);
  }

  snapshot(): Snap {
    const r = Math.round;
    const u: number[] = [];
    for (const v of this.ufos) u.push(v.id, v.k, r(v.x), r(v.y), Math.ceil((100 * v.hp) / v.max));
    const b: number[] = [];
    for (const v of this.bombs) b.push(v.id, r(v.x), r(v.y));
    const tw: number[] = [];
    for (const t of this.towers) tw.push(t.id, r(t.x), t.owner, t.lvl, t.target);
    const g: number[] = [];
    for (const v of this.gunners.values()) g.push(v.id, r(v.x), v.coins, v.power, v.kills);
    const fx: number[] = [];
    for (const f of this.fx) fx.push(f.id, r(f.x), r(f.y), f.k);
    return {
      u,
      b,
      tw,
      g,
      city: Math.ceil(this.city),
      wave: this.wave,
      phase: this.phase,
      brk: Math.ceil(this.brk),
      left: this.queue.length + this.ufos.length,
      fx,
    };
  }
}

export const towerTop = (lvl: number) => GROUND - 34 - 8 * lvl;
