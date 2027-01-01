import { describe, expect, it } from 'vitest';
import { apply, canMove, catchUp, cleanAction, cleanCity, newCity, stats, tick, W, type City } from '../src/game';

const empty = (): City => {
  const c = newCity(42, 0);
  for (const t of c.tiles) t.g = 'sand';
  c.pearls = 1000;
  return c;
};

describe('building', () => {
  it('houses need air before anyone moves in', () => {
    const c = empty();
    apply(c, { k: 'build', x: 0, y: 0, b: 'house' }, 1);
    apply(c, { k: 'build', x: 8, y: 11, b: 'kelp' }, 1);
    expect(stats(c).homes).toBe(0);
    expect(stats(c).noAir).toBe(1);
    apply(c, { k: 'build', x: 2, y: 2, b: 'pump' }, 1);
    expect(stats(c).homes).toBe(4);
  });

  it('food limits how many can live here', () => {
    const c = empty();
    apply(c, { k: 'build', x: 4, y: 4, b: 'pump' }, 1);
    for (let x = 2; x <= 6; x++) apply(c, { k: 'build', x, y: 5, b: 'house' }, 1);
    expect(stats(c).max).toBe(0);
    apply(c, { k: 'build', x: 0, y: 11, b: 'kelp' }, 1);
    expect(stats(c).max).toBe(8);
  });

  it('costs pearls and refuses when broke or locked', () => {
    const c = empty();
    c.pearls = 12;
    expect(apply(c, { k: 'build', x: 0, y: 0, b: 'house' }, 1).error).toBeUndefined();
    expect(c.pearls).toBe(2);
    expect(apply(c, { k: 'build', x: 1, y: 0, b: 'house' }, 1).error).toMatch(/pearls/);
    c.pearls = 1000;
    expect(apply(c, { k: 'build', x: 1, y: 0, b: 'palace' }, 1).error).toMatch(/fish people/);
    expect(apply(c, { k: 'build', x: 0, y: 0, b: 'kelp' }, 1).error).toMatch(/already/);
  });

  it('rocks cost pearls to clear and chests give them', () => {
    const c = empty();
    c.pearls = 10;
    c.tiles[0].g = 'rock';
    c.tiles[1].g = 'chest';
    apply(c, { k: 'tap', x: 0, y: 0 }, 1);
    expect(c.tiles[0].g).toBe('sand');
    expect(c.pearls).toBe(5);
    apply(c, { k: 'tap', x: 1, y: 0 }, 1);
    expect(c.pearls).toBe(35);
  });
});

describe('time', () => {
  it('fish people move in, pay pearls and earn stars', () => {
    const c = empty();
    c.pearls = 0;
    // pump in the middle, 4 houses around it, 2 kelp farms
    c.tiles[5 * W + 4].b = 'pump';
    for (const x of [2, 3, 5, 6]) c.tiles[5 * W + x].b = 'house';
    c.tiles[0].b = 'kelp';
    c.tiles[1].b = 'kelp';
    for (let i = 0; i < 30; i++) tick(c, 1);
    expect(c.pop).toBe(16);
    expect(c.stars).toBe(1);
    expect(c.pearls).toBeGreaterThan(30);
  });

  it('an unscared shark steals pearls, a scared one gives some', () => {
    const c = empty();
    c.pearls = 100;
    c.shark = { x0: -1, y0: 3, x1: W, y1: 3, age: 0, dur: 10 };
    const ev = tick(c, 10.5);
    expect(ev.some((e) => e.kind === 'bite')).toBe(true);
    expect(c.pearls).toBe(80);
    c.shark = { x0: -1, y0: 3, x1: W, y1: 3, age: 0, dur: 10 };
    apply(c, { k: 'shark' }, 2);
    expect(c.shark).toBeNull();
    expect(c.pearls).toBe(88);
  });

  it('catches up while closed, at most an hour, with no sharks', () => {
    const c = empty();
    c.pearls = 0;
    c.tiles[5 * W + 4].b = 'pump';
    c.tiles[5 * W + 3].b = 'house';
    c.tiles[0].b = 'kelp';
    c.savedAt = 0;
    const got = catchUp(c, 5 * 3600 * 1000);
    expect(c.shark).toBeNull();
    expect(got).toBeGreaterThan(0);
    expect(got).toBeLessThan(3600);
  });
});

describe('seas', () => {
  it('five stars open the next sea, with the buildings you know', () => {
    const c = empty();
    expect(apply(c, { k: 'next' }, 1).error).toBeDefined();
    c.stars = 5;
    c.pop = c.best = 150;
    expect(canMove(c)).toBe(true);
    apply(c, { k: 'next' }, 1);
    expect(c.sea).toBe(1);
    expect(c.stars).toBe(0);
    expect(c.pop).toBe(0);
    c.tiles[0].g = 'sand';
    c.pearls = 1000;
    expect(apply(c, { k: 'build', x: 0, y: 0, b: 'palace' }, 1).error).toBeUndefined();
  });

  it('a big shark needs more than one tap', () => {
    const c = empty();
    c.shark = { x0: -1, y0: 3, x1: W, y1: 3, age: 0, dur: 10, hp: 2 };
    apply(c, { k: 'shark' }, 1);
    expect(c.shark?.hp).toBe(1);
    apply(c, { k: 'shark' }, 1);
    expect(c.shark).toBeNull();
  });
});

describe('cleaning', () => {
  it('rejects junk and keeps good cities', () => {
    expect(cleanCity(null)).toBeNull();
    expect(cleanCity({ tiles: [] })).toBeNull();
    const c = newCity(1, 0);
    expect(cleanCity(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(cleanAction({ k: 'build', x: 1, y: 1, b: 'castle' })).toBeNull();
    expect(cleanAction({ k: 'build', x: 1, y: 1, b: 'house' })).toEqual({ k: 'build', x: 1, y: 1, b: 'house' });
  });
});
