// The maze: built from a seed so every player in a round gets the same one.
// Cells are numbered y * W + x. open[cell] is a bitmask of the sides with no wall.

export const N = 1,
  E = 2,
  S = 4,
  Wd = 8;
export const DIRS = [N, E, S, Wd] as const;
export type Dir = (typeof DIRS)[number];
export const DX: Record<number, number> = { [N]: 0, [E]: 1, [S]: 0, [Wd]: -1 };
export const DY: Record<number, number> = { [N]: -1, [E]: 0, [S]: 1, [Wd]: 0 };
export const OPP: Record<number, Dir> = { [N]: S, [E]: Wd, [S]: N, [Wd]: E };

export const KEYS = 3;

export interface Maze {
  w: number;
  h: number;
  open: Uint8Array;
  start: number;
  exit: number;
  /** Where the first monster waits. */
  lair: number;
  /** Where the second monster comes out later. */
  lair2: number;
  keys: number[];
  boots: number[];
}

/** Small fast seeded random numbers (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function neighbor(m: { w: number; h: number }, c: number, d: number): number {
  const x = (c % m.w) + DX[d],
    y = Math.floor(c / m.w) + DY[d];
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return -1;
  return y * m.w + x;
}

/** Steps from `from` to every cell (-1 where it can't reach). */
export function distances(m: Pick<Maze, 'w' | 'h' | 'open'>, from: number): Int16Array {
  const dist = new Int16Array(m.w * m.h).fill(-1);
  const q = [from];
  dist[from] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    for (const d of DIRS) {
      if (!(m.open[c] & d)) continue;
      const n = neighbor(m, c, d);
      if (n >= 0 && dist[n] < 0) {
        dist[n] = dist[c] + 1;
        q.push(n);
      }
    }
  }
  return dist;
}

export function buildMaze(seed: number, w = 15, h = 15): Maze {
  const r = rng(seed);
  const open = new Uint8Array(w * h);
  const m = { w, h, open };
  // a perfect maze first (depth-first carving), so every cell can be reached
  const seen = new Uint8Array(w * h);
  const stack = [Math.floor(r() * w * h)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1];
    const opts = DIRS.filter(d => {
      const n = neighbor(m, c, d);
      return n >= 0 && !seen[n];
    });
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const d = opts[Math.floor(r() * opts.length)];
    const n = neighbor(m, c, d);
    open[c] |= d;
    open[n] |= OPP[d];
    seen[n] = 1;
    stack.push(n);
  }
  // then knock out extra walls, so there are loops to run around the monster
  const extra = Math.floor(w * h * 0.14);
  for (let i = 0, tries = 0; i < extra && tries < 5000; tries++) {
    const c = Math.floor(r() * w * h);
    const d = DIRS[Math.floor(r() * 4)];
    const n = neighbor(m, c, d);
    if (n < 0 || open[c] & d) continue;
    open[c] |= d;
    open[n] |= OPP[d];
    i++;
  }

  const start = (h - 1) * w; // bottom left
  const exit = w - 1; // top right
  const lair = 0; // top left
  const lair2 = (h - 1) * w + (w - 1); // bottom right
  const fromStart = distances(m, start);

  // keys: spread out, away from the start, the exit and the lair
  const taken = new Set([start, exit, lair, lair2]);
  const keys: number[] = [];
  const far = (c: number, list: number[]) => Math.min(...list.map(k => manhattan(m, c, k)));
  const cells = Array.from({ length: w * h }, (_, i) => i).filter(c => fromStart[c] >= 8 && !taken.has(c));
  for (let k = 0; k < KEYS; k++) {
    let best = -1,
      bestScore = -1;
    for (let tries = 0; tries < 60; tries++) {
      const c = cells[Math.floor(r() * cells.length)];
      if (taken.has(c)) continue;
      const score = far(c, [...keys, start, exit, lair]) + r();
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    keys.push(best);
    taken.add(best);
  }
  // speed boots: two, somewhere in the middle distances
  const boots: number[] = [];
  const mid = cells.filter(c => !taken.has(c) && fromStart[c] >= 5);
  for (let i = 0; i < 2 && mid.length; i++) {
    const c = mid.splice(Math.floor(r() * mid.length), 1)[0];
    boots.push(c);
    taken.add(c);
  }
  return { w, h, open, start, exit, lair, lair2, keys, boots };
}

export function manhattan(m: { w: number }, a: number, b: number) {
  return Math.abs((a % m.w) - (b % m.w)) + Math.abs(Math.floor(a / m.w) - Math.floor(b / m.w));
}

/** Monster speed in cells a second, t seconds after GO. It starts slower than you and ends faster. */
export function monsterSpeed(t: number) {
  return Math.min(4.6, 2.7 + Math.max(0, t) * 0.022);
}
export const PLAYER_SPEED = 4.2;
/** Seconds after GO before the first monster leaves its lair, and before the second one comes. */
export const RELEASE = 5;
export const SECOND_MONSTER = 40;
/** How far (in steps through the maze) a monster can smell you. Further than that, it wanders. */
export const SMELL = 8;
