import { describe, expect, it } from 'vitest';
import { nextMoveOff, orderForMove, orderForNew, partitionItems, type Item } from './model';

function item(id: string, order: number, completedAt: number | null = null): Item {
  return { id, sectionId: 's', text: id, order, done: completedAt !== null, skipped: false, scope: 'shared', completedAt };
}

// Local times, so the tests pass in any time zone.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

describe('partitionItems', () => {
  it('keeps items completed today in place and moves earlier ones off', () => {
    const now = at(3, 9);
    const items = [item('c', 3), item('old', 1, at(2, 23, 59)), item('new', 2, at(3, 0, 5)), item('a', 0)];
    const { board, completed } = partitionItems(items, now);
    expect(board.map((i) => i.id)).toEqual(['a', 'new', 'c']);
    expect(completed.map((i) => i.id)).toEqual(['old']);
  });

  it('moves an item off exactly at midnight and sorts completed newest first', () => {
    const items = [item('x', 0, at(2, 18)), item('y', 1, at(1, 12)), item('z', 2, at(2, 8))];
    expect(partitionItems(items, at(2, 23, 59)).completed).toEqual([items[1]]);
    expect(partitionItems(items, at(3, 0)).completed.map((i) => i.id)).toEqual(['x', 'z', 'y']);
  });
});

describe('nextMoveOff', () => {
  it('is the next midnight after a completed item', () => {
    const items = [item('a', 0), item('b', 1, at(3, 22))];
    expect(nextMoveOff(items, at(3, 23))).toBe(at(4, 0));
    expect(nextMoveOff([item('a', 0)], at(3, 23))).toBeNull();
  });
});

describe('orderForMove', () => {
  const list = [item('a', 1), item('b', 2), item('c', 3), item('d', 4)];
  it('moves down between neighbours', () => {
    expect(orderForMove(list, 0, 2)).toBe(3.5);
  });
  it('moves to the top and bottom', () => {
    expect(orderForMove(list, 2, 0)).toBe(0);
    expect(orderForMove(list, 0, 3)).toBe(5);
  });
  it('asks for renumbering when neighbours collide', () => {
    expect(orderForMove([item('a', 1), item('b', 1), item('c', 2)], 2, 1)).toBeNull();
  });
});

describe('orderForNew', () => {
  it('goes after the last item', () => {
    expect(orderForNew([item('a', 1), item('b', 7)])).toBe(8);
    expect(orderForNew([])).toBe(1);
  });
});
