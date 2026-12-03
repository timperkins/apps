import { describe, expect, it } from 'vitest';
import { nextMoveOff, orderForMove, orderForNew, partitionItems, type Item } from './model';

const HOUR = 60 * 60 * 1000;
const now = 1_000 * HOUR;

function item(id: string, order: number, completedAt: number | null = null): Item {
  return { id, sectionId: 's', text: id, order, done: completedAt !== null, completedAt };
}

describe('partitionItems', () => {
  it('keeps recently completed items in place and moves old ones off', () => {
    const items = [item('c', 3), item('old', 1, now - 25 * HOUR), item('new', 2, now - 1 * HOUR), item('a', 0)];
    const { board, completed } = partitionItems(items, now);
    expect(board.map((i) => i.id)).toEqual(['a', 'new', 'c']);
    expect(completed.map((i) => i.id)).toEqual(['old']);
  });

  it('moves an item off exactly at 24 hours and sorts completed newest first', () => {
    const items = [item('x', 0, now - 24 * HOUR), item('y', 1, now - 48 * HOUR), item('z', 2, now - 30 * HOUR)];
    expect(partitionItems(items, now).completed.map((i) => i.id)).toEqual(['x', 'z', 'y']);
  });
});

describe('nextMoveOff', () => {
  it('finds the soonest pending move', () => {
    const items = [item('a', 0), item('b', 1, now - 23 * HOUR), item('c', 2, now - 2 * HOUR)];
    expect(nextMoveOff(items, now)).toBe(now + HOUR);
    expect(nextMoveOff([item('a', 0)], now)).toBeNull();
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
