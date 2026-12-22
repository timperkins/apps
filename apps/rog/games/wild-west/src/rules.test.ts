import { describe, expect, it } from 'vitest';
import { BOTS, EARLY, GOLD_MS, MISSED, addTotals, botShot, goldField, maxGold, planDraw, rng, scoreDraw, scoreGold } from './rules';

describe('quick draw', () => {
  it('ranks the fastest first and gives nothing for too soon or missed', () => {
    const rows = scoreDraw([
      [1, 400],
      [2, EARLY],
      [3, 250],
      [4, MISSED],
      [5, 300],
      [6, 500],
    ]);
    expect(rows.map(r => [r.id, r.pts])).toEqual([
      [3, 25],
      [5, 15],
      [1, 10],
      [6, 5],
      [2, 0],
      [4, 0],
    ]);
  });

  it('shares a place on a tie', () => {
    const rows = scoreDraw([
      [1, 300],
      [2, 300],
      [3, 310],
    ]);
    expect(rows.map(r => r.pts)).toEqual([25, 25, 10]);
  });

  it('plans the same draw for the same seed, with the cow before the bandit', () => {
    for (let seed = 1; seed < 300; seed++) {
      const a = planDraw(seed, 4);
      expect(a).toEqual(planDraw(seed, 4));
      expect(a.drawAt).toBeGreaterThanOrEqual(2400);
      if (a.fakeAt) {
        expect(a.fakeAt).toBeGreaterThanOrEqual(1500);
        expect(a.fakeAt + 900).toBeLessThanOrEqual(a.drawAt);
      }
      expect(planDraw(seed, 0).fakeAt).toBe(0);
    }
  });

  it('bots are human-ish', () => {
    const r = rng(7);
    for (const b of BOTS)
      for (let i = 0; i < 50; i++) {
        const ms = botShot(b, 4, r);
        if (ms !== EARLY) expect(ms).toBeGreaterThan(200);
      }
  });
});

describe('gold rush', () => {
  it('lays out the same field for the same seed, inside the area and the time', () => {
    const f = goldField(42);
    expect(f).toEqual(goldField(42));
    expect(f.length).toBeGreaterThan(30);
    for (const it of f) {
      expect(it.x).toBeGreaterThanOrEqual(0);
      expect(it.x).toBeLessThanOrEqual(1);
      expect(it.y).toBeGreaterThanOrEqual(0);
      expect(it.y).toBeLessThanOrEqual(1);
      expect(it.t).toBeLessThan(GOLD_MS);
    }
    expect(maxGold(f)).toBeGreaterThan(30);
  });

  it('scores by nuggets and keeps a running total', () => {
    const totals = new Map<number, number>();
    addTotals(totals, scoreDraw([[1, 300], [2, 400]]));
    const t = addTotals(totals, scoreGold([[1, 5], [2, 30]]));
    expect(t).toEqual([
      [2, 45],
      [1, 30],
    ]);
  });
});
