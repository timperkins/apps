// The rules of Castle Siege, with no drawing and no network, so the host, solo games and the
// tests all share them.
//
// The world is a row of castles seen from the side. Each castle sits on its own plot, a grid of
// PLOT_W x PLOT_H cells. Cells are empty, wood, stone or the crown. Blocks stack: knock one out
// and everything above it in that column drops down. A castle is out when its crown is hit.

export const PLOT_W = 12;
export const PLOT_H = 14;
/** Empty ground between two plots, in cells. */
export const GAP = 10;
export const BUDGET = 80;
export const GRAVITY = 30;
export const MAX_SPEED = 62;
/** The catapult sits on a tall stand behind the castle, this high above the ground. */
export const LAUNCH_Y = PLOT_H + 2;

export const EMPTY = 0,
  WOOD = 1,
  STONE = 2,
  CROWN = 3,
  IRON = 4;
export type Cell = 0 | 1 | 2 | 3 | 4;

export const COST: Record<Cell, number> = { 0: 0, 1: 1, 2: 2, 3: 0, 4: 4 };
/** How many hits each kind of block takes. */
export const HP: Record<Cell, number> = { 0: 0, 1: 1, 2: 2, 3: 1, 4: 4 };

export type Ammo = 'rock' | 'bomb' | 'triple';
/** Rocks never run out (999 so it survives JSON). */
export const AMMO_START: Record<Ammo, number> = { rock: 999, bomb: 2, triple: 1 };

/** A castle's cells, column by column from the bottom: cells[x * PLOT_H + y]. */
export interface Castle {
  cells: Cell[];
  /** Hits taken by each cell (a stone block cracks on its first hit). */
  dmg: number[];
}

export const idx = (x: number, y: number) => x * PLOT_H + y;

export function emptyCastle(): Castle {
  return { cells: new Array(PLOT_W * PLOT_H).fill(EMPTY), dmg: new Array(PLOT_W * PLOT_H).fill(0) };
}

export function cloneCastle(c: Castle): Castle {
  return { cells: c.cells.slice(), dmg: c.dmg.slice() };
}

/** Accepts a castle from the network only if it's the right shape and within budget. */
export function cleanCastle(raw: unknown): Castle | null {
  const r = raw as Partial<Castle> | null;
  if (!r || !Array.isArray(r.cells) || r.cells.length !== PLOT_W * PLOT_H) return null;
  const c = emptyCastle();
  for (let i = 0; i < c.cells.length; i++) {
    const v = r.cells[i];
    c.cells[i] = v === WOOD || v === STONE || v === CROWN || v === IRON ? v : EMPTY;
  }
  settle(c);
  if (spent(c) > BUDGET || crownAt(c) === null) return null;
  // only one crown
  let seen = false;
  for (let i = 0; i < c.cells.length; i++)
    if (c.cells[i] === CROWN) {
      if (seen) c.cells[i] = EMPTY;
      seen = true;
    }
  settle(c);
  return c;
}

export function spent(c: Castle): number {
  return c.cells.reduce((s: number, v) => s + COST[v], 0);
}

export function crownAt(c: Castle): { x: number; y: number } | null {
  const i = c.cells.indexOf(CROWN);
  return i < 0 ? null : { x: Math.floor(i / PLOT_H), y: i % PLOT_H };
}

export function colHeight(c: Castle, x: number): number {
  let h = 0;
  while (h < PLOT_H && c.cells[idx(x, h)] !== EMPTY) h++;
  return h;
}

/** Lets every block fall down onto the one below (no floating blocks). */
export function settle(c: Castle) {
  for (let x = 0; x < PLOT_W; x++) {
    let to = 0;
    for (let y = 0; y < PLOT_H; y++) {
      const v = c.cells[idx(x, y)];
      if (v === EMPTY) continue;
      if (to !== y) {
        c.cells[idx(x, to)] = v;
        c.dmg[idx(x, to)] = c.dmg[idx(x, y)];
        c.cells[idx(x, y)] = EMPTY;
        c.dmg[idx(x, y)] = 0;
      }
      to++;
    }
  }
}

// ---- building ----

/** Drops a block onto column x. Returns false if it doesn't fit or costs too much. */
export function dropBlock(c: Castle, x: number, kind: Cell, budget = BUDGET): boolean {
  if (x < 0 || x >= PLOT_W || kind === EMPTY) return false;
  if (kind === CROWN) {
    const old = crownAt(c);
    if (old) {
      c.cells[idx(old.x, old.y)] = EMPTY;
      settle(c);
    }
  } else if (spent(c) + COST[kind] > budget) return false;
  const h = colHeight(c, x);
  if (h >= PLOT_H) return false;
  c.cells[idx(x, h)] = kind;
  return true;
}

/** Takes out one block; the ones above drop down. */
export function removeBlock(c: Castle, x: number, y: number) {
  c.cells[idx(x, y)] = EMPTY;
  c.dmg[idx(x, y)] = 0;
  settle(c);
}

export type Rand = () => number;

/**
 * A computer lord's castle for the campaign. It can cost more or less than yours, and what's left over
 * after the walls go up turns wood into stone (or iron) from the crown outwards.
 */
export function fortress(budget: number, iron: boolean, rand: Rand = Math.random): Castle {
  const c = randomCastle(rand, budget);
  const crown = crownAt(c)!;
  const near = c.cells.map((_, i) => i).sort((a, b) => far(a) - far(b));
  function far(i: number) {
    return Math.abs(Math.floor(i / PLOT_H) - crown.x) + Math.abs((i % PLOT_H) - crown.y) * 0.8;
  }
  for (const [from, to] of iron ? [[WOOD, STONE], [STONE, IRON]] : [[WOOD, STONE]])
    for (const i of near) if (c.cells[i] === from && spent(c) + COST[to as Cell] - COST[from as Cell] <= budget) c.cells[i] = to as Cell;
  return c;
}

/** A random castle that uses the budget: the crown tucked low with a roof, stone walls, wood in between. */
export function randomCastle(rand: Rand = Math.random, budget = BUDGET): Castle {
  const c = emptyCastle();
  const style = Math.floor(rand() * 3);
  const mid = Math.floor(PLOT_W / 2) - 1 + Math.floor(rand() * 2);
  const heights = Array.from({ length: PLOT_W }, (_, x) => {
    const d = Math.abs(x - mid);
    if (style === 0) return d === 0 ? 6 : d >= 4 ? 9 : 5; // tall walls round a keep
    if (style === 1) return Math.max(2, 10 - d * 2); // a pyramid
    return d === 0 ? 6 : (x + mid) % 3 === 0 ? 10 : 4; // towers
  });
  // the crown sits low in the middle with a stone roof
  for (let y = 0; y < 1 + Math.floor(rand() * 2); y++) dropBlock(c, mid, STONE, budget);
  dropBlock(c, mid, CROWN, budget);
  for (let k = 0; k < 2; k++) dropBlock(c, mid, STONE, budget);
  // stone walls on both sides of it
  for (const x of [mid - 1, mid + 1, mid - 3, mid + 4]) if (x >= 0 && x < PLOT_W) for (let k = 0; k < 4; k++) dropBlock(c, x, STONE, budget);
  // then wood, a layer at a time, until the money runs out
  for (let layer = 0; layer < PLOT_H; layer++)
    for (let x = 0; x < PLOT_W; x++) if (colHeight(c, x) === layer && layer < heights[x]) dropBlock(c, x, WOOD, budget);
  return c;
}

// ---- the world ----

export interface World {
  castles: Castle[];
  /** Castles still in (crown not hit). */
  alive: boolean[];
  ammo: Record<Ammo, number>[];
  /** Sideways push on everything in the air (right is positive). */
  wind?: number;
}

export const plotLeft = (i: number) => GAP / 2 + i * (PLOT_W + GAP);
export const worldWidth = (n: number) => n * (PLOT_W + GAP);
export const launchPoint = (i: number) => ({ x: plotLeft(i) + PLOT_W / 2, y: LAUNCH_Y });

export function newWorld(castles: Castle[], wind = 0): World {
  return {
    castles: castles.map(cloneCastle),
    alive: castles.map(c => crownAt(c) !== null),
    ammo: castles.map(() => ({ ...AMMO_START })),
    wind,
  };
}

/** Which castle (and which cell of it) is at world point (x, y), if any. */
export function cellAt(w: World, x: number, y: number): { i: number; cx: number; cy: number } | null {
  if (y < 0 || y >= PLOT_H) return null;
  const span = PLOT_W + GAP;
  const i = Math.floor(x / span);
  if (i < 0 || i >= w.castles.length) return null;
  const cx = Math.floor(x - plotLeft(i));
  if (cx < 0 || cx >= PLOT_W) return null;
  const cy = Math.floor(y);
  return w.castles[i].cells[idx(cx, cy)] === EMPTY ? null : { i, cx, cy };
}

export interface Pt {
  x: number;
  y: number;
}
export interface Blast extends Pt {
  r: number;
  /** Seconds after the shot starts. */
  t: number;
}

const STEP = 1 / 240;
const MAX_T = 8;
/** Path points are kept every this many steps (30 per second). */
const KEEP = 8;

/** Flies one ball from p with velocity v until it hits a block or the ground. */
export function fly(w: World, p: Pt, vx: number, vy: number): { path: Pt[]; hit: Pt | null; t: number } {
  const path: Pt[] = [{ x: p.x, y: p.y }];
  let x = p.x,
    y = p.y,
    t = 0;
  for (let n = 1; t < MAX_T; n++) {
    t += STEP;
    vy -= GRAVITY * STEP;
    vx += (w.wind ?? 0) * STEP;
    x += vx * STEP;
    y += vy * STEP;
    if (n % KEEP === 0) path.push({ x, y });
    if (y <= 0) {
      path.push({ x, y: 0 });
      return { path, hit: { x, y: 0.2 }, t };
    }
    if (cellAt(w, x, y)) {
      path.push({ x, y });
      return { path, hit: { x, y }, t };
    }
  }
  path.push({ x, y });
  return { path, hit: null, t };
}

export interface Shot {
  shooter: number;
  /** Radians, 0 = right, PI/2 = straight up. */
  angle: number;
  /** 0..1 of MAX_SPEED. */
  power: number;
  ammo: Ammo;
}

export interface ShotResult {
  shot: Shot;
  paths: Pt[][];
  blasts: Blast[];
  /** Castles whose crown was hit by this shot. */
  knocked: number[];
  /** How many blocks broke. */
  broke: number;
}

export function velocity(angle: number, power: number) {
  const s = Math.max(0, Math.min(1, power)) * MAX_SPEED;
  return { vx: Math.cos(angle) * s, vy: Math.sin(angle) * s };
}

/** Breaks blocks around (x, y). Returns which crowns were hit and how many blocks broke. */
export function explode(w: World, x: number, y: number, r: number): { knocked: number[]; broke: number } {
  const knocked: number[] = [];
  let broke = 0;
  w.castles.forEach((c, i) => {
    const left = plotLeft(i);
    if (x + r < left || x - r > left + PLOT_W) return;
    let changed = false;
    for (let cx = 0; cx < PLOT_W; cx++)
      for (let cy = 0; cy < PLOT_H; cy++) {
        const k = idx(cx, cy),
          v = c.cells[k];
        if (v === EMPTY) continue;
        const d = Math.hypot(left + cx + 0.5 - x, cy + 0.5 - y);
        if (d > r + 0.5) continue;
        // the middle of the blast hits twice
        c.dmg[k] += d < r * 0.5 + 0.5 ? 2 : 1;
        if (c.dmg[k] >= HP[v]) {
          if (v === CROWN && w.alive[i]) {
            w.alive[i] = false;
            knocked.push(i);
          }
          c.cells[k] = EMPTY;
          c.dmg[k] = 0;
          broke++;
          changed = true;
        }
      }
    if (changed) settle(c);
  });
  return { knocked, broke };
}

export const BLAST_R: Record<Ammo, number> = { rock: 1.3, bomb: 2.6, triple: 1 };

/** Fires a shot: changes the world and says what happened (for the animation). */
export function fire(w: World, shot: Shot): ShotResult {
  const ammo = w.ammo[shot.shooter][shot.ammo] > 0 ? shot.ammo : 'rock';
  w.ammo[shot.shooter][ammo]--;
  const from = launchPoint(shot.shooter);
  const angles = ammo === 'triple' ? [shot.angle - 0.06, shot.angle, shot.angle + 0.06] : [shot.angle];
  // fly every ball first against the same castle, then break things in the order they land
  const flights = angles.map(a => {
    const v = velocity(a, shot.power);
    return fly(w, from, v.vx, v.vy);
  });
  const order = flights.map((_, k) => k).sort((a, b) => flights[a].t - flights[b].t);
  const res: ShotResult = { shot: { ...shot, ammo }, paths: [], blasts: [], knocked: [], broke: 0 };
  for (const k of order) {
    const f = flights[k];
    res.paths.push(f.path);
    if (!f.hit) continue;
    const r = BLAST_R[ammo];
    res.blasts.push({ x: f.hit.x, y: f.hit.y, r, t: f.t });
    const e = explode(w, f.hit.x, f.hit.y, r);
    res.knocked.push(...e.knocked);
    res.broke += e.broke;
  }
  return res;
}

export function winner(w: World): number | null {
  const left = w.alive.flatMap((a, i) => (a ? [i] : []));
  if (left.length === 1) return left[0];
  return null;
}

export function aliveCount(w: World) {
  return w.alive.filter(Boolean).length;
}

/** The next castle still in after `from`, going round. */
export function nextTurn(w: World, from: number): number {
  const n = w.castles.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (w.alive[i]) return i;
  }
  return from;
}

// ---- computer players ----

/**
 * The computer picks a target and tries lots of shots, keeping the one that lands nearest the
 * crown. `skill` 0..1 adds less wobble. It gets better each time it fires at the same castle.
 */
export function botShot(w: World, me: number, skill: number, tries: number, rand: Rand = Math.random): Shot {
  const targets = w.alive.flatMap((a, i) => (a && i !== me ? [i] : []));
  const target = targets.length ? targets[Math.floor(rand() * targets.length)] : me;
  const crown = crownAt(w.castles[target]) ?? { x: PLOT_W / 2, y: 0 };
  const aim = { x: plotLeft(target) + crown.x + 0.5, y: crown.y + 0.5 };
  const from = launchPoint(me);
  const dir = aim.x >= from.x ? 1 : -1;
  let best: Shot = { shooter: me, angle: dir > 0 ? Math.PI / 4 : (3 * Math.PI) / 4, power: 0.8, ammo: 'rock' };
  let bestD = Infinity;
  for (let n = 0; n < 160; n++) {
    const up = 0.25 + rand() * 1.1;
    const angle = dir > 0 ? up : Math.PI - up;
    const power = 0.3 + rand() * 0.7;
    const v = velocity(angle, power);
    const f = fly(w, from, v.vx, v.vy);
    if (!f.hit) continue;
    const d = Math.hypot(f.hit.x - aim.x, f.hit.y - aim.y);
    if (d < bestD) {
      bestD = d;
      best = { shooter: me, angle, power, ammo: 'rock' };
    }
  }
  const wobble = (1 - skill) * 0.09 / (1 + tries * 0.5);
  best.angle += (rand() * 2 - 1) * wobble;
  best.power = Math.min(1, Math.max(0.2, best.power + (rand() * 2 - 1) * wobble * 0.8));
  const left = w.ammo[me];
  if (left.bomb > 0 && rand() < 0.3) best.ammo = 'bomb';
  else if (left.triple > 0 && rand() < 0.2) best.ammo = 'triple';
  return best;
}
