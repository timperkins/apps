import { describe, expect, it } from 'vitest';
import { cleanCard, gainXp, MAX_LEVEL, mulberry, newBug, prize, statsFor, SPECIES_ORDER, xpToNext } from '../src/bugs';
import { ARENA_R, forfeit, newWorld, safeRadius, snapOf, step, wildEntries, type Entry } from '../src/sim';

const player = (id: number, species: Entry['card']['species'] = 'ant', level = 3): Entry => ({ id, name: `P${id}`, color: '#fff', card: { name: `P${id}`, species, level }, bot: false });

describe('bugs', () => {
  it('get stronger with levels', () => {
    for (const s of SPECIES_ORDER) {
      const a = statsFor(s, 1);
      const b = statsFor(s, MAX_LEVEL);
      expect(b.maxHp).toBeGreaterThan(a.maxHp);
      expect(b.atk).toBeGreaterThan(a.atk);
    }
  });
  it('level up from XP and stop at the top', () => {
    const b = newBug('beetle', mulberry(1));
    expect(gainXp(b, xpToNext(1))).toBe(1);
    expect(b.level).toBe(2);
    gainXp(b, 100000);
    expect(b.level).toBe(MAX_LEVEL);
    expect(gainXp(b, 50)).toBe(0);
  });
  it('clean cards from other devices', () => {
    expect(cleanCard({ species: 'dragon', level: 3 })).toBeNull();
    expect(cleanCard({ species: 'ant', level: 99, name: '<b>Zed</b>' })).toEqual({ species: 'ant', level: MAX_LEVEL, name: 'bZed/b' });
  });
  it('pay more for winning', () => {
    expect(prize(1, 4, 0).sugar).toBeGreaterThan(prize(4, 4, 0).sugar);
    expect(prize(3, 4, 2).sugar).toBeGreaterThan(prize(3, 4, 0).sugar);
  });
});

describe('arena', () => {
  it('waits for the countdown before anyone moves', () => {
    const w = newWorld([player(1), player(2)], mulberry(2));
    const x = w.fighters[0].x;
    w.fighters[0].input.mx = 1;
    step(w, 1);
    expect(w.fighters[0].x).toBe(x);
  });
  it('lets a bite hurt the bug in front', () => {
    const w = newWorld([player(1, 'beetle'), player(2)], mulberry(3));
    w.t = 1;
    const [a, b] = w.fighters;
    a.x = 0; a.y = 0; b.x = a.size + b.size + 5; b.y = 0; a.face = 0;
    a.input.bite = true;
    step(w, 1 / 30);
    expect(b.hp).toBeLessThan(b.maxHp);
  });
  it('blocks damage while a ladybug is in its shell', () => {
    const w = newWorld([player(1, 'ladybug'), player(2, 'beetle')], mulberry(4));
    w.t = 1;
    const [lb, bt] = w.fighters;
    lb.spCd = 0;
    lb.input.sp = 1;
    step(w, 1 / 30);
    expect(lb.shieldT).toBeGreaterThan(0);
    lb.x = 0; lb.y = 0; bt.x = 50; bt.y = 0; bt.face = Math.PI;
    const hp = lb.hp;
    bt.input.bite = true;
    step(w, 1 / 30);
    expect(lb.hp).toBe(hp);
  });
  it('shrinks the safe ring late in the round', () => {
    expect(safeRadius(10)).toBe(ARENA_R);
    expect(safeRadius(200)).toBeLessThan(ARENA_R / 2);
  });
  it('always ends with one winner when bots fight', () => {
    const durations: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      const r = mulberry(seed);
      const w = newWorld(wildEntries(4, 6, 1, r, 0.7), r);
      let n = 0;
      while (!w.over && n++ < 30 * 200) {
        step(w, 1 / 30);
        if (!w.over) w.events = [];
      }
      durations.push(Math.round(w.t));
      expect(w.over).toBe(true);
      const places = w.fighters.map((f) => f.place).sort((a, b) => a - b);
      expect(places).toEqual([1, 2, 3, 4, 5, 6]);
      expect(w.fighters.find((f) => f.place === 1)!.id).toBe(w.winner);
      expect(JSON.stringify(snapOf(w)).length).toBeLessThan(4000);
    }
    expect(Math.max(...durations)).toBeGreaterThan(10);
  });
  it('knocks out a player who leaves', () => {
    const w = newWorld([player(1), player(2), player(3)], mulberry(5));
    forfeit(w, 2);
    expect(w.fighters[1].alive).toBe(false);
    expect(w.over).toBe(false);
    forfeit(w, 3);
    expect(w.over).toBe(true);
    expect(w.winner).toBe(1);
  });
});
