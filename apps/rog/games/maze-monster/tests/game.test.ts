import { describe, expect, it } from 'vitest';
import { DIRS, KEYS, OPP, buildMaze, distances, monsterSpeed, neighbor, rng, PLAYER_SPEED } from '../src/maze';
import { advance, monsterChoice, moverPos, newMover, runnerChoice } from '../src/move';

describe('maze', () => {
  it('is the same for the same seed', () => {
    const a = buildMaze(42),
      b = buildMaze(42);
    expect(Array.from(a.open)).toEqual(Array.from(b.open));
    expect(a.keys).toEqual(b.keys);
  });

  it('has walls that match on both sides', () => {
    const m = buildMaze(7);
    for (let c = 0; c < m.w * m.h; c++)
      for (const d of DIRS) {
        const n = neighbor(m, c, d);
        if (n < 0) expect(m.open[c] & d).toBe(0);
        else expect(Boolean(m.open[c] & d)).toBe(Boolean(m.open[n] & OPP[d]));
      }
  });

  it('can always be finished: every key and the exit can be reached from the start', () => {
    for (let seed = 1; seed < 200; seed++) {
      const m = buildMaze(seed);
      const dist = distances(m, m.start);
      expect(m.keys).toHaveLength(KEYS);
      expect(new Set(m.keys).size).toBe(KEYS);
      for (const k of [...m.keys, m.exit, m.lair, ...m.boots]) expect(dist[k]).toBeGreaterThan(0);
      for (const k of m.keys) expect([m.start, m.exit, m.lair, m.lair2]).not.toContain(k);
    }
  });

  it('has loops to run around', () => {
    const m = buildMaze(3);
    let edges = 0;
    for (let c = 0; c < m.w * m.h; c++) for (const d of DIRS) if (m.open[c] & d) edges++;
    expect(edges / 2).toBeGreaterThan(m.w * m.h - 1);
  });
});

describe('moving', () => {
  it('a runner stops at a wall and goes on when it can turn', () => {
    const m = buildMaze(11);
    const v = newMover(m.start);
    const way = DIRS.find(d => m.open[m.start] & d)!;
    advance(m, v, 0.5, runnerChoice(m, way));
    expect(v.dir).toBe(way);
    const [x, y] = moverPos(m, v);
    expect(Math.hypot(x - 0.5, y - (m.h - 0.5))).toBeCloseTo(0.5);
    // running a long way never goes through a wall
    for (let i = 0; i < 200; i++) {
      const before = v.from;
      advance(m, v, 0.3, runnerChoice(m, DIRS[i % 4]));
      if (v.from !== before) expect(distances(m, before)[v.from]).toBeLessThanOrEqual(2);
    }
  });

  it('a monster that smells you heads straight for you', () => {
    const m = buildMaze(5);
    const target = m.start;
    let cell = m.lair,
      dir = 0;
    const rand = rng(1);
    const d0 = distances(m, target)[cell];
    for (let i = 0; i < d0; i++) {
      const c = monsterChoice(m, cell, dir, [target], 999, rand);
      expect(c.hunting).toBe(true);
      dir = c.dir;
      cell = neighbor(m, cell, dir);
    }
    expect(cell).toBe(target);
  });

  it('a monster too far away wanders', () => {
    const m = buildMaze(5);
    const c = monsterChoice(m, m.lair, 0, [m.start], 1, rng(2));
    expect(c.hunting).toBe(false);
    expect(m.open[m.lair] & c.dir).toBeTruthy();
  });

  it('monsters start slower than you and end up faster', () => {
    expect(monsterSpeed(0)).toBeLessThan(PLAYER_SPEED);
    expect(monsterSpeed(120)).toBeGreaterThan(PLAYER_SPEED);
  });
});
