/** Shared boards (and their cards) are seen by both people; private ones only by whoever made them. */
export type Scope = 'shared' | 'private';

/** The first board, which holds every shared card made before there were boards. */
export const DEFAULT_BOARD = 'default';

export interface Board {
  id: string;
  title: string;
  order: number;
  scope: Scope;
  /** The tab's colour, once someone has picked one. */
  color?: string;
}

export interface Section {
  id: string;
  title: string;
  color: string;
  order: number;
  boardId: string;
  scope: Scope;
  /** The card's paper colour, once someone has picked one. */
  paper?: string;
  /** Email of whoever put the card up (cards made before this was recorded have none). */
  createdBy?: string;
  /** Their Google photo when they made it. */
  createdByPhoto?: string;
}

export interface Item {
  id: string;
  sectionId: string;
  text: string;
  order: number;
  done: boolean;
  /** Crossed off with a red X: not done, but taken off the active list like a completed item. */
  skipped: boolean;
  scope: Scope;
  /** Milliseconds since epoch, or null while the item is open. */
  completedAt: number | null;
  /** Email of whoever wrote the item. */
  createdBy?: string;
  /** Their Google photo when they wrote it. */
  createdByPhoto?: string;
}

/** When an item completed at `completedAt` moves off the board: the next local midnight. */
export function moveOffAt(completedAt: number): number {
  const d = new Date(completedAt);
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}

/**
 * Splits a section's items into what's on the board (open items, plus items completed today, which
 * keep their place until midnight) and the collapsed completed list (newest first).
 */
export function partitionItems(items: Item[], now: number): { board: Item[]; completed: Item[] } {
  const board: Item[] = [];
  const completed: Item[] = [];
  for (const item of items) {
    if (item.done && item.completedAt !== null && now >= moveOffAt(item.completedAt)) {
      completed.push(item);
    } else {
      board.push(item);
    }
  }
  board.sort((a, b) => a.order - b.order);
  completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  return { board, completed };
}

/** The earliest time at which an item on the board will move to the completed list, if any. */
export function nextMoveOff(items: Item[], now: number): number | null {
  let next: number | null = null;
  for (const item of items) {
    if (!item.done || item.completedAt === null) continue;
    const at = moveOffAt(item.completedAt);
    if (at > now && (next === null || at < next)) next = at;
  }
  return next;
}

/**
 * The order value for an item dropped at `to` in `list` (the board, sorted, including the moved item
 * at its old index `from`). Returns null if the neighbours' orders are too close and the section
 * needs renumbering.
 */
export function orderForMove(list: Item[], from: number, to: number): number | null {
  const without = list.filter((_, i) => i !== from);
  const before = without[to - 1];
  const after = without[to];
  let value: number;
  if (!before && !after) value = 0;
  else if (!before) value = after.order - 1;
  else if (!after) value = before.order + 1;
  else value = (before.order + after.order) / 2;
  if ((before && value <= before.order) || (after && value >= after.order)) return null;
  return value;
}

/** Order value for a new item at the bottom of a section. */
export function orderForNew(items: Item[]): number {
  return items.reduce((max, item) => Math.max(max, item.order), 0) + 1;
}
