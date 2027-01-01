// Tic tac toe rules and the bot. No DOM here.
export type Mark = 'X' | 'O';
export type Cell = Mark | null;
export type Board = Cell[]; // 9 cells, row by row
export type Level = 'easy' | 'medium' | 'hard';

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function winner(b: Board): { mark: Mark; line: number[] } | null {
  for (const line of LINES) {
    const [a, c, d] = line;
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return { mark: b[a]!, line };
  }
  return null;
}

export const isFull = (b: Board) => b.every((c) => c !== null);
export const other = (m: Mark): Mark => (m === 'X' ? 'O' : 'X');
const empties = (b: Board) => b.flatMap((c, i) => (c ? [] : [i]));
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Score from `me`'s side: +10 win, -10 loss, 0 draw; faster wins score higher. */
function minimax(b: Board, turn: Mark, me: Mark, depth: number): number {
  const w = winner(b);
  if (w) return w.mark === me ? 10 - depth : depth - 10;
  if (isFull(b)) return 0;
  let best = turn === me ? -Infinity : Infinity;
  for (const i of empties(b)) {
    b[i] = turn;
    const s = minimax(b, other(turn), me, depth + 1);
    b[i] = null;
    best = turn === me ? Math.max(best, s) : Math.min(best, s);
  }
  return best;
}

function bestMoves(b: Board, me: Mark): number[] {
  let best = -Infinity;
  let moves: number[] = [];
  for (const i of empties(b)) {
    b[i] = me;
    const s = minimax(b, other(me), me, 1);
    b[i] = null;
    if (s > best) { best = s; moves = [i]; } else if (s === best) moves.push(i);
  }
  return moves;
}

/** A move that finishes a line for `m`, if there is one. */
function finishing(b: Board, m: Mark): number | undefined {
  return empties(b).find((i) => {
    b[i] = m;
    const w = winner(b);
    b[i] = null;
    return !!w;
  });
}

// ---------- vanishing marks: each side keeps only its 3 newest marks, so it never ends in a tie ----------
export const KEEP = 3;
/** Each side's squares, oldest first. */
export type Order = Record<Mark, number[]>;

/** Puts a mark down and takes the oldest one away. Returns the square that was emptied, or -1. */
export function vanishPlay(b: Board, order: Order, m: Mark, i: number): number {
  b[i] = m;
  order[m].push(i);
  if (order[m].length <= KEEP) return -1;
  const gone = order[m].shift()!;
  b[gone] = null;
  return gone;
}

function vanishScore(b: Board, order: Order, turn: Mark, depth: number): number {
  let best = -Infinity;
  for (const i of empties(b)) {
    const gone = vanishPlay(b, order, turn, i);
    const s = winner(b) ? 10 + depth : depth > 0 ? -vanishScore(b, order, other(turn), depth - 1) : 0;
    order[turn].pop();
    b[i] = null;
    if (gone >= 0) { order[turn].unshift(gone); b[gone] = turn; }
    best = Math.max(best, s);
    if (best >= 10 + depth) break;
  }
  return best;
}

export function vanishBot(b: Board, order: Order, me: Mark, level: Level): number {
  const open = empties(b);
  if (level === 'easy' && Math.random() < 0.7) return pick(open);
  const depth = level === 'hard' ? 5 : 1; // how many moves it looks ahead
  let best = -Infinity, moves: number[] = [];
  for (const i of open) {
    const b2 = [...b], o2: Order = { X: [...order.X], O: [...order.O] };
    vanishPlay(b2, o2, me, i);
    const s = winner(b2) ? 100 : -vanishScore(b2, o2, other(me), depth - 1);
    if (s > best) { best = s; moves = [i]; } else if (s === best) moves.push(i);
  }
  return pick(moves);
}

export function botMove(b: Board, me: Mark, level: Level): number {
  const open = empties(b);
  if (level === 'easy') return Math.random() < 0.25 ? pick(bestMoves(b, me)) : pick(open);
  if (level === 'medium') {
    const win = finishing(b, me);
    if (win !== undefined) return win;
    const block = finishing(b, other(me));
    if (block !== undefined && Math.random() < 0.85) return block;
    if (b[4] === null && Math.random() < 0.5) return 4;
    return pick(open);
  }
  if (open.length === 9) return pick([0, 2, 4, 6, 8]); // any corner or the middle is a perfect first move
  return pick(bestMoves(b, me)); // hard: never loses
}
