import { describe, expect, it } from 'vitest';
import { ARMOR, GUNS, LOOT, PLANETS, SHOP, SLOTS } from '../src/data';
import { bagValue, buy, countKill, fresh, nextItem, parse, pipIsFree, sell, unlocked } from '../src/save';

describe('treasure', () => {
  it('drops a special gem on every tenth bad guy, counting across hunts', () => {
    const s = fresh();
    const gems = Array.from({ length: 30 }, () => countKill(s)).flatMap((g, i) => (g ? [i + 1] : []));
    expect(gems).toEqual([10, 20, 30]);
  });
  it('turns sold treasure into coins once', () => {
    const s = fresh();
    s.bag.eye = 3;
    s.bag.gem = 2;
    expect(bagValue(s)).toBe(3 * LOOT.eye.price + 2 * LOOT.gem.price);
    expect(sell(s, 'gem')).toBe(2 * LOOT.gem.price);
    expect(sell(s, 'gem')).toBe(0);
    expect(s.coins).toBe(2 * LOOT.gem.price);
    expect(s.bag.eye).toBe(3);
  });
});

describe('shop', () => {
  it('sells the next item only when you can pay', () => {
    const s = fresh();
    s.coins = GUNS[1].price - 1;
    expect(buy(s, 'gun')).toBe(false);
    s.coins++;
    expect(buy(s, 'gun')).toBe(true);
    expect([s.coins, s.gear.gun]).toEqual([0, 1]);
  });
  it('stops at the best item', () => {
    const s = fresh();
    s.coins = 1e6;
    for (const k of SLOTS) {
      while (buy(s, k));
      expect(s.gear[k]).toBe(SHOP[k].length - 1);
      expect(nextItem(s, k)).toBeUndefined();
    }
  });
  it('gives more hearts with every armor', () => {
    for (let i = 1; i < ARMOR.length; i++) expect(ARMOR[i].hearts).toBeGreaterThan(ARMOR[i - 1].hearts);
  });
});

describe('planets and saves', () => {
  it('opens planets one at a time and frees Pip at the end', () => {
    const s = fresh();
    expect(PLANETS.map((_, i) => unlocked(s, i))).toEqual([true, false, false, false, false, false]);
    s.wins[0] = 1;
    expect(unlocked(s, 1)).toBe(true);
    expect(pipIsFree(s)).toBe(false);
    s.wins[PLANETS.length - 1] = 1;
    expect(pipIsFree(s)).toBe(true);
  });
  it('reads back what it wrote, and survives broken saves', () => {
    const s = fresh();
    s.coins = 55;
    s.wins[2] = 3;
    s.gear.armor = 2;
    expect(parse(JSON.stringify(s))).toEqual(s);
    expect(parse('not json')).toEqual(fresh());
    expect(parse(null)).toEqual(fresh());
    const odd = parse('{"coins":-5,"gear":{"gun":99},"wins":[1]}');
    expect([odd.coins, odd.gear.gun, odd.wins]).toEqual([0, GUNS.length - 1, [1, 0, 0, 0, 0, 0]]);
  });
});
