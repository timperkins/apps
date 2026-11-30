import { describe, expect, it } from 'vitest';
import { Game } from '../src/game';
import { findPath, generateLevel } from '../src/level';
import { itemWeights } from '../src/powerups';
import { ALL_KEEPSAKES, KEEPSAKES, isItemMaze } from '../src/keepsakes';
import { locationIndex } from '../src/themes';

const T = 32;
const still = { mx: 0, my: 0, action: false };

describe("item mazes: Lenny's things", () => {
  it('makes the third level of every location a maze, except level 49', () => {
    const mazes = Array.from({ length: 50 }, (_, i) => i + 1).filter(isItemMaze);
    expect(mazes).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48]);
    for (const n of mazes) {
      // the third level of its location
      expect(locationIndex(n - 2)).toBe(locationIndex(n));
      expect(locationIndex(n - 3)).not.toBe(locationIndex(n));
    }
    expect(isItemMaze(49)).toBe(false);
    expect(isItemMaze(50)).toBe(false);
    expect(new Set(ALL_KEEPSAKES.map((k) => k.id)).size).toBe(16);
    for (const id of ['backpack', 'comb', 'mp3', 'snowglobe', 'shirt', 'socks', 'cube', 'watch', 'teddy', 'toothbrush', 'harmonica', 'gum', 'candy'])
      expect(ALL_KEEPSAKES.some((k) => k.id === id)).toBe(true);
  });

  it.each(Object.keys(KEEPSAKES).map(Number))('level %i has no enemies or traps, and a reachable keepsake', (n) => {
    const L = generateLevel(n, itemWeights({}, n));
    expect(L.maze).toBe(true);
    expect(L.guards.length + L.dogs.length + L.lasers.length + L.cameras.length + L.spikes.length).toBe(0);
    expect(L.keepsake?.kind).toBe(KEEPSAKES[n].id);
    const k = L.keepsake!;
    expect(findPath(L, L.start.x, L.start.y, k.x, k.y, 1e6)).not.toBeNull();
    expect(findPath(L, k.x, k.y, L.exit.x, L.exit.y, 1e6)).not.toBeNull();
  });

  it('level 49 is a regular level with enemies', () => {
    const L = generateLevel(49, itemWeights({}, 49));
    expect(L.maze).toBe(false);
    expect(L.keepsake).toBeNull();
    expect(L.guards.length).toBeGreaterThan(0);
    expect(L.dogs.length).toBeGreaterThan(0);
  });

  it("won't let Lenny leave until he's picked up his thing", () => {
    const g = new Game(6, {});
    g.p.x = g.L.exit.x;
    g.p.y = g.L.exit.y;
    g.update(1 / 60, still);
    expect(g.over).toBe(null);
    const k = g.L.keepsake!;
    g.p.x = k.x;
    g.p.y = k.y + 4;
    g.update(1 / 60, still);
    expect(g.keepsakeGot).toBe(true);
    expect(g.bubbles.some((b) => b.who === 'lenny' && b.text === KEEPSAKES[6].line)).toBe(true);
    g.p.x = g.L.exit.x;
    g.p.y = g.L.exit.y;
    g.update(1 / 60, still);
    expect(g.over).toBe('complete');
    g.reset();
    expect(g.keepsakeGot).toBe(false);
  });
});

describe('smashing and the sledgehammer', () => {
  it('smashing gives XP, builds combos, leaves a mess and winds Jeff up', () => {
    const g = new Game(20, {});
    g.guards = [];
    g.dogs = [];
    g.lasers = [];
    g.spikes = [];
    g.cameras = [];
    g.L.cameo = null;
    let xp = 0;
    let rants = 0;
    const smashes = Math.min(g.props.length, 4);
    for (let i = 0; i < smashes; i++) {
      const pr = g.props[i];
      g.p.x = (pr.x + 0.5) * T - 10;
      g.p.y = (pr.y + 0.55) * T;
      g.update(1 / 60, { mx: 1, my: 0, action: false });
      for (const e of g.events) {
        if (e.type === 'xp') xp += e.amount;
        if (e.type === 'intercom') rants++;
      }
      expect(pr.broken).toBe(true);
      for (let f = 0; f < 10; f++) g.update(1 / 60, still); // past the hit-stop
    }
    expect(smashes).toBeGreaterThanOrEqual(3);
    expect(g.smashCount).toBe(smashes);
    expect(g.combo).toBe(smashes);
    expect(xp).toBeGreaterThan(smashes * 2);
    expect(g.mess.length).toBeGreaterThanOrEqual(smashes * 3);
    expect(rants).toBe(1);
    g.reset();
    expect(g.mess.length).toBe(0);
  });

  it('a lot of mess over the game frazzles Jeff sooner', () => {
    expect(new Game(12, {}, 0).jstage).toBe(1);
    expect(new Game(12, {}, 60).jstage).toBe(2);
    expect(new Game(45, {}, 500).jstage).toBe(4);
  });

  it('level 9 has a sledgehammer that smashes through one wall', () => {
    const g = new Game(9, {});
    const hammer = g.items.find((i) => i.kind === 'hammer');
    expect(hammer).toBeTruthy();
    expect(findPath(g.L, g.L.start.x, g.L.start.y, hammer!.x, hammer!.y, 1e6)).not.toBeNull();
    g.p.x = hammer!.x;
    g.p.y = hammer!.y + 4;
    g.update(1 / 60, still);
    expect(g.p.held).toBe('hammer');
    // find a spot facing an inner wall
    const L = g.L;
    let spot: { x: number; y: number } | null = null;
    for (let ty = 2; ty < L.h - 2 && !spot; ty++)
      for (let tx = 1; tx < L.w - 3 && !spot; tx++)
        if (!L.grid[ty * L.w + tx] && L.grid[ty * L.w + tx + 1] && !L.grid[ty * L.w + tx + 2]) spot = { x: tx, y: ty };
    expect(spot).toBeTruthy();
    g.p.x = (spot!.x + 0.5) * T;
    g.p.y = (spot!.y + 0.5) * T + 6;
    g.p.face = 'right';
    const rev = g.gridRev;
    g.update(1 / 60, { mx: 0, my: 0, action: true });
    expect(L.grid[spot!.y * L.w + spot!.x + 1]).toBe(0);
    expect(g.gridRev).toBeGreaterThan(rev);
    expect(g.p.held).toBe(null);
    expect(g.brokenWalls.size).toBeGreaterThanOrEqual(2);
    // the wall comes back if Lenny is caught and retries
    g.reset();
    expect(L.grid[spot!.y * L.w + spot!.x + 1]).toBe(1);
  });

  it("won't break the outer wall, and keeps the hammer for a better swing", () => {
    const g = new Game(9, {});
    g.p.held = 'hammer';
    g.p.count = 1;
    const L = g.L;
    let ty = 1;
    while (L.grid[ty * L.w + 1]) ty++;
    g.p.x = 1.5 * T;
    g.p.y = (ty + 0.5) * T + 6;
    g.p.face = 'left';
    g.update(1 / 60, { mx: 0, my: 0, action: true });
    expect(L.grid[ty * L.w]).toBe(1);
    expect(g.p.held).toBe('hammer');
  });
});
