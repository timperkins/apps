// The snowball fight itself: the field, the forts, the snowballs and the bots.
// One device runs a World (solo, or the host of a room). Everyone moves their own kid and
// sends where they are; the World decides what every snowball hits and sends snapshots back.

import type { Stage } from '../../../shared/levels';

/** The field is W x H cells. Blue (team 0) has the bottom half, Red (team 1) the top half. */
export const W = 12;
export const H = 20;
export const MID = H / 2;
/** Kid radius, in cells. */
export const R = 0.36;
export const SPEED = 4.2;
export const BALL_SPEED = 12;
export const BALL_R = 0.15;
/** Seconds between throws. */
export const COOLDOWN = 0.5;
export const HP = 3;
export const BLOCK_HP = 3;
export const BUILD_TIME = 20;
export const FIGHT_TIME = 90;
export const ROUND_BREAK = 3.5;
/** Snow blocks each kid gets to build with before the fight. */
export const BUILD_STOCK = 10;
/** During the fight you scoop up a new block every REFILL seconds, up to FIGHT_STOCK. */
export const FIGHT_STOCK = 3;
export const REFILL = 6;
/** Round wins to take the match. */
export const WINS = 2;
export const MAX_ROUNDS = 5;
/** A snowball sails over walls for its first cells, so you can throw from right behind your own wall. */
export const OVER_WALL = 1.2;
export const TEAM_MAX = 4;
/** Each side has at least this many kids; bots fill the gaps. */
export const TEAM_MIN = 3;

/** The most hits an ice block takes. Blocks people build are snow (BLOCK_HP). */
export const ICE_HP = 6;

/** A match in the snow league. */
export interface Match extends Stage {
  /** How many are on the red team, and how well they play (0 to 1; 0.5 is normal). */
  red: number;
  skill: number;
  /** Sideways wind on every snowball, in cells per second squared. */
  wind?: number;
  /** Red's ready-made fort: rows from the middle back, s for snow and i for ice. */
  fort?: string[];
  /** Hearts for everyone on the blue team (3 if left out). */
  hearts?: number;
  /** A giant on the red team. */
  boss?: { name: string; hp: number };
}

export const MATCHES: Match[] = [
  { name: 'First snow', note: 'An easy team to warm up with.', red: 3, skill: 0.1 },
  { name: 'Snow day', note: 'This team knows how to dodge.', mood: 'snow', red: 3, skill: 0.5 },
  { name: 'The ice fort', note: 'Ice blocks take six hits.', mood: 'dawn', red: 3, skill: 0.45, fort: ['............', '..ii....ii..', '.i..i..i..i.'] },
  { name: 'Windy hill', note: 'The wind bends every snowball.', mood: 'dusk', red: 3, skill: 0.42, wind: 7 },
  { name: 'The Snow Yeti', note: 'He is huge. Hit him 10 times!', mood: 'night', red: 2, skill: 0.35, hearts: 4, boss: { name: 'Yeti', hp: 10 } },
  { name: 'Outnumbered', note: 'Five against three, but you get an extra heart.', mood: 'fog', red: 5, skill: 0.22, hearts: 4 },
  { name: 'Whiteout', note: 'A blizzard, a big fort and a sharp team.', mood: 'blizzard', red: 4, skill: 0.5, wind: -9, hearts: 4, fort: ['............', 'ss.sii.iis.s', '............', '.i.i.ss.i.i.'] },
  { name: 'The Ice King', note: 'The king of the mountain and his guards.', mood: 'storm', red: 3, skill: 0.42, hearts: 5, fort: ['............', '.iii.ii.iii.', '............', 'i..i....i..i'], boss: { name: 'Ice King', hp: 14 } },
];

export type Team = 0 | 1;
export type Phase = 'build' | 'fight' | 'round' | 'over';

export interface Member {
  id: number;
  name: string;
  color: string;
  team: Team;
  bot: boolean;
  /** Hits it takes and how big it is, for a giant. */
  hp?: number;
  size?: number;
}

export const TEAM_NAMES = ['Blue', 'Red'] as const;
export const TEAM_COLORS = ['#2f7cf6', '#ef4b55'] as const;

const BOT_NAMES = ['Frosty', 'Flurry', 'Sleet', 'Blizzard', 'Chilly', 'Icicle', 'Snowy', 'Mittens'];
const BOT_COLORS = ['#ffd23f', '#7ae15a', '#c77dff', '#ff9f1c', '#2ee6c5', '#ff6fb5', '#a0a8b8', '#8bd3ff'];

/** Events for sounds and puffs: [kind, x, y, id]. */
export const Ev = {
  Throw: 0,
  Hit: 1,
  Chip: 2,
  Break: 3,
  Place: 4,
  Out: 5,
  Go: 6,
  RoundOver: 7,
  BuildStart: 8,
} as const;
export type Ev = (typeof Ev)[keyof typeof Ev];
export type Event = [Ev, number, number, number];

/** [id, x, y, hp, stock, hits, outs] */
export type PSnap = [number, number, number, number, number, number, number];
/** [x, y, vx, vy] */
export type BSnap = [number, number, number, number];

export interface Snap {
  ph: Phase;
  t: number;
  rd: number;
  sc: [number, number];
  /** Goes up each time the kids are put back at the start. */
  seq: number;
  /** Who won the last round (or the match, when ph is 'over'): 0, 1, or -1 for a draw. */
  win: number;
  p: PSnap[];
  b: BSnap[];
  /** Block hit points, one digit per cell, row by row. */
  k: string;
  ev: Event[];
}

interface Kid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  stock: number;
  refill: number;
  cd: number;
  hits: number;
  outs: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: Team;
  owner: number;
  dist: number;
}

interface Brain {
  tx: number;
  ty: number;
  retarget: number;
  throwT: number;
  plan: number[];
  buildT: number;
  dodgeT: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Rows where this team may build. */
export const buildRows = (team: Team): [number, number] => (team === 0 ? [MID + 1, H - 1] : [0, MID - 2]);
/** How far up and down this team's kids can walk. */
const walkRange = (team: Team): [number, number] => (team === 0 ? [MID + 0.4, H - R] : [R, MID - 0.4]);

/** True if a kid at (x, y) would overlap a snow block. */
export function hitsBlock(blocks: ArrayLike<number>, x: number, y: number, r = R): boolean {
  for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++)
    for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
      if (cx < 0 || cy < 0 || cx >= W || cy >= H || !blocks[cy * W + cx]) continue;
      const px = clamp(x, cx, cx + 1),
        py = clamp(y, cy, cy + 1);
      if ((px - x) ** 2 + (py - y) ** 2 < r * r) return true;
    }
  return false;
}

/** Moves a kid by (dx, dy), sliding along walls and staying on their own side. */
export function moveKid(blocks: ArrayLike<number>, team: Team, x: number, y: number, dx: number, dy: number): [number, number] {
  const [y0, y1] = walkRange(team);
  // a block dropped on top of you never traps you
  const stuck = hitsBlock(blocks, x, y);
  const nx = clamp(x + dx, R, W - R);
  if (stuck || !hitsBlock(blocks, nx, y)) x = nx;
  const ny = clamp(y + dy, y0, y1);
  if (stuck || !hitsBlock(blocks, x, ny)) y = ny;
  return [x, y];
}

export function spawnPoint(team: Team, i: number, n: number): [number, number] {
  const x = ((i + 1) * W) / (n + 1);
  return [x, team === 0 ? H - 1.6 : 1.6];
}

/** Fills both teams up to the same size with bots. Humans first, in the order given. */
export function withBots(humans: Member[]): Member[] {
  const out = humans.map(m => ({ ...m, bot: false }));
  // keep teams fair: move extras from a team over TEAM_MAX
  for (const t of [0, 1] as Team[]) {
    const mine = out.filter(m => m.team === t);
    for (const m of mine.slice(TEAM_MAX)) m.team = (1 - t) as Team;
  }
  const size = Math.min(TEAM_MAX, Math.max(TEAM_MIN, ...([0, 1] as Team[]).map(t => out.filter(m => m.team === t).length)));
  let id = 1000,
    b = 0;
  for (const t of [0, 1] as Team[])
    while (out.filter(m => m.team === t).length < size) {
      out.push({ id: id++, name: BOT_NAMES[b % BOT_NAMES.length], color: BOT_COLORS[b % BOT_COLORS.length], team: t, bot: true });
      b++;
    }
  return out;
}

/** You and your team of bots against a red team from the league. */
export function leagueTeams(you: Member, match: Match): Member[] {
  const out = withBots([{ ...you, team: 0 }]).filter(m => m.team === 0);
  if (match.hearts) for (const m of out) m.hp = match.hearts;
  for (let i = 0; i < match.red; i++)
    out.push({ id: 2000 + i, name: BOT_NAMES[(i + 2) % BOT_NAMES.length], color: BOT_COLORS[(i + 2) % BOT_COLORS.length], team: 1, bot: true });
  if (match.boss) Object.assign(out[out.length - 1], { name: match.boss.name, color: '#dfeaf5', hp: match.boss.hp, size: 1.9 });
  return out;
}

export class World {
  members: Member[];
  kids = new Map<number, Kid>();
  balls: Ball[] = [];
  blocks = new Uint8Array(W * H);
  phase: Phase = 'build';
  t = BUILD_TIME;
  round = 1;
  score: [number, number] = [0, 0];
  seq = 0;
  win = -1;
  events: Event[] = [];
  private brains = new Map<number, Brain>();
  private rand: () => number;

  constructor(
    members: Member[],
    rand: () => number = Math.random,
    readonly match: Match | null = null,
  ) {
    this.members = members;
    this.rand = rand;
    for (const m of members)
      this.kids.set(m.id, { id: m.id, x: 0, y: 0, vx: 0, vy: 0, hp: m.hp ?? HP, stock: 0, refill: 0, cd: 0, hits: 0, outs: 0 });
    this.resetRound();
  }

  member(id: number) {
    return this.members.find(m => m.id === id);
  }

  teamOf(id: number): Team {
    return this.member(id)?.team ?? 0;
  }

  /** A player who left keeps playing as a bot, so the teams stay even. */
  makeBot(id: number) {
    const m = this.member(id);
    if (m && !m.bot) {
      m.bot = true;
      this.brains.set(id, this.newBrain(id));
    }
  }

  private resetRound() {
    this.blocks.fill(0);
    this.match?.fort?.forEach((row, i) => {
      for (let x = 0; x < W; x++) if (row[x] === 's' || row[x] === 'i') this.blocks[(MID - 2 - i) * W + x] = row[x] === 'i' ? ICE_HP : BLOCK_HP;
    });
    this.balls = [];
    for (const t of [0, 1] as Team[]) {
      const team = this.members.filter(m => m.team === t);
      team.forEach((m, i) => {
        const k = this.kids.get(m.id)!;
        [k.x, k.y] = spawnPoint(t, i, team.length);
        k.vx = k.vy = 0;
        k.hp = m.hp ?? HP;
        k.stock = BUILD_STOCK;
        k.refill = 0;
        k.cd = 0;
      });
    }
    this.brains.clear();
    for (const m of this.members) if (m.bot) this.brains.set(m.id, this.newBrain(m.id));
    this.phase = 'build';
    this.t = BUILD_TIME;
    this.seq++;
    this.events.push([Ev.BuildStart, 0, 0, this.round]);
  }

  /** Where a human player is now (they move themselves). */
  setPos(id: number, x: number, y: number) {
    const k = this.kids.get(id),
      m = this.member(id);
    if (!k || !m || m.bot || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const [y0, y1] = walkRange(m.team);
    k.x = clamp(x, R, W - R);
    k.y = clamp(y, y0, y1);
  }

  /** Throws a snowball from this kid toward (dx, dy). From (x, y) if given, for players who move themselves. */
  throw(id: number, dx: number, dy: number, x?: number, y?: number): boolean {
    const k = this.kids.get(id),
      m = this.member(id);
    if (!k || !m || this.phase !== 'fight' || k.hp <= 0 || k.cd > 0.1) return false;
    const len = Math.hypot(dx, dy);
    if (!(len > 0.001)) return false;
    if (x !== undefined && y !== undefined) this.setPos(id, x, y);
    const ux = dx / len,
      uy = dy / len;
    this.balls.push({
      x: k.x + ux * (R + 0.05),
      y: k.y + uy * (R + 0.05),
      vx: ux * BALL_SPEED,
      vy: uy * BALL_SPEED,
      team: m.team,
      owner: id,
      dist: 0,
    });
    k.cd = COOLDOWN;
    this.events.push([Ev.Throw, round2(k.x), round2(k.y), id]);
    return true;
  }

  /** Can this kid put a block in this cell? */
  canBuild(id: number, cx: number, cy: number): boolean {
    const k = this.kids.get(id),
      m = this.member(id);
    if (!k || !m || k.hp <= 0 || k.stock <= 0) return false;
    if (this.phase !== 'build' && this.phase !== 'fight') return false;
    if (!Number.isInteger(cx) || !Number.isInteger(cy) || cx < 0 || cx >= W) return false;
    const [r0, r1] = buildRows(m.team);
    if (cy < r0 || cy > r1 || this.blocks[cy * W + cx]) return false;
    // not on top of anyone
    const one = new Uint8Array(W * H);
    one[cy * W + cx] = 1;
    for (const o of this.kids.values()) if (o.hp > 0 && hitsBlock(one, o.x, o.y, R - 0.06)) return false;
    return true;
  }

  build(id: number, cx: number, cy: number): boolean {
    if (!this.canBuild(id, cx, cy)) return false;
    const k = this.kids.get(id)!;
    this.blocks[cy * W + cx] = BLOCK_HP;
    k.stock--;
    this.events.push([Ev.Place, cx + 0.5, cy + 0.5, id]);
    return true;
  }

  update(dt: number) {
    dt = Math.min(dt, 0.1);
    for (const k of this.kids.values()) k.cd = Math.max(0, k.cd - dt);
    if (this.phase === 'build') {
      this.t -= dt;
      this.runBots(dt);
      if (this.t <= 0) {
        this.phase = 'fight';
        this.t = FIGHT_TIME;
        for (const k of this.kids.values()) {
          k.stock = Math.min(k.stock, FIGHT_STOCK);
          k.refill = 0;
        }
        this.events.push([Ev.Go, 0, 0, 0]);
      }
    } else if (this.phase === 'fight') {
      this.t -= dt;
      for (const k of this.kids.values()) {
        if (k.hp <= 0 || k.stock >= FIGHT_STOCK) continue;
        k.refill += dt;
        if (k.refill >= REFILL) {
          k.refill = 0;
          k.stock++;
        }
      }
      this.runBots(dt);
      this.stepBalls(dt);
      this.checkRoundOver();
    } else if (this.phase === 'round') {
      this.t -= dt;
      this.stepBalls(dt);
      if (this.t <= 0) {
        const [a, b] = this.score;
        if (a >= WINS || b >= WINS || this.round >= MAX_ROUNDS) {
          this.phase = 'over';
          this.win = a > b ? 0 : b > a ? 1 : -1;
          this.t = 0;
        } else {
          this.round++;
          this.resetRound();
        }
      }
    }
  }

  alive(team: Team) {
    return this.members.filter(m => m.team === team && this.kids.get(m.id)!.hp > 0).length;
  }

  private teamHp(team: Team) {
    return this.members.filter(m => m.team === team).reduce((s, m) => s + this.kids.get(m.id)!.hp, 0);
  }

  private checkRoundOver() {
    const a = this.alive(0),
      b = this.alive(1);
    let w = -2;
    if (!a || !b) w = a ? 0 : b ? 1 : -1;
    else if (this.t <= 0) {
      const ha = this.teamHp(0),
        hb = this.teamHp(1);
      w = ha > hb ? 0 : hb > ha ? 1 : -1;
    }
    if (w === -2) return;
    if (w >= 0) this.score[w]++;
    this.win = w;
    this.phase = 'round';
    this.t = ROUND_BREAK;
    this.events.push([Ev.RoundOver, 0, 0, w]);
  }

  private stepBalls(dt: number) {
    const keep: Ball[] = [];
    next: for (const b of this.balls) {
      const steps = Math.max(1, Math.ceil((BALL_SPEED * dt) / 0.15));
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        b.vx += (this.match?.wind ?? 0) * sdt;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        b.dist += BALL_SPEED * sdt;
        if (b.x < -0.5 || b.x > W + 0.5 || b.y < -0.5 || b.y > H + 0.5) continue next;
        const cx = Math.floor(b.x),
          cy = Math.floor(b.y);
        if (b.dist > OVER_WALL && cx >= 0 && cy >= 0 && cx < W && cy < H && this.blocks[cy * W + cx]) {
          const left = --this.blocks[cy * W + cx];
          this.events.push([left ? Ev.Chip : Ev.Break, cx + 0.5, cy + 0.5, b.owner]);
          continue next;
        }
        for (const m of this.members) {
          if (m.team === b.team) continue;
          const k = this.kids.get(m.id)!;
          if (k.hp <= 0) continue;
          if ((k.x - b.x) ** 2 + (k.y - b.y) ** 2 < (R * (m.size ?? 1) + BALL_R) ** 2) {
            k.hp--;
            const thrower = this.kids.get(b.owner);
            if (thrower) thrower.hits++;
            this.events.push([Ev.Hit, round2(b.x), round2(b.y), m.id]);
            if (k.hp <= 0) {
              if (thrower) thrower.outs++;
              this.events.push([Ev.Out, round2(k.x), round2(k.y), m.id]);
            }
            continue next;
          }
        }
      }
      keep.push(b);
    }
    this.balls = keep;
  }

  // ---- bots ----

  private newBrain(id: number): Brain {
    const m = this.member(id)!,
      k = this.kids.get(id)!;
    // a wall a few rows in front of where they start, centred on them, then a second layer
    const wallRow = m.team === 0 ? MID + 3 : MID - 4;
    const backRow = m.team === 0 ? wallRow + 1 : wallRow - 1;
    const c = Math.round(k.x - 0.5);
    const plan: number[] = [];
    for (const dx of [0, -1, 1, -2, 2]) plan.push(wallRow * W + clamp(c + dx, 0, W - 1));
    for (const dx of [-1, 1]) plan.push(backRow * W + clamp(c + dx * 2, 0, W - 1));
    return { tx: k.x, ty: k.y, retarget: 0, throwT: 1 + this.rand(), plan, buildT: 0.5 + this.rand(), dodgeT: 0 };
  }

  private runBots(dt: number) {
    for (const m of this.members) {
      if (!m.bot) continue;
      const k = this.kids.get(m.id)!,
        br = this.brains.get(m.id);
      if (!br) continue;
      const px = k.x,
        py = k.y;
      if (k.hp > 0) {
        if (this.phase === 'build') this.botBuild(m, k, br, dt);
        else if (this.phase === 'fight') this.botFight(m, k, br, dt);
        // walk toward the target
        const dx = br.tx - k.x,
          dy = br.ty - k.y,
          d = Math.hypot(dx, dy);
        if (d > 0.08) {
          const step = Math.min(d, SPEED * 0.85 * dt);
          [k.x, k.y] = moveKid(this.blocks, m.team, k.x, k.y, (dx / d) * step, (dy / d) * step);
          if (Math.hypot(k.x - px, k.y - py) < step * 0.2) br.retarget = Math.min(br.retarget, 0.1);
        }
      }
      const f = Math.min(1, dt * 8);
      k.vx += ((k.x - px) / Math.max(dt, 1e-3) - k.vx) * f;
      k.vy += ((k.y - py) / Math.max(dt, 1e-3) - k.vy) * f;
    }
  }

  private botBuild(m: Member, k: Kid, br: Brain, dt: number) {
    const cell = br.plan[0];
    if (cell === undefined) return;
    const cx = cell % W,
      cy = Math.floor(cell / W);
    // stand just behind the spot
    br.tx = cx + 0.5;
    br.ty = m.team === 0 ? cy + 1.6 : cy - 0.6;
    br.buildT -= dt;
    if (br.buildT <= 0) {
      br.buildT = 0.7 + this.rand() * 0.8;
      if (!this.build(m.id, cx, cy) && this.blocks[cell] === 0 && k.stock > 0) {
        // someone's standing there; try later
        br.plan.push(br.plan.shift()!);
        return;
      }
      br.plan.shift();
    }
  }

  private botFight(m: Member, k: Kid, br: Brain, dt: number) {
    // the league's red teams play worse or better than an ordinary bot
    const skill = m.team === 1 ? (this.match?.skill ?? 0.5) : 0.5;
    const enemies = this.members.filter(o => o.team !== m.team && this.kids.get(o.id)!.hp > 0);
    br.retarget -= dt;
    br.dodgeT -= dt;
    // dodge a snowball that's about to hit
    if (br.dodgeT <= 0)
      for (const b of this.balls) {
        if (b.team === m.team) continue;
        const rx = k.x - b.x,
          ry = k.y - b.y;
        const along = (rx * b.vx + ry * b.vy) / BALL_SPEED;
        if (along < 0 || along > 3) continue;
        const side = (rx * b.vy - ry * b.vx) / BALL_SPEED;
        if (Math.abs(side) < R + 0.35 && this.rand() < 0.15 + skill * 0.8) {
          const s = side >= 0 ? 1 : -1;
          br.tx = clamp(k.x + (b.vy / BALL_SPEED) * s * 1.3, R, W - R);
          br.ty = k.y - (b.vx / BALL_SPEED) * s * 1.3;
          br.retarget = 0.6;
          br.dodgeT = 0.8;
          break;
        }
      }
    if (br.retarget <= 0) {
      br.retarget = 1.2 + this.rand() * 1.6;
      const bold = this.rand() < 0.3;
      br.tx = 0.6 + this.rand() * (W - 1.2);
      if (m.team === 0) br.ty = bold ? MID + 0.6 + this.rand() * 1.5 : MID + 4 + this.rand() * 3;
      else br.ty = bold ? MID - 0.6 - this.rand() * 1.5 : MID - 4 - this.rand() * 3;
    }
    br.throwT -= dt;
    if (br.throwT > 0 || k.cd > 0 || !enemies.length) return;
    // aim at the nearest enemy, leading them a bit
    let best = enemies[0],
      bd = Infinity;
    for (const e of enemies) {
      const o = this.kids.get(e.id)!;
      const d = (o.x - k.x) ** 2 + (o.y - k.y) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    const o = this.kids.get(best.id)!;
    const tt = Math.sqrt(bd) / BALL_SPEED;
    const ax = o.x + o.vx * tt * 0.8,
      ay = o.y + o.vy * tt * 0.8;
    // good players allow for the wind
    const drift = (this.match?.wind ?? 0) * tt * tt * 0.5 * Math.min(1, skill * 1.3);
    const clear = this.lineClear(k.x, k.y, ax, ay);
    br.throwT = (0.55 + this.rand() * 0.9) * (1.6 - skill * 1.2) * (m.size ? 1.2 : 1);
    // behind a wall: mostly wait, sometimes chip at it
    if (!clear && this.rand() < 0.6) return;
    const ang = Math.atan2(ay - k.y, ax - drift - k.x) + (this.rand() - 0.5) * (0.4 - skill * 0.36);
    // a giant throws three at once
    if (m.size) for (const s of [-0.22, 0.22]) if (this.throw(m.id, Math.cos(ang + s), Math.sin(ang + s))) k.cd = 0;
    this.throw(m.id, Math.cos(ang), Math.sin(ang));
  }

  /** True if a snowball from (x0, y0) to (x1, y1) would reach without hitting a block. */
  lineClear(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    for (let s = OVER_WALL; s < d; s += 0.2) {
      const x = x0 + ((x1 - x0) * s) / d,
        y = y0 + ((y1 - y0) * s) / d;
      if (this.blocks[Math.floor(y) * W + Math.floor(x)]) return false;
    }
    return true;
  }

  /** The state for screens, and the events since the last call. */
  snapshot(): Snap {
    const ev = this.events;
    this.events = [];
    return {
      ph: this.phase,
      t: round2(Math.max(0, this.t)),
      rd: this.round,
      sc: [this.score[0], this.score[1]],
      seq: this.seq,
      win: this.win,
      p: this.members.map(m => {
        const k = this.kids.get(m.id)!;
        return [m.id, round2(k.x), round2(k.y), k.hp, k.stock, k.hits, k.outs];
      }),
      b: this.balls.map(b => [round2(b.x), round2(b.y), round2(b.vx), round2(b.vy)]),
      k: Array.from(this.blocks).join(''),
      ev,
    };
  }
}
