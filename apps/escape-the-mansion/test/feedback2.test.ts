import { describe, expect, it } from 'vitest';
import { Game, SMOKE_R } from '../src/game';
import { findPath, generateLevel } from '../src/level';
import { itemWeights } from '../src/powerups';
import { trackForLevel } from '../src/audio';
import { THEMES, isLocationStart, locationIndex, themeFor } from '../src/themes';
import { THEME_PROPS } from '../src/props';

const T = 32;
const still = { mx: 0, my: 0, action: false };

describe('feedback round 2: locations and music', () => {
  it('changes location every 3 levels: underground, then the mansion, then outdoors', () => {
    for (let n = 1; n <= 18; n++) expect(themeFor(n).zone).toBe('underground');
    for (let n = 19; n <= 39; n++) expect(themeFor(n).zone).toBe('mansion');
    for (let n = 40; n <= 49; n++) expect(themeFor(n).zone).toBe('outdoors');
    expect(themeFor(50).zone).toBe('finale');
    for (let n = 2; n <= 45; n++) expect(isLocationStart(n)).toBe((n - 1) % 3 === 0);
    expect(new Set(Array.from({ length: 49 }, (_, i) => locationIndex(i + 1))).size).toBe(16);
    for (const name of ['The Clock Room', 'The Aviary', 'The Art Gallery', "Jeff's Master Bedroom", 'The Music Room']) expect(THEMES.some((t) => t.name === name)).toBe(true);
    for (const t of THEMES) expect(THEME_PROPS[t.id]).toBeTruthy();
  });

  it('plays Escape Mansion 3 for the first two locations, the last one and level 50, and Escape Mansion 2 on 7-9', () => {
    for (let n = 1; n <= 6; n++) expect(trackForLevel(n)).toBe('main');
    for (let n = 7; n <= 9; n++) expect(trackForLevel(n)).toBe('loop');
    for (let n = 46; n <= 50; n++) expect(trackForLevel(n)).toBe('main');
  });

  it('changes the music every time the location changes, using all the loops', () => {
    for (let n = 2; n <= 50; n++) {
      // (the first two locations share the main theme, as asked)
      if (isLocationStart(n) && n !== 4 && n !== 50) expect(trackForLevel(n)).not.toBe(trackForLevel(n - 1));
      if (!isLocationStart(n)) expect(trackForLevel(n)).toBe(trackForLevel(n - 1));
    }
    const middle = new Set(Array.from({ length: 36 }, (_, i) => trackForLevel(i + 10)));
    for (const t of ['grand', 'high', 'kitchen', 'late', 'library', 'loop']) expect(middle.has(t as never)).toBe(true);
  });
});

describe('feedback round 2: smashing, instruments, robe, smoke, finale', () => {
  it('lets Lenny smash decorations from the third location (level 7) on', () => {
    for (const [n, can] of [
      [5, false],
      [7, true],
      [20, true],
    ] as const) {
      const g = new Game(n, {});
      g.guards = []; // nobody to get in the way of the check
      g.dogs = [];
      const pr = g.props[0];
      g.p.x = (pr.x + 0.5) * T - 10;
      g.p.y = (pr.y + 0.55) * T;
      g.update(1 / 60, { mx: 1, my: 0, action: false });
      expect(pr.broken).toBe(can);
      if (can) {
        expect(g.debris.length).toBeGreaterThan(0);
        for (let i = 0; i < 120; i++) g.update(1 / 60, still);
        expect(g.debris.every((d) => d.z === 0)).toBe(true);
      }
    }
  });

  it('puts instruments in the music room that open a secret passage, which closes again on a retry', () => {
    for (const n of [34, 35, 36]) {
      const g = new Game(n, {});
      expect(g.instruments.length).toBeGreaterThanOrEqual(2);
      const ins = g.instruments[0];
      const w = ins.wall[0];
      expect(g.L.grid[w.y * g.L.w + w.x]).toBe(1);
      g.p.x = (ins.x + 0.5) * T;
      g.p.y = (ins.y + 0.55) * T;
      const rev = g.gridRev;
      g.update(1 / 60, still);
      expect(ins.played).toBe(true);
      expect(g.gridRev).toBeGreaterThan(rev);
      for (const t of ins.wall) expect(g.L.grid[t.y * g.L.w + t.x]).toBe(0);
      g.reset();
      expect(g.L.grid[w.y * g.L.w + w.x]).toBe(1);
    }
    expect(generateLevel(31, itemWeights({}, 31)).instruments.length).toBe(0);
  });

  it("Jeff's bathrobe hides Lenny from guards for 10 seconds", () => {
    const g = new Game(20, {});
    const gd = g.guards[0];
    g.p.held = 'robe';
    g.p.count = 1;
    g.update(1 / 60, { mx: 0, my: 0, action: true });
    expect(g.p.disguise).toBeGreaterThan(9.9);
    // stand right in front of the guard
    g.p.x = gd.x + Math.cos(gd.ang) * 40;
    g.p.y = gd.y + Math.sin(gd.ang) * 40;
    for (let i = 0; i < 60; i++) g.update(1 / 60, still);
    expect(g.over).toBe(null);
    expect(gd.state).not.toBe('chase');
    expect(itemWeights({}, 20).robe).toBeGreaterThan(0);
    expect(itemWeights({}, 20).robe).toBeLessThan(itemWeights({}, 20).bandage);
  });

  it('the smoke cloud is big and hides Lenny', () => {
    expect(SMOKE_R).toBeGreaterThanOrEqual(T * 4);
    const g = new Game(20, {});
    g.p.held = 'smoke';
    g.p.count = 1;
    g.update(1 / 60, { mx: 0, my: 0, action: true });
    for (let i = 0; i < 30; i++) g.update(1 / 60, still);
    g.p.x += T * 3;
    if (!g.inSmoke(g.p.x, g.p.y)) g.p.x -= T * 1.5;
    expect(g.inSmoke(g.p.x, g.p.y)).toBe(true);
  });

  it('level 50: Jeff chases from the start, and the limo only works once a torch is down', () => {
    const g = new Game(50, {});
    expect(g.jeff?.mode).toBe('boss');
    expect(g.L.torches.length).toBeGreaterThan(0);
    g.jeff = null; // keep him out of the way for this check
    g.p.x = g.L.exit.x;
    g.p.y = g.L.exit.y;
    g.update(1 / 60, still);
    expect(g.over).toBe(null);
    const t = g.L.torches[0];
    g.p.x = (t.x + 0.5) * T;
    g.p.y = (t.y + 0.55) * T;
    g.update(1 / 60, still);
    expect(g.fire).not.toBe(null);
    // the torches are reachable from the start
    expect(findPath(g.L, g.L.start.x, g.L.start.y, (t.x + 0.5) * T, (t.y + 0.5) * T, 100000)).toBeTruthy();
    g.p.x = g.L.exit.x;
    g.p.y = g.L.exit.y;
    g.update(1 / 60, still);
    expect(g.over).toBe('complete');
  });
});

describe('Hannah on level 4', () => {
  it('is locked in a cell that Lenny can unlock, then runs off with her cats', () => {
    const g = new Game(4, {});
    const spec = g.L.hannah!;
    expect(spec).toBeTruthy();
    expect(g.hannah?.state).toBe('locked');
    expect(g.hannah?.cats.length).toBe(2);
    for (const t of spec.gate) expect(g.L.grid[t.y * g.L.w + t.x]).toBe(2);
    // nobody else gets in: no guards, dogs or items in her cell
    const inCell = (x: number, y: number) => Math.abs(x - spec.x) < T * 1.1 && Math.abs(y - spec.y) < T * 1.1;
    expect(g.L.items.some((i) => inCell(i.x, i.y))).toBe(false);
    expect(g.L.guards.some((gd) => gd.route.some((r) => inCell(r.x, r.y)))).toBe(false);
    // the gate is reachable from where Lenny starts
    const gt = spec.gate[0];
    const outside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: gt.x + dx, y: gt.y + dy })).find((t) => g.L.grid[t.y * g.L.w + t.x] === 0 && !inCell((t.x + 0.5) * T, (t.y + 0.5) * T))!;
    expect(findPath(g.L, g.L.start.x, g.L.start.y, (outside.x + 0.5) * T, (outside.y + 0.5) * T, 100000)).toBeTruthy();
    g.guards.forEach((gd) => ((gd.x = -9999), (gd.y = -9999), (gd.route = [{ x: -9999, y: -9999 }])));
    g.dogs.length = 0;
    g.lasers.length = 0;
    g.spikes.length = 0;
    g.p.x = (outside.x + 0.5) * T;
    g.p.y = (outside.y + 0.5) * T;
    g.update(1 / 60, still);
    expect(g.hannah?.state).toBe('free');
    for (const t of spec.gate) expect(g.L.grid[t.y * g.L.w + t.x]).toBe(0);
    const start = { x: g.hannah!.x, y: g.hannah!.y };
    for (let i = 0; i < 120; i++) g.update(1 / 60, still);
    expect(Math.hypot(g.hannah!.x - start.x, g.hannah!.y - start.y)).toBeGreaterThan(T);
    expect(g.hannah!.cats.every((c) => Math.hypot(c.x - g.hannah!.x, c.y - g.hannah!.y) < T * 3)).toBe(true);
    for (let i = 0; i < 60 * 15; i++) g.update(1 / 60, still);
    expect(g.hannah).toBe(null);
    // caught later: she stays free and the gate stays open
    g.reset();
    expect(g.hannah).toBe(null);
    for (const t of spec.gate) expect(g.L.grid[t.y * g.L.w + t.x]).toBe(0);
    expect(generateLevel(5, itemWeights({}, 5)).hannah).toBe(null);
  });
});
