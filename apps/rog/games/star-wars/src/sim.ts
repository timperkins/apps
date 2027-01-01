// The battle itself, with no drawing or sound: the city, the four characters,
// their helpers and the computer players. main.ts steps it at 60 Hz and reads
// `events` to know what to draw and play.
//
// Units are world pixels. The street is y = 0 and up is negative.

import type { Mood } from '../../../shared/levels';

export type HeroId = 'roger' | 'derek' | 'kasen' | 'hendrix';
export type Team = 'bad' | 'good';

export const HEROES: HeroId[] = ['roger', 'kasen', 'derek', 'hendrix'];
export const TEAM: Record<HeroId, Team> = { roger: 'bad', kasen: 'bad', derek: 'good', hendrix: 'good' };
export const NAME: Record<HeroId, string> = { roger: 'Roger', kasen: 'Kasen', derek: 'Derek', hendrix: 'Hendrix' };

export const CELL = 40;
export const SKY_TOP = -600;
const GRAVITY = 1700;
/** Blocks a bad guy has to smash for each size of butt slam. */
export const UPGRADE_AT = [14, 50, 100];
export const SLAM_RADIUS = [0, 80, 120, 165];
const SLAM_COOLDOWN = 7;

export interface Level {
  name: string;
  /** Building count and tallest building, in blocks. */
  buildings: number;
  tallest: number;
  /** Knockouts the good guys need, by which side the player is on. */
  lives: Record<Team, number>;
  /** Most robot helpers on the street at once. */
  bots: number;
  botsShoot: boolean;
  /** How sharp the other side plays, 0 to 1. */
  skill: number;
  /** Which planet's colors it has, and its weather. */
  look: number;
  mood?: Mood;
  /** Giant robots that march in to smash the city, most at once. */
  giants?: number;
}

export const LEVELS: Level[] = [
  { name: 'Sandy Town', buildings: 9, tallest: 6, lives: { good: 4, bad: 5 }, bots: 1, botsShoot: false, skill: 0.1, look: 0 },
  { name: 'Ice City', buildings: 10, tallest: 7, lives: { good: 5, bad: 5 }, bots: 2, botsShoot: true, skill: 0.25, look: 1 },
  { name: 'Neon City', buildings: 11, tallest: 8, lives: { good: 6, bad: 5 }, bots: 3, botsShoot: true, skill: 0.4, look: 2 },
  { name: 'Lava Base', buildings: 12, tallest: 9, lives: { good: 7, bad: 5 }, bots: 4, botsShoot: true, skill: 0.6, look: 3 },
  { name: 'Jungle Moon', buildings: 12, tallest: 7, lives: { good: 7, bad: 6 }, bots: 4, botsShoot: true, skill: 0.5, look: 4, mood: 'rain' },
  { name: 'Giant Desert', buildings: 12, tallest: 8, lives: { good: 7, bad: 6 }, bots: 3, botsShoot: true, skill: 0.55, look: 0, mood: 'sand', giants: 1 },
  { name: 'Swamp World', buildings: 13, tallest: 8, lives: { good: 8, bad: 6 }, bots: 5, botsShoot: true, skill: 0.65, look: 5, mood: 'fog' },
  { name: 'Blizzard Base', buildings: 13, tallest: 9, lives: { good: 7, bad: 7 }, bots: 4, botsShoot: true, skill: 0.7, look: 1, mood: 'blizzard', giants: 2 },
  { name: 'Storm City', buildings: 14, tallest: 10, lives: { good: 8, bad: 7 }, bots: 5, botsShoot: true, skill: 0.75, look: 2, mood: 'storm', giants: 1 },
  { name: 'The Dark Star', buildings: 15, tallest: 11, lives: { good: 8, bad: 7 }, bots: 6, botsShoot: true, skill: 0.85, look: 6, giants: 2 },
];

/** The bad guys win once this share of the blocks is gone. */
export const SMASH_GOAL = 0.7;

export interface Cell {
  hp: number;
  look: number;
  /** How far above its resting place it still is, while the stack falls. */
  drop: number;
  vy: number;
}

export interface Building {
  x: number;
  cols: Cell[][];
  rows: number;
  color: number;
  roof: number;
  roofOn: boolean;
}

export interface Input {
  mx: number;
  my: number;
  attack: boolean;
  jump: boolean;
  power: boolean;
}

export interface Hero {
  id: HeroId;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  maxHp: number;
  /** Seconds until back in the battle; 0 when playing. */
  ko: number;
  /** Floating down on a parachute. */
  chute: boolean;
  grounded: boolean;
  attackT: number;
  attackCd: number;
  powerCd: number;
  safe: number;
  stun: number;
  hurt: number;
  smashed: number;
  butt: number;
  slam: '' | 'up' | 'hang' | 'down' | 'sit';
  slamT: number;
  run: number;
  input: Input;
  jumpHeld: boolean;
  think: number;
  goalX: number;
  goalY: number;
}

export interface Bot {
  x: number;
  y: number;
  vy: number;
  face: 1 | -1;
  hp: number;
  /** A giant: 2.4 times the size, with a lot more armor. */
  big: boolean;
  hitCd: number;
  shootCd: number;
  hurt: number;
  run: number;
  stun: number;
  dead: boolean;
}

export interface Shot {
  kind: 'laser' | 'blob' | 'blade' | 'bomb' | 'megabomb' | 'missile';
  team: Team;
  owner: HeroId | 'bot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dead: boolean;
}

export interface Heart {
  x: number;
  y: number;
  t: number;
}

export type GameEvent =
  | { type: 'block'; x: number; y: number; color: number }
  | { type: 'crack' | 'laser' | 'throw' | 'blade' | 'slice' | 'missile' | 'deflect' | 'jump' | 'heal' | 'botDown' | 'blob' | 'spark'; x: number; y: number }
  | { type: 'swing' | 'hurt' | 'ko' | 'back' | 'boing' | 'whistle'; x: number; y: number; hero: HeroId }
  | { type: 'boom'; x: number; y: number; r: number }
  | { type: 'slam'; x: number; y: number; r: number; hero: HeroId; level: number }
  | { type: 'upgrade'; x: number; y: number; hero: HeroId; level: number }
  | { type: 'roof'; x: number; y: number; building: number }
  | { type: 'end'; winner: Team };

const MAX_HP: Record<HeroId, number> = { roger: 22, kasen: 18, derek: 12, hendrix: 14 };
const SPEED: Record<HeroId, number> = { roger: 270, kasen: 320, derek: 400, hendrix: 310 };
const ATTACK_CD: Record<HeroId, number> = { roger: 0.38, kasen: 0.42, derek: 0.17, hendrix: 0.5 };

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export class Battle {
  readonly level: Level;
  readonly player: HeroId;
  width = 0;
  buildings: Building[] = [];
  heroes: Hero[] = [];
  bots: Bot[] = [];
  shots: Shot[] = [];
  hearts: Heart[] = [];
  events: GameEvent[] = [];
  time = 0;
  total = 0;
  gone = 0;
  lives: number;
  winner: Team | null = null;
  private botTimer = 5;
  private heartTimer = 12;

  constructor(
    readonly levelIndex: number,
    player: HeroId,
  ) {
    this.level = LEVELS[levelIndex];
    this.player = player;
    this.lives = this.level.lives[TEAM[player]];
    this.buildCity();
    const w = this.width;
    this.heroes = [
      this.makeHero('roger', w * 0.5 - 300),
      this.makeHero('kasen', w * 0.5 + 300),
      this.makeHero('derek', w * 0.5 - 60),
      this.makeHero('hendrix', w * 0.5 + 60),
    ];
  }

  get me(): Hero {
    return this.hero(this.player);
  }

  hero(id: HeroId): Hero {
    return this.heroes.find((h) => h.id === id)!;
  }

  /** 1 is a whole city, 0 means the bad guys have won. */
  get cityHealth(): number {
    return clamp(1 - this.gone / this.total / SMASH_GOAL, 0, 1);
  }

  private buildCity(): void {
    let x = 260;
    for (let i = 0; i < this.level.buildings; i++) {
      const cols = 3 + Math.floor(Math.random() * 3);
      const rows = 3 + Math.floor(Math.random() * (this.level.tallest - 2));
      const b: Building = {
        x,
        rows,
        color: i % 4,
        roof: Math.floor(Math.random() * 4),
        roofOn: true,
        cols: Array.from({ length: cols }, () =>
          Array.from({ length: rows }, () => ({ hp: 2, look: Math.floor(Math.random() * 4), drop: 0, vy: 0 })),
        ),
      };
      this.total += cols * rows;
      this.buildings.push(b);
      x += cols * CELL + 60 + Math.random() * 70;
    }
    this.width = x + 200;
  }

  private makeHero(id: HeroId, x: number): Hero {
    return {
      id,
      team: TEAM[id],
      x,
      y: id === 'derek' ? -430 : 0,
      vx: 0,
      vy: 0,
      face: 1,
      hp: MAX_HP[id],
      maxHp: MAX_HP[id],
      ko: 0,
      chute: false,
      grounded: id !== 'derek',
      attackT: 0,
      attackCd: 0.5,
      powerCd: 2,
      safe: 1,
      stun: 0,
      hurt: 0,
      smashed: 0,
      butt: 0,
      slam: '',
      slamT: 0,
      run: 0,
      input: { mx: 0, my: 0, attack: false, jump: false, power: false },
      jumpHeld: false,
      think: Math.random(),
      goalX: x,
      goalY: -400,
    };
  }

  step(dt: number): void {
    this.time += dt;
    for (const h of this.heroes) {
      if (this.winner) h.input = { mx: 0, my: 0, attack: false, jump: false, power: false };
      else if (h.id !== this.player) this.think(h, dt);
      this.stepHero(h, dt);
    }
    this.stepBots(dt);
    this.stepShots(dt);
    this.stepCells(dt);
    this.stepHearts(dt);
    if (!this.winner) {
      if (this.cityHealth <= 0) this.finish('bad');
      else if (this.lives <= 0) this.finish('good');
    }
  }

  private finish(winner: Team): void {
    this.winner = winner;
    this.events.push({ type: 'end', winner });
  }

  // ---- The city ----

  private stepCells(dt: number): void {
    for (const b of this.buildings) {
      for (const col of b.cols) {
        for (const c of col) {
          if (c.drop <= 0) continue;
          c.vy += 1500 * dt;
          c.drop -= c.vy * dt;
          if (c.drop <= 0) {
            c.drop = 0;
            c.vy = 0;
          }
        }
      }
    }
  }

  /** The column under a world x, if any. */
  private columnAt(x: number): { b: Building; col: Cell[]; cx: number } | null {
    for (const b of this.buildings) {
      const i = Math.floor((x - b.x) / CELL);
      if (i >= 0 && i < b.cols.length) return { b, col: b.cols[i], cx: b.x + (i + 0.5) * CELL };
    }
    return null;
  }

  private roofY(x: number): number {
    const c = this.columnAt(x);
    if (!c || !c.col.length) return 0;
    return -c.col.length * CELL - c.col[c.col.length - 1].drop;
  }

  /** Hits every block for which `test` returns damage above 0. */
  private damageBlocks(test: (x: number, y: number) => number, by: Hero | null): number {
    if (this.winner) return 0;
    let broken = 0;
    this.buildings.forEach((b, bi) => {
      b.cols.forEach((col, i) => {
        const x = b.x + (i + 0.5) * CELL;
        // From the top, so removing a block doesn't move the ones still to check.
        for (let r = col.length - 1; r >= 0; r--) {
          const c = col[r];
          const y = -(r + 0.5) * CELL - c.drop;
          const dmg = test(x, y);
          if (dmg <= 0) continue;
          c.hp -= dmg;
          if (c.hp > 0) {
            this.events.push({ type: 'crack', x, y });
            continue;
          }
          col.splice(r, 1);
          for (let k = r; k < col.length; k++) col[k].drop += CELL;
          broken++;
          this.gone++;
          this.events.push({ type: 'block', x, y, color: b.color });
          if (b.roofOn) {
            b.roofOn = false;
            this.events.push({ type: 'roof', x: b.x + (b.cols.length * CELL) / 2, y: -b.rows * CELL, building: bi });
          }
        }
      });
    });
    if (by && broken) {
      by.smashed += broken;
      while (by.butt < 3 && by.smashed >= this.upgradeAt(by)) {
        by.butt++;
        by.powerCd = 0;
        this.events.push({ type: 'upgrade', x: by.x, y: by.y - 60, hero: by.id, level: by.butt });
      }
    }
    return broken;
  }

  /** Blocks this bad guy has to smash for the next upgrade. */
  upgradeAt(h: Hero): number {
    // When you play a good guy, the first butt slam comes early so you always get to see it.
    if (h.butt === 0 && TEAM[this.player] === 'good') return 7;
    return UPGRADE_AT[Math.min(h.butt, 2)];
  }

  // ---- Characters ----

  private stepHero(h: Hero, dt: number): void {
    h.attackT = Math.max(0, h.attackT - dt);
    h.attackCd = Math.max(0, h.attackCd - dt);
    h.powerCd = Math.max(0, h.powerCd - dt);
    h.safe = Math.max(0, h.safe - dt);
    h.hurt = Math.max(0, h.hurt - dt);
    if (h.ko > 0) {
      // Tumble out of the battle, then come back from the sky.
      h.vy += GRAVITY * 0.6 * dt;
      h.y = Math.min(0, h.y + h.vy * dt);
      h.x += h.vx * dt;
      if (h.y >= 0) h.vx *= 0.9;
      h.ko -= dt;
      if (h.ko <= 0) this.comeBack(h);
      return;
    }
    if (h.stun > 0) h.stun -= dt;
    const inp = h.stun > 0 ? { mx: 0, my: 0, attack: false, jump: false, power: false } : h.input;
    if (h.id === 'derek') this.stepFlyer(h, inp, dt);
    else this.stepWalker(h, inp, dt);
    h.x = clamp(h.x, 40, this.width - 40);
    if (inp.attack && h.attackCd <= 0 && !h.slam && !h.chute) this.attack(h);
    if (inp.power && h.powerCd <= 0 && !h.slam && !h.chute) this.power(h);
    h.jumpHeld = inp.jump;
  }

  private comeBack(h: Hero): void {
    h.ko = 0;
    h.hp = h.maxHp;
    h.vx = 0;
    h.vy = 0;
    h.safe = 2.5;
    h.stun = 0;
    h.slam = '';
    h.x = clamp(h.x + (Math.random() - 0.5) * 500, 120, this.width - 120);
    h.y = SKY_TOP - 60;
    h.chute = h.id !== 'derek';
    this.events.push({ type: 'back', x: h.x, y: h.y, hero: h.id });
  }

  private stepFlyer(h: Hero, inp: Input, dt: number): void {
    const s = SPEED.derek;
    h.vx += (inp.mx * s - h.vx) * Math.min(1, 7 * dt);
    h.vy += (inp.my * s * 0.8 - h.vy) * Math.min(1, 7 * dt);
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    if (h.y < SKY_TOP + 60) h.y += (SKY_TOP + 60 - h.y) * Math.min(1, 6 * dt);
    // The ship stays in the sky, above the street.
    if (h.y > -190) h.y = -190;
    if (Math.abs(inp.mx) > 0.2) h.face = inp.mx > 0 ? 1 : -1;
  }

  private stepWalker(h: Hero, inp: Input, dt: number): void {
    if (h.slam) {
      this.stepSlam(h, inp, dt);
      return;
    }
    const speed = SPEED[h.id];
    const grip = h.grounded ? 12 : 5;
    if (h.stun <= 0) h.vx += (inp.mx * speed - h.vx) * Math.min(1, grip * dt);
    else h.vx *= Math.exp(-2.5 * dt);
    if (Math.abs(inp.mx) > 0.2) h.face = inp.mx > 0 ? 1 : -1;
    if (inp.jump && !h.jumpHeld && h.grounded) {
      h.vy = -760;
      h.grounded = false;
      this.events.push({ type: 'jump', x: h.x, y: h.y });
    }
    h.x += h.vx * dt;
    h.run += Math.abs(h.vx) * dt;
    const before = h.y;
    h.vy += GRAVITY * dt;
    if (h.chute) h.vy = Math.min(h.vy, 330);
    h.y += h.vy * dt;
    // Roofs hold you from above only; pressing down drops through them.
    const roof = inp.my > 0.6 ? 0 : this.roofY(h.x);
    h.grounded = false;
    if (h.vy >= 0 && before <= roof + 14 && h.y >= roof) this.land(h, roof);
    if (h.y >= 0) this.land(h, 0);
  }

  private land(h: Hero, y: number): void {
    h.y = y;
    h.vy = 0;
    h.grounded = true;
    h.chute = false;
  }

  private stepSlam(h: Hero, inp: Input, dt: number): void {
    h.slamT += dt;
    h.safe = 0.3;
    h.grounded = false;
    if (h.slam === 'up') {
      h.vy += GRAVITY * dt;
      h.y += h.vy * dt;
      h.x += inp.mx * 330 * dt;
      const derek = this.hero('derek');
      if (!derek.ko && Math.hypot(derek.x - h.x, derek.y - (h.y - 40)) < 70) this.hurt(derek, 3, h.x);
      if (h.vy >= 0) {
        h.slam = 'hang';
        h.slamT = 0;
        this.events.push({ type: 'whistle', x: h.x, y: h.y, hero: h.id });
      }
    } else if (h.slam === 'hang') {
      h.x += inp.mx * 330 * dt;
      // The computer hangs longer, so the good guys can run out of the way.
      if (h.slamT > (h.id === this.player ? 0.35 : 0.7)) {
        h.slam = 'down';
        h.vy = 900;
      }
    } else if (h.slam === 'down') {
      h.vy = Math.min(1700, h.vy + 4000 * dt);
      h.y += h.vy * dt;
      h.x += inp.mx * 120 * dt;
      const r = SLAM_RADIUS[h.butt] * 0.6;
      this.damageBlocks((x, y) => (Math.abs(x - h.x) < r && y > h.y - 60 && y < h.y + 30 ? 2 : 0), h);
      if (h.y >= 0) {
        h.y = 0;
        h.vy = 0;
        h.slam = 'sit';
        h.slamT = 0;
        const R = SLAM_RADIUS[h.butt];
        this.damageBlocks((x, y) => (Math.abs(x - h.x) < R ? (y > -CELL * 2.2 ? 2 : 1) : 0), h);
        for (const e of this.heroes) {
          if (e.team !== h.team && e.id !== 'derek' && !e.ko && Math.abs(e.x - h.x) < R + 20 && e.y > -130) {
            this.hurt(e, 4, h.x);
            e.stun = 1;
            e.vy = -600;
          }
        }
        this.events.push({ type: 'slam', x: h.x, y: 0, r: R, hero: h.id, level: h.butt });
      }
    } else if (h.slamT > 0.55) {
      h.slam = '';
      h.vy = -260;
    }
  }

  private attack(h: Hero): void {
    h.attackCd = ATTACK_CD[h.id];
    h.attackT = 0.24;
    if (h.id === 'derek') {
      const t = this.nearestFoe(h, 760);
      let dx = h.face * 0.55;
      let dy = 1;
      if (t) {
        dx = t.x - h.x;
        dy = t.y - 40 - h.y;
        // A spread, so standing still isn't the only way to get hit.
        dx += (Math.random() - 0.5) * 50;
      }
      const d = Math.hypot(dx, dy) || 1;
      this.shots.push({ kind: 'laser', team: 'good', owner: 'derek', x: h.x + (dx / d) * 40, y: h.y + (dy / d) * 30, vx: (dx / d) * 950, vy: (dy / d) * 950, life: 1.4, dead: false });
      this.events.push({ type: 'laser', x: h.x, y: h.y });
    } else if (h.id === 'kasen') {
      this.throwBlade(h);
    } else if (h.id === 'hendrix') {
      this.throwBomb(h, 'bomb');
    } else {
      this.swing(h);
    }
  }

  private swing(h: Hero): void {
    this.events.push({ type: 'swing', x: h.x, y: h.y, hero: h.id });
    const reach = 96;
    const front = (x: number, extra = 0): boolean => {
      const d = (x - h.x) * h.face;
      return d > -34 - extra && d < reach + extra;
    };
    for (const e of this.heroes) {
      if (e.team !== h.team && !e.ko && front(e.x) && Math.abs(e.y - h.y) < 95) this.hurt(e, 2, h.x);
    }
    // The laser sword knocks laser shots back where they came from.
    for (const s of this.shots) {
      if (s.team !== h.team && s.kind === 'laser' && front(s.x, 30) && Math.abs(s.y - (h.y - 45)) < 85) {
        s.team = h.team;
        s.owner = h.id;
        const back = this.nearestFoe(h, 900);
        const d = back ? Math.hypot(back.x - s.x, back.y - s.y) || 1 : 1;
        const v = Math.max(700, Math.hypot(s.vx, s.vy));
        s.vx = back ? ((back.x - s.x) / d) * v : -s.vx;
        s.vy = back ? ((back.y - s.y) / d) * v : -s.vy;
        s.life = 1.5;
        this.events.push({ type: 'deflect', x: s.x, y: s.y });
      }
    }
    // Smash the closest column that still has blocks at sword height.
    let best = Infinity;
    let at = 0;
    for (const b of this.buildings) {
      b.cols.forEach((col, i) => {
        const x = b.x + (i + 0.5) * CELL;
        const top = -col.length * CELL;
        if (!front(x) || !col.length || top > h.y + 10) return;
        const d = Math.abs(x - (h.x + h.face * 25));
        if (d < best) {
          best = d;
          at = x;
        }
      });
    }
    if (best < Infinity) {
      const down = h.y < -10 ? 45 : 0;
      this.damageBlocks((x, y) => (Math.abs(x - at) < 5 && y > h.y - 95 && y < h.y + down ? 1 : 0), h);
    }
  }

  /** Kasen's spinning laser sword: at Derek if he's close, or else at a building. */
  private throwBlade(h: Hero): void {
    const from = { x: h.x + h.face * 20, y: h.y - 50 };
    let tx = h.x + h.face * 260;
    let ty = h.y - 60;
    const derek = this.hero('derek');
    const ahead = (x: number): boolean => (x - h.x) * h.face > -60;
    if (!derek.ko && derek.safe <= 0 && ahead(derek.x) && Math.hypot(derek.x - h.x, derek.y - h.y) < 430) {
      tx = derek.x + derek.vx * 0.3;
      ty = derek.y;
    } else {
      let best = 300;
      for (const b of this.buildings) {
        b.cols.forEach((col, i) => {
          const x = b.x + (i + 0.5) * CELL;
          const d = (x - h.x) * h.face;
          if (col.length && d > -20 && d < best) {
            best = d;
            tx = x;
            ty = -Math.min(col.length - 0.5, 1.5) * CELL;
          }
        });
      }
    }
    const d = Math.hypot(tx - from.x, ty - from.y) || 1;
    this.shots.push({
      kind: 'blade', team: 'bad', owner: 'kasen', x: from.x, y: from.y,
      vx: ((tx - from.x) / d) * 760, vy: ((ty - from.y) / d) * 760, life: d / 760 + 0.03, dead: false,
    });
    this.events.push({ type: 'blade', x: h.x, y: h.y });
  }

  /** Hendrix's bombs fly in an arc to the closest bad guy. They never hurt buildings. */
  private throwBomb(h: Hero, kind: 'bomb' | 'megabomb'): void {
    const from = { x: h.x + h.face * 14, y: h.y - 80 };
    const foe = this.nearestFoe(h, 520);
    const tx = foe ? foe.x : h.x + h.face * 280;
    const ty = foe ? foe.y - 30 : -20;
    if (foe) h.face = foe.x >= h.x ? 1 : -1;
    // Pick the flight time from the distance, then solve the arc for it.
    const t = clamp(Math.hypot(tx - from.x, ty - from.y) / 560, 0.4, 0.8);
    this.shots.push({
      kind, team: 'good', owner: 'hendrix', x: from.x, y: from.y,
      vx: (tx - from.x) / t, vy: (ty - from.y) / t - 0.5 * 1100 * t, life: t + 0.3, dead: false,
    });
    this.events.push({ type: 'throw', x: h.x, y: h.y });
  }

  private power(h: Hero): void {
    if (h.team === 'bad') {
      if (!h.butt) return;
      h.powerCd = SLAM_COOLDOWN;
      h.slam = 'up';
      h.slamT = 0;
      h.vy = -1180 + Math.min(300, -h.y);
      this.events.push({ type: 'boing', x: h.x, y: h.y, hero: h.id });
    } else if (h.id === 'derek') {
      h.powerCd = 6;
      this.shots.push({ kind: 'missile', team: 'good', owner: 'derek', x: h.x, y: h.y + 25, vx: h.vx * 0.5, vy: 200, life: 3, dead: false });
      this.events.push({ type: 'missile', x: h.x, y: h.y });
    } else {
      h.powerCd = 6;
      h.attackT = 0.3;
      this.throwBomb(h, 'megabomb');
    }
  }

  private hurt(h: Hero, dmg: number, fromX: number): void {
    if (h.ko || h.safe > 0 || this.winner) return;
    // The player can take a bit more than the computer can.
    h.hp -= h.id === this.player ? dmg * (0.5 + this.level.skill * 0.3) : dmg;
    h.hurt = 0.25;
    const away = Math.sign(h.x - fromX) || 1;
    if (dmg > 1) h.vx += away * 240;
    this.events.push({ type: 'hurt', x: h.x, y: h.y - 45, hero: h.id });
    if (h.hp > 0) return;
    h.hp = 0;
    h.ko = h.id === this.player ? 2.5 : 4;
    h.vx = away * 260;
    h.vy = h.id === 'derek' ? 0 : -650;
    h.slam = '';
    h.grounded = false;
    if (h.team === 'bad') this.lives--;
    this.events.push({ type: 'ko', x: h.x, y: h.y - 45, hero: h.id });
  }

  private hurtBot(b: Bot, dmg: number): void {
    if (b.dead) return;
    b.hp -= dmg;
    b.hurt = 0.2;
    if (b.hp > 0) return;
    b.dead = true;
    this.events.push({ type: 'botDown', x: b.x, y: b.y - 25 });
  }

  /** The closest foe to shoot at. The good guys go for Roger and Kasen before robots. */
  private nearestFoe(h: Hero, range: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bd = range;
    for (const e of this.heroes) {
      if (e.team === h.team || e.ko || e.slam) continue;
      const d = Math.hypot(e.x - h.x, e.y - h.y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (h.team === 'good') {
      for (const b of this.bots) {
        const d = Math.hypot(b.x - h.x, b.y - h.y) + 120;
        if (d < bd) {
          bd = d;
          best = b;
        }
      }
    }
    return best;
  }

  // ---- Shots, robots and hearts ----

  private stepShots(dt: number): void {
    for (const s of this.shots) {
      s.life -= dt;
      if (s.kind === 'bomb' || s.kind === 'megabomb') s.vy += 1100 * dt;
      if (s.kind === 'missile') {
        const t = this.nearestFoe({ ...this.hero('derek'), x: s.x, y: s.y }, 900);
        if (t) {
          const d = Math.hypot(t.x - s.x, t.y - 35 - s.y) || 1;
          s.vx += (((t.x - s.x) / d) * 620 - s.vx) * Math.min(1, 5 * dt);
          s.vy += (((t.y - 35 - s.y) / d) * 620 - s.vy) * Math.min(1, 5 * dt);
        } else {
          s.vy += 600 * dt;
        }
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      let hit = s.y > 0 || s.life <= 0;
      for (const h of this.heroes) {
        if (h.team === s.team || h.ko || h.slam || hit) continue;
        const hy = h.id === 'derek' ? h.y : h.y - 42;
        if (Math.abs(s.x - h.x) < 34 && Math.abs(s.y - hy) < 46) {
          hit = true;
          if (s.kind === 'laser' || s.kind === 'blob') this.hurt(h, 1, s.x);
        }
      }
      if (s.team === 'good') {
        for (const b of this.bots) {
          if (!hit && Math.abs(s.x - b.x) < (b.big ? 55 : 28) && Math.abs(s.y - (b.y - (b.big ? 62 : 25))) < (b.big ? 74 : 32)) {
            hit = true;
            if (s.kind === 'laser') this.hurtBot(b, 1);
          }
        }
      }
      if (!hit) continue;
      s.dead = true;
      if (s.kind === 'bomb') this.explode(s, 80, 2);
      else if (s.kind === 'megabomb') this.explode(s, 190, 5);
      else if (s.kind === 'blade') this.explode(s, 58, 2);
      else if (s.kind === 'missile') this.explode(s, 110, 5);
      else if (s.life > 0) this.events.push({ type: 'spark', x: s.x, y: Math.min(0, s.y) });
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  private explode(s: Shot, r: number, dmg: number): void {
    if (s.kind === 'blade') this.events.push({ type: 'slice', x: s.x, y: s.y });
    else this.events.push({ type: 'boom', x: s.x, y: s.y, r });
    for (const h of this.heroes) {
      const hy = h.id === 'derek' ? h.y : h.y - 42;
      if (h.team !== s.team && !h.slam && Math.hypot(h.x - s.x, hy - s.y) < r + 20) {
        this.hurt(h, dmg, s.x);
        if (s.kind === 'megabomb' && !h.ko && h.hurt > 0) {
          h.stun = 1.3;
          h.vy = -520;
        }
      }
    }
    if (s.team === 'good') {
      for (const b of this.bots) if (Math.hypot(b.x - s.x, b.y - (b.big ? 60 : 25) - s.y) < r + (b.big ? 45 : 15)) this.hurtBot(b, dmg);
    } else {
      const by = s.owner === 'bot' ? null : this.hero(s.owner);
      this.damageBlocks((x, y) => {
        const d = Math.hypot(x - s.x, y - s.y);
        return d < r * 0.4 ? 2 : d < r ? 1 : 0;
      }, by);
    }
  }

  private stepBots(dt: number): void {
    this.botTimer -= dt;
    if (this.botTimer <= 0 && !this.winner) {
      this.botTimer = 7;
      const giant = this.bots.filter((b) => b.big).length < (this.level.giants ?? 0) && Math.random() < 0.6;
      if (giant || this.bots.length < this.level.bots) {
        this.bots.push({ x: 100 + Math.random() * (this.width - 200), y: SKY_TOP - 40, vy: 0, face: 1, hp: giant ? 14 : 2, big: giant, hitCd: 1, shootCd: 3, hurt: 0, run: 0, stun: 0, dead: false });
      }
    }
    const derek = this.hero('derek');
    for (const b of this.bots) {
      b.hurt = Math.max(0, b.hurt - dt);
      b.hitCd -= dt;
      b.shootCd -= dt;
      if (b.y < 0) {
        b.vy = Math.min(420, b.vy + 900 * dt);
        b.y = Math.min(0, b.y + b.vy * dt);
        continue;
      }
      if (this.winner) continue;
      const goal = this.nearestColumn(b.x);
      if (goal !== null) {
        const d = goal - b.x;
        if (Math.abs(d) > 30) {
          b.face = d > 0 ? 1 : -1;
          const pace = b.big ? 45 : 90;
          b.x += b.face * pace * dt;
          b.run += pace * dt * (b.big ? 0.5 : 1);
        } else if (b.hitCd <= 0) {
          b.hitCd = 1.5;
          this.damageBlocks((x, y) => (b.big ? Math.abs(x - goal) < CELL * 1.2 && y > -CELL * 3 : Math.abs(x - goal) < 5 && y > -CELL) ? 1 : 0, null);
          if (b.big) this.events.push({ type: 'boom', x: goal, y: -50, r: 60 });
        }
      }
      if (this.level.botsShoot && b.shootCd <= 0 && !derek.ko && Math.abs(derek.x - b.x) < 500) {
        b.shootCd = 3.6 - this.level.skill;
        const dx = derek.x - b.x;
        const dy = derek.y - (b.y - 45);
        const d = Math.hypot(dx, dy) || 1;
        this.shots.push({ kind: 'blob', team: 'bad', owner: 'bot', x: b.x, y: b.y - (b.big ? 110 : 50), vx: (dx / d) * 300, vy: (dy / d) * 300, life: 2.6, dead: false });
        this.events.push({ type: 'blob', x: b.x, y: b.y - 50 });
      }
    }
    this.bots = this.bots.filter((b) => !b.dead);
  }

  private stepHearts(dt: number): void {
    this.heartTimer -= dt;
    if (this.heartTimer <= 0 && !this.winner) {
      this.heartTimer = 13;
      this.hearts.push({ x: clamp(this.me.x + (Math.random() - 0.5) * 700, 80, this.width - 80), y: SKY_TOP, t: 0 });
    }
    this.hearts = this.hearts.filter((p) => {
      p.t += dt;
      p.y = Math.min(-26, p.y + 85 * dt);
      for (const h of this.heroes) {
        const hy = h.id === 'derek' ? h.y : h.y - 40;
        // Only the player is after hearts, so the computer never grabs one by luck.
        if (h.id !== this.player || h.ko || Math.hypot(h.x - p.x, hy - p.y) > 62) continue;
        h.hp = Math.min(h.maxHp, h.hp + 5);
        this.events.push({ type: 'heal', x: p.x, y: p.y });
        return false;
      }
      return p.t < 20;
    });
  }

  private nearestColumn(x: number): number | null {
    let best: number | null = null;
    for (const b of this.buildings) {
      b.cols.forEach((col, i) => {
        const cx = b.x + (i + 0.5) * CELL;
        if (col.length && (best === null || Math.abs(cx - x) < Math.abs(best - x))) best = cx;
      });
    }
    return best;
  }

  // ---- Computer players ----

  private think(h: Hero, dt: number): void {
    const inp = h.input;
    inp.jump = false;
    inp.power = false;
    if (h.ko) return;
    // Helpers on the player's own side stay fairly gentle, so the player matters.
    const ally = h.team === TEAM[this.player];
    const skill = ally ? 0.1 : this.level.skill;
    h.think -= dt;
    const decide = h.think <= 0;
    if (decide) h.think = 0.45 + Math.random() * 0.5;

    if (h.id === 'derek') {
      const foes = this.heroes.filter((e) => e.team === 'bad' && !e.ko);
      const t = foes.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      if (decide) {
        h.goalX = (t ? t.x : this.width / 2) + (Math.random() - 0.5) * 420;
        h.goalY = -330 - Math.random() * 170;
        inp.attack = !!t && Math.abs(t.x - h.x) < 420 && Math.random() < 0.3 + skill * 0.4;
        inp.power = !!t && Math.random() < 0.04 + skill * 0.1;
      }
      // One shot now and then, not a stream.
      if (inp.attack && h.attackCd <= 0 && Math.random() < 0.9) h.attackCd = 0.5 - skill * 0.25;
      inp.mx = clamp((h.goalX - h.x) / 120, -1, 1) * 0.75;
      inp.my = clamp((h.goalY - h.y) / 80, -1, 1) * 0.7;
      return;
    }

    if (h.id === 'hendrix') {
      const foes: { x: number; y: number }[] = this.heroes.filter((e) => e.team === 'bad' && !e.ko && !e.slam);
      foes.push(...this.bots);
      const t = foes.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      inp.mx = 0;
      inp.attack = false;
      if (!t) return;
      const d = t.x - h.x;
      // Close enough to throw, not so close that Roger's sword reaches.
      if (Math.abs(d) > 280) inp.mx = Math.sign(d) * (0.55 + skill * 0.35);
      else if (Math.abs(d) < 130) inp.mx = -Math.sign(d) * 0.6;
      inp.attack = decide && Math.abs(d) < 420 && Math.random() < 0.4 + skill * 0.5;
      inp.power = decide && Math.abs(d) < 380 && Math.random() < 0.05 + skill * 0.12;
      return;
    }

    // Roger and Kasen: go to the closest building and smash it.
    const goal = this.nearestColumn(h.x);
    inp.mx = 0;
    inp.attack = false;
    if (goal === null) return;
    const d = goal - h.x;
    const near = h.id === 'kasen' ? 150 : 45;
    if (Math.abs(d) > near) inp.mx = Math.sign(d) * 0.8;
    else if (decide) h.face = d >= 0 ? 1 : -1;
    const hendrix = this.hero('hendrix');
    if (decide && !hendrix.ko && Math.abs(hendrix.x - h.x) < 100 && Math.random() < 0.5) h.face = hendrix.x > h.x ? 1 : -1;
    inp.attack = decide && Math.abs(d) <= near + 20 && Math.random() < 0.42 + skill * 0.4;
    if (decide && h.butt > 0 && Math.abs(d) < 60) inp.power = Math.random() < 0.3 + skill * 0.4;
    if (decide && Math.random() < 0.08) inp.jump = true;
  }
}
