import { DIRS, OPP, distances, neighbor, type Maze } from './maze';

// Moving through the maze one cell at a time, for runners and monsters alike.
// A mover is going from one cell to the next; t is how far along (0 to 1).

export interface Mover {
  from: number;
  to: number;
  t: number;
  /** The side it's heading out of, or 0 when standing still. */
  dir: number;
}

export const newMover = (cell: number): Mover => ({ from: cell, to: cell, t: 0, dir: 0 });

/** Where a mover is now, in cells (the middle of cell x is x + 0.5). */
export function moverPos(m: Pick<Maze, 'w'>, v: Mover): [number, number] {
  const fx = v.from % m.w,
    fy = Math.floor(v.from / m.w),
    tx = v.to % m.w,
    ty = Math.floor(v.to / m.w);
  return [fx + (tx - fx) * v.t + 0.5, fy + (ty - fy) * v.t + 0.5];
}

/** The cell a mover is closest to. */
export const moverCell = (v: Mover) => (v.t < 0.5 ? v.from : v.to);

/**
 * Moves `dist` cells along. Each time it reaches the middle of a cell, `choose` picks which way to go next
 * (0 stops it there). `onCell` hears about each cell it reaches.
 */
export function advance(
  maze: Maze,
  v: Mover,
  dist: number,
  choose: (cell: number, dir: number) => number,
  onCell?: (cell: number) => void,
) {
  if (v.from === v.to) {
    const d = choose(v.from, v.dir);
    if (!d || !(maze.open[v.from] & d)) {
      v.dir = 0;
      return;
    }
    v.dir = d;
    v.to = neighbor(maze, v.from, d);
    v.t = 0;
  }
  v.t += dist;
  while (v.t >= 1) {
    v.from = v.to;
    v.t -= 1;
    onCell?.(v.from);
    const d = choose(v.from, v.dir);
    if (d && maze.open[v.from] & d) {
      v.dir = d;
      v.to = neighbor(maze, v.from, d);
    } else {
      v.to = v.from;
      v.t = 0;
      v.dir = 0;
    }
  }
}

/** Turn right round on the spot, mid-corridor. */
export function reverse(v: Mover) {
  if (v.from === v.to) return;
  [v.from, v.to] = [v.to, v.from];
  v.t = 1 - v.t;
  v.dir = OPP[v.dir];
}

/** A runner goes the way you're pressing if it can, otherwise keeps going straight, otherwise stops. */
export function runnerChoice(maze: Maze, want: number) {
  return (cell: number, dir: number) => (want && maze.open[cell] & want ? want : dir && maze.open[cell] & dir ? dir : 0);
}

/**
 * Which way a monster goes from `cell`. If anyone is within `smell` steps it heads for the nearest one;
 * otherwise it wanders, not doubling back unless it hits a dead end. Returns the direction and who it's chasing.
 */
export function monsterChoice(
  maze: Maze,
  cell: number,
  dir: number,
  targets: number[],
  smell: number,
  rand: () => number,
): { dir: number; hunting: boolean } {
  if (targets.length) {
    const dist = distances(maze, cell);
    let best = -1;
    for (const t of targets) if (dist[t] >= 0 && dist[t] <= smell && (best < 0 || dist[t] < dist[best])) best = t;
    if (best === cell) return { dir: 0, hunting: true };
    if (best >= 0) {
      // walk back from the target to find the first step
      const back = distances(maze, best);
      const steps = DIRS.filter(d => maze.open[cell] & d && back[neighbor(maze, cell, d)] === back[cell] - 1);
      if (steps.length) return { dir: steps[Math.floor(rand() * steps.length)], hunting: true };
    }
  }
  const ways = DIRS.filter(d => maze.open[cell] & d);
  const forward = ways.filter(d => !dir || d !== OPP[dir]);
  const pick = forward.length ? forward : ways;
  return { dir: pick[Math.floor(rand() * pick.length)] ?? 0, hunting: false };
}
