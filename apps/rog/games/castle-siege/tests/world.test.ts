import { describe, expect, it } from 'vitest';
import {
  BUDGET,
  CROWN,
  PLOT_H,
  PLOT_W,
  STONE,
  WOOD,
  botShot,
  cleanCastle,
  colHeight,
  crownAt,
  dropBlock,
  emptyCastle,
  explode,
  fire,
  idx,
  launchPoint,
  newWorld,
  nextTurn,
  plotLeft,
  randomCastle,
  removeBlock,
  spent,
  winner,
} from '../src/world';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe('building', () => {
  it('stacks blocks and drops the ones above when one is taken out', () => {
    const c = emptyCastle();
    dropBlock(c, 3, STONE);
    dropBlock(c, 3, WOOD);
    dropBlock(c, 3, CROWN);
    expect(colHeight(c, 3)).toBe(3);
    removeBlock(c, 3, 0);
    expect(c.cells[idx(3, 0)]).toBe(WOOD);
    expect(c.cells[idx(3, 1)]).toBe(CROWN);
  });

  it('keeps to the budget and one crown', () => {
    const c = emptyCastle();
    let n = 0;
    while (dropBlock(c, n % PLOT_W, STONE)) n++;
    expect(spent(c)).toBeLessThanOrEqual(BUDGET);
    dropBlock(c, 0, CROWN);
    dropBlock(c, 5, CROWN);
    expect(c.cells.filter(v => v === CROWN)).toHaveLength(1);
    expect(crownAt(c)?.x).toBe(5);
  });

  it('random castles are legal and have a crown', () => {
    const r = seeded(7);
    for (let k = 0; k < 30; k++) {
      const c = randomCastle(r);
      expect(spent(c)).toBeLessThanOrEqual(BUDGET);
      expect(crownAt(c)).not.toBeNull();
      expect(cleanCastle(JSON.parse(JSON.stringify(c)))).not.toBeNull();
    }
  });

  it('turns down castles with no crown, too many blocks or the wrong size', () => {
    expect(cleanCastle({ cells: [1, 2] })).toBeNull();
    expect(cleanCastle(emptyCastle())).toBeNull();
    const rich = emptyCastle();
    rich.cells.fill(STONE);
    rich.cells[0] = CROWN;
    expect(cleanCastle(rich)).toBeNull();
  });
});

describe('the siege', () => {
  it('a blast on the crown knocks that castle out', () => {
    const a = emptyCastle(),
      b = emptyCastle();
    dropBlock(a, 2, CROWN);
    dropBlock(b, 6, CROWN);
    const w = newWorld([a, b]);
    const e = explode(w, plotLeft(1) + 6.5, 0.5, 1.3);
    expect(e.knocked).toEqual([1]);
    expect(winner(w)).toBe(0);
    expect(nextTurn(w, 0)).toBe(0);
  });

  it('stone takes two outer hits', () => {
    const a = emptyCastle();
    dropBlock(a, 0, CROWN);
    for (let x = 4; x < 8; x++) dropBlock(a, x, STONE);
    const w = newWorld([a]);
    // lands two cells away, so the cell at x=4 only gets the edge of it
    explode(w, plotLeft(0) + 4.5 - 1.6, 0.5, 1.3);
    expect(w.castles[0].cells[idx(4, 0)]).toBe(STONE);
    expect(w.castles[0].dmg[idx(4, 0)]).toBe(1);
    explode(w, plotLeft(0) + 4.5 - 1.6, 0.5, 1.3);
    expect(w.castles[0].cells[idx(4, 0)]).toBe(0);
  });

  it('a shot flies and lands somewhere, using up a bomb', () => {
    const r = seeded(3);
    const w = newWorld([randomCastle(r), randomCastle(r)]);
    const res = fire(w, { shooter: 0, angle: Math.PI / 4, power: 0.7, ammo: 'bomb' });
    expect(res.paths[0].length).toBeGreaterThan(5);
    expect(res.paths[0][0]).toEqual(launchPoint(0));
    expect(w.ammo[0].bomb).toBe(1);
    expect(res.blasts).toHaveLength(1);
  });

  it('a triple shot throws three balls', () => {
    const w = newWorld([randomCastle(seeded(1)), randomCastle(seeded(2))]);
    const res = fire(w, { shooter: 1, angle: (3 * Math.PI) / 4, power: 0.8, ammo: 'triple' });
    expect(res.paths).toHaveLength(3);
    expect(w.ammo[1].triple).toBe(0);
    // none left: falls back to a rock
    expect(fire(w, { shooter: 1, angle: 2, power: 0.5, ammo: 'triple' }).shot.ammo).toBe('rock');
  });

  it('a sharp computer knocks a bare crown out within a few shots', () => {
    const r = seeded(11);
    const a = emptyCastle(),
      b = emptyCastle();
    dropBlock(a, 6, CROWN);
    dropBlock(b, 6, CROWN);
    const w = newWorld([a, b, randomCastle(r)]);
    w.alive[2] = false; // only aims at castle 1
    let shots = 0;
    while (w.alive[1] && shots < 6) {
      fire(w, botShot(w, 0, 1, shots, r));
      shots++;
    }
    expect(w.alive[1]).toBe(false);
  });

  it('every cell of a castle is inside its plot', () => {
    expect(plotLeft(1) - (plotLeft(0) + PLOT_W)).toBeGreaterThan(0);
    expect(PLOT_H).toBeGreaterThan(8);
  });
});
